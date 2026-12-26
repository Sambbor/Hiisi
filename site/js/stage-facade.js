// Standing-stone facade, terraces, deck, booth, trusses, speakers, fixtures. All static, merged into one solid + one LED mesh; screens separate.
import { Geo, Led, V, K, rng, mixN, LIT_UNIFORMS, NOISE, AIR } from './stage-lib.js';

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x-a)/(b-a))); return t*t*(3-2*t); };
export const wingZ = x => -13.5 + 10*ss(14, 60, Math.abs(x));      // wings curve towards the audience
export const wingYaw = x => -Math.sign(x)*Math.atan(.36*Math.sin(Math.PI*Math.min(1, Math.max(0, (Math.abs(x)-14)/46))));
export const roofY = x => { x = Math.abs(x); return x < 27 ? mixN(21.5, 19.5, (x-13)/14) : mixN(19.5, 33, Math.pow((x-27)/25, 1.25)); };

// original petroglyph-like motifs as strokes in [-1,1]
const RUNES = [
  [[[-.7,.1],[-.35,.3],[.35,.25],[.6,.45],[.85,.3]],[[-.6,.1],[-.65,-.7]],[[-.3,.28],[-.25,-.7]],[[.2,.26],[.15,-.7]],[[.4,.3],[.5,-.7]],[[.6,.45],[.45,.95],[.2,.8]],[[.6,.45],[.8,.98],[1,.75]]],      // elk
  [[[0,.62],[.44,.44],[.62,0],[.44,-.44],[0,-.62],[-.44,-.44],[-.62,0],[-.44,.44],[0,.62]],[[0,.75],[0,1]],[[.75,0],[1,0]],[[0,-.75],[0,-1]],[[-.75,0],[-1,0]],[[-.25,0],[0,.25],[.25,0],[0,-.25],[-.25,0]]], // sun
  [[[-1,.1],[-.7,-.4],[.7,-.4],[1,.25]],[[-.5,-.4],[-.5,.35]],[[-.1,-.4],[-.1,.45]],[[.3,-.4],[.3,.35]],[[1,.25],[.8,.6]]],                                                                              // boat
  [[[0,.45],[0,-.2],[-.4,-1]],[[0,-.2],[.4,-1]],[[0,.25],[-.5,.45],[-.6,1]],[[0,.25],[.5,.45],[.6,1]],[[0,.45],[.18,.65],[0,.85],[-.18,.65],[0,.45]]],                                                  // raised arms
  [[[-1,.5],[-.5,1],[0,.5],[.5,1],[1,.5]],[[-1,0],[-.5,.5],[0,0],[.5,.5],[1,0]],[[-1,-.5],[-.5,0],[0,-.5],[.5,0],[1,-.5]]],                                                                              // water
  [[[0,-1],[0,.1],[-.6,.5],[-.7,1]],[[0,.1],[.6,.5],[.7,1]],[[-.33,.32],[-.2,.95]],[[.33,.32],[.2,.95]],[[-.4,-.6],[0,-.3],[.4,-.6]]],                                                                   // antler tree
];
export const SCREENS = [[17.6,5.6,11.5],[25.4,5.4,10],[33,5.4,11.5],[40.8,5.6,15.5],[49.2,6.0,20.5]]; // x, width, height

