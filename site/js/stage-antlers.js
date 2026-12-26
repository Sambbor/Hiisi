// Moose antlers: thick beam, broad solid palm with a CONVEX outer edge, short tapered tines growing from it, separate brow palms.
// LED mesh sits as an inset panel on the palm face; bark/bone stays visible on rim and tines.
import { Geo, Led, V, K, rng } from './stage-lib.js';

const cr = (p, t) => { // Catmull-Rom through points, t 0..1
  const n = p.length-1, f = Math.min(n-1e-6, Math.max(0, t*n)), i = f|0, u = f-i, a = p[Math.max(0,i-1)], b = p[i], c = p[i+1], d = p[Math.min(n,i+2)];
  return [0,1,2].map(k => .5*((2*b[k]) + (-a[k]+c[k])*u + (2*a[k]-5*b[k]+4*c[k]-d[k])*u*u + (-a[k]+3*b[k]-3*c[k]+d[k])*u*u*u)); };

export function buildAntlers(THREE, tier) {
  const g = new Geo(), l = new Led(), R = rng(21), palm = { p:[], uv:[], a:[] }, tips = [], under = [], N = tier === 'low' ? 6 : 8, TOTAL = 56;
  const sweep = (curve, rad, seg, flat, tone, seed, warp = .28) => { let prev = null, pc = curve(0); const jit = Array.from({ length:N }, () => 1 - warp/2 + R()*warp);
    for (let i = 0; i <= seg; i++) { const t = i/seg, c = curve(t), d = V.norm(V.sub(curve(Math.min(1, t+.02)), curve(Math.max(0, t-.02)))), u = V.norm(V.cross(d, [0,0,1])), v = V.cross(u, d), r = rad(t)*(1 + (i%2 ? .06 : -.05)), ring = [];
      for (let k = 0; k < N; k++) { const a = k/N*Math.PI*2 + .3*Math.sin(t*5+seed), q = r*jit[k]; ring.push(V.add(c, V.add(V.mul(u, Math.cos(a)*q), V.mul(v, Math.sin(a)*q*flat)))); }
      if (prev) for (let k = 0; k < N; k++) { const j = (k+1)%N, o = V.sub(V.mix(ring[k], ring[j], .5), V.mix(c, pc, .5)), m = [K.BONE, tone*(.8+R()*.4), seed, 0]; g.triO(prev[k], prev[j], ring[j], m, o); g.triO(prev[k], ring[j], ring[k], m, o); }
      prev = ring; pc = c; } };
  const lerpA = (a, t) => { const f = t*(a.length-1), i = Math.min(a.length-2, f|0); return a[i] + (a[i+1]-a[i])*(f-i); };
  const root = s => [2.8*s, 34.4, -9], dist = (p, s) => V.len(V.sub(p, root(s)));

  // generic palm: lower edge lo(u), convex outer edge hi(u), tines on hi
  const makePalm = (s, lo, hi, cup, thick, nu, nv, tines, id, inset) => {
    const P = (u, v) => { const p = V.mix(lo(u), hi(u), v), k = Math.sin(Math.PI*Math.min(1, Math.max(0, v))); p[2] -= cup*k*(.5+.5*Math.sin(Math.PI*u)); return p; };
    const jz = Array.from({ length:(nu+1)*(nv+1) }, () => (R()-.5)*thick*.9), F = (a, b) => V.add(P(a/nu, b/nv), [0, 0, b === 0 || b === nv ? 0 : jz[a*(nv+1)+b]]), B = (a, b) => V.add(P(a/nu, b/nv), [0, 0, -thick]);
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const m = [K.BONE, .8+R()*.4, .1*id, 0]; if ((a+b)%2) { g.triO(F(a,b), F(a+1,b), F(a+1,b+1), m, [0,0,1]); g.triO(F(a,b), F(a+1,b+1), F(a,b+1), m, [0,0,1]); } else { g.triO(F(a,b), F(a+1,b), F(a,b+1), m, [0,0,1]); g.triO(F(a+1,b), F(a+1,b+1), F(a,b+1), m, [0,0,1]); } g.quadO(B(a,b), B(a+1,b), B(a+1,b+1), B(a,b+1), m, [0,0,-1]); }
    // rounded rim along the convex edge and the two short ends
    sweep(t => V.add(P(t, 1), [0,0,-thick*.45]), t => thick*(.55+.25*Math.sin(Math.PI*t)), nu*2, .95, 1.05, id*.3); sweep(t => V.add(P(0, t), [0,0,-thick*.4]), () => thick*.6, nv, .9, 1, id); sweep(t => V.add(P(1, t), [0,0,-thick*.4]), () => thick*.55, nv, .9, 1, id*.7);
    tines.forEach(([u, dx, dy, dz, len, r], i) => { const o = V.add(P(u, .93), [0,0,-thick*.45]), d = V.norm([dx*s, dy, dz]), up = [dx*s*.25, 1, dz*.4], c = t => V.add(V.mad(o, d, len*1.12*t*(1-.18*t)), V.mul(V.norm(up), len*.26*t*t)); // finger curving up
      sweep(c, t => r*(Math.pow(1-t, .72) + .55*Math.exp(-t*9)) + .05, 9, .8, 1.15, i*.17+id, .2); const e = c(1), s0 = dist(o, s), q = []; tips.push(e);
      for (let k = 2; k <= 10; k++) { const t = k/10.5; q.push(V.add(c(t), [0, 0, r*Math.pow(1-t, .62)*.86+.08])); } l.line(q, { type:1, w:.10, mix:1, total:TOTAL, s0, seed:.2+i*.11, gain:.9 }); });
    // inset LED panel + its contour line
    const [ua, ub, va, vb] = inset, lobe = u => { let q = 0; for (const t of tines) q = Math.max(q, Math.exp(-Math.pow((u-t[0])*(id === 1 ? 17 : 8), 2))); return q; }, L = (u, v) => { const uu = ua+(ub-ua)*u; return V.add(P(uu, va+(vb-.13+.23*lobe(uu)-va)*v), [0,0,thick*.5+.14+.1*lobe(uu)*v]); }, mu = nu*3, mv = nv*2;
    for (let a = 0; a < mu; a++) for (let b = 0; b < mv; b++) for (const [x, y] of [[a,b],[a+1,b],[a+1,b+1],[a,b],[a+1,b+1],[a,b+1]]) { const p = L(x/mu, y/mv); palm.p.push(...p); palm.uv.push(ua+(ub-ua)*x/mu, y/mv); palm.a.push(id*.17 + (s > 0 ? 0 : .5), dist(p, s)/TOTAL, s); }
    const edge = []; for (let i = 0; i <= 48; i++) edge.push(V.add(L(i/48, 1), [0,0,.08])); for (let i = 7; i >= 0; i--) edge.push(V.add(L(1, i/8), [0,0,.08])); l.line(edge, { type:1, w:.06, mix:0, total:TOTAL, s0:dist(edge[0], s), seed:.4+id*.1, gain:.5 });
    return P; };

  for (const s of [1, -1]) {
    const S = pts => { const q = pts.map(p => [p[0]*s, p[1], p[2]]); return t => cr(q, t); };
    // beam: sideways from the skull, slight dip, then it becomes the lower edge of the palm and sweeps up
    const beam = S([[2.4,34.6,-9.4],[6,35.1,-8.6],[10.5,33.6,-7.6],[17,32.6,-6.6],[24,34.0,-5.7],[30.5,37.6,-5.0],[36,43.0,-4.5],[39.6,49.4,-4.2]]), bt0 = .30, rad = t => 1.85 - 1.15*Math.pow(t, .8) + .25*Math.exp(-Math.pow((t-.28)*9, 2));
    sweep(beam, rad, 28, .8, 1, .3);
    const line = []; for (let i = 0; i <= 36; i++) { const t = i/36; line.push(V.add(beam(t), [0, -rad(t)*.35, rad(t)*.8+.08])); } l.line(line, { type:1, w:.17, mix:0, total:TOTAL, s0:1, seed:.1, gain:1.25 });
    const lo = u => beam(bt0 + (1-bt0)*u), hi = S([[12.4,37.2,-7.8],[15.4,41.4,-7.4],[19.8,45.2,-6.9],[25,48.6,-6.2],[30.4,51.2,-5.5],[35.4,52.2,-4.8],[39.0,51.4,-4.3]]);
    makePalm(s, lo, hi, 1.4, .6, 14, 5, [
      [.02,-.42,1,.16,4.6,.95],[.17,-.20,1,.08,6.6,1.12],[.35,-.10,1,.16,5.2,1.02],[.52,.04,1,.06,7.4,1.22],[.69,.14,1,.16,5.8,1.08],[.85,.36,1,.06,7.0,1.15],[1.0,.95,.85,.10,5.6,1.0]], 1, [.06,.93,.18,.82]);
    // two short points under the outer sweep, as on an old bull
    for (const [t, dx, dy, len] of [[.70,1,-.25,4.2],[.83,1,.02,5.2],[.94,1,.30,4.6]]) { const o = beam(t), d = V.norm([dx*s,dy,.1]), c = k => V.add(V.mad(o, d, len*k), [0, len*.42*k*k, 0]); sweep(c, k => .85*Math.pow(1-k,.75)+.05, 7, .8, 1.1, t); l.line([2,4,6,8,9.4].map(k => V.add(c(k/10), [0,0,.85*Math.pow(1-k/10,.75)*.8+.1])), { type:1, w:.09, mix:1, total:TOTAL, s0:dist(o, s), seed:t, gain:.9 }); tips.push(c(1)); }
    // brow palm: small hand reaching forward beside the face, four tines up/forward
    const bl = S([[6.2,34.2,-8],[8.2,31.6,-5.4],[11.2,30.0,-2.6],[14.6,30.2,-.4]]); sweep(t => bl(t), t => 1.05-.55*t, 10, .85, .95, .8); const bh = S([[7.6,33.4,-6.2],[9.6,33.5,-4],[12.4,33.3,-1.6],[15.2,32.3,.2]]), bo = u => bl(.34+.66*u);
    makePalm(s, bo, bh, .4, .36, 5, 3, [[.05,-.15,1,.30,2.8,.58],[.36,.05,1,.45,3.6,.62],[.70,.30,.9,.5,3.4,.60],[1,.8,.45,.5,3.0,.5]], 5, [.12,.88,.2,.78]);
    const bq = []; for (let k = 0; k <= 12; k++) bq.push(V.add(bl(k/12), [0,-.2,.9-.045*k])); l.line(bq, { type:1, w:.10, mix:0, total:TOTAL, s0:4, seed:.4, gain:.8 });
    for (let i = 0; i < 9; i++) { const t = .2 + i*.082, p = beam(t); under.push(V.add(p, [0, -rad(t)*.8-.45, .25])); }
  }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(palm.p, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(palm.uv, 2)); pg.setAttribute('aP', new THREE.Float32BufferAttribute(palm.a, 3));
  return { solid: g.build(THREE), led: l.build(THREE), palm: pg, tips, under };
}
