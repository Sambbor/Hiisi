// The crowd: everybody is skinned to the shared dance texture (dances.js) with the meshes of people.js.
//  - near: friend groups on a tileable plan (crowd-social.js) that follows the player, ~300 triangles each
//  - far: static instances with ~90 triangles
//  - extras: couples on shoulders, DJ, MC, dancers who step into the player's circle
//  - lists: the people nearest to the camera, whatever set they come from, are drawn with better models: 'close' inside uR0, 'near' between
//    uR0 and uR1. The CPU only prepares slightly too long lists; every shader makes the same cut with lodD(), so there are no doubles and no gaps
//  - lights: point cloud for phones / LED wristbands / light sticks
// Player interaction (circle, copied dances, pit, wall of death, shout wave) is a displacement field shared by all of them.
import { rng } from './stage-lib.js';
import { FIELD } from './world-lib.js';
import { WOODS } from './woods-lib.js';
import * as DANCE from './dances.js';
import { crowdLayout, createWatch, blocked, solveKey, keyOf as keyJS, TILE } from './crowd-social.js';
import { createPersonGeometry, personMaterials, peopleUniforms, BODY_VS, LOOK, FISTS as FISTS0 } from './people.js';

const OR = -5; // people are drawn before the stage and the ground, nearest first
const { ID, DANCE_GLSL, REST } = DANCE, STRIDE = DANCE.WALK_M_PER_BEAT || 1/1.35, has = k => k in ID, FISTS = DANCE.FIST_GLSL || FISTS0;
// blocked areas: same rule as blocked() in crowd-social.js
const BLOCK = `float blocked(vec2 p){ float x=abs(p.x),z=p.y; return clamp(step(z,7.)+step(150.,z)+step(74.,x)+step(x,7.)*step(63.,z)*step(z,78.)+step(abs(x-38.),2.6)*(step(abs(z-60.),2.6)+step(abs(z-110.),2.6))+step(abs(x-24.),1.4)*step(40.,z)+step(abs(z-92.),1.8),0.,1.); }\n`;
const d = k => ID[k].toFixed(1), or = (...k) => d(k.find(has)); // new poses fall back to old ones
const NOMIR = ['phone','talk','hug','drink','point','dj'].filter(has), SLOW = ['idle','idle2','idle3','talk','sing','drink','hug','sit','phone'].filter(has);

