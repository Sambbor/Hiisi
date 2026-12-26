// Body surface of the festival people (used by people.js). The body is ONE distance field (tables + muscles, smooth union); torso, arms and legs are lofts that
// are projected on that same surface and share the same bone weight field, so where two lofts overlap they coincide in every pose and no seam can show.
//  buildBody(B, H)  adds torso, arms, legs, hands, shoes and small garment parts to the mesh builder
// Per vertex (ex): n normal, f [dx,dy,dz to the female surface, fat thickness], g normal delta female, k cloth normal; aC = part, cloth distance (men), cloth distance (women), ao
import { PT, table, ss, g2 } from './people-lib.js';
const { sin, cos, abs, min, max, pow, sqrt, PI, hypot, sign, tan, cbrt } = Math;
const mix = (a, b, t) => a+(b-a)*t, clamp = (x, a, b) => min(b, max(a, x));
const smin = (a, b, k) => { const h = max(k-abs(a-b), 0)/k; return min(a, b) - h*h*k*.25; };
const capsule = (x, y, z, a, b, ra, rb) => { const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], px = x-a[0], py = y-a[1], pz = z-a[2], t = clamp((px*ux+py*uy+pz*uz)/(ux*ux+uy*uy+uz*uz), 0, 1); return hypot(px-ux*t, py-uy*t, pz-uz*t) - (ra+(rb-ra)*t); };
const ell = (x, y, z, c, r) => { const a = (x-c[0])/r[0], b = (y-c[1])/r[1], d = (z-c[2])/r[2], k0 = sqrt(a*a+b*b+d*d), e = a/r[0], f = b/r[1], g = d/r[2], k1 = sqrt(e*e+f*f+g*g); return k1 < 1e-6 ? -r[0] : k0*(k0-1)/k1; };
// fast table: resampled once, linear lookup. rows [y, cx, cz, half width, front, back]
const fast = (T, n = 96) => { const f = table(T), y0 = T[0][0], y1 = T[T.length-1][0], a = Array.from({ length:n+1 }, (_, i) => f(y0+(y1-y0)*i/n)); return y => { const u = clamp((y-y0)/(y1-y0), 0, 1)*n, i = min(n-1, u|0), t = u-i, p = a[i], q = a[i+1]; return [y, mix(p[1],q[1],t), mix(p[2],q[2],t), mix(p[3],q[3],t), mix(p[4],q[4],t), mix(p[5],q[5],t)]; }; };
const tube = (T, sq = 0) => { const F = fast(T); return (x, y, z) => { const r = F(y), dx = x-r[1], dz = z-r[2], w = r[3], d = dz > 0 ? r[4] : r[5], a = abs(dx/w), b = abs(dz/d), l = hypot(dx, dz), e2 = sqrt(a*a+b*b), q = sq ? mix(e2, cbrt(a*a*a+b*b*b), sq) : e2; return l < 1e-5 ? -min(w, d) : l - l/q; }; };

// ------------------------------------------------------------------------------------------------ tables: [y, cx, cz, half width, front, back], man | woman
const TORSO = [[[.80,0,0,.150,.098,.118],[.86,0,0,.166,.104,.124],[.91,0,0,.168,.105,.122],[.96,0,0,.161,.102,.106],[1.02,0,0,.150,.099,.091],[1.08,0,.001,.143,.098,.084],[1.14,0,.002,.145,.102,.085],[1.20,0,.003,.152,.108,.092],[1.27,0,.002,.160,.111,.100],[1.33,0,0,.163,.106,.104],[1.38,0,-.002,.160,.096,.102],[1.42,0,-.005,.150,.080,.092],[1.45,0,-.009,.128,.065,.080],[1.48,0,-.011,.080,.053,.066],[1.51,0,-.009,.0575,.049,.058],[1.55,0,-.003,.0560,.050,.056],[1.60,0,.005,.0545,.046,.055],[1.64,0,.008,.054,.044,.055]],
  [[.80,0,0,.156,.096,.120],[.86,0,0,.175,.102,.128],[.91,0,0,.177,.102,.126],[.96,0,0,.163,.097,.106],[1.02,0,0,.140,.090,.084],[1.08,0,.002,.124,.086,.074],[1.14,0,.004,.123,.087,.074],[1.20,0,.004,.130,.090,.081],[1.27,0,.002,.139,.090,.090],[1.33,0,0,.143,.086,.094],[1.38,0,-.002,.145,.082,.093],[1.42,0,-.005,.130,.067,.082],[1.45,0,-.009,.105,.055,.070],[1.48,0,-.011,.069,.045,.057],[1.51,0,-.008,.0485,.041,.049],[1.55,0,-.002,.0465,.042,.047],[1.60,0,.005,.0465,.041,.048],[1.64,0,.008,.047,.040,.049]]];
const ARMT = [[[.780,.225,.010,.0125,.040,.036],[.800,.225,.010,.0150,.0425,.039],[.822,.225,.010,.0168,.0415,.038],[.848,.225,.010,.0195,.0360,.035],[.870,.225,.010,.0225,.0310,.031],[.892,.225,.009,.0245,.0295,.030],[.915,.225,.008,.0265,.0300,.031],[.95,.225,.005,.0310,.0330,.034],[1.00,.225,.002,.0385,.0400,.040],[1.05,.225,.001,.0440,.0455,.044],[1.09,.225,0,.0450,.0465,.044],[1.13,.2245,0,.0420,.0425,.043],[1.16,.223,0,.0425,.0430,.045],[1.21,.220,0,.0440,.0475,.0465],[1.27,.214,.001,.0455,.0520,.0480],[1.33,.207,0,.0465,.0505,.051],[1.39,.201,-.001,.0470,.0505,.052],[1.43,.198,-.002,.0430,.0470,.049]],
  [[.780,.210,.010,.0108,.034,.031],[.800,.210,.010,.0128,.0360,.033],[.822,.210,.010,.0142,.0350,.032],[.848,.210,.010,.0165,.0300,.029],[.870,.210,.010,.0190,.0255,.026],[.892,.210,.009,.0205,.0245,.025],[.915,.210,.008,.0218,.0250,.026],[.95,.210,.005,.0250,.0275,.028],[1.00,.210,.002,.0305,.0325,.032],[1.05,.210,.001,.0345,.0365,.035],[1.09,.2095,0,.0355,.0370,.036],[1.13,.209,0,.0345,.0350,.036],[1.16,.208,0,.0350,.0355,.038],[1.21,.203,0,.0340,.0355,.0365],[1.27,.197,0,.0355,.0378,.0380],[1.33,.190,0,.0365,.0390,.040],[1.39,.185,-.001,.0365,.0390,.041],[1.43,.183,-.002,.0340,.0370,.039]]];
