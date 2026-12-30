// Low smoke, ground light and the crowd-side effects of the dance gameplay (shout, pit, combo, followspot).
import { strip, inst, mesh, hash, clamp, smooth } from './fx-util.js';

// ---- soft lit puffs (stateless motion)
const PVS=`attribute vec4 iA,iB,iC,iD; uniform vec3 uCam; uniform float uT; varying vec2 vU; varying vec3 vP,vC; varying vec4 vK;
// iA pos,birth  iB vel,life  iC rgb,mode(0 stage smoke,1 coloured flare smoke,2 dust)  iD size0,size1,alpha,seed
void main(){ float age=uT-iA.w, u=age/iB.w, sd=iD.w; vec3 P=iA.xyz+iB.xyz*(1.-exp(-.55*age))/.55; P.x+=sin(uT*.35+sd*40.)*.5*u*3.; P.z+=cos(uT*.28+sd*70.)*.4*u*3.; vec3 q=uCam-P; float d=length(q); float s=mix(iD.x,iD.y,1.-exp(-2.6*u));
  vU=vec2(position.x*2.-1.,position.y); vC=iC.rgb; float env=smoothstep(0.,.10,u)*smoothstep(1.,.45,u); vK=vec4(iD.z*env*smoothstep(s*.45,s*1.1+2.,d),sd,iC.w,age);
  vec4 m=viewMatrix*vec4(P+q/d*min(s*.35,d*.2),1.); m.xy+=vU*s; vP=P+vec3(vU.x*s,vU.y*s,0.); gl_Position=(age<0.||u>1.||vK.x<.004)?vec4(2.,2.,2.,1.):projectionMatrix*m; }`;
const PFS=`uniform sampler2D uNz; uniform float uT,uFire,uKick,uLas,uStrobe,uFx; uniform vec3 uColA,uColB; varying vec2 vU; varying vec3 vP,vC; varying vec4 vK;
void main(){ float r=dot(vU,vU); if(r>1.) discard; vec2 w=vU*.17+vK.yy*vec2(7.1,3.3); vec4 n=texture2D(uNz,w+vec2(uT*.006,-uT*.010)); float n2=texture2D(uNz,w*2.7+n.ra*.10-vec2(0.,uT*.016)).g; float nn=n.r*.62+n2*.38;
  float a=smoothstep(.0,.62,(1.-r)*1.25-(1.-nn)*.85)*(1.-r)*vK.x; a*=smoothstep(.0,.9,vP.y+.2); if(a<.003) discard;
  vec3 N=normalize(vec3(vU+(n.ga-.5)*1.1,sqrt(max(1.-r,.02)))); vec3 c;
  if(vK.z<.5){ float side=smoothstep(-.7,.7,N.x+vP.x*.012); vec3 L=mix(uColB,uColA,side); float top=.42+.58*max(N.y,0.);
    c=L*(.42+.34*uKick)*top+(uColA+uColB)*.06; float fx=max(dot(N,normalize(vec3(uFx-vP.x,9.,1.5-vP.z))),0.); c+=vec3(1.,.36,.07)*uFire*(.25+1.3*fx); c+=vec3(.55)*uStrobe*top;
    float sl=vP.y-(4.6+1.1*sin(uT*.6+vP.x*.045)+.05*vP.z), s2=vP.x*.5+vP.y-6.-7.*sin(uT*.37); c+=(uColB*exp(-sl*sl*9.)+uColA*exp(-s2*s2*7.)*.6)*uLas*1.1*n.b*nn; } // laser planes cutting through
  else if(vK.z<1.5){ float core=exp(-vK.w*1.4); c=vC*(.55+2.4*core)*(.45+.55*max(-N.y*.8+.35,0.)+.35*nn)+(uColA+uColB)*.03; }
  else c=mix(uColA,uColB,.5+.5*N.x)*(.22+.25*uKick)+vC*.10;
  gl_FragColor=vec4(c*a*(.55+.9*nn),a); }`;

