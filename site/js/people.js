// Festival people: one parametric body, skinned to the 16-bone skeleton in dances.js.
//  createPersonGeometry(THREE, 'low'|'near'|'hero')  indexed geometry: position, normal, aB (boneA, boneB, weightB), aC (part, cloth offset, u, v)
//  PEOPLE_VS / PEOPLE_FS  outfit variants, body morphs, skin / fabric / face shading (used by the crowd and by the avatar)
//  createAvatar(THREE, ctx)  the player's own figure with optional flag and carrier
import { ownUniforms, makeAtlas } from './stage-lib.js';
import { FIELD } from './world-lib.js';
import { WOODS } from './woods-lib.js';
import { poseBones, ID, bakeDances, DANCE_GLSL, FIST_GLSL } from './dances.js';
import { PT, table, levels, angles, ss, g2, TOP, HIP, LEG, ARM } from './people-lib.js';
import { buildBody, HAND_VS } from './people-body.js';
import { buildHead, HEAD_VS, HEAD_FS } from './people-head.js';
export { PT };
const { sin, cos, abs, min, max, pow, exp, PI, hypot, sign } = Math;

// --- mesh builder: closed lofts with shared vertices and smooth normals
class Body {
  constructor() { this.p = []; this.b = []; this.c = []; this.i = []; this.x = []; }
  vert(p, b, c, x = null) { this.p.push(p); this.b.push(b); this.c.push(x?.c ? [c[0], ...x.c] : c); this.x.push(x); return this.p.length-1; }
  face(a, b, c, flip) { flip ? this.i.push(a, c, b) : this.i.push(a, b, c); }
  // rows: array of arrays of points (same length, closed ring), bottom to top or any direction; o.ex(j, k) optional per vertex data { n, k, f, g, c } (see people-body.js), k undefined = cap centre
  loft(rows, bone, part, off, o = {}) { const { flip = false, capA = true, capB = true, ex } = o, n = rows[0].length, id = rows.map((r, j) => r.map((p, k) => this.vert(p, bone(p, j), [part, typeof off === 'function' ? off(p, j) : off, k/n, j/(rows.length-1)], ex?.(j, k))));
    for (let j = 0; j < rows.length-1; j++) for (let k = 0; k < n; k++) { const k2 = (k+1)%n, a = id[j][k], b = id[j][k2], c = id[j+1][k2], d = id[j+1][k]; this.face(a, b, c, flip); this.face(a, c, d, flip); }
    const cap = (j, f) => { const c = [0,0,0]; for (const p of rows[j]) for (let q = 0; q < 3; q++) c[q] += p[q]/n; const m = this.vert(c, bone(c, j), [part, typeof off === 'function' ? off(c, j) : off, .5, j/(rows.length-1)], ex?.(j)); for (let k = 0; k < n; k++) this.face(id[j][(k+1)%n], id[j][k], m, f); };
    if (capA) cap(0, flip); if (capB) cap(rows.length-1, !flip); return id; }
  build(THREE) { const N = this.p.map(() => [0,0,0]), I = this.i, P = this.p; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [P[I[t]], P[I[t+1]], P[I[t+2]]], u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]], n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; for (const q of [I[t], I[t+1], I[t+2]]) for (let k = 0; k < 3; k++) N[q][k] += n[k]; }
    const X = this.x, nrm = N.map((n, i) => { const m = X[i]?.n || n, l = hypot(...m) || 1; return m.map(x => x/l); }), g = new THREE.BufferGeometry(), set = (name, a, k) => g.setAttribute(name, new THREE.Float32BufferAttribute(a.flat(), k));
    set('position', P, 3); set('normal', nrm, 3); set('aB', this.b, 3); set('aC', this.c, 4); set('aF', X.map(x => x?.f || [0,0,0,0]), 4); set('aG', X.map(x => x?.g || [0,0,0]), 3); set('aK', X.map((x, i) => x?.k || nrm[i]), 3);
    // two groups: 0 = the body, closed shells that can be drawn with back faces culled and without discard; 1 = head, hair, headwear (thin sheets, both sides)
    const C = this.c, hd = t => { const p = C[I[t]][0]; return p > 4.5 && p < 12.5 || p > 15.5 && p < 29.5; }, A = [], Z = [], Q = []; for (let t = 0; t < I.length; t += 3) { const q = [I[t], I[t+1], I[t+2]]; (hd(t) ? Z : A).push(...q); if (C[q[0]][0] < 1.5 && q.every(i => P[i][1] > 1.27 && P[i][1] < 1.50 && abs(P[i][0]) > .07)) Q.push(...q); }
    g.setIndex([...A, ...Z, ...Q]); g.addGroup(0, A.length, 0); g.addGroup(A.length, Z.length, 1); g.addGroup(A.length + Z.length, Q.length, 2); g.setDrawRange(0, A.length + Z.length); return g; } // 2 = the shoulders again, see personMaterials
}
// ~90 triangles for the far crowd, same skeleton
function farPerson(THREE) { const B = new Body(), r4 = (y, w, f, b, cx = 0, cz = 0, n = 4, sd = 1) => Array.from({ length:n }, (_, i) => { const a = (i+.5)/n*2*PI; return [sd*(cx + w*sin(a)*1.25), y, cz + (cos(a) > 0 ? f : b)*cos(a)*1.25]; });
  B.loft([r4(.84,.175,.115,.13), r4(1.10,.155,.105,.10), r4(1.42,.195,.10,.11), r4(1.50,.06,.05,.06)], p => p[1] < .9 ? [0,0,0] : p[1] < 1.2 ? [1,1,0] : [2,2,0], PT.TOP, 0, { capA:false, capB:false });
  B.loft([r4(1.50,.045,.045,.05), r4(1.60,.068,.078,.08), r4(1.72,.076,.082,.098), r4(1.80,.035,.04,.05)], () => [3,3,0], PT.HEAD, 0, { capA:false });
  for (const [s, t, a] of [[1,10,4],[-1,13,7]]) { const f = { flip:s < 0 }; B.loft([r4(.02,.050,.13,.06,.10,.01,3,s), r4(.49,.060,.062,.058,.098,.01,3,s), r4(.93,.085,.095,.10,.092,0,3,s)], p => p[1] > .6 ? [t,t,0] : p[1] > .3 ? [t,t+1,.5] : [t+1,t+2,.6], PT.LEG, 0, { ...f, capB:false });
    B.loft([r4(.74,.018,.035,.03,.222,.01,3,s), r4(1.14,.042,.044,.044,.224,0,3,s), r4(1.45,.052,.052,.058,.195,0,3,s)], p => p[1] > 1.3 ? [a,a,0] : p[1] > 1 ? [a,a+1,.5] : [a+2,a+2,0], PT.ARM, 0, f); }
  return B.build(THREE); }

export function createPersonGeometry(THREE, detail = 'near') {
  if (detail === 'far') return farPerson(THREE);
  const B = new Body(), close = detail === 'close', closelow = detail === 'closelow', hero = detail === 'hero' || close, low = detail === 'low', D = (l, n, h) => hero ? h : low ? l : n;
  const ring = (T, y, A, sd = 1, sq = .92) => { const [, cx, cz, w, f, b] = T(y); return A.map(a => { const s = sin(a), c = cos(a); return [sd*(cx + w*sign(s)*pow(abs(s), sq)), y, cz + (c > 0 ? f : b)*sign(c)*pow(abs(c), sq)]; }); };
  buildBody(B, { THREE, detail, hero, low, close, closelow, near:detail === 'near', D });
  buildHead(B, { THREE, detail, hero, low, close, closelow, D, ring });
  // --- phone in the right hand, screen towards the face
  { const bx = (w, h, y, z) => [[-w,-h],[w,-h],[w,h],[-w,h]].map(([x, q]) => [-.231 + x, y + q, z]); B.loft([bx(.0365, .074, .768, .0445), bx(.0365, .074, .768, .0365)], () => [9, 9, 0], PT.PHONE, 0, { flip:true }); }
  return B.build(THREE);
}