export function buildFacade(THREE, tier) {
  const g = new Geo(), l = new Led(), R = rng(99), scr = { p:[], uv:[], a:[] };
  const A = { heads:[], flames:[], co2:[], lasers:[], fireworks:[] }, DECK = 5;
  // chiselled standing stone with a flat front facet (runes + seams live there)
  const stone = (x, z, w, d, y0, y1, yaw, o = {}) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), sg = Math.sign(x) || 1, lean = (o.lean ?? .02)*sg, sl = (o.slant ?? .22)*w*sg*(R() < .8 ? 1 : -1), H = y1-y0, taper = o.taper ?? .2, seed = R(), tone = (o.tone ?? 1)*(.8+.4*R());
    const F = [[-.72,1],[.72,1],[1,.5],[.94,-.6],[.4,-1],[-.5,-.95],[-1,-.45],[-.95,.45]], lv = 5, jit = F.map((_, i) => Array.from({ length:lv+1 }, () => i < 2 ? 0 : (R()-.5)*.16));
    const P = (i, k) => { const t = k/lv, sc = 1 - taper*t, fx = F[i][0]*(1+jit[i][k])*w*sc, fz = F[i][1]*(1+jit[i][k])*d*(1-taper*.6*t); const y = y0 + H*t + (k === lv ? sl*F[i][0]*.9 + (F[i][1] < 0 ? -.5 : 0) : (R()-.5)*0); return [x + cy*fx + sy*fz + lean*H*t, y, z - sy*fx + cy*fz]; };
    const rings = []; for (let k = 0; k <= lv; k++) rings.push(F.map((_, i) => P(i, k)));
    for (let k = 0; k < lv; k++) { const c = [x + lean*H*(k+.5)/lv, 0, z]; for (let i = 0; i < 8; i++) { const j = (i+1)%8, a = rings[k][i], b = rings[k][j], e = rings[k+1][j], f = rings[k+1][i], m = V.mix(a, e, .5), out = [m[0]-c[0], 0, m[2]-c[2]]; g.quadO(a, b, e, f, [K.ROCK, tone*(.92+.16*R()), seed, 0], out); } }
    const top = rings[lv], tc = top.reduce((q, p) => V.mad(q, p, 1/8), [0,0,0]); tc[1] += .25; for (let i = 0; i < 8; i++) g.triO(top[i], top[(i+1)%8], tc, [K.ROCK, tone*1.25, seed, 1], [0,1,0]);
    const face = (u, t, off = .07) => { const k = t*lv, i = Math.min(lv-1, k|0), f = k-i, a = V.mix(rings[i][0], rings[i][1], (u+1)/2), b = V.mix(rings[i+1][0], rings[i+1][1], (u+1)/2), p = V.mix(a, b, f); return [p[0]+sy*off, p[1], p[2]+cy*off]; };
    if (o.seam !== false) for (const e of [-1, 1]) l.line([0,.2,.4,.6,.8,1].map(t => face(e*1.0, t)), { type:2, w:o.sw ?? .1, mix:e > 0 ? 1 : 0, seed:R(), gain:o.gain ?? 1 });
    if (o.top) l.line([face(-1,1,.05), face(1,1,.05)], { type:2, w:.12, mix:.5, seed:R() });
    if (o.runes) { const n = o.runes, hw = .5*w*(1-taper*.5); for (let k = 0; k < n; k++) { const ru = RUNES[(o.r0 + k*2 + (R()*2|0)) % RUNES.length], t0 = (o.rt ?? .5) + k*(hw*2.7/H), s = R(); for (const st of ru) l.line(st.map(([a, b]) => face(a*.62, t0 + b*hw/H, .09)), { type:3, w:.075, mix:k%2, seed:s, gain:1.15 }); } }
    return face; };
  const hex = (x, z, r, y0, y1, tone = 1, led = 0) => { const c = i => [Math.cos(i*Math.PI/3+.3)*r, Math.sin(i*Math.PI/3+.3)*r], s = R(), t = tone*(.75+R()*.5), tp = [], ty = y1 + (R()-.5)*.1; for (let i = 0; i < 6; i++) { const a = c(i), b = c(i+1), p = [x+a[0],y0,z+a[1]], q = [x+b[0],y0,z+b[1]], p1 = [p[0],y1,p[2]], q1 = [q[0],y1,q[2]]; tp.push(p1); if (a[1]+b[1] > -r*1.2) g.quadO(p, q, q1, p1, [K.ROCK, t, s, 0], [a[0]+b[0],0,a[1]+b[1]]); } for (let i = 0; i < 6; i++) g.triO(tp[i], tp[(i+1)%6], [x,ty,z], [K.ROCK, t*1.3, s, 1], [0,1,0]);
    if (led) l.line(tp.map(p => [x+(p[0]-x)*.96, y1+.05, z+(p[2]-z)*.96]), { type:0, w:.05, mix:led-1, seed:s, closed:true, gain:.8 }); };

  for (const s of [1, -1]) {
    // front row stones between the screens, big and readable
    [[13.2,1.75,17.5,2],[21.5,1.45,17.2,1],[29.2,1.5,17.5,2],[36.9,1.65,21.5,2],[45,1.9,27,3],[54.4,2.5,32.5,4]].forEach(([x, w, top, n], i) => stone(x*s, wingZ(x)+1.2, w, 1.25, DECK, top, wingYaw(x*s), { runes:n, r0:i+(s > 0 ? 0 : 3), rt:.34, top:true, slant:.35, tone:1.15, sw:.13 }));
    // back row: a denser, taller broken skyline
    for (let i = 0; i < 17; i++) { const x = 11.5 + i*2.95 + (R()-.5)*1.2, top = roofY(x) - 1.5 + (R()-.35)*5.5 + (i > 14 ? -(i-14)*3 : 0); stone(x*s, wingZ(x) - 3.2 - R()*1.5, 1.2+R()*.75, 1, 3, top, wingYaw(x*s), { seam:i%2 === 0, sw:.08, gain:.75, tone:.85, slant:.6, top:i%3 === 0 }); }
    stone(59.2*s, -4, 1.6, 1.3, 0, 21, wingYaw(58*s), { runes:2, r0:2, rt:.35, slant:.7 }); stone(62.6*s, -2.6, 1.2, 1.1, 0, 12.5, 0, { slant:.8, runes:1, r0:1, rt:.5 }); stone(65.4*s, -1.2, .9, .8, 0, 6.5, 0, { slant:.8, seam:false });
    // terraced basalt columns stepping down to the deck
    for (let i = 0; i < 74; i++) { const u = R(), x = 9.5 + u*48, row = (i*7)%4, z = wingZ(x) + 2.9 + row*1.02 + (R()-.5)*.3; if (Math.abs(x-10.2) < 1.8) continue; const h = [3.9,2.7,1.6,.75][row]*(.75+R()*.5)*(1 + ss(38,56,x)*.6); hex(x*s, z, .68+R()*.12, DECK-.2, DECK+h, 1.05, i%4 === 0 ? 1+(i%8 === 0 ? 1 : 0) : 0); }
    // organ-pipe basalt behind the booth
    for (let i = 0; i < 11; i++) { const x = .9 + i*1.12; hex(x*s, -11.6 - (i%2)*.9, .72, DECK, 13.2 - x*.42 + (i%3)*.9 + R(), .8, i%3 === 0 ? 2 : 0); }
    // roof truss with verticals
    const xs = [12.6,20,28,35,42,49,56.5]; for (let i = 0; i < 6; i++) { const f = x => [x*s, roofY(x) + .9, wingZ(x) + 2.6]; g.truss(f(xs[i]), f(xs[i+1]), .62, 1.15, [K.STEEL, 1.6, .2, 0]); }
    for (const x of [12.6,35,56.5]) g.truss([x*s, DECK, wingZ(x)+2.6], [x*s, roofY(x)+.9, wingZ(x)+2.6], .62, 1.2, [K.STEEL, 1.5, .5, 0]);
    // PA towers and hangs
    const px = 60.8*s; for (const dx of [-1.6, 1.6]) g.truss([px+dx, 0, 1.6], [px+dx, 25, 1.6], .7, 1.3, [K.STEEL, 1.5, .1, 0]); g.truss([px-2.3, 25, 1.6], [px+2.3, 25, 1.6], .7, 1.2, [K.STEEL, 1.5, .1, 0]);
    const hang = (x, y, z, n, k = 1) => { let yy = y, zz = z, p = -.02; for (let i = 0; i < n; i++) { g.box([x, yy, zz], [.78*k, .2*k, .5*k], [K.BLACK, 1.5, .3, 0], 0, -p); g.box([x, yy, zz+.51*k], [.72*k, .13*k, .02], [K.BLACK, .8, .7, 0], 0, -p); yy -= .43*k*Math.cos(p); zz -= .43*k*Math.sin(p); p += .028; } g.rod([x-.5,y+.2,z],[x-.5,y+2.2,z],.03,[K.STEEL,1,.1,0]); g.rod([x+.5,y+.2,z],[x+.5,y+2.2,z],.03,[K.STEEL,1,.1,0]); };
    hang(px, 23, 1.8, 16, 1.25); hang(31.4*s, roofY(31.4)-1, wingZ(31.4)+3.3, 9, .9);
    // terraces and stairs beside the booth
    for (let i = 0; i < 9; i++) { g.box([10.2*s, DECK + (i+.5)*.26, -3.6 - i*.42], [1.5, .13, .21+.0], [K.STEEL, 1.4, .4, 0], 0, 0, 'bd'); l.line([[8.75*s, DECK+(i+1)*.26-.04, -3.38-i*.42],[11.65*s, DECK+(i+1)*.26-.04, -3.38-i*.42]], { type:7, w:.035, mix:i%2, gain:.6 }); }
  }
  // deck: two levels
  g.box([0, 2.5, -11], [60, 2.5, 11], [K.BLACK, 1.5, .1, 0], 0, 0, 'bd'); g.box([0, 6.05, -9.5], [8.6, 1.05, 3.6], [K.BLACK, 1.4, .2, 0], 0, 0, 'bd');
  for (const [y, z, w] of [[4.96,.06,60],[2.28,.08,60]]) l.line([[-w,y,z],[-w/2,y,z],[0,y,z],[w/2,y,z],[w,y,z]], { type:7, w:.07, mix:0 }); l.line([[-8.6,7.1,-5.85],[8.6,7.1,-5.85]], { type:7, w:.06, mix:1 });
  // subs under the fascia and barrier in front
  for (let i = 0; i < 44; i++) { const x = (i-21.5)*2.45; for (let k = 0; k < 2; k++) { g.box([x, .55+k*1.08, 1.0], [1.14, .52, .8], [K.BLACK, 1.25+.2*((i+k)%2), i*.13, 0], 0, 0, 'bd'); g.box([x, .55+k*1.08, 1.81], [1.0, .4, .015], [K.BLACK, .55, i*.2, 0], 0, 0, 'btdlr'); } }
  for (let i = 0; i < 62; i++) { const x = (i-30.5)*2; g.box([x, .62, 5.4], [.96, .5, .03], [K.STEEL, 1.9, i*.1, 0], 0, 0, 'd'); g.box([x, 1.16, 5.4], [.98, .035, .05], [K.EDGE, .55, i*.1, 1], 0, 0, 'd'); g.box([x, .14, 4.8], [.9, .02, .6], [K.STEEL, 1, 0, 0], 0, 0, 'dlr'); }
  // DJ booth: faceted prow, platform, console with decks
  { const m = t => [K.ARMOUR, t, R(), 0], y0 = DECK, yt = 7.72, bk = (t = 1) => [K.BLACK, t, R(), 0]; g.box([0, 6.05, -3.3], [4.4, 1.08, 2.4], [K.BLACK, 1.6, .3, 0], 0, 0, 'd');
    const top = [[-4.9,yt-.25,-2.5],[-2.7,yt,-1.45],[0,yt+.02,-1.28],[2.7,yt,-1.45],[4.9,yt-.25,-2.5]], mid = [[-5.6,6.7,-1.9],[-3.0,6.9,-.45],[0,6.75,.0],[3.0,6.9,-.45],[5.6,6.7,-1.9]], bot = [[-4.6,y0,-2.3],[-2.6,y0,-1.0],[0,y0,-.7],[2.6,y0,-1.0],[4.6,y0,-2.3]];
    for (let i = 0; i < 4; i++) { const o = [(i-1.5)*.3,0,1]; g.quadO(top[i],top[i+1],mid[i+1],mid[i], m(.7), o); g.quadO(mid[i],mid[i+1],bot[i+1],bot[i], m(.5), o); g.quadO(top[i],top[i+1],[top[i+1][0],yt-.1,-2.6],[top[i][0],yt-.1,-2.6], bk(1.2), [0,1,0]); }
    const off = p => V.add(p, [0,-.05,.08]); l.line(top.map(off), { type:5, w:.09, mix:0, gain:1 }); l.line(mid.map(off), { type:5, w:.07, mix:1, gain:.8 }); for (const i of [1,3]) l.line([top[i],mid[i],bot[i]].map(off), { type:5, w:.05, mix:0, gain:.8 });
    // console: 4 decks with jog wheels, pads, faders and tilted waveform screens; mixer in the middle
    const cy = 7.92; g.box([0, cy-.06, -2.2], [2.75, .06, .46], bk(1.5));
    const knob = (x, z, r = .018, h = .03) => g.rod([x, cy+.05, z], [x, cy+.05+h, z], r, [K.EDGE, .5+R()*.4, R(), 1], 6, r*.8, true), dots = (x, z, n, dx, mix) => { for (let i = 0; i < n; i++) l.line([[x+i*dx, cy+.062, z],[x+i*dx+dx*.62, cy+.062, z]], { type:9, w:.016, mix:(i+mix)%2, gain:.9 }); };
    for (const x of [-1.98,-1.06,1.06,1.98]) { g.box([x, cy+.025, -2.2], [.42, .025, .42], [K.STEEL, .9, R(), 0]);
      for (const [r0, r1, h, k, n] of [[.29,.285,.035,K.STEEL,24],[.25,.22,.055,K.BLACK,24],[.12,.12,.058,K.EDGE,16]]) g.rod([x, cy+.05, -2.16], [x, cy+.05+h, -2.16], r0, [k, k === K.EDGE ? .35 : 1.2, .4, 1], n, r1, true);
      for (const r of [.268, .135]) { const c = []; for (let i = 0; i < 24; i++) c.push([x + Math.cos(i*.2618)*r, cy+.10+(r < .2 ? .01 : -.005), -2.16 + Math.sin(i*.2618)*r]); l.line(c, { type:9, w:.007, mix:r < .2 ? 1 : x*x > 2 ? 1 : 0, closed:true, gain:.7 }); }
      dots(x-.36, -1.83, 8, .09, 0); g.box([x+.36, cy+.055, -2.3], [.012, .006, .16], bk(.3)); g.box([x+.36, cy+.07, -2.3+R()*.1], [.022, .012, .012], [K.EDGE, .9, .2, 1]); for (let i = 0; i < 3; i++) knob(x-.36, -2.5+i*.08); }
    g.box([0, cy+.03, -2.2], [.52, .03, .44], [K.STEEL, 1.0, .9, 0]);
    for (let i = 0; i < 6; i++) { const x = -.4+i*.16; for (let k = 0; k < 4; k++) knob(x, -2.0+k*.075-.02+.04, .019, .032); g.box([x, cy+.062, -2.28], [.006, .004, .10], bk(.3)); g.box([x, cy+.075, -2.34+R()*.12], [.024, .014, .012], [K.EDGE, .9, .2, 1]); l.line([[x+.05, cy+.066, -2.36],[x+.05, cy+.066, -2.16-R()*.04]], { type:9, w:.008, mix:i%2, gain:.9 }); }
    dots(-.42, -2.46, 9, .095, 1);
    for (const x of [-1.98,-1.06,1.06,1.98]) { const w = .33, y = cy+.07, h = .075; g.box([x, y-.005, -1.735], [w+.02, h+.01, .02], bk(1.4), 0, .55); const q = (a, b) => [x+a*w, y+b*h*.85, -1.762+b*h*.52]; for (const [a, b2] of [[1,-1],[-1,-1],[-1,1],[1,-1],[-1,1],[1,1]]) { scr.p.push(...q(a, b2)); scr.uv.push((1-a)/2, (b2+1)/2); scr.a.push(12+(x > 0 ? 1 : 0)+(x*x > 2 ? 2 : 0), .72, .2); } }
    for (const s of [1, -1]) { g.box([3.45*s, 7.75, -2.5], [.42, .55, .4], bk(1.4), -s*.5); g.box([3.45*s-.2*s, 7.8, -2.88], [.3, .4, .02], bk(.6), -s*.5); g.box([2.55*s, 7.99, -2.3], [.09, .05, .07], [K.BONE, .3, .3, 0]); } }
  // LED screens: portrait slabs + deck fascia strip + booth emblem. a = [kind/index, aspect, side]
  const sq = (c, hw, hh, yaw, id, u0 = 0, u1 = 1) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), P = (x, y) => [c[0]+cy*x, c[1]+y, c[2]-sy*x]; for (const [x, y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) { scr.p.push(...P(x*hw, y*hh)); scr.uv.push(mixN(u0, u1, (x+1)/2), (y+1)/2); scr.a.push(id, hw*2, hh*2); } };
  for (const s of [-1, 1]) SCREENS.forEach(([x, w, h], i) => { const yw = wingYaw(x*s), z = wingZ(x)+.2, c = [x*s, 7.6+h/2, z]; sq(c, w/2, h/2, yw, s < 0 ? 4-i : i); g.box([c[0]-Math.sin(yw)*.35, c[1], z-.35], [w/2+.16, h/2+.16, .3], [K.STEEL, .9, .3, 0], yw);
    const cy = Math.cos(yw), sy = Math.sin(yw), P = (a, b) => [c[0]+cy*a+sy*.1, c[1]+b, z-sy*a+cy*.1]; l.line([P(-w/2-.08,-h/2-.08),P(w/2+.08,-h/2-.08),P(w/2+.08,h/2+.08),P(-w/2-.08,h/2+.08)], { type:0, w:.05, mix:i%2, closed:true, gain:.7, seed:i*.2 }); });
  for (let i = 0; i < 12; i++) { const x = (i-5.5)*9.6; sq([x, 3.62, .05], 4.72, 1.18, 0, 10, i/12, (i+1)/12); }
  { const y1 = 7.62, z1 = -1.18; scr.p.push(-1.75,6.95,-.02, 1.75,6.95,-.02, 1.35,y1,z1+.02, -1.75,6.95,-.02, 1.35,y1,z1+.02, -1.35,y1,z1+.02); scr.uv.push(0,0,1,0,.885,1, 0,0,.885,1,.115,1); for (let i = 0; i < 6; i++) scr.a.push(11, 3.5, 1.4); }

  // --- anchors + physical fixtures ---
  const fixture = (p, n, up = -1) => { const base = V.add(p, [0, up*.42, 0]); g.box(base, [.22,.1,.2], [K.BLACK, 1.6, .2, 0]); for (const e of [-1,1]) g.box(V.add(p, [e*.23, up*.16, 0]), [.035,.24,.07], [K.BLACK, 1.9, .3, 0]); g.rod(V.mad(p, n, -.26), V.mad(p, n, .2), .15, [K.BLACK, 1.7, .4, 0], 6, .19); const u = V.norm(V.cross(n, [1,0,.01])), w = V.cross(n, u), q = V.mad(p, n, .16); const c = []; for (let i = 0; i < 6; i++) c.push(V.add(q, V.add(V.mul(u, Math.cos(i*1.047)*.17), V.mul(w, Math.sin(i*1.047)*.17)))); for (let i = 1; i < 5; i++) g.triO(c[0], c[i], c[i+1], [K.EMBER, 1, 0, 1.5], n); };
  const head = (x, y, z, n, row, up) => { n = V.norm(n); A.heads.push({ p:[x,y,z], n, row }); fixture([x,y,z], n, up); };
  const mirrored = f => { for (const s of [-1, 1]) f(s); };
  const rows = { roof:[], deck:[], mid:[], booth:[] };
  [14.5,18.2,22,25.8,29.6,33.6,37.6,41.6,45.6,49.6,53.6].forEach(x => rows.roof.push([x, roofY(x)+.15, wingZ(x)+2.9]));
  [6.4,12.8,18.4,24,29.6,35.2,40.8,46.4,52,57].forEach(x => rows.deck.push([x, 5.55, -1.1]));
  [15.2,21.5,29.2,36.9,45,54.4].forEach((x, i) => rows.mid.push([x, [9.4,9.8,10.4,11.6,13,14.6][i], wingZ(x)+2.95]));
  [6.6,8.1].forEach(x => rows.booth.push([x, 7.65, -6.4]));
  return { g, l, scr, A, rows, head, mirrored, stone, hex };
}

