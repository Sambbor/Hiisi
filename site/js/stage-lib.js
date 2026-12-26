// Shared toolbox: seeded random, triangle-soup builder, LED ribbon builder, "lit" shader chunk, canvas atlas.

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// --- tiny vec helpers on plain arrays (build time only) ---
export const V = {
  add: (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], sub: (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]],
  mul: (a, s) => [a[0]*s, a[1]*s, a[2]*s], mad: (a, b, s) => [a[0]+b[0]*s, a[1]+b[1]*s, a[2]+b[2]*s],
  dot: (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], len: a => Math.hypot(a[0], a[1], a[2]),
  cross: (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; },
  mix: (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t],
  mir: a => [-a[0], a[1], a[2]],
};
export const mixN = (a, b, t) => a + (b - a) * t;

// Surface kinds (aMat.x): 0 basalt, 1 dark steel, 2 antler bone/iron, 3 skull armour, 4 matte black gear, 5 ember core, 6 worn bright edge, 7 cloth/skin tone
export const K = { ROCK:0, STEEL:1, BONE:2, ARMOUR:3, BLACK:4, EMBER:5, EDGE:6, WARM:7 };

// Flat shaded triangle soup. m = [kind, tone, seed, extra]
export class Geo {
  constructor() { this.p = []; this.n = []; this.m = []; this.x = null; }
  tri(a, b, c, m) {
    const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
    this.p.push(...a, ...b, ...c); this.n.push(...n, ...n, ...n); this.m.push(...m, ...m, ...m);
    if (this.x) this.x.push(...this.cur, ...this.cur, ...this.cur);
  }
  // triangle oriented so that the normal points along `out`
  triO(a, b, c, m, out) { V.dot(V.cross(V.sub(b, a), V.sub(c, a)), out) < 0 ? this.tri(a, c, b, m) : this.tri(a, b, c, m); }
  quad(a, b, c, d, m) { this.tri(a, b, c, m); this.tri(a, c, d, m); }
  quadO(a, b, c, d, m, o) { this.triO(a, b, c, m, o); this.triO(a, c, d, m, o); }
  // enable an extra vec4 attribute (pivot etc.)
  extra(v) { if (!this.x) this.x = []; this.cur = v; }
  // box from centre, half sizes and optional yaw/pitch basis
  box(c, h, m, yaw = 0, pitch = 0, skip = '') {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const X = [cy, 0, -sy], Y = [sy*sp, cp, cy*sp], Z = [sy*cp, -sp, cy*cp];
    const q = (x, y, z) => V.mad(V.mad(V.mad(c, X, x*h[0]), Y, y*h[1]), Z, z*h[2]);
    const f = [['f',[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]], ['b',[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]], ['r',[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]],
      ['l',[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]], ['t',[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]], ['d',[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]]];
    for (const [k, a, b, d, e] of f) if (!skip.includes(k)) this.quad(q(...a), q(...b), q(...d), q(...e), m);
  }
  // prism between two points, n sides
  rod(a, b, r, m, n = 3, r2 = r, cap = false) {
    const d = V.norm(V.sub(b, a)), u = V.norm(V.cross(d, Math.abs(d[1]) < .9 ? [0,1,0] : [1,0,0])), w = V.cross(d, u), A = [], B = [];
    for (let i = 0; i < n; i++) { const t = i/n*Math.PI*2, o = V.add(V.mul(u, Math.cos(t)), V.mul(w, Math.sin(t))); A.push(V.mad(a, o, r)); B.push(V.mad(b, o, r2)); }
    for (let i = 0; i < n; i++) { const j = (i+1)%n, o = V.sub(V.mix(A[i], A[j], .5), a); this.quadO(A[i], A[j], B[j], B[i], m, o); }
    if (cap) for (let i = 1; i < n-1; i++) { this.triO(B[0], B[i], B[i+1], m, d); this.triO(A[0], A[i], A[i+1], m, V.mul(d, -1)); }
  }
  // lattice truss from a to b (square section s)
  truss(a, b, s, bay, m, r = .035) {
    const d = V.sub(b, a), L = V.len(d), D = V.norm(d), u = V.norm(V.cross(D, Math.abs(D[1]) < .9 ? [0,1,0] : [0,0,1])), w = V.cross(D, u), n = Math.max(1, Math.round(L/bay));
    const c = [[1,1],[-1,1],[-1,-1],[1,-1]].map(([x, y]) => V.add(V.mul(u, x*s/2), V.mul(w, y*s/2)));
    for (const o of c) this.rod(V.add(a, o), V.add(b, o), r*1.4, m);
    for (let i = 0; i < n; i++) { const p = V.mad(a, D, L*i/n), q = V.mad(a, D, L*(i+1)/n); for (let k = 0; k < 4; k++) { const o = c[k], o2 = c[(k+1)%4]; i%2 ? this.rod(V.add(p, o), V.add(q, o2), r, m) : this.rod(V.add(p, o2), V.add(q, o), r, m); } }
  }
  // layered armour plate: loop of points with normals; sides + bevel + faceted top
  plate(loop, nrm, m, o = {}) {
    const { lift = .3, thick = .3, bevel = .22, bulge = .12, gap = .1, led = null, back = .25 } = o, n = loop.length;
    let c = [0,0,0], cn = [0,0,0]; loop.forEach((p, i) => { c = V.add(c, p); cn = V.add(cn, nrm[i]); }); c = V.mul(c, 1/n); cn = V.norm(cn);
    const inset = (p, d) => { const v = V.sub(c, p), l = V.len(v); return V.mad(p, v, Math.min(.45, d/l)); };
    const base = [], rim = [], top = [];
    loop.forEach((p, i) => { const N = V.norm(V.add(V.mul(nrm[i], .5), cn)); const q = inset(p, gap);
      base.push(V.mad(q, N, lift - back)); rim.push(V.mad(q, N, lift + thick*.45)); top.push(V.mad(inset(p, gap + bevel), N, lift + thick)); });
    const cc = V.mad(c, cn, lift + thick + bulge), em = [K.EDGE, m[1]*1.5, m[2], 1];
    for (let i = 0; i < n; i++) { const j = (i+1)%n, mid = V.mix(rim[i], rim[j], .5), side = V.sub(mid, V.mad(c, cn, lift));
      this.quadO(base[i], base[j], rim[j], rim[i], m, side); this.quadO(rim[i], rim[j], top[j], top[i], em, cn); this.triO(top[i], top[j], cc, [m[0], m[1]*(.86+.28*((i*.618)%1)), m[2], 0], cn); }
    return { rim, top, c: cc, n: cn };
  }
  build(THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 4));
    if (this.x) g.setAttribute('aX', new THREE.Float32BufferAttribute(this.x, 4));
    this.p = this.n = this.m = null; return g;
  }
}

