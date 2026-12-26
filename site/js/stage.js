// Main stage: Hiiden hirvi mask, palmate LED antlers, Sampo rings, standing stones, booth. See CONTRACT.md for anchors.
import { Geo, K, solidMaterial, ledMaterial, ownUniforms, makeAtlas } from './stage-lib.js';
import { buildHead } from './stage-head.js';
import { buildAntlers } from './stage-antlers.js';
import { buildRings, discMaterial, palmMaterial, eyeMaterial } from './stage-rings.js';
import { buildFacade, screenMaterial, wingZ, roofY } from './stage-facade.js';

export function createStage(THREE, ctx) {
  const { U, S, Q } = ctx, group = new THREE.Group(), own = ownUniforms(THREE, ctx), atlas = makeAtlas(THREE, ctx), defs = Q.tier === 'low' ? { LOW:1 } : {};
  const uI = { ...own.u, uIris:{ value:0 } }, solid = solidMaterial(THREE, U, own.u, defs), led = ledMaterial(THREE, U, own.u), solidI = solidMaterial(THREE, U, uI, { ...defs, IRIS:1 }), ledI = ledMaterial(THREE, U, uI, { IRIS:1 });
  const add = (geo, mat, parent = group, order = 0) => { if (!parent) { const q = new THREE.Mesh(geo, mat); q.frustumCulled = false; group.add(q); return q; } const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = parent !== group; parent.add(m); return m; };
  const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);

  // facade + fixtures
  const F = buildFacade(THREE, Q.tier), ant = buildAntlers(THREE, Q.tier);
  F.mirrored(s => { F.rows.roof.forEach(([x,y,z]) => F.head(x*s, y, z, [-s*.12,-.15,1], 'roof', 1)); });
  F.mirrored(s => { F.rows.deck.forEach(([x,y,z]) => F.head(x*s, y, z, [s*.05,.75,1], 'deck', -1)); });
  F.mirrored(s => { F.rows.mid.forEach(([x,y,z]) => F.head(x*s, y, z, [-s*.08,.25,1], 'mid', -1)); });
  const cut = { p:F.g.p.length, n:F.g.n.length, m:F.g.m.length }; ant.under.forEach(p => F.head(p[0], p[1], p[2], [p[0] > 0 ? .1 : -.1, -.35, 1], 'antler', 1));
  const fixG = new Geo(); for (const k of ['p','n','m']) fixG[k] = F.g[k].splice(cut[k]); // lamps under the antlers ride with them
  F.mirrored(s => { F.rows.booth.forEach(([x,y,z]) => F.head(x*s, y, z, [s*.2,.9,.6], 'booth', -1)); });
  const H = F.A.heads;
  // interleave rows so that any prefix (Q.beams) is balanced left/right and over all rows
  const by = {}; H.forEach(h => (by[h.row] ||= []).push(h)); const ordered = []; for (const r in by) { const a = by[r], n = a.length/2; by[r] = Array.from({ length:n }, (_, i) => [a[i], a[i+n]]); by[r] = by[r].filter((_, i) => i%2 === 0).concat(by[r].filter((_, i) => i%2 === 1)); }
  for (let i = 0; ordered.length < H.length; i++) for (const r of ['deck','roof','antler','mid','booth']) if (by[r][i]) ordered.push(...by[r][i]);
  const flames = [5,14.5,25,36.5,48].flatMap(x => [[x,5.35,-.55],[-x,5.35,-.55]]).concat([[45,27.6,wingZ(45)+1.2],[-45,27.6,wingZ(45)+1.2],[54.4,33.2,wingZ(54)+1.2],[-54.4,33.2,wingZ(54)+1.2],[13.2,18.2,wingZ(13)+1.2],[-13.2,18.2,wingZ(13)+1.2]]);
  for (const p of flames) { F.g.box([p[0], p[1]-.22, p[2]], [.42,.2,.42], [K.BLACK, 1.8, .2, 0]); F.g.rod([p[0],p[1]-.02,p[2]], [p[0],p[1]+.12,p[2]], .13, [K.STEEL, 1.4, .3, 0], 6, .17); }
  const co2 = [2.9,10.5,20,31].flatMap(x => [[x,5.3,-.5],[-x,5.3,-.5]]); for (const p of co2) F.g.rod([p[0],5,p[2]], [p[0],5.3,p[2]], .1, [K.STEEL, 1.8, .3, 0], 6, .07);
  const las = [[5.4,7.9,-3.2],[13.2,10.6,wingZ(13)+2.8],[29.2,13.2,wingZ(29)+2.8],[45,16.5,wingZ(45)+2.8],[36.9,22.3,wingZ(37)+1.6],[54.4,24,wingZ(54)+2.8]].flatMap(([x,y,z]) => [[x,y,z],[-x,y,z]]); for (const p of las) F.g.box(p, [.32,.2,.26], [K.BLACK, 2, .1, 0]);
  add(F.g.build(THREE), solid); add(F.l.build(THREE), led, group, 3);
  { const s = F.scr, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s.a, 3)); add(g, screenMaterial(THREE, U, own.u, atlas)); }

  // antlers
  // split left/right so that they can fold and open around the skull
  const half = (geo, sgn) => { const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position.array, keep = []; for (let i = 0; i < P.length/9; i++) if ((P[i*9]+P[i*9+3]+P[i*9+6])*sgn > 0) keep.push(i); const o = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize*3, d = new Float32Array(keep.length*s); keep.forEach((t, j) => d.set(a.array.subarray(t*s, t*s+s), j*s)); o.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize)); } return o; };
  const antlers = new THREE.Group(), AP = [2.8, 34.4, -9], wings = [1, -1].map(s => { const w = new THREE.Group(); w.position.set(AP[0]*s, AP[1]-27, AP[2]+9); antlers.add(w); return w; }), palmM = palmMaterial(THREE, U, own.u), fixGeo = fixG.build(THREE);
  [1, -1].forEach((s, i) => { for (const [geo, mat, o] of [[ant.solid, solid, 0],[ant.palm, palmM, 2],[ant.led, led, 3],[fixGeo, solid, 0]]) { const h = half(geo, s); h.translate(-AP[0]*s, -AP[1], -AP[2]); add(h, mat, wings[i], o); } });

  // head with hinged jaw
  const PIV = [0, 27, -9], JP = [0, 19.4, -5], hb = buildHead(THREE), head = new THREE.Group(), jaw = new THREE.Group(); head.position.set(...PIV); group.add(head); head.rotation.order = 'YXZ'; head.add(antlers);
  for (const k of ['solid','led','eye']) hb[k].translate(-PIV[0], -PIV[1], -PIV[2]); for (const k of ['jawSolid','jawLed']) hb[k].translate(-JP[0], -JP[1], -JP[2]);
  jaw.position.set(0, JP[1]-PIV[1], JP[2]-PIV[2]); head.add(jaw);
  add(hb.solid, solid, head); add(hb.eye, eyeMaterial(THREE, U, own.u), head); add(hb.led, led, head, 3);
  // glow in front of each eye
  const fm = new THREE.ShaderMaterial({ uniforms:{ ...U, ...own.u }, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, vertexShader:`varying vec2 vQ; void main(){ vQ=position.xy; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xyz*=1.-1.2/length(c.xyz); gl_Position=projectionMatrix*(c+vec4(position.xy*vec2(5.5,2.2),0.,0.)); }`,
    fragmentShader:`varying vec2 vQ; uniform vec3 uColA; uniform float uKick,uDrop,uAwake,uBuild,uDim; void main(){ float r=length(vQ), s=exp(-abs(vQ.y)*16.)*exp(-abs(vQ.x)*3.5), g=exp(-r*6.5); float I=(.16+uDrop*(.20+.6*uKick)+uBuild*.4+uAwake*1.8)*uDim; gl_FragColor=vec4((uColA*.6+vec3(.6,.25,.05))*(g*1.1+s*.9)*I*smoothstep(1.,.6,r),1.); }` });
  for (const e of hb.eyes) { const q = add(new THREE.PlaneGeometry(2, 2), fm, head, 4); q.position.set(e[0]-PIV[0], e[1]-PIV[1], e[2]-PIV[2]); } add(hb.jawSolid, solid, jaw); add(hb.jawLed, led, jaw, 3);

  // throat glow and the neck of iron collars behind the skull
  const tm = new THREE.ShaderMaterial({ uniforms:{ uTime:U.uTime, uI:{ value:0 } }, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, vertexShader:`varying vec2 vQ; void main(){ vQ=position.xy; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xyz*=1.-3.5/length(c.xyz); gl_Position=projectionMatrix*(c+vec4(position.xy*vec2(6.5,5.),0.,0.)); }`, fragmentShader:`varying vec2 vQ; uniform float uTime,uI; void main(){ float r=length(vQ); gl_FragColor=vec4(vec3(1.,.34,.06)*(exp(-r*r*7.)*1.6+exp(-r*3.5)*.5)*uI*(.85+.15*sin(uTime*37.))*smoothstep(1.,.5,r),1.); }` });
  const throat = add(new THREE.PlaneGeometry(2, 2), tm, head, 4); throat.position.set(0, 15.2-PIV[1], 2.6-PIV[2]);
  const ng = new Geo(); for (let i = 0; i < 9; i++) { const a = i/9*Math.PI*2, b = (i+1)/9*Math.PI*2, P = (t, r, z) => [Math.cos(t)*r, Math.sin(t)*r*1.15, z], o = [Math.cos((a+b)/2), Math.sin((a+b)/2), .25]; ng.quadO(P(a,3.3,-.9), P(b,3.3,-.9), P(b,2.75,.9), P(a,2.75,.9), [K.ARMOUR, .55+.25*(i%2), i*.1, 0], o); ng.quadO(P(a,2.75,.9), P(b,2.75,.9), P(b,2.35,.5), P(a,2.35,.5), [K.EDGE, .9, .4, 1], [0,0,1]); }
  const ngeo = ng.build(THREE), neck = Array.from({ length:7 }, () => add(ngeo, solid, null));
  // Sampo
  const sampo = new THREE.Group(); sampo.position.set(0, 27, -13.2); group.add(sampo); const rb = buildRings(THREE), rings = rb.rings.map(r => { const g = new THREE.Group(); g.rotation.order = 'XYZ'; sampo.add(g); add(r.solid, solid, g); add(r.led, led, g, 3); return g; });
  add(rb.iris.solid, solidI, rings[2]); add(rb.iris.led, ledI, rings[2], 3);
  const disc = add(new THREE.CircleGeometry(20.5, 64), discMaterial(THREE, U, own.u, atlas), sampo); disc.position.z = -4.6;

  group.updateMatrixWorld(true);
  const anchors = { flames: flames.map(v3), co2: co2.map(v3), heads: ordered.map(h => ({ p:v3(h.p), n:v3(h.n), row:h.row })),
    lasers: las.map(p => ({ p:v3([p[0],p[1],p[2]+.3]), n:new THREE.Vector3(-p[0]*.004, p[1] > 15 ? -.08 : .12, 1).normalize() })),
    fireworks: [-48,-36,-24,-12,0,12,24,36,48].map(x => new THREE.Vector3(x, 6, -26)), eyes: hb.eyes.map(v3), jaw: new THREE.Vector3(0, 14.6, 3.5), jawDir: new THREE.Vector3(0, -.1, 1), antlerTips: ant.tips.map(v3) };
  anchors.eyesRest = anchors.eyes.map(e => e.clone());

  // kinetics (smoothed, frame-rate independent)
  let a0 = 0, a1 = 0, a2 = 0, sp = .1, iris = 0, tilt = .2, jw = 0, nod = 0, yaw = 0, kickEnv = 0; const off = anchors.eyes.map(e => e.clone().sub(head.position));
  // --- Hiisi's performance: every joint is a damped spring, so the colossal head has weight
  const J = {}; for (const k of ['x','y','z','nod','yaw','roll','jaw','open']) J[k] = { v:0, d:0, t:0 }; let roarT = 0, roarLen = 0, pSec = '', pb = -1, lookT = 0; const tmp = new THREE.Vector3(), tipRef = anchors.antlerTips.concat(anchors.heads.filter(h => h.row === 'antler').map(h => h.p)).map(p => { const i = p.x > 0 ? 0 : 1, s = i ? -1 : 1; return { p, i, l:new THREE.Vector3(p.x-AP[0]*s, p.y-AP[1], p.z-AP[2]) }; });
  const roar = (len, big) => { if (roarT > 0) return; roarT = roarLen = len; S.roarNow = big ? 1.15 : .85; };
  function elk(dt, D, kick, calm) {
    S.roarNow = 0; const sec = S.section, b = S.sectionBeat, ib = Math.floor(b), left = S.sectionLen - b, aw = S.awake > .5 ? 1 : 0, sp = 1; J.x.t = J.y.t = J.z.t = J.roll.t = 0; let w = 5; // spring speed
    if (S.roarWant) { S.roarWant = 0; roar(2.4, true); }
    if (sec === 'gate') { J.nod.t = .10; J.jaw.t = 0; J.open.t = -.03; J.yaw.t = Math.sin(S.time*.13)*.06; J.z.t = -.5; w = 1.2; }
    else if (sec === 'intro') { const u = Math.min(1, b/Math.max(8, S.sectionLen)); J.nod.t = .20 - .22*Math.max(0, (u-.45)/.55); J.y.t = -1.4*(1-u); J.open.t = -.10 + .10*u; J.jaw.t = .02 + .03*u; J.yaw.t = u > .8 ? Math.sin((u-.8)*31)*.25 : Math.sin(S.time*.15)*.04; w = 1.6; }
    else if (sec === 'break' || sec === 'warm' || sec === 'hush' || sec === 'dawn') { const wake = sec === 'break' ? Math.max(0, 1-left/8) : sec === 'hush' ? Math.max(0, 1-left/14) : 0; J.nod.t = .30*(1-wake) + .018*Math.sin(S.time*.9); J.y.t = -2.4*(1-wake) + .25*Math.sin(S.time*.9); J.open.t = -.17*(1-wake); J.jaw.t = .02 + .015*Math.sin(S.time*.9); J.yaw.t = .05*Math.sin(S.time*.11); w = 1.3; }
    else if (sec === 'build') { const u = S.build, inh = Math.max(0, 1-left/3); J.nod.t = .02 - .10*u - .20*inh; J.y.t = 1.2*inh; J.z.t = -2.6*inh; J.open.t = -.17*(1-u) - .06*inh; J.jaw.t = .03 + .10*u*u + .12*inh; J.yaw.t = Math.sin(S.time*(1+5*u))*.03*u; J.roll.t = Math.sin(S.time*33)*.006*u*u*calm; w = 3 + 4*u; }
    else { // drops, raw and own tracks
      if (pSec !== sec || b < pb-2) { if (sec !== 'raw') roar(2.0, true); else roar(1.0, false); }
      const nb = ib !== Math.floor(pb); if (nb && ib > 2) { if (ib%32 === 0 || (aw && ib%16 === 0)) roar(1.6, true); else if (sec === 'raw' && ib%16 === 8) roar(.9, false); }
      const half = Math.cos(S.beat*Math.PI), hit = Math.exp(-S.beatPhase*3.5); J.nod.t = .03 + (sec === 'raw' ? .13*hit : .075*half)*(.7+.5*aw)*calm; J.y.t = .5 - .5*half; J.z.t = 1.5; J.open.t = .04 + .05*kick; J.jaw.t = .10 + (sec === 'raw' ? .22*hit : .06*hit);
      if (nb && ib%4 === 0) { const q = ib%16; const pl = S.view === 'crowd' ? Math.max(-.30, Math.min(.30, Math.atan2(S.player.x, S.player.z+9))) : 0; lookT = q === 0 ? 0 : q === 4 ? .26 : q === 8 ? pl : -.26; } J.yaw.t = lookT; J.roll.t = lookT*-.22; w = sec === 'raw' ? 11 : 7; }
    pSec = sec; pb = b;
    if (roarT > 0) { roarT -= dt; const u = 1-roarT/roarLen, e = Math.min(1, u*7)*Math.min(1, roarT*4); S.roar = Math.max(0, e); J.jaw.t = .10 + .50*e; J.nod.t = -.16*Math.max(0, 1-u*6) + .10*e; J.z.t = 6.0*e; J.y.t = 2.2*e; J.open.t = .15*e; J.roll.t = Math.sin(S.time*41)*.010*e*calm; J.yaw.t *= .4; w = Math.max(w, 9); } else S.roar *= Math.exp(-dt*6);
    if (S.view === 'dj') { J.z.t = Math.min(J.z.t, .5); J.y.t += 1.5; J.nod.t = Math.min(J.nod.t, .06); }
    const n = Math.max(1, Math.ceil(dt*w/.35)), h = dt/n; for (const k in J) { const j = J[k], ww = k === 'jaw' ? w*1.7 : k === 'yaw' ? w*.45 : w; for (let i = 0; i < n; i++) { j.d += ((j.t-j.v)*ww*ww - 2*.72*ww*j.d)*h; j.v += j.d*h; } if (!Number.isFinite(j.v)) j.v = j.d = 0; }
    head.position.set(PIV[0]+J.x.v, PIV[1]+J.y.v, PIV[2]+J.z.v); head.rotation.set(J.nod.v + kick*.012*S.energy*calm, J.yaw.v, J.roll.v); jaw.rotation.x = Math.max(-.05, J.jaw.v) - .03;
    antlers.rotation.y = -J.yaw.v*.35; wings[0].rotation.set(-J.open.v*.25, J.open.v*.7, -J.open.v); wings[1].rotation.set(-J.open.v*.25, -J.open.v*.7, J.open.v);
    tm.uniforms.uI.value = (S.roar*2.2 + Math.max(0, J.jaw.v-.05)*1.6*S.energy)*own.u.uDim.value; head.updateMatrixWorld(true);
    // neck from the ring hub to the back of the skull
    tmp.set(0, -1.0, -1.6).applyMatrix4(head.matrixWorld); const nx = tmp.x, ny = tmp.y, nz = tmp.z; neck.forEach((m, i) => { const t = i/6, q = t*t; m.position.set(nx*q, 24.8+(ny-24.8)*t+Math.sin(t*Math.PI)*.9, -16.5+(nz+16.5)*t); m.lookAt(nx*1.02, ny, nz+4); m.scale.setScalar(1.18-.2*t); });
    for (const r of tipRef) r.p.copy(r.l).applyMatrix4(wings[r.i].matrixWorld);
    anchors.jaw.set(0, 15.0-PIV[1], 2.2-PIV[2]).applyMatrix4(head.matrixWorld); anchors.jawDir.set(0, -.10, 1).applyEuler(head.rotation).normalize();
    for (let i = 0; i < 2; i++) anchors.eyes[i].copy(off[i]).applyMatrix4(head.matrixWorld);
  }
  function update(dt) {
    own.upd(dt); const t = S.time, D = own.u.uDrop.value, aw = S.awake || 0, k = r => 1 - Math.exp(-dt*r), calm = S.calm ? .5 : 1;
    const ts = .06 + S.break*.05 + S.build*S.build*1.6 + D*.75*calm; sp += (ts - sp)*k(1.6);
    a0 += sp*dt*.55; a1 -= sp*dt*.8; a2 += sp*dt*1.05 + (S.kickNow ? .03*D : 0);
    const it = S.section === 'gate' || S.section === 'warm' || S.section === 'hush' || S.section === 'dawn' ? .15 : S.section === 'break' ? .45 : S.section === 'build' ? .15 + S.build*1.6 : D ? 2.72 : .9; iris += (it - iris)*k(D ? 7 : 1.8); uI.uIris.value = iris;
    tilt += ((S.break*.24 + S.build*.10 + .05) - tilt)*k(1.2);
    rings[0].rotation.set(Math.sin(t*.31)*tilt*.8, Math.cos(t*.27)*tilt*.8, a0); rings[1].rotation.set(Math.sin(t*.37+2.1)*tilt, Math.cos(t*.33+1)*tilt, a1); rings[2].rotation.set(Math.sin(t*.43+4)*tilt*.9, Math.cos(t*.39+3)*tilt*.9, a2);
    kickEnv += (S.kick - kickEnv)*k(18); const e = S.energy;
    elk(dt, D, kickEnv, calm);
  }
  return { group, anchors, update, parts:{ head, jaw, antlers, rings } };
}
