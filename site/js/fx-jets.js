// Volumetric flames and CO2: one instanced cone per jet, raymarched inside analytic bounds (5 shells on low, 14 / 20 steps on mid / high).
import { inst, mesh, hash, noise3D } from './fx-util.js';

const RA=.045, RB=.125; // cone radius = RA + RB*y, y along the jet in units of its height
const VS=`attribute vec4 iA,iB,iC; uniform vec3 uCam; uniform float uT; varying vec3 vL,vO,vP; varying vec4 vK,vM;
// iA pos,height  iB dir,birth  iC dur,seed,kind,mode   (position: cos,y,sin)
void main(){ float age=uT-iB.w, H=iA.w, life=iC.x+(iC.z>.5?1.3:.62); vec3 D=normalize(iB.xyz), X=normalize(cross(D,vec3(0.,.02,1.))), Z=cross(X,D);
  float y=position.y*1.27-.02, R=(${RA}+${RB}*max(y,0.))*1.09; vec3 P=iA.xyz+(D*y+(X*position.x+Z*position.z)*R)*H, q=uCam-P; float d=length(q);
  P+=q/d*clamp(1.4*R*H+.4,0.,max(d-.4,0.)); vP=P; vec3 l=P-iA.xyz, o=uCam-iA.xyz; // depth of the front surface, same screen pixel
  vL=vec3(dot(l,X),dot(l,D),dot(l,Z))/H; vO=vec3(dot(o,X),dot(o,D),dot(o,Z))/H; vK=vec4(age,iC.x,iC.y,iC.z); vM=vec4(H,floor(clamp(float(STEPS)*27./max(length(uCam-iA.xyz-D*H*.4),1.),min(float(STEPS),6.),float(STEPS))),iC.w,0.); // fewer steps far away
  gl_Position=(age<0.||age>life||H<.1)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`;
