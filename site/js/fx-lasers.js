// Laser lines (min pixel width ribbons) and liquid-sky sheets.
import { strip, inst, mesh, fract, hash, hash2, clamp, smooth, lerp } from './fx-util.js';
import { rollDim } from './fx-beams.js';

const VS=`attribute vec4 iA,iB,iC; uniform vec3 uCam; uniform float uPx; varying vec3 vP,vC,vD; varying float vA,vX;
void main(){ float L=iA.w, x=position.x; x=x*x*.6+x*.4; vec3 P=iA.xyz+iB.xyz*L*x, q=uCam-P; float d=length(q);
  float w=max(.016,uPx*d*.5)*3.*iB.w; vec3 s=normalize(cross(iB.xyz,q)+vec3(1e-5)); P+=s*w*position.y; vP=P; vA=position.y; vX=L*x; vC=iC.rgb; vD=iB.xyz;
  gl_Position=dot(iC.rgb,vec3(1.))<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`;
const FS=`uniform sampler2D uNz; uniform vec3 uCam; uniform float uT; varying vec3 vP,vC,vD; varying float vA,vX;
void main(){ float a=vA*vA; vec3 q=uCam-vP; float d=length(q);
  float n=texture2D(uNz,vec2(vP.x*.03+uT*.012,vP.z*.035+vP.y*.03-uT*.02)).r; float smoke=.22+1.55*n*n;
  float c=dot(vD,q)/d; float ph=.55+1.5*pow(max(.5+.5*c,0.),4.);
  float f=(exp(-vX*.0085)+.9*exp(-vX*.09))*ph*smoke*smoothstep(.4,4.,d);
  float l=max(vC.r,max(vC.g,vC.b)); vec3 core=mix(vC,vec3(l),.16);
  gl_FragColor=vec4((core*exp(-a*13.)*1.7+vC*exp(-a*3.2)*(1.-a)*.22)*f,1.); }`;

const SVS=`attribute vec4 iA,iB,iN,iC,iD; uniform float uT; varying vec3 vP,vC; varying float vR,vA; varying vec2 vS;
void main(){ float a=position.x*2.-1., r=position.y*.5+.5; vec3 D=iB.xyz,N=iN.xyz,S=normalize(cross(D,N)); vec3 dir;
  if(iN.w>.5){ float t=a*3.14159; dir=normalize(D+(S*cos(t)+N*sin(t))*iB.w); }
  else { float t=a*iB.w; dir=D*cos(t)+S*sin(t)+N*(sin(t*iD.z+iD.y)*iC.w); }
  float R=iA.w*r; vec3 P=iA.xyz+dir*R; vP=P; vR=R; vA=a; vC=iC.rgb; vS=iD.xw;
  gl_Position=dot(iC.rgb,vec3(1.))<.003?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`;
const SFS=`uniform sampler2D uNz; uniform vec3 uCam; uniform float uT; varying vec3 vP,vC; varying float vR,vA; varying vec2 vS;
void main(){ vec3 q=uCam-vP; float d=length(q); vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); float c=abs(dot(n,q/d)); float path=1./(c+.16);
  vec2 w=vP.xz*.016+vP.yy*.007; vec2 wp=texture2D(uNz,w*.8+uT*vec2(.010,.006)).ra-.5;
  float s=texture2D(uNz,w*1.7+wp*.35+uT*vec2(-.012,.02)).r; float s2=texture2D(uNz,w*5.+wp*.6-uT*vec2(.02,.03)).b;
  vec2 w4=w*4.3+wp*1.1+vec2(s,s2)*.10+uT*vec2(-.018,.034); float w3=texture2D(uNz,w4).b, w5=texture2D(uNz,w4*2.3-uT*.03).b; float vein=pow(w3,5.)*1.6+pow(w5,6.)*.7; float smoke=.03+(1.5*pow(smoothstep(.15,.9,s),2.)*(.25+.8*s2)+vein*1.5)*smoothstep(.1,.6,s);
  float st=texture2D(uNz,vec2(vA*1.3,uT*.05)).g; float ray=.72+.42*(st-.3)+(.24*sin(vA*260.)+.12*sin(vA*97.+1.))*clamp(1.2-fwidth(vA)*150.,0.,1.);
  float sl=vS.x>.5?smoothstep(-.1,.12,sin(vA*vS.x*3.14159+vS.y)):1.;
  float edge=1.+4.5*smoothstep(1.-.0045-1.2*fwidth(vA),1.-.0045,abs(vA)); float f=(exp(-vR*.02)+.5*exp(-vR*.11))*smoothstep(1.,7.,d);
  gl_FragColor=vec4(vC*smoke*ray*sl*edge*f*path*.27,1.); }`;