// ---- ground decals + light pillar (kind 0 ring, 1 spot pool, 2 glow, 3 pillar)
const DVS=`attribute vec4 iA,iB,iC; uniform vec3 uCam; uniform float uT; varying vec2 vU; varying vec3 vC; varying vec3 vK;
// iA pos,birth  iB kind,radius,life,level  iC rgb
void main(){ float age=uT-iA.w, u=iB.z>0.?age/iB.z:0.; vec2 c=vec2(position.x*2.-1.,position.y); vU=c; vC=iC.rgb; vK=vec3(iB.x,u,iB.w); float R=iB.y*(iB.x<.5?1.-pow(1.-clamp(u,0.,1.),2.2)+.02:1.); vec3 P=iA.xyz;
  if(iB.x>2.5){ vec3 q=uCam-P; vec3 s=normalize(vec3(q.z,0.,-q.x)+1e-5); P+=s*c.x*R*1.9; P.y+=(c.y*.5+.5)*7.; } else P+=vec3(c.x,0.,c.y)*R;
  gl_Position=(iB.w<.004||age<0.||u>1.)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`;
const DFS=`uniform sampler2D uNz; uniform float uT; varying vec2 vU; varying vec3 vC; varying vec3 vK;
void main(){ float r=length(vU), a, n=texture2D(uNz,vU*.35+uT*.01).r;
  if(vK.x>2.5){ float h=vU.y*.5+.5, x=abs(vU.x)*1.9; a=(exp(-pow((x-1.)/.07,2.))*.9+exp(-pow((x-1.)/.26,2.))*.22)*exp(-h*2.6)*(1.-h)*smoothstep(0.,.10,h)*(.6+.8*n)*smoothstep(0.,.06,vK.y)*(1.-vK.y); } // hollow: bright edges, clear centre
  else { if(r>1.) discard; if(vK.x<.5){ float w=.035+.05*vK.y; a=(exp(-pow((r-.93)/w,2.))+.22*smoothstep(.45,.93,r)*step(r,.93))*pow(1.-vK.y,1.6)*(.5+n); }
    else if(vK.x<1.5) a=smoothstep(1.,.62,r)*(.55+.45*smoothstep(.2,.8,r))*(.75+.4*n); else a=pow(max(1.-r,0.),2.)*(.6+.7*n); }
  gl_FragColor=vec4(vC*a*vK.z,1.); }`;