// LED line ribbons, camera facing in the vertex shader with a minimum pixel width (no shimmer at 100 m).
// fx types: 0 edge, 1 antler pulse, 2 seam chase, 3 rune, 4 ring, 5 head line, 6 warm bulbs, 7 deck strip, 8 ferris, 9 tower/steady
export class Led {
  constructor() { this.p = []; this.d = []; this.a = []; this.b = []; this.i = []; this.x = null; this.cnt = 0; }
  extra(v) { if (!this.x) this.x = []; this.cur = v; }
  // pts polyline; o {type,w,mix,seed,s0,gain,closed}
  line(pts, o = {}) {
    const { type = 0, w = .09, mix = 0, seed = 0, s0 = 0, gain = 1, closed = false, total = 0 } = o;
    const P = closed ? [...pts, pts[0]] : pts, n = P.length; let L = 0; for (let i = 1; i < n; i++) L += V.len(V.sub(P[i], P[i-1]));
    let s = 0; const T = total || L || 1;
    for (let i = 0; i < n; i++) {
      if (i) s += V.len(V.sub(P[i], P[i-1]));
      const a = P[Math.max(0, i-1)], b = P[Math.min(n-1, i+1)]; let d = V.norm(V.sub(b, a)); if (closed && (i === 0 || i === n-1)) d = V.norm(V.sub(P[1], P[n-2]));
      for (const sd of [-1, 1]) { this.p.push(...P[i]); this.d.push(...d); this.a.push(s0 + s, (s0 + s)/T, w, mix); this.b.push(sd, type, seed, gain); if (this.x) this.x.push(...this.cur); }
      if (i) { const k = this.cnt + i*2; this.i.push(k-2, k-1, k, k, k-1, k+1); }
    }
    this.cnt += n*2; return s0 + s;
  }
  build(THREE) {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
    g.setAttribute('position', new F(this.p, 3)); g.setAttribute('aDir', new F(this.d, 3)); g.setAttribute('aA', new F(this.a, 4)); g.setAttribute('aB', new F(this.b, 4));
    if (this.x) g.setAttribute('aX', new F(this.x, 4)); g.setIndex(this.i); return g;
  }
}