// ---- line patterns. e={x,y,z,u,s(side -1/0/1),i,top}, j/J line, t beat phase, p free param 0..1; o=[dx,dy,dz,level]
const ang=(o,yaw,el)=>{ const c=Math.cos(el); o[0]=Math.sin(yaw)*c; o[1]=Math.sin(el); o[2]=Math.cos(yaw)*c; o[3]=1; };
const over=e=>clamp(Math.atan2(5.2-e.y,40),-.3,.2); // elevation passing just above heads
export const LAS={
  fan:(o,e,j,J,t,p)=>{ const a=J>1?j/(J-1)*2-1:0; ang(o,-e.u*.35+a*(.75+.2*Math.sin(t*.2)),over(e)+.10+.13*Math.sin(t*.35+e.i)); },
  wave:(o,e,j,J,t)=>{ const a=J>1?j/(J-1)*2-1:0; ang(o,-e.u*.4+a*.8,over(e)+.16+.13*Math.sin(t*Math.PI/2+a*4+e.i)); },
  sky:(o,e,j,J,t)=>{ const a=J>1?j/(J-1)*2-1:0; const y=a*1.15+Math.sin(t*.15+e.i)*.15; o[0]=Math.sin(y)-e.u*.25; o[1]=Math.cos(y)*.95+.1; o[2]=.42+.3*Math.sin(t*.2+e.i); o[3]=1; },
  cross:(o,e,j,J,t)=>{ const a=J>1?j/(J-1):0; const s=e.u===0?(j&1?1:-1):-Math.sign(e.u); ang(o,s*(.35+a*.55),over(e)+.03+a*.42+.05*Math.sin(t*.5)); },
  tunnel:(o,e,j,J,t)=>{ const a=j/J*6.2832+t*.35*(e.i&1?1:-1), r=.24+.05*Math.sin(t*.4+e.i); ang(o,-e.u*.62+Math.cos(a)*r,over(e)+.24+Math.sin(a)*r); },
  converge:(o,e,j,J,t)=>{ const a=j/J*6.2832+t*.12, r=13+6*Math.sin(t*.25); o[0]=Math.cos(a)*r-e.x; o[1]=22+Math.sin(a)*r*.8-e.y; o[2]=58-e.z; o[3]=1; },
  burst:(o,e,j,J,t)=>{ const b=Math.floor(t); ang(o,-e.u*.3+(hash2(e.i*31+j,b)*2-1)*.95,over(e)+.04+hash2(b+7,e.i*17+j)*.75); },
  strips:(o,e,j,J,t)=>{ const b=Math.floor(t*2); ang(o,-e.u*.5+((j/J*2-1)+((b*.37)%1-.5)*.3)*.7,over(e)+.05+(j%3)*.13); o[3]=((j+b+e.i)&1)?1:0; },
  vfan:(o,e,j,J,t)=>{ const a=J>1?j/(J-1):0; ang(o,-e.u*.55+.35*Math.sin(t*Math.PI/8+e.i*.5),over(e)+a*1.05); },
  chase:(o,e,j,J,t,p,E)=>{ LAS.vfan(o,e,j,J,t); o[3]=Math.floor(t*2)%E===e.i||E-1-Math.floor(t*2)%E===e.i?1:.0; },
  narrow:(o,e,j,J,t,p)=>{ const a=J>1?j/(J-1)*2-1:0, w=lerp(.95,.05,p); ang(o,-e.u*.4*(1-p)+a*w,lerp(over(e)+.12,1.25,p*p)); },
  lonely:(o,e,j,J,t)=>{ const a=J>1?j/(J-1)*2-1:0; ang(o,-e.u*.7+a*.10+.35*Math.sin(t*.12+e.i),over(e)+.2+.08*Math.sin(t*.1+e.i)); o[3]=e.i%4===1?1:0; },
  grid:(o,e,j,J,t)=>{ const a=J>1?j/(J-1)*2-1:0; if(e.i&1) ang(o,-Math.sign(e.u||1)*(.95+.1*Math.sin(t*.3)),over(e)+.08+(a+1)*.33); else ang(o,a*1.05,over(e)+.12+.05*Math.sin(t*.4+e.i)); },
};
// ---- sheet patterns: f(slot k, write) configure sheet k; sh = scratch {on,x,y,z,dx,dy,dz,nx,ny,nz,spread,mode,wave,slice,sp,wf,len,c}
const V=(s,yaw,el,roll)=>{ const c=Math.cos(el); s.dx=Math.sin(yaw)*c;s.dy=Math.sin(el);s.dz=Math.cos(yaw)*c;
  let nx=-Math.sin(yaw)*Math.sin(el),ny=c,nz=-Math.cos(yaw)*Math.sin(el); const rx=Math.cos(yaw),rz=-Math.sin(yaw),a=Math.cos(roll),b=Math.sin(roll);
  s.nx=nx*a+rx*b; s.ny=ny*a; s.nz=nz*a+rz*b; };