const CROWD = /* glsl */`
uniform float uClose,uHand; // near this distance from the camera the far figures hand over to detailed ones while people walk
uniform vec4 uNear,uPl,uDance,uPit; uniform vec2 uWave; uniform vec3 uMode; uniform float uSplit,uPitPh,uPitN,uFill,uLeave,uFlow,uR0,uR1; uniform vec3 uFwd; uniform float uCone; uniform vec2 uSect; // uNear: x z radius cell | uMode: now, before, fade
#ifdef NEAR
attribute vec2 iOff; uniform highp sampler2D uSoc;
#else
attribute vec4 iPos; // x z scale code
attribute vec4 iRnd;
#endif
#ifdef LIST
attribute vec4 iSoc;
#endif
#ifdef CLOSE
attribute vec4 iAct,iMov; // attention, smile, step, nod+cheer | offset x z, turn, step phase
#endif
#if defined(NEAR)||defined(LIST)
#define SOC
#endif
vec4 gSoc=vec4(0.); float gShift=0.; // friends: group hash (0 = alone), direction, 2*kind+soc | packed place in a sunrise group

#ifndef CODE
#define CODE 0.
#endif
void who(out vec2 xz, out float sc, out vec4 r){
#ifdef NEAR
#ifdef PITSET
  vec2 ce=floor(uPit.xy/uNear.w)+iOff;
#else
  vec2 ce=floor(uNear.xy/uNear.w)+iOff;
#endif
  ivec2 tc=(ivec2(ce)+3200)%32; vec4 t0=texelFetch(uSoc,ivec2(tc.x*3,tc.y),0); r=texelFetch(uSoc,ivec2(tc.x*3+1,tc.y),0); gSoc=vec4(texelFetch(uSoc,ivec2(tc.x*3+2,tc.y),0).x,t0.w,texelFetch(uSoc,ivec2(tc.x*3+2,tc.y),0).y,0.); xz=ce*uNear.w+t0.xy; float dd=distance(xz,uNear.xy); sc=t0.z*(1.-blocked(xz));
#ifdef PITSET
  sc*=step(uNear.z,dd)*step(distance(xz,uPit.xy),uPitN);
#else
  sc*=step(dd,uNear.z);
#endif
#else
  xz=iPos.xy; r=iRnd; sc=iPos.z;
#ifndef EXTRA
  gShift=iPos.w;
#endif
#ifdef LIST
  gSoc=iSoc; gShift=iPos.w; if(iSoc.w<-.5){ float dd=distance(xz,uNear.xy),dp=distance(xz,uPit.xy); if(iSoc.w<-2.5) sc*=step(uNear.z,dd)*step(dp,uPitN); else if(iSoc.w<-1.5) sc*=step(uNear.z,dd)*step(uPitN,dp+.001); else sc*=step(dd,uNear.z); } // the set he comes from
#endif
#if defined(FAR) || defined(WALKER)
  sc*=step(uNear.z,distance(xz,uNear.xy))*step(uPitN,distance(xz,uPit.xy)+.001);
#endif
#endif
}
// level of detail: true distance for everybody in view, much further away for those out of view (same as lodD() in crowd-social.js)
float lodD(vec2 q, float y){ vec2 e=q-uCam.xz,b=e+uFwd.xy*.9; float l=length(vec3(e,max(abs(uCam.y-1.2-y)-.8,0.))); return l*(1.+1.8*(1.-smoothstep(uFwd.z-.30,uFwd.z,dot(b,uFwd.xy)/max(length(b),.01)))); }
// true when somebody within m metres of q cannot be in the picture (uCone: cosine of the widest direction on the ground that the picture shows)
bool outV(vec2 q, float m){ vec2 b=q-uCam.xz+uFwd.xy*m*1.4; return dot(b,uFwd.xy)<uCone*length(b); }
// mode: 0 calm, 1 groove, 2 build-up, 3 drop. Friends often share the choice
float pick(float mode, vec4 r, float slot){ float h=fract(((gSoc.x>0.&&fract(r.z*9.7+slot*.37)<.62)?gSoc.x*31.7:r.x*7.13+r.z*3.7)+slot*.618);
#ifdef SOC
  if(mode<-1.5) return h<.34?${d('idle')}:h<.52?${or('idle2','idle')}:h<.62?${or('idle3','idle')}:${d('phone')};
  if(mode<-.5) return h<.30?${d('idle')}:h<.48?${or('idle2','idle')}:h<.58?${or('idle3','idle')}:h<.72?${or('groove','idle')}:h<.80?${or('sing','idle')}:h<.87?${d('phone')}:h<.95?${d('cheer')}:${d('clap')};
  if(mode<.5) return h<.14?${d('idle')}:h<.23?${or('idle2','idle')}:h<.30?${or('idle3','idle')}:h<.50?${or('sing','idle')}:h<.66?${or('groove','idle')}:h<.71?${or('drink','idle')}:h<.80?${d('phone')}:h<.93?${d('cheer')}:${d('clap')};
  if(mode<1.5) return h<.09?${d('idle')}:h<.15?${or('idle2','idle')}:h<.21?${or('drink','idle')}:h<.42?${or('groove','stomp')}:h<.54?${d('stomp')}:h<.66?${d('hakken')}:h<.78?${d('pump')}:h<.86?${d('headbang')}:h<.93?${d('shuffle')}:h<.97?${or('point','pump')}:${d('phone')};
  if(mode>2.5&&h<.045&&r.x<=.80+.25*uMood) return ${or('point','pump')};
#endif
  if(mode<-1.5) return h<.62?${d('idle')}:${d('phone')};
  if(mode<-.5) return h<.76?${d('idle')}:h<.86?${d('phone')}:h<.95?${d('cheer')}:${d('clap')};
  if(mode<.5) return h<.50?${d('idle')}:h<.68?${d('phone')}:h<.90?${d('cheer')}:${d('clap')};
  if(mode<1.5) return h<.22?${d('idle')}:h<.42?${d('stomp')}:h<.58?${d('hakken')}:h<.76?${d('pump')}:h<.86?${d('headbang')}:h<.94?${d('shuffle')}:${d('phone')};
  if(mode<2.5) return h<.48?${d('clap')}:h<.78?${d('pump')}:h<.94?${d('cheer')}:${d('phone')};
  if(r.x>.80+.25*uMood) return h<.5?${d('idle')}:${d('phone')};
  return h<.27?${d('pump')}:h<.38?${d('cheer')}:h<.55?${d('hakken')}:h<.63?${d('hakken2')}:h<.73?${d('jumpstyle')}:h<.83?${d('shuffle')}:h<.90?${d('stomp')}:h<.95?${d('headbang')}:h<.975?${d('clap')}:${d('phone')}; }
float slowP(float d){ return ${SLOW.map(k => `d==${d(k)}`).join('||')}?1.:0.; }
float tempo(float mode, vec4 r){ return mode<.5?uBeat*.5+r.w*8.:uBeat+floor(r.w*32.)-.02-.07*r.x; }
struct Act { vec2 q,f; float dA,bA,dB,bB,m,mA,mB,mir,sc,y,sit; vec2 ln; float talk,wave,copy,rim,walk,sun,tc; }; // ln: lean of the body (world), mir: he is a left-hander, mA mB: pose A / B is drawn mirrored, the rest feeds the faces
float canMir(float d){ return ${NOMIR.map(k => `d==${d(k)}`).join('||')}?0.:1.; }
void overM(inout Act a, float dn, float b, float w, float mr){ if(w<.002) return; if(a.m>.5){ a.dA=a.dB; a.bA=a.bB; a.mA=a.mB; } a.dB=dn; a.bB=b; a.m=w; a.mB=mr; }
void over(inout Act a, float dn, float b, float w){ overM(a,dn,b,w,a.mir*canMir(dn)); }
mat2 R2(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec2 turn(vec2 f, vec2 t, float k){ return R2(atan(f.x*t.y-f.y*t.x,dot(f,t))*k)*f; }
// soft radial push: everyone inside radius Rm ends up outside R, order is kept
vec2 clearR(vec2 q, vec2 c, float R, float Rm){ vec2 e=q-c; float l=length(e); if(R<=0.||l>=Rm) return q; e=l>.001?e/l:vec2(1.,0.); return c+e*(R+l*(Rm-R)/Rm); }
// arriving and leaving: everybody walks between his place and the south end; off = metres from the place, w = 1 while walking, st = stays for the sunrise
float keyOf(vec4 r){ return fract(r.y*31.7+r.z*17.3+r.w*5.1); }
float zone(float z){ return smoothstep(5.,95.,z); } // 0 front, 1 back
void stroll(inout vec2 q, inout float sc, vec4 r, out float off, out float w, out float st){ off=0.; w=0.; st=0.; float k=keyOf(r), zn=zone(q.y), side=q.x<0.?-1.:1.;
  if(uFill<.999){ float th=mix(k*.52,.16+.83*k,zn); off=max(th-uFill,0.)*240.; if(off>42.) sc=0.; w=smoothstep(0.,1.2,off)*uFlow; }
  if(uLeave>.0005){ if(k>.92) st=(k-.92)/.08+.001; else { float th=.015+.60*(.68*k/.92+.32*(1.-zn)); off=max(uLeave-th,0.)*130.; if(off>47.) sc=0.; w=smoothstep(0.,1.1,off); } }
  if(off>0.){ float z0=q.y; q.y+=off; float x=abs(q.x); x=mix(x,x*(1.-.0035*off),step(8.,x)); float f=smoothstep(50.,60.,q.y)*smoothstep(90.,81.,q.y)*step(z0,79.); x=max(x,(7.7+.12*x)*f); f=smoothstep(105.,165.,q.y); x=mix(x,1.+x*.10,f*step(100.,q.y)); q.x=side*x; if(q.y>172.) sc=0.; } }
Act act(vec2 xz, vec4 r, float sc, float code){ Act a; a.tc=1.; a.sc=sc; a.sit=0.; a.y=0.; a.ln=vec2(0.); a.talk=a.wave=a.copy=a.rim=a.walk=a.sun=0.; a.mir=step(.5,fract(r.z*5.3)); float off=0.,wk=0.,st=0.; if((uFill<.999||uLeave>.0005)&&code<.5){ stroll(xz,a.sc,r,off,wk,st); if(st>0.&&gShift>0.){ float w=mod(gShift,262144.),ix=floor(w/512.); xz+=(vec2(ix,w-ix*512.)-256.)/64.*smoothstep(.02+.06*r.x,.10+.06*r.x,uLeave); } } vec2 q=xz;
#if (defined(FAR)||defined(WALKER))&&!defined(SHADE)
  if(outV(q,6.)){ a.sc=0.; a.q=a.f=q; a.dA=a.dB=a.bA=a.bB=a.m=a.mA=a.mB=0.; return a; }
#endif
  vec2 f=normalize(vec2(-xz.x*.75,-4.-xz.y)); f=R2((fract(r.w*13.7)-.5)*.8)*f;
  vec4 rt=r; float so=floor(r.y*16.);
#ifdef SOC
  float g=gSoc.x, soc=fract(gSoc.z*.5)*2., calm=uMode.x<-1.5?0.:uMode.x<-.5?.8:uMode.x<.5?1.:uMode.x<1.5?.6:uMode.x<2.5?.25:.18; if(g>0.){ so=floor(g*13.)+floor(r.y*2.99); if(fract(r.x*17.3)<.7) rt.w=g; }
  f=R2(.12*sin(uTime*(.25+.3*r.z)+r.w*30.))*f; a.ln=(.5+.5*calm)*vec2(.030*sin(uTime*(.45+.35*r.x)+r.y*40.),.018*sin(uTime*(.31+.3*r.y)+r.z*40.)); // weight shifts from foot to foot
#endif
  float sl=(uBeat+so)/16., slot=floor(sl), fs=fract(sl)*16., bt=tempo(max(uMode.x,0.),rt), mz=clamp(uMode.z-(uMode.x>2.5?.25:1.5)*r.y,0.,1.); a.bA=a.bB=bt; a.dB=pick(uMode.x,r,slot);
  if(mz<1.){ a.dA=pick(uMode.y,r,slot); a.bA=tempo(max(uMode.y,0.),rt); a.m=mz; } else if(fs<1.
#ifndef SOC
    &&uMode.x>.5
#endif
  ){ a.dA=pick(uMode.x,r,slot-1.); a.m=fs; } else { a.dA=a.dB; a.m=1.; }
#ifdef SOC
  { float hb=uBeat*.5+rt.w*8.; if(slowP(a.dA)>.5) a.bA=hb; if(slowP(a.dB)>.5) a.bB=hb; }
#endif
#ifdef SOC
  if(uMode.x>2.5&&r.w<.55){ float e=uSect.x-8.-8.*r.x, hi=r.y<.5?${d('cheer')}:${d('pump')}; if(e<0.) { a.dB=hi; a.bB=bt; if(mz>=1.) a.m=1.; } else if(e<1.&&mz>=1.){ if(a.m>.5) a.dB=pick(uMode.x,r,slot); a.dA=hi; a.bA=a.bB=bt; a.m=e; } } // the drop: hands up first, dancing after that
#endif
  a.mA=a.mir*canMir(a.dA); a.mB=a.mir*canMir(a.dB);
  if(uPhones>.01&&uMode.x<2.5) over(a,${d('phone')},bt,smoothstep(0.,.12,uPhones*.85-r.y)); if(uMode.x>1.5&&uMode.x<2.5||uMode.x<.5) over(a,${d('cheer')},bt,smoothstep(0.,.12,uHands*(uMode.x<-.5?.16:.6)-r.w)*(1.-uPhones));
#ifdef SOC
  vec2 back=vec2(0.);
  // friends turn to each other for a while, with small steps, and back to the stage; couples put an arm round each other
  float kind=floor(gSoc.z*.5); vec2 dv=vec2(sin(gSoc.y),cos(gSoc.y));
  if(g>0.){ float tp=uBeat/(26.+18.*g)+g*9., c=fract(tp), dice=fract(floor(tp)*.618+g*7.), on=1.; vec2 to=f; float want=0., mr=0.;
    if(kind>.5&&${has('hug') ? '1.' : '0.'}>.5&&dice<(uMode.x<.5?.72:uMode.x<1.5?.45:.16)){ want=1.; mr=kind-1.; to=kind<1.5?vec2(-dv.y,dv.x):vec2(dv.y,-dv.x); }
    else if(calm>0.&&dice<.25+.6*calm){ c=clamp(c-.03*r.x,0.,1.); float rel=atan(dv.x*f.y-dv.y*f.x,dot(f,dv)); on=soc*min(1.,.35+calm); mr=rel>=0.?0.:1.; float a1=max(abs(rel)-1.05,0.)*(rel>=0.?1.:-1.); to=R2(-a1)*f; want=2.; } // the friend ends up beside him, on the side of the free hand
    if(want>.5){ float up=smoothstep(0.,.07,c), dn=smoothstep(.72,.65,c), k=on*up*dn, big=.5-.5*dot(to,f); if(want<1.5) big=.0; f=turn(f,to,want<1.5?up*dn:up*dn*min(1.,on*1.6));
      if(want<1.5){ a.ln*=1.-k; overM(a,${or('hug','idle')},uBeat*.5+g*8.+mr*2.,k,mr); a.talk=0.; } else { a.talk=k; back=-dv*.13*k; float w=smoothstep(.25,.6,k); if(r.y>.30) overM(a,${or('talk','idle')},uBeat*.5+r.w*8.,w,mr); else over(a,${or('drink','idle')},uBeat*.5+r.w*8.,w); }
      over(a,${d('walk')},uBeat+r.w*8.,min(1.,4.*(up*(1.-up)+dn*(1.-dn))*on*big*2.5)*.8); } }
#endif
  // pit and wall of death
  if(uPit.z>.05){ vec2 e=q-uPit.xy; float R=uPit.z,rho=length(e),amt=uPit.w; vec2 u=rho>.001?e/rho:vec2(1.,0.);
    if(uSplit>.001&&abs(e.y)<R*1.25){ float s=e.x<0.?-1.:1., hw=uSplit*R*.6*smoothstep(1.25,.75,abs(e.y)/R), Rm=R*1.75; if(abs(e.x)<Rm){ q.x=uPit.x+s*(hw+abs(e.x)*(Rm-hw)/Rm); float k=uSplit*smoothstep(Rm,R*.5,abs(e.x)); f=normalize(mix(f,vec2(-s,0.),k)); over(a,r.x<.4?${d('pump')}:r.x<.7?${d('cheer')}:${d('stomp')},bt,k); } }
    float rim=(1.-amt)*(1.-min(1.,uSplit*6.)); if(rho<R*1.7){ vec2 q1=clearR(q,uPit.xy,R*rim,R*1.7); float in_=smoothstep(R*1.02,R*.9,rho);
      if(amt>.01&&rho<R*1.02){ float n=r.w<.5?1.:2.; if(rho>R*.62) n=1.; float an=uPitPh*n*in_; vec2 w=R2(an)*u; float puls=sin(uBeat*1.5708+r.x*6.283), jab=pow(max(sin(uBeat*3.14159+r.y*6.283),0.),6.); vec2 z=uPit.xy+w*rho*(1.+.13*puls)+vec2(sin(uTime*2.3+r.x*40.),cos(uTime*2.7+r.y*40.))*.30+w.yx*vec2(-1.,1.)*jab*.35*(r.z-.5)*2.;
        q1=mix(q1,z,amt); vec2 tg=vec2(-w.y,w.x); f=normalize(mix(f,R2((r.z-.5)*2.4+.7*sin(uBeat*.785+r.x*20.))*tg,amt)); over(a,r.y<.86?${d('mosh')}:${d('pump')},uBeat+r.w*2.,amt); a.y+=.10*jab*amt; }
      else { float k=smoothstep(R*1.7,R*1.05,max(rho,R))*max(rim,amt); vec2 inw=normalize(uPit.xy-q1+1e-4); f=normalize(mix(f,inw,k)); over(a,r.x<.35?${d('clap')}:r.x<.6?${d('cheer')}:r.x<.8?${d('pump')}:${d('mosh')},bt,k); }
      q=q1; } }
  // shout ripple
  if(uWave.y>.01){ float l=distance(q,uPl.xy)-uWave.x; a.wave=smoothstep(2.6,1.,abs(l+.8))*min(1.,uWave.y*2.); over(a,${d('cheer')},uBeat+.5,a.wave); a.wave=max(a.wave,smoothstep(9.,2.,abs(l+4.))*.6*uWave.y*step(l,0.)); }
  // the player's circle: spectators on the rim, nearest people pick up his dance
  float dp=distance(q,uPl.xy), ring=uPl.z; if(ring>.05){ float Rr=ring+.30; q=clearR(q,uPl.xy,Rr,Rr*1.9+1.2); dp=distance(q,uPl.xy); float k=smoothstep(ring+2.8,ring+1.2,dp)*smoothstep(.3,1.2,ring); f=normalize(mix(f,normalize(uPl.xy-q+1e-4),k)); a.rim=k; over(a,r.x<.42?${d('clap')}:r.x<.66?${d('pump')}:r.x<.9?${d('cheer')}:${d('phone')},bt,k); }
  if(uDance.y>.01){ float edge=uDance.y*(ring+6.)*1.15, k=smoothstep(0.,1.1,edge-dp-r.y*1.6)*step(r.w,.55+.45*uDance.y); if(k>.002){ a.copy=k; overM(a,uDance.x,uBeat,k,0.); } }
  if(code>3.5){ float i=code-4.; float en=smoothstep(.08+.10*i,.30+.12*i,uDance.y); float an=i<.5?.85:i<1.5?-1.05:i<2.5?1.75:-1.95; vec2 u=vec2(sin(an),-cos(an)); q=uPl.xy+u*mix(ring+.9,ring*.70,en); f=-normalize(u); a.dA=a.dB=uDance.x; a.bA=a.bB=uBeat+(i>1.5?4.:0.); a.m=1.; a.mA=a.mB=0.; a.sc=sc*step(1.6,ring)*step(.01,en); }
  // homeward (or arriving) at walking pace, the last ones watch the sun come up
  a.walk=wk; if(wk>.001){ float back=uLeave>.0005?1.:-1.; f=turn(f,normalize(vec2((fract(r.x*9.7)-.5)*.30-q.x*.004,1.))*back,wk); over(a,${d('walk')},(uLeave>.0005?off:-off)*${(1/STRIDE).toFixed(4)}/a.sc+r.w*2.,smoothstep(.0,.6,wk)); }
  if(st>0.){ float k=smoothstep(.02+.35*r.x,.10+.35*r.x,uLeave); a.sun=k; a.talk*=1.-k; a.sit=st<.55?smoothstep(.22+.25*r.z,.25+.25*r.z,uLeave):0.; float side=floor(gShift/262144.), jit=side>.5?.10:.7; vec2 su=vec2(.7071,-.7071), lf=vec2(0.);
#ifdef SOC
    if(g>0.){ lf=dv; if(kind>.5){ su=kind<1.5?vec2(-dv.y,dv.x):vec2(dv.y,-dv.x); jit=0.; side=kind; } }
#endif
    if(side>.5&&lf==vec2(0.)) lf=side<1.5?vec2(-.7071,-.7071):vec2(.7071); f=turn(f,normalize(su+(r.zw-.5)*jit),k);
    if(side>.5&&a.sit<.5&&${has('hug') ? '1.' : '0.'}>.5) overM(a,${or('hug','idle')},uBeat*.25+(side-1.)*2.,k,side-1.); else over(a,r.x<.5?${d('idle')}:${or('idle2','idle')},uBeat*.25+r.w*8.,k); 
    if(a.sit>0.) over(a,${or('sit','idle')},uBeat*.25+r.w*8.,a.sit); a.ln=mix(a.ln,lf*.17*step(r.y,.8),a.sit); }
  // keep the avatar, the camera and the line between them clear
  if(uPl.w>.5&&ring<=.8) q=clearR(q,uPl.xy,.90,2.6);
  if(uCam.y<4.6){ vec2 c=uCam.xz; float l=distance(q,c); if(l<4.) { q=clearR(q,c,code>3.5?1.7:.92,code>3.5?4.:2.7); a.sc*=mix(.94,1.,smoothstep(1.2,3.6,l)); }
    if(uPl.w>.5){ vec2 ab=uPl.xy-c; float L=max(length(ab),.1); ab/=L; vec2 e=q-c; float t=dot(e,ab), s=dot(e,vec2(-ab.y,ab.x)); float k=smoothstep(-.6,.3,t)*smoothstep(L+.3,L-.5,t); if(k>0.){ float w=code>3.5?1.15:.80; float s2=(s<0.?-1.:1.)*sqrt(s*s+w*w*k); q=c+ab*t+vec2(-ab.y,ab.x)*s2; } }
    else { float s=q.x-c.x,t=c.y-q.y,k=smoothstep(.4,1.,t)*smoothstep(3.8,2.4,t); if(k>0.) q.x=c.x+(s<0.?-1.:1.)*sqrt(s*s+.1156*k); } } // a narrow gap towards the stage
#if defined(FAR) && !defined(SHADE)
  if(uHand>.5) a.sc*=step(uClose,distance(q,uCam.xz));
#endif
#ifdef WALKER
  a.sc*=1.-step(uClose,distance(q,uCam.xz));
#endif
#if !defined(SHADE)&&!defined(EXTRA)
  { float D=lodD(q,code>1.5&&code<3.5?7.13:0.);
#if defined(CLOSE)
    a.sc*=1.-step(uR0,D);
#elif defined(MIDDLE)
    a.sc*=step(uR0,D)*(1.-step(uR1,D));
#else
    a.sc*=step(uR1,D);
#endif
  }
#endif
#ifdef CLOSE
  // pushed aside by the player: real steps instead of sliding; a raised hand for the player
  q+=iMov.xy; f=R2(iMov.z)*f; if(iAct.z>.01){ over(a,${d('walk')},iMov.w,iAct.z*.92); } { float ch=floor(iAct.w+.5)/50.; if(ch>.01) over(a,${or('highfive','cheer')},uBeat+r.w,ch); }
#endif
#ifdef SOC
  q+=back*step(a.rim+a.walk,.01); if(a.walk<.01&&a.copy<.5){ if(a.dA!=${d('walk')}) a.bA=feel(a.bA,r); if(a.dB!=${d('walk')}) a.bB=feel(a.bB,r); }
#endif
#ifndef SHADE
  { vec2 u=turnV(a.dA,a.bA), v=turnV(a.dB,a.bB); u.y*=1.-2.*a.mA; v.y*=1.-2.*a.mB; u=mix(u,v,a.m)+vec2(1e-3,0.); u=normalize(u); a.tc=u.x; f=f*u.x+vec2(f.y,-f.x)*u.y; } // turning on the spot
#endif
  a.q=q; a.f=f; return a; }
vec3 swp(vec3 b){ for(int i=0;i<2;i++){ float x=i==0?b.x:b.y; x+=x>3.5&&x<6.5?3.:x>6.5&&x<9.5?-3.:x>9.5&&x<12.5?3.:x>12.5?-3.:0.; if(i==0) b.x=x; else b.y=x; } return b; }
// cross-fade of two poses. Arms turn around their joints instead of being averaged (averaging shortens them)
#ifndef FAR
struct Bm { vec4 a,b,c; };
Bm bfetch(float d, float t, float b, float mr){ Bm m; if(mr>.5){ b=swp(vec3(b,b,0.)).x; boneM(d,t,b,m.a,m.b,m.c); m.a*=vec4(1.,-1.,-1.,-1.); m.b.x=-m.b.x; m.c.x=-m.c.x; } else boneM(d,t,b,m.a,m.b,m.c); return m; }
Bm bmix(Act a, float b, float k){ Bm m=bfetch(a.dA,a.bA,b,a.mA),q=bfetch(a.dB,a.bB,b,a.mB); m.a=mix(m.a,q.a,k); m.b=mix(m.b,q.b,k); m.c=mix(m.c,q.c,k); return m; }
vec3 bap(Bm m, vec3 p){ vec4 q=vec4(p,1.); return vec3(dot(m.a,q),dot(m.b,q),dot(m.c,q)); }
// clean rotation from an averaged one, turning about joint j which has to stay at o; w pushes the arm outwards and forwards on its way
Bm orth(Bm m, float s, float w, vec3 j, vec3 o){ vec3 y=vec3(m.a.y,m.b.y,m.c.y)-vec3(s*.22,0.,.42)*w, z=vec3(m.a.z,m.b.z,m.c.z); y=normalize(y+vec3(0.,1e-3,0.)); z-=y*dot(y,z); z=dot(z,z)>1e-4?normalize(z):normalize(cross(vec3(1.,0.,.01),y)); vec3 x=cross(y,z); m.a=vec4(x.x,y.x,z.x,0.); m.b=vec4(x.y,y.y,z.y,0.); m.c=vec4(x.z,y.z,z.z,0.); vec3 t=o-bap(m,j); m.a.w=t.x; m.b.w=t.y; m.c.w=t.z; return m; }
Bm bone2(Act a, float b, float k){ if(b<3.5||b>9.5) return bmix(a,b,k); float s=b<6.5?1.:-1., c=b<6.5?4.:7., i=b-c, w=2.*k*(1.-k); vec3 J=restJ(c); Bm m=bmix(a,c,k); m=orth(m,s,w,J,bap(m,J)); if(i<.5) return m;
  J=restJ(c+1.); vec3 o=bap(m,J); m=orth(bmix(a,c+1.,k),s,w*.6,J,o); if(i<1.5) return m; J=restJ(c+2.); o=bap(m,J); return orth(bmix(a,c+2.,k),s,w*.6,J,o); }
#endif
void one(float d, float t, float mr, vec3 b, inout vec3 p, inout vec3 n){ if(mr>.5){ p.x=-p.x; n.x=-n.x; b=swp(b); } skin(d,t,b,p,n); if(mr>.5){ p.x=-p.x; n.x=-n.x; } }
void body(inout vec3 p, inout vec3 n, vec3 b, Act a){ vec3 p0=p,n0=n; float k=a.m*a.m*(3.-2.*a.m); if(a.m<.02) one(a.dA,a.bA,a.mA,b,p,n); else if(a.m>=.98) one(a.dB,a.bB,a.mB,b,p,n); else {
#ifdef FAR
    one(a.dB,a.bB,a.mB,b,p,n); vec3 q=p0,m=n0; one(a.dA,a.bA,a.mA,b,q,m); p=mix(q,p,k); n=normalize(mix(m,n,k));
#else
    p0=armLong(p0,b); Bm A=bone2(a,b.x,k); if(b.z<.001){ p=bap(A,p0); n=normalize(vec3(dot(A.a.xyz,n0),dot(A.b.xyz,n0),dot(A.c.xyz,n0))+1e-5); }
    else { Bm B=bone2(a,b.y,k); float w=b.z; A.a=mix(A.a,B.a,w); A.b=mix(A.b,B.b,w); A.c=mix(A.c,B.c,w); vec3 j=restJ(max(b.x,b.y)),o=bap(A,j),v=p0-j,x=normalize(A.a.xyz),y=normalize(A.b.xyz-x*dot(x,A.b.xyz)),z=cross(x,y); p=o+vec3(dot(x,v),dot(y,v),dot(z,v)); n=normalize(vec3(dot(x,n0),dot(y,n0),dot(z,n0))); }
#endif
  } }
void place(inout vec3 p, inout vec3 n, Act a){ mat2 m=mat2(a.f.y,-a.f.x,a.f.x,a.f.y); p.xz=m*p.xz; n.xz=m*n.xz; p.xz+=a.ln*p.y; p=vec3(a.q.x,a.y,a.q.y)+p*a.sc; }
`;
const BANDCOL = /* glsl */`vec3 bandCol(vec2 q, vec4 r){ float m=mod(floor(uBeat/16.),5.),v; vec3 a=uColA,b=uColB; float d=length(q-vec2(0.,-4.));
  if(m<.5) v=pow(.5+.5*sin(d*.22-uBeat*3.14159),3.); else if(m<1.5) v=smoothstep(.2,.8,sin(q.x*.14+uBeat*1.5708)*.5+.5); else if(m<2.5) v=step(.5,fract((q.x+q.y)*.05-uBeat*.5)); else if(m<3.5) v=step(.62,fract(r.w*7.+uBeat*.5)); else v=step(.5,fract(floor(q.x/9.)*.5+floor(q.y/9.)*.5+floor(uBeat)*.5+.01));
  float h=.5+.5*sin(q.x*.05+q.y*.035+uTime*.4+floor(uBeat/8.)); return mix(b,a,step(.5,h))*(.12+1.25*v)+vec3(1.)*v*.12; }\n`;
