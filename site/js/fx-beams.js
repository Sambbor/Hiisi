// Moving-head beams (instanced volumetric ribbons) and source flares.
import { strip, inst, mesh, clamp, sat, fract, hash, hash2, smooth } from './fx-util.js';

const VS=`attribute vec4 iA,iB,iC; uniform vec3 uCam; uniform float uPx; varying vec3 vP,vC,vD; varying float vA,vW,vX,vG;
void main(){ float L=iA.w, x=position.x; vec3 P=iA.xyz+iB.xyz*L*x; float w=(.20+.0195*L*x)*iB.w; vec3 q=uCam-P; float d=length(q);
  float w2=max(w,uPx*d*1.1); vG=w/w2; w=w2;
  vec3 s=normalize(cross(iB.xyz,q)+vec3(1e-5)); P+=s*w*position.y; vP=P; vA=w*position.y; vW=w; vX=L*x; vC=iC.rgb; vD=iB.xyz;
  gl_Position=dot(iC.rgb,vec3(1.))<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`;
const FS=`uniform sampler2D uNz; uniform vec3 uCam; uniform float uT; varying vec3 vP,vC,vD; varying float vA,vW,vX,vG;
void main(){ float a=abs(vA/vW); vec3 q=uCam-vP; float d=length(q);
  float n=texture2D(uNz,vec2(vP.x*.021+vP.z*.017,vP.y*.03-uT*.018)+uT*.006).r; float n2=texture2D(uNz,vec2(vP.x*.06-uT*.02,vP.y*.07+vP.z*.05)).g;
  float smoke=.28+1.5*n*n+.55*(n2-.45);
  float prof=smoothstep(1.,.45,a)*.62+exp(-a*a*18.)*.75;
  float fall=exp(-vX*.0135)*(.55+2.6/(1.+vX*.42));
  float c=dot(vD,q)/d; float ph=.42+1.5*pow(max(.5+.5*c,0.),5.);
  float hz=mix(.35,1.,exp(-max(vP.y-12.,0.)*.022));
  float near=smoothstep(1.,9.,d)*smoothstep(.05,1.5,vP.y);
  gl_FragColor=vec4(vC*prof*smoke*fall*ph*hz*near*vG,1.); }`;

const FVS=`attribute vec4 iA,iC; uniform vec3 uCam; varying vec2 vU; varying vec3 vC; varying float vS;
void main(){ vec2 c=vec2(position.x*2.-1.,position.y); vU=c; vC=iC.rgb; vS=iC.w; vec3 q=uCam-iA.xyz; float d=length(q);
  vec4 m=viewMatrix*vec4(iA.xyz+q/d*min(1.6,d*.3),1.); m.xy+=c*min(iA.w,d*.55); gl_Position=iA.w<.01?vec4(2.,2.,2.,1.):projectionMatrix*m; }`;
const FFS=`varying vec2 vU; varying vec3 vC; varying float vS;
void main(){ float r=length(vU); if(r>1.) discard; float e=1.-r; e*=e; if(vS<0.){ gl_FragColor=vec4(vC*(exp(-r*r*5.)-.0067),1.); return; } // soft glow only 
  float core=exp(-r*r*900.)*9.+exp(-r*r*140.)*1.6; float halo=.05/(r+.06)*e;
  vec2 p=abs(vU); float st=(exp(-p.y*110.)*exp(-p.x*4.5)+exp(-p.x*150.)*exp(-p.y*8.)*.5)*vS;
  vec2 k=abs(vec2(vU.x+vU.y,vU.x-vU.y))*.7071; st+=(exp(-k.x*150.)*exp(-k.y*11.)+exp(-k.y*150.)*exp(-k.x*11.))*.35*vS;
  vec3 h=vC; float l=max(vC.r,max(vC.g,vC.b)); gl_FragColor=vec4(h*(halo*.75+st*e)+mix(vC,vec3(l),.6)*core*e,1.); }`;