export const SHEET={
  off:s=>{ s.on=0; },
  liquid:(s,k,e,t)=>{ s.on=k<2?1:0; V(s,(e.u<0?1:-1)*(.12+.22*Math.sin(t*.22)),over(e)+.012+.014*Math.sin(t*.35+k*2),(k?1:-1)*.05); s.spread=.62; s.wave=.016; s.wf=3; s.c=k&1; },
  single:(s,k,e,t)=>{ s.on=k===0?1:0; V(s,-e.u*.5+.1*Math.sin(t*.1),over(e)+.05+.05*Math.sin(t*.13),.10*Math.sin(t*.09)); s.spread=1.05; s.wave=.02; s.wf=2; s.c=1; },
  wings:(s,k,e,t)=>{ s.on=k<4?1:0; const d=e.u<0?1:-1; V(s,d*.45,over(e)+.2+(k>>1)*.22,d*(.55+.18*Math.sin(t*.4+k))); s.spread=.5; s.c=k>>1; },
  tunnel:(s,k,e,t)=>{ s.on=k<2?1:0; V(s,-e.u*.75,over(e)+.2,t*.25); s.mode=1; s.spread=.26+.06*Math.sin(t*.3+k*3); s.slice=k?6:0; s.c=k&1; },
  slice:(s,k,e,t)=>{ s.on=k<4?1:0; const b=Math.floor(t); V(s,-e.u*.5,over(e)+.06+(k>>1)*.2,(hash2(k,b)-.5)*1.1); s.spread=.8; s.slice=9; s.sp=b*1.7; s.c=k&1; },
  vert:(s,k,e,t)=>{ s.on=k<4?1:0; V(s,-e.u*.6+.45*Math.sin(t*.35+k),.42,1.5708); s.spread=.42; s.c=k&1; },
  sky:(s,k,e,t)=>{ s.on=k<4?1:0; V(s,-e.u*.3,.72+.12*Math.sin(t*.2+k),(e.u<0?1:-1)*(.32+.2*Math.sin(t*.17+k))); s.spread=.7; s.wave=.06; s.wf=4; s.c=k&1; },
};

