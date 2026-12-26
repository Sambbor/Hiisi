// "Koko ilta": the director of one evening. Forest path at dusk -> gate -> warm-up -> blackout -> main set -> sunrise.
import { nearPath, pathAt, GATE_S, PATH_LEN } from './woods-lib.js';
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x-a)/(b-a))); return x*x*(3-2*x); };
const MAIN = ['intro','break','build','drop','raw','break','build','drop2','raw','drop','break','build','drop2'], FINALE = MAIN.length - 1; // the last three are the closing song

export function createEvening(ctx, P, audio, ui, sleep) {
  let base = 0; const { S } = ctx, near = {}, E = { on:false, phase:'off', t:0, stats:null }; let far = 1, foot = 0, stepN = 0, said = {}, lastX = 0, lastZ = 0, dawnT = 0, lastIdx = -1, awakeN = 0, inField = false;
  const once = (k, f) => { if (!said[k]) { said[k] = 1; f(); } };
  const to = p => { E.phase = p; E.t = 0; ui.phase(p); };
  const zero = () => { S.dusk = S.dawn = S.walk = S.leave = 0; S.fill = 1; S.evening = false; P.walkArea = false; };

  // start screen: the camera stands on the path
  E.preview = on => { if (E.on) return; if (on) { S.evening = true; S.dusk = 1; S.walk = 1; S.fill = .35; S.leave = S.dawn = 0; } else zero(); };
  E.start = () => { E.jump = false; inField = false; E.on = true; S.evening = true; S.awake = 0; S.dusk = 1; S.walk = 1; S.dawn = S.leave = 0; S.fill = .35; far = 1; foot = 0; said = {}; dawnT = 0; lastIdx = -1; awakeN = 0; E.finale = false;
    E.stats = { metres:0, hits:0, combo:0, awake:0, t0:S.time }; const a = pathAt(3), b = pathAt(12); P.x = lastX = a.x; P.z = lastZ = a.z; P.yaw = P.faceYaw = Math.atan2(a.x-b.x, a.z-b.z); P.pitch = .06; P.third = false; P.walkArea = true;
    audio.setFar(1); audio.playlist(audio.warm(), 0, 0); to('walk'); };
  E.stop = () => { E.jump = false; if (!E.on) return; E.on = false; E.phase = 'off'; E.finale = false; zero(); audio.setFar(0); audio.ambient('wood', 0); audio.ambient('birds', 0); if (P.z > 145) { P.x = 0; P.z = 47; P.yaw = 0; P.pitch = .25; } ui.phase('off'); };
  function gate() { ui.gate(); audio.sfx('beep'); audio.sfx('cheer', { gain:.5, delay:.35 }); to('warm'); }
  // the warm-up is cut, Hiisi sleeps until the field wakes him, and the main set starts from its first drop
  function hush() { to('hush0'); if (!sleep.start({ list:[...MAIN.slice(3), 'dawn1', 'dawn2'], q:16, wake:() => { if (E.on) { S.dusk = 0; to('main'); } } })) { audio.playlist([...MAIN, 'dawn1', 'dawn2'], -1); base = 0; to('main'); } else base = 3; }
  // "next part" button
  E.skip = () => { if (E.phase === 'walk') { P.x = 0; P.z = 179; P.yaw = P.faceYaw = -.03; P.pitch = .06; lastX = P.x; lastZ = P.z; gate(); }
    else if (E.phase === 'warm') hush(); else if (E.phase === 'main') { audio.playlist(['dawn1', 'dawn2'], -1); E.jump = true; } };

  E.update = (dt, st) => {
    if (!E.on) return; E.t += dt; const ph = E.phase, seg = st.seg || '';
    const mv = Math.hypot(P.x-lastX, P.z-lastZ); if (mv < 2) E.stats.metres += mv; lastX = P.x; lastZ = P.z;
    const outside = P.z > 150; nearPath(P.x, P.z, near);
    // gravel under the feet
    const f = Math.floor(P.walkPhase + .5); if (f !== foot) { foot = f; if (P.walking && outside && S.view === 'crowd') audio.sfx('step'+(1+(stepN = (stepN+1+(Math.random()*2|0))%3)), { gain:.55+.25*Math.random(), pan:f&1 ? .18 : -.18 }); }
    // distance to the music, forest ambience, woods look
    const cam = ctx.camera.position, woods = S.view === 'crowd' ? smooth(177, 191, cam.z) : 0; S.walk += (woods-S.walk)*(1-Math.exp(-dt*6)); if (S.walk < .002) S.walk = 0;
    const want = S.view !== 'crowd' ? 0 : P.z > 184 ? 1 - .52*smooth(0, GATE_S, near.s) : P.z > 120 ? .48*smooth(118, 184, P.z) : 0; far += (want-far)*(1-Math.exp(-dt*1.6)); audio.setFar(far);
    const birds = ph === 'dawn' ? .55*smooth(14, 55, dawnT) : 0; audio.ambient('wood', ph === 'dawn' ? .10*smooth(10, 40, dawnT) : .42*smooth(150, 200, P.z)); audio.ambient('birds', birds);

    if (ph === 'walk') { const u = near.s/GATE_S;
      if (u > .30) once('a', () => ui.whisper('Basso tuntuu jo maassa'));
      if (u > .62) once('b', () => ui.whisper('Portti häämöttää'));
      if (P.z < 182.5) gate(); }
    else if (ph === 'warm') { const k = smooth(0, 105, E.t); S.fill = .35 + .60*k; S.dusk = 1 - .80*k; if (E.t > 9 && P.z > 140) once('c', () => ui.whisper('Kävele kentälle')); if (E.t > 100 && P.z < 132 || E.t > 160) hush(); }
    else if (ph === 'hush0') { if (sleep.phase !== 'fall') to('hush'); }
    else if (ph === 'hush') { S.fill += (1-S.fill)*(1-Math.exp(-dt/9)); }
    else if (ph === 'main') { S.fill = Math.min(1, S.fill + dt/25); S.dusk = Math.max(0, S.dusk - dt/8); const i = st.idx + base; if (i !== lastIdx) { lastIdx = i; if (i === FINALE-2 && !E.jump) ui.banner('Viimeinen biisi'); } E.finale = i === FINALE && !E.jump && seg === 'drop2';
      if (seg.startsWith('dawn')) { E.finale = E.jump = false; to('dawn'); } }
    else if (ph === 'dawn' || ph === 'over') { dawnT += dt; S.dawn = Math.min(1, dawnT/92); S.leave = Math.max(0, Math.min(1, (dawnT-7)/100)); S.awake = Math.max(0, S.awake - dt*.5);
      if (P.z < 188) inField = true; if (dawnT > 20 && S.view !== 'dj') once('e', () => ui.whisper('Aurinko nousee lavan oikealta puolelta')); if (ph === 'dawn' && (dawnT > 104 || inField && P.z > 193)) { to('over'); E.stats.minutes = Math.round((S.time-E.stats.t0)/60); ui.end(E.stats); } }
    if (S.awake > 0 && !E.wasAwake) E.stats.awake++; E.wasAwake = S.awake > 0;
  };
  return E;
}
