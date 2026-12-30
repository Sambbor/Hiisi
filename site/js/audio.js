// HIISI audio engine: section sequencer, own-track analysis, crowd + sfx, places, limiter.
// Usage: const audio = await createAudio({base:'audio/', onProgress}); (click) audio.unlock(); audio.start('intro'); each frame: audio.state()
const ORDER = ['intro','break','build','drop','raw','break','build','drop2','raw','drop'];   // then loops to index 1
const TRACKS = [
  { id: 'hiisi', title: 'Hiisi herää', bpm: 150 },
  { id: 'routa', title: 'Routa', bpm: 154, v: 3 },
];
const RATE = 44100, KICK_TAU = .095, LOOKAHEAD = 3.2;
const LOOKAHEAD_SEC = 2.4, ATK_TAU = .075, ROLL_TAU = .35;
const FOH_PLACE = { low: .5, mid: .5, high: 0, music: .96, verb: .1, crowd: .95 };
const PLACES = {   // eq: lowshelf 90 Hz, peak 900 Hz, highshelf 5 kHz (dB); music, reverb and crowd levels
  crowd: { low: 1.5, mid: 0,    high: -1,  music: 1,   verb: .07, crowd: 1 },
  foh:   FOH_PLACE,
  dj:    FOH_PLACE,
  drone: { low: -1,  mid: -1.5, high: -6.5, music: .74, verb: .26, crowd: .6 },
};
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const pause0 = () => new Promise(r => setTimeout(r, 0));
class FriendlyError extends Error {}