export const NOISE = /* glsl */`
float h11(float n){ return fract(sin(n)*43758.5453); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

// Dusk and dawn: open-sky colours, ambient light, low sun, morning mist. Needs LIT_UNIFORMS. Everything returns 0 / input unchanged when uDusk = uDawn = 0;
// callers still wrap it in `if(AIRON)` so that the night pays nothing. The guard lets several chunks carry it.
export const AIR = /* glsl */`
#ifndef AIRON
#define AIRON (uDawn+uDusk>.001)
#define DIM (uDim*nightK())
#define SUNA vec2(.7071,-.7071)
#define DUSKA vec2(-.722,-.692)
float nightK(){ return uDawn>.001?1.-.93*smoothstep(.12,.6,uDawn):1.; } // stage light on people and ground goes to sleep in the morning
vec3 sunDir(){ float e=radians(mix(-3.,7.,clamp((uDawn-.4)/.6,0.,1.))); return vec3(SUNA.x*cos(e),sin(e),SUNA.y*cos(e)); }
vec3 sunCol(){ return mix(vec3(1.,.30,.07),vec3(1.,.56,.24),smoothstep(.7,1.,uDawn))*smoothstep(.60,1.,uDawn)*4.2; }
// open sky without disc, clouds and stars
vec3 skyGrad(vec3 d){ float h=max(d.y,0.); vec2 a=normalize(d.xz+1e-5); vec3 c=vec3(0.);
  if(uDusk>.001){ float s=dot(a,DUSKA)*.5+.5, s2=s*s, k=uDusk*uDusk*(3.-2.*uDusk);
    vec3 g=mix(vec3(.042,.056,.105),vec3(.0095,.028,.092),smoothstep(0.,.62,h))+vec3(.050,.022,.040)*(1.-s)*exp(-pow((h-.16)*8.,2.));
    g+=vec3(.80,.25,.045)*exp(-h*13.)*s2*s2*uDusk+vec3(.34,.090,.095)*exp(-pow((h-.10)*8.,2.))*s2*s+vec3(.012,.085,.105)*exp(-pow((h-.27)*5.,2.))*s2; c+=g*k; }
  if(uDawn>.001){ float s=dot(a,SUNA)*.5+.5, s2=s*s, s4=s2*s2, b=smoothstep(-.12,.40,uDawn)*min(1.,uDawn*9.), g=smoothstep(.02,.58,uDawn), u=smoothstep(.52,1.,uDawn);
    vec3 ze=mix(vec3(.021,.046,.112),vec3(.058,.125,.27),u)*b, ho=mix(vec3(.058,.085,.130),vec3(.20,.185,.20),u)*b; vec3 q=mix(ho,ze,smoothstep(0.,mix(.40,.55,u),h));
    q+=vec3(.030,.090,.105)*exp(-pow((h-.24)*5.,2.))*s2*b*(1.-.5*u)+mix(vec3(.80,.21,.030),vec3(.78,.32,.075),u)*exp(-h*mix(15.,7.,u))*s4*g+vec3(.30,.085,.085)*exp(-pow((h-.12)*6.5,2.))*s2*s*g*(1.-.35*u)+vec3(.10,.045,.05)*exp(-h*6.)*(1.-s)*u; c+=q; }
  return c; }
// light arriving from the whole sky
vec3 airAmb(vec3 N){ vec3 E=vec3(0.); if(uDusk>.001){ float k=uDusk*uDusk*(3.-2.*uDusk), w=max(dot(N.xz,DUSKA)*.6+.4,0.); E+=(vec3(.26,.33,.52)*(.62+.38*N.y)+vec3(.80,.29,.12)*w*w)*k; }
  if(uDawn>.001){ float b=smoothstep(-.12,.40,uDawn)*min(1.,uDawn*9.), g=smoothstep(.05,.60,uDawn), u=smoothstep(.52,1.,uDawn), w=max(dot(N.xz,SUNA)*.68+.32,0.); E+=mix(vec3(.24,.36,.64),vec3(.33,.39,.54),u)*(.60+.40*N.y)*b+mix(vec3(.44,.14,.055),vec3(.92,.40,.15),u)*w*w*g; }
  return E; }