export function createLasers(THREE,ctx,anchors,com,beams){
  const { Q,S }=ctx, src=anchors.lasers, E=src.length, N=Q.lasers, J=Math.max(2,Math.floor(N/E)); let mx=1; for(const l of src) mx=Math.max(mx,Math.abs(l.p.x));
  const em=src.map((l,i)=>({x:l.p.x,y:l.p.y,z:l.p.z,u:l.p.x/mx,i,top:0})); // i is re-ranked by x
  { const y=em.map(e=>e.y).sort((a,b)=>a-b), mid=(y[0]+y[y.length-1])/2; for(const e of em) e.top=e.y>mid?1:0; }
  em.slice().sort((a,b)=>a.x-b.x).forEach((e,i)=>e.i=i);
  const T=E*J, g=strip(THREE,12,T), A=inst(THREE,g,'iA',T), B=inst(THREE,g,'iB',T), C=inst(THREE,g,'iC',T);
  const m=mesh(THREE,g,{vertexShader:VS,fragmentShader:FS,uniforms:{uNz:com.uNz,uCam:com.uCam,uT:com.uT,uPx:com.uPx}},24);
  // sheets
  const K=Q.tier==='low'?2:4, W=40, sg=new THREE.InstancedBufferGeometry(), p=[], ix=[], RR=7;
  for(let i=0;i<=W;i++) for(let r=0;r<=RR;r++){ const q=r/RR; p.push(i/W,Math.max(.004,q*q)*2-1,0); if(i<W&&r<RR){ const a=i*(RR+1)+r,b=a+RR+1; ix.push(a,b,a+1,a+1,b,b+1); } }
  sg.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); sg.setIndex(ix); sg.instanceCount=K;
  const sA=inst(THREE,sg,'iA',K),sB=inst(THREE,sg,'iB',K),sN=inst(THREE,sg,'iN',K),sC=inst(THREE,sg,'iC',K),sD=inst(THREE,sg,'iD',K);
  const sm=mesh(THREE,sg,{vertexShader:SVS,fragmentShader:SFS,uniforms:{uNz:com.uNz,uCam:com.uCam,uT:com.uT}},22);
  // symmetric emitter pairs for sheets, lowest first
  const low=em.slice().sort((a,b)=>a.y-b.y||Math.abs(b.u)-Math.abs(a.u)); const pick=[low.find(e=>e.u<0)||em[0],low.find(e=>e.u>0)||em[0]];
  const hi=em.slice().sort((a,b)=>b.y-a.y||Math.abs(b.u)-Math.abs(a.u)); pick.push(hi.find(e=>e.u<0)||em[0],hi.find(e=>e.u>0)||em[0]);
  const o=[0,0,1,1], s={}, lev=new Float32Array(K); let li=0;

  function update(dt,R,b,ph,master){
    if(S.calm){ ph*=.35; b*=.35; } // slow pattern steps in calm mode
    const r=R.laser, fn=LAS[r.pat]||LAS.fan, a=A.array,bb=B.array,c=C.array;
    const roll=S.calm?0:R.laserRoll||0, step=R.rollStep||0, duck=S.calm?1:lerp(1,R.laserDuck??1,.7), tgt=r.int+(Math.max(r.int,.8)-r.int)*roll; // lasers keep a little more floor than the beams
    li+=(tgt-li)*(1-Math.exp(-dt*(S.calm?2.5:tgt>li?40:16)));
    let gate=1; if(!S.calm){ if(r.gate==='kick') gate=.15+.85*Math.exp(-fract(b)*2.2); else if(r.gate==='half') gate=fract(b)<.5?1:0; else if(r.gate==='off') gate=fract(b)>=.5?1:0; else if(r.gate==='q') gate=fract(b*2)<.5?1:.0; else if(r.gate==='offhit') gate=Math.exp(-fract(b+.5)*5.5); else if(r.gate==='both') gate=Math.exp(-fract(b*2)*2.6)*(fract(b)<.5?.75:1.1); }
    if(roll>0) gate+=(1-gate)*roll;
    const I=li*gate*(R.laserMaster??master)*1.05*duck*(1+.2*(S.calm?0:R.laserPunch||0)), A1=S.colA,B1=S.colB;
    for(let e=0;e<E;e++){ const q=em[e], on=r.sel==='top'?q.top:r.sel==='low'?!q.top:r.sel==='alt'?(q.i&1):r.sel==='outer'?Math.abs(q.u)>.5:r.sel==='swap'?((q.i+Math.floor(b/2))&1):1, w0=on?1:0, lit=roll>0?lerp(w0,rollDim((q.i+.5)/E*2-1,step),roll):w0; let sum=0,cr=0,cg=0,cb=0;
      for(let j=0;j<J;j++){ fn(o,q,j,J,ph,r.p,E); const l=1/(Math.hypot(o[0],o[1],o[2])||1), i=(e*J+j)*4, dy=o[1]*l;
        a[i]=q.x;a[i+1]=q.y;a[i+2]=q.z;a[i+3]=dy<-.005?Math.min(r.len,(q.y-.2)/-dy):r.len; bb[i]=o[0]*l;bb[i+1]=dy;bb[i+2]=o[2]*l;bb[i+3]=r.width;
        let k; switch(r.col){ case 'a':k=0;break; case 'b':k=1;break; case 'line':k=j&1;break; case 'emit':k=q.i&1;break; case 'side':k=q.u<0?0:1;break; case 'grad':k=J>1?j/(J-1):0;break; case 'swap':k=(q.i+Math.floor(b/2))&1;break; default:k=q.i&1; }
        let R1=A1.r+(B1.r-A1.r)*k,G1=A1.g+(B1.g-A1.g)*k,Bl=A1.b+(B1.b-A1.b)*k; const w=r.white; R1+=(1-R1)*w;G1+=(1-G1)*w;Bl+=(1-Bl)*w; const v=lit>0?I*(roll>0?lerp(o[3],1,roll):o[3])*lit:0;
        c[i]=R1*v;c[i+1]=G1*v;c[i+2]=Bl*v;c[i+3]=j; sum+=v;cr+=R1*v;cg+=G1*v;cb+=Bl*v; }
      const f=Math.min(1,sum/J/2)/(sum||1)*.9; beams.setFlare(beams.laserBase+e,q.x,q.y,q.z,sum<.02?0:2.8,cr*f,cg*f,cb*f,.8); }
    A.needsUpdate=B.needsUpdate=C.needsUpdate=true;
    const h=R.sheet, sf=SHEET[h.pat]||SHEET.off; let any=0;
    for(let k=0;k<K;k++){ const i=k*4; s.on=0;s.mode=0;s.wave=0;s.wf=3;s.slice=0;s.sp=0;s.c=k&1;s.spread=.8; sf(s,k,pick[k],ph); const e=pick[k];
      const L=s.on*h.int; lev[k]+=(L-lev[k])*(1-Math.exp(-dt*(S.calm?2:12))); const v=lev[k]*(R.sheetMaster??master)*duck*(h.gate&&!S.calm?.2+.8*Math.exp(-fract(b)*2):1); if(v>.003)any=1;
      const kk=h.col==='a'?0:h.col==='b'?1:s.c, w=h.white;
      if(s.on){ sA.array[i]=e.x;sA.array[i+1]=e.y;sA.array[i+2]=e.z;sA.array[i+3]=130; sB.array[i]=s.dx;sB.array[i+1]=s.dy;sB.array[i+2]=s.dz;sB.array[i+3]=s.spread;
        sN.array[i]=s.nx;sN.array[i+1]=s.ny;sN.array[i+2]=s.nz;sN.array[i+3]=s.mode; sD.array[i]=s.slice;sD.array[i+1]=ph*.7+k;sD.array[i+2]=s.wf;sD.array[i+3]=s.sp; sC.array[i+3]=s.wave; }
      let R1=A1.r+(B1.r-A1.r)*kk,G1=A1.g+(B1.g-A1.g)*kk,Bl=A1.b+(B1.b-A1.b)*kk; R1+=(1-R1)*w;G1+=(1-G1)*w;Bl+=(1-Bl)*w;
      sC.array[i]=R1*v;sC.array[i+1]=G1*v;sC.array[i+2]=Bl*v; }
    sm.visible=!!any; m.visible=li>.004; sA.needsUpdate=sB.needsUpdate=sN.needsUpdate=sC.needsUpdate=sD.needsUpdate=true;
  }
  return { mesh:m, sheets:sm, em, update };
}