const ALIAS = { warm1:'warm', warm2:'warm', warm3:'warm', dawn1:'dawn', dawn2:'dawn' };   // segment file name -> section name seen by the show
export async function createAudio({ base = 'audio/', onProgress = null } = {}) {
  let order = ORDER, loopTo = 1, pack = null, far = 0, farT = 0; const amb = {};
  let ctx = null, fxBuf = null, meta = null, fxShift = 0, loadError = null;
  const tracks = new Map();
  let trackId = TRACKS[0].id, selection = 0;
  let N = null;                                  // graph nodes
  let mode = 'built', running = false, paused = false, pendingStart = null, volume = 1, place = 'crowd';
  let prev = null, cur = null, next = null, orderIdx = 0, queuedName = null, custom = null, gen = 0;
  const st = { playing:false, beat:0, section:'intro', sectionBeat:0, sectionLen:64, kick:0, kickNow:false,
    kickAtk:0, kickSub:0, hiRise:0, kickRoll:0, energy:0, bpm:150, custom:false, progress:0, live:false, locked:false, level:0 };
  function clearPulse() {
    st.kickNow = false;
    st.kick = st.kickAtk = st.kickSub = st.hiRise = st.kickRoll = 0;
  }

  // ---------- loading (starts at once, no AudioContext needed) ----------
  const report = (p, label) => { if (onProgress) onProgress(clamp(p, 0, 1), label); };
  async function getBytes(url, estimate, progress) {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
    const total = +r.headers.get('content-length') || estimate;
    if (!r.body?.getReader) return r.arrayBuffer();
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; progress?.(Math.min(1, n / total)); }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out.buffer;
  }
  async function readPack(id, progress) {
    const v = TRACKS.find(t => t.id === id)?.v, q = v ? '?v=' + v : '';
    const json = fetch(base + id + '.json' + q).then(r => {
      if (!r.ok) throw new Error(id + '.json ' + r.status);
      return r.json();
    });
    const [m, bytes] = await Promise.all([json, getBytes(base + id + '.mp3' + q, id === 'ilta' ? 4.24e6 : 3.9e6, p => progress?.(.92 * p))]);
    progress?.(.94);
    const buf = await decode(bytes, RATE), shift = findSync(buf, m.sync) - m.sync;
    // The original evening pack was rendered at 150 BPM and has no tempo field.
    for (const seg of Object.values(m.segments)) Object.assign(seg, { buf, shift, bpm: seg.bpm ?? m.bpm ?? 150 });
    for (const item of Object.values(m.items || {})) Object.assign(item, { buf, shift });
    progress?.(1);
    return m;
  }
  const ready = (async () => {
    try {
      const fxP = getBytes(base + 'fx.mp3', .60e6).catch(e => { console.warn('fx.mp3', e); return null; });
      const m = await readPack(trackId, p => report(.92 * p, p < .94 ? 'Ladataan musiikkia' : 'Viritetään äänentoistoa'));
      tracks.set(trackId, m);
      meta = { ...m, segments: { ...m.segments } };
      const fb = await fxP; if (fb) { fxBuf = await decode(fb, RATE); fxShift = findSync(fxBuf, m.fx.sync) - m.fx.sync; }
      report(1, 'Valmis'); api.isReady = true; return true;
    } catch (e) { console.error(e); loadError = 'Musiikin lataus ei onnistunut. Tarkista verkkoyhteys ja päivitä sivu.'; throw new FriendlyError(loadError); }
  })();
  ready.then(() => { if (ctx) { startCrowd(); if (pendingStart) { const s = pendingStart; pendingStart = null; start(s); } } }, () => {});

  async function selectTrack(id, onP) {
    if (!TRACKS.some(t => t.id === id)) throw new FriendlyError('Tuntematon biisi.');
    const request = ++selection;
    await ready;
    if (request !== selection) return false;
    if (!tracks.has(id)) {
      const pending = readPack(id, onP).catch(e => { tracks.delete(id); throw e; });
      tracks.set(id, pending);
    }
    const m = await tracks.get(id);
    if (request !== selection) return false;
    if (id !== trackId) {
      trackId = id;
      meta.title = m.title;
      meta.bpm = m.bpm;
      Object.assign(meta.segments, m.segments);
      if (running && mode === 'built' && cur) switchOnBar(m.segments);
      else if (!cur && !live) st.bpm = m.bpm;
    }
    return true;
  }

  // Evening pack: warm-up, blackout, sunrise, forest.
  function loadEvening(onP) {
    return pack ??= (async () => {
      await ready;
      const m = await readPack('ilta', onP);
      Object.assign(meta.segments, m.segments);
      Object.assign(meta.fx.items, m.items);
      api.isEvening = true;
      return true;
    })().catch(e => { pack = null; throw e; });
  }

  // ---------- context + graph ----------
  function unlock() {   // call synchronously inside a click/touch handler
    if (!live || live.source !== 'mic') session('playback');
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new FriendlyError('Selain ei tue Web Audio -ääntä.');
      try { ctx = new AC({ sampleRate: RATE, latencyHint: 'balanced' }); } catch (e) { ctx = new AC(); }
      buildGraph();
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 64, ctx.sampleRate); s.connect(ctx.destination); s.start(0);
      const wake = () => { if (ctx && !paused && ctx.state !== 'running') ctx.resume().catch(() => {}); };   // phone calls, tab switches
      document.addEventListener('visibilitychange', wake); window.addEventListener('pointerdown', wake); window.addEventListener('touchend', wake);
      setInterval(tick, 120); if (api.isReady) startCrowd();
    }
    if (!paused) ctx.resume().catch(() => {});
    return ctx;
  }
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const eq = (type, f, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  function buildGraph() {
    N = {}; N.music = gain(); N.low = eq('lowshelf', 90); N.mid = eq('peaking', 900); N.high = eq('highshelf', 5000); N.mOut = gain();
    N.music.connect(N.low).connect(N.mid).connect(N.high).connect(N.mOut);
    N.verbIn = gain(0); N.throwIn = gain(1); N.verb = ctx.createConvolver(); N.verb.normalize = false; N.verb.buffer = room ? indoorIR() : outdoorIR();
    N.music.connect(N.verbIn).connect(N.verb); N.throwIn.connect(N.verb);
    N.crowd = gain(); N.bed = gain(0); N.roar = gain(0); N.bed.connect(N.crowd); N.roar.connect(N.crowd); N.sfx = gain(.8);
    // limiter: compressor (its built-in make-up gain is undone) + soft clip that can never exceed 0.98
    N.mix = gain(.86); N.comp = ctx.createDynamicsCompressor(); N.comp.threshold.value = -3; N.comp.knee.value = 0; N.comp.ratio.value = 20; N.comp.attack.value = .002; N.comp.release.value = .09;
    N.half = gain(.82 * .25); N.clip = ctx.createWaveShaper(); const c = new Float32Array(4097);
    for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 4, a = Math.abs(x); c[i] = Math.sign(x) * (a < .8 ? a : .8 + .18 * Math.tanh((a - .8) / .18)); } N.clip.curve = c;
    N.vol = gain(volume);
    // distance: the music is heard through a forest (dry path fades out, low-pass opens as you get closer)
    N.pre = gain(); N.dry = gain(1); N.lp1 = eq('lowpass', 300, .9); N.lp2 = eq('lowpass', 300, .6); N.wet = gain(0); N.pre.connect(N.dry).connect(N.mix); N.pre.connect(N.lp1).connect(N.lp2).connect(N.wet).connect(N.mix);
    N.mOut.connect(N.pre); N.verb.connect(N.pre); N.crowd.connect(N.mix); N.sfx.connect(N.mix);
    N.mix.connect(N.comp).connect(N.half).connect(N.clip).connect(N.vol).connect(ctx.destination);
    setPlace(place, 0);
  }
  function setFar(k) { k = clamp(k, 0, 1); if (!N || Math.abs(k - far) < .004 && farT) return; far = k; farT = 1; const t = ctx.currentTime, f = 300 * Math.pow(2, (1 - k) * 5.4); N.dry.gain.setTargetAtTime(clamp(1 - k * 5, 0, 1), t, .12); N.wet.gain.setTargetAtTime(clamp(k * 5, 0, 1) * (1 - .30 * k), t, .12); N.lp1.frequency.setTargetAtTime(f, t, .12); N.lp2.frequency.setTargetAtTime(f * 1.3, t, .12); }
  function ambient(name, g) { if (!N || !meta || !meta.fx.items[name]) return; if (!amb[name]) { if (g <= 0) return; amb[name] = { g: gain(0), v: 0 }; amb[name].g.connect(N.mix); loopRegion(name, amb[name].g, 1, name === 'birds' ? 0 : Math.random()); } const a = amb[name]; if (Math.abs(a.v - g) > .004 || g === 0 && a.v) { a.v = g; a.g.gain.setTargetAtTime(g, ctx.currentTime, .4); } }
  let room = false;
  function indoorIR() {   // big stone hall: dense early reflections, long dark tail
    const sr = ctx.sampleRate, n = (sr * 3.2) | 0, b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0, l2 = 0; for (let i = (sr * .012) | 0; i < n; i++) { const t = i / sr, k = .42 * Math.exp(-t * 1.1) + .05; l += (Math.random() * 2 - 1 - l) * k; l2 += (l - l2) * .03; d[i] = (l - l2) * Math.exp(-t * 2.1) * .062 * Math.min(1, (t - .012) * 30); }
      for (let q = 0; q < 14; q++) { const t = .014 + .095 * Math.pow((q + 1) / 14, 1.3) + c * .0031 * (q % 3), i0 = (t * sr) | 0; for (let k = 0; k < 16; k++) d[i0 + k] += (q % 2 ? -1 : 1) * .20 * Math.exp(-q / 7) * Math.exp(-k / 5) * .16; } }
    return b;
  }
  function setRoom(v) { v = !!v; if (v === room) return; room = v; if (N) { N.verb.buffer = room ? indoorIR() : outdoorIR(); setPlace(place, .1); } }
  function outdoorIR() {   // open field: distinct slaps from delay towers + tree line, dark diffuse tail
    const sr = ctx.sampleRate, n = (sr * 1.9) | 0, b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0, l2 = 0;
      for (let i = (sr * .03) | 0; i < n; i++) { const t = i / sr, k = .32 * Math.exp(-t * 1.6) + .03; l += (Math.random() * 2 - 1 - l) * k; l2 += (l - l2) * .02; d[i] = (l - l2) * Math.exp(-t * 3.1) * .055 * Math.min(1, (t - .03) * 12); }
      for (const [t, g] of [[.061, .30], [.118, .34], [.176, .2], [.263, .16], [.41, .08]]) { const i0 = ((t + c * .0043) * sr) | 0; for (let k = 0; k < 24; k++) d[i0 + k] += g * Math.exp(-k / 6) * .16; } }
    return b;
  }

  // ---------- clock: smoothed ctx time, minus output latency ----------
  let off = 0, offInit = false, lastT = 0, lat = .02, latAt = -1;
  function audible() {
    const c = ctx.currentTime; if (ctx.state !== 'running') { offInit = false; return lastT; }
    const p = performance.now() / 1000, d = c - p;
    if (!offInit || Math.abs(d - off) > .06) { off = d; offInit = true; } else off += (d - off) * .06;
    if (p - latAt > .5) { latAt = p; const l = clamp((ctx.outputLatency || ctx.baseLatency || .012) + .006, 0, .4); lat += (l - lat) * (Math.abs(l - lat) > .05 ? 1 : .3); }
    const t = off + p - lat; if (t > lastT || lastT - t > .1) lastT = t; return lastT;
  }

  // ---------- built-in sequencer ----------
  const beatLen = (e = cur) => 60 / e.bpm;
  function playSeg(name, at, beat0, idx, offset = 0) {
    const seg = meta.segments[name], bl = beatLen(seg), len = seg.bars * 4, dur = (seg.bars + seg.tail) * 4 * bl;
    // at is the splice time. t0 remains beat zero of the section at its own tempo.
    const t0 = at - offset * bl;
    const e = { id: ++gen, name, bpm: seg.bpm, at, offset, t0, beat0, idx, len, cut: len, kicks: seg.kicks, vel: seg.vel, energy: seg.energy, kp: 0, src: ctx.createBufferSource(), g: gain(1), th: gain(0), stopAt: t0 + dur };
    if (offset) {
      while (e.kp < e.kicks.length && e.kicks[e.kp] < offset) e.kp++;
      e.g.gain.setValueAtTime(0, at);
      e.g.gain.linearRampToValueAtTime(1, at + .002);
    }
    e.src.buffer = seg.buf; e.src.connect(e.g).connect(N.music); e.src.connect(e.th).connect(N.throwIn);
    e.src.start(at, seg.start + seg.shift + offset * bl, dur - offset * bl);
    e.src.onended = () => drop(e);
    return e;
  }
  function switchOnBar(segments) {
    tick();
    // Preserve FOH cues, sleep cuts and the evening's own transitions.
    if (next) {
      if (segments[next.name]) {
        drop(next);
        next = playSeg(next.name, next.at, next.beat0, next.idx, next.offset);
      }
      return;
    }
    if (!segments[cur.name] || order.length === 1) return;
    const bl = beatLen(), t = ctx.currentTime + .07;
    const bar = Math.max(0, Math.ceil((t - cur.t0) / (4 * bl))) * 4;
    if (bar >= cur.cut) return;
    const at = cur.t0 + bar * bl;
    cur.cut = bar;
    cutAt(cur, at);
    next = playSeg(cur.name, at, cur.beat0, cur.idx, bar);
  }
  const drop = e => { try { e.src.stop(); } catch (x) {} try { e.src.disconnect(); e.g.disconnect(); if (e.th) e.th.disconnect(); } catch (x) {} };
  const endT = e => e.t0 + e.cut * beatLen(e);
  function cutAt(e, T) {   // silence e at T, leaving an echo in the outdoor reverb
    const g = e.g.gain, h = e.th.gain; g.cancelScheduledValues(0); h.cancelScheduledValues(0);
    if (T == null) { g.setValueAtTime(1, ctx.currentTime); h.setValueAtTime(0, ctx.currentTime); e.src.stop(e.stopAt); return; }
    g.setValueAtTime(1, Math.max(ctx.currentTime, T - .012)); g.linearRampToValueAtTime(0, T + .003);
    h.setValueAtTime(0, Math.max(ctx.currentTime, T - .4)); h.linearRampToValueAtTime(.55, Math.max(ctx.currentTime + .01, T - .1)); h.setValueAtTime(.55, T - .012); h.linearRampToValueAtTime(0, T + .003);
    e.src.stop(T + .05);
  }
  function setCut(b) {
    const was = cur.cut;
    cur.cut = b;
    if (b < cur.len) cutAt(cur, cur.t0 + b * beatLen());
    else if (was < cur.len) cutAt(cur, null);
  }
  function advance(t) { if (next && t >= (next.at ?? next.t0)) { prev = cur; cur = next; next = null; if (queuedName) queuedName = null; if (mode === 'built') orderIdx = cur.idx; } }
  const following = i => i + 1 < order.length ? i + 1 : loopTo;
  function tick() {
    if (!ctx || !running || paused) return; const t = ctx.currentTime; advance(t);
    if (mode === 'built' && cur && !next && endT(cur) - t < LOOKAHEAD) {
      let T = endT(cur); if (T < t + .02) T = t + .08;   // timer was frozen: restart cleanly
      const i = following(orderIdx); if (i >= 0) next = playSeg(order[i], T, cur.beat0 + cur.cut, i);
    }
    if (mode === 'custom' && custom && cur && !next && t > cur.t0 + custom.duration - cur.off + .05) { if (api.onended) { running = false; api.onended(); } else useBuiltIn(); }
  }
  // play a list of segments; loop = index to jump back to, -1 = stop after the last one. Waits for the next musical boundary (q beats) when something is playing.
  function playlist(list, loop = -1, q = 16) {   // q = 0: start over at once
    if (!ctx || !api.isReady) return false; if (!q || mode !== 'built' || !running || !cur) { stopLive(); stopAll(.3); custom = null; mode = 'built'; running = true; if (paused) resume(); order = list; loopTo = loop; orderIdx = 0; prev = next = null; cur = playSeg(list[0], ctx.currentTime + .25, 0, 0); return true; }
    tick(); const t = ctx.currentTime + .08, bl = beatLen(); if (next) { drop(next); next = null; } let b = Math.max(q, Math.ceil((t - cur.t0) / bl / q) * q); if (b > cur.len) b = cur.len; if (cur.t0 + b * bl < t) b = Math.ceil((t - cur.t0) / bl / 4) * 4;
    setCut(b); order = list; loopTo = loop; next = playSeg(list[0], cur.t0 + b * bl, cur.beat0 + b, 0); orderIdx = 0; return true; }
  // "Hiisi nukahtaa": the song stops at the next q beats and nothing follows. Returns the moment of silence (context time), 0 when it cannot be done
  function cutSilence(q = 8) { if (!ctx || live || mode !== 'built' || !running || !cur || !api.isReady) return 0; tick(); const t = ctx.currentTime + .08, bl = beatLen(); if (next) { drop(next); next = null; } let b = Math.max(q, Math.ceil((t - cur.t0) / bl / q) * q); if (b > cur.len) b = cur.len; if (cur.t0 + b * bl < t) b = Math.ceil((t - cur.t0) / bl);
    setCut(b); order = [cur.name]; orderIdx = 0; loopTo = -1; queuedName = null; return cur.t0 + b * bl; }
  // ... and comes back exactly at T: list = programme of the evening, null = own song from the drop on
  function wakeAt(T, list = null) { if (!ctx) return; stopAll(.05); mode = 'built'; running = true; order = list || ORDER; loopTo = list ? -1 : 1; const i = list ? 0 : Math.max(0, ORDER.indexOf('drop')); orderIdx = i; cur = playSeg(order[i], Math.max(T, ctx.currentTime + .02), 0, i); }
  function start(section = 'intro') { order = ORDER; loopTo = 1;
    if (!ctx) unlock(); if (loadError) throw new FriendlyError(loadError);
    stopLive(); if (!api.isReady) { pendingStart = section; return; }
    stopAll(.05); mode = 'built'; running = true; if (paused) resume();
    if (!meta.segments[section]) section = 'intro';
    const i = Math.max(0, ORDER.indexOf(section)); cur = playSeg(section, ctx.currentTime + .12, 0, i); orderIdx = i; prev = next = null; queuedName = null;
  }
  function stopAll(f = .25) {
    lastKickT = lastRollT = -9;
    if (!ctx) return; const t = ctx.currentTime;
    for (const e of [prev, cur, next]) if (e) { e.g.gain.cancelScheduledValues(0); e.g.gain.setTargetAtTime(0, t, f / 4); if (e.th) { e.th.gain.cancelScheduledValues(0); e.th.gain.value = 0; } try { e.src.stop(t + f * 2); } catch (x) {} }
    prev = cur = next = null; queuedName = null;
  }
  function queue(section, { now = false } = {}) {
    if (live) return false;
    if (!ctx || !running || !cur) { if (api.isReady && ctx) start(section); else pendingStart = section; return false; }
    tick(); const t = ctx.currentTime + .06; if (mode === 'custom') return queueCustom(section, now, t);
    if (!meta.segments[section]) return false;
    if (order !== ORDER) return false;   // the evening runs its own programme
    const q = now ? 4 : 16, bl = beatLen(); if (next) { drop(next); next = null; }
    let b = Math.max(q, Math.ceil((t - cur.t0) / bl / q) * q); if (t < cur.t0) b = q; if (b >= cur.len) b = cur.len;
    if (cur.t0 + b * bl < t) return false;
    setCut(b);
    let i = orderIdx; for (let k = 0; k < ORDER.length; k++) { i = following(i); if (ORDER[i] === section) break; } if (ORDER[i] !== section) i = 0;
    next = playSeg(section, cur.t0 + b * bl, cur.beat0 + b, i); queuedName = section; return true;
  }

  // ---------- own track ----------
  function playCustom(offset, T) {
    const e = { id: ++gen, t0: T, off: offset, kp: 0, sp: 0, src: ctx.createBufferSource(), g: gain(custom.gain), th: gain(0), stopAt: T + custom.duration - offset + .1 };
    e.src.buffer = custom.buffer; e.src.connect(e.g).connect(N.music); e.src.start(T, offset); e.src.onended = () => { try { e.g.disconnect(); } catch (x) {} }; return e;
  }
  const lerpMap = (X, Y, x) => { let a = 0, b = X.length - 1; if (b < 1) return Y[0]; while (b - a > 1) { const m = (a + b) >> 1; if (X[m] <= x) a = m; else b = m; } return Y[a] + (Y[b] - Y[a]) * (x - X[a]) / (X[b] - X[a]); };
  const beatAt = s => lerpMap(custom.mapT, custom.mapB, s), timeAt = b => lerpMap(custom.mapB, custom.mapT, b);
  function swapCustom(T, offset) {
    if (next) { try { next.src.stop(); } catch (x) {} next = null; }
    const g = cur.g.gain; g.cancelScheduledValues(0); g.setValueAtTime(custom.gain, Math.max(ctx.currentTime, T - .012)); g.linearRampToValueAtTime(0, T + .004); cur.src.stop(T + .05); next = playCustom(offset, T);
  }
  function queueCustom(section, now, t) {
    const pos = t - cur.t0 + cur.off, b = beatAt(pos), q = now ? 4 : 16, B = Math.ceil(b / q) * q, S = custom.sections;
    const like = n => n === section || (section.startsWith('drop') && n.startsWith('drop')); let k = S.findIndex(s => s.b0 > b + 1 && like(s.name)); if (k < 0) k = S.findIndex(s => like(s.name)); if (k < 0) return false;
    swapCustom(cur.t0 + timeAt(B) - cur.off, Math.max(0, timeAt(S[k].b0))); queuedName = section; return true;
  }
  function seek(sec) { if (mode !== 'custom' || !cur) return; sec = clamp(sec, 0, custom.duration - .1); if (next) { drop(next); next = null; } queuedName = null;
    const T = ctx.currentTime + .03; swapCustom(T, sec); }
  async function loadCustom(file, opts = {}) {   // opts: {onProgress, autoplay} or just a progress callback
    const op = typeof opts === 'function' ? opts : opts.onProgress || onProgress, autoplay = opts.autoplay !== false;
    const say = (p, l) => { if (op) op(clamp(p, 0, 1), l); };
    try {
      if (!file) throw new FriendlyError('Tiedostoa ei valittu.');
      const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || '')), maxMin = phone ? 10 : 12;
      const tooLong = new FriendlyError(`Kappale on liian pitkä. Valitse enintään ${maxMin} minuutin mittainen tiedosto.`);
      say(.02, 'Avataan kappaletta'); if (file.size > 260e6) throw tooLong;
      const probed = await probe(file); if (probed > maxMin * 60) throw tooLong;
      if (!probed && file.size > 30e6 && !/wav|aif|flac/i.test(file.type + file.name)) throw tooLong;
      const bytes = await file.arrayBuffer(); say(.12, 'Puretaan ääntä'); await pause0();
      let b; try { b = await decode(bytes, probed > (phone ? 240 : 420) ? 32000 : RATE); } catch (e) { throw new FriendlyError('Tätä tiedostoa ei voitu avata. Kokeile MP3-, M4A- tai WAV-tiedostoa.'); }
      if (b.duration > maxMin * 60) throw tooLong; if (b.duration < 15) throw new FriendlyError('Kappale on liian lyhyt. Tarvitaan vähintään 15 sekuntia musiikkia.');
      say(.3, 'Etsitään tahti ja bassorummut'); const a = await analyse(b, p => say(.3 + .68 * p, 'Etsitään tahti ja bassorummut'));
      if (a.rms < .003) throw new FriendlyError('Tiedostosta ei löytynyt kuuluvaa musiikkia.');
      custom = { ...a, orig: a, buffer: b, duration: b.duration, name: (file.name || 'Oma kappale').replace(/\.[a-z0-9]{2,4}$/i, '') };
      say(1, 'Valmis'); if (autoplay) { if (!ctx) unlock(); playLoaded(); }
      return { bpm: a.bpm, offset: a.offset, confidence: a.confidence, duration: b.duration, sections: a.sections, name: custom.name };
    } catch (e) { if (!(e instanceof FriendlyError)) { console.error(e); e = new FriendlyError('Kappaleen käsittely ei onnistunut. Muisti saattoi loppua, kokeile lyhyempää tiedostoa.'); } throw e; }
  }
  function playLoaded(sec = 0) { if (!custom || !ctx) return false; stopLive(); stopAll(.4); mode = 'custom'; running = true; if (paused) resume(); cur = playCustom(sec, ctx.currentTime + .3); return true; }
  // manual correction: {factor}, {bpm, beatNow}, {nudge: seconds, + = later}, {auto:true}. Own track and live mode only.
  function remap(T, B, bpm) {   // new beat map; sections, energy and pulse follow in time
    const c = custom, o = c.orig, now = cur ? audible() - cur.t0 + cur.off : 0, was = beatAt(now), oT = b => lerpMap(o.mapB, o.mapT, b), sh = 4 * Math.ceil((was - lerpMap(T, B, now)) / 4 - .01); B = B.map(b => b + sh); const nb = s => lerpMap(T, B, s);
    c.mapT = T; c.mapB = B; c.bpm = bpm; c.sections = o.sections.map(s => ({ name: s.name, b0: Math.round(nb(oT(s.b0)) / 4) * 4, b1: Math.round(nb(oT(s.b1)) / 4) * 4 })).filter(s => s.b1 > s.b0); c.bar0 = Math.floor(nb(0) / 4); const n = Math.max(1, Math.ceil(nb(c.duration) / 4) - c.bar0), E = []; for (let i = 0; i < n; i++) { const x = clamp(lerpMap(o.mapT, o.mapB, lerpMap(B, T, (c.bar0 + i) * 4)) / 4 - o.bar0, 0, o.energy.length - 1), j = x | 0; E.push(o.energy[j] + (o.energy[Math.min(j + 1, o.energy.length - 1)] - o.energy[j]) * (x - j)); } c.energy = E;
    if (c.kind === 'general') { const K = []; for (let i = 0; i < c.hits.length; i++) K.push([c.hits[i], c.hv[i]]); for (let b = Math.ceil(nb(0) / 2) * 2, z = nb(c.duration); b < z; b += 2) { const t = lerpMap(B, T, b); if (t >= 0 && !c.hits.some(h => Math.abs(h - t) < .06)) K.push([t, clamp(.26 + .45 * E[clamp((b / 4 - c.bar0) | 0, 0, n - 1)], .2, .8)]); } K.sort((a, b) => a[0] - b[0]); c.kicks = K.map(k => k[0]); c.vel = K.map(k => k[1]); }
    for (const e of [cur, next]) if (e) { e.sp = 0; e.kp = 0; const p = e === cur ? now : e.off; while (e.kp < c.kicks.length && c.kicks[e.kp] < p) e.kp++; e.kinit = true; }
  }
  function refineTap(bpm, pos) {   // nearest strong grid within 2 % and 60 ms, judged on 15 s around the tap
    const { v, dt, t0 } = custom.nov, near = t => { const i = Math.round((t - t0) / dt), w = dt < .005 ? 3 : 1; let m = 0; for (let k = -w; k <= w; k++) { const x = v[i + k] || 0; if (x > m) m = x; } return m; }; let best = -1, out = [60 / bpm, pos];
    for (let a = -10; a <= 10; a++) { const P = 60 / (bpm * (1 + a * .002)); for (let d = -12; d <= 12; d++) { const p = pos + d * .005; let s = 0, w = 0; for (let k = -Math.floor(15 / P); k <= 15 / P; k++) { const t = p + k * P; if (t < 0 || t > custom.duration) continue; const g = Math.exp(-Math.abs(k * P) / 9); s += Math.min(near(t), 6) * g; w += g; } s = s / w * (1 - Math.abs(d) * .008 - Math.abs(a) * .006); if (s > best) { best = s; out = [P, p]; } } } return out; }
  function setTempo({ factor = 0, bpm = 0, beatNow = false, nudge = 0, auto = false } = {}) {
    if (live) { const k = live.tk, t = live.now || k.time; if (auto) { k.manual = 0; k.unlock(); k.heard = Math.max(0, k.n - 1700); return true; } if (factor > 0) { k.scale(factor); return true; } if (bpm > 0) { k.tap(clamp(bpm, 40, 220), beatNow ? t : k.beatTime(Math.round(k.beatAt(t)))); return true; } if (nudge) { k.T0 += nudge; k.lag += nudge; return true; } return false; }
    if (mode !== 'custom' || !custom || !cur) return false; const c = custom, o = c.orig;
    if (auto) { remap(o.mapT, o.mapB, o.bpm); c.confidence = o.confidence; c.sections = o.sections; c.energy = o.energy; c.bar0 = o.bar0; c.mapB = o.mapB; c.kicks = o.kicks; c.vel = o.vel; for (const e of [cur, next]) if (e) { e.sp = 0; e.kp = 0; const p = e === cur ? audible() - e.t0 + e.off : e.off; while (e.kp < c.kicks.length && c.kicks[e.kp] < p) e.kp++; } return true; }
    if (factor > 0) { const b = c.bpm * factor; if (b < 30 || b > 260) return false; let a = 4 * Math.round(beatAt(audible() - cur.t0 + cur.off) / 4); if (factor < 2) { const { v, lo, dt, t0 } = c.nov, S = [0, 1].map(o => { let s = 0; for (let i = 0; i < c.mapB[c.mapB.length - 1]; i++) { const t = timeAt((a + o) % 2 + i / factor); if (t > c.duration) break; const f = Math.round((t - t0) / dt); let m = 0; for (let k = -2; k <= 2; k++) m = Math.max(m, (v[f + k] || 0) + (lo ? lo[f + k] || 0 : 0)); s += Math.min(m, 9); } return s; }); if (S[1] > S[0]) a++; }   // keep the stronger half of the beats
      const a0 = a, B = c.mapB.map(x => (x - a0) * factor + 4 * Math.round(a0 / 4)); remap(c.mapT.slice(), B, b); c.confidence = 1; return true; }
    if (nudge) { remap(c.mapT.map(t => t + nudge), c.mapB, c.bpm); return true; }
    if (bpm > 0) { const pos = audible() - cur.t0 + cur.off, B0 = Math.round(beatAt(pos)), [P, t] = refineTap(clamp(bpm, 40, 220), beatNow ? pos : timeAt(B0)); let T = null, i0 = 0;
      if (c.kind === 'general' && c.drift) { const { v, dt, t0 } = c.nov, O = v.slice(); for (let k = -Math.floor(10 / P); k <= 10 / P; k++) { const i = Math.round((t + k * P - t0) / dt); for (let q = -1; q <= 1; q++) if (i + q >= 0 && i + q < O.length) O[i + q] += 4; } const r = beatTimes(dpBeats(O, P / dt), v, dt, t0, P); T = r.T; let d = 9; T.forEach((x, i) => { if (Math.abs(x - t) < d) { d = Math.abs(x - t); i0 = i; } }); if (d > .12 || T.length < 8) T = null; }
      if (!T) { T = [t - 1000 * P, t + 1000 * P]; remap(T, [B0 - 1000, B0 + 1000], 60 / P); } else { const z = T.length - 1; T = [T[0] - 100 * P, ...T, T[z] + 100 * P]; remap(T, T.map((_, i) => i === 0 ? B0 - i0 - 100 : i === z + 2 ? B0 - i0 + z + 100 : B0 - i0 + i - 1), 60 / P); } c.confidence = 1; return true; }
    return false;
  }
  function useBuiltIn(section) { if (mode === 'built' && running && !section) return; stopLive(); section = section || 'break'; stopAll(.5); custom = null; if (api.isReady && ctx) start(section); }

  // ---------- live listening: only a verified, locally muted tab may play back ----------
  let live = null, liveGen = 0, liveLatency = 0;
  function setLiveLatency(sec) {
    liveLatency = clamp(Number(sec) || 0, -.25, .25);
    if (live) live.lat = live.baseLat + liveLatency;   // liveState eases the displayed beat
  }
  const NO_MIC = 'Mikrofoni ei ole käytettävissä tässä näkymässä. Avaa peli selaimessa ja salli mikrofoni.';
  const NO_TAB = 'Selain ei tue välilehden äänen jakoa tässä laitteessa. Käytä tietokoneen Chrome- tai Edge-selainta, tai kokeile mikrofonikuuntelua.';
  const TAB_CONSTRAINTS = {
    video: { width: { ideal: 1 }, height: { ideal: 1 }, frameRate: { ideal: 1 } },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
    preferCurrentTab: false, selfBrowserSurface: 'exclude', systemAudio: 'include', surfaceSwitching: 'include',
  };
  const TAB_FALLBACK = { video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } };
  const DELAYED_TAB = { ...TAB_CONSTRAINTS, systemAudio: 'exclude',
    audio: { ...TAB_CONSTRAINTS.audio, suppressLocalAudioPlayback: true } };
  const DELAYED_FALLBACK = { video: true, audio: DELAYED_TAB.audio };
  const NO_DELAY = 'Täydellinen synkka toimii vain yksittäisellä selainvälilehdellä (koko näytön ääni kiertäisi). Käytetään välitöntä seurantaa.';
  const canTab = () => !!(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');
  const canDelay = () => canTab() && !!navigator.mediaDevices.getSupportedConstraints?.()?.suppressLocalAudioPlayback;
  function safeTab(audioTrack, videoTracks) {
    const a = audioTrack.getSettings?.();
    if (a?.suppressLocalAudioPlayback === false) return false;
    let browser = a?.displaySurface === 'browser';
    if (a?.displaySurface && !browser) return false;
    for (const track of videoTracks) {
      const surface = track.getSettings?.()?.displaySurface;
      if (surface && surface !== 'browser') return false;
      if (surface === 'browser') browser = true;
    }
    return browser;
  }
  async function listen({ source = 'mic', onLevel = null, liveSfx, latency = null, lookAhead = false } = {}) {
    const isTab = source === 'tab', g = ++liveGen, md = navigator.mediaDevices;
    const delayed = isTab && lookAhead && canDelay();
    if (liveSfx === undefined) liveSfx = isTab;
    if (isTab ? !canTab() : !md || !md.getUserMedia) throw new FriendlyError(isTab ? NO_TAB : NO_MIC);
    if (!isTab) session('play-and-record');
    let stream, c = null;
    if (isTab) {
      try {
        try { stream = await md.getDisplayMedia(delayed ? DELAYED_TAB : TAB_CONSTRAINTS); }
        catch (e) {
          if (e?.name !== 'OverconstrainedError' && e?.name !== 'TypeError') throw e;
          stream = await md.getDisplayMedia(delayed ? DELAYED_FALLBACK : TAB_FALLBACK);
        }
      } catch (e) {
        const n = e && e.name;
        throw new FriendlyError(n === 'NotAllowedError' || n === 'AbortError'
          ? 'Äänen jako peruttiin. Valitse musiikkivälilehti ja laita rasti äänen jakoon.'
          : 'Välilehden ääntä ei voitu jakaa. Tarkista selaimen luvat ja yritä uudelleen.');
      }
      if (!stream.getAudioTracks().length) {
        stream.getTracks().forEach(t => t.stop());
        throw new FriendlyError('Ääntä ei jaettu. Valitse välilehti (esim. Spotify tai YouTube) ja laita rasti kohtaan "Jaa välilehden ääni" (tai "Jaa järjestelmän ääni").');
      }
    } else {
      try { stream = await md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
      catch (e) { if (!live) session('playback'); const n = e && e.name; throw new FriendlyError(n === 'NotFoundError' || n === 'OverconstrainedError' ? 'Mikrofonia ei löytynyt. Kytke mikrofoni ja yritä uudelleen.' : n === 'NotReadableError' || n === 'AbortError' ? 'Mikrofoni on toisen ohjelman käytössä. Sulje se ja yritä uudelleen.' : NO_MIC); }
    }
    const audioTrack = stream.getAudioTracks()[0], videoTracks = isTab ? stream.getVideoTracks() : [];
    // Keep 1x1@1fps video track disabled instead of stopping it: stopping video kills desktop/tab capture on some OSes.
    for (const vt of videoTracks) vt.enabled = false;
    const audioStream = isTab ? new MediaStream([audioTrack]) : stream;
    const kill = () => {
      stream.getTracks().forEach(t => t.stop());
      if (c) c.close().catch(() => {});
    };
    if (g !== liveGen) { kill(); return false; }
    try {
      c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); c.resume().catch(() => {});   // own context: runs at the capture rate
      const src = c.createMediaStreamSource(audioStream), mute = c.createGain(); mute.gain.value = 0; mute.connect(c.destination);
      const set = audioTrack.getSettings?.() || {};
      const baseLat = isTab ? clamp((set.latency || .008) + .008, .005, .12) : clamp((set.latency || .01) + .018, .01, .15);
      const L = { source: isTab ? 'tab' : 'mic', ctx: c, kill, tk: new LiveTracker(), src, node: null, onLevel, liveSfx, baseLat: baseLat + (Number(latency) || 0), lat: 0, o1: 1e9, o2: 1e9, oT: 0, disp: 0, last: 0, kT: -9, kV: 0, lvT: 0, lockSeen: 0 };
      const feed = (f, n) => {
        for (let i = 0; i + 5 < n; i += 6) {
          L.tk.frame(f, i);
          if (L.history) L.history.record(L.tk);
        }
        const p = performance.now() / 1000, o = p - L.tk.time;
        if (p - L.oT > 2.5) { L.oT = p; L.o2 = L.o1; L.o1 = o; } else if (o < L.o1) L.o1 = o;
        if (L.onLevel && p - L.lvT > .06) { L.lvT = p; L.onLevel(L.tk.level, L.tk.locked); }
      };
      try {
        const code = `const FE=${frontEnd.toString().replace(/^export\s+/, '')};
          registerProcessor('hiisi-mic', class extends AudioWorkletProcessor {
            constructor() {
              super(); this.f = FE(sampleRate); this.o = new Float32Array(64);
              this.b = []; this.z = new Float32Array(128); this.started = false;
            }
            process(inputs) {
              const samples = inputs[0]?.[0];
              if (!this.started) {
                if (!samples) return true;
                this.port.postMessage(currentFrame / sampleRate);
                this.started = true;
              }
              const count = this.f.push(samples || this.z, this.o);
              for (let q = 0; q < count; q++) this.b.push(this.o[q]);
              if (this.b.length >= 12) {
                const m = Float32Array.from(this.b); this.b.length = 0;
                this.port.postMessage(m, [m.buffer]);
              }
              return true;
            }
          });`;
        const u = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); try { await c.audioWorklet.addModule(u); } finally { URL.revokeObjectURL(u); }
        L.node = new AudioWorkletNode(c, 'hiisi-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
        L.node.port.onmessage = e => {
          if (live !== L) return;
          if (typeof e.data === 'number') L.start = e.data;
          else feed(e.data, e.data.length);
        };
      } catch (e) {   // worklet blocked: older node on the main thread (1 input channel downmixes stereo to mono)
        const fe = frontEnd(c.sampleRate), out = new Float32Array(256); L.node = c.createScriptProcessor(512, 1, 1);
        L.baseLat += 512 / c.sampleRate;
        L.node.onaudioprocess = ev => { const k = fe.push(ev.inputBuffer.getChannelData(0), out); if (live === L) feed(out, k); };
      }
      if (g !== liveGen) { kill(); return false; }
      L.lat = L.baseLat + liveLatency;
      L.fallback = null;
      if (delayed && safeTab(audioTrack, videoTracks)) {
        L.history = new LiveHistory();
        L.delayNode = c.createDelay(3.2);
        L.delayNode.delayTime.value = LOOKAHEAD_SEC;
        L.playGain = c.createGain();
        L.trim = Number(latency) || 0;
        const check = () => {
          if (live === L && L.history && !safeTab(audioTrack, videoTracks)) {
            disconnectPlayback(L);
            L.fallback = NO_DELAY;
          }
        };
        for (const track of stream.getTracks()) {
          track.addEventListener?.('configurationchange', check);
          track.addEventListener?.('unmute', check);
        }
      } else if (lookAhead) {
        L.fallback = delayed ? NO_DELAY : 'Selain ei tue välilehden viivästettyä toistoa. Käytetään välitöntä seurantaa.';
      }
      stopLive(); liveGen = g; pendingStart = null; stopAll(.4); custom = null; mode = 'live'; paused = false; running = true; live = L;
      session(isTab ? 'playback' : 'play-and-record');
      L.start = c.currentTime;
      src.connect(L.node).connect(mute);
      if (L.history) {
        fadeIn(L, LOOKAHEAD_SEC);
        src.connect(L.delayNode).connect(L.playGain).connect(c.destination);
      }
      if (ctx) ctx.resume().catch(() => {}); crowdNow.t = 0; crowd();
      const onEnd = () => { if (live === L) { stopListening(); if (api.onliveend) api.onliveend(isTab ? 'Välilehden äänen jako päättyi.' : 'Mikrofoni irtosi, joten kuuntelu loppui.'); } };
      audioTrack.onended = onEnd; for (const vt of videoTracks) vt.onended = onEnd;
      return true;
    } catch (e) { if (live?.ctx === c) stopLive(); else kill(); if (!live) session('playback'); console.error(e); throw new FriendlyError('Kuuntelua ei saatu käyntiin. Kokeile toista selainta.'); }
  }
  const listenTab = ({ onLevel = null, liveSfx = true, latency = null, lookAhead = false } = {}) => listen({ source: 'tab', onLevel, liveSfx, latency, lookAhead });
  const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) {} };
  function fadeIn(L, delay = 0) {
    const g = L.playGain.gain, t = L.ctx.currentTime;
    g.cancelScheduledValues(t); g.value = 0;
    g.setValueAtTime(0, t + delay);
    g.linearRampToValueAtTime(1, t + delay + .04);
  }
  function disconnectPlayback(L) {
    if (!L.playGain) return;
    L.playGain.gain.cancelScheduledValues(0);
    L.playGain.gain.value = 0;
    L.playGain.disconnect();
    L.delayNode.disconnect();
    L.src.disconnect(L.delayNode);
    L.playGain = L.delayNode = L.history = null;
  }
  function stopLive() {
    liveGen++; if (!live) return;
    const L = live; live = null;
    try {
      disconnectPlayback(L);
      L.node.onaudioprocess = null;
      if (L.node.port) L.node.port.onmessage = null;
      L.src.disconnect(); L.node.disconnect();
    } finally { L.kill(); }
    running = false; st.live = st.locked = false; st.level = 0; clearPulse();
    if (mode === 'live') mode = 'built';
    session('playback');
  }
  function stopListening(section = 'break') { if (!live) { liveGen++; return; } stopLive(); if (api.isReady) start(section); }
  function liveState() {
    const L = live, k = L.tk, p = performance.now() / 1000, dt = L.last ? Math.max(0, p - L.last) : 0;
    L.last = p;
    if (paused) { st.playing = false; clearPulse(); return st; }
    if (L.history) {
      // Both branches share this clock. Input and analysis latency cancel out.
      const c = L.ctx, output = (c.outputLatency || 0) + (c.baseLatency || 0);
      L.now = c.currentTime - L.start - output - LOOKAHEAD_SEC + liveLatency + L.trim;
      L.history.read(st, L.now, k.n);
      L.disp = st.beat;
      return st;
    }
    const run = k.n > 0, s = run ? Math.min(p - Math.min(L.o1, L.o2) + L.lat, k.time + .6) : 0, target = k.beatAt(s), was = Math.floor(L.disp), step = dt / k.P; let err = target - (L.disp + step);
    if (run && k.locked && k.lockT !== L.lockSeen) { L.lockSeen = k.lockT; if (err > 0) { L.disp += Math.min(err, 1.5); err = target - L.disp - step; } }   // new song: one jump forward
    L.disp += step + (err > 3 ? err : clamp(err * Math.min(1, dt * 5), -.3 * step, .3 * step));
    const kicky = k.locked && (k.section === 'drop' || k.section === 'raw' || k.section === 'drop2' || k.rolled) && k.lastKickK >= was - 2; let fire = 0; if (kicky && Math.floor(L.disp) > was) fire = 1; const soft = k.locked && k.soft; L.now = s; if (soft && Math.floor(L.disp) > was && ((Math.floor(L.disp) - k.secK) & 1) === 0) fire = clamp(.25 + .5 * k.energy, .25, .7);   // calm song: soft pulse on 1 and 3
    for (let i = 0; i < k.events.length; i++) { const e = k.events[i]; if (s - e.t > .3 || soft) continue; if (kicky) { const x = k.beatAt(e.t); if (Math.abs(x - Math.round(x)) * k.P < .07 || e.ls < k.kick * .5 || e.v < .6) continue; fire = Math.max(fire, .8); } else if (k.locked ? e.ls > k.kick * .45 && e.v > .5 : e.v > .6 && e.ls > .25 && k.sound) fire = Math.max(fire, clamp(.35 + .65 * e.v, 0, 1)); } k.events.length = 0;
    st.kickNow = fire > 0 && p - L.kT > .06; if (st.kickNow) { L.kT = p; L.kV = fire; } st.kick = L.kV * Math.exp(-(p - L.kT) / KICK_TAU);
    st.kickAtk = k.kickAtk; st.kickSub = k.kickSub; st.hiRise = k.hiRise; st.kickRoll = k.kickRoll;
    st.playing = true; st.custom = false; st.live = true; st.locked = k.locked; st.level = k.level; st.bpm = k.locked ? 60 / k.P : 150; st.beat = L.disp; st.section = k.section; st.sectionBeat = Math.max(0, L.disp - k.secK); st.sectionLen = k.secLen; st.progress = Math.min(1, st.sectionBeat / k.secLen); st.energy = k.intensity(Math.min(dt, .1), st.sectionBeat); return st;
  }

  // ---------- per-frame state (no allocations) ----------
  let lastKickT = -9, lastKickV = 0, lastRollT = -9;
  function trackHit(t, at, v, gap) {
    lastKickT = at; lastKickV = v;
    if (gap < .65) lastRollT = at;
    if (t - at < .15) st.kickNow = true;
  }
  function state() {
    if (live) return liveState();
    st.kickNow = false; st.playing = running && !paused && !!ctx && ctx.state === 'running'; st.custom = mode === 'custom';
    if (!ctx || !cur) { clearPulse(); st.playing = false; return st; }
    const t = audible(); advance(ctx.currentTime);
    const e = prev && t < (cur.at ?? cur.t0) ? prev : cur, bt = 60 / (st.bpm = mode === 'custom' && custom ? custom.bpm : e.bpm);
    if (mode === 'built') {
      const sb = Math.max(0, (t - e.t0) / bt); st.section = ALIAS[e.name] || e.name; st.seg = e.name; st.idx = e.idx; st.ended = loopTo < 0 && !next && sb >= e.len; st.sectionLen = e.len; st.sectionBeat = sb; st.beat = e.beat0 + sb; st.progress = Math.min(1, sb / e.len);
      while (t >= e.t0 && e.kp < e.kicks.length && e.kicks[e.kp] <= sb && e.kicks[e.kp] < e.cut) {
        const q = e.kp++;
        trackHit(t, e.t0 + e.kicks[q] * bt, e.vel[q], q ? e.kicks[q] - e.kicks[q - 1] : 1);
      }
      const b = sb / 4, i = Math.min(e.energy.length - 1, b | 0), j = Math.min(e.energy.length - 1, i + 1); st.energy = e.energy[i] + (e.energy[j] - e.energy[i]) * Math.min(1, b - i);
    } else {
      const pos = Math.max(0, t - e.t0 + e.off), b = beatAt(pos), S = custom.sections, K = custom.kicks; st.beat = Math.max(0, b); st.progress = pos / custom.duration;
      while (e.sp + 1 < S.length && S[e.sp + 1].b0 <= b) e.sp++; const s = S[e.sp]; st.section = s.name; st.sectionBeat = Math.max(0, b - s.b0); st.sectionLen = s.b1 - s.b0;
      if (!e.kinit) { e.kinit = true; while (e.kp < K.length && K[e.kp] < e.off - .01) e.kp++; }
      while (t >= e.t0 && e.kp < K.length && K[e.kp] <= pos) {
        const q = e.kp++;
        trackHit(t, e.t0 + K[q] - e.off, custom.vel[q], q ? beatAt(K[q]) - beatAt(K[q - 1]) : 1);
      }
      const E = custom.energy, x = clamp(b / 4 - custom.bar0, 0, E.length - 1), i = x | 0; st.energy = E[i] + (E[Math.min(E.length - 1, i + 1)] - E[i]) * (x - i);
    }
    const dt = t - lastKickT, v = dt >= 0 && dt < 1 ? lastKickV : 0;
    st.kick = v * Math.exp(-dt / KICK_TAU);
    st.kickAtk = clamp(v * Math.exp(-dt / ATK_TAU), 0, 1);
    st.kickRoll = lastRollT < 0 ? 0 : Math.exp(-Math.max(0, t - lastRollT) / ROLL_TAU);
    st.hiRise = st.section === 'build' ? clamp(st.sectionBeat / st.sectionLen, 0, 1) : 0;
    const tail = st.section === 'drop' || st.section === 'drop2' ? .85 : st.section === 'raw' ? .115 : .2;
    st.kickSub = st.section === 'break' ? 0 : clamp(v * (.42 + .58 * st.energy) * Math.exp(-dt / tail), 0, 1);
    return st;
  }

  // ---------- crowd, sfx, place ----------
  const crowdNow = { bed: -1, roar: -1, t: 0 };
  function loopRegion(k, dest, rate = 1, at = Math.random()) { const it = meta.fx.items[k], s = ctx.createBufferSource(), sh = it.buf ? it.shift : fxShift; s.buffer = it.buf || fxBuf; s.loop = true; s.loopStart = it.start + sh; s.loopEnd = it.start + sh + it.dur; s.playbackRate.value = rate; s.connect(dest); s.start(0, s.loopStart + at * it.dur * .9); }
  let crowdOn = false; function startCrowd() { if (crowdOn || !fxBuf || !N) return; crowdOn = true; loopRegion('bed', N.bed); loopRegion('bed', N.bed, .83); loopRegion('roar', N.roar); loopRegion('roar', N.roar, 1.13); }
  function crowd({ energy = 0, mood = 0, level = 1 } = {}) {   // call every frame
    if (!N) return; const t = ctx.currentTime; if (t - crowdNow.t < .1) return; crowdNow.t = t;
    const quiet = (st.section === 'break' || st.section === 'build' || st.section === 'hush' ? 1.35 : 1) * level * Math.pow(1 - far, 1.6);   // the crowd is heard best when the kick is gone
    const liveCrowd = !live ? 1 : live.source === 'tab' ? .45 : 0;   // silent on mic (no feedback), subtle ambiance on tab audio
    const b = liveCrowd * (.16 + .12 * mood) * quiet, r = liveCrowd * clamp((.02 + .20 * mood * mood + .07 * mood * energy) * quiet, 0, .4);
    if (Math.abs(b - crowdNow.bed) > .004) { crowdNow.bed = b; N.bed.gain.setTargetAtTime(b, t, .5); } if (Math.abs(r - crowdNow.roar) > .004) { N.roar.gain.setTargetAtTime(r, t, r > crowdNow.roar ? .25 : .9); crowdNow.roar = r; }
  }
  const SFX = { cheer: [.55, 0, .05, 1], hey: [.75, 0, .03, 1], flame: [.62, 0, .08, 1], co2: [.4, 0, .06, 1], firework: [.8, .28, .14, 0], confetti: [.6, 0, .08, 0], horn: [.42, 0, 0, 1], elk: [.55, 0, .05, 1], swan: [.50, 0, .05, 1], step1: [.5, 0, .14, 1], step2: [.5, 0, .14, 1], step3: [.5, 0, .14, 1], beep: [.5, 0, 0, 1] };   // gain, delay, rate jitter, (reserved)
  const lastSfx = {}; let voices = 0;
  function sfx(name, { gain: g = 1, pan = 0, delay = 0 } = {}) {
    const d = SFX[name]; if (!d || !N || !fxBuf || ctx.state !== 'running' || live && !live.liveSfx) return false; if (live) g *= live.source === 'tab' ? .62 : .35; const t = ctx.currentTime; if (voices > 14 || t - (lastSfx[name] ?? -1) < .05) return false; lastSfx[name] = t;
    const it = meta.fx.items[name]; if (!it) return false; const s = ctx.createBufferSource(), v = gain(d[0] * g); s.buffer = it.buf || fxBuf; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * d[2]; let o = v;
    if (pan && ctx.createStereoPanner) { o = ctx.createStereoPanner(); o.pan.value = clamp(pan, -1, 1); v.connect(o); }
    s.connect(v); o.connect(N.sfx); voices++; s.onended = () => { voices--; o.disconnect(); v.disconnect(); }; s.start(t + d[1] + delay, it.start + (it.buf ? it.shift : fxShift), it.dur); return true;
  }
  function setPlace(p, tau = .25) { const c = PLACES[p]; if (!c) return; place = p; if (!N) return; const t = ctx.currentTime, set = (a, v) => tau ? a.setTargetAtTime(v, t, tau) : (a.value = v);
    set(N.low.gain, c.low); set(N.mid.gain, c.mid); set(N.high.gain, c.high); set(N.mOut.gain, c.music); set(N.verbIn.gain, c.verb * (room ? 7 : 5)); set(N.crowd.gain, c.crowd); }
  function pause() {
    if (paused || !ctx && !live) return;
    paused = true;
    if (live?.playGain) {
      const g = live.playGain.gain;
      g.cancelScheduledValues(0); g.value = 0;
    }
    live?.ctx.suspend(); ctx?.suspend();
  }
  function resume() {
    if (live && paused) {
      if (live.playGain) fadeIn(live);
      live.ctx.resume(); live.o1 = live.o2 = 1e9; live.last = 0;
    }
    paused = false; offInit = false; ctx?.resume().catch(() => {});
  }
  function setVolume(v) { volume = clamp(v, 0, 1); if (N) N.vol.gain.setTargetAtTime(volume * volume, ctx.currentTime, .03); }

  const warm = () => ['warm1', 'warm2', 'warm3'].filter(k => meta && meta.segments[k]);
  const api = { cutSilence, wakeAt, clock: () => ctx ? audible() : 0, get bus() { return N && { sfx: N.sfx, echo: N.throwIn }; }, warm, loadEvening, playlist, setFar, ambient, ready, isReady: false, isEvening: false, unlock, start, queue, state, loadCustom, playLoaded, useBuiltIn, seek, pause, resume, setVolume, crowd, sfx, setPlace, setRoom, listen, listenTab, stopListening, setTempo, onended: null, onliveend: null,
    get live() { return !!live; }, get liveSource() { return live ? live.source : null; }, get canListenTab() { return canTab(); },
    get soft() {
      if (live) return live.history ? live.history.soft : !live.tk.locked || live.tk.soft;
      return mode === 'custom' && !!custom && custom.kind === 'general';
    },
    get confidence() {
      if (live) return live.history ? live.history.confidence : live.tk.locked ? live.tk.conf : 0;
      return mode === 'custom' && custom ? custom.confidence : 1;
    },
    setLiveLatency, get liveLatency() { return liveLatency; },
    get canLookAhead() { return canDelay(); },
    get lookAheadActive() { return !!live?.playGain && !paused; },
    get lookAheadFallback() { return live?.fallback ?? null; },
    tracks: TRACKS, selectTrack, get trackId() { return trackId; },
    get queued() { return queuedName; }, get paused() { return paused; }, get trackName() { return live ? (live.source === 'tab' ? 'Välilehden ääni' : 'Huoneen musiikki') : mode === 'custom' && custom ? custom.name : (meta ? meta.title : 'HIISI'); }, get context() { return ctx; }, get output() { return N && N.vol; },
    get duration() { return mode === 'custom' && custom ? custom.duration : 0; }, get position() { return mode === 'custom' && custom && cur ? st.progress * custom.duration : 0; }, get sections() { return mode === 'custom' && custom ? custom.sections : null; } };
  return api;
}

