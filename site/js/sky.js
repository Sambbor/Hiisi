// Drone light show and optional light rain.
import { rng } from './stage-lib.js';

// evenly spaced points along polylines, sorted so that neighbouring formations swap with little crossing
function sample(lines, n, jitter = 0, R = Math.random) {
  const seg = []; let L = 0; for (const l of lines) for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0]-l[i-1][0], l[i][1]-l[i-1][1]); seg.push([l[i-1], l[i], L, d]); L += d; }
  const out = []; let k = 0; for (let i = 0; i < n; i++) { const s = (i+.5)/n*L; while (k < seg.length-1 && seg[k][2]+seg[k][3] < s) k++; const [a, b, s0, d] = seg[k], t = d ? (s-s0)/d : 0; out.push([a[0]+(b[0]-a[0])*t + (R()-.5)*jitter, a[1]+(b[1]-a[1])*t + (R()-.5)*jitter, (a[2]||0)+((b[2]||0)-(a[2]||0))*t]); }
  return out;
}
const mir = l => [l, l.map(p => [-p[0], p[1], p[2]||0])];
const arc = (cx, cy, r, a, b, n = 24) => Array.from({ length:n+1 }, (_, i) => { const t = a+(b-a)*i/n; return [cx+Math.cos(t)*r, cy+Math.sin(t)*r]; });
// Hiisi: moose head from the front, unit about 1 = half the antler span
const ELK = [ ...mir([[0,.20],[.10,.19],[.15,.10],[.13,-.02],[.09,-.20],[.12,-.36],[.15,-.50],[.10,-.62],[0,-.66]]), ...mir([[.05,-.50],[.09,-.47],[.08,-.53]]), ...mir([[.045,-.01],[.115,.045]]), ...mir([[.15,.10],[.34,.05],[.20,-.01],[.14,.03]]),
  ...mir([[.08,.20],[.22,.24],[.42,.20],[.62,.27],[.80,.42],[.95,.66],[.84,.62],[.80,.80],[.70,.62],[.62,.84],[.55,.62],[.44,.80],[.41,.56],[.28,.66],[.32,.44],[.22,.34],[.22,.24]]), ...mir([[.22,.24],[.30,.10],[.40,.12]]), [[0,-.66],[.03,-.82],[0,-.94],[-.03,-.82],[0,-.66]], [[0,.02],[0,-.40]] ];
const HX = (x, y) => [(x-300)/300, (136-y)/300], LOGO = ['92,78 92,194','166,78 166,194','92,140 166,126','232,78 232,194','298,78 298,194','440,90 382,78 366,112 432,154 416,184 354,176','508,194 508,78','92,84 86,62 70,46 44,36 12,40','72,51 62,14','44,37 28,8','88,66 92,22','508,84 514,62 530,46 556,36 588,40','528,51 538,14','556,37 572,8','512,66 508,22','232,40 241,53 232,68 223,53 232,40','298,40 307,53 298,68 289,53 298,40'].map(s => s.split(' ').map(p => HX(...p.split(',').map(Number))));
const RUNE = [arc(0,0,.62,0,Math.PI*2,48), arc(0,0,.30,0,Math.PI*2,30), ...Array.from({ length:8 }, (_, i) => { const a = i*Math.PI/4, c = Math.cos(a), s = Math.sin(a); return [[c*.30,s*.30],[c*.92,s*.92]]; }), ...Array.from({ length:8 }, (_, i) => { const a = i*Math.PI/4, P = (r, d) => [Math.cos(a+d)*r, Math.sin(a+d)*r]; return [P(.80,.13),P(.92,0),P(.80,-.13)]; })];
export const DRONE_CENTER = [0, 118, -46];

