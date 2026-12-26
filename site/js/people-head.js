// Head, face, hair and headwear of the festival people. Used by people.js.
//  buildHead(B, H)  adds the head parts to a Body mesh builder (rest pose, figure space, bone 3 = head)
//  HEAD_VS  isHead(part), headWear(...), headTurn(p,n), faceAuto(rnd,beat,energy,time): worn parts, individual face, expression
//  HEAD_FS  headBase(...): material of every head part; headSkin(...): painting of the skin
// The head is sculpted as a signed distance field and sampled with a grid whose rows and columns follow eyes, nose and mouth.
// Everything individual (face shape, hair style) and every expression is a space warp in the vertex shader with exact normals.
// Landmarks (m): crown 1.792, eyes 1.672, nose base 1.620, mouth 1.600, chin 1.558. Face front +z, figure's left +x.
import { PT, ss } from './people-lib.js';
const { sin, cos, abs, min, max, pow, PI, hypot, sign, sqrt, atan2, asin, round } = Math;
// own part ids. aC.yzw: FACE (lip side -1 below / +1 above, lid angle or 9 = painted eyes, baked ao) EYE (dir x, dir y, side) hair (kind, across, along)
export const PH = { FACE:17, EYE:18, TEETH:19, LASH:20, STRAND:21, LOCK:22, MOUTH:24, TONGUE:25, PHONES:26 };
const EX = .0315, EY = 1.672, EZ = .0585, ER = .0170, XI = .0166, XO = .0474;