const FS=`uniform highp sampler3D uN3; uniform vec3 uColA,uColB,uCam; uniform float uStrobe,uFire,uKick; varying vec3 vL,vO,vP; varying vec4 vK,vM;
float hs(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){ vec3 rd=normalize(vL-vO), ro=vO, wr=normalize(vP-uCam); float H=vM.x, age=vK.x, sd=vK.z*7.31, off=max(age-vK.y,0.);
  // ray vs cone, then slab
  float q0=${RA}+${RB}*ro.y, k=${RB}*rd.y, A=dot(rd.xz,rd.xz)-k*k, B=dot(ro.xz,rd.xz)-q0*k, C=dot(ro.xz,ro.xz)-q0*q0, D=B*B-A*C; float t0=0.,t1=1e4;
  if(abs(A)<1e-5) A=1e-5;
  if(A>0.){ if(D<0.) discard; float s=sqrt(D); t0=(-B-s)/A; t1=(-B+s)/A; }
  else if(D>0.){ float s=sqrt(D), a=(-B+s)/A, b=(-B-s)/A; if(rd.y>0.) t0=max(a,b); else t1=min(a,b); }
  float iy=1./(abs(rd.y)<1e-4?1e-4:rd.y), ya=(-.02-ro.y)*iy, yb=(1.25-ro.y)*iy; t0=max(max(t0,min(ya,yb)),.5/H); t1=min(t1,max(ya,yb)); if(t1<=t0) discard;
  bool fl=vK.w<.5; float f=fl?1.12*(1.-exp(-age*11.))*(1.-.35*smoothstep(0.,.6,off)):1.12*(1.-exp(-age*9.))*(1.-.45*smoothstep(0.,.9,off));
  float ds=(t1-t0)/vM.y, t=t0+ds*(STEPS>6?hs(gl_FragCoord.xy):.5), T=1.; vec3 col=vec3(0.); float tt=age*(fl?2.7:3.2), dens;
  for(int i=0;i<STEPS;i++,t+=ds){ if(float(i)>=vM.y) break; vec3 p=ro+rd*t; float y=p.y; if(y>f+.2) continue; float yp=max(y,0.), yy=y+.32*y*y;
    vec2 c=vec2(sin(yy*8.3-tt*6.1+sd*20.)+.6*sin(yy*17.-tt*12.7+sd*9.),sin(yy*7.1-tt*5.3+sd*31.)+.6*sin(yy*15.-tt*11.3+sd*5.))*(fl?.016:.010)*yp; float r=length(p.xz-c);
    vec3 wp=uCam+wr*t*H, mz=(wp-vec3(0.,16.5,1.))/vec3(4.6,6.6,5.2); float fade=smoothstep(-.008,.012,y)*smoothstep(1.24,1.02,y)*max(smoothstep(1.,1.5,length(mz)),step(1.5,vM.z))*smoothstep(.5,2.2,t*H);
    if(fl){ float puff=exp(-pow((y-f*.86)/.15,2.))*smoothstep(.12,.5,age), w=.014+.052*pow(yp,.72)+.030*puff, e=mix(.2,1.12,smoothstep(0.,.75,y))+off*.9, d=1.2-r/w; if(d<-1.7*e) continue;
      vec4 n=texture(uN3,vec3(p.x*3.1+sd,yy*1.0-tt*1.0,p.z*3.1+sd*.7)); float n2=texture(uN3,vec3(p.x*6.2-sd,yy*1.75-tt*1.8,p.z*6.2)+n.r*.22).g; float nn=n.r*.62+n2*.38;
      d+=(nn-.5)*e*3.7; d=min(d,(f-y)*7.+(nn-.45)*2.6); if(off>0.) d=min(d,(y-1.05*(1.-exp(-off*2.2))+.05)*7.+(nn-.45)*2.2); d-=off*4.8;
      float fil=mix(1.,.52+.80*smoothstep(.25,.8,n2*.6+n.g*.4),smoothstep(.05,.45,y)), h=clamp(d*.75,0.,1.)*fil*mix(1.15,.93,smoothstep(.06,.30,y))*(1.-.36*smoothstep(.5,1.1,y))*(.35+.65*exp(-off*3.));
      dens=smoothstep(0.,.42,d)*fade*44.; float sm=smoothstep(-.55,.05,d)*(1.-smoothstep(0.,.3,d))*smoothstep(.45,1.,y+off*.7)*exp(-off*1.6)*fade*13.;
      if(dens+sm<.02) continue; float a=1.-exp(-(dens+sm)*ds); // black-body: red -> orange -> yellow -> white
      vec3 em=vec3(3.6*h,2.9*pow(h,2.1),1.8*pow(h,5.))*(.5+1.1*h), sk=vec3(.10,.034,.014)*(.25+1.3*n.g*n2); // soot lit from the fire below
      col+=T*a*(em*dens+sk*sm)/(dens+sm); T*=1.-a; }
    else { float w=.015+.080*pow(yp,.9)+off*.05, e=mix(.35,2.1,smoothstep(.1,1.,y+off)), d=1.1-r/w; if(d<-1.2*e) continue;
      vec3 u=vec3(p.x*4.2+sd,yy*1.5-tt*1.5,p.z*4.2); vec4 n=texture(uN3,u); float n2=texture(uN3,vec3(p.x*10.-sd,yy*4.2-tt*4.,p.z*10.)+n.r*.08).g, nn=n.r*.6+n2*.4;
      d+=(nn-.5)*e*1.9; d=min(d,(f-y)*6.+(nn-.4)*2.5); dens=smoothstep(0.,.6,d)*(1.-.5*smoothstep(.3,1.1,y))*exp(-off*3.6)*fade*34.; if(off>0.) dens*=smoothstep(off*.7-.05,off*.7+.12,y+nn*.15); if(dens<.02) continue;
      float sh=clamp(.62+(n.r-texture(uN3,u+vec3(.05,.10,.09)).r)*2.6,.18,1.25)*(.72+.28*smoothstep(-.6,.6,p.z/w)), a=1.-exp(-dens*ds), sx=smoothstep(-.8,.8,p.x/w+(nn-.5));
      vec3 c=(mix(uColB,uColA,sx)*.75+vec3(.62))*(.85+.25*uKick)+vec3(1.)*uStrobe*.45+vec3(1.,.42,.1)*uFire*.30; col+=T*a*c*sh; T*=1.-a; }
    if(T<.03) break; }
  gl_FragColor=vec4(col,1.-T); if(T>.995) discard; }`;