// ---------------------------------------------------------------------------------------------------------------- shaders
// look: x sex (1 = woman), y top 0 tank 1 tee 2 hoodie 3 open vest 4 bare chest / crop top 5 track jacket, z bottoms 0 track pants 1 shorts 2 cargo, w head 0 buzz 1 short 2 ponytail 3 long 4 cap 5 bucket hat 6 cap + long hair
export const LOOK = /* glsl */`
float hsh(vec4 r, float k){ return fract(sin(dot(r,vec4(12.9898,78.233,37.719,51.13))+k*17.23)*43758.5453); }
vec4 lookOf(vec4 r){ float f=step(hsh(r,1.),.40), t=hsh(r,2.), b=hsh(r,3.), h=hsh(r,4.); float top=t<.24?0.:t<.62?1.:t<.72?2.:t<.80?3.:t<.93?4.:5.; float bot=b<.52?0.:b<.76?1.:2.; if(top>4.5) bot=0.;
  float hd=f>.5?(h<.40?2.:h<.74?3.:h<.84?4.:h<.94?5.:6.):(h<.26?0.:h<.60?1.:h<.80?4.:h<.94?5.:h<.97?3.:1.); return vec4(f,top,bot,hd); }
`;
// Shared by both stages: where a garment covers the torso. Signed distance (metres, > 0 inside the cloth) in rest space; hsh keys 60-79 belong to the body.
const COVER = /* glsl */`
float fatOf(vec4 r, float f){ float h=hsh(r,60.); return h<.80?mix(-.32,.20,h*1.25):mix(.20,f>.5?.65:.85,(h-.8)*5.); }
float coverTop(vec3 o, vec4 L, vec4 r){ float top=L.y,f=L.x,ax=abs(o.x),y=o.y; if(top>3.5&&top<4.5&&f<.5) return -1.;
  if(top>.5&&top<2.5||top>4.5) return max(length(vec2(ax,o.z*1.17))-.0775,1.41-y); // round neck
  if(top>2.5&&top<3.5){ float w=o.z>0.?ax-.040-.030*smoothstep(1.02,1.40,y):.2; return min(min(w,.128-.014*f-ax+.6*step(y,1.31)),1.515-.25*o.z-y); }
  float nk; if(o.z>0.){ float a=mix(1.372,1.350,f),k=mix(23.,20.,f); nk=(a+k*ax*ax-y)/sqrt(1.+4.*k*k*ax*ax); } else { float k=9.; nk=(1.435+k*ax*ax-y)/sqrt(1.+4.*k*k*ax*ax); }
  float q=clamp((1.415-y)/.125,0.,1.), lim=mix(.106,.091,f)+.075*q*q*q; float c=min(nk,y<1.285?1.:lim-ax); if(top>3.5) c=min(c,y-1.212); return c; }
`;
// Every vertex shader that draws people: include BODY_VS (needs uBeat), optionally set gFace / gGaze / gHead, call dress(), skin, then bodyOut(position, rnd, look, aC).
// Before BODY_VS: FIELD. Afterwards set vP, vN and call bodyOut(): colours, light terms that change slowly over a person and the fog are worked out here, once per vertex.
const VARY = /* glsl */`
varying vec3 vP,vN; varying vec4 vO,vC,vLt,vPo,vFog; flat varying vec4 vR,vL,vFace,vPA,vPB,vPC; flat varying vec2 vGaze;
// vP world, vN normal, vO rest position + bend of the joint, vC part info, vR rnd, vL look | vLt share of colour A in the stage hue, in the left lamp, stage level with distance, strobe fall-off | vPo pools of light, sun on this spot
// vFog colour added by the air, share of the own colour left | vPA skin colour, fat | vPB main colour of the part (shirt, trousers, hair) + its hash | body: vPC trim; head: vPC dyed hair colour, hair style (+100 = dyed)
`;
const PAINT = /* glsl */`
vec3 skinOf(vec4 r){ float t=hsh(r,11.); return t<.62?mix(vec3(.50,.315,.225),vec3(.40,.235,.155),t/.62):t<.84?vec3(.27,.145,.085):vec3(.12,.062,.040); }
void paint(vec4 r, vec4 L, float part){ float top=floor(L.y+.5),bot=floor(L.z+.5); vec3 skin=skinOf(r), hair=vec3(.030,.018,.010); float cc=hsh(r,13.), pc=hsh(r,15.);
  vec3 shirt=cc<.62?vec3(.018,.018,.021)+.014*hsh(r,14.):cc<.70?vec3(.32,.31,.30):cc<.77?vec3(.17,.012,.012):cc<.82?vec3(.012,.028,.080):cc<.87?vec3(.05,.065,.035):cc<.91?vec3(.34,.13,.010):cc<.95?vec3(.16,.02,.09):vec3(.015,.10,.095);
  vec3 pant=bot<.5?(pc<.72?vec3(.016,.016,.020):pc<.86?vec3(.018,.026,.06):vec3(.13,.012,.014)):bot<1.5?(pc<.5?vec3(.020,.022,.026):pc<.8?vec3(.055,.062,.040):vec3(.10,.10,.105)):(pc<.55?vec3(.045,.050,.034):vec3(.030,.042,.075)); vec3 trim=pc<.45?vec3(.62):pc<.7?mix(uColA,vec3(.6),.25)*.7:vec3(.55,.05,.03); if(top>4.5) shirt=pant;
  #ifdef AVATAR
  skin=vec3(.47,.29,.20); shirt=vec3(.019,.019,.022); pant=vec3(.017,.017,.021); trim=vec3(.72); pc=.1; cc=.1; if(r.x>2.){ shirt=vec3(.06,.065,.07); pant=vec3(.03,.035,.05); hair=vec3(.10,.055,.025); }
  #endif
  vPA=vec4(skin,fatOf(r,L.x)); vPC=vec4(trim,0.);
  #ifndef BODYONLY
  if(isHead(part)){ hair=hairCol(r,hair); float dy=hsh(r,44.); vPB=vec4(hair,dy); vPC=vec4(dyeCol(r,hair),styleOf(L,r)+(dy<.13?100.:0.)); return; }
  #endif
  vPB=part>2.5&&part<3.5?vec4(pant,pc):vec4(shirt,cc); }
`;
export const BODY_VS = LOOK + WOODS + COVER + HAND_VS + HEAD_VS + VARY + PAINT + (HEAD_VS.includes('void headTurn') ? '' : 'void headTurn(inout vec3 p, inout vec3 n){}\n') + /* glsl */`
attribute vec4 aF; attribute vec3 aG,aK; // delta to the female surface + fat thickness, female normal delta, cloth normal
void bodyOut(vec3 rest, vec4 r, vec4 L, vec4 c){ vO=vec4(rest,min(gBend,1.)); vR=r; vL=L; vC=c; vFace=gFace; vGaze=gGaze; paint(r,L,c.x);
  float z=max(vP.z,0.), fall=1./(1.+z*z*.00040), lvl=(.18+.80*uEnergy)*(.62+.75*uKick)*DIM; vLt=vec4(smoothstep(.15,.85,.5+.5*sin(abs(vP.x)*.075-vP.z*.03+floor(uBeat/4.)*1.7)),smoothstep(.3,.7,.5+.5*sin(uBeat*.19635+vP.x*.03)),lvl*fall,fall);
  vPo=vec4(pools(vP.xz),0.); vFog=vec4(0.,0.,0.,1.); // the air: c -> c*vFog.w + vFog.rgb
  if(AIRON){ if(uDawn>.55) vPo.w=sunVis(vP); vec3 a=airFog(vec3(0.),vP), b=airFog(vec3(1.),vP); vFog=vec4(a,b.g-a.g); }
  if(uWalk>.001){ vec3 v=vP-uCam; float D=length(v), w=(1.-exp(-D*mix(.032,.016,uDawn)))*uWalk; vFog=vec4(mix(vFog.rgb,woodsGlow(v/max(D,.01)),w),vFog.w*(1.-w)); } }
// body and outfit morph in rest space; returns false when the part is not worn
bool dress(inout vec3 p, inout vec3 n, vec4 c, vec4 L, vec4 r, float fist, float phone){
  float part=c.x, f=L.x, top=L.y, y=p.y, sd=sign(p.x), ax=abs(p.x);
  #ifndef BODYONLY
  if(isHead(part)){ bool w=headWear(p,n,c,L,r); headTurn(p,n); return w; }
  #endif
  #ifndef HEADONLY
  if(part>12.5&&part<15.5){ if(part<13.5){ if(top!=2.) return false; n=normalize(n+f*aG); p+=f*aF.xyz+n*aF.w*fatOf(r,f)+vec3(aK.x,0.,aK.z)*.010; } else if(part<14.5){ if(hsh(r,7.)>.09) return false; } else if(part<15.5) return phone>.5; }
  float fat=fatOf(r,f), mus=hsh(r,61.), loose=hsh(r,6.);
  if(part>13.5&&part<14.5||part>30.5&&part<31.5){ if(hsh(r,7.)>.09) return false; bool cl=top>.5&&top<3.5||top>4.5; n=normalize(n+f*aG); p+=f*aF.xyz+n*aF.w*fat; vec3 d=normalize(vec3(p.x,0.,p.z+.006)); if(part<14.5) d=vec3(0.,0.,1.); p+=d*(cl||top<.5?mix(c.y,c.z,f)*(top<.5?smoothstep(1.30,1.08,y):1.)+.004+.006*step(1.5,top)+.008*loose*smoothstep(1.25,1.1,y):.002); return true; }
  if(part<1.5||part>2.5&&part<3.5){ vec3 k=normalize(aK+f*aG*.55), o=p; float ds=mix(c.y,c.z,f); n=normalize(n+f*aG); p+=f*aF.xyz+n*aF.w*fat; 
    if(part<.5){ float cv=coverTop(o,L,r), m=top>.5&&top<2.5||top>4.5?smoothstep(.004,.050,cv):smoothstep(-.012,.024,cv), lo=smoothstep(1.12,.88,y), off; vec3 d=normalize(mix(vec3(p.x,0.,p.z+.006),n,smoothstep(1.28,1.38,y)));
      if(top<.5) off=mix(.004,ds+.006*loose*(1.-f)*(1.-.6*lo),smoothstep(1.30,mix(1.12,1.08,f),y)); // tank: tight on the chest, hangs from there
      else if(top<1.5) off=ds+(.002+.012*loose*(1.-.5*f))*smoothstep(1.34,1.16,y)*mix(1.,.45,lo); 
      else if(top<2.5) off=ds+.006+.005*smoothstep(1.36,1.26,y)+.008*exp(-pow((y-1.00)/.07,2.))-.005*smoothstep(.89,.86,y); // hoodie bags over its rib
      else if(top<3.5) off=ds+.007+.002*lo; else if(top<4.5) off=.0035; else off=ds+.004+.007*exp(-pow((y-.98)/.06,2.))-.003*smoothstep(.89,.86,y);
      off+=(L.z>1.5?.010:L.z>.5?.008:.002)*lo; if(top>3.5&&top<4.5&&y<1.0){ p.xz*=.80; p.y=max(p.y,.93); } else { if(top>2.5&&top<3.5&&y<1.02) p.xz*=mix(1.,.80,(1.-m)*smoothstep(1.02,.985,y)); p+=d*off*m; n=normalize(mix(n,k,m*(top<.5?mix(.45,1.,lo):top>3.5&&top<4.5?.45:1.))); if(top<1.5) p.y+=lo*(top>.5?.030-.055*loose*(1.-.4*f):.012); p.xz+=vec2(sin(uBeat*3.1416+p.z*5.),cos(uBeat*3.1416+p.x*5.))*.0045*lo*m; } }
    else if(part<1.5){ float up=smoothstep(1.42,1.32,y)*smoothstep(.885,1.0,y); p+=n*(.008*fat+(1.-f)*.007*(mus-.35))*up; bool lng=top>1.5&&top<2.5||top>4.5; float off=0.;
      if(lng){ off=ds+(top<2.5?.006:.004); if(y<.917) off*=.35; } else if(top>.5&&top<1.5&&y>1.2502){ float h=smoothstep(1.33,1.2505,y); off=ds+(.009+.012*loose*(1.-.5*f))*h*h; p.y-=(.030+.035*loose*(1.-f))*h; } if(off>0.){ p+=n*off; n=k; } }
    else { float off=0.; bool sh=L.z>.5&&L.z<1.5; if(!sh) off=L.z<.5?ds:ds*1.22+.006*smoothstep(.98,.85,y); else if(y>.5002){ float h=smoothstep(.62,.5005,y); off=ds+.004+.016*h; p.y-=(.075*hsh(r,62.)-.035*f)*h; }
      if(off>0.){ p+=n*off; n=k; } if(y>.95&&(top<2.5||top>4.5)) p.xz*=mix(1.,.86,smoothstep(.95,.98,y)); } }
  else if(part>31.5){ if(top!=2.) return false; p+=f*aF.xyz; p.z+=.012+.006*c.y; p.x+=sin(uBeat*3.1416)*.004*smoothstep(1.44,1.30,y); }
  else if(part>29.5){ { if(top<.5||top>2.5&&top<4.5) return false; n=normalize(n+f*aG); p+=f*aF.xyz+n*aF.w*fat; float v=c.y; if(top>1.5){ p.y+=v*(top>4.5?.040:.022); p+=normalize(vec3(n.x,0.,n.z+1e-4))*(.004+.008*v); } else if(L.x>.5||hsh(r,72.)<.3) p+=vec3(n.x,0.,n.z)*.001; } }
  else if(part<2.5){ bool pal=c.y<.5; n=normalize(n+f*aG); if(!pal){ vec3 w=vec3(sd*.225,.79,.004); p=w+(p-w)*vec3(1.,1.,1.); } handPose(p,n,c,r,f,fist,sd<0.?phone:0.); vec3 w=vec3(sd*.225,y>.80?y:.80,.01); if(!pal) p=w+(p-w)*(1.-.14*f); p+=f*aF.xyz; }
  if(part>.5&&part<2.5){ float w=smoothstep(1.12,.90,y), tw=((hsh(r,68.)-.35)*.5*sd+(sd<0.?phone*1.35:0.))*w; if(abs(tw)>.001){ float cs=cos(tw),sn=sin(tw); vec2 c0=vec2(sd*(.225-.015*f),.006), q=p.xz-c0; p.xz=c0+vec2(q.x*cs-q.y*sn,q.x*sn+q.y*cs); n.xz=vec2(n.x*cs-n.z*sn,n.x*sn+n.z*cs); } }
  if(y>1.462&&(part<.5||part>12.5&&part<13.5||part>29.5)) headTurn(p,n);
  #endif
  return true; }
vec3 swapB(vec3 b){ vec2 q=b.xy; q+=3.*(step(3.5,q)-step(6.5,q))-3.*(step(6.5,q)-step(9.5,q))+3.*(step(9.5,q)-step(12.5,q))-3.*step(12.5,q); return vec3(q,b.z); }
`;

