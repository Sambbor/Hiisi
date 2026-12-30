// The lighting desk at the FOH tower: rig switches, grand master, colours, looks, effect pads and song cues.
// Valot PRO: lasers, strobe, blinder and blackout play for as long as the pad or key is down, Shift or the Tahti switch
// saves a hit for the next beat, and Drop-isku (space) fires the whole stage at once.
// The desk remembers its own state and writes it into whichever venue's show is active (field and hall have one each).
import { PALETTES, LJ_LOOKS } from './show.js';

const LOOKS = LJ_LOOKS.slice(0, 6), PAL_IDS = [null, ...PALETTES.map(p => p.id)], LOOK_IDS = [null, ...LOOKS.map(l => l.id)];
const HOLD = { lasers:'Pidä pohjassa: laserit pysyvät päällä', strobe:'Pidä pohjassa: strobo jatkuu', blinder:'Pidä pohjassa: valot sokaisevat', blackout:'Pidä pohjassa pimeänä. Kun päästät irti, valot iskevät takaisin.' };
const DROP = 'drophit'; // queue id of the Drop-isku button

export const FOH_CSS = `
.foh{flex:0 1 980px;min-width:0;font-family:"Saira Condensed",Saira,sans-serif;font-weight:700;line-height:1.1}
.foh .desk{display:grid;gap:7px;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--panel);pointer-events:auto}
.foh .line,.foh .grp{display:flex;gap:4px;align-items:center;min-width:0}
.foh .line{gap:5px 12px;flex-wrap:wrap}
.foh .tag{flex:none;color:var(--dim);font-size:14px}
.foh button{border:1px solid var(--line);border-radius:4px;background:rgba(243,238,230,.05);color:var(--ink);font:inherit;transition:background .2s,color .2s}
.foh button:hover{border-color:var(--ink)}
.foh button:disabled,.foh .fpad[aria-disabled=true]{opacity:.4;cursor:default}
.foh kbd{font:500 12px Saira,sans-serif;color:var(--dim)}
.foh .chip{flex:none;min-height:32px;padding:0 8px;font-size:15px;display:inline-flex;gap:6px;align-items:center;white-space:nowrap}
.foh .chip[aria-pressed=true]{background:var(--ink);color:#0a0a0c;border-color:var(--ink)}
.foh .chip[aria-pressed=true] kbd{color:#4a4640}
.foh .sw[aria-pressed=true]{background:var(--ember);border-color:var(--ember);color:#140300}
.foh .sw[aria-pressed=true] kbd{color:#4a1204}
.foh .dot{width:13px;height:13px;border-radius:50%;box-shadow:0 0 0 1px rgba(5,5,7,.6)}
.foh .dim{display:flex;gap:6px;align-items:center;font-size:15px}
.foh .dim input{width:84px;height:32px;margin:0;accent-color:var(--ember);cursor:pointer}
.foh .dim output{width:5ch;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--dim)}
.foh .pads{display:flex;gap:12px}
.foh .fx,.foh .cues{display:grid;gap:5px;min-width:0}
.foh .fx{flex:10;grid-template-columns:repeat(10,minmax(0,1fr))}
.foh .cues{flex:4;grid-template-columns:repeat(4,minmax(0,1fr))}
.foh .fpad{min-height:46px;padding:3px 2px;font-size:16px;touch-action:manipulation}
.foh .fpad kbd{display:block}
.foh .fpad.hot{background:var(--ember);border-color:var(--ember);color:#140300;transition:none}
.foh .fpad.hot kbd{color:#4a1204}
.foh .fpad.live{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.foh .fpad.live:not([aria-disabled=true]){border-bottom:3px solid var(--ember)}
.foh .fpad.held,.foh .fpad.live.held{background:var(--ink);border-color:var(--ink);color:#0a0a0c;box-shadow:0 0 0 2px var(--ember),0 0 20px rgba(255,74,28,.75);transition:none}
.foh .fpad.held kbd{color:#4a4640}
.foh .fpad.queued,.foh .fpad.live.queued{border-color:var(--ice);animation:foh-q .42s ease-in-out infinite alternate}
@keyframes foh-q{from{box-shadow:0 0 0 1px var(--ice)}to{box-shadow:0 0 0 3px var(--ice),0 0 14px rgba(143,227,255,.6)}}
.foh .drop{flex:1.5;min-width:84px;border-color:var(--ember);color:var(--ember);font-size:18px;touch-action:manipulation}
.foh .bar{display:flex;gap:6px;align-items:center;padding:0 2px}
.foh .bar i{width:11px;height:11px;border-radius:50%;background:rgba(243,238,230,.18);transition:background .16s,box-shadow .16s}
.foh .bar i.on{background:var(--ice);box-shadow:0 0 8px rgba(143,227,255,.7);transition:none}
.foh .bar i:first-child{width:14px;height:14px}
.foh .bar i:first-child.on{background:var(--ember);box-shadow:0 0 12px var(--ember)}
.foh .cue{border-color:var(--ice);color:var(--ice)}
.foh .cue.on{background:var(--ice);color:#04161d}
.foh .cue.on kbd{color:#04161d}
.foh .foldb{display:none;margin-left:auto}
#bot:has(.foh:not([hidden]))>.seg{flex:none}
#hud:has(.foh:not([hidden])) #help{bottom:auto;top:calc(104px + var(--st))}
body:has(.foh:not([hidden])) #msg{bottom:auto;top:calc(176px + var(--st))}
@media (max-width:1180px){.foh .fx{flex:5;grid-template-columns:repeat(5,minmax(0,1fr))}.foh .cues{flex:2;grid-template-columns:repeat(2,minmax(0,1fr))}.foh .fpad{min-height:40px}}
@media (max-width:760px),(max-height:460px){
 .foh .desk{gap:6px;padding:6px}
 .foh .line{flex-wrap:nowrap;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}
 .foh .line::-webkit-scrollbar{display:none}
 .foh .grp,.foh .dim{flex:none}
 .foh .chip{min-height:40px}
 .foh .dim input{height:40px;width:110px}
 .foh .foldb{display:inline-flex;position:sticky;right:0;order:9;background:#17171c}
 .foh.fold .line>:not(.foldb),.foh.fold .colours{display:none}
}
@media (max-width:760px){.foh{flex:none}.foh .pads{flex-direction:column;gap:6px}.foh .drop{flex:none}.foh .cues{grid-template-columns:repeat(4,minmax(0,1fr))}.foh .fpad{min-height:44px;font-size:15px}}
@media (max-height:460px){.foh .fpad{min-height:36px;font-size:15px}.foh .fpad kbd{display:none}}
@media (prefers-reduced-motion:reduce){.foh .fpad.queued,.foh .fpad.live.queued{animation:none;box-shadow:0 0 0 3px var(--ice)}}
@media (pointer:coarse){.foh kbd{display:none}.foh .chip{min-height:40px}}
`;

