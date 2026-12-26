// GPU fireworks (ribbon per star). Flames and CO2 live in fx-jets.js.
import { strip, inst, mesh, clamp, sat, hash } from './fx-util.js';

// ---------------- fireworks: every star is a ribbon that follows its own analytic past
const SVS=`attribute vec4 iA,iB,iC,iD; uniform vec3 uCam; uniform float uT,uPx; varying vec3 vC; varying vec4 vK; varying float vS;
// iA origin,birth iB velocity,life iC rgb,kind iD trail,size,drag,grav
vec3 at(float t){ float k=iD.z, e=(1.-exp(-k*t))/k; vec3 p=iA.xyz+iB.xyz*e; p.y-=iD.w*(t-e)/k; return p; }
void main(){ float age=uT-iA.w, L=iB.w, tr=iD.x, s=position.x; float t=max(age-s*tr,0.); t=min(t,L);
  vec3 P=at(t), V=at(t+.03)-P, q=uCam-P; float d=length(q); float w=max(iD.y*(1.-s*.75),uPx*d*.8); vec3 sd=normalize(cross(V,q)+vec3(1e-6)); P+=sd*w*position.y;
  if(s<.01) P+=normalize(V)*w; vC=iC.rgb; vS=s; vK=vec4(age/L,position.y,iC.w,fract(iA.w*17.3+iB.x*3.1+iB.y*1.7));
  gl_Position=(age<0.||age>L+tr*.8)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`;
const SFS=`uniform float uT; varying vec3 vC; varying vec4 vK; varying float vS;
float h(float x){ return fract(sin(x*91.17)*4758.31); }
void main(){ float s=clamp(vS,0.,1.), a=pow(max(1.-vK.y*vK.y,0.),1.5)*smoothstep(0.,.035,s+.004), u=vK.x, id=vK.w; float fade=smoothstep(1.,.62,u)*step(u,1.); float k=vK.z; vec3 c=vC;
  float tail=pow(1.-s,1.6), head=exp(-s*26.)*3.2*fade;
  if(k<.5){ c=mix(vC,vec3(1.,.93,.8),exp(-u*9.)*.8); tail*=.55*fade; }                                  // peony
  else if(k<1.5){ float g=step(.52,h(floor(s*46.+id*40.)+floor(uT*22.)*.13+id)); tail=(tail*.7+.15*(1.-s))*(.35+1.3*g)*smoothstep(1.35,.45,u); head*=.6; } // willow / glitter gold
  else if(k<2.5){ head=step(.55,h(floor(uT*19.)+id*77.))*3.*step(s,.2)*smoothstep(1.,.8,u)*smoothstep(.08,.2,u); tail=0.; c=vec3(1.,.96,.88); }  // strobe stars
  else if(k>3.5){ tail=pow(1.-s,1.25)*1.15*step(u-s*.6,1.); head=exp(-s*30.)*3.*step(u,1.); }                      // rocket
  else { tail*=.9*fade; head*=1.3; }                                                                     // comet / rocket
  gl_FragColor=vec4(c*(tail+head)*a*2.1,1.); }`;