// ---------- helpers ----------
function decode(bytes, rate) { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, o = new O(2, 1, rate); return new Promise((ok, no) => { const p = o.decodeAudioData(bytes, ok, no); if (p && p.then) p.then(ok, no); }); }
function findSync(b, t) {   // strongest sample near the expected pulse (mp3 decoders add 0-50 ms)
  const d = b.getChannelData(0), n = Math.min(d.length, ((t + .15) * b.sampleRate) | 0); let m = 0, k = 0; for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > m) { m = a; k = i; } } return m > .2 ? k / b.sampleRate - 1.5 / RATE : t; }
function probe(file) { return new Promise(ok => { let u, done = false; const a = document.createElement('audio'), end = v => { if (done) return; done = true; clearTimeout(tm); a.removeAttribute('src'); if (u) URL.revokeObjectURL(u); ok(v); }, tm = setTimeout(() => end(0), 3000);
  a.preload = 'metadata'; a.onloadedmetadata = () => end(isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(0); try { u = URL.createObjectURL(file); a.src = u; } catch (e) { end(0); } }); }

// ---------- track analysis (main thread in small slices, so no Worker/CSP trouble) ----------
export async function analyse(buffer, onProgress = () => {}, opts = {}) {
  const sr = buffer.sampleRate, L = buffer.getChannelData(0), R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L;
  const FR = 500, hop = sr / FR, nf = Math.floor(L.length / hop), E = [0, 1, 2].map(() => new Float32Array(nf)), Tot = new Float32Array(nf);
  // 1) three band energies at 500 fps: low 35-140 Hz, punch 160-600 Hz, attack 1.5-6 kHz
  const co = (type, f) => { const w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / 1.4142, a0 = 1 + al, k = type === 'lp' ? (1 - c) / 2 : (1 + c) / 2; return [k / a0, (type === 'lp' ? 2 : -2) * k / a0, k / a0, -2 * c / a0, (1 - al) / a0, 0, 0]; };
  const F = [co('hp', 35), co('lp', 140), co('hp', 160), co('lp', 600), co('hp', 1500), co('lp', 6000)]; const run = (f, x) => { const y = f[0] * x + f[5]; f[5] = f[1] * x - f[3] * y + f[6]; f[6] = f[2] * x - f[4] * y; return y; };
  let clock = performance.now(); const breathe = async p => { if (performance.now() - clock > 24) { onProgress(p); await pause0(); clock = performance.now(); } };
  for (let i = 0; i < nf; i++) {
    let a = 0, b = 0, c = 0, z = 0; const s = Math.floor(i * hop), e = Math.floor((i + 1) * hop);
    for (let j = s; j < e; j++) { const x = (L[j] + R[j]) * .5 + 1e-12; const y0 = run(F[1], run(F[0], x)), y1 = run(F[3], run(F[2], x)), y2 = run(F[5], run(F[4], x)); a += y0 * y0; b += y1 * y1; c += y2 * y2; z += x * x; }
    const k = 1 / (e - s); E[0][i] = a * k; E[1][i] = b * k; E[2][i] = c * k; Tot[i] = z * k; if ((i & 255) === 0) await breathe(.6 * i / nf);
  }
  // 2) onset strength: log-energy rise over ~10 ms, all bands together = kick attack
  const on = new Float32Array(nf), rise = [new Float32Array(nf), new Float32Array(nf)], mean = E.map(e => { let s = 0; for (let i = 0; i < nf; i++) s += e[i]; return s / nf + 1e-12; }), W = [.8, 1.2, .7];
  for (let b = 0; b < 3; b++) { const e = E[b], m = mean[b] * .02, g = new Float32Array(nf); for (let i = 0; i < nf; i++) g[i] = Math.log(m + e[i]); await breathe(.62 + b * .02);
    for (let i = 5; i < nf - 4; i++) { const d = (g[i] + g[i + 1] + g[i + 2] + g[i + 3]) / 4 - (g[i - 1] + g[i - 2] + g[i - 3] + g[i - 4]) / 4; if (d > 0) on[i] += W[b] * Math.min(d, 3); if (b < 2) rise[b][i] = d; } }
  // 3) coarse tempo by autocorrelation at 100 fps
  const nc = (nf / 5) | 0, oc = new Float32Array(nc); let mu = 0; for (let i = 0; i < nc; i++) { let m = 0; for (let k = 0; k < 5; k++) m = Math.max(m, on[i * 5 + k]); oc[i] = m; mu += m; } mu /= nc; for (let i = 0; i < nc; i++) oc[i] -= mu;
  const maxLag = 230, ac = new Float32Array(maxLag); for (let l = 10; l < maxLag; l++) { let s = 0; for (let i = l; i < nc; i++) s += oc[i] * oc[i - l]; ac[l] = s / (nc - l); if (!(l & 7)) await breathe(.68 + .08 * l / maxLag); }
  const acAt = l => { const i = l | 0; return i + 1 < maxLag ? ac[i] + (ac[i + 1] - ac[i]) * (l - i) : 0; };
  let best = -1e9, bpm = 150, sum = 0, cnt = 0; for (let v = 110; v <= 200; v += .25) { const l = 6000 / v, pref = Math.exp(-(Math.log2(v / 154) ** 2) / (2 * .28 * .28)), s = (acAt(l) + .6 * acAt(2 * l) + .4 * acAt(3 * l) + .3 * acAt(4 * l)) * (.55 + .45 * pref); sum += Math.max(0, s); cnt++; if (s > best) { best = s; bpm = v; } }
  const confidence = clamp(best / (sum / cnt + 1e-9) / 6, 0, 1);
  // 4) fine tempo: comb = Fourier sums at 1, 2 and 4 cycles per beat
  const dft = f => { const w = 2 * Math.PI * f / FR, c = Math.cos(w), s = Math.sin(w); let a = 1, b = 0, x = 0, y = 0; for (let i = 0; i < nf; i++) { const v = on[i]; x += v * a; y += v * b; const t = a * c - b * s; b = a * s + b * c; a = t; } return Math.hypot(x, y); };
  const score = v => dft(v / 60) + .7 * dft(v / 30) + .5 * dft(v / 15);
  const T = nf / FR, scan = async (c, w, n, p) => { let bs = -1, bv = c; for (let i = -n; i <= n; i++) { const v = c + w * i / n, s = score(v); if (s > bs) { bs = s; bv = v; } await breathe(p); } return [bv, bs]; };
  let sc; const s1 = Math.min(.6, 12 / T); [bpm, sc] = await scan(bpm, 1.6, Math.ceil(1.6 / s1 * 2), .78); [bpm, sc] = await scan(bpm, s1, 14, .82); [bpm, sc] = await scan(bpm, s1 / 10, 10, .85);
  for (const q of [1, 2]) { const r = Math.round(bpm * q) / q; if (Math.abs(r - bpm) < Math.max(.03, 1.2 / T) && score(r) > sc * .985) { bpm = r; break; } }   // produced tracks sit on round tempos
  // 5) beat phase: fold the onset curve; a kick also has a rise in low+punch energy
  const per = 60 / bpm * FR, nb = Math.round(per), fold = new Float32Array(nb), lowF = new Float32Array(nb), hits = new Float32Array(nb);
  for (let i = 0; i < nf; i++) { const b = Math.floor((i % per) / per * nb) % nb; fold[b] += on[i]; lowF[b] += Math.sqrt(E[0][i] + E[1][i]); hits[b]++; }
  let ph = 0, pb = -1; for (let i = 0; i < nb; i++) { let o = 0, a = 0, z = 0; for (let k = -2; k <= 2; k++) o += fold[(i + k + nb) % nb] / hits[(i + k + nb) % nb] * (3 - Math.abs(k)); const w = Math.round(.045 * FR); for (let k = 2; k < w; k++) { a += lowF[(i + k) % nb] / hits[(i + k) % nb]; z += lowF[(i - k + nb) % nb] / hits[(i - k + nb) % nb]; }
    const s = o * (.35 + clamp(a / (z + 1e-9), .3, 2.2)); if (s > pb) { pb = s; ph = i; } }
  let offset = ph / nb * per / FR; await breathe(.88);
  // 6) does the constant grid hold? if not (live mix), follow the phase window by window
  const localPeak = (c, w) => { let m = 0, k = c; for (let i = Math.max(5, Math.round(c - w)); i <= c + w && i < nf - 5; i++) if (on[i] > m) { m = on[i]; k = i; } return [k, m]; };
  const strong = []; for (let b = 0; ; b++) { const c = (offset + b * 60 / bpm) * FR; if (c > nf - 6) break; strong.push(localPeak(c, 12)[1]); } const ref = strong.slice().sort((a, b) => a - b)[(strong.length * .7) | 0] || 1;
  const phaseIn = (t0, period, n, w) => { let sw = 0, sx = 0, m = 0; const h = new Float32Array(2 * w + 1); for (let b = 0; b < n; b++) { const c = Math.round((t0 + b * period) * FR); for (let k = -w; k <= w; k++) { const v = on[c + k]; if (v > ref * .4) h[k + w] += v; } }
    for (let k = 0; k < h.length; k++) if (h[k] > m) { m = h[k]; sx = k; } for (let k = Math.max(0, sx - 2), e = Math.min(h.length - 1, sx + 2), q = 0; k <= e; k++) { sw += h[k]; q += h[k] * k; if (k === e) sx = q / (sw || 1); } return [(sx - w) / FR, sw / (n * ref)]; };
  const WB = 16; let bad = 0, good = 0; const P = 60 / bpm, nBeats = Math.floor((buffer.duration - offset) / P); const fine = [];
  for (let b = 0; b + WB < nBeats; b += WB) { const [d, s] = phaseIn(offset + b * P, P, WB, 45); if (s > .6) { good++; fine.push(d); if (Math.abs(d) > .016) bad++; } }
  let mapT, mapB; const drift = good > 4 && bad / good > .18;
  if (!drift) { fine.sort((a, b) => a - b); const med = fine.length ? fine[fine.length >> 1] : 0; if (Math.abs(med) < .016) offset += med; offset -= .001; while (offset >= P) offset -= P; while (offset < 0) offset += P; mapT = [offset, offset + 1000 * P]; mapB = [0, 1000]; }
  else { // phase-locked follower, outwards from the most confident window
    let sB = 0, sS = -1; for (let b = 0; b + WB < nBeats; b += WB) { const [, s] = phaseIn(offset + b * P, P, WB, 100); if (s > sS) { sS = s; sB = b; } }
    let t0 = offset + sB * P; t0 += phaseIn(t0, P, WB, 100)[0]; const go = dir => { let t = t0, p = P, b = 0; const o = []; for (;;) { t += dir * 8 * p; b += dir * 8; if (t < 0 || t + 8 * p > buffer.duration) break; const [d, s] = phaseIn(t, p, 8, 40); if (s > .5) { t += d * .6; p = clamp(p + dir * d * .035, P * .93, P * 1.07); } o.push([t, b]); } return o; };
    const all = [...go(-1).reverse(), [t0, 0], ...go(1)], b0 = Math.ceil(all[0][0] / P / 4) * 4 - all[0][1]; mapT = all.map(a => a[0]); mapB = all.map(a => a[1] + b0); }
  const tOf = b => { let a = 0, z = mapB.length - 1; while (z - a > 1) { const m = (a + z) >> 1; if (mapB[m] <= b) a = m; else z = m; } return mapT[a] + (mapT[z] - mapT[a]) * (b - mapB[a]) / (mapB[z] - mapB[a]); };
  const bOf = t => { let a = 0, z = mapT.length - 1; while (z - a > 1) { const m = (a + z) >> 1; if (mapT[m] <= t) a = m; else z = m; } return mapB[a] + (mapB[z] - mapB[a]) * (t - mapT[a]) / (mapT[z] - mapT[a]); };
  await breathe(.91);
  // 7) kick onsets (free of the grid, so rolls and triplets count)
  const lowAfter = new Float32Array(nf); { let s = 0; const w = 40; for (let i = nf - 1; i >= 0; i--) { s += E[0][i] + E[1][i]; if (i + w < nf) s -= E[0][i + w] + E[1][i + w]; lowAfter[i] = s / w; } }
  const la = []; for (let b = 0; b < strong.length; b++) { const c = Math.round((offset + b * P) * FR); if (c < nf) la.push(lowAfter[c]); } la.sort((a, b) => a - b); const lref = la[(la.length * .7) | 0] || 1e-6;
  // a hat, clap or lead note lacks the low + punch jump that kicks on the grid show
  const peakRise = (r, i) => { let m = 0; for (let k = -6; k <= 8; k++) if (r[i + k] > m) m = r[i + k]; return m; };
  const gridT = b => drift ? tOf(mapB[0] + b) : offset + b * P, ra = [], rb = []; for (let b = 0; b < strong.length; b++) { const c = Math.round(gridT(b) * FR); if (c < 8 || c > nf - 10) continue; if (localPeak(c, 12)[1] > ref * .7 && lowAfter[c] > lref * .5) { ra.push(peakRise(rise[0], c)); rb.push(peakRise(rise[1], c)); } }
  const med = a => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0, r0 = med(ra), r1 = med(rb);
  const kicks = [], vel = []; for (let i = 6; i < nf - 6; i++) { const v = on[i]; if (v < ref * .42 || v < on[i - 1] || v < on[i + 1] || lowAfter[i] < lref * .22) continue; const t = i / FR - .001, gb = bOf(t), onGrid = Math.abs(gb - Math.round(gb)) * P < .03, need = onGrid ? .3 : .68;   // off-beat hits (rolls) must look like full kicks
    if (peakRise(rise[0], i) < r0 * need || peakRise(rise[1], i) < r1 * need || (!onGrid && v < ref * .68)) continue; const n = kicks.length;
    if (n && t - kicks[n - 1] < .075) { if (v > vel[n - 1] * ref * 1.05) { kicks[n - 1] = t; vel[n - 1] = v / ref; } continue; } kicks.push(t); vel.push(v / ref); }
  let proof = 0, prf = null; { const n = Math.max(0, Math.floor((buffer.duration - gridT(0)) / P) - 1), er = new Float32Array(n).fill(9), am = new Float32Array(n), lf = new Float32Array(n); let q = 0;
    for (let b = 0; b < n; b++) { const t = gridT(b); while (q < kicks.length && kicks[q] < t - .02) q++; for (let i = q; i < kicks.length && kicks[i] < t + .02; i++) if (vel[i] > .55 && er[b] > 1) { er[b] = kicks[i] - t; am[b] = Math.sqrt(lowAfter[Math.round(t * FR)] || 0); } let e = 0, z = 0; for (let i = Math.round(t * FR), k = 0; k < 120 && i < nf; k++, i++) { e += E[0][i]; z += Tot[i]; } lf[b] = e / (z + 1e-9); }
    for (let s0 = 0; s0 + 24 <= n; s0 += 4) { let h = 0, m = 0, v = 0, x0 = 0, x1 = 0, l = 0; for (let b = s0; b < s0 + 24; b++) if (er[b] < 1) { h++; m += er[b]; } m /= h || 1; for (let b = s0; b < s0 + 24; b++) { if (er[b] < 1) v += (er[b] - m) ** 2; if (b & 1) x1 += am[b]; else x0 += am[b]; l += lf[b] / 24; } v = Math.sqrt(v / (h || 1)); const even = Math.min(x0, x1) / (Math.max(x0, x1) + 1e-9), ok = h >= 21 && v < .0048 && even > .6 && l > .13; if (!prf || h - v * 1000 > prf[0] - prf[1]) prf = [h, v * 1000, even, l]; if (ok) proof++; } }
  if (opts.debug) console.log('proof', proof, prf && prf.map(v => v.toFixed(2)).join(' '));
  if (proof < 2 && !opts.hard) return analyseGeneral(buffer, L, R, sr, opts.bpm, breathe);   // no four-on-the-floor kick: treat it as a song played by people
  for (let i = 0; i < vel.length; i++) vel[i] = clamp(.35 + .65 * vel[i], 0, 1);
  // 8) bars: kick presence + loudness, downbeat from where things change
  const lastB = (() => { let b = 0; while (tOf(b + 1) < buffer.duration) b++; return b; })(), pres = new Float32Array(lastB + 1), loud = new Float32Array(lastB + 1), lowB = new Float32Array(lastB + 1); let kp = 0;
  for (let b = 0; b <= lastB; b++) { const a = tOf(b), z = tOf(b + 1); while (kp < kicks.length && kicks[kp] < a - .035) kp++; for (let q = kp; q < kicks.length && kicks[q] < a + .035; q++) if (vel[q] > .72) pres[b] = 1; let s = 0, l = 0, n = 0; for (let i = Math.max(0, Math.round(a * FR)), e = Math.min(nf, Math.round(z * FR)); i < e; i++) { s += Tot[i]; l += E[0][i]; n++; } loud[b] = 10 * Math.log10(s / Math.max(1, n) + 1e-9); lowB[b] = l / Math.max(1, n); }
  const srt = Array.from(lowB).sort((a, b) => a - b), lowRef = srt[(srt.length * .75) | 0], beatK = pres.map((p, i) => p && lowB[i] > lowRef * .28 ? 1 : 0);
  let dbeat = 0, ds = -1; for (let o = 0; o < 4; o++) { let s = 0; for (let b = o; b + 4 <= lastB; b += 4) { let ka = 0, kb = 0, lA = 0, lb = 0; for (let k = 0; k < 4; k++) { const p = b - 1 - k; ka += p < 0 ? 0 : beatK[p]; kb += beatK[b + k]; lA += p < 0 ? loud[b + k] : loud[p]; lb += loud[b + k]; } s += Math.abs(ka - kb) ** 2 * 1.5 + Math.min(4, Math.abs(lA - lb) / 4) ** 2 * .5; } if (s > ds * 1.02) { ds = s; dbeat = o; } }
  mapB = mapB.map(b => b - dbeat + 4); const nBars = Math.max(1, Math.floor((lastB - dbeat) / 4)), bk = [], bl = []; const bar0 = 1;   // first full bar starts at beat 4
  for (let i = 0; i < nBars; i++) { let k = 0, l = 0; for (let j = 0; j < 4; j++) { k += beatK[dbeat + i * 4 + j] || 0; l += loud[dbeat + i * 4 + j]; } bk.push(k >= 2 ? 1 : 0); bl.push(l / 4); }
  for (let i = 1; i + 1 < nBars; i++) if (bk[i] !== bk[i - 1] && bk[i - 1] === bk[i + 1]) bk[i] = bk[i - 1];
  // 9) name the sections
  const runs = []; for (let i = 0; i < nBars; i++) { const r = runs[runs.length - 1]; if (r && r.k === bk[i]) r.b = i + 1; else runs.push({ k: bk[i], a: i, b: i + 1 }); }
  for (let i = 1; i + 1 < runs.length; i++) if (!runs[i].k && runs[i].b - runs[i].a < 4) { runs[i - 1].b = runs[i + 1].b; runs.splice(i, 2); i--; }
  // builds often carry a light kick or a roll: the drop begins where the full low end is back
  const lowBar = bk.map((_, i) => { let l = 0; for (let j = 0; j < 4; j++) l += lowB[dbeat + i * 4 + j] || 0; return l / 4; });
  for (let i = 1; i < runs.length; i++) { const r = runs[i]; if (!r.k || runs[i - 1].k) continue; const m = lowBar.slice(r.a, r.b).sort((a, b) => a - b)[(r.b - r.a) * .6 | 0] * .72; let q = r.a; while (q + 1 < r.b && !(lowBar[q] >= m && lowBar[q + 1] >= m)) q++; if (q - r.a <= 16 && r.b - q >= 4) { r.a = q; runs[i - 1].b = q; } }
  const S = [], add = (name, a, b) => { if (b > a) S.push({ name, b0: a * 4 + 4, b1: b * 4 + 4 }); }; let drops = 0;
  runs.forEach((r, i) => { const len = r.b - r.a;
    if (!r.k) { if (i === runs.length - 1) return add('break', r.a, r.b); const bu = len >= 12 ? 8 : len >= 6 ? 4 : Math.max(1, len >> 1); add(i === 0 && len <= 16 ? 'intro' : 'break', r.a, r.b - bu); add('build', r.b - bu, r.b); return; }
    if (i === 0) { let a = r.a; const first = Math.min(len, runs.length > 1 ? 32 : 16); add('intro', a, a + first); a += first; for (let q = 0; a < r.b; q++, a += 16) add(q & 1 ? 'raw' : 'drop', a, Math.min(r.b, a + 16)); return; }
    for (let a = r.a, q = 0; a < r.b; q++) { let e = Math.min(r.b, a + 16); if (r.b - e < 4) e = r.b; add(q & 1 ? 'raw' : (drops++ & 1 ? 'drop2' : 'drop'), a, e); a = e; } });
  if (!S.length) add('drop', 0, nBars); if (S[0].b0 > 0) S[0].b0 = Math.min(S[0].b0, 0); S[S.length - 1].b1 = Math.max(S[S.length - 1].b1, lastB - dbeat + 5);
  const ls = bl.slice().sort((a, b) => a - b), hi = ls[(ls.length * .9) | 0], base = { intro: .5, break: .25, build: .6, raw: .85, drop: .93, drop2: 1 }; let si = 0;
  const energy = bl.map((l, i) => { while (si + 1 < S.length && S[si + 1].b0 <= i * 4 + 4) si++; const s = S[si], rel = clamp(1 + (l - hi) / 14, 0, 1), u = s.name === 'build' ? (i * 4 + 4 - s.b0) / Math.max(4, s.b1 - s.b0) : 0; return clamp(base[s.name] * (.6 + .4 * rel) + u * .3, 0, 1); });
  onProgress(1); let sq = 0; for (let i = 0; i < nf; i++) sq += Tot[i]; const rms = Math.sqrt(sq / nf), gain = clamp(.25 / (rms + 1e-6), .5, 1.25);
  return { kind: 'hard', nov: { v: on, dt: 1 / FR, t0: -.001 }, hits: kicks, hv: vel, bpm, offset, confidence: clamp(.6 + .4 * confidence, 0, 1), drift, mapT, mapB, kicks, vel, sections: S, energy, bar0, gain, rms, downbeat: tOf(4) };
}

// ---------- live listening: microphone -> band levels -> beat tracker ----------
// Self-contained on purpose: its source text is also sent to the AudioWorklet. 200 frames/s, 5 band levels + total.
export function frontEnd(sr) {
  const co = (hp, f) => { const w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / 1.4142, a0 = 1 + al, k = hp ? (1 + c) / 2 : (1 - c) / 2; return [k / a0, (hp ? -2 : 2) * k / a0, k / a0, -2 * c / a0, (1 - al) / a0, 0, 0]; };
  const run = (f, x) => { const y = f[0] * x + f[5]; f[5] = f[1] * x - f[3] * y + f[6]; f[6] = f[2] * x - f[4] * y; return y; };
  const B = [[40, 130], [100, 280], [300, 1000], [1000, 4000], [5000, 11000]].map(([a, b]) => [co(true, a), co(false, Math.min(b, sr * .45))]), hop = sr / 200, e = new Float64Array(6);
  let n = 0, edge = hop, cnt = 0;
  return { push(x, out) { let k = 0; for (let i = 0; i < x.length; i++) { const v = x[i] + 1e-10; for (let b = 0; b < 5; b++) { const y = run(B[b][1], run(B[b][0], v)); e[b] += y * y; } e[5] += v * v; cnt++; if (++n >= edge) { edge += hop; for (let b = 0; b < 6; b++) { out[k++] = e[b] / cnt; e[b] = 0; } cnt = 0; } } return k; } };   // returns floats written
}

// Stream time is the absolute frame number / 200. No PCM is kept here.
const HIST_N = 1024, MASK = HIST_N - 1;
const LIVE_SECTIONS = ['intro', 'break', 'build', 'drop', 'drop2', 'raw'];
class LiveHistory {
  constructor() {
    for (const key of ['P', 'secK', 'len', 'energy', 'level', 'conf', 'atk', 'sub', 'rise', 'roll', 'hit']) {
      this[key] = new Float32Array(HIST_N);
    }
    this.beat = new Float64Array(HIST_N);
    this.dropTime = new Float64Array(HIST_N);
    this.section = new Uint8Array(HIST_N);
    this.flags = new Uint8Array(HIST_N);
    this.lastHit = -1; this.soft = true; this.confidence = 0;
  }
  record(k) {
    const n = k.n, i = n & MASK, prev = (n - 1) & MASK;
    const section = LIVE_SECTIONS.indexOf(k.section), beat = k.beatAt(k.time);
    this.beat[i] = beat; this.P[i] = k.P;
    this.section[i] = section; this.secK[i] = k.secK; this.len[i] = k.secLen;
    this.flags[i] = k.locked | k.soft << 1 | k.sound << 2;
    this.conf[i] = k.conf; this.level[i] = k.level;
    this.energy[i] = k.intensity(.005, Math.max(0, beat - k.secK));
    this.sub[i] = k.kickSub; this.rise[i] = k.hiRise;
    this.atk[i] = this.atk[prev] * ATK_DECAY;
    this.roll[i] = this.roll[prev] * ROLL_DECAY;
    this.hit[i] = this.dropTime[i] = 0;
    if (k.hit) {
      // Move the transient back from the peak detector's decision to its onset.
      const start = clamp(Math.round(k.recent[k.recent.length - 1].t * 200), Math.max(1, n - 60), n);
      this.pulse(start, n, k.hit, k.rollHit);
    }
    k.events.length = 0;
    if ((section === 3 || section === 4) && (this.section[prev] !== section || this.secK[prev] !== k.secK)) {
      const t = k.beatTime(k.secK);
      if (t > 0 && t <= k.time && t > k.time - LOOKAHEAD_SEC) this.stampDrop(k, section, t);
    }
  }
  pulse(start, end, hit, roll) {
    this.hit[start & MASK] = hit;
    for (let f = start; f <= end; f++) {
      const j = f & MASK;
      this.atk[j] = Math.max(this.atk[j], hit); hit *= ATK_DECAY;
      if (roll) { this.roll[j] = roll; roll *= ROLL_DECAY; }
    }
  }
  stampDrop(k, section, t) {
    // Keep the fractional boundary even when the beat falls between two frames.
    const start = Math.floor(t * 200), n = k.n;
    this.dropTime[start & MASK] = t;
    for (let f = Math.max(1, start - 10); f <= Math.min(n, start + 10); f++) {
      const j = f & MASK;
      if (this.hit[j]) {
        this.hit[j] = 0;
        for (let q = f; q < start; q++) this.atk[q & MASK] = this.atk[(q - 1) & MASK] * ATK_DECAY;
      }
    }
    this.pulse(start, n, 1, 0);
    let energy = this.energy[(start - 1) & MASK];
    for (let f = start; f <= n; f++) {
      const j = f & MASK;
      this.section[j] = section; this.secK[j] = k.secK; this.len[j] = k.secLen;
      this.P[j] = k.P; this.beat[j] = k.secK + (f / 200 - t) / k.P;
      this.flags[j] = this.flags[n & MASK]; this.conf[j] = k.conf;
      energy += (Math.max(energy, k.energy, k.soft ? .55 : .9) - energy) * .045;
      this.energy[j] = energy;
    }
    k.energy = energy;
  }
  read(st, time, n) {
    st.playing = st.live = true; st.custom = st.kickNow = false;
    if (time < .005 || !n) {
      st.section = 'intro'; st.sectionLen = 64; st.locked = false; st.bpm = 150;
      st.beat = st.sectionBeat = st.progress = st.energy = st.level = 0;
      st.kick = st.kickAtk = st.kickSub = st.hiRise = st.kickRoll = 0;
      return;
    }
    const s = Math.min(time, n / 200);
    let frame = clamp(Math.floor(s * 200), Math.max(1, n - MASK), n);
    if (this.dropTime[frame & MASK] > s) frame--;
    const i = frame & MASK, P = this.P[i], flags = this.flags[i];
    st.locked = !!(flags & 1); this.soft = !st.locked || !!(flags & 2);
    this.confidence = st.locked ? this.conf[i] : 0;
    st.bpm = st.locked ? 60 / P : 150;
    st.beat = this.beat[i] + (s - frame / 200) / P;
    st.section = LIVE_SECTIONS[this.section[i]];
    st.sectionBeat = Math.max(0, st.beat - this.secK[i]); st.sectionLen = this.len[i];
    st.energy = this.energy[i]; st.level = this.level[i];
    st.kickAtk = this.atk[i]; st.kickSub = this.sub[i]; st.hiRise = this.rise[i]; st.kickRoll = this.roll[i];
    st.kick = 0;
    // A render can span several 5 ms frames. Emit each audible hit only once.
    for (let f = frame, end = Math.max(1, frame - 140, n - MASK); f >= end; f--) {
      const j = f & MASK;
      if (!this.hit[j]) continue;
      const age = s - (this.dropTime[j] || f / 200);
      st.kick = this.hit[j] * Math.exp(-age / KICK_TAU);
      st.kickNow = f > this.lastHit && age < .15;
      this.lastHit = Math.max(f, this.lastHit);
      break;
    }
    if (this.section[i] <= 2) {
      if (st.section === 'build') st.sectionLen = Math.max(st.sectionLen, st.sectionBeat + 9);
      const end = Math.min(n, Math.floor((s + LOOKAHEAD_SEC) * 200));
      for (let f = frame + 1; f <= end; f++) {
        const t = this.dropTime[f & MASK];
        if (t <= s || t > s + LOOKAHEAD_SEC) continue;
        const left = (t - s) / P;
        st.section = 'build';
        st.sectionLen = Math.max(8, Math.round(st.sectionBeat + left));
        st.sectionBeat = st.sectionLen - left;
        break;
      }
    }
    st.progress = Math.min(1, st.sectionBeat / st.sectionLen);
  }
}

// Beat tracker fed with frames of frontEnd (times in seconds of microphone stream). Pure logic, no browser APIs.
const LOG_WEIGHT = [.7, 1.1, .4, 1.3], LIN_WEIGHT = [.8, 1.2, .3, 1];
const ATK_DECAY = Math.exp(-.005 / ATK_TAU), ROLL_DECAY = Math.exp(-.005 / ROLL_TAU);
export class LiveTracker {
  constructor() {
    const N = this.N = 4096; this.n = 0; this.lg = [0, 1, 2, 3, 4].map(() => new Float32Array(N)); this.am = [0, 1, 2, 3, 4].map(() => new Float32Array(N)); this.on = new Float32Array(N); this.ls = new Float32Array(N); this.db = new Float32Array(N); this.sh = new Float32Array(N); this.gb = [0, 1, 2].map(() => new Float32Array(N)); this.soft = false; this.manual = 0; this.votes = []; this.conf = 0; this.quietAt = 0; this.lag = 0; this.heard = 0;
    this.avg = new Float64Array(5).fill(1e-9); this.sm = new Float64Array(5).fill(1e-9); this.floor = new Float64Array(5).fill(1e-6); this.snr = new Float64Array(5); this.top = new Float64Array(5).fill(1e-6);
    this.ref = 1.5; this.lastOn = -9; this.recent = []; this.events = [];                    // onsets waiting for the display
    this.kickAtk = this.kickSub = this.hiRise = this.kickRoll = 0;
    this.hit = this.rollHit = this.density = this.hiFast = this.hiSlow = this.bscore = 0;
    this.lastStrong = -1; this.quietFrames = 0; this.returnAt = -1;
    this.locked = false; this.P = .4; this.T0 = 0; this.K0 = 0; this.match = []; this.lastMatch = -99; this.cand = null; this.mis = 0; this.slip = 0; this.evalK = 0; this.lockT = 0;
    this.kick = 0; this.sus = 0; this.q = new Float32Array(16); this.lvKick = -60;               // reference kick strength, sustain and level
    this.section = 'intro'; this.secK = 0; this.secLen = 64; this.calm = 0; this.run = 0; this.lastKickK = -99; this.calmK = 0; this.drops = 0; this.buildLen = 0; this.dropPend = null;
    this.lev = -90; this.levP = 1e-9; this.max30 = new Float32Array(32).fill(-90); this.maxDb = -90; this.minDb = -90; this.hist = []; this.silentAt = 0; this.sound = false; this.energy = .1; this.level = 0;
  }
  get time() { return this.n / 200; }
  push(f, len) { for (let i = 0; i + 5 < len; i += 6) this.frame(f, i); }
  frame(f, o) {
    const n = this.n++, M = this.N - 1, j = n & M;
    for (let b = 0; b < 5; b++) { const e = f[o + b] + 1e-13;
      this.avg[b] += (e - this.avg[b]) * (n < 400 ? .02 : .0008); this.sm[b] += (e - this.sm[b]) * .03; const s = this.sm[b];
      if (n < 60) this.floor[b] = s * .03; else this.floor[b] = s < this.floor[b] ? s : this.floor[b] * 1.00006; this.snr[b] = clamp((10 * Math.log10(this.avg[b] / this.floor[b]) - 2.5) / 6, .3, 1);   // floor creeps up 1 dB / 20 s
      const a = Math.sqrt(e); this.am[b][j] = a; this.top[b] = Math.max(this.top[b] * .99992, Math.sqrt(s)); this.lg[b][j] = Math.log(e + this.avg[b] * .02); }
    const d = 10 * Math.log10(f[o + 5] + 1e-13); this.db[j] = d; this.levP += (f[o + 5] - this.levP) * .025; this.lev = 10 * Math.log10(this.levP + 1e-13);
    if (n % 200 === 0) { this.max30[(n / 200) & 31] = -90; let m = -90; for (let i = 0; i < 32; i++) m = Math.max(m, this.max30[i]); this.maxDb = m; } const mi = ((n / 200) | 0) & 31; if (this.lev > this.max30[mi]) { this.max30[mi] = this.lev; if (this.lev > this.maxDb) this.maxDb = this.lev; }
    this.minDb = this.lev < this.minDb || n < 100 ? this.lev : this.minDb + .0008; this.level = clamp((this.lev + 72) / 52, 0, 1);
    if (this.lev > -74 && (this.lev > this.maxDb - 26 || this.locked && this.lev > this.maxDb - 32)) this.silentAt = n; this.sound = n - this.silentAt < 500 && this.lev > -78;
    this.dynamics(j, d);
    if (n < 16) return;
    // onset strength at frame c: log rise (tempo) and linear rise (how big is it really)
    const c = n - 3; let v = 0, lin = 0, W = 0, V = 0, low = 0; const wl = LOG_WEIGHT, wn = LIN_WEIGHT;
    for (let b = 0; b < 4; b++) { const L = this.lg[b], A = this.am[b]; let p = 0, q = 0, x = 0, y = 0; for (let k = 0; k < 4; k++) { p += L[(c + k) & M]; q += L[(c - 1 - k) & M]; x += A[(c + k) & M]; y += A[(c - 1 - k) & M]; }
      const r = this.snr[b]; if (p > q) { const u = wl[b] * r * Math.min((p - q) / 4, 3); v += u; if (b < 2) low += u; } if (x > y) lin += wn[b] * r * (x - y) / 4 / this.top[b]; W += wn[b] * r; V += wl[b] * r; }
    v *= 3 / V; low *= 3 / V;
    const g5 = n - 6; for (let b = 0; b < 3; b++) this.gb[b][g5 & M] = 0; for (let b = 0; b < 5; b++) { const L = this.lg[b]; let d = 0; for (let k = 0; k < 6; k++) d += L[(g5 + k) & M] - L[(g5 - 1 - k) & M]; if (d > 0) this.gb[b < 2 ? 0 : b < 3 ? 1 : 2][g5 & M] += this.snr[b] * Math.min(d / 6, 2.5); }
    this.on[c & M] = v; this.sh[c & M] = low / (v + 1e-6); this.ls[c & M] = W > .01 ? lin / W : 0;
    const t = c - 3, u = this.on[t & M];   // local maximum = onset
    if (u > this.ref * .3 && t - this.lastOn > 13) { let ok = true; for (let k = 1; k <= 3; k++) if (this.on[(t - k) & M] > u || this.on[(t + k) & M] >= u) ok = false; if (ok) this.onset(t, u); }
    this.ref *= .99995;
    if (this.sound) this.quietAt = 0; else if (!this.quietAt) this.quietAt = n;
    if (this.manual && this.quietAt && n - this.quietAt > 100) { this.manual = 0; this.unlock(); }   // a pause = the song changed
    if (n % 300 === 150 && n > 1500 && (!this.locked || this.soft)) this.softEstimate();
    if (this.returnAt >= 0) {
      if (n - this.returnAt >= 46) this.checkReturn();
      else if (this.locked && this.beatTime(this.evalK) >= this.returnAt / 200 - .06) return;
    }
    if (this.locked && this.soft) { const k = this.evalK; if (this.time > this.beatTime(k) + .05) { this.softBeat(k); this.evalK++; } } else if (this.locked) { const k = this.evalK, tb = this.beatTime(k); if (this.time > tb + .235) { this.beat(k, tb); this.evalK++; } }
    if (n % (this.locked && !this.soft ? 200 : 80) === 0 && n > 600) this.estimate();
  }
  beatTime(k) { return this.T0 + (k - this.K0) * this.P; }
  beatAt(t) { return this.K0 + (t - this.T0) / this.P; }
  dynamics(j, db) {
    this.hit = this.rollHit = 0;
    this.kickAtk *= ATK_DECAY; this.kickRoll *= ROLL_DECAY;
    this.density *= .994;
    const lo = this.am[0][j], mid = this.am[1][j];
    const share = (lo + .35 * mid) / Math.sqrt(this.levP + 1e-12);
    const bass = .68 * lo / this.top[0] * this.snr[0] + .32 * mid / this.top[1] * this.snr[1];
    const sub = this.sound ? clamp(1.25 * bass, 0, 1) * clamp((share - .10) * 3, 0, 1) * clamp((db + 74) / 18, 0, 1) : 0;
    this.kickSub += (sub - this.kickSub) * (sub > this.kickSub ? .181 : .069);

    // Compare the last beat of treble with the last few bars.
    const hi = this.am[4][j] + .35 * this.am[3][j];
    this.hiFast += (hi - this.hiFast) * .014;
    this.hiSlow += (hi - this.hiSlow) * (this.n < 400 ? .014 : .001);
    const rising = clamp((this.hiFast / (this.hiSlow + .00001) - 1) * 1.5, 0, 1);
    const busy = clamp((this.density - 2) / 5, 0, 1);
    const build = this.section === 'build', low = 1 - this.kickSub;
    let target = .34 * rising + .34 * busy + .17 * low * Math.max(busy, rising);
    if (build || this.section === 'break') target += Math.min(.25, this.bscore * .13);
    if (build) target = Math.max(target, this.rolled ? .86 : .5 + .4 * busy);
    if (db < Math.max(-72, this.maxDb - 26)) {
      this.quietFrames++;
      target = this.quietFrames < 240 && this.hiRise > .42 ? Math.max(this.hiRise, .9) : 0;
    } else {
      if (this.quietFrames >= 30 && this.quietFrames < 240 && this.hiRise > .52) this.returnAt = this.n - 1;
      this.quietFrames = 0;
    }
    this.hiRise += (Math.min(1, target) - this.hiRise) * (target > this.hiRise ? .016 : .009);
  }
  checkReturn() {
    // A riser may have supplied only a soft grid, or none at all.
    const t = this.returnAt / 200;
    this.returnAt = -1;
    if (this.manual || this.kickSub < .4 || this.lev < this.maxDb - 7 || this.punch(t) < .7) return;
    const k = Math.round(this.beatAt(t));
    if (this.locked && !this.soft && this.section.startsWith('drop') && this.secK === k) return;
    if (!this.locked || this.soft) {
      const period = this.cand?.P || this.P;
      this.lock({ P: period, phase: t });
    }
    this.K0 = k; this.T0 = t; this.evalK = k + 1; this.lastMatch = t;
    this.match.length = 0;
    this.sus = this.sustain(t); this.lvKick = this.lev;
    this.kick = this.recent.length ? this.recent[this.recent.length - 1].ls : .3;
    this.beginDrop(k);
  }
  beginDrop(k) {
    const long = this.buildLen >= 24 || this.calm >= 88;
    this.setSection(long && this.drops > 0 ? 'drop2' : 'drop', k, 64);
    this.drops++; this.rolled = false; this.dropCheck = k; this.q.fill(0); this.q[k & 15] = 1;
    this.lastKickK = k; this.calm = this.mis = this.bscore = 0;
  }
  onset(t, v) {
    this.lastOn = t; const M = this.N - 1, a = this.on[(t - 1) & M], b = this.on[(t + 1) & M], sub = clamp((a - b) / (2 * (a - 2 * v + b) || 1), -.5, .5), low = this.sh[t & M], T = (t + sub) / 200 + this.lag - .0005 - .017 * clamp((low - .15) / .8, 0, 1) ** 2;   // low bands answer later than the click
    let ls = 0; for (let k = -2; k <= 3; k++) ls = Math.max(ls, this.ls[(t + k) & M]);
    if (v > this.ref) this.ref += (v - this.ref) * .25; const e = { t: T, v: v / this.ref, ls, sh: low }; this.recent.push(e); if (this.recent.length > 260) this.recent.shift(); if (this.events.length < 32) this.events.push(e);
    if (this.sound) {
      this.hit = clamp(e.v * 1.15, 0, 1);
      this.kickAtk = Math.max(this.kickAtk, this.hit);
      this.density += this.hit;
      if (e.v >= .48) {
        if (t - this.lastStrong <= 56 && this.lastStrong >= 0) this.kickRoll = this.rollHit = 1;
        this.lastStrong = t;
      }
    }
    if (!this.locked || this.soft) return; const x = this.beatAt(T), k = Math.round(x), err = (x - k) * this.P;
    if (Math.abs(err) < .045 && e.v > .4 && ls > this.kick * .4) { this.match.push([k, T, e.v]); if (this.match.length > 160) this.match.shift(); this.lastMatch = T; this.fit(T); }
  }
  fit(now) {   // recency weighted least squares line through matched kicks = tempo and phase
    const m = this.match; if (m.length < 6) return; let lastErr = 0, ln = 0; for (let i = m.length - 1; i >= 0 && ln < 8; i--, ln++) lastErr += m[i][1] - this.beatTime(m[i][0]); lastErr /= ln; this.slip += (Math.abs(lastErr) - this.slip) * .25; const tau = clamp(.075 / (this.slip + .001), 3, 14);
    let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, x0 = 1e9, x1 = -1e9; const k0 = m[m.length - 1][0];
    for (let i = 0; i < m.length; i++) { const r = m[i][1] - this.beatTime(m[i][0]) - lastErr, w = m[i][2] * Math.exp((m[i][1] - now) / tau) / (1 + (r / .008) ** 2), x = m[i][0] - k0, y = m[i][1] - now; sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y; if (w > .05) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }
    const mx = sx / sw, my = sy / sw, den = sxx - sw * mx * mx; let P = this.P; if (den > 1e-6 && x1 - x0 >= 7) { const s = (sxy - sw * mx * my) / den; if (Math.abs(s / this.P - 1) < .04) P += (s - P) * (x1 - x0 > 14 ? 1 : .4); }
    if (x1 - x0 > 24) { const Q = 60 / Math.round(60 / P); if (Math.abs(Q - P) * (x1 - x0) < .008 && Math.abs(Q / P - 1) < .0008) P = Q; }   // produced tracks sit on whole tempos
    this.P = clamp(P, .298, .55); this.T0 = now + my + (0 - mx) * this.P; this.K0 = k0;
  }
  estimate(short) {   // tempo + phase of the last seconds from the onset curve
    if (!this.sound) { this.cand = null; if (this.locked && (this.soft ? this.n - this.quietAt > 1600 : this.time - this.lastMatch > 50)) this.unlock(); return; }
    const hard = this.locked && !this.soft;
    if (!hard && !short) { this.estimate(true); if (this.locked && !this.soft || this.cand && this.cand.t === this.time) return; }   // last 4 s first (kicks just came in), then 8.5 s
    const M = this.N - 1, end = this.n - 4, W = Math.min(hard ? 1000 : short ? 800 : 1700, end - 20, this.n - (this.heard || 0)); if (W < 600) return; const s0 = end - W, nc = W >> 1, oc = this.oc || (this.oc = new Float32Array(1024)); let mu = 0;
    for (let i = 0; i < nc; i++) { const a = Math.min(this.on[(s0 + 2 * i) & M], this.ref * 1.3), b = Math.min(this.on[(s0 + 2 * i + 1) & M], this.ref * 1.3); oc[i] = a > b ? a : b; mu += oc[i]; } mu /= nc; for (let i = 0; i < nc; i++) oc[i] -= mu;
    const ac = this.ac || (this.ac = new Float32Array(260)), top = Math.min(259, nc - 60); let z = 1e-9; for (let i = 0; i < nc; i++) z += oc[i] * oc[i]; z /= nc; ac.fill(0); for (let l = 12; l <= top; l++) { let s = 0; for (let i = l; i < nc; i++) s += oc[i] * oc[i - l]; ac[l] = s / (nc - l) / z; }
    const at = l => { const i = l | 0; return i + 1 <= top ? ac[i] + (ac[i + 1] - ac[i]) * (l - i) : 0; }; let best = -1e9, bpm = 150; for (let v = 110; v <= 200; v += .5) { const l = 6000 / v, p = Math.exp(-(Math.log2(v / 154) ** 2) / .16), s = (at(l) + .7 * at(2 * l) + .4 * at(3 * l) + .4 * at(4 * l)) * (.5 + .5 * p); if (s > best) { best = s; bpm = v; } }
    const on = this.on, cap = this.ref * 1.3, dft = f => { const w = 2 * Math.PI * f / 200, c = Math.cos(w), s = Math.sin(w); let a = 1, b = 0, x = 0, y = 0; for (let i = 0; i < W; i++) { let v = on[(s0 + i) & M]; if (v > cap) v = cap; x += v * a; y += v * b; const t = a * c - b * s; b = a * s + b * c; a = t; } return Math.sqrt(x * x + y * y); }, sc = v => dft(v / 60) + .7 * dft(v / 30) + .5 * dft(v / 15);
    let bs = -1, bv = bpm; for (let i = -7; i <= 7; i++) { const v = bpm + i * .35, s = sc(v); if (s > bs) { bs = s; bv = v; } } bpm = bv; for (let i = -3; i <= 3; i++) { const v = bpm + i * .1, s = sc(v); if (s > bs) { bs = s; bv = v; } } bpm = bv;
    // phase: fold; the kick side also gains energy after the hit
    const per = 12000 / bpm, nb = Math.round(per), fo = new Float32Array(nb), en = new Float32Array(nb); for (let i = 0; i < W; i++) { const b = Math.floor((i % per) / per * nb) % nb, q = (s0 + i) & M; fo[b] += Math.min(on[q], cap); en[b] += this.snr[0] * this.am[0][q] / this.top[0] + 1.2 * this.snr[1] * this.am[1][q] / this.top[1] + .6 * this.am[3][q] / this.top[3] * this.snr[3]; }
    let ph = 0, pb = -1, tot = 0; for (let i = 0; i < nb; i++) { tot += fo[i]; let o = 0, a = 0, d = 0; for (let k = -2; k <= 2; k++) o += fo[(i + k + nb) % nb] * (3 - Math.abs(k)); for (let k = 2; k < 11; k++) { a += en[(i + k) % nb]; d += en[(i - k + nb) % nb]; } const s = o * (.4 + clamp(a / (d + 1e-9), .3, 2.5)); if (s > pb) { pb = s; ph = i; } }
    let sw = 0, sp = 0; for (let k = -3; k <= 3; k++) { const w = fo[(ph + k + nb) % nb]; sw += w; sp += w * k; } const phase = (s0 + (ph + .5 + sp / (sw || 1)) * per / nb) / 200 - .0035, P = 60 / bpm;
    const hits = (t0, p) => { let h = 0, m = 0; for (let t = t0 - Math.floor((t0 - s0 / 200) / p) * p; t < end / 200 - .02; t += p) { let x = 0; const c = Math.round((t + .0035) * 200); for (let k = -5; k <= 5; k++) x = Math.max(x, on[(c + k) & M]); m++; if (x > this.ref * .42) h++; } return m ? h / m : 0; };
    const hit = hits(phase, P), contrast = sw / 7 / (tot / nb + 1e-9), c = { P, phase, hit, contrast, best, t: this.time }, wrap = (a, p) => a - Math.round(a / p) * p, o = this.cand, clear = hit > .62 && contrast > 1.7 && best > .35;
    const agree = o && clear && Math.abs(o.P / P - 1) < .012 && Math.abs(wrap(phase - o.phase, P)) < .028; if (clear) this.cand = c; else if (!short) this.cand = null; if (agree) c.n = (o.n || 1) + 1; else c.n = 1; this.dbg = c;
    if (!hard) { if (c.n >= 3 && this.proof(c) && (!this.manual || Math.abs(P / this.manual - 1) < .04)) this.lock(c); return; }
    // already locked: does the music disagree with our grid? (next song)
    const off = Math.abs(wrap(phase - this.beatTime(Math.round(this.beatAt(phase))), this.P)), diff = Math.abs(P / this.P - 1) > .014 || off > .06;
    const str = (t0, p) => { const L = []; for (let t = t0 - Math.floor((t0 - s0 / 200) / p) * p; t < end / 200 - .02; t += p) { let x = 0; const c = Math.round((t + .0035) * 200); for (let k = -5; k <= 5; k++) x = Math.max(x, this.ls[(c + k) & M]); L.push(x); } L.sort((a, b) => a - b); return L[L.length >> 1] || 0; }, sNew = str(phase, P), sOld = str(this.beatTime(Math.floor(this.beatAt(this.time))), this.P), kickless = this.section === 'break' || this.section === 'build' && !this.rolled;
    const loudEnough = !kickless || sNew > this.kick * .5 || this.mis > 11;   // offbeat melodies in a break must not steal the grid
    if (clear && diff && (hit > hits(this.beatTime(Math.floor(this.beatAt(this.time))), this.P) + .16 || sNew > sOld * 1.35)) { if (++this.mis >= 3 && agree && loudEnough && !this.manual) { this.unlock(true); this.lock(c); } } else this.mis = Math.max(0, this.mis - 1);
    if (this.time - this.lastMatch > 50) this.unlock();
  }
  proof(c) {   // hard, even, machine-tight kicks? otherwise the song is followed gently
    const k1 = Math.floor((this.time - .3 - c.phase) / c.P), nb = Math.min(12, Math.floor((this.time - (this.heard || 0) / 200 - .5) / c.P)); let h = 0, hard = 0, low = 0, l0 = 0, l1 = 0, a0 = 0, a1 = 0, m = 0, v = 0; const er = [];
    for (let i = 0; i < nb; i++) { const t = c.phase + (k1 - i) * c.P; let best = null; for (let q = this.recent.length - 1; q >= 0 && this.recent[q].t > t - .03; q--) { const e = this.recent[q]; if (e.t < t + .03 && (!best || e.v > best.v)) best = e; } if (best && best.v > .3) { h++; er.push(best.t - t); m += best.t - t; } if (this.punch(t) > .42) hard++; { const M = this.N - 1, q = Math.round((t + .0035) * 200); let g = 0; for (const b of [0, 1]) { let a = -99, d = 0; for (let k = 0; k < 8; k++) a = Math.max(a, this.lg[b][(q + k) & M]); for (let k = 2; k < 8; k++) d += this.lg[b][(q - k) & M] / 6; g = Math.max(g, a - d); } if (g > 1) low++; if (i & 1) l1 += clamp(g, 0, 3); else l0 += clamp(g, 0, 3); } const s = this.sustain(t); if (i & 1) a1 += s; else a0 += s; }
    m /= h || 1; for (const e of er) v += Math.min(1e-3, (e - m) ** 2); v = Math.sqrt(v / (h || 1)) * 1000; const even = Math.min(a0, a1) / (Math.max(a0, a1) + 1e-9); this.prf = [h / nb, hard / nb, even, v, low / nb, Math.min(l0, l1) / (Math.max(l0, l1) + 1e-9)]; return h >= nb * .82 && hard >= nb * .75 && low >= nb * .8 && even > .7 && Math.min(l0, l1) > .72 * Math.max(l0, l1) && v < 3.4; }
  softEstimate() {   // calm music: same beat finder as for files, on the last 16 s
    if (!this.sound) return; const M = this.N - 1, n = Math.min(1600, ((this.n - 12 - (this.heard || 0)) >> 1)); if (n < 650) return; const s0 = this.n - 8 - 2 * n, B = this.gb.map(g => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = g[(s0 + 2 * i) & M] + g[(s0 + 2 * i + 1) & M]; return smoothNorm(o, .01); }), O = new Float32Array(n); for (let i = 1; i + 1 < n; i++) { const f = k => B[0][k] + B[1][k] + .7 * B[2][k]; O[i] = (f(i - 1) + 2 * f(i) + f(i + 1)) / 4; }
    const find = want => { const it = tempoCandidates(O, B, .01, want); let q = it.next(); while (!q.done) q = it.next(); return q.value; }; let pick = null; const want = this.manual || (this.soft && this.locked ? this.P : 0);
    if (!this.manual) { pick = pickLevel(find(0)); if (!pick || pick.conf < .04 || pick.ac < .15) { this.conf *= .8; this.votes.shift(); if (!this.votes.length && this.locked && this.conf < .02) this.unlock(); return; } this.votes.push(pick.eff); if (this.votes.length > 6) this.votes.shift(); }
    const agree = v => this.votes.filter(x => Math.abs(x / v - 1) < .045).length; let use = null;
    if (want) { const near = pick && Math.abs(pick.eff * want / 60 - 1) < .045; const oct = pick && Math.min(Math.abs(pick.eff * want / 60 - 2), Math.abs(pick.eff * want / 30 - 1)) < .1; if (pick && !near && agree(pick.eff) >= (oct ? 6 : 5) && (!oct || pick.conf > .5)) use = pick; else use = near ? pick : find(60 / want)[0]; } else if (agree(pick.eff) >= (pick.conf > .55 ? 2 : 3)) use = pick; this.pick = pick; if (pick) this.conf += (pick.conf * agree(pick.eff) / this.votes.length - this.conf) * .5; else this.conf = .9;
    if (!use || use.beats.length < 6) return; const b = use.beats.slice(-9).map(f => { let a = 0, s = 0; for (let k = -2; k <= 2; k++) { const v = O[f + k] || 0; a += v; s += v * k; } return [(s0 + 2 * (f + (a > .3 ? s / a : 0))) / 200 + .004 + this.lag, .1 + Math.min(a, 6)]; }), z = b.length - 1; let sw = 0, sx = 0, sy = 0, xx = 0, xy = 0; b.forEach(([t, w], i) => { const x = i - z, y = t - b[z][0]; sw += w; sx += w * x; sy += w * y; xx += w * x * x; xy += w * x * y; });
    const d = xx * sw - sx * sx, m = (sw * xy - sx * sy) / d, c0 = (sy - m * sx) / sw; let P = 60 / use.eff; if (Math.abs(m / P - 1) < .06) P += (m - P) * .6; if (this.manual) P = clamp(P, this.manual * .96, this.manual * 1.04); const T = b[z][0] + c0, fresh = !this.locked || Math.abs(P / this.P - 1) > .12;
    if (fresh) { const old = this.beatAt(this.time); this.P = P; this.T0 = T + Math.floor((this.time - T) / P) * P; this.K0 = Math.ceil(old - (this.time - this.T0) / P); this.locked = this.soft = true; this.lockT = this.lastMatch = this.time; this.evalK = Math.ceil(this.beatAt(this.time)); this.setSection('intro', this.evalK, 32); this.mis = 0; this.kick = this.sus = 0; this.softLoud = 0; }
    else { const now = this.time, x = this.beatAt(T); let off = (x - Math.round(x)) * this.P; if (Math.abs(off) > .12 * this.P) { if (++this.mis < 2) off = 0; } else this.mis = 0; const k = Math.round(this.beatAt(now)); let tk = this.beatTime(k) + off * .7; const f = T + Math.round((now - T) / P) * P; if (Math.abs(f - tk) < .25 * P) tk += (f - tk) * .5; this.T0 = tk; this.K0 = k; this.P = P; this.lastMatch = now; }
  }
  softBeat(k) { const loud = this.lev > this.maxDb - 2.2 && this.lev > this.minDb + 4.5 && this.punch(this.beatTime(k) - this.P) + this.punch(this.beatTime(k) - 2 * this.P) > .9; this.softLoud = clamp((this.softLoud || 0) + (loud ? 1 : -1), 0, 12); const age = k - this.secK;
    if (this.section === 'intro' && age >= 32) this.setSection('break', k, 64); else if (this.section === 'break' && age >= 32 && this.softLoud > 9) this.setSection('drop', k, 64); else if (this.section === 'drop' && (this.softLoud < 3 && age > 8 || age >= 64)) this.setSection('break', k, 64); else if (age >= this.secLen) this.secLen += 32; }
  tap(bpm, t) { this.manual = clamp(60 / bpm, .27, 1.5); const k = Math.round(this.beatAt(t)); this.P = this.manual; this.T0 = t; this.K0 = k; this.goSoft(k); }
  scale(f) { const t = this.time, k = Math.round(this.beatAt(t)); let T = this.beatTime(k); if (f < 2) { const M = this.N - 1, S = [0, 1].map(o => { let s = 0; for (let x = T - o * this.P; x > t - 14 && x > .5; x -= this.P / f) { const q = Math.round(x * 200); let m = 0; for (let j = -5; j <= 5; j++) m = Math.max(m, 2 * this.gb[0][(q + j) & M] + this.gb[1][(q + j) & M] + .5 * this.gb[2][(q + j) & M]); s += m; } return s; }); if (S[1] > S[0]) T -= this.P; } this.manual = clamp(this.P / f, .27, 1.5); this.P = this.manual; this.T0 = T; this.K0 = k; this.goSoft(k); }
  goSoft(k) { this.locked = this.soft = true; this.lockT = this.lastMatch = this.time; this.votes.length = 0; this.mis = 0; this.match.length = 0; this.evalK = Math.ceil(this.beatAt(this.time)); if (this.section !== 'break' && this.section !== 'intro') this.setSection('break', k, 64); else this.secK = Math.min(this.secK, k); }
  unlock(soft) { this.locked = this.soft = false; this.votes.length = 0; if (!soft) { this.heard = this.n; this.manual = 0; } this.match.length = 0; this.mis = 0; this.dropped = 0; if (!soft) { this.K0 = this.beatAt(this.time); this.T0 = this.time; this.P = .4; this.cand = null; this.setSection('intro', Math.floor(this.K0), 64); } }
  lock(c) {
    const old = this.beatAt(this.time); this.P = c.P; const k = Math.floor((this.time - c.phase) / c.P); this.T0 = c.phase + k * c.P; this.K0 = Math.ceil(old - (this.time - this.T0) / c.P); this.locked = true; this.soft = false; this.conf = .95; this.lockT = this.lastMatch = this.time; this.mis = 0; this.match.length = 0;
    // seed the fit and the kick reference with what was just heard
    const L = []; for (const e of this.recent) { if (e.t < this.time - 6) continue; const x = this.beatAt(e.t), kk = Math.round(x); if (Math.abs(x - kk) * this.P < .03 && e.v > .4) { this.match.push([kk, e.t, e.v]); L.push(e.ls); } }
    L.sort((a, b) => a - b); const now = L[L.length >> 1] || .3; this.kick = Math.max(now, this.kick * .6); const S = []; for (let b = Math.floor(this.beatAt(this.time)) - 9; b < this.beatAt(this.time) - 1; b++) S.push(this.sustain(this.beatTime(b))); S.sort((a, b) => a - b); this.sus = Math.max(S[S.length >> 1] || .3, this.sus * .6); this.lvKick = this.lev;
    this.fit(this.time); this.evalK = Math.ceil(this.beatAt(this.time) - .5); this.q.fill(0); this.run = 0; this.calm = 0; this.prof = null; this.profN = 0;
    const kb = Math.floor(this.beatAt(this.time)); let rise = 0, m = 0; for (let b = kb - 8; b < kb - 1; b++, m++) rise += this.punch(this.beatTime(b)); this.punchAvg = rise / m;
    if (this.punchAvg > .55 && this.hasBass()) { this.q.fill(1); this.lastKickK = kb; this.setSection('drop', kb, 64); }
    else { this.calm = 8; this.calmK = kb; this.setSection('break', kb, 64); }
  }
  hasBass(ratio = .08) { return this.sm[0] + .18 * this.sm[1] > ratio * this.levP && this.sound; }
  punch(t) { const M = this.N - 1, c = Math.round((t + .0035) * 200); let s = 0, w = 0; for (const b of [0, 1, 3]) { let a = -99, d = 0; for (let k = 0; k < 7; k++) a = Math.max(a, this.lg[b][(c + k) & M]); for (let k = 2; k < 8; k++) d += this.lg[b][(c - k) & M] / 6; s += clamp(a - d, 0, 3) * this.snr[b]; w += this.snr[b]; } return s / (w + 1e-6); }
  sustain(t) { const M = this.N - 1; let s = 0, w = 0; for (const b of [0, 1]) { let a = 0; const c0 = Math.round((t + .05) * 200); for (let k = 0; k < 32; k++) a += this.am[b][(c0 + k) & M]; const g = this.snr[b] * (b ? 1.2 : 1); s += g * a / 32 / this.top[b]; w += g; } return s / (w + 1e-6); }
  shape(t) { const M = this.N - 1, o = this.shp || (this.shp = new Float64Array(5)), c0 = Math.round(t * 200) + 1; let m = 0; for (let b = 0; b < 5; b++) { let a = 0; for (let k = 0; k < 40; k++) a += this.am[b][(c0 + k) & M]; o[b] = 8.686 * Math.log(a / 40 + 1e-9); m += o[b] / 5; } for (let b = 0; b < 5; b++) o[b] -= m; return o; }   // dB per band, level removed
  setSection(s, k, len) { this.section = s; this.secK = k; this.secLen = len; }
  beat(k, tb) {   // judged .235 s after every grid beat
    const M = this.N - 1, c = Math.round((tb + .0035) * 200); let v = 0, ls = 0, d = 0; for (let i = -7; i <= 7; i++) { v = Math.max(v, this.on[(c + i) & M]); ls = Math.max(ls, this.ls[(c + i) & M]); } for (let i = 2; i < 42; i++) d += Math.pow(10, this.db[(c + i) & M] / 10); d = 10 * Math.log10(d / 40 + 1e-13);
    const su = this.sustain(tb), a = ls / (this.kick + 1e-6), b = su / (this.sus + 1e-6), lv = d - this.lvKick, kicky = this.section === 'drop' || this.section === 'raw' || this.section === 'drop2';
    const bass = this.hasBass(kicky ? .025 : .08);
    const gated = kicky && a > .6 && b > .18 && v > this.ref * .65;
    const isK = bass && v > this.ref * .32 && a > .42 && (b > .42 || gated) && lv > -6, big = bass && v > this.ref * .4 && a > .6 && b > .6 && lv > -4 && .4 * Math.min(a, 1.2) + .35 * Math.min(b, 1.2) + .25 * (1 + Math.min(lv, 2) / 6) > .72; this.last = { k, v: v / this.ref, a, b, lv, isK, big, h: this.hist };
    const sp = this.shape(tb); let far = 0; if (this.prof) { for (let i = 0; i < 5; i++) far += Math.abs(sp[i] - this.prof[i]) * [1, 1.2, .8, 1, 1][i] / 5; } else this.prof = sp.slice(); this.last.far = far;
    this.bigs = big ? (this.bigs || 0) + 1 : 0; const full = big && (far < 1.4 || this.profN < 4 || this.bigs >= 3);   // same colour as the kicks heard before, or three in a row
    const jump = bass && lv > 3.5 && a > 1.15 && b > 1.15;   // references were learned from something quieter
    this.q[k & 15] = isK ? 1 : 0; if (isK) { this.run++; this.lastKickK = k; } else this.run = 0; let pres = 0; for (let i = 0; i < 8; i++) pres += this.q[(k - i) & 15];
    if (kicky && isK) { this.kick += (ls - this.kick) * .06; this.sus += (su - this.sus) * .06; this.lvKick += (d - this.lvKick) * .06; this.ref += (v - this.ref) * .04; for (let i = 0; i < 5; i++) this.prof[i] += (sp[i] - this.prof[i]) * (this.profN < 12 ? .2 : .04); this.profN++; }
    // loudness + busyness history per beat for build detection
    let cnt = 0; for (let i = this.recent.length - 1; i >= 0 && this.recent[i].t > tb - this.P * .1 - .01; i--) if (this.recent[i].t < tb + this.P * .9 - .01 && this.recent[i].v > .3) cnt++; let hi = 0; for (let i = 0; i < 40; i++) hi += this.am[4][(c + i) & M] ** 2; this.hist.push({ d, cnt, hi: 10 * Math.log10(hi / 40 + 1e-13), a }); if (this.hist.length > 160) this.hist.shift();
    const H = this.hist, h = H.length, av = (i, n, f) => { let s = 0; for (let q = i; q < i + n; q++) s += H[q][f]; return s / n; };
    if (kicky) {
      // a roll with a riser on top of running kicks is a build too
      const shortRoll = h >= 12 && this.hiRise > .55 && this.kickRoll > .5 && this.density > 4.5 &&
        av(h - 3, 3, 'hi') > av(h - 12, 4, 'hi') + 2.8;
      const longRoll = h >= 28 && av(h - 6, 6, 'cnt') >= 2.4 && av(h - 6, 6, 'hi') > av(h - 28, 12, 'hi') + 2.8;
      if (k - this.secK >= 12 && (shortRoll || longRoll)) {
        this.setSection('build', k, 16); this.rolled = true; this.buildLen = 8; this.hiTop = -99; return;
      }
      if (this.dropCheck && k - this.dropCheck >= 3) { if (pres < 2 && this.lastKickK <= this.dropCheck) { this.setSection('break', this.calmK, 64); this.calm = k - this.calmK; this.dropCheck = 0; return; } this.dropCheck = 0; }
      if (pres <= 3 && k - this.lastKickK >= 4 || pres <= 1 && k - this.secK >= 6) { let z = k; while (z > k - 8 && this.q[(z - 1) & 15] === 0) z--; this.calmK = z; this.calm = k - z + 1; this.rolled = false; this.setSection('break', z, 64); this.hist.splice(0, Math.max(0, this.hist.length - this.calm)); this.buildLen = 0; }
      else if (k - this.secK >= this.secLen - 2) this.secLen += 32;
      return;
    }
    this.calm++; if (this.section === 'build') this.buildLen++;
    if (this.rolled && this.section === 'build') {   // wait for the hole or the end of the riser, then the next full kick is the drop
      const x = H[h - 1].hi; this.hiTop = Math.max(this.hiTop, av(h - 2, 2, 'hi')); if (x < this.hiTop - 4.5 || !isK) this.hole = k; else if (this.buildLen > 40) this.hole = k;
      if (pres <= 1 && k - this.lastKickK >= 6) { this.rolled = false; this.calmK = k - 6; this.calm = 6; this.setSection('break', k - 6, 64); return; }
      if (!(full && this.hole && k - this.hole <= 3 && k > this.hole)) { this.calm = 4; return; } this.hole = 0; }
    if ((full || jump) && this.calm >= 4) { if (jump) { this.kick = ls * .9; this.sus = su * .9; this.lvKick = d; } this.beginDrop(k); return; }
    if (this.section === 'break' && h >= 12) {
      let lo = 99, lh = 99, lc = 99; for (let i = 0; i + 4 <= h - 4; i++) { lo = Math.min(lo, av(i, 4, 'd')); lh = Math.min(lh, av(i, 4, 'hi')); lc = Math.min(lc, av(i, 4, 'cnt')); }
      const dl = av(h - 4, 4, 'd') - lo, dh = av(h - 4, 4, 'hi') - lh, dc = av(h - 4, 4, 'cnt') - lc, s = clamp(dl / 5, 0, 1.2) + clamp(dh / 9, 0, 1) + clamp(dc / 2.5, 0, 1) + clamp((pres - 3) / 4, 0, 1); this.bscore = s; if (s > 1.35) { this.setSection('build', k, 32); this.buildLen = 0; } }
    if (this.section === 'build' && k - this.secK > this.secLen - 2) this.secLen += 16; if (this.section === 'build' && k - this.secK > 72) { this.setSection('break', k, 64); H.length = 0; }
    if (this.section === 'break' && k - this.secK >= this.secLen - 1) this.secLen += 32;
  }
  // smoothed 0..1 intensity for the show; dt in seconds
  intensity(dt, sb) {
    const r = clamp(1 + (this.lev - this.maxDb) / 18, 0, 1), s = this.section;
    const hole = this.quietFrames > 12 && this.hiRise > .42;
    let e = .06;
    if (this.sound && !hole) {
      if (this.soft) e = s === 'drop' ? .45 + .25 * r : .1 + .42 * r;
      else if (s === 'break') e = .14 + .32 * r;
      else if (s === 'build') e = .4 + .5 * clamp(sb / 32, 0, 1) * (.6 + .4 * r);
      else if (s === 'intro') e = .12 + .28 * r;
      else e = (s === 'raw' ? .84 : s === 'drop2' ? .96 : .9) * (.62 + .38 * r) + .04;
    }
    this.energy += (e - this.energy) * Math.min(1, dt * (hole ? 10 : this.soft ? 2 : e > this.energy ? 9 : 2.5));
    return this.energy;
  }
}