// same hashes as the detailed shader in people.js, so a person keeps the outfit when the level of detail changes
const FARCOL = /* glsl */`vec3 farCol(vec4 r, vec4 L, float part, float y){ float tone=hsh(r,11.),cc=hsh(r,13.),hc=hsh(r,12.),pc=hsh(r,15.); vec3 skin=tone<.62?vec3(.45,.275,.19):tone<.84?vec3(.27,.145,.085):vec3(.12,.062,.040);
  vec3 shirt=cc<.62?vec3(.02):cc<.70?vec3(.31):cc<.77?vec3(.17,.012,.012):cc<.82?vec3(.012,.028,.080):cc<.87?vec3(.05,.065,.035):cc<.91?vec3(.34,.13,.010):cc<.95?vec3(.16,.02,.09):vec3(.015,.10,.095); vec3 pant=pc<.6?vec3(.018):pc<.85?vec3(.045,.05,.034):vec3(.03,.042,.075);
  if(part<.5) return (L.y>3.5&&L.y<4.5&&(L.x<.5||y<1.2))||(y>1.47)?skin:shirt; if(part<1.5) return y>1.25&&L.y>.5&&L.y<1.5||(L.y>1.5&&L.y<2.5||L.y>4.5)&&y>.9?shirt:skin; if(part<3.5) return y<.1?(hsh(r,19.)<.45?vec3(.03):vec3(.5)):y<.47&&L.z>.5&&L.z<1.5?skin:pant;
  vec3 hair=hc<.80?vec3(.04,.024,.013):vec3(.18,.10,.04); return y>1.70?(L.w>3.5?(hsh(r,20.)<.6?vec3(.02):vec3(.3,.1,.08)):hair):skin; }\n`;