// person shading. Needs varyings: vP world, vN normal, vO rest position, vR rnd, vL look, vC part info
export const BODY_FS = FIELD + LOOK + COVER + VARY + /* glsl */`
#ifndef LOD
#define LOD 0
#endif
#if LOD>1
#define SEAM(e) 1.
#define FOLD(a,b) (a)
#else
#define SEAM(e) (1.-(e)*fine)
#define FOLD(a,b) (a)+(b)
#endif
// SEAM: darkening by a thin sewn line, FOLD: large + small folds; small figures get neither lines nor small folds
uniform vec4 uLamps[4];
#define vB vO.w
uniform sampler2D tA; uniform vec4 uPl,uPit; uniform float uSplit;
vec3 lampSum(vec3 P, vec3 N, vec3 V, float gl, float sheen, vec3 wr, out vec3 spec){ // coloured side light from the wings, key from the stage top, fire, strobe, fireworks. wr = wrap per channel (skin lets red bleed over the terminator)
  float z=max(P.z,0.), lf=vLt.z, NV=max(dot(N,V),0.); vec3 q=P-vec3(0.,1.2,0.), iw=1./(1.+wr);
  vec3 La=normalize(vec3(-46.,15.,-3.)-q), Lb=normalize(vec3(46.,15.,-3.)-q), Lt=normalize(vec3(-P.x*.4,24.,-6.-z)); vec3 ca=mix(uColA,uColB,vLt.y), cb=mix(uColB,uColA,vLt.y);
  float nA=dot(N,La),nB=dot(N,Lb),nT=dot(N,Lt), dA=max(nA*.92+.08,0.), dB=max(nB*.92+.08,0.), dT=max(nT*.9+.1,0.); vec3 hue=mix(uColA,uColB,vLt.x); float ring=uPl.z>.05?smoothstep(uPl.z+1.6,uPl.z*.6,distance(P.xz,uPl.xy)):0.;
  vec3 hz=(ca+cb)*.32+hue*.36; float dS=.5+.5*dot(N,normalize(vec3(-P.x*.5,7.,-z-5.))); // the haze in front of the stage is one big soft light
  vec3 E=vec3(.007,.009,.016)*(.65+.35*N.y)+(ca*max((nA+wr)*iw,0.)+cb*max((nB+wr)*iw,0.))*lf*1.55+hue*max((nT+wr)*iw,0.)*lf+hz*lf*(.34*dS*dS+.15+.05*N.y+.07*max(-N.y,0.)+.10*NV)+vPo.rgb*(max(N.y,0.)*.35+dT*.75);
  vec3 Lf=Lt,cF=vec3(0.),cS=vec3(.9,.95,1.)*uStrobe*(.12+.75*vLt.w); float dF=0.; if(uFire>.002){ Lf=normalize(vec3(-P.x*.5,9.,-z-1.)); dF=max(dot(N,Lf)*.9+.1,0.); cF=vec3(1.,.40,.10)*uFire*(.8+.2*sin(uTime*19.)*sin(uTime*7.3))*1.7/(1.+z*z*.0011); } E+=cF*dF+cS*dT+uFlash*(max(N.y,0.)*.45+dT*.3);
  if(ring>0.) { vec3 cR=mix(vec3(1.,.86,.70),hue/max(max(hue.r,max(hue.g,hue.b)),.2),.35)*ring*(.30+.75*uEnergy)*DIM, Lr=vec3(0.,.95242,.30478), Lc=normalize(uCam+vec3(0.,3.5,0.)-P); E+=cR*(max(dot(N,Lr),0.)*1.1+max(dot(N,Lc),0.)*.55); } // follow spot on the dance circle
  E+=vec3(.75,.85,1.)*uPhones*.02*(1.+N.y);
  #ifndef AVATAR
  // quiet passages: a soft fill from above and in front on the nearest people, in the colours of the stage with a little moonlight. It waits for energy to come down and goes out with the full blackout
  float qf=(1.-smoothstep(.30,.75,uEnergy))*smoothstep(.045,.18,uDim)*(1.-uDusk)*(1.-uWalk)*(1.-smoothstep(.02,.30,uDawn)); if(qf>.002){ float w=.5+.5*dot(N,normalize(V+vec3(0.,1.1,0.))); E+=(hz/max(max(hz.r,max(hz.g,hz.b)),.25)*.17+vec3(.085,.100,.135))*qf*(.12+.88*w*w)*smoothstep(12.,5.,distance(P,uCam)); }
  #endif
  if(uPit.z>.05) E+=smoothstep(uPit.z+1.2,uPit.z*.7,distance(P.xz,uPit.xy))*max(uPit.w,uSplit)*(hue*1.2+.22)*(.3+.7*uEnergy)*(max(N.y,0.)*.9+.35)*DIM;
  #ifdef AVATAR
  E+=(hue/max(max(hue.r,max(hue.g,hue.b)),.2)*.5+.28)*(.12+.5*uEnergy)*(.25+.75*max(dot(N,normalize(uCam+vec3(1.5,2.5,0.)-P)),0.))*DIM; // the player always reads
  #endif
  float pw=mix(9.,70.,gl); spec=vec3(0.); if(gl>.09){ vec4 h4=pow(max(vec4(dot(N,normalize(La+V)),dot(N,normalize(Lb+V)),dot(N,normalize(Lt+V)),uFire>.002?dot(N,normalize(Lf+V)):0.),1e-4),vec4(pw)); spec=((ca*h4.x*dA+cb*h4.y*dB+hue*h4.z*dT)*lf*1.6+cF*h4.w*1.2+cS*h4.z*1.2)*gl*1.4; } // plain cloth has no gloss worth the work
  float g=pow(1.-NV,2.8)*sheen*1.7; if(g>.004) spec+=g*((ca*dA*dA*max(-dot(V,La),0.)+cb*dB*dB*max(-dot(V,Lb),0.)+hue*dT*dT*max(-dot(V,Lt),0.))*lf*2.4+cF*dF*dF*max(-dot(V,Lf),0.)*1.5+cS*dT*dT*.6); // grazing light only on the lit side
  if(AIRON){ E+=airAmb(N); float fr=pow(1.-NV,3.5); if(fr>.01) spec+=skyGrad(normalize(-V+vec3(0.,.12,0.)))*(fr-.01)*(.30+.8*sheen);
    if(vPo.w>.01){ vec3 S=sunDir(), sc=sunCol()*vPo.w; float b=max(dot(-V,S),0.); E+=sc*max(dot(N,S)*.96+.04,0.); spec+=sc*(fr*pow(b,2.5)*(1.+1.8*sheen)*max(dot(N,S)*.8+.5,0.)+gl*pow(max(dot(N,normalize(S+V)),0.),pw)*.5); } }
  // lanterns along the forest path
  if(uLamps[0].w+uLamps[1].w+uLamps[2].w+uLamps[3].w>.001){ vec3 cl=vec3(1.,.47,.15); for(int i=0;i<4;i++){ float w=uLamps[i].w; if(w<.001) continue; vec3 l=uLamps[i].xyz-P; float d2=dot(l,l); l*=inversesqrt(max(d2,.01)); float at=w*5.5/(1.+d2*.42)*smoothstep(400.,150.,d2), nl=dot(N,l); E+=cl*at*(max(nl,0.)*.9+max(nl*.5+.5,0.)*.16); spec+=cl*at*(gl*1.2*pow(max(dot(N,normalize(l+V)),0.),pw)+pow(1.-NV,2.8)*sheen*1.3*max(-dot(V,l),0.)*max(nl+.35,0.)); } }
  if(uWalk>.001) E+=vec3(.05,.075,.13)*(.35+uDusk)*(.65+.35*N.y)*uWalk;
  return E; }
float ell(vec2 p, vec2 c, vec2 r){ return length((p-c)/r); }
float ln(float d, float w){ return smoothstep(w,w*.35,abs(d)); }
float gs(float x, float s){ x/=s; return exp(-x*x); }
vec3 bump(vec3 N, float h){ vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-g+1e-9*N); } // height in metres
vec3 bandC(vec2 q){ float m=mod(floor(uBeat/16.),3.),v=m<.5?pow(.5+.5*sin(length(q+vec2(0.,4.))*.22-uBeat*3.14159),3.):m<1.5?step(.5,fract((q.x+q.y)*.05-uBeat*.5)):step(.62,fract(vR.w*7.+uBeat*.5)); return mix(uColB,uColA,step(.5,.5+.5*sin(q.x*.05+q.y*.035+uTime*.4)))*(.15+1.25*v); }

#ifndef BODYONLY
` + HEAD_FS + /* glsl */`
#endif
void main(){
  #ifdef HEADONLY
  if(!gl_FrontFacing&&(vC.x<5.5||LOD>0&&vC.x<6.5)){ gl_FragColor=vec4(vPB.rgb*.02*vFog.w+vFog.rgb,1.); return; } // the inside of the skull: only ever a few pixels, but drawn often
  #endif
  #ifdef PLUG
  { float t=floor(vL.y+.5); bool bare=vC.x<.5?coverTop(vO.xyz,vL,vR)<0.:vC.x<1.5?!(t==2.||t==5.||t==1.&&vO.y>1.2502):vC.x<2.5||vC.x<3.5&&vL.z>.5&&vL.z<1.5&&vO.y<.5; vec3 E=vec3(.006,.008,.014)+(uColA+uColB)*vLt.z*.26+vPo.rgb*.35; if(AIRON) E+=airAmb(vec3(0.,.3,0.))*.6; for(int i=0;i<4;i++){ vec3 l=uLamps[i].xyz-vP; E+=vec3(1.,.47,.15)*uLamps[i].w*1.6/(1.+dot(l,l)*.42); }
    gl_FragColor=vec4((bare?vPA.rgb:vPB.rgb)*E*vFog.w+vFog.rgb,1.); return; }
  #endif
  vec3 N=normalize(vN),V=normalize(uCam-vP); if(!gl_FrontFacing) N=-N; vec3 o=vO.xyz, al=vec3(.03), em=vec3(0.); float part=floor(vC.x+.5), top=floor(vL.y+.5), bot=floor(vL.z+.5), hd=floor(vL.w+.5), f=vL.x, sd=sign(o.x), D=distance(vP,uCam), near=1./(1.+D*D*.05); float gl=.12, sheen=.35, ao=1., cloth=0.;
  vec3 skin=vPA.rgb, shirt=vPB.rgb, pant=vPB.rgb, hair=vPB.rgb, trim=vPC.rgb; float cc=vPB.w, pc=vPB.w;
  bool isSkin=false; float h=0., oc=1., fat=vPA.w;
  #ifdef HEADONLY
  const bool body=false; const float fine=0.;
  headBase(part,o,V,hair,hd,f,D,N,al,em,gl,sheen,ao,cloth,isSkin);
  #else
  bool body=part<1.5||part>2.5&&part<3.5; if(body) oc=vC.w; // h: relief in metres, turned into the normal at the end
  float fine=smoothstep(7.,1.5,D);
  if(part<.5){ // --- top
    float cv=coverTop(o,vL,vR), g=hsh(vR,16.); if(top==3.&&o.y<1.) cv=max(cv,.0001); isSkin=cv<0.; al=shirt; cloth=1.; gl=.07;
    if(isSkin&&top==3.&&f>.5){ float c2=coverTop(o,vec4(1.,4.,0.,0.),vR); if(c2>0.){ isSkin=false; al=mix(vec3(.02),trim*.8,step(.5,hsh(vR,65.))); al*=1.-.4*ln(c2-.010,.0016)*fine; h+=.0012*smoothstep(0.,.0035,c2); } }
    if(isSkin) oc*=1.-.45*smoothstep(-.016,0.,cv);
    else if(cv>0.){ float a=atan(o.x,o.z), s1=vR.x*37.; bool hang=top<3.5||top>4.5;
      vec2 u=vec2(o.x+o.z*.6,o.y); float dr=u.y+u.x*(u.x>0.?.55:-.55)*smoothstep(0.,.05,abs(u.x));
      float fo=0.; if(hang) fo=gs(vn2(vec2(u.x*17.+u.y*3.+s1,u.y*4.5+s1))-.5,.17);
      #if LOD<2
      float fd=gs(vn2(vec2(dr*24.+s1,u.x*6.+s1))-.5,.17); h+=hang?.0042*fo*smoothstep(1.36,1.0,o.y)+.0030*fd*smoothstep(.98,1.12,o.y)*smoothstep(1.47,1.36,o.y):.0008*fd; if(vB>.01) h+=.005*vB*vn2(vec2(u.x*12.+s1,o.y*42.));
      #else
      h+=.0042*fo*smoothstep(1.45,1.0,o.y);
      #endif
      h+=.0012*smoothstep(0.,.0035,cv); if(top<1.5||top>3.5&&top<4.5) al*=SEAM(.30*ln(cv-.016,.0016)); // neck and arm hems with a seam
      al*=SEAM(.3*ln(o.y-(top>3.5&&top<4.5?1.226:.862),.0018)); if(top>3.5&&top<4.5) al*=mix(.8,1.,step(.012,o.y-1.212));
      bool prn=cc<.62||cc>.95; if(top<1.5||top==3.){ // own prints: emblem or bars on the chest, big back print
        float back=step(o.z,0.); vec2 q=vec2(back>.5?-o.x:o.x,o.y); if(prn){ vec3 ink=g<.45?vec3(.55):mix(uColA,vec3(.5),.3)*.65; float a=0.; if(back>.5){ vec2 e=(q-vec2(0.,1.25))/vec2(.25,.25)+.5; if(g<.55) a=texture2D(tA,vec2((3.+clamp(e.x,.01,.99))*.25,clamp(e.y,.01,.99))).r*step(abs(e.x-.5),.49)*step(abs(e.y-.5),.49); else a=step(.5,fract(q.y*26.))*step(abs(q.x),.09)*step(abs(q.y-1.27),.077); }
            else if((g<.30||g>.85)&&top>.5&&top<2.){ vec2 e=(q-vec2(0.,1.30))/vec2(.044,.075); float x=e.x+2.5,k=floor(x); float Lc=k<.5?0.:k<2.5?1.:k<3.5?2.:1.; a=texture2D(tA,vec2((Lc+clamp(fract(x),.05,.95))*.25,clamp(e.y+.5,.01,.99))).r*step(abs(fract(x)-.5),.45)*step(0.,x)*step(x,5.)*step(abs(e.y),.5); }
            al=mix(al,ink,a*.85*smoothstep(.02,.05,abs(o.z))); } }
      if(top==2.){ float pk=max(abs(o.x)-mix(.075,.115,smoothstep(1.10,1.02,o.y)),max(o.y-1.115,.93-o.y)); if(o.z>0.){ h+=.0045*smoothstep(.004,-.002,pk); al*=SEAM(.45*ln(pk+.005,.0016)); } h+=.0014*sin(a*150.)*step(o.y,.885); al*=mix(1.,.82,step(o.y,.885)); gl=.05; }
      if(top>4.5){ gl=.34; sheen=.6; if(o.z>0.){ float zp=abs(o.x); al=mix(al,vec3(.32),ln(zp,.0042)*step(.5,fract(o.y*160.)*fine+.5*(1.-fine)+.01)); h+=.003*smoothstep(.012,.007,zp); } al=mix(al,trim,step(1.372,o.y)*step(o.y,1.392)+step(1.402,o.y)*step(o.y,1.414)); h+=.0012*sin(a*150.)*step(o.y,.885); }
      if(top>2.5&&top<3.5){ gl=.30; al*=SEAM(.4*ln(cv-.010,.0016)); } } }
  else if(part<1.5){ bool lng=(top>1.5&&top<2.5)||top>4.5; isSkin=!(lng||(top>.5&&top<1.5&&o.y>1.2502)); al=shirt; cloth=1.; gl=.07; float a=atan(o.z,abs(o.x)-.215);
    if(!isSkin){ float s1=vR.y*31.+sd*3.; vec2 u=vec2(o.z*21.+(abs(o.x)-.215)*14.,o.y); h+=FOLD(.0045*vn2(vec2(u.x*.6+s1,o.y*15.+u.x*.5)),.010*(vB+.10)*vn2(vec2(u.x*.8+s1,o.y*52.+u.x*.9))); al*=SEAM(.35*ln((abs(o.x)-.190)+(1.455-o.y)*.30,.0020)*step(1.33,o.y)); if(!lng){ al*=SEAM(.3*ln(o.y-1.278,.0025)); }
      else { if(top<2.5) al*=mix(1.,.82,step(o.y,.917)); h+=.0014*sin(a*36.)*step(o.y,.917); } if(top>4.5){ gl=.34; sheen=.6; float b=abs(a); al=mix(al,trim,step(b,.19)+step(.36,a)*step(a,.46)); } }
    else if(top>.5&&top<1.5) oc*=mix(.35,1.,smoothstep(1.232,1.195,o.y));
    if(o.y<.918&&o.y>.897&&o.x*(hsh(vR,17.)-.5)>0.&&!lng){ isSkin=false; cloth=0.; al=vec3(.12); em=bandC(vP.xz)*uBands*2.6; gl=.5; } }
  else if(part<2.5) isSkin=true;
  else if(part<3.5){ bool sh=bot==1.; isSkin=sh&&o.y<.5002; al=pant; cloth=1.; gl=.08; float side=abs(o.x)-.098, a=atan(o.z+.002,side), b=abs(a); if(o.y>.86) b=mix(b,abs(atan(o.z,abs(o.x)*.9)),smoothstep(.86,.92,o.y));
    if(!isSkin){ float s1=vR.z*41.+sd*5.; vec2 u=vec2(o.z*13.+side*9.,o.y); h+=FOLD(.0060*vn2(vec2(u.x*.9+s1,o.y*8.5+u.x*.6)),.011*(vB+.14)*vn2(vec2(u.x*.9+s1,o.y*36.+u.x*1.1)));
      #if LOD<2
      if(o.y<.22) h+=.005*smoothstep(.22,.08,o.y)*vn2(vec2(u.x+s1,o.y*58.));
      #endif
     
      if(bot<.5){ gl=.34; sheen=.6; float st=pc<.72?step(b,.19)+step(.36,a)*step(a,.45):step(b,.30); al=mix(al,trim,min(st,1.)); h+=.0006*st; al*=SEAM(.4*ln(o.y-.080,.003)); }
      else { bool den=pc>=.55&&bot>1.5; if(den){ al*=.72+(LOD<1?.5*vn2(o.xy*vec2(420.,90.)+o.z*300.)*fine:.25*fine)+.35*smoothstep(.10,.0,abs(o.z-.09))*smoothstep(.45,.65,o.y); al=mix(al,vec3(.30,.17,.05),.7*(ln(b-.08,.02)*step(o.y,.9))*fine); } h+=.0012*smoothstep(.03,.0,b); al*=1.-.35*ln(b,.035);
        if(bot>1.5&&!den){ float pk=max(abs(o.y-.62)-.080,(b-.95)*.09); h+=.0060*smoothstep(.004,-.003,pk); al*=SEAM(.40*(ln(pk+.004,.0020)+ln(o.y-.672,.0022)*step(pk,0.))); }
        else if(o.z>0.&&o.y>.86) al*=SEAM(.4*ln(o.y-.93+(abs(o.x)-.10)*1.4,.002)*step(.06,abs(o.x))); }
      if(o.y>.985){ al*=.85; h+=.0012*sin(atan(o.x,o.z)*140.)*step(bot,.5); } al*=SEAM(.3*ln(o.x,.002)*step(0.,o.z)*step(.80,o.y)); }
    else { oc*=mix(.35,1.,smoothstep(.485-.075*hsh(vR,62.),.44-.075*hsh(vR,62.),o.y)); float sk=.10+.13*hsh(vR,63.); if(hsh(vR,18.)<.8&&o.y<sk){ isSkin=false; cloth=1.; al=hsh(vR,64.)<.5?vec3(.42):vec3(.03); al=mix(al,trim,step(abs(o.y-sk+.022),.005)*step(.15,sk)); h=.0010*sin(a*44.); } } }
  else if(part<4.5){ float w=hsh(vR,19.); vec3 up=w<.45?vec3(.020,.020,.024):w<.8?vec3(.50):mix(uColA,vec3(.2),.4)*.6;
    #ifdef AVATAR
    up=vec3(.025); w=.1;
    #endif
    float sole=step(o.y,.0282), x=o.x*sd-.100, z=o.z, st=hsh(vR,73.); al=mix(up,vec3(.66),sole); float dk=step(.3,up.r); vec3 acc=dk>.5?vec3(.04):mix(vec3(.6),trim,step(.6,st)); cloth=.01;
    float tz=.055+(.105-o.y)*.95, lz=z-tz*.0; float ton=smoothstep(.0205,.0190,abs(x-.004))*step(.045,o.y)*step(.020,z); // tongue under the laces
    al=mix(al,al*.72,ton); h+=.0016*ton; float lx=abs(x-.004), l=fract(z*62.+(lx*18.)); float lac=smoothstep(.18,.30,l)*smoothstep(.82,.70,l)*step(lx,.022)*step(.036,z)*step(z,.100)*step(.050,o.y); al=mix(al,dk>.5?vec3(.10):vec3(.55),lac); h+=.0022*lac;
    float cap=ln(z-.118+lx*lx*14.,.0016), cnt=ln(z+.028-(o.y-.06)*.5,.0016)*step(.030,o.y); al*=1.-.45*(cap+cnt)*(1.-sole)*fine; if(st<.5){ float b1=abs(z+.004+(o.y-.06)*.9); al=mix(al,acc,smoothstep(.0075,.0060,b1)*step(.026,lx)*(1.-sole)*step(o.y,.092)); } else al=mix(al,acc,smoothstep(.0015,-.0015,o.y-.052-.10*max(-z,0.)+z*.10)*(1.-sole)*step(z,.10)*step(.034,o.y));
    al=mix(al,acc,step(.088,o.y)*step(z,-.066)*(1.-sole)); al*=1.-.6*ln(o.y-.0285,.0022); al*=mix(1.,.72,sole*step(o.y,.0165)*step(.0140,o.y)); al*=mix(1.,.6,sole*step(fract(z*44.),.14)*step(o.y,.010)); if(LOD<1&&D<3.) h+=.0008*vn2(o.xz*300.)*(1.-sole); gl=mix(.22,.32,sole); if(vN.y<-.7) al*=.4; if(!gl_FrontFacing) al*=.2;
    #ifdef AVATAR
    em+=sole*vec3(.9,.95,1.)*.16+sole*uColA*.10;
    #endif
    }
  #ifndef BODYONLY
  else if(isHead(part)) headBase(part,o,V,hair,hd,f,D,N,al,em,gl,sheen,ao,cloth,isSkin);
  #endif
  else if(part<13.5){ al=shirt*.95; cloth=1.; gl=.05; ao=vC.w; h+=.006*gs(vn2(vec2(o.x*16.,o.y*24.+o.z*12.+vR.x*9.))-.5,.2); }
  else if(part<14.5){ float w=hsh(vR,21.); al=w<.45?vec3(.017,.017,.020):w<.65?vec3(.040,.042,.046):w<.80?vec3(.014,.022,.050):w<.92?vec3(.032,.038,.020):vec3(.075,.014,.018); cloth=.01; gl=.16; // belt bag: piping, flap, zip, small label
    vec2 b=o.xy-vec2(-.0574,1.2785), q=vec2(dot(b,vec2(.76,-.65)),dot(b,vec2(.65,.76))); float zp=step(abs(q.x),.066), fl=q.y-.004-.012*smoothstep(.050,.080,abs(q.x)); vec2 e=abs(q)/vec2(.080,.038); float ed=pow(e.x*e.x*e.x*e.x+e.y*e.y*e.y*e.y,.25);
    h+=.0022*smoothstep(-.0012,.0012,fl)+.0016*gs(ed-.97,.05); al*=1.-.55*ln(fl+.0015,.0022)-.35*ln(ed-.88,.03); al*=mix(1.,1.35,step(0.,fl)); float zy=q.y+.013; al=mix(al,vec3(.006),zp*step(abs(zy),.0034)); al=mix(al,vec3(.20),zp*step(abs(zy),.0014)*step(.45,fract(q.x*330.))*mix(1.,.9,fine)); al=mix(al,vec3(.30),step(max(abs(q.x-.062)-.0030,abs(zy+.006)-.0065),0.)); al=mix(al,trim*.55,step(max(abs(q.x+.040)-.012,abs(q.y-.022)-.005),0.)); }
  else if(part>31.5){ al=mix(vec3(.42),shirt,step(.5,hsh(vR,74.))*.6); al=mix(al,vec3(.35),step(.9,vC.y)); gl=.15; } else if(part>30.5){ al=vec3(.018); gl=.25; } else if(part>29.5){ cloth=1.; gl=top>4.5?.34:.06; al=shirt*(top>4.5?1.:.86); if(top>4.5) al=mix(al,trim,step(.75,vC.y)); if(top<3.){ float rb=.5+.5*sin(vC.z*6.2832*70.); al*=1.-.35*rb*smoothstep(3.5,1.2,D); } ao=.92; }
  else { al=vec3(.012); gl=.7; if(o.z>.0405){ vec2 q=vec2((o.x+.231)/.0338,(o.y-.768)/.070); if(abs(q.x)<1.&&abs(q.y)<1.) em=mix(mix(uColA,uColB,step(0.,sin(q.x*4.+q.y*3.+uBeat)))*.5,vec3(.5,.55,.6),.35)*(.35+.65*smoothstep(1.,.2,length(q)))*1.1+vec3(.9,.95,1.)*uPhones*1.2; } else em=vec3(.9,.95,1.)*uPhones*7.*smoothstep(.009,.003,length(o.xy-vec2(-.247,.708))); }
  #endif
  vec3 wr=vec3(.10);
  if(isSkin){ cloth=0.; al=skin; gl=.47; sheen=.75; wr=vec3(.32,.23,.18);
  #ifndef HEADONLY
    #if LOD<2
    if(D<5.&&part<4.5){ gl=.40+.14*vn2(o.xy*40.); al*=.94+.12*vn2(o.xy*22.+o.z*9.); }
    #endif
    if(part<1.5) N=normalize(vN);
    if(part<.5){ float ax=abs(o.x), lean=smoothstep(.12,-.15,fat); // relief of the torso; most of the form is in the mesh
      if(o.z>0.){ if(f<.5){ h+=.0035*lean*(gs(ax-.034,.022)*(gs(o.y-1.200,.020)+gs(o.y-1.146,.020)+gs(o.y-1.092,.022)))-.0010*gs(o.x,.009)*smoothstep(1.02,1.08,o.y)*smoothstep(1.42,1.38,o.y); vec2 q=vec2(ax-.090,o.y-1.303); float r=length(q); al=mix(al,skin*vec3(.74,.54,.50),smoothstep(.0135,.0095,r)); h+=.0018*smoothstep(.004,.002,r); }
        float nv=ell(o.xy,vec2(0.,1.043),vec2(.0055,.0085)); al*=mix(.35,1.,smoothstep(.4,1.3,nv)); h-=.003*smoothstep(1.6,.3,nv); }
      else h-=.0020*gs(o.x,.010)*smoothstep(1.46,1.40,o.y); }
    if(part>.5&&part<1.5){ float lean=smoothstep(.15,-.15,fat)*(1.-.6*f)*(.35+.65*hsh(vR,61.)), a=atan(o.z,abs(o.x)-.215); // arm muscles
      h+=lean*(.0030*gs(o.z-.020-.05*(1.33-o.y),.020)*smoothstep(1.16,1.21,o.y)*smoothstep(1.335,1.29,o.y)-.0011*gs(o.y-1.315-.030*cos(a*2.)+.02,.018)*smoothstep(-.4,.4,cos(a))-.0016*gs(a+.35,.16)*smoothstep(1.17,1.20,o.y)*smoothstep(1.34,1.30,o.y)-.0014*gs(a-.5,.16)*smoothstep(1.09,1.05,o.y)*smoothstep(.95,1.0,o.y)); }
  #endif
  #ifndef BODYONLY
    if(part>4.5&&part<5.5) headSkin(o,V,skin,hair,hd,f,sd,D,N,al,em,gl,ao);
  #endif
  #if !defined(HEADONLY)&&LOD<2
    if(part>1.5&&part<2.5){ float id=floor(vC.y+.5), s=vC.z, L=vC.w; vec3 warm=al*vec3(1.10,.82,.76); bool var=f>.5&&hsh(vR,69.)<.45; vec3 nail=var?mix(vec3(.30,.01,.03),mix(vec3(.01),uColB*.5,step(.5,hsh(vR,70.))),step(.45,hsh(vR,71.))):skin*vec3(1.25,1.02,.98)+.03;
      if(id<.5){ al=mix(al,warm,smoothstep(.845,.80,o.y)*.5); oc=mix(1.,vC.w,.7); float P=abs(o.x)-.225; h+=.0014*smoothstep(0.,.012,P)*(gs(o.z-.0335,.005)+gs(o.z-.0118,.005)+gs(o.z+.0098,.005)+gs(o.z+.030,.005))*smoothstep(.86,.80,o.y); }
      else if(id<5.5){ float z0=id<1.5?.0335:id<2.5?.0118:id<3.5?-.0098:id<4.5?-.0300:0., dz=o.z-z0, back=smoothstep(.001,.004,abs(o.x)-.225), u=s/L; if(id>4.5){ float q=(o.z+.041)/.0215; dz=(fract(q)-.5)*.0215; float g=abs(fract(q)-.5); al*=1.-.55*smoothstep(.40,.5,g)*smoothstep(-.004,.006,s); }
        al=mix(al,warm,smoothstep(.70,1.,u)*.55+.35*(gs(s-.47*L,.006)+gs(s-.76*L,.005)+gs(s,.008))*back); al*=1.-.22*(ln(abs(s-.47*L)-.0022,.0010)+ln(s-.47*L,.0009)+ln(s-.76*L,.0010))*fine; oc=mix(.62,1.,smoothstep(-.004,.016,s+.004))*mix(1.,.72,smoothstep(.0035,.009,abs(dz))*smoothstep(.95,.5,u));
        float nl=ell(vec2(dz,u*L),vec2(0.,.885*L),vec2(.0056,.0080)); float nk=smoothstep(1.05,.92,nl)*back*step(id,5.5); al=mix(al,nail,nk*(id>4.5?.8:1.)); al*=1.-.25*ln(nl-1.08,.12)*back*fine; gl=mix(gl,.85,nk); }
      else { float u=vC.z; al=mix(al,warm,smoothstep(2.2,3.,u)*.55+.3*gs(u-2.,.18)); al*=1.-.2*ln(u-2.,.04)*fine; }
    }
  #endif
  }
  #ifndef HEADONLY
  else if(cloth>.5&&!body){ h+=.004*vn2(o.xy*38.+o.z*21.); }
  if(part<1.5&&vB>.05&&o.y>1.31) N=normalize(mix(N,V,smoothstep(.10,.60,vB)*smoothstep(1.31,1.37,o.y)*smoothstep(.10,.15,abs(o.x))*smoothstep(1.475,1.43,o.y)*.72)+1e-4); // a raised arm folds the cloth in the armpit: even light instead of dark splinters
  if(body||part>12.5||part>3.5&&part<4.5) N=bump(N,h*smoothstep(12.,3.,D)*(gl_FrontFacing||isSkin?1.:-1.)); if(!gl_FrontFacing&&cloth>0.&&body&&!(part>.5&&part<1.5&&o.y>1.31)) oc*=.35; oc=mix(oc,1.,.25*vB); ao*=oc;
  #endif
  vec3 sp; vec3 E=lampSum(vP,N,V,gl,sheen,wr,sp); float gy=uPl.z>.05?mix(.38,1.,smoothstep(uPl.z+1.4,uPl.z,distance(vP.xz,uPl.xy))):.38; float base=mix(gy,1.,smoothstep(.05,1.25,vP.y));
  #ifdef AVATAR
  base=max(base,.8);
  #endif
  vec3 sss=isSkin?skin*vec3(.35,.08,.04)*(uColA+uColB)*.05*uEnergy*pow(1.-max(dot(N,V),0.),2.):vec3(0.); if(uDawn>.001) base=mix(base,1.,.55*smoothstep(.1,.6,uDawn)); vec3 aoc=isSkin?pow(vec3(max(ao,.02)),vec3(.70,1.05,1.15)):vec3(ao); vec3 c=al*E*aoc*base+sp*base*ao*(isSkin?vec3(.35):mix(vec3(.10),vec3(.30),gl))+sss+em;
  #ifdef BOOTH
  if(vP.z<0.) c+=(al+.02)*(mix(uColA,uColB,step(0.,vN.x))*.9+.25)*(.35+.65*max(dot(N,normalize(vec3(sign(vN.x)*.8,.5,.4))),0.))*uDim;
  #endif
  c=c*vFog.w+vFog.rgb;
  gl_FragColor=vec4(c,1.); }`;