// ---------- general music: beats of played, soft or drum-less songs ----------
// Multi-band spectral flux (100 fps) from a log-frequency spectrogram; vibrato-robust (max over neighbour bands).
async function spectralNovelty(L, R, sr, breathe) {
  const D = Math.max(1, Math.round(sr / 22050)), fs = sr / D, n = Math.floor(L.length / D), x = new Float32Array(n); let pw = 0;
  for (let i = 0, j = 0; i < n; i++) { let s = 0; for (let k = 0; k < D; k++, j++) s += L[j] + R[j]; x[i] = s / (2 * D); pw += x[i] * x[i]; if (!(i & 65535)) await breathe(.01); }
  const g = .1 / (Math.sqrt(pw / n) + 1e-9), F = 1024, hop = fs / 100, nf = Math.floor((n - F) / hop), re = new Float32Array(F), im = new Float32Array(F), win = new Float32Array(F), cs = new Float32Array(F / 2), sn = new Float32Array(F / 2), rev = new Uint16Array(F);
  for (let i = 0; i < F; i++) { win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / F); let r = 0; for (let b = 0; b < 10; b++) if (i >> b & 1) r |= 512 >> b; rev[i] = r; } for (let i = 0; i < F / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / F); sn[i] = -Math.sin(2 * Math.PI * i / F); }
  const NB = 36, eg = [0]; { let last = 1; for (let b = 0; b <= NB; b++) { let k = Math.round(45 * Math.pow(9500 / 45, b / NB) / fs * F); if (b && k <= last) k = last + 1; eg[b] = last = k; } }
  const S = new Float32Array(nf * NB), nov = [0, 1, 2].map(() => new Float32Array(nf)), grp = b => { const f = eg[b] * fs / F; return f < 160 ? 0 : f < 2200 ? 1 : 2; };
  for (let t = 0; t + 1 < nf; t += 2) {   // two real frames per complex FFT
    const a = Math.round(t * hop), b = Math.round((t + 1) * hop); for (let i = 0; i < F; i++) { const r = rev[i]; re[r] = x[a + i] * win[i]; im[r] = x[b + i] * win[i]; }
    for (let m = 2, h = 1, st = F / 2; m <= F; h = m, m <<= 1, st >>= 1) for (let i = 0; i < F; i += m) for (let j = 0, k = 0; j < h; j++, k += st) { const p = i + j, q = p + h, c = cs[k], s = sn[k], xr = re[q] * c - im[q] * s, xi = re[q] * s + im[q] * c; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; }
    for (let q = 0; q < NB; q++) { let e0 = 0, e1 = 0; for (let k = eg[q]; k < eg[q + 1]; k++) { const A = re[k], B = im[k], C = re[F - k], E = im[F - k]; e0 += Math.hypot(A + C, B - E); e1 += Math.hypot(B + E, C - A); } const z = g * .5 / Math.sqrt(eg[q + 1] - eg[q]) * 6; S[t * NB + q] = Math.log(1 + z * e0); S[(t + 1) * NB + q] = Math.log(1 + z * e1); }
    if (!(t & 63)) await breathe(.05 + .5 * t / nf);
  }
  for (let t = 2; t < nf; t++) for (let q = 0; q < NB; q++) { const p = (t - 2) * NB; let m = S[p + q]; if (q) m = Math.max(m, S[p + q - 1]); if (q + 1 < NB) m = Math.max(m, S[p + q + 1]); const d = S[t * NB + q] - m; if (d > 0) nov[grp(q)][t] += d; }
  return { S, nov, nf, NB, dt: hop / fs, t0: F / 2 / fs - .002 };   // t0: window centre, minus the typical lead of the flux peak
}
const smoothNorm = (v, dt) => {   // remove the local floor, even out quiet and loud passages
  const n = v.length, c = new Float64Array(n + 1), o = new Float32Array(n), w = Math.round(.4 / dt), W = Math.round(5 / dt); for (let i = 0; i < n; i++) c[i + 1] = c[i] + v[i];
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - w), b = Math.min(n, i + w); o[i] = Math.max(0, v[i] - (c[b] - c[a]) / (b - a)); } const q = new Float64Array(n + 1); for (let i = 0; i < n; i++) q[i + 1] = q[i] + o[i] * o[i]; const gl = Math.sqrt(q[n] / n) + 1e-9;
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - W), b = Math.min(n, i + W); o[i] /= Math.sqrt((q[b] - q[a]) / (b - a)) + .25 * gl; } return o; };
function dpBeats(O, P, tight = 90) {   // Ellis dynamic programming beat tracker, P in frames
  const n = O.length, C = new Float32Array(n), from = new Int32Array(n).fill(-1), a = Math.round(P * .55), b = Math.round(P * 1.8), pen = new Float32Array(b + 1); for (let d = a; d <= b; d++) pen[d] = tight * Math.log(d / P) ** 2;
  for (let t = 0; t < n; t++) { let m = 0, k = -1; for (let d = a; d <= b && d <= t; d++) { const s = C[t - d] - pen[d]; if (s > m) { m = s; k = t - d; } } C[t] = O[t] + m; from[t] = k; }
  let e = n - 1; for (let t = Math.max(0, n - b); t < n; t++) if (C[t] > C[e]) e = t; const out = []; for (let t = e; t >= 0; t = from[t]) out.push(t); return out.reverse(); }