// what the face does: gFace (jaw, smile, brows, eyes shut), gHead / gGaze (where he looks). Everybody has his own temper and timing
const FACES = /* glsl */`
float angOf(vec2 f, vec2 t){ return atan(t.x*f.y-t.y*f.x,dot(f,t)); } // + = to his left
void faces(Act a, vec4 r, float dn, float bt){ faceAuto(r,uBeat,uEnergy,uTime); vec4 F=gFace; float m=uMode.x,t=uTime,h1=hsh(r,80.),h2=hsh(r,81.),h3=hsh(r,82.),h4=hsh(r,83.); float n1=sin(t*(.35+.3*h1)+h2*40.),n2=sin(t*(.8+.5*h2)+h3*40.),n3=sin(t*(.21+.1*h4)+h1*40.);
  float jaw=.02,sm=.10+.30*h1,br=.05,shut=0.,att=0.; vec2 st=normalize(vec2(-a.q.x*.85,-3.-a.q.y)), tg=st; float pit=atan(8./max(a.q.y+3.,8.))*.55;
  if(m>2.5){ float first=exp(-max(uSect.x-1.5*h3,0.)/5.)*step(h2,.88), woo=smoothstep(.15,.75,n1)*step(h3,.68); jaw=max(.95*first,woo*(.35+.45*uKick)); sm=mix(.22+.75*h1,.30,first); br=.15+.25*woo+.55*first; shut=step(h4,.20)*smoothstep(.1,.6,n2)*(1.-first); if(h1<.25) br=-.45*(1.-first); } // shouts on the drop, grins, some with a grim hardstyle face
  else if(m>1.5){ jaw=.05+.40*uBuild*h2; br=.25+.6*uBuild*h3; sm=.2+.45*uBuild*h1; }
  else if(m>.5){ jaw=.30*smoothstep(.6,1.,n1)*h2; sm=.10+.55*h1*(.6+.4*n2); }
  else if(m>-.5){ float sing=step(h1,.64)*smoothstep(-.5,.0,n3+.4*n1); jaw=sing*(.10+.62*abs(sin(uBeat*1.5708+h2*2.))*(.55+.45*sin(uBeat*.62+h3*6.))); br=.10+.45*sing*h2; shut=step(h4,.32)*smoothstep(-.1,.35,n3); sm=.18+.35*h2; } // half of them know the melody
  else if(m>-1.5){ sm=.22+.40*h1; shut=.20+.15*h2+.8*step(h4,.4)*smoothstep(.75,.95,n3); br=.10*h3; } // tired and happy
  else { jaw=.10*h1; br=.30; sm=.05+.1*h2; }
  float pw=a.walk*(1.-a.talk); vec2 fw=a.f; tg=normalize(mix(tg,fw,max(max(a.rim,pw),step(9.5,0.)))+1e-4); pit=mix(pit,-.06,max(a.rim,pw));
  if(a.sun>0.){ tg=normalize(mix(tg,vec2(.7071,-.7071),a.sun)+1e-4); pit=mix(pit,.05,a.sun); }
  if(uPit.w>.3&&distance(a.q,uPit.xy)<uPit.z*1.02){ tg=fw; pit=0.; br=-.3+.6*h3; }
  // friends
  if(gSoc.x>0.){ float tk=a.talk,gl=smoothstep(.80,.93,sin(t*(.23+.1*h2)+h3*40.))*(1.-a.rim)*step(-1.5,m)*(1.-a.walk*.3); float says=step(.0,sin(t*.55+gSoc.x*30.+step(.5,fract(r.x*7.))*3.14159)); tg=normalize(mix(tg,vec2(sin(gSoc.y),cos(gSoc.y)),max(tk,gl*.8))+1e-4); pit*=1.-max(tk,gl); jaw=mix(jaw,says*(.08+.40*abs(sin(t*6.3+h2*9.))*(.5+.5*sin(t*2.1+h1*20.))),tk); sm=mix(sm,.35+.45*h1,max(tk*.8,gl*.7)); shut*=1.-max(tk,gl); }
  if(m>.5) jaw=max(jaw,F.x*(1.-a.talk)*(m>2.5?.75:1.)); jaw=max(jaw,a.wave*.9); br=mix(br,.6,a.wave); shut*=1.-a.wave; sm=mix(sm,.55+.35*h1,a.copy*.9);
  float y=angOf(a.f,tg)*smoothstep(-.35,.45,a.tc)+.16*n3+.10*n1, p=pit+.05*n2; if(dn==HEADBANG) y*=.2,p=0.; y=clamp(y,-1.05,1.05); vec2 g=vec2(0.);
#ifdef CLOSE
  att=iAct.x; float und=max(att,a.talk); if(und>.003){ vec3 to=uPl.w>.5?vec3(uPl.x,1.58,uPl.y):uCam; to-=vec3(a.q.x,1.60*a.sc+a.y,a.q.y); float yp=angOf(a.f,to.xz),pp=atan(to.y/max(length(to.xz),.2)); vec4 r0,r1,r2; boneM(dn,bt,3.,r0,r1,r2); vec3 z=vec3(r0.z,r1.z,r2.z); if((a.m>.5?a.mB:a.mA)>.5) z.x=-z.x; float hy=atan(z.x,z.z),hp=asin(clamp(z.y,-1.,1.)); // undo the turn that the dance gives to the head: real eye contact
    y-=hy*a.talk*.8; yp=clamp(yp-hy,-1.35,1.35); pp=clamp(pp-hp,-.6,.6); y=mix(y,yp*.80,att); p=mix(p,pp*.75,att); g=att*vec2(yp*.20,pp*.25); shut*=1.-att; jaw*=1.-.6*att; br=mix(br,.28,att); } sm=mix(sm,.45+.5*h1,iAct.y); jaw=max(jaw,iAct.y*.12*step(.5,h2)); p-=iAct.w-floor(iAct.w+.5);
#endif
  g+=(1.-.65*att)*gGaze; // the eyes never rest completely
  g.x+=y*.18*(1.-att); shut=max(shut,F.w);
  gFace=clamp(vec4(jaw,sm,br,shut),vec4(0.,-1.,-1.,0.),vec4(1.)); gHead=vec2(y,p); gGaze=clamp(g,-.5,.5); }
`.replace('HEADBANG', d('headbang'));