// ---------------------------------------------------------------------------------------------------------------- avatar
const tex = (THREE, ctx) => ctx.danceTex ??= bakeDances(THREE);
export function peopleUniforms(THREE, ctx) { const own = ownUniforms(THREE, ctx); return { ...ctx.U, ...own.u, tA:{ value:makeAtlas(THREE, ctx) }, uDanceTex:{ value:tex(THREE, ctx) } }; }
// opts: { uniforms, defines, vertexShader } – the crowd passes its own vertex shader, the avatar uses the one below
// Defines that make a program cheaper: LOD 0 all details, 1 a few metres away or a weak machine, 2 small figures (default 0) | NOCUT hair without discard | BODYONLY / HEADONLY one of the two geometry groups
// [body, head] for a mesh with the groups of createPersonGeometry: the body culls its back faces and never discards, so hidden pixels cost nothing. opts.plug adds the third group for figures close to the camera: the inside of the shoulders in one flat colour,
// it only shows where arm and torso part by a hair
export const personMaterials = (THREE, ctx, opts = {}) => [['BODYONLY'], ['HEADONLY'], ...(opts.plug ? [['BODYONLY', 'PLUG']] : [])].map((k, i) => { const m = personMaterial(THREE, ctx, { ...opts, defines:{ ...(opts.defines || {}), ...Object.fromEntries(k.map(q => [q, 1])) } }); m.side = [THREE.FrontSide, THREE.DoubleSide, THREE.BackSide][i]; return m; });
export function personMaterial(THREE, ctx, opts = {}) { return new THREE.ShaderMaterial({ uniforms:{ ...peopleUniforms(THREE, ctx), ...(opts.uniforms || {}) }, defines:opts.defines || {}, vertexShader:opts.vertexShader || AVATAR_VS, fragmentShader:BODY_FS, side:THREE.DoubleSide }); }