// how much of the low sun reaches P: the stage throws a long shadow over the field
float sunVis(vec3 P){ if(P.z<0.) return mix(.25,1.,smoothstep(-30.,58.,P.x)); vec3 S=sunDir(); float t=P.z/-S.z, x=P.x+S.x*t, y=P.y+S.y*t, w=2.5+P.z*.035; float v=1.-smoothstep(60.+w,60.-w,abs(x))*smoothstep(21.+w,21.-w,y)*.93; float tn=S.y/length(S.xz);
  for(int i=0;i<5;i++){ vec4 b=i==0?vec4(0.,70.,6.6,7.4):vec4(i<3?-38.:38.,i==1||i==3?60.:110.,2.,13.8); vec2 e=P.xz-b.xy; float al=-dot(e,SUNA), pe=abs(dot(e,vec2(.7071,.7071))), q=.25+al*.02; if(al>0.) v*=1.-(i==0?.80:.62)*smoothstep(b.z+q,b.z-q,pe)*smoothstep(b.w+q,b.w-q,P.y+al*tn)*smoothstep(0.,b.z,al); } return v; } // FOH and delay towers
vec3 airLight(vec3 P, vec3 N, vec3 V, vec3 alb, float rimK){ vec3 E=airAmb(N), c; vec3 H=normalize(-V+vec3(0.,.12,0.)); float fr=pow(1.-max(dot(N,V),0.),4.)*rimK; c=skyGrad(H)*fr*1.1;
  if(uDawn>.55){ vec3 S=sunDir(), sc=sunCol()*sunVis(P); E+=sc*max(dot(N,S),0.); c+=sc*fr*pow(max(dot(-V,S),0.),3.)*1.1; }
  return alb*E+c; }
// aerial haze plus a knee-high morning mist, both in the colour of the sky behind them
vec3 airFog(vec3 c, vec3 P){ vec3 v=P-uCam; float D=length(v); v/=max(D,.01); float a=exp(-max(uCam.y,0.)*.42), b=exp(-max(P.y,0.)*.42), dy=P.y-uCam.y; float low=abs(dy)<.05?a:(a-b)/(dy*.42);
  float m=smoothstep(.10,.75,uDawn); float k=1.-exp(-D*(.0011*min(1.,uDusk+uDawn*1.5)+.0008*m+.024*m*low*smoothstep(2.,55.,D))); vec3 f=skyGrad(vec3(v.x,.045+max(v.y,0.)*.6,v.z))*.80;
  if(uDawn>.55){ vec3 S=sunDir(); float g=max(dot(v,S),0.); f+=sunCol()*(pow(g,8.)*.035+pow(g,60.)*.09); }
  return mix(c,f,k); }
