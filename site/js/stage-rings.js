// Sampo: three concentric mill/gear rings, iris blades and the star-studded "kirjokansi" LED disc behind the head.
import { Geo, Led, K, rng, LIT_UNIFORMS, NOISE } from './stage-lib.js';

const pol = (r, a, z) => [Math.cos(a)*r, Math.sin(a)*r, z];
function ring(THREE, r0, r1, dep, teeth, seg, style, R) {
  const g = new Geo(), l = new Led(), m = (t = 1) => [K.STEEL, t*(1.5+R()*.9), R(), 0], TAU = Math.PI*2, mid = (r0+r1)/2;
  for (let i = 0; i < seg; i++) { const a = i/seg*TAU, b = (i+.94)/seg*TAU, c = (a+b)/2, bz = dep*(i%2 ? 1 : .72); // segmented plates with bevels
    const ri = r0 + (style === 1 && i%3 === 0 ? .5 : 0), ro = r1, bv = .28;
    const F = [pol(ri,a,bz), pol(ri,b,bz), pol(ro,b,bz), pol(ro,a,bz)], T = [pol(ri+bv,a+.008,bz+.22), pol(ri+bv,b-.008,bz+.22), pol(ro-bv,b-.008,bz+.22), pol(ro-bv,a+.008,bz+.22)], B = [pol(ri,a,-dep), pol(ri,b,-dep), pol(ro,b,-dep), pol(ro,a,-dep)];
    const mm = m(); g.quadO(T[0],T[1],T[2],T[3], mm, [0,0,1]); for (let k = 0; k < 4; k++) { const j = (k+1)%4; g.quadO(F[k],F[j],T[j],T[k], [K.EDGE,.62,R(),1], [0,0,1]); const o = k === 0 ? pol(-1,c,0) : k === 2 ? pol(1,c,0) : pol(1, k === 1 ? c+1.57 : c-1.57, 0); g.quadO(F[k],F[j],B[j],B[k], mm, o); }
    g.quadO(B[0],B[1],B[2],B[3], mm, [0,0,-1]);
    if (style === 0 && i%2 === 0) l.line([pol(mid,a+.02,bz+.34), pol(mid,b-.02,bz+.34)], { type:4, w:.13, mix:.9, s0:i, total:seg, seed:.3 });
    if (style === 2) l.line([pol(ri+.4,c,bz+.34), pol(ro-.4,c,bz+.34)], { type:4, w:.1, mix:i%2, s0:i, total:seg, seed:.7, gain:.9 });
  }
  for (let i = 0; i < teeth; i++) { const a = i/teeth*TAU, w = TAU/teeth*.27, o = style === 1 ? -1 : 1, rr = o > 0 ? r1 : r0, h = style === 0 ? 1.15 : .8;
    const q = [[rr-o*.1,a-w],[rr-o*.1,a+w],[rr+o*h,a+w*.5],[rr+o*h,a-w*.5]], f = q.map(([r,t]) => pol(r,t,dep*.75)), b = q.map(([r,t]) => pol(r,t,-dep*.75)), mm = m(.9); g.quadO(...f, mm, [0,0,1]); g.quadO(...b, mm, [0,0,-1]);
    for (let k = 1; k < 4; k++) { const j = (k+1)%4; g.quadO(f[k],f[j],b[j],b[k], [K.EDGE,.5,R(),1], k === 2 ? pol(o,a,0) : pol(1,a+(k===1?1:-1)*1.57,0)); }
    if (style === 0) l.line([pol(r1+.2,a,dep*.75+.1), pol(r1+h-.1,a,dep*.75+.1)], { type:4, w:.1, mix:1, s0:i, total:teeth, seed:.5 }); }
  const circ = (r, z, o) => { const p = []; for (let i = 0; i < 96; i++) p.push(pol(r, i/96*TAU, z)); l.line(p, { type:4, closed:true, ...o }); };
  circ(r1-.1, dep+.3, { w:.13, mix:0, seed:.1, gain:1.2 }); circ(r0+.1, dep+.3, { w:.1, mix:1, seed:.4 });
  return { solid:g, led:l };
}
export function buildRings(THREE) {
  const R = rng(3), a = ring(THREE, 18.9, 20.9, .75, 40, 40, 0, R), b = ring(THREE, 15.7, 17.9, .65, 30, 36, 1, R), c = ring(THREE, 12.6, 14.7, .6, 0, 28, 2, R);
  // iris blades: pivot on the inner ring, uIris swings them from closed (inward) to open
  const g = new Geo(), l = new Led(), n = 14;
  for (let i = 0; i < n; i++) { const t = i/n*Math.PI*2, z = -1.25 - (i%2)*.35, piv = [...pol(12.9, t, 0).slice(0,2), 0, 1]; g.extra(piv); l.extra(piv);
    const at = (d, w) => { const c0 = Math.cos(t), s0 = Math.sin(t); return [c0*(12.9-d) - s0*w, s0*(12.9-d) + c0*w]; }; // d inward, w sideways
    const L = [[-.6,-.7],[-.6,.8],[3.2,1.9],[7.6,1.5],[12.2,-.1],[7.4,-.4],[3,-.75]].map(([d,w]) => [...at(d,w), z]), kc = [...at(4.2,.5), z+.42], bk = [...at(4.2,.5), z-.25];
    for (let k = 0; k < 7; k++) { const j = (k+1)%7; g.triO(L[k], L[j], kc, [K.STEEL, 1.7+.5*(k%2), R(), 0], [0,0,1]); g.triO(L[k], L[j], bk, [K.STEEL, 1, R(), 0], [0,0,-1]); }
    l.line([L[1],L[2],L[3],L[4]].map(p => [p[0],p[1],p[2]+.12]), { type:4, w:.1, mix:i%2, seed:i/n, s0:i, total:n, gain:1.1 }); }
  const out = [a, b, c].map(r => ({ solid:r.solid.build(THREE), led:r.led.build(THREE) }));
  return { rings: out, iris: { solid:g.build(THREE), led:l.build(THREE) } };
}

