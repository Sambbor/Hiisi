// "Hiisi nukahtaa": the drop does not come. Everything goes dark and silent, only the ground beats like a slow heart.
// The player stomps left and right with the heart, the crowd joins in, embers climb up the antlers, and when they are full the music comes back.
const SPB = .8, STILL = 11, NEED = 16, clamp = (x, a, b) => Math.max(a, Math.min(b, x)); // seconds per beat (75 bpm), silent beats before the first step, steps to wake him up

export function createSleep(ctx, D, audio, ui) {
  const { S } = ctx, Z = { on:false, phase:'off', n:0, p:0, beat:0 }; let T = 0, T2 = 0, heartAt = 0, last = 0, seen = 0, wakeList = null, onWake = null, glow = 0, said = {}, bank = null, move = 0;
  const once = (k, f) => { if (!said[k]) { said[k] = 1; f(); } };

  // --- sounds made here: a heart under the field, one shoe, a thousand shoes
  function sounds() { if (bank) return bank; const ac = audio.context, sr = ac.sampleRate, mk = (sec, f) => { const b = ac.createBuffer(2, Math.ceil(sec*sr), sr); for (let c = 0; c < 2; c++) f(b.getChannelData(c), c); return b; };
    const add = (d, at, g, f0, noise, len) => { let lp = 0, ph = 0; const i0 = Math.floor(at*sr), n = Math.min(d.length-i0, Math.floor(len*sr)); for (let i = 0; i < n; i++) { const t = i/sr, e = Math.min(1, t*500)*Math.exp(-t*(5/len)); ph += 6.2832*f0*(.55+.9*Math.exp(-t*28))/sr; lp += (Math.random()*2-1-lp)*.10; d[i0+i] += g*e*(Math.sin(ph)*(1-noise) + lp*3.2*noise*Math.exp(-t*24)); } };
    const heart = mk(.75, d => { add(d, 0, .95, 52, .06, .34); add(d, 0, .22, 108, 0, .16); add(d, .19, .55, 46, .05, .30); add(d, .19, .13, 96, 0, .14); });
    const shoe = mk(.4, d => { add(d, 0, .85, 74, .45, .22); });
    const many = mk(.8, d => { for (let i = 0; i < 150; i++) { const q = (Math.random()+Math.random()+Math.random())/3; add(d, q*.13, .10*(.5+Math.random()), 60+50*Math.random(), .55, .14+.12*Math.random()); } });
    return bank = { heart, shoe, many }; }
  function play(k, at, g, echo = 0, pan = 0) { const ac = audio.context, B = audio.bus; if (!ac || !B || ac.state !== 'running') return; const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = sounds()[k]; v.gain.value = g; let o = v; s.connect(v); if (pan && ac.createStereoPanner) { o = ac.createStereoPanner(); o.pan.value = pan; v.connect(o); } o.connect(B.sfx); if (echo) { const e = ac.createGain(); e.gain.value = echo; o.connect(e).connect(B.echo); } s.start(Math.max(ac.currentTime, at)); }

  // list: what plays when he wakes up, null = the festival song from its drop. q: beats to the next cut
  Z.start = ({ list = null, q = 8, wake = null } = {}) => { if (Z.on) return false; const t = audio.cutSilence(q); if (!t) return false; T = t; Z.on = true; Z.phase = 'fall'; Z.n = Z.p = 0; wakeList = list; onWake = wake; said = {}; glow = 0; try { sounds(); } catch (e) { console.error(e); } return true; };
  Z.cancel = () => { if (!Z.on) return; Z.on = false; Z.phase = 'off'; end(); };
  function end() { S.sleep = null; S.wake = 0; S.dusk = 0; if (D.script) { D.stop(); D.script = null; D.onStep = null; D.move = move; } ui.sleeping(false); ui.pulse(0); }
  function begin() { Z.phase = 'still'; heartAt = 2; last = 0; seen = 0; move = D.move; ui.quiet(); S.sleep = 0; ui.sleeping(true); }
  const step = ok => { if (!ok && Z.beat-last > 7) return; if (ok) { last = Z.beat; Z.n = Math.min(NEED, Z.n+1); const t = audio.context.currentTime; play('shoe', t, .75, .18, (Z.n&1) ? -.2 : .2); if (Z.n === 4) ui.whisper('Muut kuulevat sinut'); else if (Z.n === 12) ui.whisper('Vielä vähän'); } else { const m = Z.n; Z.n = Math.floor(Z.n/4)*4; if (m-Z.n > 1) ui.whisper('Tahti hajosi'); } };

  // returns true while the silence owns the clock
  Z.update = dt => { if (!Z.on) return false; const now = audio.clock(), b = Z.beat = (now-T)/SPB; if (Z.phase === 'fall') { if (b < 0) return false; begin(); }
    const f = b-Math.floor(b), ac = audio.context.currentTime;
    // sounds are booked a little ahead of time
    while (T+heartAt*SPB < ac+.35) { const at = T+heartAt*SPB, k = heartAt; heartAt++; if (at < ac-.05) continue; if (Z.phase !== 'lift') { play('heart', at, .55+.25*Math.min(1, k/8)); if (Z.p > .02) play('many', at+.01, .25+1.15*Z.p, .10+.25*Z.p); } else if (k < T2-1.5) for (const h of [0, .5]) play('many', at+h*SPB, 1.5, .4); }
    if (Z.phase === 'still') { if (b > 3) once('a', () => ui.whisper('Hiisi nukahti')); if (b >= STILL) { Z.phase = 'stomp'; last = b; D.script = [[0,'L'],[1,'R'],[2,'L'],[3,'R'],[4,'L'],[5,'R'],[6,'L'],[7,'R']]; D.onStep = step; if (S.view === 'crowd') D.start(ui.stomp); ui.whisper('Polje se hereille'); ui.help(); } }
    else if (Z.phase === 'stomp') { if (S.view === 'crowd' && !D.on) { D.start(ui.stomp); } const bi = Math.floor(b); if (bi !== seen) { seen = bi; if (b-last > (S.view === 'crowd' ? 11 : 4)) { Z.n = Math.min(NEED, Z.n+.5); once('b', () => ui.whisper('Yleisö alkaa polkea')); } } // nobody has to do it alone
      if (Z.n >= NEED) { Z.phase = 'lift'; T2 = Math.ceil(b+.3)+4; audio.wakeAt(T+T2*SPB, wakeList); D.stop(); ui.whisper('Nyt'); } }
    else if (Z.phase === 'lift' && b >= T2) { Z.on = false; Z.phase = 'off'; end(); ui.awake(); onWake?.(); return false; }
    Z.p += (Z.n/NEED-Z.p)*(1-Math.exp(-dt*3)); glow += ((Z.phase === 'lift' ? 1.15 : Z.p)-glow)*(1-Math.exp(-dt*4));
    // the world runs on the heart now
    const lift = Z.phase === 'lift', hush = lift && b > T2-1.2; S.beat = Math.max(0, b); S.bpm = 60/SPB; S.section = 'hush'; S.sectionBeat = Math.max(0, b); S.sectionLen = 4096; S.kickNow = false; S.kick = 0; S.energy = Z.phase === 'still' ? .03 : .06+.45*Z.p; S.sleep = Z.p; S.dusk += (.52-S.dusk)*Math.min(1, dt*.55); S.wake = hush ? 1.15 : glow*(.82+.18*Math.exp(-f*4));
    ui.pulse(b < 1.5 || hush ? 0 : Math.exp(-f*5.5)*(.45+.25*Z.p), f < .1 && Math.floor(b)); return true; };
  // after the dance game has set its own wishes: how much of the field stomps along
  Z.crowd = dt => { if (!Z.on || Z.phase === 'fall') return; const want = Z.phase === 'still' ? 0 : clamp(Z.n < 1 ? 0 : .12+Z.p*1.1, 0, 1); S.danceAmt += (want-S.danceAmt)*Math.min(1, dt*2.5); S.dance = ui.stompId; S.hands = 0; };
  return Z;
}