function* tempoCandidates(O, B, dt, wantBpm = 0) {   // generator: yields progress so the caller may pause
  const nf = O.length;
  // tempogram: mean of local autocorrelations, robust against drifting tempo
  const W = Math.min(nf, Math.round(12 / dt)), ML = Math.min(W - 50, Math.round(4.6 / dt)), ac = new Float32Array(ML + 1); let nw = 0;
  for (let s = 0; s + W <= nf; s += W >> 1) { let mu = 0, z = 1e-6; for (let i = 0; i < W; i++) mu += O[s + i]; mu /= W; for (let i = 0; i < W; i++) z += (O[s + i] - mu) ** 2; if (z < 1) continue; for (let l = 15; l <= ML; l++) { let a = 0; for (let i = l; i < W; i++) a += (O[s + i] - mu) * (O[s + i - l] - mu); ac[l] += a / z * W / (W - l); } nw++; yield .6; } for (let l = 0; l <= ML; l++) ac[l] /= nw || 1;
  const at = l => { const w = Math.max(1, Math.round(l * .012)); let m = -1; for (let k = -w; k <= w; k++) { const i = Math.round(l + k); if (i > 0 && i <= ML) m = Math.max(m, ac[i]); } return Math.max(0, m); };
  const raw = []; for (let v = 50; v <= 212; v *= 1.006) { const l = 60 / v / dt; raw.push([v, at(l) + .6 * at(2 * l) + .35 * at(3 * l) + .5 * at(4 * l)]); }
  const pk = raw.filter((r, i) => (!i || r[1] >= raw[i - 1][1]) && (i + 1 === raw.length || r[1] > raw[i + 1][1])).sort((a, b) => b[1] - a[1]).slice(0, 6), cand = [];
  const add = v => { if (v < 54 || v > 204 || cand.some(c => Math.abs(c.bpm / v - 1) < .03)) return; cand.push({ bpm: v }); }; for (const p of pk) add(p[0]); for (const p of pk.slice(0, 3)) for (const r of [2, .5, 1.5, 2 / 3, .75, 4 / 3]) add(p[0] * r);
  if (wantBpm) { cand.length = 0; let m = [wantBpm, -1]; for (let k = -10; k <= 10; k++) { const v = wantBpm * (1 + k * .004), s = at(60 / v / dt) + .6 * at(120 / v / dt) - Math.abs(k) * .004; if (s > m[1]) m = [v, s]; } cand.push({ bpm: m[0] }); }
  let mean = 0; for (let i = 0; i < nf; i++) mean += O[i]; mean = mean / nf + 1e-9; const near = (v, c, w) => { let m = 0; for (let i = Math.max(0, Math.round(c) - w); i <= c + w && i < nf; i++) if (v[i] > m) m = v[i]; return m; };
  for (const c of cand) { const l = 60 / c.bpm / dt, b = c.beats = dpBeats(O, l); let on = 0, off = 0, th = 0, e = 0, o = 0; const lo = [0, 0, 0, 0, 0, 0], hi = [0, 0, 0, 0, 0, 0]; const sL = [0, 0], sH = [0, 0], sM = [0, 0]; let n = 0;
    for (let i = 1; i + 1 < b.length; i++) { const w = 3, a = near(O, b[i], w), p = b[i + 1] - b[i]; on += a; off += near(O, b[i] + p / 2, w); th += (near(O, b[i] + p / 3, w) + near(O, b[i] + p * 2 / 3, w)) / 2; if (i & 1) o += a; else e += a; sL[i & 1] += near(B[0], b[i], w); sM[i & 1] += near(B[1], b[i], w); sH[i & 1] += near(B[2], b[i], w); n++; }
    const dif = a => (a[0] - a[1]) / (a[0] + a[1] + 1e-9); c.on = on / n / mean; c.half = off / on; c.third = th / on; c.alt = Math.min(e, o) / Math.max(e, o); c.dl = dif(sL); c.dm = dif(sM); c.dh = dif(sH); { const d = []; for (let i = 1; i < b.length; i++) d.push(b[i] - b[i - 1]); d.sort((p, q) => p - q); const k = d.length >> 1; c.eff = 60 / dt / ((d[k - 1] + d[k] + d[k + 1]) / 3); } // snare-minus-kick curve: at the right level it flips every beat (kick 1 3, snare 2 4), at double time every second beat
    const q = b.map(f => near(B[2], f, 3) - near(B[0], f, 3)); let xa = 0, xb = 0, xz = 1e-6; for (let s0 = 0; s0 + 16 <= q.length; s0 += 8) { let m = 0, a1 = 0, p0 = 0, p1 = 0; for (let k = 0; k < 16; k++) m += q[s0 + k] / 16; for (let k = 0; k < 16; k++) { const v = q[s0 + k] - m; xz += Math.abs(v); a1 += k & 1 ? -v : v; if (k & 1) p1 += k & 2 ? -v : v; else p0 += k & 2 ? -v : v; } xa += Math.abs(a1); xb += Math.max(Math.abs(p0), Math.abs(p1)); } c.bbA = xa / xz; c.bbB = xb / xz;
    let hO = 0, hM = 0, lO = 0, lM = 0; for (let i = 0; i + 1 < b.length; i++) { const m = (b[i] + b[i + 1]) / 2; hO += near(B[2], b[i], 3); hM += near(B[2], m, 3); lO += near(B[0], b[i], 3); lM += near(B[0], m, 3); } c.hm = dif([hO, hM]); c.lm = dif([lO, lM]);
    c.ac = at(l); c.ac2 = at(2 * l); c.ac3 = at(3 * l); c.ac4 = at(4 * l); yield .7; }
  return cand;
}
async function generalBeats(L, R, sr, breathe = async () => {}, wantBpm = 0) {
  const N = await spectralNovelty(L, R, sr, breathe), { nf, dt } = N, B = N.nov.map(v => smoothNorm(v, dt)), O0 = new Float32Array(nf); for (let i = 0; i < nf; i++) O0[i] = B[0][i] + B[1][i] + .7 * B[2][i]; const O = new Float32Array(nf); for (let i = 1; i + 1 < nf; i++) O[i] = (O0[i - 1] + 2 * O0[i] + O0[i + 1]) / 4;
  const it = tempoCandidates(O, B, dt, wantBpm); let q = it.next(); while (!q.done) { await breathe(q.value); q = it.next(); } const cand = q.value; return { N, B, O, cand };
}