export function createFireworks(THREE,ctx,anchors,com,flareSet){
  const { Q,S }=ctx, N=Math.round(5000*Math.max(.42,Q.particles)), g=strip(THREE,7,N);
  const A=inst(THREE,g,'iA',N),B=inst(THREE,g,'iB',N),C=inst(THREE,g,'iC',N),D=inst(THREE,g,'iD',N); A.array.fill(-1e3); B.array.fill(.1);
  const m=mesh(THREE,g,{vertexShader:SVS,fragmentShader:SFS,uniforms:{uCam:com.uCam,uT:com.uT,uPx:com.uPx}},12);
  let k=0, lo=1e9, hi=-1, last=-1e3, rs=1; const rnd=()=>{ rs=(rs*16807)%2147483647; return rs/2147483647; };
  const NF=24, fl=new Float32Array(NF*8).fill(-1e3); let fk=0; // light events t,x,y,z,r,g,b,size
  function star(x,y,z,vx,vy,vz,t,life,trail,size,r,gg,b,kind,drag,grav){ const i=k*4; if(k<lo)lo=k; if(k>hi)hi=k; k=(k+1)%N;
    A.array[i]=x;A.array[i+1]=y;A.array[i+2]=z;A.array[i+3]=t; B.array[i]=vx;B.array[i+1]=vy;B.array[i+2]=vz;B.array[i+3]=life;
    C.array[i]=r;C.array[i+1]=gg;C.array[i+2]=b;C.array[i+3]=kind; D.array[i]=trail;D.array[i+1]=size;D.array[i+2]=drag;D.array[i+3]=grav; last=Math.max(last,t+life+trail); }
  function light(t,x,y,z,r,g,b,size){ const i=fk*8; fk=(fk+1)%NF; fl[i]=t;fl[i+1]=x;fl[i+2]=y;fl[i+3]=z;fl[i+4]=r;fl[i+5]=g;fl[i+6]=b;fl[i+7]=size; }
  const W=[1,.92,.78], G=[1,.55,.13], col=[0,0,0];
  const cnt=n=>Math.max(14,Math.round(n*(.35+.65*Q.particles)));
  function burst(kind,x,y,z,t,c1,c2,s){ const c=kind==='willow'||kind==='palm'?G:kind==='strobe'?W:c1; light(t,x,y,z,c[0],c[1],c[2],kind==='willow'?.8:1.1*s);
    const sph=(n,v,vj,life,trail,size,cc,kd,drag,grav,flat)=>{ const tilt=rnd()*3,ct=Math.cos(tilt),st=Math.sin(tilt); for(let i=0;i<n;i++){ let dx,dy,dz; if(flat){ const a=i/n*6.2832; dx=Math.cos(a);dy=Math.sin(a)*st;dz=Math.sin(a)*ct; } else { const u=1-2*(i+.5)/n,p=i*2.39996+tilt,q=Math.sqrt(1-u*u); dx=Math.cos(p)*q;dy=u;dz=Math.sin(p)*q; }
      const vv=v*1.72*(1-vj*rnd()); star(x,y,z,dx*vv,dy*vv,dz*vv,t+rnd()*.03,life*(1+.4*rnd()),trail,size*1.35,cc[0],cc[1],cc[2],kd,drag,grav); } };
    switch(kind){
      case 'willow': sph(cnt(110),27*s,.35,3.4,1.5,.10,G,1,1.15,5.2); break;
      case 'chrys': sph(cnt(140),44*s,.1,1.9,.55,.13,c1,3,1.75,5); sph(cnt(34),20*s,.2,1.7,.3,.13,c2,0,1.7,5); break;
      case 'ring': sph(cnt(44),42*s,.02,1.8,.3,.17,c1,0,1.7,5,true); sph(cnt(40),22*s,.3,1.7,.22,.13,c2,0,1.7,5); break;
      case 'palm': sph(cnt(16),38*s,.15,2.5,1.1,.32,G,1,1.3,7); sph(cnt(26),13*s,.3,1.4,.3,.13,c1,0,1.6,5); break;
      case 'strobe': sph(cnt(90),34*s,.5,2.8,.1,.24,W,2,1.5,3); break;
      case 'cross': { const n=cnt(16); for(let i=0;i<n;i++){ const u=1-2*(i+.5)/n,p=i*2.39996,q=Math.sqrt(1-u*u),v=68*s,vx=Math.cos(p)*q*v,vy=u*v,vz=Math.sin(p)*q*v,kd=1.5,tt=.62; star(x,y,z,vx,vy,vz,t,tt,.45,.18,c1[0],c1[1],c1[2],3,kd,5);
          const e=(1-Math.exp(-kd*tt))/kd,px=x+vx*e,py=y+vy*e-5*(tt-e)/kd,pz=z+vz*e; for(let j=0;j<4;j++){ const a=j*1.5708+.785; star(px,py,pz,Math.cos(a)*27,Math.sin(a)*27,(rnd()-.5)*8,t+tt,1.2,.4,.15,c2[0],c2[1],c2[2],3,1.8,5); } } } break;
      default: sph(cnt(170),47*s,.16,1.85,.26,.13,c1,0,1.8,5); sph(cnt(70),25*s,.3,1.75,.2,.13,c2,0,1.75,5); } }
  // full shell: rocket trail then burst after `fly` s (0 = immediate)
  function shell(kind,x,y,z,h,delay,c1,c2,s=1,fly=1.25){ const t=com.uT.value+delay; if(fly>0){ const kd=.9,gr=9,e=(1-Math.exp(-kd*fly))/kd, dx=(rnd()-.5)*16, vy=(h-y+gr*(fly-e)/kd)/e; star(x,y,z,dx/e,vy,0,t,fly,.75,.30,1,.55,.16,4,kd,gr); star(x,y,z,dx/e,vy,0,t,fly,.16,.24,1,.8,.5,4,kd,gr);
      for(let i=0,n=cnt(16);i<n;i++){ const q=(.15+.8*i/n)*fly,ee=(1-Math.exp(-kd*q))/kd; star(x+dx/e*ee,y+vy*ee-gr*(q-ee)/kd,z,(rnd()-.5)*5,vy*Math.exp(-kd*q)*.12,(rnd()-.5)*5,t+q,.35+.45*rnd(),.10,.10,1,.6,.2,3,1.5,9); } x+=dx; }
    burst(kind,x,h,z,t+fly,c1,c2,s); }
  function mine(x,y,z,delay,c1,c2,s=1){ const t=com.uT.value+delay; light(t,x,y+6,z,c1[0],c1[1],c1[2],.55*s); const n=cnt(34); for(let i=0;i<n;i++){ const a=rnd()*6.28,r=rnd()*.26,v=(30+34*rnd())*s,c=i%3?c1:c2; star(x,y,z,Math.cos(a)*r*v,v,Math.sin(a)*r*v,t+rnd()*.06,1.1+rnd()*.7,.36,.12,c[0],c[1],c[2],i%4===0?1:3,1.35,8); } }
  function comet(x,y,z,vx,vy,vz,delay,c,s=1){ const t=com.uT.value+delay; star(x,y,z,vx,vy,vz,t,1.9,.75,.26*s,c[0],c[1],c[2],3,.95,8); star(x,y,z,vx*.98,vy*.98,vz,t,2.0,1.0,.2*s,1,.7,.3,1,.95,8); }
  // spark fountain (gerb)
  function gerb(x,y,z,h,dur,delay,c){ const t=com.uT.value+delay, n=cnt(60*dur); for(let i=0;i<n;i++){ const a=rnd()*6.28,r=.13*Math.sqrt(rnd()),v=h*(1.5+.9*rnd()); star(x,y,z,Math.cos(a)*r*v,v,Math.sin(a)*r*v,t+rnd()*dur,.7+.5*rnd(),.16,.05,c[0],c[1],c[2],1,1.6,9); } }
  function update(flash){ const T=com.uT.value; m.visible=T<last;
    if(hi>=0){ for(const a of [A,B,C,D]){ a.addUpdateRange(lo*4,(hi-lo+1)*4); a.needsUpdate=true; } lo=1e9; hi=-1; }
    let r=0,g=0,b=0; for(let i=0;i<NF;i++){ const j=i*8,a=T-fl[j]; if(a<0||a>1.6) continue; const e=Math.exp(-a*3.4)*fl[j+7]; r+=fl[j+4]*e;g+=fl[j+5]*e;b+=fl[j+6]*e; }
    // brightest recent bursts get a glow sprite
    for(let i=0;i<flareSet.NX;i++){ const j=((fk-1-i+NF*2)%NF)*8,a=T-fl[j]; const e=a<0||a>.9?0:Math.exp(-a*6)*fl[j+7]; flareSet.setFlare(flareSet.burstBase+i,fl[j+1],fl[j+2],fl[j+3],e<.02?0:9+13*e,(fl[j+4]*.6+.4)*e*2.2,(fl[j+5]*.6+.35)*e*2.2,(fl[j+6]*.6+.28)*e*2.2,0); }
    const q=S.calm?.4:1, mm=Math.max(r,g,b,1); flash.r=r/mm*Math.min(mm,1.6)*.5*q; flash.g=g/mm*Math.min(mm,1.6)*.5*q; flash.b=b/mm*Math.min(mm,1.6)*.5*q; }
  return { mesh:m, star, shell, mine, comet, gerb, update, rnd, G, W };
}
