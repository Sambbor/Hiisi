// Hiiden hirvi: colossal faceted elk mask. Armour plates ride on a control grid (rows down the face, columns front->back), mirrored in x.
import { Geo, Led, V, K, rng } from './stage-lib.js';

// rows: y, then [x, z] for columns c0 (centre line) .. c5 (hidden back)
const FACE = [
  [37.0, [0,-7.8],[1.4,-7.9],[2.7,-8.6],[3.3,-9.8],[3.0,-11.3],[0,-12]],
  [35.0, [0,-5.4],[1.8,-5.5],[3.7,-6.4],[4.6,-8.2],[4.2,-10.9],[0,-12.5]],
  [32.6, [0,-3.6],[1.8,-3.6],[3.8,-4.6],[4.8,-7.0],[4.4,-10.6],[0,-13]],
  [30.2, [0,-2.7],[1.3,-2.9],[2.8,-4.9],[4.2,-6.7],[4.0,-10.3],[0,-13]],
  [27.6, [0,-1.8],[1.05,-2.1],[2.5,-3.8],[3.4,-6.2],[3.2,-9.9],[0,-12.5]],
  [24.8, [0,-.8],[.95,-1.1],[1.8,-2.9],[2.4,-5.4],[2.2,-8.7],[0,-11]],
  [22.2, [0,.5],[1.05,.2],[1.7,-1.6],[2.05,-4.1],[1.9,-7.2],[0,-9]],
  [20.0, [0,2.5],[1.7,1.8],[2.6,-.1],[2.7,-2.8],[2.1,-5.6],[0,-7]],
  [17.8, [0,4.4],[2.4,3.4],[3.8,1.1],[3.5,-1.8],[2.4,-4.4],[0,-6]],
  [15.8, [0,5.1],[2.6,4.2],[4.0,1.9],[3.5,-1.0],[2.2,-3.6],[0,-5]],
  [14.2, [0,4.6],[2.2,3.9],[3.3,1.9],[2.9,-.6],[1.8,-3.0],[0,-4]],
  [13.7, [0,2.4],[1.5,2.0],[2.3,.6],[2.1,-1.0],[1.4,-3.0],[0,-4]], // underside of the lip
];
// lower jaw: thin and set back under the overhanging lip
const JAW = [
  [18.9, [0,-5.2],[1.3,-4.8],[2.0,-4.0],[2.1,-3.0]],
  [16.4, [0,-3.0],[1.15,-2.7],[1.8,-1.9],[2.0,-.9]],
  [14.6, [0,-.8],[1.0,-.5],[1.6,.0],[1.8,.7]],
  [13.6, [0,1.5],[.8,1.4],[1.3,1.3],[1.4,1.4]],
];
function surface(G, cen) {
  const at = (r, c) => { const s = c < 0 ? -1 : 1; c = Math.abs(c); r = Math.max(0, Math.min(G.length-1.0001, r)); c = Math.min(G[0].length-2.0001, c);
    const i = r|0, j = c|0, u = r-i, v = c-j, P = (a, b) => [G[a][b+1][0], G[a][0], G[a][b+1][1]];
    const p = V.mix(V.mix(P(i,j), P(i,j+1), v), V.mix(P(i+1,j), P(i+1,j+1), v), u); return [p[0]*s, p[1], p[2]]; };
  const nrm = (r, c) => { const e = .3, a = V.sub(at(r+e, c), at(r-e, c)), b = V.sub(at(r, c+e), at(r, c-e)); let n = V.norm(V.cross(b, a)); const p = at(r, c), o = V.sub(p, cen(p)); return V.dot(n, o) < 0 ? V.mul(n, -1) : n; };
  return { at, nrm };
}

