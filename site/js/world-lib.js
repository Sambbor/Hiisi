// Field lighting: everything in front of the stage is lit from the stage (z<0) plus fire, strobe, fireworks and roaming light pools.
import { LIT_UNIFORMS, NOISE, AIR } from './stage-lib.js';
export const FIELD = LIT_UNIFORMS + 'uniform float uPhones,uBands,uHands;\n' + NOISE + AIR + /* glsl */`
// moving pools of beam light on the crowd (seen best from booth and drone)
vec3 pools(vec2 q){ float e=uEnergy*DIM; vec2 a=q*vec2(.055,.04); float n1=vn2(a+vec2(sin(uTime*.31)*2.2,uTime*.22)); float n2=vn2(a*1.35+vec2(-uTime*.26,cos(uTime*.23)*2.)+11.); return uColA*smoothstep(.45,.8,n1)*e*1.9+uColB*smoothstep(.48,.82,n2)*e*1.7; }
vec3 stageHue(vec2 q){ float k=.5+.5*sin(abs(q.x)*.075-q.y*.03+floor(uBeat/4.)*1.7); return mix(uColA,uColB,smoothstep(.15,.85,k)); }
vec3 fieldLight(vec3 P, vec3 N, vec3 V, vec3 alb, float rimK){
  float z=max(P.z,0.), fall=1./(1.+z*z*.00045), fy=.8+.2*sin(uTime*19.)*sin(uTime*7.3);
  vec3 Ls=normalize(vec3(-P.x*.55,13.,-z-3.)), hue=stageHue(P.xz); float lvl=(.16+.8*uEnergy)*(.65+.7*uKick)*DIM;
  float d=max(dot(N,Ls)*.97+.03,0.), top=max(N.y*.85+.15,0.);
  vec3 E=vec3(.006,.008,.015)*(.6+.4*N.y);
  E+=hue*d*fall*lvl*1.0+pools(P.xz)*(top*.42+d*.9);
  E+=vec3(1.,.40,.10)*uFire*fy*d*(1.7/(1.+z*z*.0011));
  E+=vec3(.9,.95,1.)*uStrobe*d*(.10+.75*fall);
  E+=uFlash*(max(N.y*.7+.3,0.)*.5+d*.35);
  E+=vec3(.75,.85,1.)*uPhones*.05*top;
  vec3 c=alb*E; float NV=max(dot(N,V),0.), back=max(dot(-V,Ls),0.); float fr=pow(1.-NV,3.4)*rimK*(.05+1.25*back*back);
  c+=fr*(hue*fall*lvl*1.25+mix(uColB,vec3(.4,.6,1.),.4)*.05+vec3(1.,.42,.1)*uFire*fy*fall*1.6+vec3(1.)*uStrobe*fall*1.2+uFlash*.35);
  if(AIRON) c+=airLight(P,N,V,alb,rimK);
  return c; }
vec3 fieldFog(vec3 c, float d){ vec3 f=vec3(.0045,.007,.014)+(uColA*.5+uColB)*.010*uEnergy*DIM+uFlash*.02+vec3(1.,.4,.1)*uFire*.008; return mix(c,f,(1.-exp(-d*d*.000022))*max(0.,1.-uDusk-uDawn*2.)); }
// fog with a direction: night haze, dusk and dawn air. In the woods add woodsFog on top (woods-lib.js)
vec3 fieldAir(vec3 c, vec3 P){ c=fieldFog(c,distance(P,uCam)); if(AIRON) c=airFog(c,P); return c; }
`;