const POSE2 = /* glsl */`uniform vec4 uAt,uPose; uniform float uPrevBeat; // x y z yaw | dance prev blend beat
void pose(vec3 aB, inout vec3 p, inout vec3 n){ skin(uPose.x,uPose.w,aB,p,n); } // both moves are already mixed into uBones
void toWorld(inout vec3 p, inout vec3 n){ float c=cos(uAt.w),s=sin(uAt.w); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c)+uAt.xz; p.y+=uAt.y; n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c); }
`;
const FISTS = FIST_GLSL;
export { FISTS };
const AVATAR_VS = FIELD + DANCE_GLSL + BODY_VS + FISTS + POSE2 + /* glsl */`attribute vec3 aB; attribute vec4 aC; uniform vec4 uLook,uRnd,uFace,uGaze; uniform float uAuto; // uFace -> gFace, uGaze: eye yaw/pitch, head yaw/pitch; uAuto 1: lives by itself and the two are added
void main(){ if(uAuto>.5){ faceAuto(uRnd,uBeat,uEnergy,uTime); gFace=vec4(clamp(gFace.x+uFace.x,0.,1.),clamp(gFace.yz+uFace.yz,-1.,1.),max(gFace.w,uFace.w)); gGaze+=uGaze.xy; gHead+=uGaze.zw; } else { gFace=uFace; gGaze=uGaze.xy; gHead=uGaze.zw; } vec4 L=uLook.x<-.5?lookOf(uRnd):uLook; vec3 p=position,n=normal; float ph=step(${ID.phone-.5},uPose.x)*step(uPose.x,${ID.phone+.5}); float fi=mix(fistOf(uPose.y),fistOf(uPose.x),uPose.z); bool on=dress(p,n,aC,L,uRnd,fi,ph); pose(aB,p,n); toWorld(p,n); vP=p; vN=n; bodyOut(position,uRnd,L,aC); gl_Position=on?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.); }`;

