// Who stands where in the near crowd, and who gets the best models. Used by world-crowd.js.
//  crowdLayout()  a tileable plan of friend groups (texture for the shader + the same numbers for the CPU)
//  createWatch()  finds the people nearest to the camera ten times a second, keeps a little state for the innermost ones
//                 (glances at the player, side steps, keeping distance) and writes the instance lists of the detailed meshes
import { rng } from './stage-lib.js';

const sst = (a, b, x) => { x = Math.min(1, Math.max(0, (x-a)/(b-a))); return x*x*(3-2*x); }, fr = x => x - Math.floor(x), clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b-a)*t;
export const TILE = 32;
const dist = (x, z) => Math.sqrt(x*x + z*z);

// blocked areas: FOH, delay towers, barrier, walkways (same rule in GLSL: BLOCK in world-crowd.js)
export const blocked = (x, z) => z < 7 || z > 150 || Math.abs(x) > 74 || (Math.abs(x) < 7 && z > 63 && z < 78) || (Math.abs(Math.abs(x)-38) < 2.6 && (Math.abs(z-60) < 2.6 || Math.abs(z-110) < 2.6)) || (Math.abs(Math.abs(x)-24) < 1.4 && z > 40) || Math.abs(z-92) < 1.8;
export const keyOf = (y, z, w) => fr(y*31.7 + z*17.3 + w*5.1);
// the fourth random number that gives somebody the wanted key (who leaves when, who stays for the sunrise)
export const solveKey = (y, z, key, u) => (fr(key - y*31.7 - z*17.3) + Math.floor(u*4.999))/5.1;