// ---- aim patterns: write target direction (unnormalised) into o. h={u,v,g,o,k,s,x,y}, t = beat phase
export const AIM={
  up:(o,h,t)=>{ o[0]=h.u*.12; o[1]=1; o[2]=.12; },
  fan:(o,h,t)=>{ o[0]=h.u*1.15; o[1]=1; o[2]=.32+.18*Math.sin(t*.4+h.g*2); },
  cathedral:(o,h,t)=>{ const y=74+5*Math.sin(t*.12); o[0]=-h.x*(.92)+Math.sin(t*.1+h.g)*5; o[1]=y-h.y; o[2]=16+h.g*11; },
  cross:(o,h,t)=>{ const s=h.o&1?1:-1; o[0]=s*(.75+.2*Math.sin(t*.25)); o[1]=1; o[2]=.42+.12*h.g; },
  crossSwap:(o,h,t)=>{ const s=((h.o+Math.floor(t/4))&1)?1:-1; o[0]=s*.85; o[1]=.9; o[2]=.5; },
  wave:(o,h,t)=>{ const a=Math.sin(t*Math.PI/4+h.u*4+h.g); o[0]=h.u*.5; o[1]=.55+.5*a; o[2]=1-.35*a; },
  waveX:(o,h,t)=>{ const a=Math.sin(t*Math.PI/4+h.u*3.2); o[0]=a*.95; o[1]=1; o[2]=.35+.2*Math.cos(t*Math.PI/4+h.u*3); },
  scan:(o,h,t)=>{ const a=Math.sin(t*.22+h.o*.7); o[0]=h.u*.35+a*.55; o[1]=.22+.38*Math.sin(t*.16+h.o*1.3); o[2]=1; },
  crowd:(o,h,t)=>{ o[0]=-h.u*.25+.18*Math.sin(t*.5+h.o); o[1]=(4.5-h.y)/52+.05*Math.sin(t*.8+h.u*5); o[2]=1; },
  star:(o,h,t)=>{ const a=.12*Math.sin(t*.5); const dx=h.x*(1+.0),dy=h.y-20; o[0]=dx*Math.cos(a)-dy*Math.sin(a); o[1]=dx*Math.sin(a)+dy*Math.cos(a)+6; o[2]=17; },
  starSpin:(o,h,t)=>{ const a=Math.atan2(h.y-22,h.x)+t*.2, r=.9; o[0]=Math.cos(a)*r; o[1]=Math.abs(Math.sin(a))*r+.12; o[2]=.62; },
  focus:(o,h,t)=>{ o[0]=Math.sin(t*.2)*24-h.x; o[1]=14+8*Math.sin(t*.31)-h.y; o[2]=48; },
  tunnel:(o,h,t)=>{ o[0]=-h.x*.86; o[1]=17-h.y*.8; o[2]=85; },
  bally:(o,h,t)=>{ const a=t*Math.PI/2+h.o*2.4; o[0]=h.u*.5+Math.cos(a)*.6; o[1]=.75+Math.sin(a)*.38; o[2]=.75; },
  hard:(o,h,t)=>{ const b=Math.floor(t); const s=hash2(h.k>>2,b)*2-1; o[0]=s*.95+h.u*.2; o[1]=.35+hash2(b,h.g)*.75; o[2]=.8; },
  vee:(o,h,t)=>{ const f=Math.floor(t/2)&1; o[0]=(h.u<0?-1:1)*(f?.75:-.75); o[1]=1; o[2]=.45; },
  curtain:(o,h,t)=>{ if(h.g===2){ o[0]=.05*Math.sin(t+h.o); o[1]=-1; o[2]=.55+.25*Math.sin(t*.4); } else { o[0]=h.u*.2; o[1]=1; o[2]=.2; } },
  slow:(o,h,t)=>{ o[0]=h.u*.75+.28*Math.sin(t*.11+h.o*1.9); o[1]=.95+.12*Math.sin(t*.09+h.o); o[2]=.3+.25*Math.sin(t*.07+h.o*.8); },
};
// ---- dimmer patterns: 0..1. b = section beat, S = state
export const DIM={
  all:()=>1, off:()=>0,
  kick:(h,b,S)=>.12+.95*Math.max(S.kick,Math.exp(-fract(b)*2.6)*.8),
  alt:(h,b)=>((h.o+Math.floor(b))&1)?1:.04,
  half:(h,b)=>h.o%2?1:0, third:(h,b)=>h.o%3===1?1:0, sixth:(h)=>h.o%6===2?1:0,
  groups:(h,b)=>h.g===Math.floor(b)%3?1:.03,
  groups2:(h,b)=>h.g===Math.floor(b/2)%3?1:.1,
  chase:(h,b)=>{ const d=Math.abs(fract(b/4)*2.6-1.3-h.u); return smooth(.42,.05,d); },
  chaseFast:(h,b)=>{ const d=Math.abs(fract(b/2)*2.6-1.3-h.u); return smooth(.36,.05,d); },
  outward:(h,b)=>smooth(.34,.04,Math.abs(fract(b)*1.35-Math.abs(h.u))),
  inward:(h,b)=>smooth(.4,.04,Math.abs(1.1-fract(b)*1.3-Math.abs(h.u))),
  stac:(h,b)=>hash2(h.k>>1,Math.floor(b*2))>.58?1:0,
  sparkle:(h,b)=>hash2(h.k,Math.floor(b*4))>.72?1:0,
  roll:(h,b,S,r)=>((h.o+Math.floor(b*r))&3)===0?1:.03,
  pulse:(h,b,S,r)=>Math.exp(-fract(b*r)*2.4),
  gate:(h,b)=>fract(b)<.5?1:0,
  offbeat:(h,b)=>fract(b+.5)<.5?((h.o>>1)&1):((h.o>>1)&1?0:.8),
  breathe:(h,b)=>.35+.65*(.5+.5*Math.sin(b*.39+h.u*3+h.g)),
};

