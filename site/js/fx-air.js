// Things in the air: confetti & streamers, embers, stage haze.
import { strip, inst, mesh, hash } from './fx-util.js';

const CVS=`attribute vec4 iA,iB,iC; uniform float uT,uKick,uFire,uStrobe; uniform vec3 uColA,uColB,uFlash; varying vec3 vL; varying float vF;
// iA origin,birth iB velocity,fall iC rgb,kind(0 flake,1 streamer)+seed
vec3 at(float t){ float e=(1.-exp(-1.5*t))/1.5; vec3 p=iA.xyz+iB.xyz*e; p.y-=iB.w*max(t-e,0.); float s=fract(iC.w)*40.; float k=min(t,1.5); p.x+=sin(t*1.1+s)*.8*k+sin(uT*.3+p.z*.1)*k*.7; p.z+=cos(t*.9+s*1.7)*.7*k; return p; }
void main(){ float age=uT-iA.w, sd=fract(iC.w), st=step(1.,iC.w); vec3 P; vec3 n; 
  if(st>.5){ float t=max(age-position.x*.55,0.); P=at(t); vec3 V=normalize(at(t+.05)-P+vec3(.001)); float a=position.x*14.+sd*20.+uT*3.; vec3 s=normalize(vec3(cos(a),.25,sin(a))); P+=s*position.y*(.045+.0012*distance(cameraPosition,P))+vec3(sin(position.x*9.+uT*4.+sd*30.),0.,cos(position.x*8.+uT*3.))*.10*min(age,1.); n=normalize(cross(V,s)+vec3(1e-4)); }
  else { P=at(age); float d0=distance(cameraPosition,P); float a=age*(3.+6.*sd)+sd*50., b=age*(2.+5.*fract(sd*7.))+sd*90.; vec3 u=vec3(cos(a),sin(a)*sin(b),sin(a)*cos(b)), v=vec3(-sin(a)*.3,cos(b),-sin(b)); float gs=1.+min(d0*.035,2.2); P+=(u*(position.x-.5)*.11+v*position.y*.036)*gs; n=normalize(cross(u,v)); }
  float land=smoothstep(.02,.0,P.y); P.y=max(P.y,.03); vec3 V=normalize(cameraPosition-P);
  float ls=clamp(.5-P.z*.012,.12,1.); float sp=pow(abs(n.y*.6+n.z*.55),6.); vec3 li=(mix(uColA,uColB,step(.5,fract(sd*3.)))*(.75+.7*uKick)*ls+.24+vec3(1.,.4,.1)*uFire*1.1*ls+uStrobe*.9+uFlash*.5); vL=iC.rgb*li*(.45+.55*abs(n.z))+li*sp*.9; vF=1.;
  float d=distance(cameraPosition,P); gl_Position=(age<0.||age>18.||P.y<.05&&age>14.||d<.35)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`;
const CFS=`varying vec3 vL; void main(){ gl_FragColor=vec4(vL,1.); }`;

const EVS=`attribute vec4 iA; uniform float uT,uAmt,uPx,uFire; varying vec2 vU; varying float vI;
void main(){ float s=iA.w, L=6.+5.*fract(s*7.), t=mod(uT+s*L*9.,L), u=t/L; vec3 P=iA.xyz; P.y+=u*(16.+14.*fract(s*3.)+22.*step(.7,fract(s*11.))); P.x+=sin(uT*.5+s*60.)*2.2*u+sin(t*2.+s*9.)*.35; P.z+=cos(uT*.4+s*80.)*2.*u+u*6.; vec3 q=cameraPosition-P; float d=length(q); vU=vec2(position.x*2.-1.,position.y);
  vI=sin(u*3.1416)*(.45+.55*sin(uT*(7.+9.*s)+s*70.))*step(fract(s*13.),uAmt)*smoothstep(.6,2.,d); vec4 m=viewMatrix*vec4(P,1.); m.xy+=vU*max(.022+.02*fract(s*5.),uPx*d*.9); gl_Position=vI<.01?vec4(2.,2.,2.,1.):projectionMatrix*m; }`;
const EFS=`varying vec2 vU; varying float vI; void main(){ float r=dot(vU,vU); gl_FragColor=vec4(vec3(3.6,.95,.13)*vI*max(0.,1.-r)*(1.-r*.4),1.); }`;