// Friend groups of 1-5 on a torus of TILE x TILE cells. Every cell owns at most one person.
// Texels per cell: [dx, dz (metres from the cell corner), scale (0 = nobody), direction to the friends] [rnd x4] [group hash, soc + 2*kind, -, -]
// kind: 0 nobody special, 1 = the friend stands right at his left side, 2 = at his right side (couples)
export function crowdLayout(cs, dens = .90) {
  const R = rng(77), L = TILE*cs, N = Math.round(TILE*TILE*dens), P = [], G = [], wrap = d => d - Math.round(d/L)*L;
  while (P.length < N) { const u = R(), n = Math.min(N-P.length, u < .09 ? 1 : u < .40 ? 2 : u < .68 ? 3 : u < .88 ? 4 : 5); let bx = 0, bz = 0, bd = -1; // best candidate for the middle of the group
    for (let k = 0; k < 14; k++) { const x = R()*L, z = R()*L; let d = 1e9; for (const g of G) d = Math.min(d, dist(wrap(x-g.x), wrap(z-g.z)) - g.r); if (d > bd) { bd = d; bx = x; bz = z; } }
    const couple = n === 2 && R() < .55, r = n === 1 ? 0 : couple ? .25 : [0,0,.31,.37,.44,.50][n], a0 = couple ? (R()-.5)*.7 : n === 2 ? (R()-.5)*2.2 : R()*6.28, g = { x:bx, z:bz, r, n, h:.02+.96*R(), key:R(), couple, m:[] }; G.push(g);
    for (let i = 0; i < n; i++) { const a = a0 + i/n*6.2832 + (n > 2 ? (R()-.5)*.5 : 0), p = { x:bx + Math.cos(a)*r, z:bz + Math.sin(a)*r, g, i, ox:Math.cos(a)*r, oz:Math.sin(a)*r }; P.push(p); g.m.push(p); } }
  // relax: groups keep their shape, strangers keep more distance than friends
  const M = Math.ceil(L/1.1), cell = L/M, buck = Array.from({ length:M*M }, () => []), own = cs > .85 ? .56 : .53, far = cs > .85 ? .98 : .86;
  for (let it = 0; it < 56; it++) { for (const b of buck) b.length = 0; for (const p of P) { p.x = ((p.x%L)+L)%L; p.z = ((p.z%L)+L)%L; buck[Math.floor(p.x/cell)%M + (Math.floor(p.z/cell)%M)*M].push(p); p.dx = p.dz = 0; }
    for (const p of P) { const ci = Math.floor(p.x/cell), cj = Math.floor(p.z/cell); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of buck[(ci+i+M)%M + ((cj+j+M)%M)*M]) if (q !== p) { let dx = wrap(p.x-q.x), dz = wrap(p.z-q.z), d = dist(dx, dz) || .01; const w = p.g === q.g ? (p.g.couple ? .50 : own) : far; if (d < w) { const k = (w-d)/d*(p.g === q.g ? .5 : .32); p.dx += dx*k; p.dz += dz*k; } } }
    for (const g of G) { let x = 0, z = 0; const a = g.m[0]; for (const p of g.m) { x += wrap(p.x+p.dx-a.x); z += wrap(p.z+p.dz-a.z); } g.cx = a.x + x/g.n; g.cz = a.z + z/g.n; }
    for (const p of P) { const k = it < 48 ? .35 : .1; p.x += p.dx + wrap(p.g.cx + p.ox - p.x - p.dx)*k; p.z += p.dz + wrap(p.g.cz + p.oz - p.z - p.dz)*k; } }
  // hand the people out to the cells
  const data = new Float32Array(TILE*3*TILE*4), taken = new Array(TILE*TILE).fill(null); let reach = 0;
  for (const p of P) { p.x = ((p.x%L)+L)%L; p.z = ((p.z%L)+L)%L; const ci = Math.floor(p.x/cs), cj = Math.floor(p.z/cs); p.c = []; for (let i = ci-2; i <= ci+2; i++) for (let j = cj-2; j <= cj+2; j++) { const d = Math.hypot(wrap((i+.5)*cs-p.x), wrap((j+.5)*cs-p.z)); if (d < cs*1.3) p.c.push([d, (i+TILE)%TILE + ((j+TILE)%TILE)*TILE]); } p.c.sort((a, b) => a[0]-b[0]); }
  const seen = new Int32Array(TILE*TILE).fill(-1), place = (p, m) => { for (const [, k] of p.c) if (!taken[k]) { taken[k] = p; return true; } for (const [, k] of p.c) { if (seen[k] === m) continue; seen[k] = m; if (place(taken[k], m)) { taken[k] = p; return true; } } return false; }; // matching with swaps
  P.forEach((p, m) => place(p, m)); taken.forEach((p, k) => { if (p) reach = Math.max(reach, p.c.find(e => e[1] === k)[0]); });
  taken.forEach((p, k) => { if (!p) return; const g = p.g, i = k%TILE, j = (k-i)/TILE, o = k*12, y = R(), z = R(); let fx = 0, fz = 0; if (g.n > 1) { for (const q of g.m) if (q !== p) { fx += wrap(q.x-p.x); fz += wrap(q.z-p.z); } }
    data[o] = wrap(p.x-(i+.5)*cs) + .5*cs; data[o+1] = wrap(p.z-(j+.5)*cs) + .5*cs; data[o+2] = .94 + .13*R(); data[o+3] = Math.atan2(fx, fz);
    data[o+4] = R(); data[o+5] = y; data[o+6] = z; data[o+7] = solveKey(y, z, fr(g.key + (g.key > .92 ? 0 : (R()-.5)*.04 + 1)), R());
    const kind = g.couple ? (wrap(g.m[1-p.i].x-p.x) < 0 ? 1 : 2) : 0; data[o+8] = g.n > 1 ? g.h : 0; data[o+9] = (g.n > 1 ? .35 + .64*R() : 0) + 2*kind; }); // facing -z the left side is -x
  return { data, reach, count:P.length };
}