// rootEl: an empty element inside #bot. fire(name) and queue(section) are the game's own triggers. onAutoChange(on) keeps the settings checkbox in step.
// Optional: getFx() = the active venue's fx (live pads need it), onHold(name, active) sees every press and release and may return false to refuse a press,
// onDropHit() replaces getFx().dropHit().
export function createFohUi(rootEl, { ctx, getShow, getFx, fire, queue, FX, MUS, onAutoChange, onHold, onDropHit }) {
  const { S } = ctx, st = { auto:true, beamsOn:true, lasersOn:true, autoPyro:true, dimmer:1, palette:null, look:null };
  let evening = false;
  if (!document.getElementById('foh-css')) { const c = document.createElement('style'); c.id = 'foh-css'; c.textContent = FOH_CSS; document.head.append(c); }

  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const btn = (cls, text, key, on) => { const b = el('button', cls, text); b.type = 'button'; if (key) b.append(el('kbd', '', key)); if (on) b.onclick = on; return b; };
  const group = (label, key, ...kids) => { const g = el('div', 'grp', el('span', 'tag', label, ' ', el('kbd', '', key)), ...kids); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); return g; };
  const press = (b, on) => b.setAttribute('aria-pressed', !!on);

  // --- row 1: rig switches, grand master, looks, colours
  const flip = k => { st[k] = !st[k]; push(); if (k === 'auto') onAutoChange?.(st.auto); };
  const SW = [['auto','Auto','O'],['beamsOn','Keilat','U'],['lasersOn','Laserit','I'],['autoPyro','Auto-pyro','']], sw = {};
  for (const [k, text, key] of SW) sw[k] = btn('chip sw', text, key, () => flip(k));
  const range = el('input'), out = el('output'); Object.assign(range, { type:'range', min:0, max:100, step:1, value:100, id:'foh-dim' });
  range.oninput = () => { st.dimmer = range.value/100; push(); }; range.addEventListener('pointerup', () => range.blur()); // give the keyboard back to the game
  const dim = el('label', 'dim', 'Himmennin', range, out); dim.htmlFor = 'foh-dim';
  const pick = (k, id) => { st[k] = id; push(); };
  const palB = PAL_IDS.map(id => { const p = PALETTES.find(q => q.id === id), b = btn('chip', p ? p.name : 'Auto', '', () => pick('palette', id)); if (p) { const d = el('i', 'dot'); d.style.background = `linear-gradient(115deg,${p.a} 50%,${p.b} 50%)`; b.prepend(d); } return b; });
  const lookB = LOOK_IDS.map(id => btn('chip', id ? LOOKS.find(l => l.id === id).name : 'Auto', '', () => pick('look', id)));
  const foldB = btn('chip foldb', '', '', () => fold(!rootEl.classList.contains('fold')));
  const fold = v => { rootEl.classList.toggle('fold', v); foldB.textContent = v ? 'Näytä valot' : 'Piilota valot'; foldB.setAttribute('aria-expanded', !v); };
  const swG = el('div', 'grp', ...Object.values(sw)); swG.setAttribute('role', 'group'); swG.setAttribute('aria-label', 'Valot');

  // beat lamps and the "wait for the beat" switch
  const lamps = [0,1,2,3].map(() => el('i')), bar = el('div', 'bar', ...lamps); let lamp = -1, onTime = false; bar.setAttribute('aria-hidden', 'true');
  const timeB = btn('chip', 'Tahti', 'Shift', () => { onTime = !onTime; press(timeB, onTime); }); press(timeB, false); timeB.title = 'Tehosteet odottavat seuraavaa iskua';
  function tick(beatInt) { const n = beatInt & 3; if (n === lamp) return; if (lamp >= 0) lamps[lamp].classList.remove('on'); lamps[n].classList.add('on'); lamp = n; }

  // --- row 2: effect pads (ids p-*, m-* are also used by main.js) and song cues
  const pad = {}, cue = {};
  const flash = b => { b.classList.add('hot'); setTimeout(() => b.classList.remove('hot'), 220); };
  const blocked = k => k === 'strobe' && S.calm;
  const shoot = k => { if (!blocked(k)) flash(pad[k]); fire(k); }; // fire() itself explains why the strobe is off in calm mode
  // hits that wait for the next beat. Asking twice takes the hit back
  const queued = new Set(), padOf = k => k === DROP ? dropB : pad[k];
  function enqueue(k) { if (blocked(k)) { fire(k); return; } const on = !queued.delete(k); if (on) queued.add(k); padOf(k).classList.toggle('queued', on); }
  function onBeat() { if (!queued.size) return; for (const k of queued) { queued.delete(k); padOf(k).classList.remove('queued'); if (k === DROP) dropHit(); else shoot(k); } }
  function dropHit() { flash(dropB); if (onDropHit) onDropHit(); else getFx?.()?.dropHit?.(S.hall); }
  // live pads: held[k] = { src, fx }. src is the key or pointer that owns the hold, fx the venue it was started in
  const held = {};
  function holdOn(k, src) { if (held[k]) return; const fx = getFx?.();
    if (blocked(k) || !fx?.hold) { shoot(k); return; } // fire() explains calm mode
    if (onHold?.(k, true) === false) return;
    fx.hold(k, true); held[k] = { src, fx }; pad[k].classList.add('held'); }
  function holdOff(k, src) { const h = held[k]; if (!h || h.src !== src) return false; delete held[k]; pad[k].classList.remove('held'); h.fx.hold(k, false); onHold?.(k, false); return true; }
  // everything up: no burst from a held blackout, and nothing left waiting for the beat
  function releaseAll() {
    for (const k in held) { const h = held[k]; delete held[k]; pad[k].classList.remove('held'); h.fx.releaseAll(); onHold?.(k, false); }
    for (const k of queued) padOf(k).classList.remove('queued'); queued.clear(); getFx?.()?.releaseAll?.(); }
  // one press on a pad, from a pointer or a key
  const hit = (k, src, late) => { if (late || onTime) enqueue(k); else if (HOLD[k] && src != null) holdOn(k, src); else shoot(k); };
  const hitDrop = late => { if (late || onTime) enqueue(DROP); else dropHit(); };
  const dropB = btn('fpad drop', 'Drop-isku', 'Välilyönti'); dropB.onpointerdown = e => { if (e.button) return; e.preventDefault(); hitDrop(e.shiftKey); }; dropB.onclick = e => { if (e.detail === 0) hitDrop(e.shiftKey); };
  const fxG = el('div', 'fx'), cueG = el('div', 'cues');
  FX.forEach(([k, text], i) => { const b = pad[k] = btn('fpad', text, String((i+1)%10)); b.id = 'p-'+k; b.onpointerdown = e => { if (e.button) return; e.preventDefault(); hit(k, e.pointerId, e.shiftKey); if (held[k]?.src === e.pointerId) try { b.setPointerCapture(e.pointerId); } catch {} };
    b.onclick = e => { if (e.detail === 0) hit(k, null, e.shiftKey); }; // Enter on a focused pad
    if (HOLD[k]) { b.classList.add('live'); b.title = HOLD[k]; b.oncontextmenu = e => e.preventDefault(); b.onpointerup = b.onpointercancel = b.onlostpointercapture = e => holdOff(k, e.pointerId); }
    fxG.append(b); });
  MUS.forEach(([k, text, key]) => { const b = cue[k] = btn('fpad cue', text, key, () => queue(k)); b.id = 'm-'+k; cueG.append(b); });
  fxG.setAttribute('role', 'group'); fxG.setAttribute('aria-label', 'Tehosteet'); cueG.setAttribute('role', 'group'); cueG.setAttribute('aria-label', 'Biisin osat');

  rootEl.classList.add('foh');
  rootEl.replaceChildren(el('div', 'desk', el('div', 'line', foldB, bar, timeB, swG, dim, group('Kuvio', 'Y', ...lookB)), el('div', 'line colours', group('Paletti', 'T', ...palB)), el('div', 'pads', fxG, dropB, cueG)));
  fold(matchMedia('(max-height:460px)').matches);

  function draw() {
    for (const k in sw) press(sw[k], st[k]);
    sw.autoPyro.disabled = !st.auto; // without the automatic show there is no automatic pyro either
    range.value = Math.round(st.dimmer*100); out.textContent = Math.round(st.dimmer*100)+' %';
    palB.forEach((b, i) => press(b, PAL_IDS[i] === st.palette)); lookB.forEach((b, i) => press(b, LOOK_IDS[i] === st.look));
    pad.strobe?.setAttribute('aria-disabled', !!S.calm); // still tells why when pressed
    if (S.calm && held.strobe) holdOff('strobe', held.strobe.src);
    cueG.hidden = evening; for (const k in cue) cue[k].classList.toggle('on', S.section.startsWith(k));
  }
  // desk -> show
  function push() { const s = getShow(); if (s) { s.auto = st.auto; s.beamsOn = st.beamsOn; s.lasersOn = st.lasersOn; s.autoPyro = st.autoPyro; s.dimmer = st.dimmer; if (s.paletteId !== st.palette) s.setPalette(st.palette); if (s.lookId !== st.look) s.setLook(st.look); } draw(); }
  // show -> desk, after something else has changed the show or calm mode
  function sync() { const s = getShow(); if (s) { st.auto = s.auto; st.beamsOn = s.beamsOn; st.lasersOn = s.lasersOn; st.autoPyro = s.autoPyro; st.dimmer = s.dimmer; st.palette = s.paletteId; st.look = s.lookId; } draw(); }
  // call after getShow() has started to return the new venue's show: the desk settings travel along
  function setVenue(hall) { releaseAll(); if (pad.drones) pad.drones.firstChild.data = hall ? 'Katto' : 'Droonit'; if (pad.roar) pad.roar.firstChild.data = hall ? 'Joutsen' : 'Hirvi'; push(); }
  function setEvening(on) { evening = !!on; draw(); }

  const next = (list, id) => list[(list.indexOf(id)+1)%list.length];
  // true = the key belongs to the desk. In evening mode Q W E R are left alone (W tilts the camera).
  function onKey(code, shiftKey = false) {
    const n = /^(?:Digit|Numpad)([0-9])$/.exec(code); if (n) { const f = FX[(+n[1]+9)%10]; if (f) hit(f[0], code, shiftKey); return !!f; }
    if (code === 'Space') { hitDrop(shiftKey); return true; }
    const m = MUS.find(q => 'Key'+q[2] === code); if (m) { if (evening) return false; queue(m[0]); return true; }
    switch (code) {
      case 'KeyT': pick('palette', next(PAL_IDS, st.palette)); return true;
      case 'KeyY': pick('look', next(LOOK_IDS, st.look)); return true;
      case 'KeyU': flip('beamsOn'); return true;
      case 'KeyI': flip('lasersOn'); return true;
      case 'KeyO': flip('auto'); return true;
    }
    return false;
  }
  // true = the key was holding a pad
  function onKeyUp(code) { for (const k in held) if (held[k].src === code) return holdOff(k, code); return false; }
  draw();
  return { sync, onKey, onKeyUp, onBeat, tick, releaseAll, setVenue, setEvening };
}