// Festival content: five portrait screens per side share one virtual canvas; each can also carry one letter of H-I-I-S-I.
export function screenMaterial(THREE, U, own, atlas) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...own, tA:{ value:atlas } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aS; varying vec2 vU; varying vec3 vS,vP; void main(){ vU=uv; vS=aS; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: LIT_UNIFORMS + `varying vec2 vU; varying vec3 vS,vP; uniform sampler2D tA;\n` + NOISE + AIR + /* glsl */`
    mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
    vec2 cell(float i, vec2 p){ return texture2D(tA,vec2((i+clamp(p.x,.01,.99))*.25,clamp(p.y,.01,.99))).rg*step(abs(p.x-.5),.5)*step(abs(p.y-.5),.5); }
    vec3 pal(float t){ return mix(uColA,uColB,smoothstep(.3,.7,abs(fract(t)*2.-1.))); }
    vec3 tunnel(vec2 p, float z){ float r=length(p),a=atan(p.y,p.x); float d=1./(r+.08); float g=step(.5,fract(d*.55+z))*.7+.3; float s=smoothstep(.3,.5,abs(fract(a*1.2732+d*.12)-.5)); return pal(d*.25+z*.5)*(g*s*1.6+.08)*smoothstep(.0,.35,r); }
    vec3 kaleido(vec2 p, float t){ float r=length(p),a=atan(p.y,p.x); a=abs(mod(a+t*.15,1.0472)-.5236); vec2 q=vec2(cos(a),sin(a))*r; q=rot(t*.21)*q; float v=0.; for(int i=0;i<3;i++){ q=abs(q)-.38; q=rot(.7+t*.05)*q*1.35; v+=smoothstep(.09,.0,abs(q.x))*.7; } return pal(r*.9-t*.25)*v+vec3(1.)*pow(max(1.-abs(r-fract(t*.5)*1.6)*7.,0.),3.)*.6; }
    vec3 eye(vec2 p, float t){ float ca=1.-smoothstep(.0,.05,abs(p.y)*(1.2+p.x*p.x*2.)-.42*(1.-p.x*p.x)*step(.06,fract(t*.11))); float r=length(p*vec2(1.,1.)); float ir=smoothstep(.36,.33,r)*(.4+.6*vn2(vec2(atan(p.y,p.x)*6.,r*9.-t))); float slit=smoothstep(.03,.06,abs(p.x)+abs(p.y)*.16); return (uColA*ir*2.+pal(r)*.12)*ca*slit+uColA*smoothstep(.05,.0,abs(abs(p.y)*(1.2+p.x*p.x*2.)-.42*(1.-p.x*p.x)))*1.2; }
    vec3 letters(vec2 uv, float asp, float id, float inv){ float L=id<.5?0.:id<2.5?1.:id<3.5?2.:1.; vec2 p=uv-.5; p.y*=min(1.06,.56/max(asp,.1)); p.x*=.96; p+=.5; vec2 t=cell(L,p); vec3 c=mix(uColA,vec3(1.),.18)*t.x*1.35+uColA*pow(t.y,1.5)*.4; return mix(c,uColA*(1.-t.x)*.75,inv); }
    void main(){ float id=vS.x; vec2 sz=vS.yz; if(id>9.5&&id<10.5) sz.x*=12.; float pitch=id>11.5?.004:.11; vec2 m=vU*sz, ce=(floor(m/pitch)+.5)*pitch, f=(m-ce)/pitch; float aa=clamp(1.7-fwidth(m.x)/pitch*2.4,0.,1.); vec2 uv=mix(vU,ce/sz,aa); float led=mix(.72,smoothstep(.52,.3,max(abs(f.x),abs(f.y)))*1.15,aa);
      vec3 c=vec3(0.); float t=uBeat; float bar8=floor(uBeat/32.), b=floor(uBeat);
      if(id>10.5){ // booth emblem
        vec2 e=cell(3.,(uv-.5)*vec2(1.55,1.05)*vec2(1.6,1.)+.5); float w=pow(1.-uBeatPhase,2.); c=mix(uColA,vec3(1.),.3)*e.x*(.8+2.*uKick*uDrop)+uColA*e.y*.6+pal(uv.y*.7-t*.25)*.10*step(.5,fract(uv.y*9.-t)); }
      else if(id>9.5){ // deck fascia: running bands, pixel text field, build charge
        float x=(uv.x-.5)*2., ax=abs(x); float g=0.; vec2 q=vec2(ax*18.,uv.y);
        float ch=step(.5,fract(ax*7.-t*.25+abs(uv.y-.5)*.8)); float fr2=fract(ax*5.-t*.25+abs(uv.y-.5)*.22); ch=pow(fr2,3.)*step(.25,fract(uv.y*7.))+step(.97,fr2)*1.5; c=pal(floor(ax*5.-t*.25+abs(uv.y-.5)*.22)*.5+.25)*(ch*.9+.03)*(.25+uEnergy*.6+uKick*uDrop*.7);
        if(uSec>1.5&&uSec<2.5) c=pal(ax*2.+t*.03)*pow(vn2(vec2(x*16.,uv.y*2.-uTime*.5)),2.)*.9;
        if(uSec>2.5&&uSec<3.5) c=mix(uColB,vec3(1.),uBuild)*step(1.-uBuild,ax)*.3+vec3(1.)*step(.93,h21(floor(vec2(x*80.,uv.y*6.))+b))*uBuild; 
        if(uSec<.5) c=uColA*pow(vn2(vec2(x*22.,uv.y*2.-uTime*.4)),3.)*.9; }
      else { float asp=sz.x/sz.y; vec2 p=(uv-.5)*vec2(asp,1.)*2.; vec2 vc=vec2((abs(vP.x)-33.)/19.,(vP.y-14.)/11.); vc=(floor(vc*90.)+.5)/90.; float L8=mod(floor(uBeat/16.),4.);
        if(uSec<.5){ vec3 le=letters(uv,asp,id,0.); float n=vn2(uv*vec2(3.,5.)+vec2(0.,-uTime*.5)); c=le*smoothstep(.35,.7,n+.25*sin(uTime*.4+id))*.8+uColA*pow(n,4.)*.3; }
        else if(uSec<1.5){ if(L8<2.) c=tunnel(p*.8,t*.25)*.8; else { float bx=floor(uv.x*8.); float h=.15+.8*pow(h21(vec2(bx+id*9.,b)),1.5)*(1.-uBeatPhase*.6); c=pal(uv.y*.8+.1)*step(uv.y,h)*step(.12,fract(uv.x*8.))*step(.25,fract(uv.y*26.)); } }
        else if(uSec<2.5){ // break: aurora curtains and drifting stars, slowly opening eyes
          float cu=vn2(vec2(vc.x*4.+uTime*.12,uTime*.07))*.9; float y=vc.y*.5+.5; float au=smoothstep(cu-.05,cu+.1,y)*exp(-(y-cu)*3.2); c=mix(uColB,uColA,y)*au*(.7+.5*vn2(vec2(vc.x*40.,uTime*.4)))*1.2; c+=vec3(.9,.95,1.)*step(.985,h21(floor(uv*sz*3.)))*(.4+.6*sin(uTime*2.+uv.x*50.)); if(mod(floor(uBeat/32.),2.)>.5&&(id==1.||id==3.)) c=mix(c*.4,eye(p*vec2(.95,.95),uTime),.9); }
        else if(uSec<3.5){ float sp=mix(1.,4.,uBuild*uBuild); float st=step(.5,fract(uv.y*mix(3.,9.,uBuild)*.5-t*sp*.5)); c=mix(uColB,vec3(1.),uBuild*.7)*st*(.25+.75*uBuild); vec3 le=letters(uv,asp,id,0.); float on=max(uCalm,step(id,mod(floor(t*sp*.5),5.)+.01)); c=mix(c,le,step(.55,uBuild)*on); }
        else if(uSec>4.5&&uSec<5.5){ // raw: eyes, glitch bars, hard cuts
          float g=h21(vec2(floor(uv.y*14.),floor(uBeat*4.))); vec2 q=p; q.x+=(g>.8?.35:0.)*uKick; if(L8<1.||L8==2.) c=eye(q*.9,uTime)*(.6+1.2*uKick); else if(L8<2.) c=letters(uv+vec2((g>.7?.1:0.),0.),asp,id,step(.5,uKick)*(1.-uCalm)); else c=uColA*step(.5,fract((uv.x+uv.y*sign(vP.x))*2.-t*.5))*(.3+1.2*uKick); c+=vec3(1.)*step(.93,g)*.5*uKick; }
        else { // drop: letters / tunnel / kaleidoscope / flying bars, changing every 4 bars
          if(L8<1.) { float hit=step(.5,fract(uBeat*.5)); c=letters(uv,asp,id,uCalm>.5?0.:hit*step(.35,uKick)); c*=.7+.9*uKick; c+=pal(uv.y-t*.25)*.03; }
          else if(L8<2.) c=tunnel(vc*vec2(1.5,1.),t*.5)*(.8+.7*uKick); else if(L8<3.) c=kaleido(p*.9,t*.5)*(.8+.6*uKick); else { float d=abs(vc.x)+abs(vc.y)*.6; c=pal(d-t*.125)*step(.72,fract(d*3.-t*.5))*(.25+.8*uKick)+letters(uv,asp,id,0.)*.7; } }
        c+=(uColA+.4)*uAwake*letters(uv,asp,id,0.)*1.5; }
      c*=led*.85*uDim; if(id>11.5){ float wx=uv.x*60.-t*4., am=pow(vn2(vec2(floor(wx)*.7,id)),1.5)*(.35+.65*pow(1.-fract(floor(wx)/8.),3.)); c=mix(uColB,uColA,step(.5,fract(id*.5)))*step(abs(uv.y-.55),am*.42)*step(.2,fract(wx))*1.1+vec3(1.)*step(abs(uv.x-.5),.004)+uColB*.5*step(abs(uv.y-.06),.03)*step(uv.x,fract(t/64.)); } vec3 V=normalize(uCam-vP); c+=vec3(.006,.007,.01)+uStrobe*.05+vec3(1.,.4,.1)*uFire*.012; if(AIRON) c=airFog(c+vec3(.012,.014,.020)*uDawn,vP); gl_FragColor=vec4(c,1.); }`.replace('uniform sampler2D', 'uniform sampler2D') });
}