// The LED firmament disc
export function discMaterial(THREE, U, own, atlas) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...own, tA:{ value:atlas } }, vertexShader: `varying vec2 vQ; varying vec3 vP; void main(){ vQ=position.xy; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: LIT_UNIFORMS + `varying vec2 vQ; varying vec3 vP; uniform sampler2D tA;\n` + NOISE + /* glsl */`
    float star(vec2 q, float sc, float th){ vec2 g=q*sc,i=floor(g),f=fract(g)-.5; float h=h21(i); vec2 o=(vec2(h21(i+7.),h21(i+13.))-.5)*.6; float d=length(f-o); return step(th,h)*smoothstep(.16,.0,d)*(.55+.45*sin(uTime*(1.+h*4.)+h*40.)); }
    void main(){ vec2 px=vQ; float pitch=.26; vec2 cell=(floor(vQ/pitch)+.5)*pitch, f=(vQ-cell)/pitch; float aa=clamp(1.6-fwidth(vQ.x)/pitch*2.6,0.,1.); vec2 q=mix(vQ,cell,aa); float dot_=mix(.62,smoothstep(.5,.28,length(f))*1.25,aa);
      float r=length(q)/20.5, a=atan(q.y,q.x); vec3 A=uColA,B=uColB,c=vec3(0.);
      float st=star(q,.75,.72)+star(q+9.,.4,.8)*1.6; float rot=a+uTime*.05;
      float neb=vn2(vec2(cos(a),sin(a))*3.*r+uTime*.06)*vn2(vec2(a*2.,r*4.-uTime*.1));
      vec3 sky=mix(A,B,neb*1.6)*neb*.55+vec3(.8,.9,1.)*st*(1.2+uBreak*1.6);
      // constellations: rings of tick marks turning like a mill lid
      float tick=0.; for(float i=1.;i<4.;i++){ float rr=.26*i+.08, n=12.*i; float aa2=a+uTime*(.05*i)*(mod(i,2.)*2.-1.); tick+=smoothstep(.012,.0,abs(r-rr))*(.35+step(.6,fract(aa2*n/6.2832))); }
      sky+=mix(A,B,r)*tick*.7;
      c=sky*(.25+.75*max(uBreak,.35*(1.-uDrop)));
      // build: tunnel of rings collapsing inward, faster and faster
      float sp=uBeat*mix(.5,2.,uBuild*uBuild); float tun=pow(.5+.5*sin((r*mix(10.,26.,uBuild)+sp*3.1416)*2.),5.); c+=mix(B,vec3(1.),uBuild*.6)*tun*uBuild*(.4+.9*uBuild);
      // drop: mill rays + kick shock wave
      float n=mod(floor(uBeat/16.),2.)<.5?12.:7.; float rays=smoothstep(.25,.9,sin(a*n+uBeat*.7854*(mod(floor(uBeat/8.),2.)*2.-1.)+r*3.*sin(uBeat*.196))); float wv=smoothstep(.12,.0,abs(r-(.15+uBeatPhase*1.05)))*(1.-uBeatPhase*.6);
      vec3 dr=mix(A,B,step(.5,fract(r*3.-uBeat*.5)))*rays*(.35+.9*uKick)+mix(A,vec3(1.),.45)*wv*2.2;
      if(uSec>4.5&&uSec<5.5){ float bars=step(.5,fract(abs(q.x)*.12+abs(q.y)*.12*sign(sin(uBeat*1.5708))-uBeat*.5)); dr=A*bars*(.25+1.3*uKick)+vec3(1.)*wv*.8; }
      c+=dr*uDrop;
      c+=(A+vec3(.6,.4,.3))*uAwake*(pow(max(1.-r,0.),2.)*3.+rays*1.2);
      c+=A*.5*exp(-r*4.)*(uEnergy*.6+uKick*uDrop); 
      float edge=smoothstep(1.,.985,length(vQ)/20.5);
      c*=dot_*1.15*uDim*edge; c+=vec3(.004,.005,.008); gl_FragColor=vec4(c,1.); }` });
}
// Translucent LED palms (premultiplied blending keeps the scene visible behind)
export function palmMaterial(THREE, U, own) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...own }, side: THREE.DoubleSide, transparent:true, depthWrite:false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 aP; varying vec3 vA,vW; varying vec2 vU; void main(){ vA=aP; vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: LIT_UNIFORMS + `varying vec3 vA,vW; varying vec2 vU; uniform float uWake;\n` + NOISE + /* glsl */`
    void main(){ vec2 P=vec2(abs(vW.x),vW.y); float pitch=.34; vec2 cell=(floor(P/pitch)+.5)*pitch, f=(P-cell)/pitch; float aa=clamp(1.7-fwidth(P.x)/pitch*2.6,0.,1.); vec2 q=mix(P,cell,aa); float led=mix(.5,smoothstep(.42,.2,length(f))*1.7,aa);
      float u=length(q-vec2(2.8,34.4))/56., v=vU.y; vec3 A=uColA,B=uColB;
      float vein=pow(1.-abs(vU.x*2.-1.),.6); float fl=vn2(q*.35+vec2(-uTime*.7,uTime*.2)); float fl2=vn2(q*.9+vec2(uTime*.3,-uTime*1.1));
      float cm=smoothstep(.44,.56,u+fl*.35-.12); vec3 c=mix(A,B,cm)*(.05+1.0*fl*fl2)*(.5+.8*uEnergy);
      float ph=fract(uBeat-u*1.7); c+=mix(A,B,cm)*pow(1.-ph,4.)*(.15+1.5*uDrop);                              // outward wave
      float fill=smoothstep(.04,.0,u-uBuild*1.05)*step(.01,uBuild); c+=mix(B,vec3(1.),.35*uBuild)*fill*(.35+.8*step(.5,fract(q.y*.22-uBeat*(1.+uBuild*3.)))*uBuild);
      float tw=step(.955,h21(floor(P/pitch)+floor(uTime*5.)*.13)); c+=vec3(.85,.95,1.)*tw*(uBreak*2.2+.25);
      float chk=step(.5,fract(q.x*.16+q.y*.16-uBeat*.5)); c+=mix(B,A,chk)*chk*uDrop*.55*uKick; if(uSec>4.5&&uSec<5.5) c+=A*step(.62,fract(q.y*.3+uBeat*.5))*.9*uKick;
      c+=(A+.35)*uAwake*(.3+fl); c*=led*uDim*(.35+.65*smoothstep(.0,.10,abs(fract(vU.x*6.+.42*(1.-v))-.5)))*(.55+.45*smoothstep(0.,.05,abs(v-.38)));
      c+=vec3(1.,.4,.1)*uFire*.05+uStrobe*.10;
      if(uWake>.001){ float on=smoothstep(uWake+.01,uWake-.06,u); c+=mix(vec3(1.,.16,.02),vec3(1.,.6,.25),on*smoothstep(uWake-.14,uWake-.02,u))*on*led*(.10+.55*fl*fl2+.5*smoothstep(uWake-.14,uWake-.02,u)); }
      float lm=max(c.r,max(c.g,c.b)), wh=min(c.r,min(c.g,c.b))/(lm+.01); c*=(.95-.55*wh)/(1.+.28*lm); gl_FragColor=vec4(c,.72); }` });
}
export function eyeMaterial(THREE, U, own) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...own }, side: THREE.DoubleSide, vertexShader: `attribute vec4 aMat; varying vec3 vO; varying float vS; void main(){ vO=position; vS=aMat.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: LIT_UNIFORMS + `varying vec3 vO; varying float vS; void main(){ vec2 q=vec2(vO.x*vS-2.7,vO.y-3.35); vec2 r=vec2(q.x*.8+q.y*.55,q.y*.85-q.x*.62); float d=length(r*vec2(.75,2.)); float iris=smoothstep(1.1,.15,d); float slit=smoothstep(.05,.16,abs(r.x-.05)+abs(r.y)*.12);
      float I=.9+1.4*uEnergy+uKick*(.6+2.4*uDrop)+uBuild*1.5+uAwake*(5.+2.*sin(uTime*17.)); I*=mix(1.,.55+.45*sin(uTime*.9),uBreak*.6); vec3 c=mix(uColA,vec3(1.,.42,.06),.45); c/=max(c.r,max(c.g,c.b)); c=mix(c*1.1,mix(c,vec3(1.),.75)*2.4,iris*iris)*mix(.25,1.,slit); gl_FragColor=vec4(c*I*max(uDim,uAwake),1.); }` });
}