const LEGT = [[[.05,.100,-.012,.034,.036,.041],[.10,.100,-.012,.0355,.037,.043],[.17,.100,-.014,.0405,.041,.049],[.24,.101,-.015,.0500,.046,.062],[.31,.1015,-.014,.0575,.050,.072],[.37,.101,-.009,.0580,.052,.070],[.43,.100,0,.0535,.053,.058],[.47,.0995,.008,.0525,.056,.050],[.50,.099,.010,.0545,.058,.050],[.55,.098,.008,.0610,.063,.058],[.63,.097,.005,.0715,.077,.070],[.72,.096,.003,.0800,.088,.081],[.80,.095,.001,.0850,.093,.091],[.87,.094,-.001,.0830,.090,.096],[.93,.092,-.002,.0730,.078,.088],[.98,.088,-.002,.050,.055,.062]],
  [[.05,.098,-.012,.031,.033,.038],[.10,.098,-.012,.0325,.034,.040],[.17,.098,-.014,.0370,.037,.045],[.24,.099,-.015,.0465,.042,.058],[.31,.0995,-.014,.0535,.046,.067],[.37,.099,-.009,.0540,.048,.064],[.43,.098,0,.0500,.049,.054],[.47,.0975,.008,.0500,.052,.048],[.50,.097,.010,.0525,.055,.049],[.55,.0965,.008,.0605,.061,.058],[.63,.096,.005,.0725,.076,.073],[.72,.096,.003,.0825,.088,.085],[.80,.096,.001,.0890,.093,.096],[.87,.097,-.001,.0880,.089,.101],[.93,.094,-.002,.0780,.077,.091],[.98,.088,-.002,.052,.055,.064]]];
const TEE = [[[.80,0,0,.181,.126,.134],[.84,0,0,.181,.126,.134],[.90,0,0,.180,.126,.134],[.98,0,0,.177,.125,.135],[1.08,0,0,.174,.124,.132],[1.18,0,0,.172,.124,.126],[1.28,0,0,.170,.123,.115],[1.35,0,0,.160,.110,.111],[1.40,0,-.005,.135,.085,.095],[1.45,0,-.01,.09,.05,.07],[1.50,0,-.01,.04,.03,.04]],
  [[.80,0,0,.180,.112,.132],[.84,0,0,.180,.112,.132],[.90,0,0,.179,.112,.134],[.98,0,0,.169,.111,.131],[1.08,0,0,.158,.111,.121],[1.18,0,0,.151,.113,.110],[1.28,0,0,.147,.115,.099],[1.35,0,0,.137,.097,.097],[1.40,0,-.005,.115,.070,.083],[1.45,0,-.01,.075,.045,.06],[1.50,0,-.01,.035,.03,.04]]];
const PANT = [[[.045,.100,-.004,.058,.066,.062],[.09,.100,-.006,.059,.064,.062],[.16,.100,-.010,.060,.061,.064],[.26,.101,-.012,.066,.062,.078],[.36,.101,-.006,.070,.066,.080],[.44,.100,.002,.071,.070,.074],[.50,.099,.006,.074,.075,.072],[.60,.097,.004,.082,.086,.082],[.72,.096,.002,.090,.098,.093],[.82,.095,0,.094,.102,.102],[.90,.092,-.002,.084,.092,.100],[.98,.088,-.002,.055,.060,.066]],
  [[.045,.098,-.004,.055,.063,.060],[.09,.098,-.006,.054,.060,.059],[.16,.098,-.010,.053,.055,.059],[.26,.099,-.012,.058,.055,.070],[.36,.099,-.006,.062,.058,.073],[.44,.098,.002,.063,.062,.067],[.50,.097,.006,.067,.068,.065],[.60,.096,.004,.079,.081,.078],[.72,.096,.002,.090,.095,.092],[.82,.096,0,.096,.100,.104],[.90,.096,-.002,.090,.090,.104],[.98,.088,-.002,.057,.060,.068]]];
const M = [TORSO, ARMT, LEGT, TEE, PANT].map(q => q.map((t, i) => tube(t, i === 1 && q === ARMT ? .1 : q === TORSO ? .35 : .15))), [fT, fA, fL, fTee, fP] = M;

// ------------------------------------------------------------------------------------------------ distance fields (x may be any sign, s = 0 man, 1 woman)
function torso(x, y, z, s) { const ax = abs(x); let d = fT[s](x, y, z);
  if (y > 1.14 && y < 1.66) { const m = s ? .72 : 1;
    d = smin(d, capsule(ax, y, z, [.016,1.522,-.018], [s ? .150 : .168,s ? 1.420 : 1.419,-.010], s ? .017 : .026, s ? .020 : .028), .040);                        // trapezius
    d = smin(d, ell(ax, y, z, [.080,1.335,-.070], [.070,.085,.040*m]), .030);                                                                          // shoulder blades
    d = smin(d, ell(ax, y, z, [s ? .108 : .125,1.265,-.022], [.044,.120,.066*m]), .030);                                                                // lats
    if (s) d = smin(d, ell(ax, y, z, [.066,1.293,.075], [.057,.058,.052]), .022); else d = smin(d, ell(ax, y, z, [.077,1.330,.066], [.078,.056,.050]), .016);  // bust | chest muscle
    d = smin(d, capsule(ax, y, z, [.024,1.463,s ? .036 : .041], [.160,s ? 1.444 : 1.450,.000], s ? .0060 : .0080, .0070), .020);                                                // collar bones
    if (y > 1.45) d = smin(d, capsule(ax, y, z, [.017,1.462,.040], [.050,1.60,-.012], s ? .005 : .008, s ? .007 : .011), .028); }                                          // neck muscle
  if (y < 1.0) d = smin(d, ell(ax, y, z, [.074,.905,-.066], [.084,.080,s ? .073 : .064]), .035);                                                             // seat
  if (z < 0) d += .0075*g2(x, .017)*ss(1.50, 1.42, y)*ss(.90, 1.02, y); else if (y > .98 && y < 1.44) { d += (s ? .0022 : .0032)*g2(x, .010)*ss(1.44, 1.38, y)*ss(1.0, 1.05, y); if (!s) d -= .0030*g2(ax-.036, .024)*(g2(y-1.198, .022)+g2(y-1.143, .021)+g2(y-1.088, .023)); }
  return d; }