export function createAvatar(THREE, ctx) {
  const group = new THREE.Group(), low = ctx.Q.tier === 'low', base = peopleUniforms(THREE, ctx), geo = createPersonGeometry(THREE, low ? 'near' : 'hero'); geo.setDrawRange(0, Infinity);
  const make = (look, rnd) => { const u = { uAt:{ value:new THREE.Vector4() }, uPose:{ value:new THREE.Vector4(0,0,1,0) }, uLook:{ value:new THREE.Vector4(...look) }, uRnd:{ value:new THREE.Vector4(...rnd) }, uFace:{ value:new THREE.Vector4() }, uGaze:{ value:new THREE.Vector4() }, uAuto:{ value:1 }, uPrevBeat:{ value:0 }, uBones:{ value:new Float32Array(192) } }, m = new THREE.Mesh(geo, personMaterials(THREE, ctx, { uniforms:u, defines:{ AVATAR:1, BONES:1, ...(low && { LOD:1, NOCUT:1 }) }, plug:true })); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = -5.1; group.add(m); return { m, u }; };
  // player: black HIISI tee, striped track pants, bright soles, cap worn backwards
  const me = make([0,1,0,4], [.31,.42,.77,.18]), carrier = make([0,0,2,1], [2.43,.27,.61,.52]); carrier.m.visible = false;
  // flag: pole runs through both hands of the pose, cloth waves behind the movement
  const p = [], f = [], idx = []; for (let i = 0; i <= 26; i++) for (let j = 0; j <= 10; j++) { p.push(i/26, j/10, 0); f.push(1); if (i < 26 && j < 10) { const a = i*11+j; idx.push(a, a+11, a+12, a, a+12, a+1); } }
  const base0 = p.length/3; for (let k = 0; k <= 8; k++) for (const y of [0, 1]) { p.push(cos(k/8*2*PI), y, sin(k/8*2*PI)); f.push(0); } for (let k = 0; k < 8; k++) { const a = base0+k*2; idx.push(a, a+2, a+3, a, a+3, a+1); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); fg.setAttribute('aF', new THREE.Float32BufferAttribute(f, 1)); fg.setIndex(idx); const uK = { value:1 };
  const flag = new THREE.Mesh(fg, new THREE.ShaderMaterial({ uniforms:{ ...base, uAt:me.u.uAt, uPose:me.u.uPose, uPrevBeat:me.u.uPrevBeat, uBones:me.u.uBones, uKind:uK }, defines:{ BONES:1 }, side:THREE.DoubleSide, vertexShader: DANCE_GLSL + `uniform float uTime,uBeat;\n` + POSE2 + /* glsl */`attribute float aF; varying vec3 vP,vN; varying vec2 vU; varying float vF,vS;
      void main(){ vec3 a=vec3(.215,.795,.02),b=vec3(-.215,.795,.02),n=vec3(0.,0.,1.),m=n; pose(vec3(6.,6.,0.),a,n); pose(vec3(9.,9.,0.),b,m); vec3 d=normalize(normalize(b-a)*.35+vec3(-.10*sin(uBeat*1.5708),1.,-.10+.08*cos(uBeat*1.5708))); vec3 o=b-d*.45; // pole: right hand is the anchor, swings with the beat
        vec3 q; vS=0.; vF=aF; vU=position.xy; if(aF<.5){ vec3 s=normalize(cross(d,vec3(0.,0.,1.))),t=cross(d,s); q=o+d*position.y*2.75+(s*position.x+t*position.z)*.014; n=s*position.x+t*position.z; }
        else { float x=position.x,y=position.y,ph=x*6.2-uTime*6.5+y*.8; vec3 w=normalize(vec3(.95,-.06+.12*sin(uBeat*1.5708),-.22+.38*cos(uBeat*1.5708))); vec3 side=normalize(cross(d,w)); q=o+d*(2.70-(1.-y)*1.15)+w*x*1.85+side*(.24*x*sin(ph)+.06*x*sin(ph*2.1))+vec3(0.,-.22*x*x+.05*x*sin(ph*.7),0.); vS=cos(ph)*x; n=normalize(side-w*vS*.6); }
        toWorld(q,n); vP=q; vN=n; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
    fragmentShader: FIELD + WOODS + /* glsl */`uniform sampler2D tA; uniform float uKind; varying vec3 vP,vN; varying vec2 vU; varying float vF,vS; float cel(float i, vec2 p){ return texture2D(tA,vec2((i+clamp(p.x,.01,.99))*.25,clamp(p.y,.01,.99))).r*step(abs(p.x-.5),.5)*step(abs(p.y-.5),.5); }
      void main(){ vec3 c=vec3(.05); float e=0.; vec2 u=vU; if(!gl_FrontFacing) u.x=1.-u.x; if(vF>.5){ if(uKind>1.5) c=(abs(u.x-.361)<.083||abs(u.y-.5)<.136)?vec3(.01,.045,.30):vec3(.62); else { e=cel(3.,(u-vec2(.5,.60))*vec2(2.1,1.5)+.5); float x=(u.x-.5)*9.+2.5,k=floor(x),L=k<.5?0.:k<2.5?1.:k<3.5?2.:1.; e=max(e,(k>=0.&&k<5.)?cel(L,vec2(fract(x),(u.y-.15)*4.6+.5)):0.); c=mix(vec3(.018),uColA*.7+.22,e); c=mix(c,uColA*.6,step(.965,abs(u.y-.5)*2.)); } }
        vec3 N=normalize(vN),V=normalize(uCam-vP); vec3 l=fieldLight(vP,N,V,c,.1)+fieldLight(vP,-N,V,c,0.)*.8; c=l*(.85+.35*vS)+c*(e*.25+.05)*(.4+uKick); if(AIRON) c=airFog(c,vP); if(uWalk>.001) c=mix(c,woodsFog(c,vP),uWalk); gl_FragColor=vec4(c,1.); }` })); flag.frustumCulled = false; flag.matrixAutoUpdate = false; flag.renderOrder = .9; flag.visible = false; group.add(flag);
  const SEAT = .625;
  // optional: prevBeat (beat of the dance that is fading out), face [jaw, smile, brows, eyes closed] and gaze [eye yaw, eye pitch, head yaw, head pitch] are added to the face that lives by itself
  const face = [0,0,0,0], gaze = [0,0,0,0], fT = [0,0,0,0], gT = [0,0,0,0];
  function set({ x = 0, z = 0, y = 0, yaw = 0, dance = 0, prev = 0, blend = 1, beat = 0, prevBeat = beat, visible = true, flag:fl = false, carrier:ca = false, face:fc = null, gaze:gz = null }) {
    for (let i = 0; i < 4; i++) { fT[i] = fc?.[i] ?? 0; gT[i] = gz?.[i] ?? 0; } me.u.uPrevBeat.value = prevBeat;
    group.visible = visible; const s = sin(yaw), c = cos(yaw), b = ca ? .12 : 0; // the rider sits behind the carrier's head
    me.u.uAt.value.set(x - s*b, y + (ca ? SEAT : 0), z - c*b, yaw); me.u.uPose.value.set(dance, prev, blend, beat); if (visible) poseBones(me.u.uBones.value, prev, prevBeat, dance, beat, blend); flag.visible = !!fl; uK.value = +fl || 1;
    carrier.m.visible = !!ca; if (ca) { carrier.u.uAt.value.set(x, y, z, yaw); carrier.u.uPose.value.set(ID.carry, ID.carry, 1, beat); poseBones(carrier.u.uBones.value, ID.carry, beat, ID.carry, beat, 1); } }
  group.visible = false;
  // the face follows its targets softly; without them it cheers with the flag, the ride and the drop
  function update(dt) { if (!group.visible) return; const S = ctx.S, k = 1-exp(-dt*7), d = me.u.uPose.value.x, joy = (flag.visible || carrier.m.visible ? .35 : 0) + (d === ID.cheer || d === ID.pump ? .25 : 0), add = [joy*.5*(S.kick || 0), .15+joy, joy*.4, 0], up = d === ID.idle || d === ID.walk ? 0 : .06;
    for (let i = 0; i < 4; i++) { face[i] += (fT[i]+add[i]-face[i])*k; gaze[i] += (gT[i]+(i === 3 ? up : 0)-gaze[i])*k; } me.u.uFace.value.fromArray(face); me.u.uGaze.value.fromArray(gaze); }
  return { group, set, update };
}