const LEVEL = [-3, 2.81, 2.22, .7, 2.42, -1, .86, -2.37, -1.52];   // fitted on synthetic ballads, waltzes, humppa and pop
function pickLevel(cand) {   // which of the related tempos is the one people clap to?
  for (const c of cand) { const l = Math.log2(c.eff / 115), f = [c.third, Math.log(c.on * Math.sqrt(c.eff / 100) + 1e-6), -l * l, Math.abs(c.dl), Math.max(c.ac, 0), l, c.bbA, c.bbB, Math.max(0, -c.hm)]; c.score = f.reduce((s, v, i) => s + v * LEVEL[i], 0); }
  cand.sort((a, b) => b.score - a.score); const b = cand[0]; let z = 0; for (const c of cand) if (Math.abs(c.eff / b.eff - 1) > .05) z += Math.exp(c.score - b.score); b.conf = clamp((1 / (1 + z)) * clamp((b.on - 4) / 8, .15, 1) * clamp(b.ac * 2.2 + .15, .2, 1), 0, 1); return b; }
function beatTimes(beats, O, dt, t0, P0) {
  // beat times: sub-frame peaks, then a light local straight-line smoothing (keeps the player's rubato, removes jitter)
  const tb = beats.map(f => { let a = 0, s = 0; for (let k = -2; k <= 2; k++) { const v = O[f + k] || 0; a += v; s += v * k; } return [(f + (a > .3 ? s / a : 0)) * dt + t0, a]; }), n = tb.length;
  const iv = []; for (let i = 1; i < n; i++) iv.push(tb[i][0] - tb[i - 1][0]); iv.sort((a, b) => a - b); let P = iv[iv.length >> 1] || P0;
  { let sw = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (let i = 0; i < n; i++) { const w = .1 + Math.min(tb[i][1], 6); sw += w; sx += w * i; sy += w * tb[i][0]; xx += w * i * i; xy += w * i * tb[i][0]; } const m = (xy - sx * sy / sw) / (xx - sx * sx / sw || 1), c = (sy - m * sx) / sw, e = []; for (let i = 0; i < n; i++) if (tb[i][1] > 1) e.push(Math.abs(tb[i][0] - c - m * i)); e.sort((a, b) => a - b); var rigid = n > 8 && e[(e.length * .85) | 0] < .022, m0 = m, c0 = c; }
  let T; if (rigid) { P = m0; const q = Math.round(60 / P * 2) / 2, Pq = 60 / q; let off = c0; if (Math.abs(Pq - P) * n < .035) { off = c0 + (P - Pq) * n / 2; P = Pq; } T = tb.map((_, i) => off + i * P); }
  else T = tb.map((_, i) => { let sw = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (let k = Math.max(0, i - 5); k <= i + 5 && k < n; k++) { const x = k - i, w = (.15 + Math.min(tb[k][1], 5)) * Math.exp(-x * x / 9); sw += w; sx += w * x; sy += w * tb[k][0]; xx += w * x * x; xy += w * x * tb[k][0]; } const d = xx * sw - sx * sx; return d > 1e-9 ? (sy * xx - sx * xy) / d : tb[i][0]; });
  return { T, P, rigid };
}
async function analyseGeneral(buffer, L, R, sr, wantBpm, breathe) {
  const G = await generalBeats(L, R, sr, p => breathe(.45 + .5 * p), wantBpm), { N, B, O } = G, { dt, t0, nf, S, NB } = N, best = wantBpm ? G.cand.sort((a, b) => Math.abs(Math.log(a.eff / wantBpm)) - Math.abs(Math.log(b.eff / wantBpm)))[0] : pickLevel(G.cand), dur = buffer.duration;
  let { T, P, rigid } = beatTimes(best.beats, O, dt, t0, 60 / best.eff);
  if (T.length < 4) { P = 60 / 90; T = []; for (let t = .1; t < dur; t += P) T.push(t); best.conf = .05; } for (let i = 1; i < T.length; i++) if (T[i] < T[i - 1] + P * .4) T[i] = T[i - 1] + P * .4;
  while (T[0] > P) T.unshift(T[0] - P); while (T[T.length - 1] < dur + P) T.push(T[T.length - 1] + P);
  const M = T.length, fr = t => clamp(Math.round((t - t0) / dt), 0, nf - 1), near = (v, t, w = 4) => { const c = fr(t); let m = 0; for (let k = Math.max(0, c - w); k <= c + w && k < nf; k++) if (v[k] > m) m = v[k]; return m; };
  // bar line: bass attacks + chord changes
  const lo = T.map(t => near(B[0], t)), mel = T.map((t, i) => { const o = new Float32Array(NB), a = fr(t) + 3, z = Math.max(a + 1, fr(T[i + 1] || t + P)); for (let k = a; k < z && k < nf; k++) for (let b = 0; b < NB; b++) o[b] += S[k * NB + b] / (z - a); return o; }), chg = mel.map((m, i) => { if (!i) return 0; let s = 0; for (let b = 0; b < NB; b++) s += Math.abs(m[b] - mel[i - 1][b]); return s / NB; });
  const norm = a => { const m = a.reduce((x, y) => x + y, 0) / a.length + 1e-9; return a.map(v => Math.min(v / m, 3)); }, l1 = norm(lo), c1 = norm(chg); let down = 0, ds = -1; for (let o = 0; o < 4; o++) { let s = 0, k = 0; for (let i = o; i < M; i += 4, k++) s += l1[i] + 1.3 * c1[i] + .4 * (l1[i + 2] || 0); s /= k; if (s > ds) { ds = s; down = o; } }
  const mapT = T, mapB = T.map((_, i) => i - down + 4), bar0 = 1, nBars = Math.max(1, Math.floor((M - 1 - down) / 4));
  // loudness and drums per bar
  const bl = [], dr = [], raw = N.nov, p90 = v => { const a = []; for (let i = 0; i < nf; i += 3) if (v[i] > .02) a.push(v[i]); a.sort((x, y) => x - y); return a[(a.length * .97) | 0] || 1; }, qL = p90(raw[0]), qH = p90(raw[2]);
  for (let i = 0; i < nBars; i++) { const a = Math.round(clamp(T[down + i * 4], 0, dur) * sr), z = Math.round(clamp(T[Math.min(M - 1, down + i * 4 + 4)], 0, dur) * sr); let s = 0, k = 0; for (let j = Math.max(0, a); j < z && j < L.length; j += 7, k++) { const v = (L[j] + R[j]) * .5; s += v * v; } bl.push(10 * Math.log10(s / (k || 1) + 1e-9)); let d = 0; for (let b = 0; b < 4; b++) { const t = T[down + i * 4 + b]; if (near(raw[0], t) > qL * .35 && near(raw[2], t) > qH * .2 || near(raw[2], t) > qH * .55) d++; } dr.push(d); if (!(i & 7)) await breathe(.9); }
  let hh = 0, mm = 1e-6; for (let i = 0; i < M; i++) { const c = fr(T[i]); for (let b = 12; b < NB; b++) { if (b >= 24 && b < 32) continue; let d = 0; for (let k = -2; k <= 3; k++) if (c + k > 1 && c + k < nf) d = Math.max(d, S[(c + k) * NB + b] - S[(c + k - 2) * NB + b]); if (b >= 32) hh += d / 4; else mm += d / 12; } } const drums = clamp((hh / mm - .85) / .4, 0, 1);   // cymbal-range attacks: 0 = guitar or voice only, 1 = drum kit
  const sm = (a, w) => a.map((_, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - w); j <= i + w && j < a.length; j++) { s += a[j]; k++; } return s / k; }), LS = sm(bl, 2), DS = sm(dr, 2), sorted = LS.slice().sort((a, b) => a - b), p20 = sorted[(nBars * .2) | 0], top = sorted[(nBars * .93) | 0], range = top - p20;
  const loudBar = LS.map((l, i) => range > 3 && drums > .3 && l > top - Math.min(2.2, range * .35) && DS[i] >= 1.6 ? 1 : 0), runs = []; for (let i = 0; i < nBars; i++) { const r = runs[runs.length - 1]; if (r && r.k === loudBar[i]) r.b = i + 1; else runs.push({ k: loudBar[i], a: i, b: i + 1 }); }
  for (let pass = 0; pass < 3; pass++) for (let i = runs.length - 1; i >= 0; i--) if (runs.length > 1 && runs[i].b - runs[i].a < 4) { const j = i ? i - 1 : 1; runs[j].a = Math.min(runs[j].a, runs[i].a); runs[j].b = Math.max(runs[j].b, runs[i].b); runs.splice(i, 1); } for (let i = 1; i < runs.length; i++) if (runs[i].k === runs[i - 1].k) { runs[i - 1].b = runs[i].b; runs.splice(i--, 1); }
  const Sx = [], add = (name, a, b) => { if (b > a) Sx.push({ name, b0: a * 4 + 4, b1: b * 4 + 4 }); }; runs.forEach((r, i) => { if (r.k) { for (let a = r.a, q = 0; a < r.b; a += 16, q++) add(q & 1 ? 'break' : 'drop', a, Math.min(r.b, a + 16)); return; } let a = r.a, z = r.b, bu = runs[i + 1] && z - a >= 12 && LS[z - 1] > LS[Math.max(a, z - 8)] + 1 ? 4 : 0; if (!i) { const e = Math.min(z - bu, a + 8); add('intro', a, e); a = e; } for (; a < z - bu; a += 32) { const e = Math.min(z - bu, a + 32); let d = 0; for (let q = a; q < e; q++) d += DS[q]; add(drums > .3 && d / (e - a) >= 1.4 ? 'intro' : 'break', a, e); } add('build', z - bu, z); });
  if (!Sx.length) add('break', 0, nBars); Sx[0].b0 = Math.min(Sx[0].b0, 0); Sx[Sx.length - 1].b1 = Math.max(Sx[Sx.length - 1].b1, mapB[M - 1]); let si = 0;
  const energy = LS.map((l, i) => { while (si + 1 < Sx.length && Sx[si + 1].b0 <= i * 4 + 4) si++; const rel = clamp(1 + (l - top) / 16, 0, 1), s = Sx[si].name; return clamp(s === 'drop' ? .42 + .2 * drums + .2 * rel : .1 + .4 * rel * (s === 'build' ? 1.2 : 1), .05, .85); });
  // pulse: beats 1 and 3 softly, real low drum hits a little stronger
  const kicks = [], vel = [], hits = [], hv = []; for (let i = 0; i < M; i++) { const e = energy[clamp(((i - down) / 4) | 0, 0, nBars - 1)]; for (const h of [0, .5]) { const t = T[i] + h * ((T[i + 1] || T[i] + P) - T[i]), drum = near(raw[0], t, 3) > qL * .5 && near(raw[2], t, 3) > qH * .12, one = !h && ((i - down) & 1) === 0; if (t > 0 && t < dur && (drum || one)) { const v = clamp((drum ? .42 : .26) + .45 * e, .2, .8); kicks.push(t); vel.push(v); if (drum) { hits.push(t); hv.push(v); } } } }
  let sq = 0; for (let j = 0; j < L.length; j += 11) sq += L[j] * L[j]; const rms = Math.sqrt(sq / (L.length / 11)), gain = clamp(.2 / (rms + 1e-6), .5, 1.6);
  return { kind: 'general', nov: { v: O, lo: B[0], dt, t0 }, hits, hv, bpm: 60 / P, offset: T[0], confidence: best.conf, drift: !rigid, mapT, mapB, kicks, vel, sections: Sx, energy, bar0, gain, rms, downbeat: T[down] };
}