export function createDrones(THREE, ctx) {
  const { U, S, Q } = ctx, N = { low:260, mid:420, high:560 }[Q.tier], R = rng(77), C = DRONE_CENTER;
  const order = a => a.sort((p, q) => Math.round(p[0]*7)-Math.round(q[0]*7) || p[1]-q[1]);
  const ground = order(Array.from({ length:N }, (_, i) => { const w = Math.ceil(Math.sqrt(N*3)), x = i%w, z = (i/w)|0; return [(x/(w-1)*2-1)*.95, 0, z]; })).map(p => [p[0]*50, 1.5, -58-p[2]*2.2]);
  const place = (pts, s, dy = 0) => order(pts).map(p => [C[0]+p[0]*s, C[1]+dy+p[1]*s, C[2]+(p[2]||0)*s]);
  const cloud = order(Array.from({ length:N }, (_, i) => { const y = 1-2*(i+.5)/N, r = Math.sqrt(1-y*y), a = i*2.39996; return [Math.cos(a)*r, y, Math.sin(a)*r]; })).map(p => [C[0]+p[0]*30, C[1]+p[1]*30, C[2]+p[2]*30]);
  const F = [ground, cloud, place(sample(LOGO, N, 0, R), 66), place(sample(ELK, N, 0, R), 54, 0), place(sample(RUNE, N, 0, R), 40)];
  const g = new THREE.BufferGeometry(); F.forEach((f, i) => g.setAttribute(i ? 'f'+i : 'position', new THREE.Float32BufferAttribute(f.flat(), 3))); g.setAttribute('rnd', new THREE.Float32BufferAttribute(Array.from({ length:N*2 }, () => R()), 2));
  const u = { ...U, uA:{ value:0 }, uB:{ value:0 }, uM:{ value:1 }, uOn:{ value:0 }, uSpin:{ value:0 }, uBurst:{ value:0 }, uH:{ value:720 }, uCol:{ value:0 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms:u, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, vertexShader:`attribute vec3 f1,f2,f3,f4; attribute vec2 rnd; uniform float uA,uB,uM,uOn,uSpin,uBurst,uH,uTime,uBeat,uKick,uCol; uniform vec3 uColA,uColB; varying vec3 vC;
    vec3 form(float i){ if(i<.5) return position; vec3 p=i<1.5?f1:i<2.5?f2:i<3.5?f3:f4; vec3 c=vec3(${C.join('.,')}.); if(i<1.5||i>3.5){ float a=uSpin; vec3 q=p-c; if(i<1.5) q.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xz; else q.xy=mat2(cos(a*.6),sin(a*.6),-sin(a*.6),cos(a*.6))*q.xy; p=c+q; } return p; }
    void main(){ float k=clamp(uM*1.45-rnd.x*.45,0.,1.); k=k*k*(3.-2.*k); vec3 a=form(uA),b=form(uB),p=mix(a,b,k); float go=sin(3.14159*k); p.z-=go*(6.+10.*rnd.y); p.y+=go*(rnd.x-.5)*10.; vec3 c=vec3(${C.join('.,')}.); p=c+(p-c)*(1.+uBurst*(.5+1.6*rnd.y)); p.y-=uBurst*uBurst*30.*rnd.x; p+=.25*vec3(sin(uTime*1.1+rnd.x*40.),cos(uTime*.9+rnd.y*40.),0.);
      vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float px=uH*projectionMatrix[1][1]*.5/max(1.,-v.z); gl_PointSize=clamp(2.3*px,3.5,26.);
      float w=.5+.5*sin(p.x*.09+p.y*.05-uBeat*1.5708); vec3 warm=vec3(1.,.36,.07), ice=vec3(.45,.85,1.); vec3 col=uCol<.5?mix(ice,vec3(1.),.35):uCol<1.5?mix(warm,vec3(1.,.85,.55),w):mix(uColA,uColB,w); if(abs(uB-3.)<.5&&k>.9&&abs(p.x)<7.&&p.y>c.y-2.&&p.y<c.y+7.&&abs(p.x)>1.8) col=vec3(1.,.12,.03)*2.; // eyes
      vC=col*uOn*(1.6+1.6*uKick*step(.5,uCol)+.5*w)*(1.-uBurst*.75)*(.75+.5*step(.12,fract(rnd.y*7.+uTime*.5))); }`,
    fragmentShader:`varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*5.)+.9*smoothstep(.30,.08,d); gl_FragColor=vec4(vC*a*step(d,1.),1.); }` }));
  m.frustumCulled = false; m.renderOrder = 6; m.visible = false; m.matrixAutoUpdate = false;
  // cue list: beat since start -> formation, colour mode
  const CUES = [[0,1,0],[14,2,0],[30,4,1],[42,3,1]]; let t = -1, on = 0, hold = 1e9, brk = 0, sec = '', burst = 0, spin = 0, last = 0;
  const go = (i, c) => { if (u.uB.value === i) return; u.uA.value = u.uB.value; u.uB.value = i; u.uM.value = 0; u.uCol.value = c; };
  const D = { mesh:m, active:false, start(len = 64) { if (t >= 0) return; t = 0; hold = len; u.uA.value = u.uB.value = 0; u.uM.value = 1; burst = 0; last = S.beat; },
    update(dt, h) {
      if (S.section !== sec) { if (S.section === 'break' && !S.live && S.view !== undefined && ++brk%2 === 0) D.start(1e9); sec = S.section; }
      D.active = t >= 0; m.visible = D.active; if (t < 0) return; u.uH.value = h; const db = S.beat - last; last = S.beat; if (db > 0 && db < 4) t += db; spin += dt*.35; u.uSpin.value = spin; on += (1-on)*(1-Math.exp(-dt*1.5)); const loud = S.section === 'drop' || S.section === 'drop2' || S.section === 'raw';
      if (hold > 1e8 && loud) hold = t + 34; // Hiisi stays over the finale, then bursts
      let cue = CUES[0]; for (const c of CUES) if (t >= c[0]) cue = c; if (t < hold) go(cue[1], loud ? 2 : cue[2]); if (loud && t < hold) { go(3, 2); u.uCol.value = 2; }
      u.uM.value = Math.min(1, u.uM.value + dt/3.4); if (t >= hold) { burst = Math.min(1, burst + dt/2.6); if (burst >= 1) { t = -1; on = 0; } } u.uBurst.value = burst*burst; u.uOn.value = on*(1-Math.max(0, burst-.6)/.4); } };
  return D;
}