function arm(x, y, z, s) { const ax = abs(x); let d = max(fA[s](ax, y, z), y-1.435); if (y < .91) d = smin(d, ell(ax, y, z, s ? [.200,.846,.028] : [.213,.844,.032], s ? [.011,.028,.014] : [.0135,.031,.017]), .012); if (y > 1.30) d = smin(d, ell(ax, y, z, s ? [.184,1.391,-.002] : [.199,1.390,-.002], s ? [.039,.055,.043] : [.050,.066,.056]), .034);
  if (y > 1.17 && y < 1.36) d -= (s ? .002 : .004)*g2(y-1.262, .04)*g2(ax-(s ? .203 : .216), .03)*sign(z)*(z > 0 ? 1 : -.6); return d; }
const upper = (x, y, z, s, own) => { const k = ss(1.335, 1.395, y), t = torso(x, y, z, s), a = arm(x, y, z, s); return own ? smin(a, t+.12*(1-k), .004+(s ? .070 : .046)*k) : smin(t, a+.12*(1-k), .004+(s ? .070 : .046)*k); };
const fTorso = (x, y, z, s) => y < 1.30 ? torso(x, y, z, s) : upper(x, y, z, s, 0), fArm = (x, y, z, s) => y < 1.30 ? arm(x, y, z, s) : upper(x, y, z, s, 1);
const legs = (x, y, z, s) => { const ax = abs(x); let d = fL[s](ax, y, z); if (y < .60 && y > .40 && z > 0) d -= .0045*g2(ax-.099, .026)*g2(y-.497, .026) - .003*g2(ax-.099, .03)*g2(y-.447, .02); if (y > .74) d = smin(max(d, y-.985), max(torso(x, max(y, .80), z, s), .80-y), .035); return d; };
// clothes: hang from the body, with folds
const fold = (x, z) => { const t = Math.atan2(x, z); return t; };
const sleeve = (x, y, z, s) => { const ax = abs(x), t = Math.atan2(z, ax-.215), up = ss(1.34, 1.255, y); return fArm(x, y, z, s) - .0065 - (y > 1.20 ? .0075*up*(y > 1.22 ? 1 : 1) : .0045) - .0045*ss(1.08, .95, y) - .0030*sin(y*96.+1.6*sin(t+1.))*(g2(y-1.14, .07)+.9*g2(y-.95, .05)) - .0028*sin(3*t+1.)*up; };
const pants = (x, y, z, s) => { const ax = abs(x), t = Math.atan2(ax-.098, z+.002); let d = min(smin(max(fP[s](ax, y, z), y-.99), max(torso(x, max(y, .80), z, s), .80-y)-.006, .04), legs(x, y, z, s)-.007);
  d -= .0050*sin(y*88.+1.5*sin(t*1.+.7))*(1.1*ss(.24, .09, y)+.65*g2(y-.47, .075)) + .0030*sin(4.*t+y*9.)*ss(.30, .55, y)*ss(.86, .7, y); if (y > .72) d -= .0040*sin((y*.8+ax*1.2)*70.)*g2(y-.83, .06)*g2(ax-.07, .06)*(z > 0 ? 1 : .5); return d; };
const shirt = (x, y, z, s) => { const b = fTorso(x, y, z, s)-.0065, t = fold(x, z), ax = abs(x); let d = smin(b, max(fTee[s](x, y, z), y-1.44)+.03*ss(1.33, 1.41, y)*ss(.09, .14, ax), .03);
  if (y < 1.30) d -= (.0055*sin(5*t+1.3+1.1*sin(2*t+.6))+.003*sin(9*t+y*14.))*ss(1.16, .85, y);                                                      // hanging folds towards the hem
  d -= .0042*sin(y*84.+2.2*sin(t*2.+1.)+ax*16.)*g2(y-1.06, .085);                                                                                          // soft bunching at the waist
  d -= .0040*sin((y+ax*1.05)*92.)*g2(ax-.125, .05)*g2(y-1.29, .07);                                                                                        // drag lines to the armpit
  if (y < 1.03) d = min(d, pants(x, y, z, s)-.008); return d; };
// extra thickness of a heavy build (metres along the normal at fat = 1)
function fatT(x, y, z, arm) { const f = z > 0 ? 1 : 0, up = .010*ss(1.32, 1.42, y)*ss(1.62, 1.5, y), k = arm ? ss(1.33, 1.41, y) : 1; if (y < .97 && arm) return 0;
  return k*(.050*g2(y-1.055, .135)*(.45+.55*clamp(z*9, -.12, 1)) + .020*g2(y-1.28, .07)*(f ? 1 : .8) + up + (.013*ss(.45, .75, y)*(z < -.05 && y > .78 ? .55 : 1)+.004)*ss(1.02, .90, y)); }

// ------------------------------------------------------------------------------------------------ sampling
function root(f, o, d, s, r1, r0 = 0) { let a = r0, b = r1, fa = f(o[0]+d[0]*a, o[1]+d[1]*a, o[2]+d[2]*a, s), fb = f(o[0]+d[0]*b, o[1]+d[1]*b, o[2]+d[2]*b, s); if (fb <= 0) return b; if (fa >= 0) return a;
  for (let i = 0, side = 0; i < 9; i++) { let m = (a*fb-b*fa)/(fb-fa); const fm = f(o[0]+d[0]*m, o[1]+d[1]*m, o[2]+d[2]*m, s); if (abs(fm) < 1e-5) return m; if (fm > 0) { b = m; fb = fm; if (side === 1) fa *= .5; side = 1; } else { a = m; fa = fm; if (side === -1) fb *= .5; side = -1; } } return (a*fb-b*fa)/(fb-fa); }
function grad(f, p, s, e = .004) { const [x, y, z] = p; e += .006*g2(abs(x)-.155, .04)*g2(y-1.42, .07); const a = f(x+e, y-e, z-e, s), b = f(x-e, y-e, z+e, s), c = f(x-e, y+e, z-e, s), d = f(x+e, y+e, z+e, s), n = [a-b-c+d, -a-b+c+d, -a+b-c+d], l = hypot(...n) || 1; return n.map(v => v/l); }
const at = (o, d, r) => [o[0]+d[0]*r, o[1]+d[1]*r, o[2]+d[2]*r];
// one surface point for both sexes: skin f, cloth c; ray from o along d (woman may use her own origin), lim(d) = largest radius
function point(f, c, o, d, lim, of = o, e = .004, lc = lim+.09) { const r = root(f, o, d, 0, lim), p = at(o, d, r), n = grad(f, p, 0, e), rf = root(f, of, d, 1, lim), q = at(of, d, rf), m = grad(f, q, 1, e);
  const hid = r >= lim-1e-4;
  const cm = hid ? .0065 : c ? max(.004, root(c, o, d, 0, lc, r)-r) : 0, cf = rf >= lim-1e-4 ? .0065 : c ? max(.004, root(c, of, d, 1, lc, rf)-rf) : 0, k = c ? grad(c, at(o, d, r+cm), 0, e*1.4) : n;
  return { p, n, k, hid, dm:cm, df:cf, f:[q[0]-p[0], q[1]-p[1], q[2]-p[2], fatT(...p, f === fArm)], g:[m[0]-n[0], m[1]-n[1], m[2]-n[2]] }; }