// ------------------------------------------------------------------------------------------------------------------------ sculpt
const smin = (a, b, k) => { const h = max(k-abs(a-b), 0)/k; return min(a, b) - h*h*k*.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const eli = (x, y, z, cx, cy, cz, rx, ry, rz) => { x -= cx; y -= cy; z -= cz; const a = hypot(x/rx, y/ry, z/rz), b = hypot(x/(rx*rx), y/(ry*ry), z/(rz*rz)); return b < 1e-6 ? -min(rx, ry, rz) : a*(a-1)/b; };
const cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => { const ux = bx-ax, uy = by-ay, uz = bz-az, px = x-ax, py = y-ay, pz = z-az, t = min(1, max(0, (px*ux+py*uy+pz*uz)/(ux*ux+uy*uy+uz*uz))); return hypot(px-ux*t, py-uy*t, pz-uz*t) - (ra+(rb-ra)*t); };
function scalp(x, y, z) { // cranium only: hair and hats sit on this
  let d = eli(x, y, z, 0, 1.712, -.014, .0765, .080, .087); d = smin(d, eli(x, y, z, 0, 1.712, .014, .0620, .056, .0700), .030); return smin(d, eli(x, y, z, 0, 1.655, -.022, .0630, .050, .0660), .03); }
export function headField(x, y, z) { const a = abs(x);
  let d = scalp(x, y, z);
  d = smin(d, eli(x, y, z, 0, 1.640, .018, .0560, .080, .0610), .030);                     // face mass
  d = smin(d, eli(a, y, z, .0480, 1.6500, .0360, .0190, .0150, .0270), .026);               // cheekbones
  d = smin(d, eli(a, y, z, .0360, 1.6260, .0500, .0190, .0200, .0220), .022);               // cheeks
  d = smin(d, cap(a, y, z, .0450, 1.6060, .0040, .0130, 1.5740, .0620, .0130, .0135), .028); // jaw
  d = smin(d, cap(a, y, z, .0545, 1.6500, -.0060, .0465, 1.6060, .0040, .0110, .0120), .022); // ramus
  d = smin(d, eli(a, y, z, .0465, 1.6200, .0200, .0140, .0260, .0240), .022);                // masseter
  d = smin(d, eli(x, y, z, 0, 1.5725, .0700, .0190, .0140, .0165), .016);                   // chin
  d = smin(d, eli(x, y, z, 0, 1.6050, .0560, .0340, .0240, .0310), .020);                   // muzzle
  d = smin(d, cap(a, y, z, .0100, 1.6870, .0740, .0420, 1.6910, .0560, .0095, .0085), .014); // brow ridge
  d = smax(d, -eli(a, y, z, .0310, 1.6710, .0870, .0185, .0125, .0170), .014);              // sockets
  d = smin(d, hypot(a-EX, y-EY, z-EZ) - .0183, .0045);                                      // lids over the eyeball
  // nose
  let n = cap(x, y, z, 0, 1.6790, .0745, 0, 1.6380, .0930, .0072, .0082); n = smin(n, eli(x, y, z, 0, 1.6315, .0970, .0098, .0088, .0105), .008);
  n = smin(n, eli(a, y, z, .0112, 1.6270, .0880, .0060, .0070, .0090), .006); n = smin(n, cap(x, y, z, 0, 1.6235, .0980, 0, 1.6195, .0880, .0042, .0050), .004);
  d = smin(d, n, .0140); d = smax(d, -eli(a, y, z, .0066, 1.6195, .0945, .0036, .0048, .0062), .0030);
  // philtrum and lips
  d = smax(d, -cap(x, y, z, 0, 1.6185, .0940, 0, 1.6095, .0962, .0020, .0026), .008);
  let u = cap(a, y, z, .0040, 1.6052, .0865, .0140, 1.6035, .0830, .0056, .0046); u = smin(u, cap(a, y, z, .0140, 1.6035, .0830, .0245, 1.6000, .0745, .0046, .0024), .004); d = smin(d, u, .0040);
  let l = cap(a, y, z, .0, 1.5940, .0850, .0110, 1.5948, .0830, .0066, .0060); l = smin(l, cap(a, y, z, .0110, 1.5948, .0830, .0240, 1.5995, .0742, .0060, .0022), .004); d = smin(d, l, .0034);
  d = smax(d, -cap(a, y, z, .0265, 1.5985, .0800, .0275, 1.5965, .0790, .0020, .0020), .006); // corner dimple
  // root of the neck, runs inside the neck of the torso
  let k = hypot(x, (z+.006)*(z > -.006 ? 1.06 : 1)) - (.0500 + .006*ss(1.575, 1.61, y)); k = max(k, y-1.655);
  return smin(d, k, .012); }
const hit = (F, o, d) => { let t = .22; for (let i = 0; i < 90; i++) { const e = F(o[0]+d[0]*t, o[1]+d[1]*t, o[2]+d[2]*t); if (e < 2e-5) break; t -= e*.85; if (t < 0) { t = 0; break; } } return [o[0]+d[0]*t, o[1]+d[1]*t, o[2]+d[2]*t]; };
const grad = (F, p, e) => { const [x, y, z] = p, n = [F(x+e, y, z)-F(x-e, y, z), F(x, y+e, z)-F(x, y-e, z), F(x, y, z+e)-F(x, y, z-e)], l = hypot(...n) || 1; return n.map(v => v/l); };
const occl = (F, p, n) => { let s = 0, w = 0; for (const [h, k] of [[.003, 1], [.007, 1], [.014, .9], [.028, .7]]) { s += k*max(0, 1 - F(p[0]+n[0]*h, p[1]+n[1]*h, p[2]+n[2]*h)/h); w += k; } return max(.30, 1 - 1.05*s/w); };

// lid opening above / below the canthus line, x = distance from the middle of the face
const canthus = x => 1.6706 + .0024*(x-XI)/(XO-XI);
const lidUp = x => { const t = min(1, max(0, (x-XI)/(XO-XI))); return .0076*pow(sin(PI*pow(t, .88)), .72); }, lidLo = x => { const t = min(1, max(0, (x-XI)/(XO-XI))); return .0050*pow(sin(PI*pow(t, 1.18)), .85); };

// columns (half face, mirrored): [lod, x at forehead, eyes, nose, mouth, chin, view angle in degrees]; lod 0 = closelow, 1 = close, 2 = hero
const COLS = [[0,0,0,0,0,0,0],[2,.006,.0045,.0032,.0040,.004,0],[1,.012,.0090,.0064,.0080,.0075,0],[2,.018,.0133,.0100,.0124,.011,0],[0,.024,XI,.0140,.0168,.0145,1],[2,.028,.0206,.0172,.0208,.0175,1],[0,.032,.0242,.0205,.0247,.0205,2],[2,.036,.0280,.024,.0282,.0235,3],[0,.041,EX,.028,.032,.0265,4],[2,.045,.0353,.0322,.0355,.0295,6],[1,.049,.0390,.0364,.039,.0322,9],[2,.053,.0426,.0406,.0425,.0348,12],[0,.057,XO,.045,.046,.0372,17],[2,.061,.0505,.050,.049,.0398,25],[1,.065,.0550,.0545,.052,.0425,34],
  [0,62],[2,76],[1,90],[9,104],[0,118],[1,148],[0,180]];
// rows, heights in mm above 1.500 at these columns: 0 4 6 8 12 14 | 62 90 118 148 180 degrees. Equal heights collapse into one vertex, so the back of the head stays coarse
const KN = [0,4,6,8,12,14,15,17,19,20,21];
const ROWS = [
  { lod:0, inn:1, y:[60,60.5,62,64,68,71,76,95,56,54,54] }, { lod:0, y:[57.6,58.2,61.5,66,73,77.5,82,97,64,62,62] }, // under the jaw the skin turns in and ends inside the neck of the torso
  { lod:0, y:[57.6,58.2,61.5,66,73,77.5,82,97,64,62,62] }, { lod:2, y:[63,63.5,66,70.5,78,83,90,101,74,72,72] }, { lod:1, y:[71,71.5,72.5,75.5,84,90.5,99.5,101,88,86,86] }, { lod:2, y:[78,78,79,82,89.5,95,103,101,110,112,113] },
  { lod:0, y:[84.5,85,86.5,88.5,94.5,99,107,118,132,137,140] }, { lod:1, y:[89,92,100,100,102,105,112,118,132,137,140] }, { lod:0, y:[94.6,96.4,100,100,102,105,112,118,132,137,140], s:-1 }, { lod:0, y:[100,100,100,100,102,105,112,118,132,137,140], s:-1, gap:1 }, { lod:0, y:[100,100,100,100,102,105,112,118,132,137,140], s:1 },
  { lod:0, y:[104.6,103.8,100,100,102,105,112,118,132,137,140], s:1 }, { lod:1, y:[109,107.8,100,100,102,105,112,118,132,137,140], bow:1 }, { lod:2, y:[114.5,114,110,108,110,112,118,118,132,137,140] },
  { lod:0, y:[119.3,119,118,117,118,120,124,130,132,137,140] }, { lod:1, y:[123.8,124,124,117,118,120,124,130,132,137,140] }, { lod:0, y:[131,130,130,128,130,132,136,140,146,150,152] }, { lod:2, y:[137.5,137,136,135,137,139,142,140,146,150,152] }, { lod:0, y:[145,145,144.5,143.5,145,147,150,140,146,150,152] }, { lod:2, y:[153,152,150,149.5,151,153,155,162,146,150,152] },
  { lod:1, y:[160,158.5,157,156.5,158,159,161,162,168,172,174] }, { lod:2, y:[166,165,163,162,165,166,167,162,168,172,174] },
  { lod:1, y:[171.5,170.6,171,172,173,173,173,162,168,172,174], lid:-1, gap:1 }, { lod:1, y:[171.5,170.6,171,172,173,173,173,162,168,172,174], lid:1 }, { lod:0, only:1, y:[172,172,172,172,172,173,173,162,168,172,174] },
  { lod:1, y:[172,172.6,180.2,181.4,175,173,173,162,168,172,174], fold:.45 }, { lod:1, y:[178,178,182.4,183.4,180,177.5,177,182,186,190,192], fold:.05 }, { lod:0, y:[184.5,185.5,187.5,188.5,186,183,183,182,186,190,192] }, { lod:1, y:[193,194,196,196.5,195,192,190,182,186,190,192] }, { lod:2, y:[201,202,204,204,202,200,198,182,186,190,192] },
  { lod:0, y:[213,213,213,213,211,209,207,206,208,210,212] }, { lod:1, y:[229,229,229,228,226,224,222,206,208,210,212] }, { lod:0, y:[242,242,242,241,239,238,237,236,236,236,236] }, { lod:1, el:44 }, { lod:2, el:51 }, { lod:0, el:58 }, { lod:2, el:66 }, { lod:1, el:74 }, { lod:2, el:82 }, { lod:0, el:90 }];
const lerpK = (y, s) => { let i = 0; while (i < KN.length-2 && s > KN[i+1]) i++; const t = (s-KN[i])/(KN[i+1]-KN[i]); return y[i] + (y[i+1]-y[i])*t; };
const lerpT = (T, x) => { let i = 0; while (i < T.length-2 && x > T[i+1][0]) i++; const t = min(1, max(0, (x-T[i][0])/(T[i+1][0]-T[i][0]))); return T[i][1] + (T[i+1][1]-T[i][1])*t; };

// hair line height for the angle a (0 = front, PI = back)
const hairY = a => { a = abs(a); return 1.7480 - .010*ss(.55, .95, a) - .080*ss(1.02, 1.28, a) + .042*ss(1.40, 1.52, a) - .062*ss(1.92, 2.14, a) - .034*ss(2.2, 2.6, a); };
const HC = [0, 1.700, -.010]; // centre of the cranium
const scalpAt = (a, e, off = 0) => { const p = hit(scalp, HC, [sin(a)*cos(e), sin(e), cos(a)*cos(e)]), n = grad(scalp, p, .004); return { p:p.map((v, i) => v + n[i]*off), n }; };
const scalpY = (a, y, off = 0) => { const p = hit(scalp, [0, y, HC[2]], [sin(a), 0, cos(a)]), n = grad(scalp, p, .004); return { p:p.map((v, i) => v + n[i]*off), n }; };

export function buildHead(B, H) {
  const { detail } = H, lod = detail === 'closelow' || H.closelow ? 0 : detail === 'close' || H.close ? 1 : H.hero ? 2 : H.low ? -2 : -1, nrm = new Map(), D = (...v) => v[lod+2]; // D(low, near, closelow, close, hero)
  const HB = [3, 3, 0], put = (p, n, c, b = HB) => { const i = B.vert(p, b, c); if (n) nrm.set(i, n); return i; };
  const tri = (a, b, c, f) => { if (a !== b && b !== c && a !== c) B.face(a, b, c, f); };
  // open or closed grid of vertex indices, columns run towards +x at the front (or flip)
  const sheet = (g, { flip = false, wrap = false } = {}) => { for (let j = 0; j < g.length-1; j++) for (let k = 0; k < g[j].length-(wrap ? 0 : 1); k++) { const k2 = (k+1)%g[j].length; tri(g[j][k], g[j][k2], g[j+1][k2], flip); tri(g[j][k], g[j+1][k2], g[j+1][k], flip); } };
  const build0 = B.build; B.build = function (T) { const g = build0.call(this, T), N = g.attributes.normal; for (const [i, n] of nrm) N.setXYZ(i, n[0], n[1], n[2]); return g; }; // analytic normals

  // --- skin: neck, jaw, face, skull
  { const F = headField, painted = lod < 0, eps = painted ? .004 : .0011;
    let cols = [], rows;
    if (!painted) { COLS.forEach((c, s) => { if (c[0] <= lod) cols.push({ s, c }); }); rows = ROWS.filter(r => r.lod <= lod && !(r.only && lod > 0)); }
    else { const cs = lod === -2 ? [0,6,12,17,21] : [0,3,6,8,10,12,15,17,19,21], rs = lod === -2 ? [[0],[1],[7,-1],[10,1],[15],[26],[30],[34],[38]] : [[0],[1],[3],[5],[7,-1],[10,1],[13],[15],[17],[23],[26],[27],[29],[31],[34],[36],[38]]; cols = cs.map(s => ({ s, c:COLS[s] })); rows = rs.map(([i, s]) => ({ ...ROWS[i], s:s || 0, lid:0, fold:0, gap:0 })); }
    const ring = [...cols.slice(1, -1).reverse().map(c => ({ ...c, m:-1 })), ...cols.map(c => ({ ...c, m:1 }))], key = new Map(), G = [];
    const vert = (row, { s, c, m }) => { let p, lid = 0, side = row.s || 0, n = null;
      const front = s < 15, az = front ? atan2(c[2], .070) : c[1]*PI/180;
      if (row.el != null) { const a = front ? atan2(c[1], .078) : az, e = row.el*PI/180; p = hit(F, [0, 1.70, -.010], [sin(a)*cos(e), sin(e), cos(a)*cos(e)]); }
      else { let y = 1.5 + lerpK(row.y, s)*.001; const x = front ? lerpT([[1.560,c[5]],[1.600,c[4]],[1.625,c[3]],[1.672,c[2]],[1.735,c[1]]], y) : 0;
        if (row.bow && s < 6) y += .0014*Math.exp(-pow((x-.0072)/.0045, 2)) - .0004;
        const inEye = front && s >= 4 && s <= 12;
        if (row.lid && inEye) { const xe = c[2], dx = xe-EX, u = row.lid > 0 ? lidUp(xe) : -lidLo(xe), cy = canthus(xe), dy = cy+u-EY, r = .0177, edge = s === 4 || s === 12;
          y = cy+u; p = edge ? hit(F, [xe, y, 0], [0, 0, 1]) : [xe, y, EZ+sqrt(max(1e-9, r*r-dx*dx-dy*dy))]; if (edge) p[2] -= .0012; const tot = asin((cy+lidUp(xe)-EY)/r) - asin((cy-lidLo(xe)-EY)/r); lid = edge ? 0 : row.lid > 0 ? tot*.80 : -tot*.20; }
        else if (row.inn) { const f = front ? c[6]*PI/180 : 0; p = front ? hit(F, [x-sin(f)*.06, y+.0060, .06-cos(f)*.06], [sin(f), 0, cos(f)]) : hit(F, [0, y+.006, -.004], [sin(az), 0, cos(az)]); const k = lerpT([[34,.20],[62,.28],[100,.66],[118,.72],[180,.72]], front ? 0 : c[1]); p = [p[0]*k, y, -.008+(p[2]+.008)*k]; }
        else if (front) { const f = c[6]*PI/180; p = hit(F, [x-sin(f)*.06, y, .06-cos(f)*.06], [sin(f), 0, cos(f)]); if (row.s && row.y[0] === 100 && s < 6) p[2] -= .0016; }
        else p = hit(F, [0, y, -.004], [sin(az), 0, cos(az)]);
        if (row.fold && inEye && s > 4 && s < 12) { const xe = c[2], r = .0177, tot = asin((canthus(xe)+lidUp(xe)-EY)/r) - asin((canthus(xe)-lidLo(xe)-EY)/r); lid = tot*.80*row.fold; } }
      p = [abs(p[0]) < 1e-5 ? 0 : p[0]*m, p[1], p[2]]; const open = side && s < 6, k = p.map(v => round(v*2e5)).join() + (open ? side : '') + (lid ? sign(lid) : ''); if (key.has(k)) return key.get(k);
      n = row.inn ? [p[0]*4, -.8, p[2]*4+.1] : grad(F, p, eps); if (row.inn) { const l = hypot(...n); n = n.map(v => v/l); } const ao = painted ? min(1, occl(F, p, n)*1.1) : occl(F, p, n), y = p[1], id = put(p, n, [painted ? PT.HEAD : PH.FACE, side, lod <= 0 ? 9 : lid, ao], HB); key.set(k, id); return id; };
    rows.forEach(r => G.push(ring.map(c => vert(r, c))));
    for (let j = 0; j < G.length-1; j++) if (!rows[j].gap) sheet([G[j], G[j+1]], { wrap:true }); }

  // --- eyeballs, lashes, mouth
  if (lod > 0) for (const m of [1, -1]) { const nx = D(0,0,0,6,9), ny = D(0,0,0,4,6), f = { flip:m < 0 };
    sheet(Array.from({ length:ny+1 }, (_, j) => Array.from({ length:nx+1 }, (_, i) => { const a = -1.35+2.7*i/nx, e = -.52+1.10*j/ny, d = [sin(a)*cos(e), sin(e), cos(a)*cos(e)], edge = i === 0 || i === nx; return put([m*(EX+(edge ? sign(d[0])*.0182 : ER*d[0])), EY+ER*d[1], EZ+(edge ? .0008 : ER*d[2])], edge ? [m*d[0]*.3, d[1], 1] : [m*d[0], d[1], d[2]], [PH.EYE, d[0]*m, d[1], m]); })), f);
    const nl = D(0,0,0,6,10), L = [0, 1].map(v => Array.from({ length:nl+1 }, (_, i) => { const t = .12+.86*i/nl, x = XI+(XO-XI)*min(1, t), dx = x-EX, y = canthus(x)+lidUp(x), dy = y-EY, r = .0179, tot = asin(dy/r) - asin((canthus(x)-lidLo(x)-EY)/r), len = .0068*(.35+.65*ss(.05, .75, t));
      return put([m*(x + v*len*(t-.35)*.9), y + v*len*.42 + .0002, EZ+sqrt(max(1e-9, r*r-dx*dx-dy*dy)) + v*len*.85], [m*dx/r, .75, .6], [PH.LASH, min(1, t) < 1 ? tot*.80 : 0, t, v]); })); sheet(L, f); }
  if (lod >= 0) { const n = D(0,0,4,6,10), arc = (y, z, w, side, part, v, back) => Array.from({ length:n+1 }, (_, i) => { const a = (-1+2*i/n)*1.25; return put([w*sin(a), v ? y : y + sign(side)*.0075*pow(abs(a/1.25), 3), z - back*(1-cos(a))], [sin(a)*.8, 0, cos(a)*.6+.4], [part, side, i/n, v]); });
    sheet([arc(1.5975, .0815, .0215, 2, PH.TEETH, 0, .030), arc(1.6085, .0800, .0215, 2, PH.TEETH, 1, .030)]); if (lod > 0) sheet([arc(1.5870, .0772, .0200, -2, PH.TEETH, 1, .028), arc(1.5975, .0785, .0200, -2, PH.TEETH, 0, .028)]);
    // mouth cavity hangs behind the lips
    const xs = [-.0247, -.0168, ...(lod > 1 ? [-.0124] : []), ...(lod > 0 ? [-.0080] : []), 0, ...(lod > 0 ? [.0080] : []), ...(lod > 1 ? [.0124] : []), .0168, .0247], R = [[1.5998, 0, -1], [1.5880, .050, -2], [1.598, .022, 0], [1.6085, .052, 2], [1.6002, 0, 1]];
    sheet(R.map(([y0, z0, s0]) => xs.map(x => { const end = abs(x) > .024, z = end ? 0 : z0, y = end ? 1.6 : y0, s = end ? max(-1, min(1, s0)) : s0, p = z ? [x*(z < .03 ? 1.8 : 1.45), y, z] : hit(headField, [abs(x) > .024 ? sign(x)*.0246 : x, 1.6, 0], [0, 0, 1]); if (!z) { p[1] = y; p[2] -= .0022; } return put(p, [0, z ? sign(1.6-y)*.6 : 0, .7], [PH.MOUTH, s, p[2], .5]); })), { flip:true });
    if (lod > 0) { const T = [[-.90, .045], [-.4, .062], [.2, .072], [.75, .0755], [1, .0745]], m = D(0,0,0,4,6); sheet(T.map(([v, z], j) => Array.from({ length:m+1 }, (_, i) => { const a = -1+2*i/m; return put([.0125*a*(j === 4 ? .7 : 1), 1.5925 + (j === 4 ? -.004 : .0015) - .003*a*a, z - .004*a*a], [a*.4, .9, .3], [PH.TONGUE, -2, a, v]); })), { flip:true }); } }

  // --- ears: rolled rim, bowl, lobe
  if (lod > -2) for (const m of [1, -1]) { const n = D(0,5,6,9,12), P = D(0, [[1.0,-.004,0],[1.02,.009,.7],[.45,.004,.6]], [[1.0,-.004,0],[1.02,.0085,.8],[.55,.003,.6]], [[.92,-.004,0],[1.03,.006,.8],[.96,.0100,1],[.74,.0055,.72],[.30,.0005,.35]], [[.92,-.004,0],[1.03,.0065,.85],[.95,.0108,1],[.80,.0058,.66],[.62,.0078,.85],[.34,.0005,.30]]);
    const at = (a, k, h) => { const u = cos(a), w = sign(sin(a))*pow(abs(sin(a)), .80), up = .0315*u*k, bk = (w > 0 ? .0215 : .0110)*w*k*(u < 0 ? 1-.42*u*u : 1.02) + .004*u, out = h + .22*max(0, bk+.004) + .0015*u; return [m*(.0705 + out*.92 + .002*(1-abs(u))), 1.6535 + up - .002*w*k, -.0085 - bk*.93 + out*.25]; };
    const g = P.map(([k, h, ao]) => Array.from({ length:n }, (_, i) => { const a = i/n*2*PI; return put(at(a, k, h), null, [PT.EAR, 0, k, .25+.75*ao]); })), c = put(at(0, 0, P[P.length-1][1]-.0015).map((v, i) => i === 1 ? 1.6525 : v), null, [PT.EAR, 0, 0, .3]); sheet([...g, g[0].map(() => c)], { wrap:true, flip:m > 0 }); }

  // --- hair. Shell over the scalp (all short styles, slicked base of tails), loose clumps, long sheet with front locks, two tubes (tail, braids, buns)
  const mirror = a => [...a.slice(1).reverse().map(x => -x), ...a.slice(0, -1)], rnd = i => { const x = sin(i*127.1+11.7)*43758.5453; return x - Math.floor(x); };
  const elev = (a, y) => { const p = scalpY(a, y).p; return atan2(p[1]-HC[1], hypot(p[0]-HC[0], p[2]-HC[2])); };
  { const A = [...mirror(D([0,.9,1.5,2.15,PI], [0,.6,1.12,1.5,2.1,PI], [0,.5,1.1,1.46,2.1,PI], [0,.3,.6,.92,1.1,1.28,1.46,1.9,2.14,2.45,2.8,PI], [0,.2,.4,.6,.8,.95,1.05,1.16,1.28,1.42,1.54,1.75,1.95,2.14,2.35,2.65,PI])), PI], V = D([0,.42,1], [0,.18,.55,1], [0,.12,.5,1], [0,.10,.32,.66,1], [0,.07,.20,.38,.58,.80,1]);
    A.pop(); const E0 = A.map(a => elev(a, hairY(a))), ring = V.map((v, j) => A.map((a, k) => { const q = v === 1 ? scalpAt(0, PI/2, .002) : scalpAt(a, E0[k] + (PI/2-E0[k])*v, j ? .002 : -.0015); return put(q.p, q.n, [PT.SHORTHAIR, 0, a/PI, v]); })); sheet(ring, { wrap:true }); }
  { const N = D(0, 0, 14, 44, 80); for (let i = 0; i < N; i++) { const a = (i%2 ? 1 : -1)*PI*pow(rnd(i), 1.1), v = i%4 === 0 ? .02+.08*rnd(i+50) : .08+.90*sqrt(rnd(i+50)), e0 = elev(a, hairY(a)), q = scalpAt(a, e0 + (PI/2-e0)*min(.97, v), .001), w = (.0036+.0034*rnd(i+99))*(lod < 2 ? 1.35 : 1), s = [cos(a), 0, -sin(a)];
      const id = [[0,-1],[0,1],[.55,-.8],[.55,.8],[1,0]].map(([t, x]) => put(q.p.map((c, k) => c + s[k]*w*x), q.n, [PH.STRAND, rnd(i+7), x*.5+.5, t])); tri(id[0], id[1], id[3]); tri(id[0], id[3], id[2]); tri(id[2], id[3], id[4]); } }
  { // long hair: hangs from the parting over the ears to the shoulder blades, open at the face
    const S = [[90,0,.011,0],[62,.01,.012,0],[37,.0,.0125,0],[29,.12,.0130,0],[null,.50,.0145,1.7300],[null,.93,.015,1.704],[null,1.16,.018,1.660],[1.610,1.25],[1.555,1.42],[1.490,1.72],[1.420,1.98],[1.345,2.10]], R = D([0,3,4,6,8,11], [0,2,3,4,5,6,8,11], [0,2,3,4,5,6,8,9,11], [0,1,2,3,4,5,6,7,8,9,10,11], [0,1,2,3,4,5,6,7,8,9,10,11]), n = D(4, 8, 8, 12, 14);
    const low5 = { 1.610:[.0860,.090,-.114,-.012], 1.555:[.0840,.070,-.118,-.016], 1.490:[.0900,.045,-.124,-.024], 1.420:[.0900,.02,-.134,-.03], 1.345:[.0780,.0,-.134,-.03] };
    sheet(R.map(r => { const [e, ae, off, y] = S[r]; return Array.from({ length:n+1 }, (_, i) => { const t = -1+2*i/n, u = abs(t), a = (t < 0 ? -1 : 1)*(ae + (PI-ae)*pow(1-u, 1.0)); let p, m; // u = 1 at the face, 0 at the back
      if (r < 7) { const q = e != null ? scalpAt(a, e*PI/180, off) : scalpY(a, y, off + .003*ss(.7, 1, u)); p = q.p; m = q.n; } else { const [w, f, b, c] = low5[e], s = sin(a), k = cos(a); p = [w*pow(abs(s), .85)*sign(s), e, c + (k > 0 ? f*k : -(b-c)*k)]; const l = hypot(s/w, k/.09); m = [s/w/l, 0, k/.09/l]; }
      return put(p, m, [PT.LONGHAIR, u, a/PI, r/11], p[1] > 1.56 ? HB : [3, 2, .75*ss(1.54, 1.40, p[1])]); }); })); }
  if (lod > -2) for (const m of [1, -1]) { // locks in front of the shoulders
    const P = [[.0700,1.700,.020,.006],[.0800,1.640,.026,.0130],[.0810,1.560,.030,.0165],[.0800,1.500,.050,.0170],[.0790,1.430,.098,.0150],[.0740,1.350,.122,.008]], R = D(0, [0,1,3,5], [0,1,3,4,5], [0,1,2,3,4,5], [0,1,2,3,4,5]), n = D(0, 3, 4, 5, 7);
    sheet(R.map(j => Array.from({ length:n }, (_, i) => { const [x, y, z, w] = P[j], a = i/n*2*PI, o = [sin(a)*w*1.15, 0, cos(a)*w*.62]; return put([m*(x + o[0] - .3*o[2]), y, z + o[2] + .35*o[0]], [m*sin(a), .1, cos(a)], [PH.LOCK, m, i/n*.12, .3+.7*j/5], y > 1.56 ? HB : [3, 2, .75*ss(1.54, 1.40, y)]); })), { wrap:true, flip:m < 0 }); }
  for (const m of [1, -1]) { const nv = D(2, 4, 4, 9, 11), n = D(3, 3, 4, 5, 6); // tubes: the shader bends them into a tail, braids or buns
    sheet(Array.from({ length:nv+1 }, (_, j) => Array.from({ length:n }, (_, i) => { const v = j/nv, y = 1.75-.30*v; return put([m*.02, y, -.10], [0, 0, -1], [PT.PONY, m, i/n, v], [3, 2, .35*ss(.35, 1, v)]); })), { wrap:true, flip:m < 0 }); }

  // --- headwear
  const hatY = a => { a = abs(a); return 1.7235 - .009*ss(.5, 1.3, a) - .020*ss(1.8, 2.8, a); };
  { const A = [...mirror(D([0,1.0,2.0,PI], [0,.7,1.4,2.2,PI], [0,.6,1.2,2.0,PI], [0,.35,.7,1.1,1.55,2.05,2.6,PI], [0,.3,.6,.9,1.3,1.75,2.2,2.65,PI])), PI], V = D([0,.5,1], [0,.45,1], [0,.4,.75,1], [-1,0,.25,.55,.80,1], [-1,0,.14,.32,.52,.72,.88,1]); A.pop();
    sheet(V.map(v => A.map(a => { const y = hatY(a), e0 = elev(a, y), w = max(0, v), fr = ss(1.1, .3, abs(a)), q = w === 1 ? scalpAt(0, PI/2, .0135) : scalpAt(a, e0 + (PI/2-e0)*w, v < 0 ? .001 : .0060 + .0085*sin(min(1, w*1.6)*PI/2) + .0085*fr*sin(w*PI)); return put(q.p, q.n, [PT.DOME, 0, a/PI, w]); })), { wrap:true }); }
  { const n = D(3, 4, 5, 8, 12), row = (t, h) => Array.from({ length:n+1 }, (_, i) => { const a = (-1+2*i/n)*.98, q = scalpY(a, hatY(a), .0068).p, L = .066*pow(max(0, cos(a*1.42)), .55)*t; return put([q[0]*(1+.10*t), q[1] + .003 - .010*t*t - .010*t*sin(a)*sin(a) + h, q[2] + L], [0, h < 0 ? -1 : 1, .15], [PT.BRIM, 0, a, t]); });
    sheet(lod < 0 ? [row(0, 0), row(1, 0)] : lod < 2 ? [row(0, 0), row(.6, 0), row(1, -.0005), row(1, -.003), row(0, -.0025)] : [row(0, 0), row(.4, 0), row(.8, 0), row(1, -.0005), row(1, -.003), row(0, -.0025)], { flip:true }); }
  { const A = [...mirror(D([0,1.0,2.0,PI], [0,.7,1.4,2.2,PI], [0,.6,1.2,2.0,PI], [0,.35,.7,1.1,1.55,2.05,2.6,PI], [0,.3,.6,.9,1.3,1.75,2.2,2.65,PI])), PI]; A.pop();
    const R = lod < 0 ? [[.0095,.007,0],[.036,-.018,.5]] : [[.0095,.007,0],[.018,-.005,.25],[.036,-.021,.45],[.0355,-.0235,.55],[.006,-.004,1]];
    sheet(R.map(([o, dy, v]) => A.map(a => { const q = scalpY(a, hatY(0)-.006, o), f = .006*ss(1.2, .3, abs(a)); return put([q.p[0], hatY(0) - .006 + dy + f*(o/.036), q.p[2]], [q.n[0]*.5, v < .5 ? .85 : -.85, q.n[2]*.5], [PT.BUCKET, 0, a/PI, v]); })), { wrap:true, flip:true }); }
  if (lod > -2) { const n = D(0, 6, 8, 12, 16), T = Array.from({ length:n+1 }, (_, i) => -1+2*i/n), pt = (t, k) => { const u = abs(t), x = .0715*sin(t*1.42)/sin(1.42), nose = Math.exp(-pow(x/.0105, 2)), top = 1.6900 - .0050*u*u - .0022*nose, bot = 1.6535 + .0165*nose + .012*pow(u, 3.5); return [x, k > 0 ? top : k < 0 ? bot : (top+bot)/2, .0955 - .050*pow(u, 2.6) + (k === 0 ? .0022 : 0) - .004*nose]; };
    const K = lod < 1 ? [-1, 1] : [-1, 0, 1]; sheet(K.map(k => T.map(t => put(pt(t, k), [t*.95, .12*k, 1-.55*t*t].map((v, i, a) => v/hypot(...a)), [PT.SHADES, 0, t, k]))));
    for (const m of [1, -1]) { const E = [[.0712,.0455],[.0790,-.004]], id = E.map(([x, z]) => [1.6805, 1.6865].map(y => put([m*x, y, z], [m, 0, .1], [PT.SHADES, 1, 0, 0]))); sheet(id, { flip:m > 0 }); } }
}

// ------------------------------------------------------------------------------------------------------------------------ vertex shader
export const HEAD_VS = /* glsl */`
vec4 gFace=vec4(0.); // jaw open 0..1, smile -1..1, brows -1..1, eyes closed 0..1
vec2 gGaze=vec2(0.); // eye direction yaw, pitch (radians, + = to the figure's left / up)
vec2 gHead=vec2(0.); // extra head turn yaw, pitch
bool isHead(float part){ return part>4.5&&part<12.5||part>15.5&&part<29.5; }
float hbell(float x, float w){ x/=w; return exp(-x*x); }
float hbell(vec2 d, vec2 w){ d/=w; return exp(-dot(d,d)); }
// turn of the head: acts on everything above the collar and twists the neck. Calling it twice is harmless
bool hTurned=false;
void turnW(inout vec3 p, inout vec3 n){ hTurned=true; if(dot(gHead,gHead)<1e-7) return; float w=smoothstep(1.475,1.600,p.y); if(w<=0.) return;
  float a=gHead.x*w,c=cos(a),s=sin(a); p.z+=.006; p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c); p.z-=.006;
  a=-gHead.y*w; c=cos(a); s=sin(a); vec2 q=p.yz-vec2(1.555,-.010); p.yz=vec2(q.x*c-q.y*s,q.x*s+q.y*c)+vec2(1.555,-.010); n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c); }
void headTurn(inout vec3 p, inout vec3 n){ if(hTurned) return; { float w=smoothstep(-.010,.030,p.z), k=mix(.18*smoothstep(1.556,1.600,p.y),.95*smoothstep(1.552-.050*gFace.x,1.582-.045*gFace.x,p.y),w); p.xz-=(p.xz-vec2(0.,-.010))*k; p.z=min(p.z,mix(.065,.008,smoothstep(1.556-.050*gFace.x,1.582-.045*gFace.x,p.y))); p.y=min(p.y,mix(1.640,1.574-.030*gFace.x,w)); } turnW(p,n); } // the torso: its open neck top is tucked into the head
// natural behaviour for one person: blinking, saccades, singing on the beat. r = rnd, writes gFace, gGaze, gHead
void faceAuto(vec4 r, float beat, float energy, float time){ float h1=hsh(r,50.),h2=hsh(r,51.),mood=hsh(r,52.),h4=hsh(r,53.);
  float per=2.4+3.4*h1, tt=time/per+h2*7., u=fract(tt)*per; float bl=smoothstep(0.,.07,u)*smoothstep(.24,.11,u); if(fract(floor(tt)*.37+h4)<.22) bl=max(bl,smoothstep(.32,.39,u)*smoothstep(.56,.43,u));
  float sr=.45+.55*h4, st=time*sr+h2*31., k=floor(st), e=smoothstep(0.,.05,fract(st)*1./sr*.6); vec2 g0=fract(sin(vec2(k-1.,k-1.+57.)*12.9898+h1*40.)*43758.55)-.5, g1=fract(sin(vec2(k,k+57.)*12.9898+h1*40.)*43758.55)-.5; gGaze=mix(g0,g1,e)*vec2(.42,.16)+vec2(0.,.03);
  // sings in some four-beat phrases, more people the louder it gets
  float ph=floor(beat*.25+h2*4.), sing=step(fract(sin(ph*78.23+h1*91.)*4375.5),.12+.62*energy*(.4+.9*mood)), rate=h4<.5?1.:2., b=beat*rate, sy=fract(sin(floor(b)*31.7+h2*17.)*4375.5); float open=pow(max(sin(3.14159*fract(b)),0.),.6)*(.25+.75*sy)*sing*smoothstep(.12,.7,energy);
  float hap=mix(.05,.95,mood)*(.35+.65*energy); gFace=vec4(open*(.45+.55*mood),hap*(1.-.35*open),(.55*open*mood+.25*sin(beat*.7854+h1*6.))*(.4+.6*mood),bl); gHead=vec2(0.); }
// --- individual shape. x is mirrored (abs), y relative to the eye line 1.672
vec4 hA,hB,hC,hD; float hF;
void headTraits(vec4 r, float f){ hF=f; hA=vec4(hsh(r,41.),hsh(r,42.),hsh(r,43.),hsh(r,46.))*2.-1.; hB=vec4(hsh(r,47.),hsh(r,48.),hsh(r,49.),hsh(r,54.))*2.-1.; hC=vec4(hsh(r,55.),hsh(r,56.),hsh(r,57.),hsh(r,58.))*2.-1.; hD=vec4(fract(hsh(r,41.)*7.),fract(hsh(r,42.)*7.),fract(hsh(r,43.)*7.),fract(hsh(r,46.)*7.))*2.-1.; }
float hairY(float a){ return 1.7480-.010*smoothstep(.55,.95,a)-.080*smoothstep(1.02,1.28,a)+.042*smoothstep(1.40,1.52,a)-.062*smoothstep(1.92,2.14,a)-.034*smoothstep(2.2,2.6,a); }
float restLid(vec4 r){ return .07+.20*fract(hsh(r,47.)*5.); } // relaxed upper lid
// share of the jaw movement: 1 on the mandible, split along the mouth line by s (-1 lower lip, +1 upper lip)
float jawW(vec3 q, float s){ if(abs(s)>1.5) return .5-.25*s; float x=abs(q.x), yl=mix(-.030,-.072,smoothstep(.0,.074,q.z)), w=smoothstep(yl+.026,yl-.024,q.y); if(s!=0.||q.z<.06) w=mix(w,.5-.5*s,smoothstep(.0247,.010,x)*step(.5,abs(s)+step(q.z,.03))); return w*smoothstep(-.155,-.118,q.y-.25*min(q.z-.02,0.))*smoothstep(-.03,.01,q.z); }
vec3 headWarp(vec3 p, float side, float lid){ float sx=p.x<0.?-1.:1.; vec3 q=vec3(abs(p.x),p.y-1.672,p.z); vec4 F=gFace; float f=hF; F.y+=(.17+.07*f)*(1.-abs(F.y));
  // expression
  if(lid!=0.){ float th=lid>0.?lid*clamp(F.w+max(F.y,0.)*.10-.28*max(F.z,0.)+.10*max(-F.z,0.),-.4,1.):lid*clamp(F.w+.9*max(F.y,0.)-.2*F.x,0.,1.); vec2 e=q.yz-vec2(0.,.0585); float c=cos(th),s=sin(th); q.yz=vec2(e.x*c-e.y*s,e.y*c+e.x*s)+vec2(0.,.0585); }
  float front=smoothstep(.0,.045,q.z);
  if(q.y<.0&&front>0.){ float o=F.x, sm=F.y, w=o>0.?jawW(q,side):0., a=.31*o*w, c=cos(a), s=sin(a); vec2 h=vec2(-.030,.004), e=q.yz-h; 
    q.yz=vec2(e.x*c-e.y*s,e.y*c+e.x*s)+h;
    if(abs(side)<1.5){ float gc=hbell(vec2(q.x-.026,q.y+.072),vec2(.015,.016))*front, up=(.5+.5*side)*hbell(vec2(q.x,q.y+.069),vec2(.018,.010))*step(.5,side), gk=hbell(vec2(q.x-.041,q.y+.040),vec2(.018,.017))*front;
    q.x*=1.-.10*o*w*smoothstep(.05,.02,abs(q.x-.01));
    q.y+=up*(.0035*o+.0022*max(sm,0.)); q.x+=gc*(.0070*sm-.0040*o); q.y+=gc*(sm>0.?.0070*sm:.0050*sm); q.z-=gc*.0050*max(sm,0.); vec3 ck=vec3(.0015,.0050,.0050)*(max(sm,0.)+.25*o); q+=gk*ck;
    q.z-=.0020*max(sm,0.)*hbell(vec2(q.x,q.y+.072),vec2(.02,.012))*front; q.x+=.0020*max(sm,0.)*hbell(vec2(q.x-.014,q.y+.045),vec2(.006,.007))*front; } }
  if(q.y>-.01){ float gb=hbell(vec2(q.x-.028,q.y-.020),vec2(.030,.014))*front, gi=hbell(vec2(q.x-.012,q.y-.018),vec2(.012,.014))*front; q.y+=F.z*(.0062*gb+(F.z<0.?.0035:.0)*gi); q.x-=max(-F.z,0.)*.0030*gi; }
  // identity
  float ey=hbell(vec2(q.x-.0315,q.y),vec2(.024,.019))*front, dx=q.x-.0315; q.xy+=vec2(dx,q.y)*ey*(.09*f+.10*hA.x-.03); q.y+=dx*ey*(.10*hA.y+.05*f); q.x+=ey*.0020*hA.z;
  float low=smoothstep(-.015,-.088,q.y), neck=smoothstep(-.098,-.135,q.y-.3*min(q.z,0.));
  q.x*=1.-low*(1.-neck)*(.115*f-.065*hA.w*(1.-.45*f))-neck*.145*f; q.z-=neck*(q.z+.006)*.135*f; q.z+=(1.-f)*.006*hbell(vec2(q.x,q.y+.142),vec2(.012,.013))*step(.0,q.z);
  float ch=smoothstep(-.082,-.112,q.y)*(1.-neck)*front, tip=hbell(vec2(q.x,q.y+.101),vec2(.020,.016))*front; q.y-=ch*(.0045*hB.x-.0060*f); q.z+=tip*(.0040*hB.y-.0015*f); q.x+=q.x*tip*(.30*hB.z*(1.-.6*f)+.10*(1.-f));
  float ns=hbell(q.x,.021)*smoothstep(.056,.086,q.z), nl=hbell(q.y+.045,.013)*ns, nb=hbell(q.y+.014,.017)*hbell(q.x,.011)*front; q.x*=1.+nl*(.26*hB.w*(1.-.35*f)-.20*f+.04); q.z+=nl*(.0040*hC.x*(1.-.4*f)-.0046*f-.001)+nb*(.0036*hC.y-.0012*f); q.y+=nl*(.0035*hC.z+.0012*f);
  float lp=hbell(vec2(q.x,q.y+.0722),vec2(.028,.0125))*front; q.y+=(q.y+.0722)*lp*(.30*hC.w+.32*f-.20); q.z+=lp*(.0012*hC.w+.0006*f); q.x*=1.+lp*(.09*hD.x-.04*f);
  float cb=hbell(vec2(q.x-.056,q.y+.020),vec2(.020,.018)), cf=hbell(vec2(q.x-.045,q.y+.056),vec2(.020,.022)); q.x+=cb*(.0022*hD.y+.0010*f)+cf*(.0032*hD.z*(1.-.5*f)+.0014*f); q.z+=(cb*(.0016*hD.y+.0012*f)+cf*(.0030*hD.z*(1.-.5*f)+.0026*f))*front;
  float br=hbell(vec2(q.x-.022,q.y-.018),vec2(.026,.010))*front; q.z+=br*(.0022*hD.w+.0010-.0050*f); q.y+=br*.0020*(hC.y+f*.8);
  float up=smoothstep(.02,.12,q.y); q.y+=up*(.0040*hB.x+.001); q.z+=up*hbell(q.y-.055,.03)*front*(.0025*hC.x-.0010+.0015*f);
  q.x*=1.+.028*hD.y-.012*f; q.z*=1.+.02*hD.w;
  return vec3(q.x*sx,q.y+1.672,q.z); }
// --- hair and headwear in rest space, before the face warp. st = hairStyle
float hS; vec4 hV;
vec3 hairCol(vec4 r, vec3 given){
  #ifdef AVATAR
  return given;
  #endif
  float t=hsh(r,11.), k=hsh(r,12.); vec3 c; if(t>.84) c=mix(vec3(.008,.0065,.006),vec3(.022,.013,.009),k); else if(t>.62) c=mix(vec3(.009,.007,.006),vec3(.050,.026,.013),k*k); else c=k<.14?vec3(.011,.008,.007):k<.40?vec3(.042,.022,.012):k<.60?vec3(.095,.050,.024):k<.76?vec3(.19,.115,.055):k<.89?vec3(.36,.235,.115):k<.96?vec3(.20,.060,.020):vec3(.46,.39,.29);
  if(hsh(r,45.)<.055) c=mix(c,vec3(.20,.20,.205),.65); return c; }
vec3 dyeCol(vec4 r, vec3 c){ float d=hsh(r,44.); return d<.022?vec3(.62,.07,.24):d<.044?vec3(.02,.24,.30):d<.066?vec3(.17,.045,.42):d<.086?vec3(.42,.012,.018):d<.104?vec3(.04,.30,.09):d<.13?vec3(.55,.47,.40):c; }
vec3 bez(vec3 a, vec3 b, vec3 c, float t){ return mix(mix(a,b,t),mix(b,c,t),t); }
void tubePath(float s, float v, out vec3 c, out float rad, float kind){ float len=hV.y;
  if(kind<.5){ float hi=hV.x; vec3 A=mix(vec3(0.,1.705,-.112),vec3(0.,1.778,-.086),hi); c=bez(A,A+vec3(.012*(hV.z-.5),mix(-.02,.040,hi),-.075),vec3(.03*(hV.z-.5),1.50-.10*len,-.150),v); rad=(.0125+.0215*pow(max(sin(3.14159*pow(v,.62)),0.),.8))*(1.-pow(v,7.)); }
  else if(kind<1.5){ c=bez(vec3(s*.052,1.640,-.066),vec3(s*.104,1.540,-.035),vec3(s*.086,1.385-.05*len,.098),v); rad=(.0128-.003*v)*(1.+.26*abs(sin(v*27.)))*(v>.90?1.-.75*(v-.90)*10.*step(.95,v):1.)*(1.-.45*exp(-pow((v-.89)/.02,2.))); }
  else { vec3 d=normalize(vec3(s*.62,.78,-.12)); c=vec3(s*.044,1.768,-.028)+d*.034*(1.-cos(3.14159*v)); rad=.0325*sin(3.14159*clamp(v,.01,.995))*(1.+.07*sin(v*22.)); } }
vec3 hairPos(vec3 p, vec4 c, float h, float f){ float part=c.x; vec3 q=p-vec3(0.,1.700,-.010); float a=atan(q.x,q.z+1e-5), aa=abs(a);
  if(part<6.5||part>20.5&&part<21.5){ float e=p.y-hairY(aa), ed=smoothstep(-.001,.026,e), top=smoothstep(1.700,1.772,p.y), fr=smoothstep(1.15,.35,aa); vec3 d=q/max(length(q),1e-4); float lump=sin(a*7.+hV.x*20.)*sin(p.y*85.+a*2.+hV.y*9.);
    if(hS<1.5){ float fz=fr*smoothstep(.032,-.002,e); p+=d*ed*(.0065+.0125*top)*(1.+.22*lump)+d*.004*fz; p.y-=(.012+.014*hV.x)*fz; p.z+=(.006+.004*sin(a*13.+hV.y*7.))*fz; p.x+=.008*fz*(hV.z-.5); }
    else if(hS<2.5){ float t2=smoothstep(1.742,1.766,p.y), fz=smoothstep(-.07,.075,p.z); p+=d*(.0010+.0060*ed); p.y+=t2*(.007+(.020+.016*hV.x)*fz)*(1.+.15*sin(p.x*170.+hV.y*9.)); p.z+=t2*fz*(.012-.010*hV.y); p.x+=t2*fz*.014*(hV.z-.5)*2.; }
    else if(hS<3.5) p+=d*ed*(.0045+.0165*top+.005*hV.x)*(1.+.22*lump)-vec3(0.,.010,-.006)*fr*smoothstep(.030,.0,e);
    else if(hS<4.5) p+=d*(.004+(.026+.020*hV.x)*smoothstep(-.004,.040,e)*mix(.50,1.,smoothstep(1.665,1.745,p.y)))*(1.+.07*lump);
    else if(hS>7.5&&hS<8.5){ float fz=smoothstep(1.20,.85,aa)*smoothstep(.034,-.002,e); p+=d*(.0085*ed*(1.-1.5*smoothstep(1.752,1.774,p.y))+.0105*fz); p.y-=(.034+.012*hV.x)*fz; p.xz+=normalize(q.xz+1e-5)*.012*fz; }
    else if(hS<5.5||hS>9.5) p+=d*ed*(.0040+.003*top);
    else p+=d*(.001+ed*.0080); if(h>3.5) p-=d*.0130*smoothstep(1.700,1.722,p.y);
  } else if(part<7.5||part>21.5&&part<22.5){ float b=smoothstep(1.690,1.520,p.y), cut=hV.w; if(part<7.5) p.xz=vec2(0.,-.02)+(p.xz-vec2(0.,-.02))*(1.+(.02+.05*hV.x)*smoothstep(1.76,1.62,p.y));
    if(hS>6.5&&hS<7.5){ float ph=p.y*mix(48.,64.,hV.y)+c.z*16., am=.0045+.0085*b; p.x+=sign(p.x)*cos(ph)*am*smoothstep(.0,.03,abs(p.x)); p.z+=sin(ph)*am; if(part<7.5) p.xz*=1.+.05*b; }
    if(hS>7.5) p.x*=1.+.05*smoothstep(1.66,1.58,p.y)-.13*smoothstep(1.585,1.535,p.y); p.y=max(p.y,cut-.012);
    if(h>3.5){ vec3 d=normalize(p-vec3(0.,1.700,-.010)); p-=d*.0125*smoothstep(1.690,1.720,p.y); }
  } else if(part<8.5){ vec3 k,k2; float rad,r2, kind=hS>19.5?2.:hS>9.5?1.:0.; tubePath(c.y,c.w,k,rad,kind); tubePath(c.y,c.w+.01,k2,r2,kind); vec3 t=normalize(k2-k), x=normalize(vec3(1.,0.,0.)-t*t.x), y=cross(t,x); float g=c.z*6.28319; p=k+(x*sin(g)*(kind<.5?1.12:1.)-y*cos(g))*rad; }
  else if(part<9.5){ if(h==5.) p.xz*=1.+.030*smoothstep(1.795,1.745,p.y); }
  else if(part<10.5){ if(hV.z<.30){ p.xz=vec2(-p.x*.98,-p.z-.0185); p.y-=.0185-.05*max(0.,-p.z-.115); } else p.y-=.004*hV.x; }
  else if(part<11.5){ if(h<3.5){ float w=1.-abs(2.*c.w-1.), y=1.7085+.030*w+(p.y-1.7175)*.2; p=vec3(sin(a)*(.0795-.10*max(0.,y-1.72)),y+.004*cos(a),-.010+cos(a)*(cos(a)>0.?.0985-.35*max(0.,y-1.718):.0925)); } }
  else { p.y-=.002*hV.y; if(c.y<.5&&c.w<0.) p.y+=.006*hV.x; if(hV.z>.55&&hV.z<.75){ float b=1.; p.yz=vec2(p.y+.062,p.z-.012); p.yz+=vec2(-.30*(.09-p.z),0.); } }
  return p; }
// which parts are worn. hair style codes: 0 none/buzz 1 crop 2 quiff 3 curls 4 afro 5 slick with a tail (+10 braids, +20 buns) 6 straight 7 wavy 8 bob 9 under a hat
float styleOf(vec4 L, vec4 r){ float h=L.w,k=hsh(r,40.),t=hsh(r,11.); if(t>.62) k=.42+.58*k; if(h<.5) return 0.; if(h<1.5) return L.x>.5?(k<.5?8.:3.):k<.36?1.:k<.62?2.:k<.84?3.:4.; if(h<2.5) return k<.54?5.:k<.76?15.:k<.88?25.:4.; if(h<3.5) return k<.38?6.:k<.76?7.:8.; if(h<5.5) return L.x<.5?9.:h<4.5?(k<.5?5.:15.):(k<.45?8.:15.); return k<.45?6.:7.; }
bool hairWear(inout vec3 p, inout vec3 n, vec4 c, vec4 L, vec4 r){ float part=c.x,h=L.w; hS=styleOf(L,r); hV=vec4(fract(hsh(r,40.)*13.),fract(hsh(r,40.)*29.),fract(hsh(r,59.)*17.),0.);
  float s5=mod(hS,10.); hV.w=hS>7.5&&hS<8.5?1.535+.030*hV.x:mix(1.345,1.455,hV.x*hV.x);
  if(part<6.5) return hS>.5&&hS<5.5||hS>8.5&&hS<9.5||hS>9.5||hS>7.5&&hV.y>.45; if(part<7.5) return hS>5.5&&hS<8.5; if(part<8.5) return s5==5.&&(hS>9.5||c.y>0.); if(part<9.5) return h>3.5; if(part<10.5) return h==4.||h==6.; if(part<11.5) return h==5.||h<2.5&&h>.5&&hS!=4.&&hS!=2.&&hsh(r,57.5)<.10; if(part<12.5) return hsh(r,8.)<.15&&!(hV.z>.55&&hV.z<.75&&(h>4.5||hS==4.||hS==2.||h==4.));
  if(part<21.5) return hS>.5&&hS<4.5; if(part<22.5) return hS>5.5&&hS<7.5&&hsh(r,54.5)<.75; return false; }
bool headWear(inout vec3 p, inout vec3 n, vec4 c, vec4 L, vec4 r){ float part=c.x,f=L.x,h=L.w; headTraits(r,f); gFace.w=max(gFace.w,mix(restLid(r),1.,gFace.w));
  float side=0., lid=0.; bool skinP=part<5.5||part>15.5&&part<17.5;
  if(part<5.5||part>16.5&&part<17.5){ side=c.y; lid=c.z>5.?0.:c.z; if(h>.5){ float aa=abs(atan(p.x,p.z+.0101)); if(fract(hsh(r,40.)*29.)>.45&&abs(styleOf(L,r)-8.)<.5) p-=n*.0105*smoothstep(1.704,1.722,p.y)*smoothstep(1.25,1.,aa); p-=n*(c.z>5.&&part<5.5?.0110:.0065)*smoothstep(.010,.030,p.y-hairY(aa)); } } /* the scalp sinks under the hair */ else if(part>18.5&&part<19.5||part>23.5&&part<25.5) side=c.y; else if(part>19.5&&part<20.5) lid=c.y;
  bool hr=part>5.5&&part<12.5||part>20.5&&part<23.5; if(hr&&!hairWear(p,n,c,L,r)) return false;
  // position and exact normal through the warp
  vec3 t=normalize(abs(n.y)<.9?cross(vec3(0.,1.,0.),n):cross(n,vec3(1.,0.,0.))), b=cross(n,t); const float e=.0012; vec3 p1=p+t*e, p2=p+b*e, P;
  if(hr){ if(part<8.5&&part>7.5){ P=headWarp(hairPos(p,c,h,f),0.,0.); p1=headWarp(hairPos(p,c+vec4(0.,0.,.03,0.),h,f),0.,0.)-P; p2=headWarp(hairPos(p,c+vec4(0.,0.,0.,c.w>.95?-.03:.03),h,f),0.,0.)-P; if(c.w>.95) p2=-p2; }
    else { P=headWarp(hairPos(p,c,h,f),0.,0.); p1=headWarp(hairPos(p1,c,h,f),0.,0.)-P; p2=headWarp(hairPos(p2,c,h,f),0.,0.)-P; }
    if(part>20.5&&part<21.5){ vec3 q=p-vec3(0.,1.70,-.010); float g=hsh(vec4(c.y),3.), hi=smoothstep(1.70,1.77,p.y); vec3 d=hS<1.5?vec3(.35*(g-.5),-.55+.25*hi,.9*hi+.25):hS<2.5?vec3(.5*(g-.5),.55*hi-.45+.75*smoothstep(.02,.06,p.z),mix(-.4,-.9,hi)):vec3(g-.5,hsh(vec4(c.y),4.)-.6,hsh(vec4(c.y),5.)-.5)*1.6; d=normalize(d-n*dot(d,n)*.9); float len=(hS<1.5?mix(.016,.030,hi):hS<2.5?.006+.022*hi:hS<3.5?.018:.016)*(.6+.8*g); P+=(d*(1.-.25*c.w)+n*(hS<2.5?.34:.75)*c.w)*len*c.w+n*.0006; } }
  else { P=headWarp(p,side,lid); p1=headWarp(p1,side,lid)-P; p2=headWarp(p2,side,lid)-P; }
  vec3 m=cross(p1,p2); float l=dot(m,m); if(l>1e-20) n=m*inversesqrt(l); p=P;
  if(part>15.5&&part<16.5){ float s=1.+.10*hC.x-.05*f, x=sign(p.x); p=vec3(x*.071,1.650,-.004)+(p-vec3(x*.071,1.650,-.004))*vec3(1.+.45*hD.x,s,s); }
  turnW(p,n); return true; }
`;

// ------------------------------------------------------------------------------------------------------------------------ fragment shader
export const HEAD_FS = /* glsl */`
// fine noise by level (see LOD in people.js): VA up to a few metres, VB only for the best figures; otherwise its mean
#if LOD>1
#define VA(p) .5
#else
#define VA(p) vn2(p)
#endif
#if LOD>0
#define VB(p) .5
#else
#define VB(p) vn2(p)
#endif
bool isHead(float part){ return part>4.5&&part<12.5||part>15.5&&part<29.5; }
float gPart=0.;
float hbell(float x, float w){ x/=w; return exp(-x*x); }
float hbell(vec2 d, vec2 w){ d/=w; return exp(-dot(d,d)); }
float restLid(vec4 r){ return .07+.20*fract(hsh(r,47.)*5.); }
float hairY(float a){ return 1.7480-.010*smoothstep(.55,.95,a)-.080*smoothstep(1.02,1.28,a)+.042*smoothstep(1.40,1.52,a)-.062*smoothstep(1.92,2.14,a)-.034*smoothstep(2.2,2.6,a); }
// eye surface: d = direction from the centre of the eyeball in figure space
vec3 eyeCol(vec3 d, float sd, vec4 r, inout vec3 N, vec3 V, out float gloss, inout vec3 em){ vec3 g=vec3(sin(vGaze.x)*cos(vGaze.y),sin(vGaze.y),cos(vGaze.x)*cos(vGaze.y)); g=normalize(g-vec3(sd*.035,0.,0.)); float a=length(d-g*dot(d,g)); if(dot(d,g)<0.) a=1.;
  float k=hsh(r,25.), t=hsh(r,11.); vec3 ic=t>.62?mix(vec3(.045,.020,.009),vec3(.11,.055,.022),k):k<.20?vec3(.115,.155,.195):k<.40?vec3(.135,.150,.160):k<.50?vec3(.105,.130,.080):k<.68?vec3(.145,.095,.045):vec3(.085,.044,.020);
  float ir=.405, pu=mix(.215,.150,smoothstep(.1,.9,uDawn+.35*uEnergy)); float lit=clamp(.45+.55*max(uEnergy*uEnergy,uDawn),0.,1.); vec3 w=mix(vec3(.50,.465,.44),vec3(.40,.27,.235),smoothstep(.45,.95,abs(d.x))*.6)*mix(.55,1.,lit); vec3 x=normalize(cross(vec3(0.,1.,0.),g)); float an=atan(dot(d,cross(g,x)),dot(d,x));
  float fib=vn2(vec2(an*5.2,a*9.)+r.xy*30.)*.6+vn2(vec2(an*13.,a*4.))*.4; vec3 i=ic*(.45+1.25*fib)*mix(1.2,.70,smoothstep(pu,ir,a)); i=mix(i,ic*.16,smoothstep(ir-.10,ir-.01,a)); i=mix(i,vec3(.003),smoothstep(pu+.03,pu-.02,a));
  vec3 c=mix(i*mix(.7,1.,lit),w,smoothstep(ir-.03,ir+.035,a)); gloss=.8;
  // the cornea bulges: catch light from above, always there as a small spark
  vec3 H=normalize(V+vec3(0.,.62,0.)+.42*normalize(cross(V,vec3(1e-3,1.,0.)))); vec3 Nc=normalize(mix(N,V,.25)); float q=dot(Nc,H); em+=smoothstep(.9890,.9925,q)*(vec3(.26)+uColA*.22+uColB*.22)*(.25+.9*uEnergy+.8*uDawn); return c; }
// signed distance (m) to an irregular hairline, + = inside the hair. The base line has steep parts at temples and ears, so it is divided by its slope
float lineDist(float aa, float a, float y){ float h=hairY(aa), k=(hairY(aa+.03)-h)/.0024, e=y-h; return e/sqrt(1.+min(k*k,30.)*exp(-e*e*1100.))+.0070*(VA(vec2(a*11.+vR.x*50.,y*75.))-.5)+.0030*(VB(vec2(a*34.+vR.y*50.,y*260.))-.5); }
// hair, hats, glasses
vec3 hatCol(vec4 r){ float hk=hsh(r,20.); return hk<.50?vec3(.014,.014,.017):hk<.62?vec3(.30,.025,.020):hk<.72?vec3(.38,.36,.33):hk<.80?vec3(.030,.060,.13):hk<.88?vec3(.075,.082,.045):vec3(.36,.22,.09); }
void hairBase(float part, vec3 o, vec3 V, vec3 hair, float hd, float f, float D, inout vec3 N, inout vec3 al, inout vec3 em, inout float gl, inout float sheen, inout float ao, inout float cloth){ float near=smoothstep(6.,1.2,D), a=atan(o.x,o.z+.010), aa=abs(a), hY=hairY(aa), eD=0., eK=1.;
  if(part<8.5||part>20.5&&part<22.5){ float st=mod(vPC.w,100.), s, l=0., root=1., dep=1.; // s across, l along the strands (metres-ish), root 0..1 along
    if(part<6.5){ bool comb=st<2.5||st==5.||st>9.5; float front=atan(o.x,max(o.y-1.655,.005))*.085; s=comb?mix(a*.080,front,smoothstep(1.690,1.735,o.y)):a*.080; l=o.y+(comb?-o.z:0.); root=smoothstep(-.002,.045,o.y-hY); eD=lineDist(aa,a,o.y); dep=mix(.80,1.,smoothstep(0.,.016,eD)); }
    else if(part<7.5){ s=a*.085; l=o.y; root=smoothstep(1.79,1.70,o.y); dep=mix(.50,1.,smoothstep(1.40,1.70,o.y))*(gl_FrontFacing?1.:.40); }
    else if(part<8.5){ s=vC.z*.13; l=vC.w*.35; root=smoothstep(.0,.25,vC.w); dep=.9; }
    else if(part<21.5){ if(!gl_FrontFacing) N=-N; s=vC.z*.016+vC.y*3.; l=vC.w*.03; root=.5+.5*vC.w; dep=.75+.25*vC.w; }
    else { s=vC.z*.30+vC.y; l=o.y; root=1.; dep=.95; }
    bool curl=st>2.5&&st<4.5; if(st==7.) s+=.004*sin(l*55.); 
    float F=620., n0=vn2(vec2(s*150.,l*9.)), n1=VB(vec2(s*F,l*(26.))), n2=VB(vec2(s*F*2.7,l*40.+7.)), fq=smoothstep(1.3,.35,fwidth(s)*F*1.6), sn=mix(.5,n1*.62+n2*.38,max(near,.25)*fq);
    if(curl){ vec2 q=vec2(s,l)*265.; q+=vec2(VB(q*.9+3.),VB(q*.9+17.))*1.5; float r1=abs(2.*VA(q)-1.), r2=abs(2.*VB(q*2.3+5.)-1.);
      #if LOD>1
      r1=.5; r2=.5;
      #elif LOD>0
      r2=.5;
      #endif
      sn=mix(.55,.22+smoothstep(.0,.6,r1)*.38+smoothstep(.0,.6,r2)*.30,max(near,.35)); n0=mix(n0,.5,.5); }
    #ifndef NOCUT
    if(part<6.5&&(st!=8.||aa<1.1)){ // front hair that falls over the line ends in tufts of different length, everything else thins out into the painted scalp
      float fw=(st==1.||st==8.?1.:st==3.||st==4.?.55:0.)*smoothstep(1.15,.80,aa), sl=s+(o.y-hY)*(vn2(vec2(s*95.,3.))-.5)*1.3; float c1=vn2(vec2(sl*105.+7.,1.)), c2=vn2(vec2(sl*330.,2.)), c3=vn2(vec2(sl*1150.,l*60.));
      float cut=fw*(.0030+.0135*c1*c1+.0075*c2*(.4+.6*c1))+(c3-.45)*mix(.0045,.0035,fw)*near; if(eD<cut-.0008) discard; eK=mix(smoothstep(-.001,.0105,eD+(c3-.5)*.008+(c2-.5)*.005),1.,fw*.75); }
    else if(part<7.5){ float cut=st==8.?1.5350+.030*fract(hsh(vR,40.)*13.):mix(1.345,1.455,pow(fract(hsh(vR,40.)*13.),2.)); float t1=vn2(vec2(s*130.+3.,2.)), t2=vn2(vec2(s*420.+o.y*9.,5.)), up=(o.y-cut)/(st==8.?.055:.11); if(o.y<cut+(st==8.?.014:.035)*t1*t1+.040*t2*vn2(vec2(s*1100.,5.))||up<1.&&abs(vn2(vec2(s*240.+o.y*7.,9.))-.5)<.045*(1.-up)*(1.-up)*near||vC.y>.985-.10*vn2(vec2(l*30.,s*40.))*n1&&o.y<1.72) discard; }
    else if(part>20.5&&part<21.5){ if(abs(vC.z-.5)>.48-.25*n1*vC.w||aa<1.2&&o.z>0.&&o.y-hY<.026) discard; }
    else if(part>21.5){ if(vC.w>.92+.08*n1) discard; }
    #endif
    vec3 dy=vPC.rgb; bool dyed=vPC.w>50.; vec3 c=hair; if(dyed) c=mix(hair*.7,dy,smoothstep(.10,.55,root+(n0-.5)*.3)); else if(f>.5&&vPB.w>.72) c=mix(hair,hair*1.9+vec3(.05,.03,.012),(part<6.5||part>20.5&&part<21.5?.3:smoothstep(1.66,1.45,o.y))*.75);
    al=c*(.42+.62*sn+.42*n0)*mix(part<6.5?.72:.55,1.,root); if(part<6.5&&eK<1.) al=mix(vPA.rgb*.62+hair*.18,al,mix(.30,1.,eK)); 
    if(part>7.5&&part<8.5){ if(st>9.5&&st<19.5){ float w=vC.w*8.6+abs(fract(vC.z*2.+.25)-.5)*1.5, z=fract(w); al*=mix(.30,1.15,smoothstep(.0,.30,min(z,1.-z))); ao*=mix(.6,1.,smoothstep(0.,.25,min(z,1.-z))); if(vC.w>.88&&vC.w<.905) al=vec3(.5,.06,.22); } else if(st<9.5&&vC.w<.055) al=fract(vR.x*31.)<.5?vec3(.02):vec3(.55,.10,.25); }
    #ifndef NOCUT
    { vec3 dx=dFdx(vP),dy2=dFdy(vP),r1=cross(dy2,N),r2=cross(N,dx); float det=dot(dx,r1), hv=sn+.8*n0; vec3 g=sign(det)*(dFdx(hv)*r1+dFdy(hv)*r2); N=normalize(abs(det)*N-g*(curl?.00024:.00050)*near); }
    #endif
    N=normalize(N+vec3(0.,1.,0.)*(n0-.5)*.55); gl=curl?.26:.46; sheen=.55; ao=dep*mix(.62,1.,sn); if(part<6.5) sheen*=eK; if(hd>3.5) ao*=mix(.45,1.,smoothstep(1.722,1.695,o.y)); }
  else if(part<11.5){ float hk=hsh(vR,20.); vec3 c=hatCol(vR);
    #ifdef AVATAR
    c=vec3(.015);
    #endif
    al=c; gl=.10; cloth=.35; sheen=.5; bool bucket=hd>4.5&&hd<5.5;
    if(hd<3.5){ vec2 q=vec2(a*11.,(o.y-1.70)*140.); float pt=smoothstep(.30,.22,length(fract(q)-.5)); c=hk<.5?vec3(.33,.025,.022):vec3(.02,.05,.16); al=mix(c,vec3(.6),pt*.8); ao=.9; }
    else if(part<9.5&&!bucket){ float sm=abs(fract(a*.9549+.5)-.5)*.105; al*=1.-.40*smoothstep(.0022,.0008,sm)*step(o.y,1.790); al=mix(al,al*1.6+.01,smoothstep(.0014,.0006,abs(sm-.0032))*step(.5,fract(o.y*260.))*.5*near); vec2 e=vec2(o.x/.062,(o.y-1.7560)/.046)+.5; float bk=step(fract(hsh(vR,59.)*17.),.30); if(o.z>.03&&abs(e.x-.5)<.49&&abs(e.y-.5)<.49&&bk<.5) al=mix(al,c.r>.2&&c.g>.2?vec3(.02):vec3(.62),texture2D(tA,vec2((3.+e.x)*.25,e.y)).r); if(length(vec2(o.x,o.z+.010))<.0065) al=c*.7;
      if(bk>.5&&o.z>.0){ vec2 g=vec2(o.x/.030,(o.y-1.7225)/.024); if(length(g)<1.&&g.y>-.1){ al=hair*.7; if(g.y<.22) al=c*.8; } } ao=mix(.7,1.,smoothstep(1.700,1.722,o.y)); }
    else if(part<10.5){ if(part>9.5){ al*=.92; float r=fract(vC.w*7.); al*=1.-.22*smoothstep(.12,.0,abs(r-.5))*near; if(N.y<-.2) al*=.55; } else { al*=1.-.3*smoothstep(.0016,.0005,abs(o.y-1.770)); } }
    else { al*=1.-.25*smoothstep(.10,.0,abs(fract(vC.w*11.)-.5))*near; if(vC.w>.55) al*=.6; }
    if(bucket&&hk>.45){ float m=vn2(o.xy*36.+o.z*27.+vR.x*9.), m2=vn2(o.zy*42.+o.x*31.+4.); vec3 k1=hk<.62?vec3(.42,.05,.20):hk<.75?vec3(.05,.22,.30):vec3(.10,.115,.055), k2=hk<.62?vec3(.10,.03,.26):hk<.75?vec3(.38,.36,.10):vec3(.030,.034,.020); al=mix(mix(c,k1,smoothstep(.48,.54,m)),k2,smoothstep(.60,.66,m2))*(part>10.5&&vC.w>.55?.6:1.); } }
  else { float k=fract(hsh(vR,8.)*61.); al=vec3(.010); gl=.95; sheen=.3; if(vC.y>.5||abs(vC.w)>.80&&near>.3){ al=k<.6?vec3(.012):k<.8?vec3(.55):vec3(.45,.04,.20); gl=.6; }
    else { float fr=pow(1.-max(dot(N,V),0.),2.5); vec3 R=reflect(-V,N); vec3 tint=k<.45?vec3(.5):k<.7?vec3(.9,.45,.10):vec3(.25,.45,1.); float bar=smoothstep(.02,.12,R.y)*smoothstep(.55,.20,R.y); em=(mix(uColA,uColB,smoothstep(-.25,.25,R.x))*bar*(.35+.65*uKick)*uEnergy*.55+vec3(.25,.30,.38)*smoothstep(-.1,.7,R.y)*(.06+.8*uDawn+.10*uEnergy))*tint*(.25+fr); } }
}
void headBase(inout float part, vec3 o, vec3 V, vec3 hair, float hd, float f, float D, inout vec3 N, inout vec3 al, inout vec3 em, inout float gl, inout float sheen, inout float ao, inout float cloth, inout bool isSkin){ gPart=part;
  if(part>16.5&&part<17.5&&!gl_FrontFacing&&o.y<1.598){ al=vec3(.10,.016,.014); gl=.3; sheen=0.; ao=.4; return; } // inside of the cheeks, seen through the open mouth
  if(part<5.5||part>15.5&&part<17.5){ part=5.; isSkin=true; return; }
  if(part>17.5&&part<18.5){ vec3 d=vec3(vC.yz,0.); d.z=sqrt(max(0.,1.-dot(d,d))); float g; al=eyeCol(d,vC.w,vR,N,V,g,em); gl=g; sheen=.2; float ct=clamp((abs(o.x)-.0166)/.0308,0.,1.), up=1.6706+.0024*ct+.0076*pow(max(sin(3.14159*pow(ct,.88)),0.),.72), lo=1.6706+.0024*ct-.0050*pow(max(sin(3.14159*pow(ct,1.18)),0.),.85); float bl=vFace.w; up=mix(up,lo,bl*.80); ao=mix(.30,1.,smoothstep(.0002,.0050,up-o.y))*mix(.65,1.,smoothstep(.0,.0022,o.y-lo))*mix(.72,1.,smoothstep(.0,.16,ct)*smoothstep(1.,.86,ct)); em*=ao; al=mix(al,vec3(.42,.16,.13),smoothstep(.13,.02,ct)*.8); }
  else if(part>18.5&&part<19.5){ al=vec3(.60,.56,.49)*mix(.04,1.,smoothstep(.80,.40,abs(vC.z-.5)*2.))*(gl_FrontFacing?1.:.15); float th=abs(fract(vC.z*9.+.5)-.5); al*=1.-.45*smoothstep(.08,.0,th); if(vC.w>.80) al=mix(al,vec3(.34,.09,.08),smoothstep(.72,.80,vC.w+.06*th)); gl=.85; sheen=.1; ao=.35+.45*vFace.x+.3*max(vFace.y,0.); }
  else if(part>23.5&&part<24.5){ al=vec3(.20,.035,.030)*mix(.10,1.,smoothstep(.030,.084,vC.z)); gl=.35; sheen=0.; ao=.5; }
  else if(part>24.5&&part<25.5){ al=vec3(.40,.115,.105)*mix(.35,1.,smoothstep(-.6,.6,vC.w))*(1.-.25*smoothstep(.12,.0,abs(vC.z))); gl=.75; sheen=0.; ao=.35+.45*vFace.x; }
  #ifndef NOCUT
  else if(part>19.5&&part<20.5){ float u=vC.z*24.+vC.w*1.5, w=.42+.5*vn2(vec2(u,3.))-.9*abs(fract(u)-.5); if(vC.w>w*mix(.55,1.,f)*smoothstep(0.,.25,vC.z)*smoothstep(1.02,.93,vC.z)) discard; al=vec3(.006); gl=.2; sheen=.1; }
  #else
  else if(part>19.5&&part<20.5){ al=vec3(.006); gl=.2; sheen=.1; }
  #endif
  else hairBase(part,o,V,hair,hd,f,D,N,al,em,gl,sheen,ao,cloth);
}
void headSkin(vec3 o, vec3 V, vec3 skin, vec3 hair, float hd, float f, float sd, float D, inout vec3 N, inout vec3 al, inout vec3 em, inout float gl, inout float ao){ float ax=abs(o.x), y=o.y, fr=smoothstep(.030,.055,o.z), tone=hsh(vR,11.), light=smoothstep(.10,.36,skin.r); vec2 q=vec2(ax,y);
  float near=smoothstep(7.,1.5,D);
  if(gPart>15.5&&gPart<16.5){ al*=mix(vec3(1.10,.86,.82),vec3(1.05,.95,.93),1.-light)*mix(.55,1.,vC.w); ao=mix(.35,1.,vC.w); if(hd<4.5&&f>.5||hsh(vR,59.)<.2){ if(length(vec2(y-1.6255,o.z+.0045))<.0030&&vC.z>.5){ al=vec3(.55,.50,.42); gl=1.; } } return; }
  vec3 al0=al; float gl0=gl; bool cheap=gPart<5.5; ao=vC.w>.01&&o.y>1.47?mix(1.,vC.w,.8):1.;
  // colour zones: blood in nose, cheeks, ears and chin, cooler jaw, paler forehead
  float cheek=hbell(q-vec2(.043,1.638),vec2(.017,.015))*fr, nose=hbell(vec2(o.x,y-1.630),vec2(.014,.010))*smoothstep(.080,.098,o.z); al*=mix(vec3(1.),mix(vec3(1.10,.94,.90),vec3(1.12,.86,.82),light),min(1.,cheek*(.18+.30*f)+nose*.45+.4*hbell(q-vec2(0.,1.570),vec2(.016,.010))*fr));
  al*=mix(vec3(1.),vec3(1.03,1.02,.97),smoothstep(1.695,1.73,y)*fr); al*=1.-.06*light*hbell(q-vec2(.030,1.6585),vec2(.013,.0045))*fr*vec3(.6,1.,.8); // under the eyes
  float m1=VB(vec2(atan(o.x,o.z+.02)*44.,y*520.)), m2=VA(vec2(atan(o.x,o.z)*9.,y*70.)); al*=1.+(.10*(m2-.5)+.06*(m1-.5)*near); gl=.29+.05*light+.10*m1+.16*hbell(vec2(o.x,y-1.635),vec2(.016,.030))*fr+.10*smoothstep(1.69,1.73,y);
  #if LOD<1
  if(near>0.){ vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(m1)*r1+dFdy(m1)*r2); N=normalize(abs(det)*N-g*.00006*near); }
  #endif
  #if LOD<2
  if(light>.55&&hsh(vR,22.)<.26){ vec2 c=o.xy*vec2(430.,410.)+vR.xy*50., i=floor(c), j=fract(c)-.5; float h=h21(i); float fk=smoothstep(.36,.12,length(j-(vec2(h21(i+7.),h21(i+3.))-.5)*.5))*step(.52,h)*(hbell(q-vec2(.032,1.640),vec2(.026,.016))+.35*fr*smoothstep(1.60,1.70,y)); al*=1.-vec3(.22,.38,.45)*fk*fr*near*(.35+.65*h21(i+11.)); }
  #endif
  // scalp under the hair
  float a0=atan(o.x,o.z+.010), a=abs(a0), hy=hairY(a), hD=lineDist(a,a0,y), hs=VA(vec2(a0*85.+(y-hy)*170.*(VB(vec2(a0*8.,5.))-.5),y*130.)), hs2=VB(vec2(a0*31.,y*520.)); hs=mix(.5,mix(hs,hs2,smoothstep(1.0,1.2,a)*.6),max(near,.3)); float sc=smoothstep(-.0030,.0130,hD+(hs-.5)*.0110);
  bool bald=hd<.5&&hsh(vR,40.)<.38; float cov=hd<.5?(bald?.16:.80):.92; if(bald) gl=mix(gl,.55,sc); else gl=mix(gl,.24,sc); vec3 hc=hd<.5?hair:mix(hair,vPC.rgb,.85*smoothstep(.004,.03,y-hy))*.75; al=mix(al,hc*(.70+.6*hs)+skin*.06,sc*cov);
  if(hd>.5&&y>1.66){ float st=mod(vPC.w,100.), fw=(st==1.||st==8.&&fract(hsh(vR,40.)*29.)>.45?1.:st==3.||st==4.?.7:0.)*smoothstep(1.1,.7,a); ao*=1.-(.18+.27*fw)*smoothstep(-.012-.016*fw,.002,y-hy)*smoothstep(.02,.004,y-hy); } // soft contact shadow of the fringe
  if(cheap&&vC.z<5.&&hd>.5){ float st=mod(vPC.w,100.); if(st>5.5&&st<8.5) al=mix(al,hair*.8,smoothstep(.95,1.05,a)*step(1.50,y)); if(vPC.w>50.) al=mix(al,vPC.rgb*.8,step(hy,y)); if(hd>3.5&&y>1.716) al=hatCol(vR); } // far figures have no hair or hat of their own
  // beard: stubble, short beard, goatee, moustache
  float bt=hsh(vR,56.5); if(f<.5&&bt<.62){ float az=abs(atan(o.x,o.z+.010)), jaw=smoothstep(1.515,1.550,y+max(o.z,0.)*.25)*smoothstep(1.66,1.36,az), lipc=smoothstep(.85,1.15,length((q-vec2(0.,1.5985))/vec2(.0275,.0120))); float line=1.6010+.056*pow(smoothstep(.50,1.42,az),1.5)+.0045*(VB(vec2(az*60.,3.))-.5), chk=max(smoothstep(.0045,-.0045,y-line),smoothstep(.0320,.0260,ax+max(0.,y-1.606)*.9)), nostr=smoothstep(1.6205,1.6165,y); float msk=jaw*lipc*chk*nostr;
    float k=.30; if(bt<.16) k=.42; else if(bt<.32){ msk*=1.; k=.86; } else if(bt<.42){ msk*=smoothstep(.034,.029,ax)*(1.-.75*hbell(vec2(o.x,y-1.586),vec2(.03,.0025))*0.); k=.84; } else if(bt<.47){ msk*=step(1.600,y)*smoothstep(.034,.029,ax); k=.86; } float s=VA(vec2(atan(o.x,o.z+.02)*76.+y*40.,y*230.-o.z*60.))*.6+VB(vec2(atan(o.x,o.z+.02)*170.,y*330.))*.4; if(near<.05) s=.5; al=mix(al,hair*(.50+.9*s)+skin*.03,min(1.,msk*k*(.72+.6*(s-.35)*near+.2))); if(k>.8) gl=mix(gl,.25,msk); }
  { float w=smoothstep(1.560,1.605,y+max(o.z,0.)*.8); al=mix(al0,al,w); gl=mix(gl0,gl,w); ao=mix(1.,ao,w); } // the neck piece looks like the torso
  if(fr<=0.) return;
  // brows: single hairs, direction turns from up at the nose to outward
  { float u=(q.x-.0135)/.0375, bw=mix(1.,.74,f)*mix(.75,1.25,fract(hsh(vR,57.)*3.)), arch=mix(.0032,.0048,f), yc=1.6905+arch*(1.-pow(abs((u-.62)/.62),2.))-.0035*smoothstep(.7,1.,u); float w=mix(.0048,.0040,f)*bw*smoothstep(-.02,.12,u)*mix(1.,.35,smoothstep(.45,1.,u))+1e-5; float d=abs(y-yc); float st=VA(vec2(q.x*mix(760.,420.,u)-(y-yc)*mix(260.,900.,u),y*mix(200.,420.,u))); float e=smoothstep(w,w*.15,d+(st-.45)*.0016*near)*step(u,1.02)*step(-.02,u); al=mix(al,min(hair*.75,vec3(.10,.065,.04)+hair*.18)*(.7+.5*st),clamp(e,0.,1.)*(mix(.80,.50,f)+mix(.30,.24,f)*st)*fr); }
  // lips
  { float yl=1.6000+.0002*0., up=1.6000+(.0092+.0012*hbell(q.x-.0070,.0045)-.0009*hbell(q.x,.0030))*sqrt(max(0.,1.-pow(q.x/.0250,1.8))), lo=1.6000-.0118*pow(max(0.,1.-pow(q.x/.0246,2.)),.75); float in1=smoothstep(.0007,-.0007,y-up)*smoothstep(-.0007,.0007,y-lo)*step(q.x,.0252)*fr; float lk=hsh(vR,26.); vec3 lip=skin*mix(mix(vec3(.96,.80,.77),vec3(.92,.68,.64),light),mix(vec3(.92,.68,.64),vec3(.90,.52,.50),light),f); if(f>.5&&lk>.50) lip=lk<.72?skin*vec3(.88,.42,.44):lk<.83?mix(skin,vec3(.42,.12,.15),.6):lk<.91?vec3(.33,.022,.035):lk<.955?vec3(.15,.014,.038):lk<.98?vec3(.035,.012,.022):vec3(.42,.10,.20);
    float cr=VB(vec2(o.x*900.,y*120.)); al=mix(al,lip*(.88+.24*cr),in1*mix(.75,.95,f)); gl=mix(gl,.50+.22*f*step(.4,lk),in1); al*=1.-.55*hbell(vec2(max(0.,q.x-.022),y-1.6000),vec2(.0045,.0012))*fr;
    if(cheap){ float op=vFace.x, hh=.0009+.0032*op; vec2 e=vec2(q.x/.0225,(y-1.6000)/hh); float mo=smoothstep(1.12,.85,length(e)); vec3 inn=mix(vec3(.10,.018,.016),vec3(.50,.47,.42),step(.15,e.y)*step(.12,op)); al=mix(al,inn*mix(.3,1.,smoothstep(.0,.2,op)),mo*fr); gl=mix(gl,.3,mo); } }
  gl*=1.-.6*hbell(vec2(q.x,y-1.6135),vec2(.011,.0075))*fr;
  al*=1.-.75*smoothstep(1.,.45,ell(vec2(q.x,y),vec2(.0068,1.6200),vec2(.0040,.0030)))*step(y,1.6235); // nostrils
  al*=1.-.22*hbell(ell(q,vec2(.0172,1.6265),vec2(.0022,.0055)),1.)*fr;
  // age: folds and forehead lines on some
  #if LOD<2
  { float age=smoothstep(.62,1.,hsh(vR,45.5)); al*=1.-.24*(.25+age)*hbell(q.x-.0215-.55*(1.622-y),.0022)*smoothstep(1.598,1.606,y)*smoothstep(1.626,1.616,y)*fr*(1.+max(vFace.y,0.)); al*=1.-.16*age*fr*hbell(fract(y*105.)-.5,.12)*smoothstep(1.704,1.71,y)*smoothstep(1.738,1.728,y)*smoothstep(.05,.03,ax); }
  #endif
  // eyes: lid crease, liner, shadow; the cheap heads get the whole eye painted
  float ct=clamp((ax-.0166)/.0308,0.,1.), cy=1.6706+.0024*ct, upo=.0076*pow(max(sin(3.14159*pow(ct,.88)),0.),.72), loo=.0050*pow(max(sin(3.14159*pow(ct,1.18)),0.),.85); float inx=step(.0160,ax)*step(ax,.0480);
  float mk=f*hsh(vR,24.); { float lidA=hbell(vec2(ax-.0325,y-1.6800),vec2(.0150,.0060))*fr; if(mk>.45){ vec3 sh=mk<.70?skin*vec3(.55,.42,.42):mk<.80?vec3(.16,.035,.10):mk<.88?vec3(.02,.09,.16):mk<.94?vec3(.10,.03,.20):vec3(.025); al=mix(al,sh,lidA*.62); } al*=1.-.30*hbell(y-(cy+upo+.0042),.0011)*smoothstep(.0,.15,ct)*smoothstep(1.05,.9,ct)*inx*fr;
    float wing=f*step(.40,mk)*hbell(y-(cy+.0010+(ax-.0445)*.55),.0010)*step(.0440,ax)*step(ax,.0510); al=mix(al,vec3(.008),wing*.85*fr); }
  if(gPart<5.5||vC.z>5.){ float bl=clamp(vFace.w,0.,1.), sm=max(vFace.y,0.), u2=cy+mix(upo,-loo,min(1.,bl*.80+.08*sm)), l2=cy-loo*(1.-.2*bl-.3*sm); float aa=.0006+fwidth(y)*.7, eye=smoothstep(-aa,aa,u2-y)*smoothstep(-aa,aa,y-l2)*step(.0168,ax)*step(ax,.0472)*fr*step(bl,.96);
    if(eye>0.){ vec3 d=vec3((ax-.0315)*sd,y-1.672,0.)/.0170; d.z=sqrt(max(.02,1.-dot(d,d))); float g; vec3 e2=vec3(0.), Ne=N; vec3 c=eyeCol(d,sd,vR,Ne,V,g,e2); c*=mix(.35,1.,smoothstep(.0,.0042,u2-y))*mix(.55,1.,smoothstep(.0,.16,ct)*smoothstep(1.,.86,ct)); al=mix(al,c,eye); gl=mix(gl,1.,eye); em+=e2*eye; }
    al=mix(al,vec3(.010,.007,.006),hbell(y-u2-.0004,mix(.0009,.0014,f)+.4*fwidth(y))*inx*smoothstep(.0,.2,ct)*fr*.92); }
  else { float up=cy+upo; al=mix(al,vec3(.012,.008,.007),smoothstep(.0016,.0002,y-up)*step(up-.004,y)*smoothstep(.05,.3,ct)*inx*fr*mix(.45,.9,f)); al=mix(al,al*vec3(1.05,.72,.68),smoothstep(.0014,.0,cy-loo-y)*step(y,cy)*inx*fr*.7); }
  // festival looks: glitter on the cheekbones, neon paint
  #if LOD<2
  float fx=hsh(vR,58.); if(fx<.16+.14*f){ float zone=hbell(vec2(ax-.043,y-1.6545-.35*(ax-.043)),vec2(.013,.0055))*fr; if(fx<.13+.10*f){ vec2 c=vec2(o.x,y)*620.; vec2 i=floor(c); float h=h21(i+vR.xy*9.), tw=pow(.5+.5*sin(h*60.+dot(V,vec3(31.,17.,23.))*3.+uTime*1.3),6.); float s=step(.45,h)*smoothstep(.42,.22,length(fract(c)-.5-(vec2(h21(i+5.),h21(i+9.))-.5)*.7)/(.55+.6*h21(i+2.)))*smoothstep(.15,.6,zone*(.6+.7*h21(i+3.))); vec3 gc=mix(vec3(.75,.62,.35),fract(fx*31.)<.5?vec3(.70,.35,.65):vec3(.35,.60,.75),fract(fx*57.)); al=mix(al,gc,s*.85); em+=gc*s*tw*(uColA+uColB+.25)*.55*(.15+uEnergy); gl=mix(gl,.95,s); }
    else { float v=fract(fx*97.), ln1; if(v<.5) ln1=smoothstep(.0021,.0014,abs(y-1.6555+.10*(ax-.03)))*step(.022,ax)*step(ax,.050)+smoothstep(.0021,.0014,abs(y-1.6490+.10*(ax-.03)))*step(.026,ax)*step(ax,.047); else { vec2 c=vec2((ax-.018)/.0062,(y-1.6520-.25*(ax-.018))/.0062); ln1=smoothstep(.34,.26,length(vec2(fract(c.x)-.5,c.y)))*step(0.,c.x)*step(c.x,5.); } vec3 nc=fract(fx*211.)<.33?vec3(.10,.95,.25):fract(fx*211.)<.66?vec3(1.,.12,.50):vec3(.10,.60,1.); ln1*=fr*(.8+.2*m1); al=mix(al,nc*.75,clamp(ln1,0.,1.)*.95); em+=nc*clamp(ln1,0.,1.)*(.05+.30*uEnergy)*(1.-uDawn); } }
  #endif
}
`;