export function createCrowdFx(THREE,ctx,anchors,com,fw,air,beams){
  const { S,U,Q }=ctx, low=Q.tier==='low', NP=low?22:Q.tier==='mid'?46:60, rnd=fw.rnd, T=()=>com.uT.value;
  const g=strip(THREE,1,NP), A=inst(THREE,g,'iA',NP),B=inst(THREE,g,'iB',NP),C=inst(THREE,g,'iC',NP),D=inst(THREE,g,'iD',NP); A.array.fill(-1e3); B.array.fill(.1);
  const uLas={value:0}, uFx={value:0};
  const puffs=mesh(THREE,g,{vertexShader:PVS,fragmentShader:PFS,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendEquation:THREE.AddEquation,
    uniforms:{uNz:com.uNz,uCam:com.uCam,uT:com.uT,uFire:U.uFire,uKick:U.uKick,uStrobe:U.uStrobe,uColA:U.uColA,uColB:U.uColB,uLas,uFx}},18);
  let k=0, last=-1e3;
  // keep=true: skip when the slot still holds a clearly visible puff, so nothing pops
  function puff(x,y,z,vx,vy,vz,delay,life,s0,s1,al,r,gg,b,mode,keep){ const i=k*4,t=T(); if(keep&&(t-A.array[i+3])/B.array[i+3]<.7) return; k=(k+1)%NP;
    A.array[i]=x;A.array[i+1]=y;A.array[i+2]=z;A.array[i+3]=t+delay; B.array[i]=vx;B.array[i+1]=vy;B.array[i+2]=vz;B.array[i+3]=life; C.array[i]=r;C.array[i+1]=gg;C.array[i+2]=b;C.array[i+3]=mode; D.array[i]=s0;D.array[i+1]=s1;D.array[i+2]=al;D.array[i+3]=rnd();
    last=Math.max(last,t+delay+life); A.needsUpdate=B.needsUpdate=C.needsUpdate=D.needsUpdate=true; }
  // smoke left behind by one jet: sinks off the deck edge and rolls over the first rows
  function linger(x,delay,co2){ if(low&&rnd()<.5) return; const n=co2&&!low?2:1; for(let i=0;i<n;i++) puff(x+(rnd()-.5)*5,co2?6.5+rnd()*3:8+rnd()*5,1.5+rnd()*2,x*.012+(rnd()-.5)*1.4,co2?-1.5-rnd()*.8:-1.1,4.2+rnd()*5.5,delay+i*.25,6.5+rnd()*4,1.8,5.5+rnd()*3.5,co2?.62:.40,1,1,1,0,true); }

  const NE=6, KD=NE+2, dg=strip(THREE,1,KD), dA=inst(THREE,dg,'iA',KD),dB=inst(THREE,dg,'iB',KD),dC=inst(THREE,dg,'iC',KD); let dk=0, dl=-1e3;
  const decals=mesh(THREE,dg,{vertexShader:DVS,fragmentShader:DFS,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,uniforms:{uNz:com.uNz,uCam:com.uCam,uT:com.uT}},8);
  const setD=(i,x,y,z,t,kind,R,life,lv,r,gg,b)=>{ const j=i*4; dA.array[j]=x;dA.array[j+1]=y;dA.array[j+2]=z;dA.array[j+3]=t; dB.array[j]=kind;dB.array[j+1]=R;dB.array[j+2]=life;dB.array[j+3]=lv; dC.array[j]=r;dC.array[j+1]=gg;dC.array[j+2]=b; dA.needsUpdate=dB.needsUpdate=dC.needsUpdate=true; };
  const event=(x,z,kind,R,life,lv,c)=>{ setD(dk,x,.07+.012*dk,z,T(),kind,R,life,lv,c.r,c.g,c.b); dk=(dk+1)%NE; dl=Math.max(dl,T()+life); };

  // two hand-held flares at the rim of the pit
  const pit={ t:0, x:0, z:0, r:6, k:1, a:0, em:0 }, red=new THREE.Color(1,.05,.025), torch=new Float32Array(6);
  const col=(c,o)=>{ const m=1/Math.max(.05,c.r,c.g,c.b); o[0]=c.r*m;o[1]=c.g*m;o[2]=c.b*m; }, cA=[1,1,1], cB=[1,1,1];
  function crowdFx(name,x,z,strength=1){ const s=clamp(strength||1,.2,1.5), n=low?.5:1, t=T();
    if(name==='shout'){ event(x,z,0,13*Math.sqrt(s),1.1,.55*s,S.colB); const m=Math.round(12*n); for(let i=0;i<m;i++){ const a=(i+rnd()*.6)/m*6.2832; puff(x+Math.cos(a)*1.6,.5,z+Math.sin(a)*1.6,Math.cos(a)*5.5,.35,Math.sin(a)*5.5,rnd()*.1,1.8,.7,2.6,.13*s,.8,.7,.6,2,true); } air.pinch(x,z,Math.round(26*n*s)); }
    else if(name==='combo'){ col(S.colA,cA); col(S.colB,cB); const R=Math.max(2,S.ring||0); event(x,z,3,R,1.5,1.5*s,S.colA); event(x,z,0,R*1.5,.8,1.1*s,S.colB);
      const m=Math.round((22+16*s)*n); for(let i=0;i<m;i++){ const a=i/m*6.2832,c=i&1?cA:cB,v=(S.calm?4:6)+4*rnd(); fw.star(x+Math.cos(a)*R,.15,z+Math.sin(a)*R,Math.cos(a)*1.3,v,Math.sin(a)*1.3,t+rnd()*.12,.8+.5*rnd(),.16,.022,c[0],c[1],c[2],3,1.6,8); } }
    else if(name==='pit'){ if(pit.t<=0) pit.a=rnd()*6.28; pit.x=x;pit.z=z; pit.r=clamp(S.pit&&S.pit.r||6,3,12); pit.k=s; pit.t=Math.max(pit.t,7+4*s);
      const m=Math.round(9*n); for(let i=0;i<m;i++){ const a=rnd()*6.28,q=Math.sqrt(rnd())*pit.r; puff(x+Math.cos(a)*q,.5,z+Math.sin(a)*q,(rnd()-.5)*1.6,.9+rnd()*.7,(rnd()-.5)*1.6,rnd()*.8,3.5+rnd()*2,.8,2.8,.20*s,.9,.35,.22,2,true); } } }

  let spot=0, sx=0, sz=30; const sp={ x:0,z:0,lv:0,side:1 };
  function update(dt,las,fireX){ const t=T(); uLas.value+=((las||0)-uLas.value)*(1-Math.exp(-dt*12)); uFx.value=fireX;
    let any=t<dl;
    // flares
    if(pit.t>0){ pit.t-=dt; if(S.pit&&S.pit.r>0&&S.pit.amt>0){ pit.x+=(S.pit.x-pit.x)*Math.min(1,dt*3); pit.z+=(S.pit.z-pit.z)*Math.min(1,dt*3); pit.r+=(clamp(S.pit.r,3,12)-pit.r)*Math.min(1,dt*2); }
      const on=smooth(0,1.2,pit.t)*pit.k, fl=S.calm?1:.86+.28*hash(Math.floor(t*24)); pit.em-=dt; const emit=pit.em<=0&&pit.t>1.2; if(emit) pit.em=low?.42:.2;
      for(let i=0;i<2;i++){ const a=pit.a+i*Math.PI*.8+Math.sin(t*.5+i)*.12, X=pit.x+Math.cos(a)*(pit.r+.4)+Math.sin(t*2.1+i*2)*.25, Z=pit.z+Math.sin(a)*(pit.r+.4), Y=2.75+.12*Math.sin(t*4.7+i*3);
        beams.setFlare(beams.extraBase+i,X,Y,Z,2.6,2.6*on*fl,.34*on*fl,.20*on*fl,.55);
        if(emit){ puff(X,Y+.15,Z,(rnd()-.5)*.9+.5,1.5+rnd()*.8,(rnd()-.5)*.9+.5,0,low?3.4:5.2,.3,1.9+rnd()*1.2,.26+.2*pit.k,1,.05,.03,1); const m=low?2:5; for(let q=0;q<m;q++) fw.star(X,Y,Z,(rnd()-.5)*2.4,1+rnd()*2,(rnd()-.5)*2.4,t+rnd()*.2,.35+.4*rnd(),.07,.012,1,.45,.22,3,1.2,8); } }
      setD(NE,pit.x,.06,pit.z,0,2,pit.r*1.9,0,.34*on*fl,red.r,red.g,red.b); any=true; if(pit.t<=0){ dB.array[NE*4+3]=0; dB.needsUpdate=true; beams.setFlare(beams.extraBase,0,0,0,0,0,0,0,0); beams.setFlare(beams.extraBase+1,0,0,0,0,0,0,0,0); } }
    // followspot: tower on the player's side -> dancer, lags a little like a human operator
    const want=S.ring>.5&&S.view!=='foh'?1-(S.blackout||0)*.92:0; spot+=(want-spot)*(1-Math.exp(-dt*(want>spot?3:5))); if(spot<.02&&want<.5){ sx=S.player.x; sz=S.player.z; }
    const q=1-Math.exp(-dt*5); sx+=(S.player.x-sx)*q; sz+=(S.player.z-sz)*q; if(Math.abs(sx)>5) sp.side=sx<0?-1:1; sp.x=sx;sp.z=sz;sp.lv=spot;
    if(spot>.01){ setD(NE+1,sx,.055,sz,0,1,2.1,0,.15*spot,1,.86,.66); any=true; } else if(dB.array[(NE+1)*4+3]>0){ dB.array[(NE+1)*4+3]=0; dB.needsUpdate=true; }
    puffs.visible=t<last&&(ctx.load|0)<2; decals.visible=any; }
  return { puffs, decals, crowdFx, linger, update, spot:sp };
}