export function buildHead(THREE) {
  const g = new Geo(), l = new Led(), jg = new Geo(), jl = new Led(), R = rng(7), S = surface(FACE, p => [0, p[1]-1.5, -7.5]);
  const M = (t = 1) => [K.ARMOUR, t*.6, R(), 0]; // dark plates: the eyes must win
  // ember core skin under the plates
  const cols = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5];
  for (let r = 0; r < 10; r += .5) for (let i = 0; i < cols.length-1; i++) for (const s of [1, -1]) {
    const f = (a, b) => V.mad(S.at(a, b*s), S.nrm(a, b*s), -.12), c0 = cols[i], c1 = cols[i+1];
    g.quadO(f(r,c0), f(r,c1), f(r+.5,c1), f(r+.5,c0), [K.EMBER, 1, 0, c1 > 3.5 ? .15 : 1], S.nrm(r+.25, (c0+c1)/2*s)); }
  // plate on the grid. sym: loop given for the right half and closed across the centre line
  const plate = (pts, o = {}, tone = 1) => { const res = []; for (const s of o.sym ? [1] : [1, -1]) {
      const L = o.sym ? [...pts, ...pts.slice().reverse().filter(p => p[1] > 0).map(p => [p[0], -p[1]])] : pts.map(p => [p[0], p[1]*s]);
      const e = g.plate(L.map(p => S.at(p[0], p[1])), L.map(p => S.nrm(p[0], p[1])), M(tone), o);
      if (o.led) for (const seg of o.led) l.line(seg.map(i => V.mad(e.rim[i], e.n, .06)), { type:5, w:o.w ?? .1, mix:o.mix ?? 0, seed:.3, gain:o.gain ?? 1 });
      res.push(e); } return res; };
  // forehead shield with a raised keel
  plate([[-.0,0],[0,.8],[1.0,1.02],[1.75,.62],[2.15,0]], { sym:true, lift:.55, thick:.4, bulge:.75, bevel:.35, led:[[3,4,5]], mix:0, gain:.6 }, 1.05);
  // nose bridge lames, each tucked under the previous one
  const N = [[2.0,3.15],[3.2,4.25],[4.3,5.3],[5.35,6.35]];
  N.forEach(([a, b], i) => plate([[a+.32,0],[a-.12,.62],[a+.1,1.0],[b-.12,1.0],[b+.0,.62],[b+.36,0]], { sym:true, lift:.62-i*.09, thick:.34, bulge:.38, bevel:.26, }, 1.08-i*.04));
  // muzzle pad (moose bulb) and heavy upper lip
  plate([[6.75,0],[6.4,.68],[6.75,.9],[7.6,.68],[8.35,.55],[8.6,0]], { sym:true, lift:.45, thick:.55, bulge:1.0, bevel:.5 }, 1.2);
  l.line([0,1,2,3,4,5].map(i => S.at(6.9,0)).slice(0,0).concat([V.mad(S.at(6.8,0), [0,.2,1], .9), V.mad(S.at(8.6,0), [0,.2,1], .92)]), { type:5, w:.07, mix:1, gain:.8 });
  plate([[8.45,0],[8.35,.5],[9.2,.72],[10.2,.6],[10.6,0]], { sym:true, lift:.46, thick:.45, bulge:.6, bevel:.4 }, 1.15);
  plate([[8.4,.62],[8.75,1.7],[9.8,1.8],[10.7,1.3],[10.6,.5],[9.35,.80]], { lift:.42, thick:.45, bulge:.65, bevel:.4 }, 1.05);
  // brow: big overhanging shelf, low inside, high outside = angry
  plate([[2.72,.74],[2.32,.72],[1.45,1.35],[.75,2.5],[.95,3.25],[1.75,3.15],[2.32,2.2],[2.95,1.25]], { lift:1.0, thick:.55, bulge:.35, bevel:.32, back:1.0, led:[[5,6,7,0]], mix:0, w:.13, gain:.95 }, 1.15);
  plate([[1.05,1.12],[.1,1.0],[0,2.2],[.3,2.9],[.68,2.42]], { lift:.4, thick:.35, bulge:.25, }, .9);
  // dark eye socket floor
  for (const s of [1, -1]) { const q = [[2.7,.95],[2.25,2.3],[2.1,3.0],[3.0,2.95],[3.5,2.1],[3.4,1.05]].map(p => V.mad(S.at(p[0], p[1]*s), S.nrm(p[0], p[1]*s), .02)); const c = V.mix(q[0], q[3], .5); for (let i = 0; i < 6; i++) g.triO(q[i], q[(i+1)%6], c, [K.BLACK, .5, 0, 0], [s*.4,0,1]); }
  // cheekbone blade
  plate([[3.62,1.1],[3.6,2.0],[3.05,3.0],[2.2,3.35],[2.6,3.95],[3.7,3.6],[4.7,2.6],[5.0,1.6],[4.6,1.08]], { lift:.6, thick:.45, bulge:.5, bevel:.32, led:[[0,1,2,3]], mix:1, w:.09, gain:.55 }, 1.06);
  // long cheek + jaw muscle
  plate([[4.85,1.1],[5.25,1.62],[5.0,2.2],[6.35,2.0],[6.55,1.35],[6.2,1.06]], { lift:.35, thick:.32, bulge:.3 }, .92);
  plate([[4.95,2.65],[4.0,3.6],[4.6,4.2],[6.4,3.9],[6.6,2.9],[6.4,2.15],[5.2,2.4]], { lift:.42, thick:.36, bulge:.35 }, .85);
  // temple / skull back
  plate([[.1,3.0],[0,3.9],[1.8,4.4],[2.9,4.2],[2.35,3.85],[1.9,3.35],[.75,3.4]], { lift:.35, thick:.35, bulge:.2 }, .8);
  // under-layer so the wide seams show armour, not only embers
  plate([[6.3,.95],[6.2,2.0],[6.6,3.9],[10.2,3.9],[10.4,1.0],[8.0,.5]], { lift:.02, thick:.12, bulge:.0, gap:.02, bevel:.1 }, .62);
  plate([[2.95,.95],[3.3,2.2],[2.6,3.6],[4.5,4.3],[6.6,4.0],[6.55,1.0]], { lift:-.02, thick:.1, bulge:-.1, gap:.02, bevel:.1 }, .55);
  // nostril side plates with crater
  plate([[6.75,1.25],[6.6,2.1],[6.85,3.3],[8.5,3.7],[8.75,2.9],[7.2,2.55],[7.1,1.55]], { lift:.35, thick:.34, bulge:.0 }, .95);
  for (const s of [1, -1]) { // teardrop nostril: raised rim, dark throat, ember deep inside
    const O = [[6.95,1.0],[6.9,1.8],[7.4,2.45],[8.25,2.4],[8.75,1.7],[8.55,.9],[7.7,.78]], c = [7.75,1.5], P = (k, d) => O.map(p => { const r = c[0]+(p[0]-c[0])*k, q = c[1]+(p[1]-c[1])*k; return V.mad(S.at(r, q*s), S.nrm(c[0], c[1]*s), d); });
    const a = P(1.12, .1), b = P(.95, .75), d = P(.66, .5), e = P(.45, -.05), nn = S.nrm(c[0], c[1]*s); const cc = V.mad(S.at(c[0], c[1]*s), nn, -.05);
    for (let i = 0; i < 7; i++) { const j = (i+1)%7, out = V.sub(V.mix(a[i], a[j], .5), cc); g.quadO(a[i], a[j], b[j], b[i], M(1), out); g.quadO(b[i], b[j], d[j], d[i], [K.EDGE, 1.1, .3, 1], nn); g.quadO(d[i], d[j], e[j], e[i], [K.BLACK, .8, 0, 0], V.mul(out, -1)); g.triO(e[i], e[j], cc, [K.EMBER, 1, 0, 1.4], nn); }
    l.line(d.map(p => V.mad(p, nn, .05)), { type:5, w:.08, mix:0, closed:true, gain:.7 }); }
  // side lip
  plate([[8.95,1.75],[8.95,2.8],[8.7,3.8],[9.9,3.8],[9.95,1.7]], { lift:.38, thick:.35, bulge:.35 }, .95);
  // upper fangs hanging from the lip
  const fang = (G, r, c, len, w, dir, at = S) => { const p = at.at(r, c); const b = [[-w,0,0],[w*.4,0,w],[w,0,-w*.4],[-w*.2,0,-w]]; const t = V.add(p, V.mul(V.norm(dir), len)); for (let i = 0; i < 4; i++) G.triO(V.add(p, b[i]), V.add(p, b[(i+1)%4]), t, [K.EDGE, 1.05, .2, 1], V.sub(V.add(p, b[i]), p)); };
  for (const s of [1, -1]) [[1.7,.55],[2.3,.8],[2.8,.5]].forEach(([c, h]) => fang(g, 9.75, c*s, h, .2, [s*.05, -1, .0]));
  // mane: long hanging blades framing the face, like a winter beard of iron
  for (const s of [1, -1]) for (let i = 0; i < 10; i++) { const t = i/9, y = 27.5 - t*9, x = (4.3 - t*2.0)*s, z = -9.8 + t*3; const len = 6.2 - Math.abs(t-.5)*3 + R()*1.4; const d = V.norm([s*(.26-.2*t), -1, .10]);
      const p = [x, y, z], w = .75 - t*.2, side = V.norm(V.cross(d, [0,0,1])), a = V.mad(p, side, w), b = V.mad(p, side, -w), m1 = V.mad(V.mad(p, d, len*.6), side, w*.8), m2 = V.mad(V.mad(p, d, len*.6), side, -w*.8), tip = V.mad(p, d, len), keel = V.add(V.mad(p, d, len*.35), [0,0,.55]);
      const loop = [a, m1, tip, m2, b]; for (let k = 0; k < 5; k++) g.triO(loop[k], loop[(k+1)%5], keel, M(.62 + .18*((i*k)%3)), [0,0,1]); g.triO(a, m1, tip, M(.4), [0,0,-1]); g.triO(a, tip, m2, M(.4), [0,0,-1]);
      }
  // ears: long leaf plates, held out and slightly drooping (strong elk cue)
  for (const s of [1, -1]) { const E = (x, y, z) => [x*s, y, z], b0 = E(4.2,32.9,-8.8), b1 = E(4.3,30.6,-8.4), m0 = E(7.4,33.0,-8.0), m1 = E(7.6,28.9,-7.6), tp = E(12.2,29.7,-7.0), k0 = E(7.2,31.0,-9.0);
    const loop = [b0, m0, tp, m1, b1]; for (let i = 0; i < 5; i++) { g.triO(loop[i], loop[(i+1)%5], k0, M(.6), [0,0,1]); g.triO(loop[i], loop[(i+1)%5], V.add(k0, [0,0,-.7]), M(.9), [0,0,-1]); }
    const rim = [b0, m0, tp, m1, b1].map(q => V.add(q, [0,0,.12])); for (let i = 0; i < 4; i++) { const inn = q => V.add(V.mix(q, k0, .2), [0,0,.25]); g.quadO(rim[i], rim[i+1], inn(rim[i+1]), inn(rim[i]), [K.EDGE, .9, .4, 1], [0,0,1]); }
    l.line(rim, { type:5, w:.08, mix:1, gain:.5 }); l.line([V.mix(b0,b1,.5), k0, V.mix(k0, tp, .7)].map(q => V.add(q, [0,0,.2])), { type:3, w:.05, mix:0, gain:.3 }); }
  // forehead rune: sun wheel broken into strokes
  { const P = (x, y) => { y += 1.7; const z = -3.5 - (y-32.7)*.72; return [x, y, z + .62 - Math.abs(x)*.12]; }; for (const s of [1, -1]) { l.line([P(.0,34.1), P(.62*s,33.2), P(0,32.3)], { type:3, w:.06, mix:1, seed:.2, gain:1.2 }); l.line([P(.95*s,33.9), P(1.15*s,33.1), P(.55*s,32.1), P(0,31.4)], { type:3, w:.05, mix:0, seed:.5 }); } }
  // eyes: slanted shards, separate mesh data
  const eye = new Geo(), eyes = []; for (const s of [1, -1]) { const E = (x, y, z) => [x*s, y, z];
    const lp = [E(1.5,29.55,-2.2), E(2.25,30.55,-2.5), E(3.45,31.5,-3.5), E(3.8,30.95,-4.2), E(3.15,29.8,-3.7), E(2.1,29.2,-2.8)], c = E(2.7,30.35,-2.75); for (let i = 0; i < 6; i++) eye.triO(lp[i], lp[(i+1)%6], c, [s, i/6, 0, 0], [s*.4,0,1]); eyes.push(c); }

  // --- lower jaw, own group hinged at the back ---
  const J = surface(JAW, p => [0, p[1]+3, -2.2]);
  const jp = (pts, o = {}, t = 1) => { for (const s of o.sym ? [1] : [1, -1]) { const L = o.sym ? [...pts, ...pts.slice().reverse().filter(p => p[1] > 0).map(p => [p[0], -p[1]])] : pts.map(p => [p[0], p[1]*s]); const e = jg.plate(L.map(p => J.at(p[0], p[1])), L.map(p => J.nrm(p[0], p[1])), M(t), o); if (o.led) for (const q of o.led) jl.line(q.map(i => V.mad(e.rim[i], e.n, .06)), { type:5, w:.1, mix:o.mix ?? 0 }); } };
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (const s of [1, -1]) jg.quadO(J.at(r,c*s), J.at(r,(c+1)*s), J.at(r+1,(c+1)*s), J.at(r+1,c*s), [K.EMBER, 1, 0, .8], J.nrm(r+.5, (c+.5)*s));
  { const A = [], B = []; for (let r = 0; r <= 3; r++) { A.push(J.at(r, 2.99)); B.push(J.at(r, -2.99)); } for (let r = 0; r < 3; r++) jg.quadO(A[r], B[r], B[r+1], A[r+1], [K.EMBER, .4, 0, .5-r*.2], [0,1,.3]); } // glowing tongue floor
  jp([[1.9,0],[1.75,1.0],[2.3,1.6],[2.95,1.5],[2.95,0]], { sym:true, lift:.3, thick:.35, bulge:.4, }, 1.05);
  jp([[.2,0],[.1,1.0],[1.55,1.0],[1.7,0]], { sym:true, lift:.25, thick:.3, bulge:.3 }, .8);
  jp([[.1,1.15],[0,2.6],[1.6,2.9],[1.6,1.3]], { lift:.28, thick:.3, bulge:.2, led:[[1,2]], mix:1, gain:.45 }, .9);
  jp([[1.72,1.35],[1.7,2.85],[2.85,2.8],[2.6,1.75]], { lift:.25, thick:.3, bulge:.2 }, .95);
  for (const s of [1, -1]) [[2.9,.4,.35],[2.9,1.0,.4]].forEach(([r, c, h]) => fang(jg, r, c*s, h*.5, .15, [0, 1, .05], J));
  // bell (dewlap): the moose beard, a tapering bundle of hanging blades and chain plates under the throat
  for (let k = 0; k < 9; k++) { const a = k*2.4, rr = k ? .75 : 0, x0 = Math.cos(a)*rr, z0 = -3.4 + Math.sin(a)*rr*1.2, n = k ? 3 + k%2 : 5; for (let i = 0; i < n; i++) { const y = 15.6 - i*.98 - (k%3)*.25, w = (.42 - i*.05)*(k ? .8 : 1.15), sh = 1 - i*.17, c = [x0*sh, y, z0], q = [[w,0,0],[0,.15,w*.7],[-w,0,0],[0,.15,-w*.7]].map(p => V.add(c, p)), t = V.add(c, [0,-1.25,0]), u = V.add(c, [0,.45,0]); for (let j = 0; j < 4; j++) { const o = V.sub(V.mix(q[j], q[(j+1)%4], .5), c); jg.triO(q[j], q[(j+1)%4], t, M(1.0), o); jg.triO(q[j], q[(j+1)%4], u, [K.EDGE, .5, .2, 1], o); } } }
  return { solid: g.build(THREE), led: l.build(THREE), jawSolid: jg.build(THREE), jawLed: jl.build(THREE), eye: eye.build(THREE), eyes };
}