const VS_BODY = FIELD + DANCE_GLSL + BLOCK + CROWD + BODY_VS + FISTS + FACES + /* glsl */`attribute vec3 aB; attribute vec4 aC;
void main(){ vec2 xz; float sc; vec4 r; who(xz,sc,r); vec4 L=lookOf(r); float code=CODE; Act a;
  if(sc<.01){ gl_Position=vec4(2.,2.,2.,1.); return; }
#if defined(EXTRA)||defined(CLOSE)||defined(MIDDLE)
  if(code>1.5&&code<3.5){ a.q=xz; a.f=vec2(.03,1.); a.sc=sc; a.y=7.13; a.mir=a.mA=a.mB=0.; a.m=1.; a.sit=0.; a.ln=vec2(0.); a.talk=a.wave=a.copy=a.walk=a.sun=0.; a.rim=1.; float loud=step(2.5,uMode.x); a.bA=a.bB=uBeat; a.dA=a.dB=code<2.5?(loud>.5&&fract(floor(uBeat/16.)*.5)<.4?${d('pump')}:uMode.x>1.5&&uMode.x<2.5?${d('clap')}:${or('dj','idle')}):(loud>.5?${d('pump')}:uMode.x>1.5?${d('clap')}:uMode.x<-.5?${d('idle')}:${d('cheer')}); if(distance(uCam.xz,xz)<2.6&&uCam.y>7.&&code<2.5) a.sc=0.; L=code<2.5?vec4(0.,1.,0.,4.):vec4(0.,3.,0.,0.);
#ifdef CLOSE
    a.sc*=1.-step(uR0,lodD(xz,7.13));
#elif defined(MIDDLE)
    a.sc*=step(uR0,lodD(xz,7.13))*(1.-step(uR1,lodD(xz,7.13)));
#endif
  }
  else { a=act(xz,r,sc,code); if(code>-.5&&code<1.5){ if(uPit.z>.05&&distance(xz,uPit.xy)<uPit.z*1.3||uPl.z>.05&&distance(xz,uPl.xy)<uPl.z*2.+1.4||distance(xz,uCam.xz)<1.5||uDawn>.03||uFill<.72||uLeave>.001) a.sc=0.; a.dA=a.dB=code>.5?${d('ride')}:${d('carry')}; a.bA=a.bB=uBeat; a.m=1.; a.mA=a.mB=0.; a.y=code>.5?.625*sc:0.; if(code>.5) a.q-=a.f*.12*sc; else L.x=0.; } }
#ifdef EXTRA
  a.sc*=step(uR1,lodD(a.q,code>1.5&&code<3.5?7.13:0.));
#endif
#else
  a=act(xz,r,sc,-1.);
#endif
  if(a.sc<.01){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float dn=a.m>.5?a.dB:a.dA, ph=1.-min(1.,abs(dn-${d('phone')})); vec3 p=position,n=normal;
#if defined(CLOSE)||defined(MIDDLE)
  faces(a,r,dn,a.m>.5?a.bB:a.bA);
#endif
  bool on=dress(p,n,aC,L,r,mix(fistOf(a.dA),fistOf(a.dB),a.m),ph);
  if(!on){ gl_Position=vec4(2.,2.,2.,1.); return; }
  body(p,n,aB,a); if(code<-.5&&a.sit<.01) posture(r,p,n); place(p,n,a); if(L.x>.5) p.y*=.95; vP=p; vN=n; bodyOut(position,r,L,aC); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;

// cup in the right hand, rest pose (axis +z), see the pose table in CONTRACT.md
export function cupGeometry(THREE, n = 9) { const p = [], nn = [], idx = []; for (const [z, k] of [[-.055,.027],[.055,.036]]) for (let i = 0; i < n; i++) { const a = i/n*6.28319; p.push(-.205 + Math.cos(a)*k, .80 + Math.sin(a)*k, .03 + z); nn.push(Math.cos(a), Math.sin(a), -.08); }
  for (let i = 0; i < n; i++) { const j = (i+1)%n; idx.push(i, j, n+j, i, n+j, n+i); } for (const [z, k] of [[-.055,.027],[.030,.0338]]) { const b = p.length/3; for (let i = 0; i < n; i++) { const a = i/n*6.28319; p.push(-.205 + Math.cos(a)*k, .80 + Math.sin(a)*k, .03 + z); nn.push(0, 0, 1); } for (let i = 1; i < n-1; i++) idx.push(b, b+i, b+i+1); }
  return { position:new THREE.Float32BufferAttribute(p, 3), normal:new THREE.Float32BufferAttribute(nn, 3), index:idx }; }
export const CUP_FS = `varying vec3 vP,vN,vO; void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); if(!gl_FrontFacing) N=-N; float z=(vO.z+.025)/.11; vec3 al=mix(vec3(.62,.60,.55),vec3(.62,.34,.07),smoothstep(.80,.74,z)*.75); al=mix(al,vec3(.75),smoothstep(.93,.97,z)); vec3 c=fieldLight(vP,N,V,al,.5)+fieldLight(vP,-N,V,al,0.)*.45; c=fieldAir(c,vP); gl_FragColor=vec4(c,1.); }`;

export function createCrowd(THREE, ctx, own) {
  const { U, S, Q } = ctx, R = rng(1234), low = Q.tier === 'low', group = new THREE.Group();
  const cs = low ? .92 : .80, nn = Q.crowdNear, rad = Math.sqrt(nn*cs*cs/Math.PI) - .35, lay = crowdLayout(cs), tSoc = new THREE.DataTexture(lay.data, TILE*3, TILE, THREE.RGBAFormat, THREE.FloatType); tSoc.needsUpdate = true;
  const uNew = { uSoc:{ value:tSoc }, uSect:{ value:new THREE.Vector2() }, uR0:{ value:0 }, uR1:{ value:0 }, uFwd:{ value:new THREE.Vector3(0, -1, -1) }, uCone:{ value:-1 }, uNear:{ value:new THREE.Vector4(0, 34, rad, cs) }, uMode:{ value:new THREE.Vector3(0, 0, 4) }, uPitPh:{ value:0 }, uPitN:{ value:0 }, uFlow:{ value:0 }, uClose:{ value:rad + 1.4 }, uHand:{ value:0 } }, un = { ...peopleUniforms(THREE, ctx), ...own.u, ...uNew };

  // far set: rows get wider apart with distance; count normalised to Q.crowdFar
  const dens = z => Math.exp(-z/(low ? 32 : 58))*(z < 88 ? 1 : .55) + (low ? .015 : .03), wide = z => (low ? 40 : 54) + Math.max(0, z-60)*.24; let area = 0; for (let z = 7; z < 150; z += .5) area += dens(z)*wide(z)*.93;
  const rho = Q.crowdFar/area, pos = [], rnd = [];
  for (let z = 7.3, row = 0; z < 150; row++) { const s = 1/Math.sqrt(rho*dens(z)); const xm = wide(z); for (let x = -xm + (row%2)*s*.5; x < xm; x += s) { const px = x + (R()-.5)*s*.75, pz = z + (R()-.5)*s*.75; if (blocked(px, pz) || (Math.abs(px) > xm*.8 && R() < (Math.abs(px)/xm-.8)*3.5)) continue; pos.push(px, pz, .94 + R()*.13, 0); rnd.push(R(), R(), R(), R()); } z += s; }
  // those who stay for the sunrise come together in twos to fours, side by side; packed: 262144*side + 512*(dx*64+256) + (dz*64+256)
  { const N = pos.length/4, stay = new Uint8Array(N), cell = new Map(), ck = (x, z) => Math.floor(x/2.2)*1000 + Math.floor(z/2.2); for (let i = 0; i < N; i++) { const k = ck(pos[i*4], pos[i*4+1]); (cell.get(k) ?? cell.set(k, []).get(k)).push(i); }
    for (let i = 0; i < N; i++) { if (stay[i] || R() > .037) continue; const x = pos[i*4], z = pos[i*4+1], want = 1 + (R()*2.6|0), near = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cell.get(ck(x + a*2.2, z + b*2.2)) || []) { const d = Math.hypot(pos[j*4]-x, pos[j*4+1]-z); if (j !== i && !stay[j] && d < 2.6) near.push([d, j]); }
      near.sort((a, b) => a[0]-b[0]); const m = [i, ...near.slice(0, want).map(e => e[1])]; m.sort((a, b) => (pos[a*4]+pos[a*4+1]) - (pos[b*4]+pos[b*4+1])); let cx = 0, cz = 0; for (const j of m) { cx += pos[j*4]/m.length; cz += pos[j*4+1]/m.length; } const key = .925 + .07*R(); // same key: they sit or stand together
      m.forEach((j, q) => { stay[j] = 1; const pair = m.length === 3 && q === 2 ? 0 : 1 + ((q&1) ^ 1), s = ((q - (m.length-1)/2)*.52 + (q > 1 ? .10 : 0))*.7071, f = (R()-.5)*.10, dx = cx + s + f*.7 - pos[j*4], dz = cz + s - f*.7 - pos[j*4+1], c = v => Math.max(0, Math.min(511, Math.round(v*64 + 256))); if (m.length > 1) pos[j*4+3] = pair*262144 + c(dx)*512 + c(dz); const o = j*4; rnd[o+3] = solveKey(rnd[o+1], rnd[o+2], key, R()); }); }
    for (let i = 0; i < N; i++) if (!stay[i]) { const o = i*4, k = keyJS(rnd[o+1], rnd[o+2], rnd[o+3]); if (k > .92) rnd[o+3] = solveKey(rnd[o+1], rnd[o+2], (k-.92)*11.4, R()); } }
  // drawn in four interleaved passes, each front to back: any share of the set is an even, thinner crowd
  { const m = pos.length/4, p = pos.slice(), r = rnd.slice(); let j = 0; for (let q = 0; q < 4; q++) for (let i = [0,2,1,3][q]; i < m; i += 4, j++) for (let k = 0; k < 4; k++) { pos[j*4+k] = p[i*4+k]; rnd[j*4+k] = r[i*4+k]; } }
  const n = pos.length/4, add = (g, m, o = 0) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = o; q.matrixAutoUpdate = false; group.add(q); return q; };
  const inst = (detail, attrs, count) => { const s = createPersonGeometry(THREE, detail), g = new THREE.InstancedBufferGeometry(); for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.setIndex(s.index); g.groups = s.groups; for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(attrs[k][0]), attrs[k][1])); g.instanceCount = count; return g; };

  // far: light per vertex, trivial fragment shader
  const mFar = add(inst('far', { iPos:[pos, 4], iRnd:[rnd, 4] }, n), new THREE.ShaderMaterial({ uniforms:un, defines:{ FAR:1 }, side:THREE.DoubleSide, vertexShader: FIELD + WOODS + DANCE_GLSL + BLOCK + CROWD + LOOK + FARCOL + /* glsl */`attribute vec3 aB; attribute vec4 aC; varying vec3 vC; void main(){ vec2 xz; float sc; vec4 r; who(xz,sc,r); if(sc<.01){ gl_Position=vec4(2.,2.,2.,1.); return; } vec4 L=lookOf(r); Act a=act(xz,r,sc,0.); vec3 p=position,n=normal; body(p,n,aB,a); place(p,n,a); vec3 V=normalize(uCam-p); vec3 al=farCol(r,L,aC.x,position.y);
      float pit=uPit.z>.05?smoothstep(uPit.z+1.,uPit.z*.6,distance(a.q,uPit.xy))*max(uPit.w,uSplit):0.; vec3 c=fieldLight(p,normalize(n),V,al*(1.2-.5*uDawn),.7*(1.-.72*min(1.,uDawn*2.)))*mix(.35+.65*smoothstep(.2,1.5,p.y),1.25,pit)+al*pit*(stageHue(a.q)*.7+.2)*uEnergy*uDim; float ph=1.-min(1.,abs((a.m>.5?a.dB:a.dA)-${d('phone')})); c+=vec3(.7,.85,1.)*al*ph*uPhones*.10*step(4.5,aC.x); vC=fieldAir(c,p); if(uWalk>.001) vC=mix(vC,woodsFog(vC,p),uWalk); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }` }), OR + .3);

  // cards: the rest of the far set on a slow machine, one flat figure of four corners each. Nobody disappears, the nearest ones keep their real body
  const NOBONES = CROWD.replace('struct Act', 'void skin(float d, float b, vec3 a, inout vec3 p, inout vec3 n){}\nvoid boneM(float d, float beat, float b, out vec4 r0, out vec4 r1, out vec4 r2){ r0=r1=r2=vec4(0.); }\nvec3 restJ(float b){ return vec3(0.); }\nvec2 turnV(float d, float b){ return vec2(1.,0.); }\nvec3 armLong(vec3 p, vec3 b){ return p; }\nfloat feel(float b, vec4 r){ return b; }\nstruct Act');
  const mCard = (() => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1,0,0, 1,0,0, 1,1,0, -1,1,0], 3)); g.setIndex([0,1,2,0,2,3]); for (const k of ['iPos','iRnd']) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n*4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } g.instanceCount = 0;
    const V = 'varying vec4 vU; varying vec3 vL,vR,vA,c0,c1,c2,c3,c4; '; const m = add(g, new THREE.ShaderMaterial({ uniforms:un, defines:{ FAR:1 }, side:THREE.DoubleSide, vertexShader: FIELD + WOODS + BLOCK + NOBONES + LOOK + FARCOL + V + /* glsl */`
    float armUp(float d, float b){ float p=.5+.5*cos(b*6.2832); return d==${d('cheer')}?1.:d==${d('pump')}?.55+.45*p:d==${d('phone')}?.8:d==${d('clap')}?.62+.1*p:d==${d('jumpstyle')}||d==${d('idle')}?0.:.22+.2*p; }
    float hop(float d, float b){ return d==${d('idle')}||d==${d('phone')}||d==${d('walk')}?0.:abs(sin(b*3.1416)); }
    void main(){ vec2 xz; float sc; vec4 r; who(xz,sc,r); gl_Position=vec4(2.,2.,2.,1.); if(sc<.01) return; Act a=act(xz,r,sc,0.); if(a.sc<.01) return; vec4 L=lookOf(r);
      float up=mix(armUp(a.dA,a.bA),armUp(a.dB,a.bB),a.m), one=step(.5,r.z)*step(.3,up), side=a.mir*2.-1.; vU=vec4(position.x*.52,position.y*2.16-.02,side>0.?up:mix(up,.12,one),side>0.?mix(up,.12,one):up);
      vec3 o=vec3(a.q.x,a.y+.07*mix(hop(a.dA,a.bA),hop(a.dB,a.bB),a.m)*(.4+.6*uEnergy),a.q.y), D=normalize(uCam-o-vec3(0.,1.2,0.)), R=normalize(vec3(D.z,0.,-D.x)), T=normalize(vec3(0.,1.,0.)-D*D.y*.55);
      vec3 p=o+(R*(vU.x+.05*sin(uBeat*1.5708+r.x*40.)*position.y*uEnergy)+T*vU.y*mix(1.,.56,a.sit))*a.sc; vec3 N=normalize(D*.55+R*position.x*.75+vec3(0.,.12+.25*position.y,0.)), Z=normalize(uCam-p);
      float pit=uPit.z>.05?smoothstep(uPit.z+1.,uPit.z*.6,distance(a.q,uPit.xy))*max(uPit.w,uSplit):0., k=mix(.35+.65*position.y,1.25,pit), rk=.7*(1.-.72*min(1.,uDawn*2.));
      vR=fieldLight(p,N,Z,vec3(0.),rk)*k; vL=fieldLight(p,N,Z,vec3(1.2-.5*uDawn),rk)*k-vR+pit*(stageHue(a.q)*.7+.2)*uEnergy*uDim; vA=fieldAir(vec3(0.),p); vec3 T1=fieldAir(vec3(1.),p)-vA; if(uWalk>.001){ vec3 w0=woodsFog(vec3(0.),p),w1=woodsFog(vec3(1.),p)-w0; vA=mix(vA,vA*w1+w0,uWalk); T1*=mix(vec3(1.),w1,uWalk); } vL*=T1; vR*=T1;
      c0=farCol(r,L,0.,1.2); c1=farCol(r,L,1.,1.); c2=farCol(r,L,2.,.6); c3=farCol(r,L,5.,1.8); c4=mix(c3,farCol(r,L,5.,1.6),smoothstep(-.35,.35,dot(a.f,D.xz)));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: V + /* glsl */`float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 e=p-a,h=b-a; return length(e-h*clamp(dot(e,h)/dot(h,h),0.,1.))-r; }
    void main(){ vec2 p=vec2(abs(vU.x),vU.y); float u=vU.x>0.?vU.z:vU.w; vec2 el=vec2(.21,1.40)+mix(vec2(.06,-.28),vec2(.13,.22),u), ha=mix(vec2(.27,.86),vec2(.21,1.96),u);
      float hd=length(vec2(p.x,(p.y-1.65)*.82))-.105, bo=max(p.x-mix(.15,.215,smoothstep(.95,1.38,p.y))+.10*smoothstep(1.40,1.52,p.y),abs(p.y-1.19)-.34), lg=max(abs(p.x-.045-.05*(1.-p.y))-.072,p.y-.92), ar=min(cap(p,vec2(.20,1.40),el,.052),cap(p,el,ha,.042));
      float dd=min(min(hd,bo),min(lg,ar)); if(dd>0.) discard; vec3 al=hd<=0.?(p.y>1.69?c3:c4):ar<=0.&&ar<bo?c1:bo<=0.?c0:c2; float e=smoothstep(-.10,-.005,dd); gl_FragColor=vec4(al*vL*(.75+.35*e)+vR*(.15+.85*e)+vA,1.); }` }), OR + .35); m.visible = false; return m; })();
  // which ones get the real body: the nearest to the camera, those behind it count as further away
  const ord = new Float64Array(n), cam0 = new THREE.Vector3(1e9, 0, 0), fw = new THREE.Vector3(), fw0 = new THREE.Vector3(); let real = n, dirty = false, sortT = 0;
  function deal(dt) { if (real >= n) return; sortT -= dt; const c = ctx.camera, P = c.position; c.getWorldDirection(fw); if (!dirty && (sortT > 0 || (cam0.distanceToSquared(P) < 1.5 && fw0.dot(fw) > .94))) return; dirty = false; sortT = .35; cam0.copy(P); fw0.copy(fw); const h = Math.hypot(fw.x, fw.z) || 1, ax = fw.x/h, az = fw.z/h;
    for (let i = 0; i < n; i++) { const x = pos[i*4]-P.x, z = pos[i*4+1]-P.z, l = Math.hypot(x, z), q = l > .01 ? (x*ax + z*az)/l : 1; ord[i] = Math.floor(l*(q < .25 ? 2.4 : 1)*64)*16384 + i; } ord.sort();
    const A = mFar.geometry.attributes, B = mCard.geometry.attributes; for (let j = 0; j < n; j++) { const i = (ord[j]%16384)*4, T = j < real ? A : B, o = (j < real ? j : j-real)*4; for (let k = 0; k < 4; k++) { T.iPos.array[o+k] = pos[i+k]; T.iRnd.array[o+k] = rnd[i+k]; } } for (const T of [A, B]) T.iPos.needsUpdate = T.iRnd.needsUpdate = true; }

  // near: every cell whose person can stand inside the radius (for the shadows)
  const off = []; { const RK = rad + cs*.71 + lay.reach, K = Math.ceil(RK/cs); for (let i = -K; i <= K; i++) for (let j = -K; j <= K; j++) if (Math.hypot(i, j)*cs < RK) off.push([i, j]); }

  // people of a pit get the light mesh too, even when it is far from the player (only while a pit is open)
  const pitR = low ? 0 : Q.tier === 'mid' ? 7.6 : 9.2;

  // walkers: while people arrive or leave, those who pass the camera are lifted out of the far set and drawn with the detailed mesh.
  // The list on the CPU is only a superset; the shader makes the exact cut with the same rule as the far set (uClose).
  const WN = Q.mini ? 50 : { low:120, mid:200, high:300 }[Q.tier]; let walkers = null, wp, wr, wpA, wrA, wt = 0, lastFill = -1;
  { const g = inst('low', { iPos:[WN*4, 4], iRnd:[WN*4, 4] }, 0); wpA = g.getAttribute('iPos'); wrA = g.getAttribute('iRnd'); wp = wpA.array; wr = wrA.array; wpA.usage = wrA.usage = THREE.DynamicDrawUsage; walkers = add(g, personMaterials(THREE, ctx, { uniforms:un, defines:{ WALKER:1, LOD:2, NOCUT:1 }, vertexShader:VS_BODY }), OR + .2); walkers.visible = false; }
  const fr = x => x - Math.floor(x), sst = (a, b, x) => { x = Math.min(1, Math.max(0, (x-a)/(b-a))); return x*x*(3-2*x); };
  function pickWalkers(tries = 0) { const cx = ctx.camera.position.x, cz = ctx.camera.position.z, R1 = uNew.uClose.value*1.08 + 1.6, R2 = R1*R1, fill = S.fill ?? 1, leave = S.leave || 0, v = uNew.uNear.value; let k = 0;
    for (let i = 0; i < n && k < WN; i++) { const j = i*4; let x = pos[j], z = pos[j+1]; const dz = cz - z; if (dz < -R1-1 || dz > 47+R1 || Math.abs(x-cx) > R1+17 || Math.hypot(x-v.x, z-v.y) < v.z - .05) continue; const key = fr(rnd[j+1]*31.7 + rnd[j+2]*17.3 + rnd[j+3]*5.1), zn = sst(5, 95, z); let off = 0;
      if (fill < .999) { const th = key*.52 + (.16 + .83*key - key*.52)*zn; off = Math.max(th - fill, 0)*240; if (off > 42) continue; } if (leave > .0005) { off = key > .92 ? 0 : Math.max(leave - (.015 + .60*(.68*key/.92 + .32*(1-zn))), 0)*130; if (off > 47) continue; }
      const side = x < 0 ? -1 : 1, z0 = z; if (off > 0) { z += off; x = Math.abs(x); if (x >= 8) x *= 1 - .0035*off; if (z0 <= 79) x = Math.max(x, (7.7 + .12*x)*sst(50, 60, z)*(1 - sst(81, 90, z))); if (z > 100) { const f = sst(105, 165, z); x += (1 + x*.10 - x)*f; } x *= side; }
      if ((x-cx)*(x-cx) + (z-cz)*(z-cz) > R2) continue; wp[k*4] = pos[j]; wp[k*4+1] = pos[j+1]; wp[k*4+2] = pos[j+2]; wr[k*4] = rnd[j]; wr[k*4+1] = rnd[j+1]; wr[k*4+2] = rnd[j+2]; wr[k*4+3] = rnd[j+3]; k++; }
    if (k >= WN && tries < 8) { uNew.uClose.value *= .92; return pickWalkers(tries + 1); } // too many: nobody may go missing
    walkers.geometry.instanceCount = k; wpA.needsUpdate = wrA.needsUpdate = true; walkers.visible = k > 0;
    // the hand-over distance breathes with the number of people around: a thin crowd gets good figures further out
    const c = uNew.uClose, cap = WN*(S.dawn > .1 ? 1 : .7); if (k > cap*.86) c.value = Math.max(rad*.8, c.value*.90); else if (k < cap*.68) c.value = Math.min(low ? 16 : 22, c.value*1.08); }

  // the lists
  let extra = null;
  // extras: carrier 0, rider 1, DJ 2, MC 3, circle dancers 4..7
  { const spots = low ? [[-6,19],[9,27]] : [[-6,19],[8,24],[-13,30],[15,33],[-5,40],[7,52],[-19,22],[20,45],[-10,55],[28,28],[-30,36],[12,13]], a = [], b = []; for (const [x, z] of spots) { const w = R(); a.push(x, z, 1, 0, x, z, 1, 1); b.push(R(), R(), R(), w, R(), R(), R(), w); }
    a.push(0, -3.05, 1.03, 2, 2.35, -3.3, 1, 3); b.push(.62,.3,.2,.5, .05,.62,.2,.52); const nd = low ? 3 : 4; for (let i = 0; i < nd; i++) { a.push(0, 40, .98+.04*i/3, 4+i); b.push(R(), R(), R(), R()); }
    const cnt = a.length/4; add(inst('low', { iPos:[a, 4], iRnd:[b, 4] }, cnt), personMaterials(THREE, ctx, { uniforms:un, defines:{ EXTRA:1, BOOTH:1, LOD:2, NOCUT:1, CODE:'iPos.w' }, vertexShader:VS_BODY }), OR + .15); extra = { n:cnt, pos:a, rnd:b }; }

  const caps = { low:{ capClose:14, capNear:0, max0:4.4, max1:4.4 }, mid:{ capClose:18, capNear:17, max0:4.6, max1:7 }, high:{ capClose:30, capNear:26, max0:5.4, max1:8 } }[Q.tier]; if (Q.mini) { caps.capClose = 5; caps.max0 = caps.max1 = 2.8; } caps.stride = STRIDE; caps.low = Math.ceil(Math.PI*((rad+.5)**2 + (pitR ? (pitR+.5)**2 : 0))*1.02/(cs*cs));
  const watch = ctx.crowdWatch = createWatch({ ctx, n, pos, rnd, extra, lay, cs, un, caps });
  // faces and shoulders in the light of a thousand phones
  const glow = L => { for (const m of L) m.fragmentShader = m.fragmentShader.replace(/gl_FragColor\s*=\s*vec4\(c,1\.\);\s*}\s*$/, `if(uPhones>.01){ float k=uPhones*(1.-min(1.,uDawn*2.+uDusk))*(.35+.65*vn2(vP.xz*1.3+3.))*(1.-smoothstep(5.,14.,D)); c+=al*vec3(.66,.80,1.)*k*(max(dot(N,normalize(vec3(.25*sin(vP.x*3.),.10,-1.))),0.)*.34+max(N.y,0.)*.06)*ao*smoothstep(.5,1.4,vP.y); } gl_FragColor=vec4(c,1.); }`); return L; };
  const list = (detail, src, count, defines, o) => { const at = {}; for (const k in src) at[k] = [[], 4]; const g = inst(detail, at, 0); for (const k in src) { const b = new THREE.InstancedBufferAttribute(src[k], 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } const m = add(g, glow(personMaterials(THREE, ctx, { uniforms:un, plug:!!defines.CLOSE, defines:{ LIST:1, CODE:'iSoc.w', ...defines }, vertexShader:VS_BODY })), o); m.visible = false; return m; };
  const mClose = list(low ? 'closelow' : 'close', watch.A, watch.NC, { CLOSE:1, BOOTH:1, LOD:low ? 1 : 0, ...(low && { NOCUT:1 }) }, OR), mNear = watch.NN ? list('near', watch.B, watch.NN, { MIDDLE:1, BOOTH:1, LOD:1, NOCUT:1 }, OR + .1) : null, mPlain = list('low', watch.E, watch.NL, { LOD:2, NOCUT:1 }, OR + .2);

  // plastic cups for the nearest ones who drink
  const mCup = has('drink') ? (() => { const g = new THREE.InstancedBufferGeometry(), c = cupGeometry(THREE); g.setAttribute('position', c.position); g.setAttribute('normal', c.normal); g.setIndex(c.index); for (const k in watch.A) g.setAttribute(k, mClose.geometry.attributes[k]);
    const m = add(g, new THREE.ShaderMaterial({ uniforms:un, defines:{ LIST:1, CLOSE:1, CODE:'iSoc.w' }, side:THREE.DoubleSide, vertexShader: FIELD + DANCE_GLSL + BLOCK + CROWD + `varying vec3 vP,vN,vO; void main(){ vec2 xz; float sc; vec4 r; who(xz,sc,r); gl_Position=vec4(2.,2.,2.,1.); float code=CODE; if(sc<.01||code>-.5) return; Act a=act(xz,r,sc,code); if(a.sc<.01||(a.m>.5?a.dB:a.dA)!=${d('drink')}||(a.m>.5?a.m:1.-a.m)<.7) return; vec3 p=position,n=normal; body(p,n,vec3(9.,9.,0.),a); posture(r,p,n); place(p,n,a); vP=p; vN=n; vO=position; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: FIELD + CUP_FS }), OR + .05); m.visible = false; return m; })() : null;

  // crowd carpet: a dark sheet at chest height that closes the gaps between far figures (cut out around the player and the pit)
  { const cg = new THREE.PlaneGeometry(1, 1); cg.rotateX(-Math.PI/2); add(cg, new THREE.ShaderMaterial({ uniforms:un, vertexShader:`varying vec3 vP; uniform vec3 uCam; void main(){ vP=vec3(position.x*150.,uCam.y<4.6?1.08:1.24,position.z*143.+78.5); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: FIELD + BLOCK + `uniform vec4 uNear,uPit; uniform float uFill,uLeave; varying vec3 vP; void main(){ vec2 q=vP.xz; if(uFill<.97||uDawn>.01||uLeave>0.){ float zn=smoothstep(5.,95.,q.y), sh=min((uFill-.16*zn)/mix(.52,.83,zn),1.2); if(sh+vn2(q*.6)*.12<1.||uDawn*3.+uLeave*30.>.15+.7*vn2(q*.35)) discard; } float w=${low ? '40.' : '54.'}+max(q.y-60.,0.)*.24; float e=vn2(q*1.3)*2.5; if(blocked(q)>.5||abs(q.x)>w*.92-e||q.y>118.-e*3.||distance(q,uNear.xy)<uNear.z+1.2+e*.5||uPit.z>.05&&distance(q,uPit.xy)<uPit.z*1.12+e*.35-.3) discard;
        vec2 g=q*1.55+vec2(0.,floor(q.x*1.55)*.37),i=floor(g),f=fract(g)-.5; vec4 h=vec4(h21(i),h21(i+5.),h21(i+9.),h21(i+17.)); f+=(h.xy-.5)*.4; float hd=smoothstep(.34,.16,length(f)); float up=step(.55,h.w); vec3 N=normalize(vec3(-f.x*2.2*hd,1.,-f.y*2.2*hd)); float D=distance(vP,uCam); float far=smoothstep(35.,90.,D);
        vec3 al=mix(vec3(.018),mix(vec3(.06),vec3(.34,.21,.15),up),mix(hd,.4,far)); vec3 V=normalize(uCam-vP); vec3 c=fieldLight(vP,N,V,al,.0)*(.5+.5*hd); gl_FragColor=vec4(fieldAir(c,vP),1.); }` }), 1); }

  // long shadows of the low sun: one strip per person on the ground, multiplied into it (drawn only while the sun is up)
  const shades = [];
  { const vs = FIELD + BLOCK + NOBONES + /* glsl */`attribute vec2 aQ; varying vec2 vQ; varying float vK; void main(){ vec2 xz; float sc; vec4 r; who(xz,sc,r); vQ=aQ; vK=0.; gl_Position=vec4(2.,2.,2.,1.); if(sc<.01) return; Act a=act(xz,r,sc,0.); if(a.sc<.01) return; vec3 S=sunDir(); float hgt=mix(1.80,.95,a.sit), L=min(hgt/max(S.y,.02),20.); float far=distance(a.q,uCam.xz);
      vec2 g=a.q-SUNA*(aQ.y*L-.12)+vec2(.7071,.7071)*aQ.x*(.42+.30*aQ.y); vK=smoothstep(.62,.80,uDawn)*(.10+.90*sunVis(vec3(a.q.x,.9,a.q.y)))*smoothstep(130.,50.,far); if(vK<.02) return; gl_Position=projectionMatrix*viewMatrix*vec4(g.x,.035,g.y,1.); }`;
    const fs = `varying vec2 vQ; varying float vK; void main(){ float v=vQ.y,x=abs(vQ.x),b=.06+.42*v; float w=v<.46?.34:v<.84?.60-.12*smoothstep(.7,.84,v):.25; float a=smoothstep(w+b,w-b*.8,x); a*=1.-.45*smoothstep(.10,.0,x)*smoothstep(.46,.2,v)*(1.-v*2.); a*=smoothstep(1.,.86,v)*mix(1.,.45,v); gl_FragColor=vec4(mix(vec3(1.),vec3(.52,.57,.70),a*vK),1.); }`;
    const strip = (attrs, count, defs) => { const g = new THREE.InstancedBufferGeometry(), q = []; for (let i = 0; i < 4; i++) for (const [x, y] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]) q.push(x, (i+y)/4); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(q.length/2*3), 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(attrs[k][0]), attrs[k][1])); g.instanceCount = count;
      const m = add(g, new THREE.ShaderMaterial({ uniforms:un, defines:{ ...defs, SHADE:1 }, vertexShader:vs, fragmentShader:fs, side:THREE.DoubleSide, transparent:true, depthWrite:false, blending:THREE.CustomBlending, blendSrc:THREE.ZeroFactor, blendDst:THREE.SrcColorFactor }), 2.5); m.visible = false; shades.push(m); };
    strip({ iPos:[pos, 4], iRnd:[rnd, 4] }, n, { FAR:1 }); strip({ iOff:[off.flat(), 2] }, off.length, { NEAR:1 }); }

  // lights: wristbands, phones, light sticks on every far person (cheap points)
  { const m = n*2, p = new Float32Array(m*3), k0 = new Float32Array(m), a = new Float32Array(m*4), b = new Float32Array(m*4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const j = i*2+k; p.set(k ? [-.225,.70,.07] : [(rnd[i*4+1] > .5 ? 1 : -1)*.225,.90,.03], j*3); k0[j] = k; a.set(pos.slice(i*4, i*4+4), j*4); b.set(rnd.slice(i*4, i*4+4), j*4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.BufferAttribute(k0, 1)); g.setAttribute('iPos', new THREE.BufferAttribute(a, 4)); g.setAttribute('iRnd', new THREE.BufferAttribute(b, 4));
    const pts = mPts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms:un, defines:{ FAR:1 }, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, vertexShader: FIELD + DANCE_GLSL + BLOCK + CROWD + BANDCOL + /* glsl */`attribute float aK; uniform float uResH; varying vec3 vC; void main(){ vec2 xz; float sc; vec4 r; who(xz,sc,r); float stick=step(.955,fract(r.x*57.3)); gl_PointSize=0.; gl_Position=vec4(2.,2.,2.,1.); vC=vec3(0.); if(sc<.01||(aK<.5?uBands+stick<.01:uPhones<.01&&uMode.x>.5)) return;
        Act a=act(xz,r,sc,0.); if(a.sc<.01) return; vec3 p=position,n=vec3(0.,0.,1.); body(p,n,vec3(p.x>0.?6.:9.,p.x>0.?6.:9.,0.),a); place(p,n,a); float ph=(1.-min(1.,abs((a.m>.5?a.dB:a.dA)-${d('phone')})))*max(uPhones,.35)*(1.-.8*uDawn); if(uWalk>.001) ph*=1.-uWalk; float D=distance(p,uCam), px=uResH*projectionMatrix[1][1]*.5/D, s;
        if(aK<.5){ vec3 sc2=fract(r.y*9.)<.5?vec3(.2,1.,.25):vec3(1.,.15,.6); vC=bandCol(a.q,r)*uBands*2.6+sc2*stick*.9*(1.-uBands); vC*=1.-smoothstep(.1,.6,uDawn); s=.085*px; } else { vC=vec3(.86,.93,1.)*ph*(1.7+.7*sin(uTime*2.+r.x*40.)); s=.10*px*step(.01,ph); }
        if(s<=0.) return; float mn=1.7; vC*=mix(.55,1.,min(1.,s/mn)); gl_PointSize=max(s,mn)*1.6; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(1.-d,0.); gl_FragColor=vec4(vC*a*a*2.2,1.); }` })); pts.frustumCulled = false; pts.renderOrder = 4; pts.matrixAutoUpdate = false; group.add(pts); }

  const MODE = { gate:0, intro:1, break:0, build:2, drop:3, raw:3, drop2:3, warm:1, dawn:-1, hush:-2 }; let sec = '', first = true;
  function update(dt) { const v = uNew.uNear.value, P = S.player, M = uNew.uMode.value, fill = S.fill ?? 1, moving = S.leave > .0005;
    // arriving people walk only while the field is really filling up; standing still they are part of the crowd
    if (lastFill < 0) lastFill = fill; const rise = dt > 0 ? (fill - lastFill)/dt : 0; lastFill = fill; const fl = fill < .999 && rise > 1e-5 && rise < .05 ? 1 : 0; uNew.uFlow.value = fill >= .999 ? 0 : Math.max(0, Math.min(1, uNew.uFlow.value + (fl ? dt : -dt)*.8)); if (S.fillWalk) uNew.uFlow.value = 1;
    const hand = (moving || fill < .999 || S.dawn > .1 || S.dusk > .1) && ctx.camera.position.y < 14; uNew.uHand.value = hand ? 1 : 0; // daylight shows the simple figures, so they are kept further away
    if (hand) { if ((wt -= dt) <= 0 || !walkers.visible) { wt = .15; pickWalkers(); } } else walkers.visible = false;
    for (const m of shades) m.visible = S.dawn > .62;
    if (moving && !first) { /* the detailed grid stays where it was when the first ones left */ } else if (S.view === 'crowd') { v.x = P.x; v.y = P.z; } else if (S.view === 'drone' && ctx.camera.position.y < 16) { const c = ctx.camera, e = c.matrixWorld.elements, h = 4 + c.position.y*.5; v.x = Math.max(-50, Math.min(50, c.position.x - e[8]*h)); v.y = Math.max(8, Math.min(140, c.position.z - e[10]*h)); } // low drone passes get detailed people
    else { v.x = 0; v.y = 7 + rad*.75; }
    uNew.uSect.value.set(S.sectionBeat || 0, S.sectionLen || 64);
    if (S.section !== sec) { sec = S.section; const m = MODE[sec] ?? 1; if (m !== M.x) { M.y = M.x; M.x = m; M.z = first ? 4 : 0; } first = false; } M.z = Math.min(4, M.z + dt*2);
    // swirl angle: integrates while the pit runs, unwinds the short way when it calms down
    const p = S.pit, amt = p ? p.amt : 0; let a = uNew.uPitPh.value; if (!p || p.r < .1) a = 0; else if (amt > .5) { a += dt*amt*2.6/Math.max(1, p.r*.6)*(.75 + .5*S.kick); if (a > Math.PI) a -= Math.PI*2; } else a += -a*Math.min(1, dt*1.6); uNew.uPitPh.value = a;
    { const on = p && p.r > .05 ? pitR : 0, q = uNew.uPitN; q.value = on ? Math.min(on, q.value + dt*9) : 0; }
    deal(dt); const built = watch.update(dt), up = (m, k, names) => { m.visible = k > 0; m.geometry.instanceCount = k; for (const a of names) m.geometry.attributes[a].needsUpdate = true; };
    up(mClose, watch.seen, built ? ALL : LIVE); if (mCup) { mCup.visible = mClose.visible; mCup.geometry.instanceCount = watch.seen; } if (built) { if (mNear) up(mNear, watch.near, BASE); up(mPlain, watch.plain, BASE); } }
  var mPts; const LIVE = ['iAct','iMov'], BASE = ['iPos','iRnd','iSoc'], ALL = [...BASE, ...LIVE];
  // load 0..3: how many of the distant people keep a real body on a slow machine, the others are cards
  function setLoad(l) { const k = Math.floor(Math.min(n, Q.farMesh || n)*[1,.55,.32,.18][l]); real = k; dirty = true; mFar.geometry.instanceCount = k; mCard.geometry.instanceCount = n - k; mCard.visible = k < n; mPts.geometry.setDrawRange(0, Math.floor(n*[1,1,.7,.5][l])*2);
    if (k >= n) { const A = mFar.geometry.attributes; A.iPos.array.set(pos); A.iRnd.array.set(rnd); A.iPos.needsUpdate = A.iRnd.needsUpdate = true; } }
  return { group, update, setLoad, count:n, watch, lay };
}