export function createBeams(THREE,ctx,anchors,com){
  const { Q,S }=ctx, src=anchors.heads, N=Math.min(Q.beams,src.length), T=N+3; // +2 eye beams, +1 followspot
  const heads=[]; let mx=1; for(const h of src) mx=Math.max(mx,Math.abs(h.p.x));
  const ys=src.map(h=>h.p.y).sort((a,b)=>a-b), y1=ys[(ys.length*.34)|0], y2=ys[(ys.length*.68)|0];
  for(let i=0;i<N;i++){ const h=src[Math.floor((i+.5)*src.length/N)]; const g=h.p.y<=y1?0:h.p.y<=y2?1:2; heads.push({src:h.row==='antler'?h.p:null,x:h.p.x,y:h.p.y,z:h.p.z,nx:h.n.x,ny:h.n.y,nz:h.n.z,u:h.p.x/mx,g,k:i,o:0,sx:h.p.x,sy:h.p.y,sz:h.p.z}); }
  // field positions (delay towers + field edges) used for the mid rig when the camera stands on the DJ booth
  { const m=heads.filter(h=>h.g===1); m.forEach((h,i)=>{ const s=i&1?1:-1, t=(i>>1)/Math.max(1,(m.length>>1)-1); if(i%4<2){ h.fx=s*(52+26*t);h.fy=2.5;h.fz=22+125*t; } else { h.fx=s*(38+(i%8<4?-1.5:1.5));h.fy=15;h.fz=i%16<8?60:110; } }); }
  for(let g=0;g<3;g++) heads.filter(h=>h.g===g).sort((a,b)=>a.x-b.x).forEach((h,i)=>h.o=i);
  const eye=i=>{ const e=anchors.eyes?.[i]; return {ref:e,x:e?e.x:(i?2.6:-2.6),y:e?e.y:26,z:e?e.z:0,u:i?.05:-.05,g:3,k:N+i,o:i}; };
  heads.push(eye(0),eye(1),{x:38,y:16,z:60,u:.6,g:4,k:N+2,o:0});
  const cur=new Float32Array(T*3), mid=new Float32Array(T*3), lev=new Float32Array(T);
  for(let i=0;i<T;i++) cur[i*3+1]=mid[i*3+1]=1;

  const g=strip(THREE,1,T), A=inst(THREE,g,'iA',T), B=inst(THREE,g,'iB',T), C=inst(THREE,g,'iC',T);
  const m=mesh(THREE,g,{vertexShader:VS,fragmentShader:FS,uniforms:{uNz:com.uNz,uCam:com.uCam,uT:com.uT,uPx:com.uPx}},20);

  // flares: heads + eyes, laser emitters, blinders, bursts
  const NL=anchors.lasers.length, NB=Q.tier==='low'?12:20, NX=10, NZ=8, F=T+NL+NB+NX+NZ; // NZ: 2 hand flares + 6 flame glows
  const fg=strip(THREE,1,F), FA=inst(THREE,fg,'iA',F), FC=inst(THREE,fg,'iC',F);
  const fm=mesh(THREE,fg,{vertexShader:FVS,fragmentShader:FFS,uniforms:{uCam:com.uCam}},30);
  const blind=[]; for(let i=0;i<NB;i++){ const h=src[Math.floor((i+.5)*src.length/NB)]; blind.push(h.p); }
  const o=[0,1,0], c=[0,0,0]; let wasDj=false;
  // colour modes -> linear rgb in c
  const colour=(mode,h,b,white)=>{ const a=S.colA,e=S.colB; let k=0;
    switch(mode){ case 'a':k=0;break; case 'b':k=1;break; case 'alt':k=h.o&1;break; case 'group':k=h.g===1?1:0;break; case 'groupInv':k=h.g===1?0:1;break;
      case 'split':k=h.u<0?0:1;break; case 'centre':k=Math.abs(h.u)<.42?1:0;break; case 'swap':k=(h.o+Math.floor(b/4))&1;break; case 'swapAll':k=Math.floor(b)&1;break; default:k=h.o&1; }
    c[0]=a.r+(e.r-a.r)*k; c[1]=a.g+(e.g-a.g)*k; c[2]=a.b+(e.b-a.b)*k;
    if(mode==='tri'&&h.o%3===2){ c[0]=1;c[1]=.5;c[2]=.06; }
    if(white>0){ c[0]+=(1-c[0])*white; c[1]+=(.95-c[1])*white; c[2]+=(.9-c[2])*white; } };
  const setFlare=(i,x,y,z,size,r,gg,b,star)=>{ const j=i*4,a=FA.array,q=FC.array; a[j]=x;a[j+1]=y;a[j+2]=z;a[j+3]=size; q[j]=r;q[j+1]=gg;q[j+2]=b;q[j+3]=star; };

  function update(dt,R,b,ph,master){
    const dj=S.view==='dj'; if(dj!==wasDj){ wasDj=dj; for(const h of heads) if(h.g===1){ h.x=dj?h.fx:h.sx;h.y=dj?h.fy:h.sy;h.z=dj?h.fz:h.sz; h.u=clamp(h.x/mx,-1,1); } }
    if(S.calm){ ph*=.5; b*=.25; }
    const cam=com.uCam.value, r=R.beam, aim=AIM[r.aim]||AIM.up, aim2=r.aim2?AIM[r.aim2]:null, dim=DIM[r.dim]||DIM.all;
    const k1=1-Math.exp(-dt*r.rate*1.7), dn=S.calm?2.2:r.decay, up=S.calm?3:60, a=A.array,bb=B.array,cc=C.array;
    for(const h of heads) if(h.src&&!(dj&&h.g===1)){ h.x=h.src.x; h.y=h.src.y; h.z=h.src.z; } // fixtures on the moving antlers
    for(let i=0;i<T;i++){ const h=heads[i], j=i*4, q=i*3; let L, w=r.width, white=r.white;
      if(i<N){ (aim2&&h.g===r.g2?aim2:aim)(o,h,ph);
        if(dj){ if(h.g===1){ o[2]=-Math.abs(o[2])*.35; o[0]=o[0]*.7-h.u*.35; o[1]=Math.max(.6,Math.abs(o[1])); } else { const l=1/Math.hypot(o[0],o[1],o[2]); o[0]*=l;o[1]=o[1]*l*.42+.05;o[2]=Math.abs(o[2]*l)+.75; } }
        L=dim(h,b,S,r.roll)*r.int*(h.g===0?r.g0:h.g===1?r.gm:r.gt); if(dj&&h.g===1) L=Math.max(L,.3*r.int*(r.dim==='off'?0:1));
      } else if(i===N+2){ const p=R.spot; h.x=(p?p.side:1)*38; h.y=16.5; h.z=60; o[0]=(p?p.x:0)-h.x; o[1]=.1-h.y; o[2]=(p?p.z:0)-h.z; L=p?p.lv*.85:0; w=1.25; white=0; }
      else { const s=i-N?1:-1; if(h.ref){ h.x=h.ref.x;h.y=h.ref.y;h.z=h.ref.z; } // Hiisi's eyes: two heavy searchlights
        o[0]=Math.sin(ph*.17)*22+s*7-h.x; o[1]=2-h.y; o[2]=46+12*Math.sin(ph*.23); L=r.eyes*1.2; w=1.9; white=0; }
      const l=1/Math.hypot(o[0],o[1],o[2]); 
      for(let e=0;e<3;e++){ mid[q+e]+=(o[e]*l-mid[q+e])*k1; cur[q+e]+=(mid[q+e]-cur[q+e])*k1; }
      if(i===N+2){ cur[q]=o[0];cur[q+1]=o[1];cur[q+2]=o[2]; }
      const n=1/Math.max(1e-4,Math.hypot(cur[q],cur[q+1],cur[q+2])), dx=cur[q]*n,dy=cur[q+1]*n,dz=cur[q+2]*n;
      lev[i]+=(L-lev[i])*(1-Math.exp(-dt*(L>lev[i]?up:dn))); const isSpot=i===N+2, v=lev[i]*(i<N?master:isSpot?1:(R.eyeMaster??master));
      let len=r.len; if(dy<-.01) len=Math.min(len,(h.y-.3)/-dy);
      if(i<N) colour(r.col,h,b,white); else if(i===N+2){ c[0]=1;c[1]=.88;c[2]=.70; } else { c[0]=1;c[1]=.12;c[2]=.02; if(R.eyeIce){c[0]=.25;c[1]=.7;c[2]=1;} }
      a[j]=h.x;a[j+1]=h.y;a[j+2]=h.z;a[j+3]=len; bb[j]=dx;bb[j+1]=dy;bb[j+2]=dz;bb[j+3]=w;
      const I=v*1.55; cc[j]=c[0]*I;cc[j+1]=c[1]*I;cc[j+2]=c[2]*I;cc[j+3]=i;
      // flare grows when the lamp looks into the lens
      let x=cam.x-h.x,y=cam.y-h.y,z=cam.z-h.z; const d=Math.hypot(x,y,z)||1; const f=Math.max(0,(x*dx+y*dy+z*dz)/d), f2=Math.pow(f,7), f3=Math.pow(f,90);
      const e=v*(.22+f2*.9+f3*2.2); setFlare(i,h.x,h.y,h.z,v<.02?0:(1.5+f2*2.2+f3*7)*(w>1.8?1.4:1),c[0]*e,c[1]*e,c[2]*e,.25+f3*1.6);
    }
    // blinders: warm tungsten racks
    const bl=com.blinder; for(let i=0;i<NB;i++){ const p=blind[i]; setFlare(T+NL+i,p.x,p.y+.8,p.z+.4,bl<.01?0:2.2+5*bl,bl*2.1,bl*1.35,bl*.72,.6*bl); }
    A.needsUpdate=B.needsUpdate=C.needsUpdate=FA.needsUpdate=FC.needsUpdate=true;
  }
  return { mesh:m, flares:fm, heads, update, setFlare, laserBase:T, burstBase:T+NL+NB, NX, extraBase:T+NL+NB+NX };
}