const joint = (x, y, z, s) => smin(torso(x, y, z, s), arm(x, y, z, s), s ? .074 : .050);
// around the shoulder the woman's point is found along a ray from one fixed centre, whichever loft the point belongs to: same place, same weights, no gap
const CS = [.150,1.405,-.003];
function shoulderF(q, f) { const k = ss(.095, .138, abs(q.p[0]))*ss(1.325, 1.375, q.p[1]); if (k < .001) return q; const c = [CS[0]*sign(q.p[0]), CS[1], CS[2]], v = q.p.map((x, i) => x-c[i]); let F, G = q.g; if (q.hid) F = v.map(x => -.15*x); else {
    const l = hypot(...v), d = v.map(x => x/l), r = min(l*1.1+.004, root(f, c, d, 1, .22)), m = at(c, d, r), n = grad(f, m, 1, .006); F = m.map((x, i) => x-q.p[i]); G = n.map((x, i) => x-q.n[i]); } q.f = [...F.map((x, i) => mix(q.f[i], x, k)), q.f[3]]; q.g = G.map((x, i) => mix(q.g[i], x, k)); q.df = mix(q.df, q.dm, k);
  // one normal for torso and arm: gradient of the common shape at the nearest point of the surface
  const w = ss(1.355, 1.385, q.p[1])*ss(.105, .135, abs(q.p[0])); if (w > .01) { const N = (p, s) => { let u = p.slice(); for (let i = 0; i < 4; i++) { const g = grad(joint, u, s, .008), v = joint(u[0], u[1], u[2], s); u = u.map((x, j) => x-g[j]*v*.9); } return grad(joint, u, s, .012); }, bl = (a, b) => { const v = a.map((x, i) => mix(x, b[i], w)), l = hypot(...v) || 1; return v.map(x => x/l); };
    const n0 = q.n, n = N(q.p, 0), nf = N(q.p.map((x, i) => x+q.f[i]), 1), gf = bl(n0.map((x, i) => x+q.g[i]), nf); q.n = bl(n0, n); q.g = gf.map((x, i) => x-q.n[i]); q.k = bl(q.k, n); if (w > .6) q.hid = false; }
  return q; }
// contact shade of the rest pose
const full = (x, y, z, own) => { const t = y > .74 ? torso(x, y, z, 0) : 1, a = y > .77 ? arm(x, y, z, 0) : 1; const k = ss(1.33, 1.38, y)*ss(.09, .125, abs(x)); return min(t+.03*(own === 1 ? 1 : k), a+.035*(own === 1 ? k : 1), y < 1 ? legs(x, y, z, 0) : 1); };
function occ(p, n, own) { let a = 0; for (const [h, w] of [[.02, .9], [.045, .6], [.09, .35]]) a += w*max(0, h-full(p[0]+n[0]*h, p[1]+n[1]*h, p[2]+n[2]*h, own))/h; return clamp(1-a*.50*(1-.55*g2(p[1]-1.465, .035)*(p[2] > 0 ? 1 : 0)), .3, 1); }

// points of the torso surface round the neck where the distance from the neck axis is e
const hole = (x, z) => hypot(x, z*1.17), holeRow = (A, e) => { const ys = A.map(a => { let lo = 1.41, hi = 1.55; for (let i = 0; i < 9; i++) { const y = (lo+hi)/2, r = root(fTorso, [0,y,-.005], [sin(a),0,cos(a)], 0, .24); if (hole(r*sin(a), r*cos(a)-.005) > e) lo = y; else hi = y; } return (lo+hi)/2; }), N = A.length;
      for (let t = 0; t < (N > 12 ? 3 : 0); t++) { const y = ys.slice(); for (let i = 0; i < N; i++) ys[i] = (y[(i+1)%N]+2*y[i]+y[(i+N-1)%N])/4; }
      return A.map((a, i) => { const o = [0,ys[i],-.005], d = [sin(a),0,cos(a)], p = at(o, d, root(fTorso, o, d, 0, .24)), c = [0,p[1]-hypot(p[0], p[2])*tan(38*PI/180*abs(sin(a))),-.006], v = p.map((x, i) => x-c[i]), l = hypot(...v); return point(fTorso, null, c, v.map(x => x/l), .3, undefined, .008); }); };