export function createWatch({ ctx, n, pos, rnd, extra, lay, cs, un, caps, off }) {
  const { S, U, Q } = ctx, low = Q.tier === 'low', D = lay.data, u = { uR0:un.uR0, uR1:un.uR1, uFwd:un.uFwd }; // the same objects that every crowd material holds
  const { capClose, capNear, max0, max1 } = caps, PAD = low ? 4 : 5, NC = capClose+PAD, NN = capNear ? capNear+PAD+2 : 0, NL = caps.low, MAXC = 260, uC = un.uCone;
  const o = { x:0, z:0, w:0, off:0, st:0, vis:1, y:0 }, uF = u.uFwd.value;
  const near = un.uNear.value;

  // ---- where a person really stands now: the same rules as act() in world-crowd.js
  const clearR = (cx, cz, R, Rm) => { const ex = o.x-cx, ez = o.z-cz, l = Math.hypot(ex, ez); if (R <= 0 || l >= Rm) return; const q = R + l*(Rm-R)/Rm, i = l > .001 ? 1/l : 0; o.x = cx + (i ? ex*i : 1)*q; o.z = cz + ez*i*q; };
  function where(x, z, rx, ry, rz, rw, code, shift) { o.x = x; o.z = z; o.w = o.off = o.st = 0; o.vis = 1; o.y = 0; o.busy = 0; const pit = U.uPit.value, split = U.uSplit.value, pl = U.uPl.value, cam = U.uCam.value, dance = U.uDance.value, beat = U.uBeat.value, time = U.uTime.value, fill = U.uFill.value, leave = U.uLeave.value;
    if (code > 1.5 && code < 3.5) { o.y = 7.13; return; }
    if (code < -.5 && (fill < .999 || leave > .0005)) { const k = keyOf(ry, rz, rw), zn = sst(5, 95, z), side = x < 0 ? -1 : 1; let f = 0;
      if (fill < .999) { const th = mix(k*.52, .16+.83*k, zn); f = Math.max(th-fill, 0)*240; if (f > 42) o.vis = 0; o.w = sst(0, 1.2, f)*un.uFlow.value; }
      if (leave > .0005) { if (k > .92) o.st = (k-.92)/.08 + .001; else { f = Math.max(leave - (.015 + .60*(.68*k/.92 + .32*(1-zn))), 0)*130; if (f > 47) o.vis = 0; o.w = sst(0, 1.1, f); } }
      if (f > 0) { o.off = f; const z0 = z; o.z += f; let ax = Math.abs(x); if (ax >= 8) ax *= 1 - .0035*f; let g = sst(50, 60, o.z)*(1-sst(81, 90, o.z))*(z0 <= 79 ? 1 : 0); ax = Math.max(ax, (7.7 + .12*ax)*g); g = sst(105, 165, o.z); if (o.z >= 100) ax = mix(ax, 1 + ax*.10, g); o.x = side*ax; if (o.z > 172) o.vis = 0; }
      if (o.st > 0 && shift > 0) { shift %= 262144; const k2 = sst(.02 + .06*rx, .10 + .06*rx, leave), ix = Math.floor(shift/512); o.x += (ix-256)/64*k2; o.z += (shift-ix*512-256)/64*k2; } }
    const R = pit.z;
    if (R > .05) { let ex = o.x-pit.x, ez = o.z-pit.y; const rho = Math.hypot(ex, ez), amt = pit.w, ux = rho > .001 ? ex/rho : 1, uz = rho > .001 ? ez/rho : 0;
      if (split > .001 && Math.abs(ez) < R*1.25) { const s = ex < 0 ? -1 : 1, hw = split*R*.6*(1-sst(.75, 1.25, Math.abs(ez)/R)), Rm = R*1.75; if (Math.abs(ex) < Rm) o.x = pit.x + s*(hw + Math.abs(ex)*(Rm-hw)/Rm); }
      const rim = (1-amt)*(1-Math.min(1, split*6)); if (rho < R*1.7) { clearR(pit.x, pit.y, R*rim, R*1.7); if (amt > .01 && rho < R*1.02) { const in_ = 1-sst(R*.9, R*1.02, rho); let m = rw < .5 ? 1 : 2; if (rho > R*.62) m = 1; const a = un.uPitPh.value*m*in_, c = Math.cos(a), s = Math.sin(a), wx = c*ux - s*uz, wz = s*ux + c*uz, puls = Math.sin(beat*1.5708 + rx*6.283), jab = Math.pow(Math.max(Math.sin(beat*3.14159 + ry*6.283), 0), 6), j = jab*.35*(rz-.5)*2, r2 = rho*(1+.13*puls);
          o.x = mix(o.x, pit.x + wx*r2 + Math.sin(time*2.3 + rx*40)*.30 - wz*j, amt); o.z = mix(o.z, pit.y + wz*r2 + Math.cos(time*2.7 + ry*40)*.30 + wx*j, amt); o.busy = amt; } } }
    const ring = pl.z; if (ring > .05) { const Rr = ring + .30; clearR(pl.x, pl.y, Rr, Rr*1.9 + 1.2); }
    if (code > 3.5) { const i = code-4, en = sst(.08+.10*i, .30+.12*i, dance.y), an = [.85,-1.05,1.75,-1.95][i], q = mix(ring+.9, ring*.70, en); o.x = pl.x + Math.sin(an)*q; o.z = pl.y - Math.cos(an)*q; if (ring < 1.6 || en < .01) o.vis = 0; }
    if (pl.w > .5 && ring <= .8) clearR(pl.x, pl.y, .90, 2.6);
    if (cam.y < 4.6) { const d = code > 3.5; clearR(cam.x, cam.z, d ? 1.7 : .92, d ? 4 : 2.7);
      if (pl.w > .5) { let ax = pl.x-cam.x, az = pl.y-cam.z; const L = Math.max(Math.hypot(ax, az), .1); ax /= L; az /= L; const ex = o.x-cam.x, ez = o.z-cam.z, t = ex*ax + ez*az, s = -ex*az + ez*ax, k = sst(-.6, .3, t)*(1-sst(L-.5, L+.3, t)); if (k > 0) { const w = d ? 1.15 : .80, s2 = (s < 0 ? -1 : 1)*Math.sqrt(s*s + w*w*k); o.x = cam.x + ax*t - az*s2; o.z = cam.z + az*t + ax*s2; } }
      else { const s = o.x-cam.x, t = cam.z-o.z, k = sst(.4, 1, t)*(1-sst(2.4, 3.8, t)); if (k > 0) o.x = cam.x + (s < 0 ? -1 : 1)*Math.sqrt(s*s + .1156*k); } } }
  // distance used for the level of detail: true distance in view, further away when out of view. Same as lodD() in GLSL
  const lodD = (x, z, y) => { const c = U.uCam.value, ex = x-c.x, ez = z-c.z, l = Math.hypot(ex, ez, Math.max(Math.abs(c.y-1.2-y)-.8, 0)), bx = ex+uF.x*.9, bz = ez+uF.y*.9, k = (bx*uF.x + bz*uF.y)/Math.max(Math.hypot(bx, bz), .01); return l*(1 + 1.8*(1-sst(uF.z-.30, uF.z, k))); };

  // ---- candidates (rebuilt ten times a second or when the camera turns). Origin of a person = iSoc.w: 0.. extras, -1 near set, -2 far set, -3 pit
  const list3 = n => ({ iPos:new Float32Array(n*4), iRnd:new Float32Array(n*4), iSoc:new Float32Array(n*4) }), A = { ...list3(NC), iAct:new Float32Array(NC*4), iMov:new Float32Array(NC*4) }, B = list3(NN), E = list3(NL);
  const C = { n:0, vis:new Uint8Array(MAXC), d:new Float32Array(MAXC), id:new Int32Array(MAXC), p:new Float32Array(MAXC*12) }, ord = new Int16Array(MAXC); // p: x z sc shift | rnd | g dir soc code
  const wr = i => ((i%TILE)+TILE)%TILE; let lim = 0, nl = 0, cone = -1; const T = list3(NL), dT = new Float32Array(NL), oT = new Int16Array(NL); // the plain ones are collected here and copied nearest first
  const store = (T, j, x, z, sc, shift, a, b, c, d, g, dir, soc, code) => { T.iPos[j] = x; T.iPos[j+1] = z; T.iPos[j+2] = sc; T.iPos[j+3] = shift; T.iRnd[j] = a; T.iRnd[j+1] = b; T.iRnd[j+2] = c; T.iRnd[j+3] = d; T.iSoc[j] = g; T.iSoc[j+1] = dir; T.iSoc[j+2] = soc; T.iSoc[j+3] = code; };
  function cand(id, x, z, sc, shift, a, b, c, d, g, dir, soc, code) { where(x, z, a, b, c, d, code, shift); if (!o.vis) return; const l = lodD(o.x, o.z, o.y), cam = U.uCam.value, ex = o.x-cam.x+uF.x*1.5, ez = o.z-cam.z+uF.y*1.5, vis = ex*uF.x + ez*uF.y > cone*Math.sqrt(ex*ex + ez*ez); // can he be seen before the next rebuild?
    if (vis && (code === -1 || code === -3) && l > R1-.6 && nl < NL) { dT[nl] = l; store(T, nl++*4, x, z, sc, shift, a, b, c, d, g, dir, soc, code); }
    if (l > lim || C.n >= MAXC) return; const k = C.n++, q = k*12, p = C.p; C.d[k] = l; C.vis[k] = vis ? 1 : 0; C.id[k] = id; p[q] = x; p[q+1] = z; p[q+2] = sc; p[q+3] = shift; p[q+4] = a; p[q+5] = b; p[q+6] = c; p[q+7] = d; p[q+8] = g; p[q+9] = dir; p[q+10] = soc; p[q+11] = code; }
  function cells(cx, cz, R, pit) { const ci = Math.floor(cx/cs), cj = Math.floor(cz/cs), K = Math.ceil((R+lay.reach)/cs) + 1, pr = un.uPitN.value, p = U.uPit.value;
    for (let i = ci-K; i <= ci+K; i++) for (let j = cj-K; j <= cj+K; j++) { const q = (wr(j)*TILE + wr(i))*12; if (D[q+2] === 0) continue; const x = i*cs + D[q], z = j*cs + D[q+1], dd = Math.hypot(x-near.x, z-near.y);
      if (pit ? dd < near.z-.3 || Math.hypot(x-p.x, z-p.y) > pr+.3 : dd > near.z+.3) continue; if (blocked(x, z)) continue; cand((i+400)*1000 + j + 1000400, x, z, D[q+2], 0, D[q+4], D[q+5], D[q+6], D[q+7], D[q+8], D[q+3], D[q+9], pit ? -3 : -1); } }
  let wide = 9, moving = false, age = 1, lx = 1e9, lz = 0, lf = 0, lp = 0, R0 = 0, R1 = 0;

  // ---- state of the innermost ones
  const mk = () => Array.from({ length:NC }, () => ({ id:-1, qx:0, qz:0, ox:0, oz:0, sp:0, step:0, ph:0, turn:0, att:0, look:0, wait:0, t:0, nod:0, cheer:0, chT:0, smile:0, px:0, pz:0, d:0, fx:0, fz:-1, fresh:true })); let cur = mk(), old = mk(), nc = 0, nv = 0, nb = 0; const rand = rng(4711), copyS = ['qx','qz','ox','oz','sp','step','ph','turn','att','look','wait','t','nod','cheer','chT','smile'];
  function rebuild(dt) { const cam = U.uCam.value, pl = U.uPl.value; moving = U.uLeave.value > .0005 || U.uFill.value < .999; C.n = nl = 0; lim = max1 + .5; cone = wide > 3 ? -1 : Math.cos(Math.min(3.1, wide + .16));
    { cells(near.x, near.y, near.z, false); if (un.uPitN.value > 0 && U.uPit.value.z > .05) cells(U.uPit.value.x, U.uPit.value.y, un.uPitN.value, true);
      if (cam.y < 14) { const far = lim + (moving ? 0 : 4); for (let i = 0; i < n; i++) { const j = i*4, x = pos[j], z = pos[j+1], dz = cam.z - z; if (dz < -far-2) break; if (dz > far + (moving ? 47 : 0) || Math.abs(x-cam.x) > far + (moving ? 17 : 0) || Math.hypot(x-near.x, z-near.y) < near.z-.3 || un.uPitN.value > 0 && Math.hypot(x-U.uPit.value.x, z-U.uPit.value.y) < un.uPitN.value-.3) continue; cand(i, x, z, pos[j+2], pos[j+3], rnd[j], rnd[j+1], rnd[j+2], rnd[j+3], 0, 0, 0, -2); } } }
    for (let i = 0; i < extra.n; i++) { const j = i*4, code = extra.pos[j+3], x = extra.pos[j], z = extra.pos[j+1]; if (code < 1.5) { const p = U.uPit.value; if (p.z > .05 && Math.hypot(x-p.x, z-p.y) < p.z*1.3 || pl.z > .05 && Math.hypot(x-pl.x, z-pl.y) < pl.z*2+1.4 || Math.hypot(x-cam.x, z-cam.z) < 1.5 || U.uDawn.value > .03 || U.uFill.value < .72 || U.uLeave.value > .001) continue; }
      cand(2e6+i, x, z, extra.pos[j+2], 0, extra.rnd[j], extra.rnd[j+1], extra.rnd[j+2], extra.rnd[j+3], 0, 0, 0, code); }
    // plain ones: nearest first, hidden pixels are cheaper that way
    for (let i = 0; i < nl; i++) { let k = i; const d = dT[i]; while (k > 0 && dT[oT[k-1]] > d) { oT[k] = oT[k-1]; k--; } oT[k] = i; } for (let i = 0; i < nl; i++) { const p = oT[i]*4, j = i*4; for (let c = 0; c < 4; c++) { E.iPos[j+c] = T.iPos[p+c]; E.iRnd[j+c] = T.iRnd[p+c]; E.iSoc[j+c] = T.iSoc[p+c]; } }
    // sort by distance
    const m = C.n; for (let i = 0; i < m; i++) { let k = i; const d = C.d[i]; while (k > 0 && C.d[ord[k-1]] > d) { ord[k] = ord[k-1]; k--; } ord[k] = i; }
    const at = k => k < m ? C.d[ord[k]] : 1e9, t0 = Math.min(max0, at(capClose)), t1 = capNear ? Math.min(max1, at(capClose+capNear)) : 0, ease = (r, t) => dt > 5 ? t : r + clamp(t-r, -2*dt, 1*dt);
    R0 = Math.min(ease(R0, t0), at(NC-1) - .25); R1 = NN ? Math.max(R0, Math.min(ease(R1, t1), at(NC+NN-1-PAD) - .25)) : R0; // the lists hold a margin, nobody may go missing between two rebuilds
    u.uR0.value = R0; u.uR1.value = R1;
    { const t = old; old = cur; cur = t; } const no = nc; nc = nb = 0;
    // two rounds: those in view come first, only they are drawn; all of them keep moving
    for (let pass = 0; pass < 2; pass++) { for (let k = 0; k < m; k++) { const i = ord[k], d = C.d[i], q = i*12, p = C.p; if (pass === 1-C.vis[i] && d < R0+.38 && nc < NC) { const s = cur[nc], j = nc*4, id = C.id[i]; let f = null; for (let e = 0; e < no; e++) if (old[e].id === id) { f = old[e]; break; } s.id = id; s.fresh = !f; if (f) for (const c of copyS) s[c] = f[c]; else { for (const c of copyS) s[c] = 0; s.wait = rand()*7; s.ph = rand()*8; }
          for (let c = 0; c < 4; c++) { A.iPos[j+c] = p[q+c]; A.iRnd[j+c] = p[q+4+c]; A.iSoc[j+c] = p[q+8+c]; } nc++; }
      if (pass === 0 && C.vis[i] && d > R0-.38 && d < R1+.38 && nb < NN) { const j = nb*4; for (let c = 0; c < 4; c++) { B.iPos[j+c] = p[q+c]; B.iRnd[j+c] = p[q+4+c]; B.iSoc[j+c] = p[q+8+c]; } nb++; } } if (!pass) nv = nc; } }

  // ---- every frame, about 20-40 people: distance keeping, side steps, glances
  let gaze = 0;
  function update(dt) { const cam = ctx.camera.position, e = ctx.camera.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1; uF.x = fx/fl; uF.y = fz/fl; const half = Math.atan(Math.tan(ctx.camera.fov*.00872665)*ctx.camera.aspect); uF.z = fl < .75 ? -1 : Math.cos(Math.min(1.5, half + .10));
    { const tv = Math.tan(ctx.camera.fov*.00872665), w = fl - tv*Math.abs(e[4]*uF.x + e[6]*uF.y); wide = w < .12 ? 9 : Math.atan(tv*ctx.camera.aspect/w); uC.value = wide > 3 ? -1 : Math.cos(Math.min(3.1, wide + .03)); } // widest direction on the ground that the picture can show
    age += dt; const jump = Math.hypot(cam.x-lx, cam.z-lz) > .22 || Math.abs(Math.atan2(uF.x, uF.y) - lf) > .08 || un.uPitN.value !== lp; lp = un.uPitN.value; let built = false; if (age > .1 || jump) { rebuild(lx > 1e8 ? 9 : age); built = true; age = 0; lx = cam.x; lz = cam.z; lf = Math.atan2(uF.x, uF.y); }
    const pl = U.uPl.value, third = pl.w > .5, px = third ? pl.x : cam.x, pz = third ? pl.y : cam.z, crowd = S.view === 'crowd', wave = U.uWave.value, dn = U.uDance.value.y; dt = Math.min(dt, .1); gaze = 0; for (let i = 0; i < nc; i++) if (cur[i].look > 0) gaze++;
    const inv = dt > 0 ? 1/dt : 0, dec = Math.exp(-dt*1.2);
    for (let i = 0; i < nc; i++) { const s = cur[i], j = i*4, P = A.iPos, R = A.iRnd, code = A.iSoc[j+3]; where(P[j], P[j+1], R[j], R[j+1], R[j+2], R[j+3], code, P[j+3]); s.px = o.x; s.pz = o.z; s.busy = o.busy; s.w = o.w; s.st = o.st; s.code = code; s.d = lodD(o.x, o.z, o.y); s.k = 1-sst(R0-.8, R0-.1, s.d);
      s.ox *= dec; s.oz *= dec; }
    // nobody stands inside another one: friends .40 m, others .50 m
    for (let it = 0; it < 3; it++) for (let i = 0; i < nc; i++) { const a = cur[i]; if (a.code > -.5 || a.k <= 0) continue; for (let k = i+1; k < nc; k++) { const b = cur[k]; if (b.code > -.5) continue; const dx = b.px+b.ox-a.px-a.ox, dz = b.pz+b.oz-a.pz-a.oz, sa = a.st > 0 && a.w < .1, sb = b.st > 0 && b.w < .1, w = sa !== sb ? .74 : A.iSoc[i*4] > 0 && A.iSoc[i*4] === A.iSoc[k*4] ? .44 : .52, d2 = dx*dx + dz*dz; if (d2 >= w*w) continue; const d = Math.sqrt(d2) || .01, m = (w-d)/d*.5*Math.min(1, dt*22); const ma = sa === sb ? 1 : sa ? 0 : 2, mb = 2-ma; a.ox -= dx*m*ma; a.oz -= dz*m*ma; b.ox += dx*m*mb; b.oz += dz*m*mb; /* walkers go round those who sit */ } }
    for (let i = 0; i < nc; i++) { const s = cur[i], j = i*4, code = s.code; { const l = Math.hypot(s.ox, s.oz); if (l > .5) { s.ox *= .5/l; s.oz *= .5/l; } }
      let x = s.px + s.ox*s.k, z = s.pz + s.oz*s.k; if (cam.y < 3 && code < -.5) { const cx = x-cam.x, cz = z-cam.z, l = Math.hypot(cx, cz); if (l < .85) { s.ox += cx/(l||1)*(.85-l); s.oz += cz/(l||1)*(.85-l); } }
      const dx = px-x, dz = pz-z, dist = Math.hypot(dx, dz), vx = s.fresh ? 0 : (x-s.qx)*inv, vz = s.fresh ? 0 : (z-s.qz)*inv, v = Math.hypot(vx, vz); s.qx = x; s.qz = z; s.fresh = false;
      // looking direction of the body, roughly
      let bx = -x*.75, bz = -4-z; { const l = Math.hypot(bx, bz); bx /= l; bz /= l; } if (pl.z > .3) { const k = (1-sst(pl.z+1.2, pl.z+2.8, dist))*sst(.3, 1.2, pl.z); bx = mix(bx, dx/(dist||1), k); bz = mix(bz, dz/(dist||1), k); } if (s.w > .5) { bx = 0; bz = U.uLeave.value > .0005 ? 1 : -1; }
      // pushed aside: small steps with the feet, body half turned to where he goes
      const free = code < -.5 && s.busy < .3 && s.w < .3, sp = free ? Math.min(v, 2.2) : 0; s.sp += (sp-s.sp)*Math.min(1, dt*9); s.step += (sst(.22, .8, s.sp)-s.step)*Math.min(1, dt*7);
      if (s.step > .01 && v > .02) { const cr = bx*vz - bz*vx, dt2 = vx*bx + vz*bz; let a = Math.atan2(cr, dt2), dir = 1; if (Math.abs(a) > 1.9) { a -= Math.sign(a)*Math.PI; dir = -1; } s.turn += (clamp(a, -.95, .95)*s.step-s.turn)*Math.min(1, dt*6); s.ph += dir*Math.max(v, .35)*dt/caps.stride; } else s.turn *= Math.exp(-dt*3);
      // glances: a few people at a time, for one or two seconds
      const seen = (dx*bx + dz*bz)/(dist||1); s.wait -= dt; s.t += dt; if (s.look > 0) { s.look -= dt; if (dist > 3.8 || seen < -.45) s.look = Math.min(s.look, 0); if (s.look <= 0) s.wait = 4 + rand()*13; }
      else if (crowd && free && dist < 3.1 && seen > -.35) { if (sp > .5 && dist < 1.5 && s.wait > .4 && rand() < .75) s.wait = .1 + rand()*.25; if (wave.y > .5 && Math.abs(wave.x-dist) < 1.5 && s.wait > 1) s.wait = rand()*1.6 - .7; if (dn > .2 && s.wait > 3) s.wait = rand()*3;
        if (s.wait <= 0) { if (gaze < (dn > .2 ? 7 : 3) + (wave.y > .1 ? 4 : 0)) { gaze++; s.t = 0; s.look = 1.1 + rand()*1.7; s.nod = rand() < .45 ? 1 : 0; s.chT = U.uEnergy.value > .65 && rand() < .28 ? 1 : 0; } else s.wait = .6 + rand()*2; } }
      s.att += ((s.look > 0 ? 1 : 0) - s.att)*Math.min(1, dt*(s.look > 0 ? 5.5 : 3.2)); const sm = s.look > 0 && s.t > .35 ? 1 : 0; s.smile += (sm-s.smile)*Math.min(1, dt*(sm ? 4 : 1.2)); s.cheer += ((s.look > .5 && s.chT > 0 && s.t > .5 ? 1 : 0)-s.cheer)*Math.min(1, dt*4);
      const nod = s.nod && s.look > 0 && s.t > .55 && s.t < 1.35 ? Math.sin((s.t-.55)*Math.PI/.4)*.16 : 0;
      A.iAct[j] = s.att*s.k; A.iAct[j+1] = s.smile*s.k; A.iAct[j+2] = s.step*s.k; A.iAct[j+3] = nod*s.k + Math.round(s.cheer*s.k*50); A.iMov[j] = s.ox*s.k; A.iMov[j+1] = s.oz*s.k; A.iMov[j+2] = s.turn*s.k; A.iMov[j+3] = s.ph; }
    return built; }
  return { u, A, B, E, NC, NN, NL, get plain() { return nl; }, update, where:(...a) => { where(...a); return o; }, state:() => cur, get close() { return nc; }, get seen() { return nv; }, get near() { return nb; }, get R0() { return R0; }, get R1() { return R1; } };
}