export function createJets(THREE,ctx,anchors,com){
  const { U,Q }=ctx, N=56, g=new THREE.InstancedBufferGeometry(), p=[], ix=[], M=8;
  for(let j=0;j<2;j++) for(let i=0;i<M;i++){ const a=i/M*Math.PI*2; p.push(Math.cos(a),j,Math.sin(a)); } p.push(0,0,0, 0,1,0);
  for(let i=0;i<M;i++){ const n=(i+1)%M; ix.push(i,M+i,n, n,M+i,M+n, 2*M,i,n, 2*M+1,M+n,M+i); } // outward winding
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.setIndex(ix); g.instanceCount=N;
  const A=inst(THREE,g,'iA',N),B=inst(THREE,g,'iB',N),C=inst(THREE,g,'iC',N); B.array.fill(-1e3);
  const m=mesh(THREE,g,{vertexShader:VS,fragmentShader:FS,defines:{STEPS:Q.tier==='low'?5:Q.tier==='mid'?14:20},side:THREE.BackSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendEquation:THREE.AddEquation,
    uniforms:{uN3:{value:noise3D(THREE)},uCam:com.uCam,uT:com.uT,uColA:U.uColA,uColB:U.uColB,uStrobe:U.uStrobe,uFire:U.uFire,uKick:U.uKick}},26);
  let k=0, seed=0; const NG=6, glow=new Float32Array(NG*4), st={ fire:0, x:0 }; // glow: strongest flames now (x,y,z,level)
  // kind 0 flame, 1 co2
  function jet(kind,p,h,dur,delay,dx,dy,dz,mode=1){ const i=k*4; k=(k+1)%N; seed=(seed+.377)%1; const s=.9+hash(seed*91)*.2;
    A.array[i]=p.x;A.array[i+1]=p.y;A.array[i+2]=p.z+(mode>1?0:.35);A.array[i+3]=h*s; B.array[i]=dx;B.array[i+1]=dy;B.array[i+2]=dz;B.array[i+3]=com.uT.value+delay;
    C.array[i]=dur;C.array[i+1]=seed;C.array[i+2]=kind;C.array[i+3]=mode; A.needsUpdate=B.needsUpdate=C.needsUpdate=true; }
  function update(){ const T=com.uT.value; let f=0,fx=0,any=0; glow.fill(0);
    for(let i=0;i<N;i++){ const j=i*4, a=T-B.array[j+3], d=C.array[j]; if(a>d+1.4||A.array[j+3]<.1) continue; any=1; if(a<0||C.array[j+2]>.5) continue;
      const off=Math.max(0,a-d), v=(1-Math.exp(-a*9))*Math.exp(-off*5.5)*A.array[j+3]/14; f+=v; fx+=v*A.array[j];
      let lo=0; for(let q=1;q<NG;q++) if(glow[q*4+3]<glow[lo*4+3]) lo=q; if(v>glow[lo*4+3]){ glow[lo*4]=A.array[j]; glow[lo*4+1]=A.array[j+1]+A.array[j+3]*.22; glow[lo*4+2]=A.array[j+2]+.8; glow[lo*4+3]=v; } }
    m.visible=!!any; st.fire=.62*(1-Math.exp(-f*.3)); st.x+=((f>.02?fx/f:0)-st.x)*.35; return st.fire; }
  return { mesh:m, jet, update, glow, NG, st };
}