#endif
`;

// Shared night lighting. Needs world position, normal, view dir. No THREE lights anywhere.
export const LIT_UNIFORMS = `uniform float uTime,uBeat,uBeatPhase,uKick,uEnergy,uMood,uFire,uStrobe,uBreak,uBuild,uDrop,uAwake,uSec,uDim,uCalm,uDusk,uDawn,uWalk; uniform vec3 uColA,uColB,uCam,uFlash;\n`;
export const LIT = AIR + /* glsl */`
float fireFlick(){ return .82+.12*sin(uTime*23.)+.1*sin(uTime*37.3+1.7); }
// light hitting the stage: P world, N normal, V to camera
vec3 stageLight(vec3 P, vec3 N, vec3 V, vec3 alb, float gloss){
  float lvl=(.22+.75*uEnergy)*(.8+.45*uKick)*DIM, h=max(P.y-4.,0.);
  float cell=.5+.5*cos(abs(P.x)*.235+.6); cell=smoothstep(.15,.85,cell);
  vec3 c1=mix(uColB,uColA,cell), c2=mix(uColA,uColB,cell);
  vec3 L1=normalize(vec3(sin(P.x*.45)*.5,-.8,.75)), L2=normalize(vec3(-sign(P.x)*.85,-.12,.35)), L3=normalize(vec3(sign(P.x)*.7,.75,.1));
  float mid=smoothstep(15.,9.,abs(P.x))*smoothstep(4.,9.,h); float d1=max(dot(N,L1)*.9+.1,0.), d2=max(dot(N,L2),0.), d3=max(dot(N,L3),0.);
  float pool=.22+.78*pow(.5+.5*cos(P.x*.82+1.),2.); float f1=mix(exp(-h*.105)*pool,.30,mid), f2=mix(.10+.22*exp(-h*.08),.42,mid);
  vec3 E=vec3(.010,.015,.032)*(.55+.45*N.y)+vec3(.012,.014,.022)*max(dot(N,V),0.);
  E+=(c1*d1*d1*f1*1.5+c2*d2*f2*.55+uColB*d3*mix(.13,.30,mid))*lvl;
  vec3 Lf=normalize(vec3(P.x*.65,7.,7.)-P); float ff=uFire*fireFlick()*mix(.75,.45,mid);
  E+=vec3(1.,.36,.07)*ff*(max(dot(N,Lf)*.8+.2,0.)*2.6*(.35+.65*exp(-h*.04)));
  E+=vec3(.9,.95,1.)*uStrobe*(max(dot(N,normalize(vec3(.1,.35,.9))),0.)*2.2+.1);
  E+=uFlash*(max(dot(N,normalize(vec3(.2,.8,.45))),0.)*.8+.12);
  vec3 c=alb*E;
  float fr=pow(1.-max(dot(N,V),0.),4.);
  vec3 H1=normalize(L1+V),H3=normalize(L3+V); float p=mix(8.,60.,gloss);
  c+=gloss*lvl*(c1*pow(max(dot(N,H1),0.),p)*f1*1.6+uColB*pow(max(dot(N,H3),0.),p)*.6);
  c+=gloss*(vec3(1.,.4,.1)*ff*pow(max(dot(N,normalize(Lf+V)),0.),p)*2.+vec3(1.)*uStrobe*pow(max(dot(N,normalize(V+vec3(0.,.3,.9))),0.),p)*1.5);
  c+=fr*(.25+gloss)*(c2*.35*lvl+vec3(.012,.018,.035));
  if(AIRON) c+=airLight(P,N,V,alb*(.075+.20*uDusk),(.30+gloss*.5)*(.35+.4*uDusk));
  return c;
}
vec3 nightFog(vec3 c, vec3 P, float k){ float d=distance(P,uCam); vec3 f=vec3(.006,.009,.018)+(uColA+uColB)*.006*uEnergy*uDim; float q=(1.-exp(-d*k))*.85; if(AIRON) return airFog(mix(c,f,q*max(0.,1.-uDusk-uDawn*2.)),P); return mix(c,f,q); }
`;

const SOLID_VS = /* glsl */`
attribute vec4 aMat; varying vec3 vP,vO,vN; varying vec4 vM; varying float vD;
#ifdef IRIS
attribute vec4 aX; uniform float uIris;
#endif
void main(){ vec3 p=position,n=normal; vO=position; vM=aMat;
#ifdef IRIS
  { float a=uIris*aX.w, c=cos(a), s=sin(a); vec2 q=p.xy-aX.xy; p.xy=aX.xy+vec2(c*q.x-s*q.y,s*q.x+c*q.y)+normalize(aX.xy)*max(a-1.2,0.)*3.6; n.xy=vec2(c*n.x-s*n.y,s*n.x+c*n.y); }
#endif
  vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; vN=mat3(modelMatrix)*n; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const SOLID_FS = LIT_UNIFORMS + /* glsl */`
varying vec3 vP,vO,vN; varying vec4 vM; varying float vD;
` + NOISE + LIT + /* glsl */`
vec3 bump(vec3 P, vec3 N, float h){ vec3 dx=dFdx(P),dy=dFdy(P); vec3 r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-g+1e-9); }
void main(){
  vec3 N=normalize(vN), V=normalize(uCam-vP); if(!gl_FrontFacing) N=-N; float k=floor(vM.x+.5), near=1./(1.+vD*vD*.0006);
  vec3 alb; float gloss=.15; vec3 em=vec3(0.); vec3 q=vO+vM.z*17.;
  float n1=vn3(q*.9), n2=vn3(q*vec3(4.3,3.1,4.3));
  #ifndef LOW
  float n3=vn3(q*17.); 
  #else
  float n3=n2;
  #endif
  if(k<.5){ // basalt: strata, cracks, lichen
    float cr=abs(vn3(q*vec3(1.6,.55,1.6)+n1*1.7)-.5); cr=smoothstep(.0,.055,cr); float st=.5+.5*sin(q.y*2.2+n1*5.);
    alb=mix(vec3(.17,.175,.2),vec3(.42,.42,.44),n1*.6+n2*.45)*(.72+.28*st)*mix(.35,1.,cr); alb=mix(alb,vec3(.33,.37,.24),smoothstep(.62,.8,n2*n1*1.9)*.6);
    N=bump(vP,N,(n1*.5+n2*.12+n3*.02*near+cr*.05)*.8*near); gloss=.12+.25*n1;
  } else if(k<1.5){ alb=vec3(.13,.135,.15)*(.7+.6*n2); gloss=.55*n2+.2; }
  else if(k<2.5){ // antler: long grain, iron-dark grooves, pale worn ridges
    float g=vn3(q*vec3(2.2,2.2,2.2)+vec3(0.,n1*3.,0.)); float gr=abs(sin((q.x+q.y*1.3)*3.1+n1*9.+n2*2.)); alb=mix(vec3(.16,.14,.13),vec3(.66,.58,.48),g*.75+.25*n2)*(.55+.45*gr);
    N=bump(vP,N,(gr*.05+n2*.10+n3*.02)*near); gloss=.35;
  } else if(k<3.5){ // skull armour: forged iron-bone with hammered dents and scratches
    float sc=smoothstep(.72,.8,vn3(q*vec3(14.,1.2,3.)+4.))*.5; alb=mix(vec3(.24,.235,.25),vec3(.56,.52,.49),n1*.55+n2*.35+sc)*(.75+.35*n3); alb=mix(alb,vec3(.30,.13,.07),smoothstep(.55,.85,n1*n2*2.1)*.5);
    N=bump(vP,N,(n1*.16+n2*.05+n3*.008*near)*near); gloss=.45+.3*n2;
  } else if(k<4.5){ alb=vec3(.055,.057,.062)*(.8+.4*n2); gloss=.22; }
  else if(k<5.5){ // ember core seen through armour gaps
    float b=.35+.65*vn3(q*.8+vec3(0.,-uTime*.6,0.)); float pul=.12+.25*uEnergy+.9*uKick*uDrop+.5*uBuild*uBuild+uAwake*1.2; alb=vec3(.10,.095,.10)*(.6+.8*n2); gloss=.4;
    float ve=abs(vn3(q*vec3(1.5,1.1,1.5)+n1)-.5); float vein=smoothstep(.085,.0,ve)+.35*smoothstep(.2,.0,ve); em=mix(uColA,vec3(1.,.25,.03),.4)*(vein*b*2.6+.05)*pul*uDim*vM.w;
  } else if(k<6.5){ alb=vec3(.7,.68,.65)*(.55+.6*n2); gloss=.8; N=bump(vP,N,n2*.05*near); }
  else { alb=vec3(.5,.36,.2); em=vec3(1.,.55,.2)*vM.w; }
  alb*=vM.y; if(k>1.5&&k<2.5) alb*=2.1;
  if(uDawn>.001) em*=1.-.93*smoothstep(.2,.7,uDawn);
  vec3 c=stageLight(vP,N,V,alb,gloss)+em;
  #ifndef LOW
  c=nightFog(c,vP,.0016);
  #else
  if(AIRON) c=airFog(c,vP);
  #endif
  gl_FragColor=vec4(c,1.);
}`;
export function solidMaterial(THREE, U, own, defs = {}, side) {
  return new THREE.ShaderMaterial({ vertexShader: SOLID_VS, fragmentShader: SOLID_FS, uniforms: { ...U, ...own }, defines: defs, side: side ?? THREE.DoubleSide });
}

const LED_VS = /* glsl */`
attribute vec3 aDir; attribute vec4 aA,aB; varying vec4 vA,vB; varying float vF,vY; varying vec3 vW; uniform float uResH; uniform vec3 uCam;
#ifdef IRIS
attribute vec4 aX; uniform float uIris;
#endif
void main(){ vec3 p=position,d=aDir;
#ifdef IRIS
  { float a=uIris*aX.w, c=cos(a), s=sin(a); vec2 q=p.xy-aX.xy; p.xy=aX.xy+vec2(c*q.x-s*q.y,s*q.x+c*q.y)+normalize(aX.xy)*max(a-1.2,0.)*3.6; d.xy=vec2(c*d.x-s*d.y,s*d.x+c*d.y); }
#endif
  vec3 w=(modelMatrix*vec4(p,1.)).xyz; d=normalize(mat3(modelMatrix)*d); vec3 e=uCam-w; float D=length(e); e/=D;
  vec3 s=cross(d,e); s/=max(length(s),.08); float px=2.*D/(projectionMatrix[1][1]*uResH), hw=min(aA.z*1.9,D*.010), m=px*1.15; float W=max(hw,m); vF=mix(1.,hw/W,.55);
  w+=s*aB.x*W+e*min(.18,D*.02); vW=w; vA=aA; vB=aB; vY=aB.x; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const LED_FS = LIT_UNIFORMS + `varying vec4 vA,vB; varying float vF,vY; varying vec3 vW;\n` + NOISE + /* glsl */`
uniform float uWake; // embers that climb from the skull to the tips while the field stomps him awake
void main(){ float lq=1.; if(uDawn>.001) lq=1.-.95*smoothstep(.12,.55,uDawn); if(uWalk>.001) lq*=exp(-uWalk*.010*distance(vW,uCam)); float t=vB.y, s=vA.x, u=vA.y, sd=vB.z, base=0., pk=0., mx=vA.w; float br=.5+.5*sin(uTime*1.3+sd*6.283+s*.12);
  float quiet=mix(.10,.42,br);
  float alt=step(.5,fract(sd*2.7+floor(uBeat*.5)*.5+floor(uBeat*.125)*.31)); alt=mix(1.,mix(.10,1.,alt),uEnergy); // half the seams rest
  if(t<.5){ base=(quiet+.2*uDrop)*alt; pk=alt*uKick*uDrop*.9+step(.5,fract(s*.25-uBeat+sd))*.4*uEnergy; }
  else if(t<1.5){ // antler: pulses leave the skull on every beat, fill up during the build
    float ph=fract(uBeat-u*1.6); float p1=pow(1.-ph,7.); float ph2=fract(uBeat*.25-u*.9+sd*.2); float p2=pow(1.-ph2,18.);
    float fill=smoothstep(u-.02,u+.02,uBuild*1.05)*step(.001,uBuild); float sp=step(.965,h21(vec2(floor(s*3.),floor(uTime*9.)+sd*40.)));
    base=.14+.30*uEnergy+.22*uDrop+fill*(.7+.6*uKick); pk=p1*(.25+1.6*uDrop+.5*uEnergy)*(1.-uBreak*.8)+p2*uBreak*1.6+sp*(uBreak*1.2+uBuild*2.)+uAwake*.8; mx=mix(vA.w,1.-vA.w,smoothstep(.2,1.,u)); }
  else if(t<2.5){ float ph=fract(s*.14-uBeat*.5+sd); float c=pow(ph,6.); base=(quiet*.5+.12*uEnergy)*alt; pk=alt*c*(.5+1.3*uEnergy)+uBuild*step(.5,fract(s*.5-uBeat*(1.+3.*uBuild)))*1.2; mx=step(.5,fract(sd*3.+floor(uBeat/8.)*.5)); }
  else if(t<3.5){ float b2=pow(.5+.5*sin(uTime*.8+sd*9.),3.); base=.25+.9*b2; pk=uKick*uEnergy*step(.6,fract(sd*7.+floor(uBeat)*.37))*1.4; }
  else if(t<4.5){ float seg=floor(u*48.); float ch=fract(u*3.-uBeat*.25*(1.+uDrop)+sd); base=.18+.25*uEnergy; pk=pow(ch,5.)*(.6+1.6*uDrop+uBuild)+step(.7,h21(vec2(seg,floor(uBeat*2.)+sd*9.)))*uDrop*.8; mx=mix(vA.w,1.-vA.w,step(.5,fract(u*6.+uBeat*.125))); }
  else if(t<5.5){ base=.34+.22*uEnergy+.12*br; pk=uKick*(uDrop*1.5+.4*uEnergy)*(.6+.4*pow(1.-fract(uBeatPhase-u*.5),2.))+uAwake*1.3+uBuild*uBuild*.8*mix(step(.5,fract(uBeat*4.*uBuild)),.5,uCalm); }
  else if(t<6.5){ float d=abs(fract(s*1.2)-.5); float b=smoothstep(.22,.05,d); float nr=smoothstep(60.,25.,distance(vW,uCam)); if(nr>0.) b=mix(b,smoothstep(1.,.35,length(vec2(d*5.6,vY)))*1.25,nr); gl_FragColor=vec4(vec3(1.,.55,.2)*b*2.2*mix(lq,1.,.25)*(1.-vY*vY)*vF*vB.w*(.85+.15*sin(uTime*3.+floor(s*1.2)*2.4)),1.); return; }
  else if(t<7.5){ float c=step(.55,fract(s*.09-uBeat*.5*sign(vW.x+.001)+.5)); base=.25; pk=c*(.4+uEnergy)+uKick*uDrop*.8; mx=c; }
  else if(t<8.5){ float a=fract(u*6.-uTime*.18+sd); float r=step(.5,fract(sd*2.+uTime*.12)); base=.5; pk=pow(a,3.)*1.6+.5*sin(uTime*1.7+sd*12.)+.4*uKick; mx=mix(vA.w,1.-vA.w,r); }
  else { base=.7+.2*br; pk=uKick*uEnergy*.4; }
  if(uCam.z<0.&&vW.z>uCam.z&&vW.z<3.) { base*=.28; pk*=.28; } // seen from the booth
  float core=1.-vY*vY; core*=core; float I=(base*1.25+max(pk,0.)*1.55)*uDim*vB.w*vF;
  vec3 c=mix(uColA,uColB,smoothstep(.42,.58,mx)); c=c/max(max(c.r,max(c.g,c.b)),.25); c=mix(c,vec3(1.),.02+.42*smoothstep(1.1,2.8,pk)*core);
  gl_FragColor=vec4(c*I*lq*(core*2.+.25*(1.-abs(vY))),1.);
  if(uWake>.001&&t>.5&&t<1.5){ float on=smoothstep(uWake+.01,uWake-.05,u), edge=on*smoothstep(uWake-.16,uWake-.02,u); gl_FragColor.rgb+=mix(vec3(1.,.20,.025),vec3(1.,.72,.34),edge)*on*(.55+1.6*edge+.12*sin(uTime*7.+sd*30.+s))*(core*2.+.2)*vF*vB.w; } }`;
export function ledMaterial(THREE, U, own, defs = {}) {
  return new THREE.ShaderMaterial({ vertexShader: LED_VS, fragmentShader: LED_FS, uniforms: { ...U, ...own }, defines: defs, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}

// Uniforms owned by stage/world, refreshed from S. One object per ctx, shared by both modules.
export const SEC = { gate:0, intro:1, break:2, build:3, drop:4, raw:5, drop2:6, warm:1, hush:2, dawn:2 };
export function ownUniforms(THREE, ctx) {
  if (ctx._own) return ctx._own;
  const size = new THREE.Vector2(), u = { uDrop:{value:0}, uAwake:{value:0}, uSec:{value:0}, uDim:{value:1}, uResH:{value:540}, uCalm:{value:0}, uWake:{value:0} };
  let stamp = -1;
  const upd = dt => { const S = ctx.S; if (stamp === S.time) return; stamp = S.time;
    const d = S.section === 'drop' || S.section === 'drop2' ? 1 : S.section === 'raw' ? .85 : 0, k = 1 - Math.exp(-dt * (d > u.uDrop.value ? 14 : 3));
    u.uDrop.value += (d - u.uDrop.value) * k; u.uAwake.value = S.awake || 0; u.uSec.value = SEC[S.section] ?? 0; u.uCalm.value = S.calm ? 1 : 0; u.uWake.value = S.wake || 0;
    const dim = 1 - (S.blackout || 0); u.uDim.value += (dim - u.uDim.value) * (1 - Math.exp(-dt * 18));
    ctx.renderer.getDrawingBufferSize(size); u.uResH.value = size.y; };
  return ctx._own = { u, upd };
}

// Canvas atlas: 4 cells 256x256 [H, I, S, elk emblem]. R = crisp, G = soft glow.
export function makeAtlas(THREE, ctx) {
  if (ctx._atlas) return ctx._atlas;
  const W = 1024, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently:true });
  const poly = (ox, pts) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(ox+x, y) : c.moveTo(ox+x, y)); c.closePath(); c.fill(); };
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff';
  // H: two blades with a broken crossbar
  poly(0, [[34,14],[84,34],[84,226],[34,244]]); poly(0, [[222,14],[172,34],[172,226],[222,244]]); poly(0, [[92,112],[128,132],[164,112],[164,142],[128,164],[92,142]]);
  // I: single blade with thorns
  poly(256, [[100,14],[156,14],[150,96],[182,128],[150,160],[156,242],[100,242],[106,160],[74,128],[106,96]]);
  // S: lightning
  poly(512, [[214,14],[92,22],[38,92],[70,134],[158,140],[142,182],[40,232],[166,238],[220,166],[186,112],[104,106],[120,72]]);
  // elk emblem
  const E = (pts) => { poly(768, pts); poly(768, pts.map(([x, y]) => [256-x, y])); };
  E([[128,92],[104,86],[96,108],[106,136],[112,176],[102,204],[112,236],[128,244]]);
  E([[92,98],[66,92],[56,102],[88,114]]);
  E([[112,84],[92,74],[70,74],[44,62],[20,34],[12,8],[26,26],[34,10],[42,38],[54,12],[60,48],[74,20],[78,56],[92,30],[94,62],[116,74]]);
  c.fillStyle = '#000'; E([[122,112],[104,120],[118,126]]); E([[116,212],[107,208],[113,222]]);
  const img = c.getImageData(0, 0, W, H), src = new Uint8ClampedArray(img.data.length);
  src.set(img.data); c.filter = 'blur(9px)'; c.drawImage(cv, 0, 0); const bl = c.getImageData(0, 0, W, H).data;
  const d = new Uint8Array(W*H*4); for (let i = 0; i < W*H; i++) { const y = H-1-(i/W|0), x = i%W, j = (y*W+x)*4; d[j] = src[i*4]; d[j+1] = bl[i*4]; d[j+3] = 255; }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return ctx._atlas = t;
}