export function buildBody(B, H) {
  const { hero, close, closelow, low } = H, lv = hero && !close ? 0 : close ? 1 : H.near ? 2 : closelow ? 3 : 4, pick = (...a) => a[lv]; // 0 hero 1 close 2 near 3 closelow 4 low
  const ring = n => Array.from({ length:n }, (_, i) => i/n*2*PI);
  // rows of points { p, n, k, dm, df, f, g } -> loft; w(p) bone weights
  const loft = (rows, w, part, o = {}) => B.loft(heal(rows).map(r => r.map(q => q.p)), (p, j, k) => w(p), part, 0, { ...o, ex:(j, k) => { const q = k === undefined ? null : rows[j][k]; if (!q) { const r = rows[j], m = r[0], n = r.length, av = key => r.reduce((a, b) => a.map((v, i) => v+b[key][i]/n), m[key].map(() => 0)); return { n:o.capN ? o.capN(j) : av('n'), k:av('k'), f:av('f'), g:av('g'), c:[m.dm, m.df, .6] }; } return { n:q.n, k:q.k, f:q.f, g:q.g, c:[q.dm, q.df, q.ao] }; } });
  // points held back inside the other loft borrow the normals of their visible neighbours, so the last visible triangle shades like the surface
  const heal = rows => { for (let it = 0; it < 2; it++) rows.forEach((r, j) => r.forEach((q, i) => { if (!q.hid) return; const n = r.length, m = [r[(i+1)%n], r[(i+n-1)%n], rows[j-1]?.[i], rows[j+1]?.[i]].filter(o => o && !o.hid); if (!m.length) return; for (const key of ['n','k','g']) { const v = [0,1,2].map(a => m.reduce((s, o) => s+o[key][a], 0)/m.length); q[key] = key === 'g' ? v : v.map(x => x/(hypot(...v)||1)); } q.ao = m.reduce((s, o) => s+o.ao, 0)/m.length; q.heal = 1; })), rows.forEach(r => r.forEach(q => { if (q.heal) { q.hid = false; q.heal = 0; } })); return rows; };
  const T3 = (sd, q) => sd > 0 ? q : { ...q, p:[-q.p[0], q.p[1], q.p[2]], n:[-q.n[0], q.n[1], q.n[2]], k:[-q.k[0], q.k[1], q.k[2]], f:[-q.f[0], q.f[1], q.f[2], q.f[3]], g:[-q.g[0], q.g[1], q.g[2]] };
  const shade = (q, own) => (q.ao = lv > 3 ? 1 : occ(q.p, q.n, own), q);
  const base = x => ss(.149, .207, x);
  // hip field: shared by trousers and everything that hangs over them
  const hipW = (p, leg) => ss(.960, .815, p[1])*(leg ? mix(1, ss(0, .09, abs(p[0])), ss(.74, .83, p[1])) : ss(0, .09, abs(p[0])));
  const torsoW = p => { const [x, y] = p, ax = abs(x); if (y < .96) return [0, x > 0 ? 10 : 13, hipW(p)]; if (ax > .135 && y > 1.33) return [2, x > 0 ? 4 : 7, base(ax)*ss(1.33, 1.41, y)]; if (y < 1.17) return [0, 1, ss(.98, 1.15, y)]; if (y < 1.45) return [1, 2, ss(1.17, 1.32, y)]; return [2, 3, ss(1.47, 1.565, y)]; };

  const XB = lv < 2 ? .152 : .158;
  // --- torso: skin, with the distance to a hanging shirt per vertex. rows [origin y, elevation at the sides]
  { const R = pick([[.832,0],[.837,0],[.875,0],[.912,0],[.948,0],[.985,0],[1.02,0],[1.055,0],[1.09,0],[1.125,0],[1.16,0],[1.195,0],[1.23,0],[1.262,0],[1.29,0],[1.318,0],[1.345,4],[1.368,10],[1.384,18],[1.395,25],[1.403,31],[1.413,37],[1.428,41],[1.447,40],[1.467,31],[1.488,18],[1.512,6],[1.545,0],[1.60,0]],
      [[.832,0],[.837,0],[.885,0],[.930,0],[.970,0],[1.01,0],[1.06,0],[1.11,0],[1.16,0],[1.21,0],[1.255,0],[1.295,0],[1.335,3],[1.368,12],[1.388,22],[1.40,30],[1.416,37],[1.440,40],[1.466,30],[1.494,13],[1.535,0],[1.60,0]],
      [[.835,0],[.90,0],[.985,0],[1.08,0],[1.16,0],[1.235,0],[1.295,0],[1.345,5],[1.395,28],[1.425,40],[1.465,30],[1.51,8],[1.60,0]],
      [[.835,0],[.91,0],[1.01,0],[1.12,0],[1.21,0],[1.29,0],[1.36,8],[1.41,37],[1.465,30],[1.52,4],[1.60,0]], [[.84,0],[.96,0],[1.09,0],[1.21,0],[1.32,2],[1.41,37],[1.497,14],[1.60,0]]);
    const A = ring(pick(22, 18, 12, 12, 8)), e = pick(.004,.005,.007,.008,.010);
    const rows = R.map(([y, el], j) => A.map(a => { const s = sin(a)*1.28, c = cos(a), l = hypot(s, c), v = el*PI/180*abs(sin(a)), d = [s/l*cos(v), sin(v), c/l*cos(v)]; let q = point(fTorso, shirt, [0,y,-.006], d, min(.30, (y > 1.36 ? XB : y > 1.325 ? .157 : y > 1.22 ? .168 : .30)/max(.01, abs(d[0]))), undefined, e);
      if (q.hid && y > 1.36) { const x0 = XB*sign(d[0]), dy = q.p[1]-1.431, dz = q.p[2]+.003, h = hypot(dy, dz); if (h > .004 && dy/h > -.72) { const m = point(fTorso, shirt, [x0,1.431,-.003], [0,dy/h,dz/h], .11, undefined, e); if (!m.hid) q = m; } }
      if (y > 1.33) shoulderF(q, fTorso); // edge towards the arm: on the common surface
      if (lv === 4 && y < 1.0) { q.dm += .012; q.df += .012; }
      if (lv < 2 && j === 0) { q.dm = max(.004, q.dm-.006); q.df = max(.004, q.df-.006); q.p[1] += .010; } return shade(q); }));
    loft(rows, torsoW, PT.TOP, { capA:false, capB:false }); }

  // --- arms: skin down into the palm, sleeve distance per vertex. At 1.25 sits the ledge where a T-shirt sleeve ends (moved down in the shader).
  // Above 1.33 the rings turn round the armpit until they stand across the shoulder axis: a raised arm turns them in their own plane, so the ball keeps its shape. [centre x, centre y, tilt in degrees]
  { const S = [[.212,1.355,8],[.209,1.382,20],[.203,1.402,33],[.194,1.416,47],[.183,1.425,60],[.171,1.430,74],[.158,1.432,87],[.146,1.433,90],[.138,1.434,90],[.120,1.437,90]], sh = (...k) => k.map(i => S[i]);
    const R = pick([.886,.905,.925,.95,.975,1.00,1.025,1.05,1.075,1.10,1.122,1.14,1.158,1.18,1.205,1.23,1.250,1.2505,1.262,1.29,1.32,...sh(0,1,2,3,4,5,6,7,8)],
      [.886,.915,.95,.985,1.02,1.055,1.09,1.118,1.14,1.162,1.195,1.225,1.250,1.2505,1.275,1.315,...sh(0,1,2,3,4,5,6,8)],
      [.886,.985,1.09,1.14,1.19,1.249,1.2505,1.30,...sh(0,3,6,9)], [.886,.985,1.09,1.14,1.19,1.249,1.2505,1.30,...sh(0,3,6,9)], [.886,1.03,1.14,1.249,1.2505,...sh(2,9)]);
    const A = ring(pick(14, 11, 7, 7, 5)), e = pick(.003,.004,.005,.006,.008), ax = [fast(ARMT[0]), fast(ARMT[1])], PV = [.158,1.374];
    for (const [sd, t] of [[1, 4], [-1, 7]]) { const rows = R.map(r => { const bent = !!r.length, y = bent ? r[1] : r, ph = bent ? r[2]*PI/180 : 0, c0 = ax[0](min(y, 1.33)), c1 = ax[1](min(y, 1.33)), o = [bent ? r[0] : c0[1], y, bent ? -.003 : c0[2]], of = [bent ? r[0]-.010*(1-r[2]/90) : c1[1], y, bent ? -.003 : c1[2]];
      return A.map(a => { const u = sin(a), d = [u*cos(ph), u*sin(ph), cos(a)]; let lm = .12; if (y > 1.30 && u < -.01) lm = bent ? max(.030, min(r[2] > 70 ? .058 : 9, hypot(of[0]-PV[0], y-PV[1])))/-u : (of[0]-PV[0])/-u; const q = point(fArm, sleeve, o, d, min(.12, lm), of, e); if (bent) shoulderF(q, fArm); return shade(T3(sd, q), 1); }); });
      loft(rows, p => { const y = p[1]; if (y > 1.25) return [t, 2, 1-mix(1, base(abs(p[0])), ss(1.325, 1.385, y))]; if (y > .96) return [t, t+1, ss(1.192, 1.088, y)]; return [t+1, t+2, ss(.915, .862, y)]; }, PT.ARM, { flip:sd < 0, capA:false, capB:false }); } }

  // --- hips and legs: skin, with the distance to the trousers per vertex. Ledge at .50 for shorts
  { const e = pick(.004,.005,.006,.007,.009);
    { const A = ring(pick(22, 16, 10, 10, 8)), rows = pick([.812,.835,.86,.885,.91,.94,.975,1.00,1.022],[.812,.845,.88,.915,.95,.99,1.02],[.815,.86,.91,.97,1.018],[.815,.87,.93,1.018],[.82,.91,1.015]).map((y, j) => A.map(a => { const s = sin(a)*1.3, c = cos(a), l = hypot(s, c); const q = shade(point(legs, pants, [0,y,-.004], [s/l,0,c/l], .30, undefined, e)); return q; }));
      loft(rows, p => p[1] > .98 ? [0, 1, ss(.98, 1.15, p[1])] : [0, p[0] > 0 ? 10 : 13, hipW(p)], PT.LEG, { capB:false, capN:() => [0,-1,0] }); }
    const R = pick([.050,.054,.075,.10,.13,.16,.20,.245,.29,.335,.375,.41,.44,.465,.487,.5000,.5005,.515,.54,.575,.62,.67,.72,.77,.82,.865,.91,.95],[.050,.054,.085,.125,.17,.225,.285,.34,.39,.43,.465,.4990,.5005,.525,.565,.62,.685,.75,.815,.875,.94],[.050,.12,.24,.35,.44,.4985,.5005,.58,.70,.83,.94],[.050,.12,.24,.35,.44,.4985,.5005,.58,.70,.83,.94],[.050,.27,.4985,.5005,.68,.92]);
    const A = ring(pick(14, 11, 7, 7, 5)), ax = [fast(LEGT[0]), fast(LEGT[1])];
    for (const [sd, t] of [[1, 10], [-1, 13]]) { const rows = R.map((y, j) => { const c0 = ax[0](y), c1 = ax[1](y); return A.map(a => { const d = [sin(a), 0, cos(a)]; const q = T3(sd, shade(point(legs, pants, [c0[1],y,c0[2]], d, d[0] < -.01 ? min(.16, (c1[1]-.003)/-d[0]) : .16, [c1[1],y,c1[2]], e, d[0] < -.01 ? min(.25, (c1[1]-.002)/-d[0]) : .25))); if (lv < 2 && j === 0) { q.dm *= .7; q.df *= .7; q.p[1] += .008; } return q; }); });
      loft(rows, p => p[1] > .74 ? [0, t, hipW(p, 1)] : p[1] > .30 ? [t, t+1, ss(.562, .420, p[1])] : p[1] > .12 ? [t+1, t+1, 0] : [t+1, t+2, .55*ss(.12, .06, p[1])], PT.LEG, { flip:sd < 0, capA:false }); } }

  // --- hood lying on the back and shoulders (front open), drawn up at the neck
  if (lv < 3) { const n = pick(15, 11, 6), m = pick(8, 6, 4), rows = [], A = Array.from({ length:n }, (_, j) => PI-2.35+4.7*j/(n-1)); holeRow(A.concat(A.slice().reverse()), .086).slice(0, n).forEach((q, j) => { const t = j/(n-1), e = pow(sin(t*PI), .7), r = .010+.024*e, nx = sin(A[j]), nz = cos(A[j]), bk = max(0, -nz), o = [q.p[0]+nx*.010, q.p[1]+.006+.008*e, q.p[2]+nz*(.010+.012*bk)];
      rows.push(Array.from({ length:m }, (_, k) => { const b = k/m*2*PI, h = cos(b), v = sin(b), out = max(0, h); return { ...q, p:[o[0]+nx*r*h*1.15, o[1]+r*v-out*(.030*e+.052*bk*e), o[2]+nz*r*h*1.15], n:[nx*h, v, nz*h], k:[nx*h, v, nz*h], dm:.012, df:.012, ao:.55+.45*max(0, min(1, .6*v+.5*h+.3)) }; })); });
    loft(rows, torsoW, PT.HOOD, { flip:true }); }
  // --- drawstrings
  if (lv < 2) for (const sd of [1, -1]) { const n = 4, R = [1.448,1.42,1.38,1.33,1.292,1.286]; loft(R.map((y, j) => { const q = point(fTorso, null, [sd*(.036+.004*j),y,0], [0,0,1], .2, undefined, .01), r = j > 3 ? .0036 : .0025; return ring(n).map(a => ({ ...q, p:[q.p[0]+r*sin(a), y, q.p[2]+r*cos(a)+.014], n:[sin(a),0,cos(a)], k:[sin(a),0,cos(a)], dm:j > 3 ? 1 : 0, ao:1 })); }), torsoW, 32, { flip:true, capB:false, capN:() => [0,-1,0] }); }

  // --- sneakers: sole with a side wall, upper, padded collar
  { const n = pick(14, 13, 8, 8, 5), A = ring(n), S = pick(
      [[0,.041,.160,.070],[.004,.0465,.173,.0785],[.024,.0490,.177,.082],[.0275,.0478,.175,.0805],[.028,.0445,.168,.077],[.043,.0448,.163,.0765],[.060,.0425,.138,.074],[.077,.0400,.106,.072],[.094,.0375,.078,.070],[.110,.0360,.058,.069],[.120,.0345,.050,.0675],[.112,.0280,.040,.058]],
      [[0,.041,.160,.070],[.004,.0465,.173,.0785],[.026,.0490,.177,.082],[.0285,.0445,.168,.077],[.046,.0446,.161,.076],[.070,.0408,.118,.073],[.094,.0375,.078,.070],[.119,.0348,.051,.068],[.112,.0280,.040,.058]],
      [[0,.044,.168,.076],[.027,.0490,.177,.082],[.031,.0445,.167,.077],[.066,.0415,.126,.073],[.118,.0350,.052,.068]], [[0,.044,.168,.076],[.027,.0490,.177,.082],[.031,.0445,.167,.077],[.066,.0415,.126,.073],[.118,.0350,.052,.068]], [[0,.046,.172,.078],[.045,.046,.165,.078],[.115,.036,.052,.068]]);
    for (const [sd, t] of [[1, 12], [-1, 15]]) B.loft(S.map(([y, w, f, b]) => A.map(a => { const s = sin(a), c = cos(a), z = c > 0 ? f*pow(c, .8) : -b*pow(-c, .8), k = c > 0 ? 1+.10*sin(PI*min(1, c*1.1)) : .88; return [sd*(.102+w*s*k+(c > 0 ? .012*c : 0)-.004), y+(c > .6 && y < .03 ? .007*(c-.6)/.4*(1-y/.05) : 0)+(c > 0 && y > .05 ? -.008*c*c*y/.1 : 0), -.012+z]; })), () => [t, t, 0], PT.SHOE, 0, { flip:sd < 0, capB:lv > 1 }); }

  // --- collar: rib of a T-shirt, stand-up collar of a jacket or hoodie (raised in the shader)
  if (lv < 3) { const n = pick(24, 22, 9), A = ring(n), at0 = e => holeRow(A, e), prof = lv < 2 ? [[-.0110,.0030,0],[-.008,.0100,0],[.002,.0102,1],[.0062,.0062,1],[.004,-.003,.6]] : [[-.016,.006,0],[.002,.011,.5],[.010,.002,1]];
    const rows = prof.map(([de, off, v]) => at0(.0775-de).map((q, i) => { const a = A[i], m = q.n; for (let k = 0; k < 3; k++) q.p[k] += m[k]*off; q.n = [mix(m[0], sin(a), .5), mix(m[1], v > .8 ? 1 : v < .1 ? -.6 : .3, .5), mix(m[2], cos(a), .5)]; q.k = q.n; q.dm = v; q.df = a/2/PI; q.ao = 1; return q; }));
    loft(rows, torsoW, 30, { capA:false, capB:false }); }

  // --- cross-body bag: strap over the left shoulder, pouch on the chest (all sizes sit on the cloth, see dress())
  if (lv < 4) { const c = [-.045,1.30,-.004], e1 = [.50,.866,0], S = (th, dy, f = fTorso) => { const u = cos(th), v = sin(th), o = [c[0]+dy*e1[1], c[1]-dy*e1[0], c[2]], d = [e1[0]*u, e1[1]*u, v], cl = (x, y, z, s) => min(shirt(x, y, z, s), f(x, y, z, s)-.004); return point(f, cl, o, d, .36, undefined, .008); }, bw = p => { const w = torsoW(p); return w; };
    const n = pick(28, 17, 11, 11), th = i => .34 + (i/n)*2*PI; // starts next to the pouch
    const prof = lv < 2 ? [[-.013,.001],[-.012,.006],[.012,.006],[.013,.001]] : [[-.012,.007],[.012,.007]];
    loft(prof.map(([dy, off]) => Array.from({ length:n }, (_, i) => { const q = S(th(i), dy); for (let k = 0; k < 3; k++) q.p[k] += q.n[k]*off; q.ao = 1; q.k = q.n; return q; })), bw, 31, { flip:false, capA:false, capB:false });
    const m = pick(18, 14, 7, 7), pr = lv < 2 ? [[1,-.002,0],[1.02,.018,.3],[.97,.034,.7],[.78,.042,1]] : [[1,0,0],[.88,.036,1]], B0 = S(PI/2+.22, 0), N0 = B0.n;
    const a1 = [e1[0]*cos(PI/2+.22)+0, .55, 0]; const L = hypot(...a1), ux = [.76,-.65,0], uy = [.65,.76,0];
    loft(pr.map(([k, off, v]) => Array.from({ length:m }, (_, i) => { const a = i/m*2*PI, sq = x => sign(x)*pow(abs(x), .55), x = .088*k*sq(cos(a)), y = .046*k*sq(sin(a)), P = [B0.p[0]+ux[0]*x+uy[0]*y, B0.p[1]+ux[1]*x+uy[1]*y, 0]; const o = [P[0],P[1],0], q = point(fTorso, (x, y, z, s) => min(shirt(x, y, z, s), fTorso(x, y, z, s)-.004), o, [0,0,1], .3, undefined, .01); q.p[2] += off; const e = 1-v*.75; q.n = [(ux[0]*cos(a)+uy[0]*sin(a))*e, (ux[1]*cos(a)+uy[1]*sin(a))*e, .25+v]; q.k = q.n; q.ao = 1; return q; })), bw, PT.PACK, { flip:true, capA:false, capN:() => [0,0,1] }); }

  // --- hands: palm on the same surface as the arm; fingers and thumb are straight tubes here and are curled joint by joint in the shader (HAND_VS).
  // aC = part, id (0 palm, 1-4 fingers from the index, 5 fingers in one piece, 6 thumb), distance from the knuckle (thumb: joints 0..3), finger length
  { const e = pick(.002,.0025,.004,.004,.005), A = ring(pick(16, 11, 7, 8, 5)), ax = [fast(ARMT[0]), fast(ARMT[1])], ys = pick([.892,.876,.862,.848,.834,.820,.806,.796,.788],[.892,.868,.845,.820,.800,.789],[.892,.850,.806,.791],[.892,.858,.825,.797,.789],[.892,.728]), four = lv < 2;
    for (const [sd, t] of [[1, 6], [-1, 9]]) { const f = { flip:sd < 0 };
      const rows = ys.map((y, j) => { const Y = max(y, .797), k = j === ys.length-1 ? (lv < 4 ? .78 : .72) : 1, c0 = ax[0](Y), c1 = ax[1](Y); return A.map(a => { const q = T3(sd, shade(point(fArm, null, [c0[1],Y,c0[2]], [sin(a),0,cos(a)], .09, [c1[1],Y,c1[2]], e)), 1); q.p[1] = y; q.p[0] = sd*c0[1]+(q.p[0]-sd*c0[1])*k; q.p[2] = c0[2]+(q.p[2]-c0[2])*k; q.dm = 0; q.df = 0; return q; }); });
      loft(rows.reverse(), p => [t-1, t, ss(.915, .862, p[1])], PT.HAND, { flip:sd < 0, capB:false, capN:() => [0,-1,0] });
      const tubeF = (id, x0, y0, z0, L, rx, rz, n, ks, prof) => B.loft(ks.map((k, i) => Array.from({ length:n }, (_, q) => { const a = (q+.5)/n*2*PI, g = prof[i]; return [sd*(x0+rx*g*sin(a)), y0-k*L, z0+rz*g*cos(a)*(id === 5 ? 1-.16*max(k, 0) : 1)]; })), () => [t, t, 0], PT.HAND, 0, { ...f, flip:sd > 0, capA:false, ex:(j, q) => ({ f:[-sd*.015,0,0,0], c:[id, ks[j]*L, L] }) });
      if (four) { const n = pick(7, 6), ks = lv ? [-.32,.10,.44,.56,.80,.93,1] : [-.32,.06,.40,.50,.60,.77,.92,1], pr = lv ? [.95,1.02,.94,.97,.86,.72,.40] : [.95,1.03,.97,.99,.92,.90,.76,.38];
        [[1,.224,.7955,.0335,.0695,.0094],[2,.2255,.7915,.0118,.0775,.0098],[3,.2255,.7945,-.0098,.0715,.0092],[4,.2243,.8010,-.0288,.0570,.0082]].forEach(([id, x, y, z, L, r]) => tubeF(id, x, y, z, L, r*.96, r*1.06, n, ks, pr)); }
      else if (lv < 4) tubeF(5, .225, .800, .0025, .0720, .0105, .0400, pick(0,0,5,8), pick(0,0,[-.1,.45,.8,1],[-.1,.14,.46,.56,.82,1]), pick(0,0,[.95,1,.88,.5],[.95,1.03,.98,.95,.84,.45]));
      // thumb: centre line through four joints (same numbers in HAND_VS)
      if (lv < 4) { const C = [[.000,.868,.024],[.007,.838,.046],[.012,.812,.060],[.015,.784,.069]], n = pick(8, 6, 4, 6), ks = pick([-.05,.35,.7,1,1.3,1.7,2,2.3,2.65,2.9,3],[0,.55,1,1.5,2,2.45,2.85,3],[.2,1.1,2,3],[0,.7,1.4,2,2.6,3]), pr = k => (k < 1 ? mix(.0125, .0118, k) : k < 2 ? mix(.0118, .0098, k-1) : mix(.0098, .0088, k-2))*(k > 2.8 ? (k > 2.95 ? .45 : .80) : 1);
        B.loft(ks.map(k => { const i = min(2, max(0, k|0)), u = k-i, a = C[i], b = C[i+1], c = a.map((v, q) => v+(b[q]-v)*u), d = b.map((v, q) => v-a[q]), l = hypot(...d), w = d.map(v => v/l), e1 = [1-w[0]*w[0], -w[0]*w[1], -w[0]*w[2]], l1 = hypot(...e1), u1 = e1.map(v => v/l1), u2 = [w[1]*u1[2]-w[2]*u1[1], w[2]*u1[0]-w[0]*u1[2], w[0]*u1[1]-w[1]*u1[0]];
          return Array.from({ length:n }, (_, q) => { const g = (q+.5)/n*2*PI, r = pr(k), P = c.map((v, m) => v + r*(.92*sin(g)*u1[m] + 1.08*cos(g)*u2[m])); return [sd*(.222-P[0]), P[1], P[2]]; }); }), () => [t, t, 0], PT.HAND, 0, { flip:sd < 0, capA:false, ex:(j) => ({ f:[-sd*.015,0,0,0], c:[6, ks[j], 3] }) }); } } }
}
// Curls the straight fingers. fist 0 open, .55 loose, 1 closed; grip 0..1 holds the phone (right hand). P = distance towards the palm.
export const HAND_VS = /* glsl */`
vec3 thumbP(float i, float k, float g){ vec3 a=i<.5?vec3(0.,.868,.024):i<1.5?vec3(.007,.838,.046):i<2.5?vec3(.012,.812,.060):vec3(.015,.784,.069), b=i<.5?vec3(0.,.868,.024):i<1.5?vec3(.020,.842,.046):i<2.5?vec3(.043,.819,.042):vec3(.050,.803,.016), c=i<.5?vec3(0.,.868,.024):i<1.5?vec3(.016,.838,.050):i<2.5?vec3(.031,.806,.056):vec3(.036,.776,.044); return mix(mix(a,b,k),c,g); }
void handPose(inout vec3 p, inout vec3 n, vec4 c, vec4 r, float f, float fist, float grip){ float sd=sign(p.x), id=c.y; if(id<.5) return;
  if(id<5.5){ float L=c.w, s=c.z, l1=.47*L, l2=.76*L, m=id>4.5?2.5:id, xc=.225, v=(hsh(r,66.)-.5)*.25;
    vec3 a0=vec3(.10+.03*m+v,.14+.05*m,.10), a1=vec3(.30+.08*m+v,.46+.06*m,.27), a2=vec3(1.38+.04*m,1.72,1.10), a=fist<.5?mix(a0,a1,fist*2.):mix(a1,a2,fist*2.-1.); a=mix(a,vec3(.16,.34+.04*m,.30),grip);
    float t1=a.x,t2=t1+a.y,t3=t2+a.z, th=a.x*smoothstep(-.010,.010,s)+a.y*smoothstep(-.008,.008,s-l1)+a.z*smoothstep(-.007,.007,s-l2), y0=p.y+s, P=xc-abs(p.x);
    vec2 C=vec2(sin(t1),-cos(t1))*clamp(s,0.,l1)+vec2(sin(t2),-cos(t2))*clamp(s-l1,0.,l2-l1)+vec2(sin(t3),-cos(t3))*max(s-l2,0.)+vec2(0.,1.)*max(-s,0.)+vec2(cos(th),sin(th))*P;
    p.x=sd*(xc-C.x); p.y=y0+C.y; if(id<4.5) p.z+=(2.4-m)*max(s,0.)*(.16*(1.-min(fist*1.6,1.))*(1.-grip)-.07*fist); vec2 q=vec2(-n.x*sd,n.y); q=q.x*vec2(cos(th),sin(th))+q.y*vec2(-sin(th),cos(th)); n.x=-sd*q.x; n.y=q.y; }
  else { float i=min(floor(c.z+.001),2.), u=c.z-i; vec3 A=thumbP(i,0.,0.),B=thumbP(i+1.,0.,0.), k0=vec3(fist*fist*(3.-2.*fist)*.95+.05*hsh(r,67.),grip,0.), D=thumbP(i,k0.x,grip),E=thumbP(i+1.,k0.x,grip);
    vec3 q=vec3(.222-abs(p.x),p.yz)-mix(A,B,u), a=normalize(B-A), b=normalize(E-D), x=cross(a,b); float d=1./(1.+dot(a,b)); q+=cross(x,q)+cross(x,cross(x,q))*d; q+=mix(D,E,u); vec3 m=vec3(-n.x*sd,n.yz); m+=cross(x,m)+cross(x,cross(x,m))*d; p=vec3(sd*(.222-q.x),q.yz); n=vec3(-sd*m.x,m.yz); } }
`;