const HVS=`attribute vec4 iA; varying vec3 vP; varying vec2 vU; varying float vK; void main(){ vU=vec2(position.x*2.-1.,position.y*.5+.5); vK=iA.w; vP=vec3(vU.x*78.,-1.+vU.y*(34.+iA.y),iA.z); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const HFS=`uniform sampler2D uNz; uniform float uT,uAmt,uKick,uFire; uniform vec3 uColA,uColB,uFlash,uCam; varying vec3 vP; varying vec2 vU; varying float vK;
void main(){ float n=texture2D(uNz,vec2(vP.x*.008+uT*.004*vK,vP.y*.014-uT*.003+vK*.37)).r, n2=texture2D(uNz,vec2(vP.x*.02-uT*.008,vP.y*.03+vK*.7)).g; float d=smoothstep(.28,.95,n*.7+n2*.4);
  float e=smoothstep(1.,.55,abs(vU.x))*smoothstep(0.,.10,vU.y)*pow(max(1.-vU.y,0.),1.5); vec3 c=mix(uColA,uColB,smoothstep(-.35,.35,sin(vP.x*.055+vK)+(n-.5)))*(.028+.03*uKick)*uAmt+vec3(1.,.36,.08)*uFire*.07*exp(-vU.y*3.5)+uFlash*.02;
  gl_FragColor=vec4(c*d*e*smoothstep(3.,14.,abs(uCam.z-vP.z)),1.); }`;

export function createAir(THREE,ctx,anchors,com,rnd){
  const { Q,S,U }=ctx, N=Math.round(2400*Math.max(.35,Q.particles));
  const g=strip(THREE,5,N), A=inst(THREE,g,'iA',N),B=inst(THREE,g,'iB',N),C=inst(THREE,g,'iC',N); A.array.fill(-1e3);
  const conf=mesh(THREE,g,{transparent:false,depthWrite:true,blending:THREE.NoBlending,vertexShader:CVS,fragmentShader:CFS,uniforms:{uT:com.uT,uKick:U.uKick,uFire:U.uFire,uStrobe:U.uStrobe,uColA:U.uColA,uColB:U.uColB,uFlash:U.uFlash}},2);
  let k=0,last=-1e3;
  // blast ~share of the pool from deck cannons, part of it around the player
  function confetti(share=.4){ const n=Math.round(N*share),T=com.uT.value,src=anchors.co2; last=T+18; const lo=k; let wrap=false;
    for(let q=0;q<n;q++){ const i=k*4; k++; if(k>=N){k=0;wrap=true;} const near=rnd()<.5,p=src[(rnd()*src.length)|0],st=rnd()<.16;
      if(near){ A.array[i]=S.player.x+(rnd()-.5)*30;A.array[i+1]=8+rnd()*13;A.array[i+2]=S.player.z+(rnd()-.72)*30;A.array[i+3]=T+.35+rnd()*1.1;B.array[i]=(rnd()-.5)*8;B.array[i+1]=2+rnd()*8;B.array[i+2]=(rnd()-.2)*9; }
      else { const v=34+rnd()*46,a=.55+rnd()*.75,y=(rnd()-.5)*1.3; A.array[i]=p.x;A.array[i+1]=p.y;A.array[i+2]=p.z;A.array[i+3]=T+rnd()*.35;B.array[i]=Math.sin(y)*Math.cos(a)*v;B.array[i+1]=Math.sin(a)*v;B.array[i+2]=Math.cos(y)*Math.cos(a)*v*1.25; }
      B.array[i+3]=st?1.7+rnd()*.7:1.1+rnd()*.9; const h=rnd(); if(h<.42){C.array[i]=1;C.array[i+1]=.62;C.array[i+2]=.16;} else if(h<.7){C.array[i]=C.array[i+1]=C.array[i+2]=.95;} else { const c=h<.85?S.colA:S.colB; C.array[i]=c.r;C.array[i+1]=c.g;C.array[i+2]=c.b; }
      C.array[i+3]=(st?1:0)+rnd()*.98; }
    for(const a of [A,B,C]){ if(!wrap) a.addUpdateRange(lo*4,n*4); a.needsUpdate=true; } }
  // small pinch of flakes thrown up from the ground at x,z
  function pinch(x,z,n){ const T=com.uT.value; last=Math.max(last,T+7); for(let q=0;q<n;q++){ const i=k*4; k=(k+1)%N; const a=rnd()*6.283,v=2+rnd()*3.5; A.array[i]=x+Math.cos(a)*.7;A.array[i+1]=1.6;A.array[i+2]=z+Math.sin(a)*.7;A.array[i+3]=T-0; B.array[i]=Math.cos(a)*v;B.array[i+1]=7+rnd()*6;B.array[i+2]=Math.sin(a)*v;B.array[i+3]=1.2+rnd()*.7; const c=rnd()<.5?S.colA:S.colB,w=rnd()<.3?1:0; C.array[i]=Math.max(c.r,w);C.array[i+1]=Math.max(c.g,w*.9);C.array[i+2]=Math.max(c.b,w*.7);C.array[i+3]=rnd()*.98; } A.needsUpdate=B.needsUpdate=C.needsUpdate=true; }
  const NE=Math.round(320*Math.max(.35,Q.particles)), eg=strip(THREE,1,NE), EA=inst(THREE,eg,'iA',NE); for(let i=0;i<NE;i++){ const far=i%3===0; EA.setXYZW(i,(hash(i)-.5)*(far?100:120),far?.5:4*hash(i+.5),far?6+hash(i*1.3)*46:-2+hash(i*1.7)*9,hash(i*2.3)); }
  const uAmt={value:.5}, em=mesh(THREE,eg,{vertexShader:EVS,fragmentShader:EFS,uniforms:{uT:com.uT,uAmt,uPx:com.uPx,uFire:U.uFire}},14);
  let hz=null; const uHz={value:1}; if(Q.haze){ const L=3,hg=strip(THREE,1,L),H=inst(THREE,hg,'iA',L); H.setXYZW(0,0,14,-8,1); H.setXYZW(1,0,4,2.5,2.3); H.setXYZW(2,0,-10,9,3.7);
    hz=mesh(THREE,hg,{vertexShader:HVS,fragmentShader:HFS,uniforms:{uNz:com.uNz,uCam:com.uCam,uT:com.uT,uAmt:uHz,uKick:U.uKick,uFire:U.uFire,uColA:U.uColA,uColB:U.uColB,uFlash:U.uFlash}},10); }
  function update(){ conf.visible=com.uT.value<last; }
  return { conf, embers:em, haze:hz, confetti, pinch, uAmt, uHz, update };
}