export function createRain(THREE, ctx) {
  const { U, S, Q } = ctx, N = { low:700, mid:1700, high:2600 }[Q.tier], R = rng(9), g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1,0,0, 1,0,0, 1,1,0, -1,0,0, 1,1,0, -1,1,0], 3)); g.setAttribute('i', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length:N*4 }, () => R())), 4)); g.instanceCount = N;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms:{ ...U }, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide, vertexShader:`attribute vec4 i; uniform vec3 uCam,uColA,uColB,uFlash; uniform float uTime,uRain,uKick,uEnergy,uFire,uStrobe; varying vec3 vC; varying vec2 vU;
    void main(){ vec3 B=vec3(26.,17.,26.); vec3 vel=vec3(-1.3,-9.5-2.*i.w,.8); vec3 p=i.xyz*B+vel*uTime; p=mod(p-uCam+B*.5,B)-B*.5+uCam; vec3 d=normalize(vel), q=uCam-p; float D=length(q); vec3 s=normalize(cross(d,q)); float L=.42+.25*i.w; p+=d*(position.y-.5)*L+s*position.x*max(.006,D*.0010); vU=position.xy;
      float toStage=max(dot(normalize(p-uCam),normalize(vec3(-uCam.x*.6,14.,-uCam.z-6.))),0.); float lit=(.10+.9*pow(toStage,3.))*(.35+.9*uEnergy)*(.6+.6*uKick); vec3 c=mix(uColA,uColB,step(.5,fract(p.x*.11+i.w)))*lit*.55+vec3(1.,.42,.12)*uFire*(.15+toStage)*.7+vec3(.8,.9,1.)*(uStrobe*.5+.05)+uFlash*.25;
      vC=c*2.6*uRain*smoothstep(.5,2.,D)*smoothstep(13.,7.,D); gl_Position=(p.y<0.||uRain<.01)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader:`varying vec3 vC; varying vec2 vU; void main(){ gl_FragColor=vec4(vC*(1.-abs(vU.x))*smoothstep(0.,.3,vU.y)*smoothstep(1.,.8,vU.y),1.); }` }));
  m.frustumCulled = false; m.renderOrder = 28; m.matrixAutoUpdate = false; m.visible = false; let snd = null;
  return { mesh:m, on:false, update(dt, audio) { S.rain += ((this.on ? 1 : 0) - S.rain)*(1-Math.exp(-dt*.8)); if (S.rain < .005) S.rain = 0; m.visible = S.rain > 0;
    const ac = audio?.context; if (S.rain > 0 && !snd && ac && audio.output) try { const b = ac.createBuffer(2, ac.sampleRate*3, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let k = 0; k < d.length; k++) d[k] = (Math.random()*2-1)*(.35+.65*(Math.random() < .02)); } const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 4200; f.Q.value = .4; v.gain.value = 0; s.connect(f); f.connect(v); v.connect(audio.output); s.start(); snd = v; } catch { snd = { gain:{ value:0 } }; }
    if (snd) snd.gain.value = audio.live ? 0 : S.rain*.035; } };
}
