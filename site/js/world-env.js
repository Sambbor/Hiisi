// Sky, ground, forest, towers, tents, ferris wheel, flags.
import { Geo, Led, V, K, rng, LIT_UNIFORMS, NOISE, AIR, ledMaterial } from './stage-lib.js';
import { FIELD } from './world-lib.js';
import { WOODS, nearPath } from './woods-lib.js';
// haze for everything on the field that can also be seen from the forest path
const FAR_AIR = WOODS + `vec3 farAir(vec3 c, vec3 P){ c=fieldAir(c,P); if(uWalk>.001) c=mix(c,woodsFog(c,P),uWalk); return c; }\n`;
const SUNK = `float sunK(vec2 q){ return smoothstep(.86,.975,dot(normalize(q-vec2(8.,52.)),vec2(.7071,-.7071)))*smoothstep(.02,.30,uDawn); }\n`; // the forest is lower where the sun comes up

export function skyMesh(THREE, un, low) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ uniforms:un, side:THREE.BackSide, depthWrite:false, defines: low ? { LOW:1 } : {},
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: LIT_UNIFORMS + `varying vec3 vD;\n` + NOISE + AIR + WOODS + /* glsl */`
    float stars(vec3 d, float sc, float th){ vec3 a=abs(d); vec2 q=a.y>a.x&&a.y>a.z?d.xz/a.y:a.x>a.z?d.yz/a.x+3.:d.xy/a.z+7.; q*=sc; vec2 i=floor(q),f=fract(q)-.5; float h=h21(i); vec2 o=(vec2(h21(i+3.1),h21(i+8.7))-.5)*.7; float l=length(f-o); return step(th,h)*smoothstep(.07+.05*h,.0,l)*(.5+.5*sin(uTime*(.8+h*2.5)+h*60.)*.6+.2)*fract(h*77.); }
    float curtain(vec2 p, float t){ float w=sin(p.x*2.3+t*.21)*.5+sin(p.x*5.1-t*.13)*.22+vn2(vec2(p.x*3.,t*.08))*.7; return w; }
    void main(){ vec3 d=normalize(vD); float h=d.y, az=atan(d.x,-d.z); vec3 c=mix(vec3(.0045,.0075,.017),vec3(.0014,.0022,.0070),smoothstep(0.,.5,h));
      // afterglow on the northern horizon, behind and right of the stage
      float nk=1.; if(AIRON) nk=(1.-.93*uDusk)*(1.-smoothstep(.0,.35,uDawn)); // what is left of the night
      float gl=pow(max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(.75,0.,-.66))),0.),2.); c+=nk*vec3(.10,.045,.022)*gl*exp(-max(h,0.)*9.)+vec3(.007,.015,.022)*exp(-max(h,0.)*7.)*(.25+gl);
      vec3 mw=normalize(vec3(.55,.35,.45)); float band=exp(-pow(dot(d,mw)*3.2,2.)); float dust=vn3(d*7.+3.)*.6+vn3(d*17.)*.4; c+=nk*vec3(.022,.024,.040)*band*smoothstep(.25,.8,dust)*smoothstep(.05,.4,h);
      float st=stars(d,46.,.90)+stars(d,95.,.82)*.5*(.4+band); if(AIRON) st=mix(st,max(st-.42,0.)*2.4,min(1.,uDusk+uDawn*4.))*(1.-smoothstep(.10,.35,uDawn)); c+=vec3(.85,.92,1.)*st*.9*smoothstep(.02,.25,h)*(1.-.6*uEnergy*uDim);
      // aurora: hanging curtains, strongest in the calm break
      float am=(.16+1.*uBreak+.25*uAwake)*smoothstep(.06,.2,h)*nk; if(am>.01&&h>.05){ vec2 p=d.xz/(h+.22); float s=0.,s2=0.;
        for(int i=0;i<2;i++){ float fi=float(i); float w=curtain(vec2(p.x*.55+fi*2.7,0.),uTime+fi*40.); float y=p.y*.9+w*.9+1.1-fi*1.9; float ray=.25+.55*vn2(vec2(p.x*9.+w*4.+fi*9.,uTime*.30))+.45*vn2(vec2(p.x*31.+w*7.,uTime*.5)); float v=smoothstep(-.20,.12,y)*exp(-max(y,0.)*1.6)*ray*(.35+.9*vn2(vec2(p.x*.9+fi*5.,uTime*.05))); s+=v; s2+=v*smoothstep(.25,1.3,y); }
        c+=(mix(vec3(.04,.62,.26),uColB*.6,.25)*s+vec3(.42,.08,.50)*s2*1.3)*am*.24; }
      // stage light and fire staining the sky
      vec3 sd=normalize(vec3(-uCam.x,30.,-uCam.z-6.)); float a=pow(max(dot(d,sd),0.),3.); c+=(uColA*.5+uColB*.5)*a*.016*uEnergy*(.5+uKick)*uDim+vec3(1.,.36,.08)*a*uFire*.09+vec3(1.)*uStrobe*a*.10+uFlash*(.018+.04*max(h,0.));
      if(AIRON){ c+=skyGrad(d); vec3 S=sunDir(); float hs=dot(normalize(d.xz+1e-5),uDusk>uDawn?DUSKA:SUNA)*.5+.5, lit=max(uDusk*uDusk,smoothstep(.10,.55,uDawn)), u=smoothstep(.5,1.,uDawn);
        // thin streaks of high cloud, lit from below on the side of the sun
        if(h>.0){ vec2 p=d.xz/(h+.10); p=vec2(dot(p,vec2(.7071,.7071)),dot(p,vec2(.7071,-.7071))); p.x+=uTime*.004; float w=vn2(p*vec2(.55,.8)+3.)*1.4; float n=vn2(p*vec2(.75,3.6)+vec2(w,w*.6))*.55+vn2(p*vec2(1.9,9.)+vec2(w*2.,7.))*.30+vn2(p*vec2(5.,23.)+w*3.)*.15; float cv=smoothstep(.50,.80,n*(.72+.45*vn2(p*vec2(.33,.5)+11.)))*smoothstep(.015,.12,h)*smoothstep(.95,.35,h);
          vec3 fire=mix(vec3(.62,.13,.075),vec3(.95,.46,.20),u*.8)*(.30+.70*u+.35*exp(-h*6.)), sh=mix(vec3(.030,.040,.075),vec3(.24,.21,.25),u); vec3 cc=mix(sh,fire,smoothstep(.45,1.,hs)*(.55+.45*smoothstep(.62,.30,h)))*lit; c=mix(c,cc+c*.35,cv*.78*min(1.,uDusk+uDawn*2.)); }
        if(uDawn>.38){ float ca=clamp(dot(d,S),0.,1.), an=acos(min(ca,.9999999))*57.2958, up=smoothstep(-3.5,1.,S.y*57.3), hi=smoothstep(1.,7.,S.y*57.3); vec3 sc=mix(vec3(1.,.26,.045),vec3(1.,.55,.20),hi);
          c+=sc*(.50*exp(-an*.10)+1.0*exp(-an*.36)+1.6*exp(-an*1.3))*up*mix(.55,1.,hi)*smoothstep(-.05,.01,h); c=mix(c,sc*mix(7.,20.,hi),smoothstep(1.12,.95,an)); } }
      if(uWalk>.001) c=mix(c,woodsGlow(d),uWalk*smoothstep(.62,.02,h));
       gl_FragColor=vec4(c,1.); }` }));
  m.frustumCulled = false; m.renderOrder = 2; m.matrixAutoUpdate = false; return m;
}

export function groundMesh(THREE, un, low) {
  const g = new THREE.PlaneGeometry(900, 900, 1, 1); g.rotateX(-Math.PI/2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms:un, defines: low ? { LOW:1 } : {}, vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: FIELD + FAR_AIR + /* glsl */`varying vec3 vP; uniform vec4 uPl,uPit,uDance; uniform float uSplit,uRain;
    float ripple(vec2 q){ float s=0.; for(int k=0;k<2;k++){ vec2 g=q*(1.6+float(k)*.9)+float(k)*7.3, i=floor(g), f=fract(g)-.5; float h=h21(i), t=fract(uTime*(.9+h*.5)+h*7.); float r=length(f-(vec2(h21(i+3.),h21(i+9.))-.5)*.4); s+=sin((r-t*.42)*55.)*smoothstep(.07,.0,abs(r-t*.42))*(1.-t); } return s; }
    // what a puddle would mirror: a coarse analytic picture of the stage
    vec3 mirror(vec3 P, vec3 R){ if(R.z>-.02) return vec3(0.); float t=(P.z+4.)/-R.z; vec3 h=P+R*t; float y=h.y, x=h.x, in_=smoothstep(64.,54.,abs(x))*step(0.,y); vec3 c=vec3(0.); float lvl=(.25+.9*uEnergy)*uDim;
      c+=stageHue(vec2(x*2.5,0.))*smoothstep(26.,8.,y)*in_*(.35+.5*step(.45,fract(abs(x)*.125+.1)))*lvl; c+=mix(uColA,uColB,.5+.5*sin(y))*exp(-pow((length(vec2(x,y-27.))-18.)*.22,2.))*lvl*1.3; c+=vec3(1.,.45,.15)*uFire*exp(-pow(y-10.,2.)*.008)*in_*2.5+vec3(1.)*uStrobe*in_*exp(-y*.05); return c; }
    void main(){ vec2 q=vP.xz; float d=distance(vP,uCam); vec3 V=normalize(uCam-vP); float n1=vn2(q*.23),n2=vn2(q*1.9);
      #ifdef LOW
      float n3=.5;
      #else
      float n3=mix(vn2(q*vec2(23.,31.)),.5,smoothstep(8.,40.,d));
      #endif
      float dirt=smoothstep(.35,.65,n1*.6+n2*.4+smoothstep(60.,8.,q.y)*.25); vec3 al=mix(vec3(.022,.038,.015)*(.5+n3),vec3(.05,.038,.026)*(.6+.8*n3),dirt); float field=step(4.,q.y); al=mix(vec3(.06,.055,.05),al,step(5.,q.y));
      float path=smoothstep(1.7,1.2,abs(abs(q.x)-24.))*step(38.,q.y)+smoothstep(2.1,1.6,abs(q.y-92.))*step(abs(q.x),80.); al=mix(al,vec3(.075,.062,.045)*(.7+.6*n2),clamp(path,0.,1.)); vec3 conf=vec3(0.); float ck=0.;
      if(uDawn>.001){ // the morning after: flattened straw, mud, confetti, dew
        float k=smoothstep(.0,.25,uDawn)*field, st=vn2(vec2(q.x*2.+q.y*.7,q.y*9.-q.x*3.)+n2*2.)*.6+n3*.4; float tr=smoothstep(150.,120.,q.y)*smoothstep(82.,68.,abs(q.x)); al=mix(al,mix(vec3(.034,.058,.020),mix(vec3(.066,.074,.032),vec3(.052,.043,.028),dirt),tr)*(.55+.9*st),k);
        for(int i=0;i<2;i++){ float s=i==0?5.5:9.; vec2 g=q*s+float(i)*17., id=floor(g), f=fract(g)-.5; float h=h21(id), a=h21(id+7.)*6.28; f+=vec2(h21(id+2.)-.5,h21(id+4.)-.5)*.5; f=mat2(cos(a),sin(a),-sin(a),cos(a))*f; float den=(.035+.30*smoothstep(.45,.80,vn2(q*.17+31.)))*tr*smoothstep(130.,30.,q.y), aa=max(s*d*.0016,.02); float m=step(h,den)*smoothstep(aa,-aa,max(abs(f.x)-.20,abs(f.y)-.075-.05*h21(id+3.))); m=mix(m,h*0.+den*.10,smoothstep(12.,34.,d)); float t=h21(id+11.); vec3 cc=t<.34?vec3(.46,.25,.05):t<.6?vec3(.36):t<.8?vec3(.44,.10,.03):vec3(.05,.22,.42); conf=mix(conf,mix(cc,vec3(.40,.29,.17),smoothstep(12.,34.,d)),m); ck=max(ck,m*k); } al=mix(al,conf,ck*.85); }
      vec3 N=normalize(vec3((n2-.5)*.25+(n3-.5)*.3,1.,(vn2(q*2.1+9.)-.5)*.25)); vec3 c=fieldLight(vP,N,V,al,.2);
      al*=1.-.35*uRain; float wet=smoothstep(.52,.72,vn2(q*.31+5.)*.7+n2*.3+uRain*.17)*mix(dirt,1.,uRain*.8)*smoothstep(170.,120.,q.y); float rp=uRain*wet>.05&&d<26.?ripple(q)*uRain*smoothstep(26.,8.,d):0.; float fr=.05+.6*pow(1.-max(V.y,0.),5.); vec3 Nw=normalize(vec3((n2-.5)*.07*(1.-.6*uRain)+rp*.10,1.,(n3-.5)*.10*(1.-.6*uRain)+rp*.10)); vec3 R=reflect(-V,Nw); c+=(mirror(vP,R)+mirror(vP,normalize(R+vec3(.03,.10,0.)))+mirror(vP,normalize(R+vec3(-.03,-.05,0.))))*.33*(fr+.10*uRain*wet)*(wet*(1.3+1.1*uRain)+.10+.12*uRain);
      if(AIRON){ // open sky and the dark stage in the puddles, dew on the grass, low light combing the field
        vec3 R1=normalize(R+vec3(0.,.02,0.)); float t=R.z<-.01?(vP.z+4.)/-R.z:1e4; vec2 h=vP.xy+vec2(R1.x,R1.y)*t; float st=smoothstep(62.,57.,abs(h.x))*smoothstep(26.,15.,h.y)*step(R.z,-.01); vec3 sk=skyGrad(R1)*(1.-.8*st); if(uDawn>.5){ vec3 S=sunDir(); float g=max(dot(R1,S),0.); sk+=sunCol()*(pow(g,40.)*.5+pow(g,600.)*4.)*(1.-st); }
        c+=sk*(wet*(.10+.75*pow(1.-max(V.y,0.),4.))+.035*smoothstep(0.,.3,uDawn)*pow(1.-max(V.y,0.),3.)*(1.-wet)*(.5+n3));
        if(uDawn>.5){ float sv=sunVis(vP), sr=dot(q,vec2(.7071,.7071)), al2=dot(q,SUNA); float comb=smoothstep(.28,.72,vn2(vec2(sr*1.1,al2*.035))*.6+vn2(vec2(sr*4.3,al2*.12))*.4); c+=al*sunCol()*sv*(.06+.40*comb)*(.5+1.*n3); vec3 S=sunDir(); float dw=step(.955,h21(floor(q*26.)))*smoothstep(16.,2.,d)*pow(max(dot(-V,S),0.)*.6+.4,4.); c+=sunCol()*dw*sv*.5*(1.-ck); } }
      // pit floor: kicked-up light dirt in the stage colour; contact shadows under the player and the circle dancers
      if(uPit.z>.05){ float k=smoothstep(uPit.z*1.08,uPit.z*.75,distance(q,uPit.xy))*max(uPit.w,uSplit*.7); c+=(stageHue(q)*.9+.22)*vec3(.105,.085,.065)*(.6+.9*n2)*k*(.3+.7*uEnergy)*(.8+.5*uKick)*uDim; }
      if(uPl.w>.5){ float s=length((q-uPl.xy)*vec2(1.,1.15)); c*=1.-.72*smoothstep(.55,.08,s); } if(uPl.z>1.6) for(int i=0;i<4;i++){ float an=i==0?.85:i==1?-1.05:i==2?1.75:-1.95; vec2 e=uPl.xy+vec2(sin(an),-cos(an))*uPl.z*.70; c*=1.-.6*smoothstep(.55,.08,distance(q,e))*smoothstep(.1,.6,uDance.y); }
      c=fieldFog(c,d); if(AIRON){ c=airFog(c,vP+vec3(0.,.55*(1.-smoothstep(.25,.75,vn2(q*.045+vec2(uTime*.03,0.)))),0.)); } if(uWalk>.001) c=mix(c,woodsFog(c,vP),uWalk); gl_FragColor=vec4(c,1.); }` }));
  m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 1.5; return m;
}

// spruces: instanced jagged cones + two far silhouette rings + thin mist
export function forest(THREE, un, tier) {
  const group = new THREE.Group(), R = rng(5), g = new Geo(), sides = tier === 'low' ? 5 : 7, T = tier === 'low' ? 4 : 6;
  for (let t = 0; t < T; t++) { const y0 = .08 + t/T*.80, y1 = y0 + 1.75/T*.62 + .05, r0 = .215*(1-t/T*.86)*(t ? 1 : .92), pts = []; for (let i = 0; i < sides*2; i++) { const a = i/(sides*2)*Math.PI*2 + t*.7, r = r0*(i%2 ? .62 : 1+.25*R()); pts.push([Math.cos(a)*r, y0 - (i%2 ? -.02 : .025), Math.sin(a)*r]); }
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i+1)%pts.length]; g.triO(a, b, [0, Math.min(1, y1), 0], [0,1,t,0], [a[0]+b[0], .1, a[2]+b[2]]); } }
  g.rod([0,0,0],[0,.2,0],.018,[1,1,0,0],3); const geo0 = g.build(THREE), geo = new THREE.InstancedBufferGeometry(); for (const k of ['position','normal','aMat']) geo.setAttribute(k, geo0.getAttribute(k));
  const N = { low:170, mid:340, high:520 }[tier], a = []; let tries = 0; while (a.length < N*4 && tries++ < 20000) { const an = R()*Math.PI*2, r = 92 + Math.pow(R(), 1.6)*110, x = Math.cos(an)*r*1.05, z = 62 + Math.sin(an)*r*1.15; if (z > -34 && z < 172 && Math.abs(x) < 86) continue; if (z <= -34 && z > -46 && Math.abs(x) < 40) continue; if (Math.hypot(x-44, z-176) < 27 || (z > 150 && z < 178 && Math.abs(x) < 60)) continue; a.push(x, z, 11 + R()*R()*17, R()); }
  { let k = 0; for (let i = 0; i < a.length; i += 4) { const x = a[i], z = a[i+1]; if (nearPath(x, z).d < 27 || (Math.abs(x) < 14 && z > 145)) continue; for (let j = 0; j < 4; j++) a[k++] = a[i+j]; } a.length = k; } // the woods path has its own trees (path.js)
  geo.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); geo.instanceCount = a.length/4;
  const trees = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms:un, side:THREE.DoubleSide, vertexShader: FIELD + FAR_AIR + SUNK + `attribute vec4 iT,aMat; varying vec3 vC; void main(){ vec3 p=position; float sk=1.; if(uDawn>.001) sk=1.-.66*sunK(iT.xy); p.xz*=mix(1.,sk,.6); p.xz*=iT.z*(.85+.5*iT.w); p.y*=iT.z*sk; float a=iT.w*40.,c=cos(a),s=sin(a); p.xz=mat2(c,s,-s,c)*p.xz; vec3 n=normal; n.xz=mat2(c,s,-s,c)*n.xz; p.x+=sin(uTime*.7+iT.w*20.)*.02*p.y*position.y; p.xz+=iT.xy; vec3 V=normalize(uCam-p); vec3 al=mix(vec3(.05,.085,.05),vec3(.075,.10,.07),iT.w)*(.35+.9*position.y); if(aMat.x>.5) al=vec3(.06,.04,.03);
      vec3 q=p; q.z=max(p.z,0.)*.45; vec3 cc=fieldLight(vec3(p.x*.55,p.y,q.z),n,V,al*mix(1.1,.20,min(1.,uDusk+uDawn*2.)),.25); cc=fieldFog(cc,distance(p,uCam)*1.25); if(AIRON) cc=airFog(cc,p); if(uWalk>.001) cc=mix(cc,woodsFog(cc,p),uWalk); cc+=vec3(.004,.006,.012)*(1.-position.y)*(1.-uWalk); vC=cc; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }` })); trees.frustumCulled = false; group.add(trees);
  // silhouettes
  const p = [], l = []; for (const [ra, h0, hv, lay, st] of [[235,13,10,0,360],[330,20,16,1,420]]) for (let i = 0; i < st; i++) { const a0 = i/st*Math.PI*2, a1 = (i+1)/st*Math.PI*2, am = (a0+a1)/2, hill = 1+.5*Math.sin(a0*3+lay)+.35*Math.sin(a0*7+lay*2), P = (a, y) => [Math.cos(a)*ra, y, 60+Math.sin(a)*ra], hb = h0*.55*hill, ht = hb + hv*(.35+R()*.65); for (const q of [P(a0,-2),P(a1,-2),P(a1,hb),P(a0,-2),P(a1,hb),P(a0,hb),P(a0-.003,hb*.8),P(a1+.003,hb*.8),P(am,ht)]) { p.push(...q); l.push(lay + (lay < 1 && nearPath(P(am,0)[0], P(am,0)[2]).d < 70 ? 2 : 0), q[1]/30); } }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sg.setAttribute('aY', new THREE.Float32BufferAttribute(l, 2));
  const sil = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms:un, side:THREE.DoubleSide, vertexShader: LIT_UNIFORMS + SUNK + `attribute vec2 aY; varying vec2 vY; varying vec3 vP; void main(){ vY=aY; vP=position; if(aY.x>1.5){ vY.x=aY.x-2.; if(uWalk>.0) vP.y=vP.y*(1.-min(1.,uWalk*6.))-3.*min(1.,uWalk*6.); } // the near ring would stand right behind the start of the path
      if(uDawn>.001&&vP.y>0.) vP.y*=1.-.62*sunK(vP.xz); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, fragmentShader: LIT_UNIFORMS + AIR + WOODS + `varying vec2 vY; varying vec3 vP; void main(){ vec3 c=mix(vec3(.0035,.006,.010),vec3(.008,.013,.024),vY.x); float mist=exp(-max(vY.y,0.)*3.4); c+=vec3(.010,.016,.028)*mist*(1.+vY.x); float b=exp(-abs(vP.x)*.010)*step(vP.z,0.); c+=(uColA+uColB)*.010*mist*uEnergy*uDim*(.4+b)+vec3(1.,.4,.1)*uFire*.02*mist*b+uFlash*.012; if(AIRON){ vec3 v=normalize(vP-uCam); vec3 s=skyGrad(vec3(v.x,.04,v.z)); c+=s*(.13+.16*vY.x)+s*vec3(.55,.60,.66)*mist*(.45+.55*smoothstep(.1,.7,uDawn)); c=airFog(c,vP); } if(uWalk>.001) c=mix(c,woodsFog(c,vP),uWalk); gl_FragColor=vec4(c,1.); }` })); sil.frustumCulled = false; group.add(sil);
  if (tier !== 'low') { const mg = new THREE.CylinderGeometry(178, 178, 26, 48, 1, true); mg.translate(0, 9, 62); const mist = new THREE.Mesh(mg, new THREE.ShaderMaterial({ uniforms:un, side:THREE.BackSide, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, vertexShader: `varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: LIT_UNIFORMS + `varying vec2 vU; varying vec3 vP;\n` + NOISE + AIR + `void main(){ if(uWalk>.99) discard; float n=vn2(vec2(vU.x*60.+uTime*.05,vU.y*3.))*.6+vn2(vec2(vU.x*150.-uTime*.08,vU.y*6.))*.4; float a=smoothstep(1.,.25,vU.y)*smoothstep(0.,.2,vU.y)*smoothstep(.3,.8,n)*smoothstep(0.,.03,min(vU.x,1.-vU.x)); vec3 f=vec3(.020,.028,.048)+(uColA+uColB)*.016*uEnergy*uDim; if(AIRON){ vec3 v=normalize(vP-uCam); f=mix(f,skyGrad(vec3(v.x,.05,v.z))*.42,min(1.,uDusk+uDawn*2.)); } gl_FragColor=vec4(f*a*(1.-uWalk),1.); }` })); mist.frustumCulled = false; mist.renderOrder = 3; group.add(mist); }
  return group;
}

// The operator's side of the FOH desk (faces +z): three console wings with faders, keys and encoders, six screens above them. y = top of the desk, z = tower centre. Shared with the hall.
export function fohDesk(THREE, un, y, z) {
  const p = [], n = [], q = [], s = []; // q = metres on the panel, s = size + kind (0 console, 1 screen) + seed
  const quad = (x, w, y0, z0, y1, z1, kind, seed) => { const h = Math.hypot(y1-y0, z1-z0), N = [0, (z0-z1)/h, (y1-y0)/h]; for (const [i, j] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) { p.push(x+(i-.5)*w, j ? y1 : y0, j ? z1 : z0); n.push(...N); q.push(i*w, j*h); s.push(w, h, kind, seed); } };
  for (const [x, w, k] of [[-2.05,1.7,1],[0,2.2,2],[2.05,1.7,3]]) { quad(x, w, y+.02, z-2.66, y+.17, z-3.10, 0, k); quad(x, w, y-.14, z-2.66, y+.02, z-2.66, 2, k); }
  for (let i = 0; i < 6; i++) quad(-3.3+i*1.3, .80, y+.071, z-3.105, y+.546, z-3.226, 1, i); // on the monitors, leaning back towards the operator's eyes
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('aQ', new F(q, 2)); g.setAttribute('aS', new F(s, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms:un, side:THREE.DoubleSide, vertexShader:`attribute vec2 aQ; attribute vec4 aS; varying vec3 vP,vN; varying vec2 vQ; varying vec4 vS; void main(){ vP=position; vN=normal; vQ=aQ; vS=aS; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: FIELD + FAR_AIR + /* glsl */`varying vec3 vP,vN; varying vec2 vQ; varying vec4 vS;
    vec3 hueOf(vec3 c){ return c/max(max(c.r,max(c.g,c.b)),.25); }
    float bx(vec2 p, vec2 h){ vec2 d=abs(p)-h; float e=max(d.x,d.y), w=fwidth(e)+1e-4; return smoothstep(w,-w,e); } // filled box, antialiased
    void main(){ vec3 A=hueOf(uColA), B=hueOf(uColB), W=vec3(.75,.85,1.), V=normalize(uCam-vP), g=vec3(0.), al=vec3(.030,.031,.036); float D=distance(vP,uCam), fine=smoothstep(30.,9.,D), sd=floor(vS.w+.5), slow=floor(uBeat);
      if(vS.z<.5){ // console
        float y=vQ.y/vS.y; al*=.75+.5*bx(vQ-vS.xy*.5,vS.xy*.5-.012);
        if(y<.46){ float x=vQ.x/.075, i=floor(x), h=h21(vec2(i,sd)); vec2 c=vec2((fract(x)-.5)*.075,vQ.y-.035); float mv=h>.7?.5+.4*sin(uBeat*.785+i):.15+.8*fract(h*7.3); // motor faders, some of them move with the song
          al=mix(al,vec3(.004),bx(c-vec2(0.,.075),vec2(.004,.075))); g+=mix(A,B,step(.5,fract(h*3.7)))*bx(c-vec2(0.,mv*.075),vec2(.0022,mv*.075))*.55; float cap=bx(c-vec2(0.,mv*.15),vec2(.020,.011)); al=mix(al,vec3(.16),cap); g=mix(g,W*.30,cap*step(abs(c.y-mv*.15),.0022)); }
        else if(y<.80){ vec2 k=(vQ-vec2(0.,vS.y*.46))/vec2(.055,.040), i=floor(k); float h=h21(i+sd*13.), on=step(.60,h), bl=h>.90?step(.5,fract(uBeat*.5+h*9.))*(1.-uCalm)+.5*uCalm:1.; vec2 c=(fract(k)-.5)*vec2(.055,.040); float b=bx(c,vec2(.021,.014)); al=mix(al,vec3(.055),b);
          vec3 kc=h>.86?W:h>.74?B:A; g+=kc*b*on*bl*(.16+.34*bx(c,vec2(.012,.006))); g+=vec3(1.,.55,.2)*b*(1.-on)*.012; }
        else { float x=vQ.x/.11; vec2 c=vec2((fract(x)-.5)*.11,vQ.y-vS.y*.90); float r=length(c), a=atan(c.x,-c.y)/6.2832+.5, lv=h21(vec2(floor(x),sd+3.)); al=mix(al,vec3(.10),smoothstep(.023,.021,r)); g+=mix(A,W,.3)*smoothstep(.003,.001,abs(r-.029))*step(a,lv)*.8; } }
      else if(vS.z<1.5){ vec2 u=vQ/vS.xy; vec3 k=vec3(.010,.013,.020); float m=mod(sd,3.); // screens
        if(m<.5){ vec2 i=floor(u*vec2(8.,5.)), c=fract(u*vec2(8.,5.))-.5; float h=h21(i+sd*7.); vec3 t=i.y>3.5?W*.25:h<.4?A:h<.75?B:mix(A,B,.5); k+=t*bx(c,vec2(.42,.36))*(.10+.30*step(.72,h21(i+floor(uBeat*.25)))); }
        else if(m<1.5){ float x=u.x*3.+floor(uBeat/16.), pl=fract(uBeat/16.), e=.10+.30*vn2(vec2(x*9.,sd))+.10*h21(vec2(floor(u.x*90.),floor(uBeat/16.))); float w=smoothstep(.012,0.,abs(u.y-.60)-e*.55); k+=mix(B*.18,A*.55,step(u.x,pl))*w; k+=W*bx(vec2(u.x-pl,u.y-.6),vec2(.004,.34))*.9; vec2 r=vec2(fract(u.x*12.)-.5,u.y-.12); k+=mix(A,B,step(.5,fract(floor(u.x*12.)*.5)))*bx(r,vec2(.38,.05))*(.10+.5*step(floor(u.x*12.),mod(slow,16.)*.75)*step(mod(slow,16.)*.75,floor(u.x*12.)+1.)); }
        else { float r=u.y*9., i=floor(r), act=8.-mod(floor(uBeat/4.),7.)-1., on=step(abs(i-act),.1); float len=.25+.5*h21(vec2(i,sd)); k+=mix(B*.10,A*.55,on)*bx(vec2(u.x-.5,fract(r)-.5),vec2(.47,.40))*.45; k+=W*(.20+.6*on)*(bx(vec2(u.x-.17-len*.5,fract(r)-.5),vec2(len*.5,.10))+bx(vec2(u.x-.08,fract(r)-.5),vec2(.03,.12))); }
        al=vec3(.004); g=k*1.15*step(max(abs(u.x-.5)/.49,abs(u.y-.5)/.485),1.); }
      else al*=.6;
      g*=mix(.45,1.,uDim)*(1.-.6*smoothstep(.2,.8,uDawn)); vec3 mean=(A+B)*(vS.z<.5?.035:vS.z<1.5?.07:0.);
      vec3 c=fieldLight(vP,normalize(vN),V,al,.12)+mix(mean,g,fine); gl_FragColor=vec4(farAir(c,vP),1.); }` }));
  m.frustumCulled = false; m.matrixAutoUpdate = false; return m;
}

// Back of the field: food court tents [x, z, index] (half size 3.6 x 3, |x| < 9 stays open from the gate to the field) and the ferris wheel
const TENTS = (() => { const o = [], mv = { 6:[-14.6,175.5], 7:[14.4,175.5], 8:[22.8,169.5] }; for (let i = 0; i < 12; i++) { const x = -66 + i*9.4; if (x > 26 && x < 64) continue; o.push(mv[i] ? [...mv[i], i] : [x, 157 + (i%3)*4.5, i]); } return o; })();
const WHEEL = { cx:44, cy:26.5, cz:176, r:22, count:20, boardX:44, boardZ:169.5 };
// Footprints [x0, x1, z0, z1] with room for the shoulders: tents, wheel platform, the feet of its four legs
const BLOCKS = [...TENTS.map(([x, z]) => [x-4, x+4, z-3.4, z+3.4]), [35.4,52.6,170.5,181.5], ...[33,52.6].flatMap(x => [[x,x+2.4,170.3,172.1],[x,x+2.4,179.9,181.8]])];
// Pushes a walker { x, z } out of the back-area footprints, through the nearest side
export function collideBack(P) {
  if (P.z < 150) return P;
  for (let i = 0; i < BLOCKS.length; i++) { const b = BLOCKS[i]; if (P.x <= b[0] || P.x >= b[1] || P.z <= b[2] || P.z >= b[3]) continue; const l = P.x-b[0], r = b[1]-P.x, n = P.z-b[2], s = b[3]-P.z, m = Math.min(l, r, n, s); if (m === n) P.z = b[2]; else if (m === s) P.z = b[3]; else if (m === l) P.x = b[0]; else P.x = b[1]; }
  return P; }

// towers, FOH, tents, string lights, ferris wheel
export function structures(THREE, U, own, un, tier) {
  const group = new THREE.Group(), g = new Geo(), l = new Led(), R = rng(77), ST = [K.STEEL, 1, .1, 0], BK = [K.BLACK, 1, .3, 0], CL = (t, w = 0) => [K.WARM, t, R(), w];
  const mat = new THREE.ShaderMaterial({ uniforms:un, side:THREE.DoubleSide, vertexShader: `attribute vec4 aMat; varying vec3 vP,vN; varying vec4 vM; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; vM=aMat; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: FIELD + FAR_AIR + `varying vec3 vP,vN; varying vec4 vM; void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N; vec3 al=vM.x<1.5?vec3(.16,.165,.18):vM.x<4.5?vec3(.05,.052,.058):vec3(.55,.53,.50); al*=vM.y*(.8+.3*vn2(vP.xy*3.+vP.z)); vec3 c=fieldLight(vP,N,V,al,.35)+vec3(1.,.50,.17)*vM.w*(.85+.15*sin(uTime*2.+vM.z*30.))*(1.-.85*smoothstep(.1,.6,uDawn)); gl_FragColor=vec4(farAir(c,vP),1.); }` });
  // delay towers
  for (const x of [-38,38]) for (const z of [60,110]) { for (const [dx,dz] of [[-1.3,-1.3],[1.3,-1.3],[-1.3,1.3],[1.3,1.3]]) g.truss([x+dx,0,z+dz],[x+dx,13.4,z+dz],.36,.95,ST,.03); g.box([x,13.7,z],[1.7,.14,1.7],BK); g.box([x,1,z],[1.5,1,1.5],BK); g.box([x,6.5,z-1.4],[1.25,1.6,.03],BK);
    for (let i = 0; i < 9; i++) { const y = 13.2 - i*.44, zz = z + 1.9 - i*i*.012; g.box([x,y,zz],[.68,.20,.42],BK,0,.02*i,''); } // faces the back of the field
    l.line([[x-1.5,2.2,z-1.55],[x-1.5,13.4,z-1.55]],{type:2,w:.05,mix:0,seed:.2}); l.line([[x+1.5,2.2,z-1.55],[x+1.5,13.4,z-1.55]],{type:2,w:.05,mix:1,seed:.7}); l.line([[x-1.5,2.2,z+1.55],[x-1.5,13.4,z+1.55]],{type:2,w:.05,mix:1,seed:.4}); l.line([[x+1.5,2.2,z+1.55],[x+1.5,13.4,z+1.55]],{type:2,w:.05,mix:0,seed:.9}); l.line([[x-1.7,13.9,z-1.7],[x+1.7,13.9,z-1.7],[x+1.7,13.9,z+1.7],[x-1.7,13.9,z+1.7]],{type:0,w:.06,closed:true,mix:.5}); }
  // FOH: two storeys, consoles, glowing screens. The operator looks out between the front posts (no centre post) and the roof starts behind the desk, so the antlers and the sky stay in view
  { const z = 70; g.box([0,1.1,z],[5,1.1,4.6],BK); g.box([0,4.7,z],[5,.1,4.6],BK); g.box([0,7.5,z+1.85],[5.6,.12,3.35],BK,0,.04); for (const x of [-4.8,4.8]) g.truss([x,7.25,z-4.4],[x,7.25,z-1.5],.3,.9,ST,.028); for (const x of [-4.8,0,4.8]) for (const dz of [-4.4,4.4]) if (x || dz > 0) g.truss([x,2.2,z+dz],[x,7.4,z+dz],.3,.9,ST,.028);
    g.box([0,2.75,z-3.6],[4,.5,.5],BK); g.box([0,5.25,z-3.6],[4,.45,.5],BK); for (let i = 0; i < 6; i++) { g.box([-3.3+i*1.3,3.55,z-3.2],[.42,.26,.03],CL(.2,.10+R()*.12),0,.25); const x = -3.3+i*1.3, w = CL(.2,.08+R()*.1); g.box([x,6.0,z-3.2],[.42,.26,.03],BK,0,-.25); g.quad([x+.38,5.78,z-3.185],[x-.38,5.78,z-3.185],[x-.38,6.22,z-3.297],[x+.38,6.22,z-3.297],w); } // warm backs for the crowd, screens for the operator
    for (const y of [2.25,4.85,7.45]) { const f = y > 5 ? z-1.6 : z-4.7; l.line([[-5.1,y,f],[5.1,y,f],[5.1,y,z+4.7],[-5.1,y,z+4.7]],{type:0,w:.05,closed:true,mix:y > 5 ? 1 : 0,seed:.3}); }
    group.add(fohDesk(THREE, un, 5.7, z)); }
  // food court at the back: peaked tents, warm counters, bulbs between masts
  const tent = (x, z, w, d, h, warm) => { const e = 2.7, c = [[-w,e,-d],[w,e,-d],[w,e,d],[-w,e,d]].map(q => [x+q[0],q[1],z+q[2]]), top = [x,h,z]; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i+1)%4], m = V.mix(a, b, .5); g.triO(a, b, top, CL(.9, warm*.10), [m[0]-x,.4,m[2]-z]); g.quad(a, b, [b[0],b[1]-.45,b[2]], [a[0],a[1]-.45,a[2]], CL(1, warm*.28)); g.rod([a[0],0,a[2]], a, .05, ST); } g.box([x,.55,z-d+.4],[w*.92,.55,.3],CL(.35,.03)); g.box([x,1.65,z+d*.6],[w*.95,1.1,.04],CL(.5,warm*.55)); l.line([c[0],c[1]],{type:6,w:.06,s0:R()*9}); l.line([c[1],c[2],c[3],c[0]],{type:6,w:.05,s0:R()*9,gain:.8}); };
  for (const [x, z, i] of TENTS) tent(x, z, 3.6, 3, 5.2 + (i%2)*.9, .8 + R()*.5); for (let i = 0; i < 4; i++) { tent(-80, 62 + i*17, 3, 3.6, 5, .7 + R()*.4); tent(80, 62 + i*17, 3, 3.6, 5, .7 + R()*.4); }
  const masts = []; for (let i = 0; i < 9; i++) if (i !== 6) for (const z of [152.5, 168]) masts.push([-68 + i*11.5, 6.6, z]); for (const m of masts) g.rod([m[0],0,m[2]], m, .06, ST);
  const cat = (a, b, sag) => { const p = []; for (let i = 0; i <= 8; i++) { const t = i/8, q = V.mix(a, b, t); q[1] -= sag*4*t*(1-t); p.push(q); } l.line(p, { type:6, w:.075, s0:R()*9 }); }; for (let i = 0; i < 14; i++) { cat(masts[i], masts[i+2], 1.3); if (i%2 === 0) { cat(masts[i], masts[i+1], 1.6); cat(masts[i+1], masts[i+2], 1.8); } }
  // perimeter fence along the sides
  for (const s of [-1,1]) for (let i = 0; i < 40; i++) g.box([77*s, .95, 8+i*3.6],[.03,.95,1.75],[K.STEEL,.5,.2,0],0,0,'td');
  // ferris wheel supports
  const C = [WHEEL.cx, WHEEL.cy, WHEEL.cz], rr = WHEEL.r; for (const dz of [-3,3]) for (const dx of [-10,10]) { g.truss([C[0]+dx,0,C[2]+dz*1.6],[C[0],C[1],C[2]+dz*.8],.8,1.8,[K.STEEL,1.3,.1,0],.05); l.line([[C[0]+dx,0,C[2]+dz*1.6+Math.sign(dz)*.6],[C[0],C[1],C[2]+dz*.8+Math.sign(dz)*.6]],{type:8,w:.09,mix:dz > 0 ? 1 : 0,seed:.5}); }
  g.box([C[0],1,C[2]],[8,1,5],BK);
  // boarding gate: two lantern posts, bulbs between them and a warm doorway in the platform
  { const x = WHEEL.boardX, z = 170.5; for (const s of [-1,1]) { const px = x+s*2.8; g.rod([px,0,z],[px,3.05,z],.07,ST,6); g.box([px,.12,z],[.2,.12,.2],BK); g.box([px,3.3,z],[.17,.25,.17],CL(.7,1.5)); g.box([px,3.6,z],[.24,.05,.24],BK); g.box([px,3.03,z],[.22,.03,.22],BK); }
    const arch = k => Array.from({ length:9 }, (_, i) => { const t = i/4-1; return [x+t*2.8, 3.65+k*(1-t*t), z]; }); l.line(arch(-.35),{type:6,w:.13,s0:.3});
    g.box([x,.95,170.97],[1.3,.95,.03],CL(.5,.24)); for (const s of [-1,1]) l.line([[x+s*1.4,.05,170.92],[x+s*1.4,1.98,170.92]],{type:6,w:.05,s0:.2}); }
  const add = (geo, m, par = group, o = 0) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; q.renderOrder = o; par.add(q); return q; }, led = ledMaterial(THREE, U, own.u);
  add(g.build(THREE), mat); add(l.build(THREE), led, group, 4);
  const wheel = new THREE.Group(); wheel.position.set(...C); group.add(wheel); const wg = new Geo(), wl = new Led(), n = WHEEL.count;
  for (const z of [-1.1,1.1]) { const P = (r, a) => [Math.cos(a)*r, Math.sin(a)*r, z]; for (const r of [rr, rr*.86, rr*.42]) { const c = []; for (let i = 0; i < n*3; i++) { const a = i/(n*3)*Math.PI*2, b = (i+1)/(n*3)*Math.PI*2; wg.rod(P(r,a), P(r,b), .07, ST); c.push(P(r+.05,a)); } wl.line(c, { type:8, w:r === rr ? .16 : .1, mix:r === rr ? 0 : 1, seed:r/40, closed:true, gain:1.2 }); }
    for (let i = 0; i < n; i++) { const a = i/n*Math.PI*2; wg.rod(P(1,a), P(rr,a), .06, ST); wl.line([0,.25,.5,.75,1].map(t => P(1+t*(rr-1), a + .12*Math.sin(t*3.14)*(z > 0 ? 1 : -1))), { type:8, w:.09, mix:i%2, seed:(i%5)/5, gain:.95 }); const b = a + Math.PI/n; wl.line([P(rr*.86,a), P(rr,b), P(rr*.86,a+Math.PI*2/n)], { type:8, w:.06, mix:.5, seed:.8 }); } }
  wl.line(Array.from({ length:12 }, (_, i) => [Math.cos(i*.5236)*1.6, Math.sin(i*.5236)*1.6, 1.4]), { type:8, w:.2, closed:true, gain:1.3 });
  add(wg.build(THREE), mat, wheel); add(wl.build(THREE), led, wheel, 4);
  // cabins stay upright: instanced, placed from the wheel angle in the shader. aMat.y = 1 normal cabin, 2 the open gondola that replaces it while the player sits in it:
  // no roof, everything well below the eye, hung SEAT_Z towards the stage so that rim, spokes and lights stay behind the rider
  const cg = new Geo(); cg.box([0,-1.5,0],[.85,.55,.75],[0,1,0,0]); cg.box([0,-.28,0],[.95,.09,.85],[1,1,0,0]); for (const x of [-.8,.8]) cg.rod([x,-1,0],[x*.2,.0,0],.04,[0,1,0,0]);
  { const M = [-1,2,0,0]; cg.box([0,-1.6,0],[.85,.05,.75],M); cg.box([0,-1.28,-.72],[.85,.30,.03],M); for (const x of [-.85,.85]) { cg.box([x,-1.28,0],[.03,.30,.75],M); cg.rod([x,-1,.7],[x*.5,-.02,.82],.03,M); } cg.box([0,-1.12,.5],[.8,.06,.25],M); cg.box([0,-.98,0.72],[.85,.18,.03],M); cg.rod([-.85,-.86,-.55],[.85,-.86,-.55],.028,M,8); }
  const c0 = cg.build(THREE), cab = new THREE.InstancedBufferGeometry(); for (const k of ['position','normal','aMat']) cab.setAttribute(k, c0.getAttribute(k)); cab.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(n).map((_, i) => i/n*Math.PI*2), 1)); cab.instanceCount = n; const uW = { value:0 }, uRide = { value:-1 }, SEAT_Z = -1.95;
  add(cab, new THREE.ShaderMaterial({ uniforms:{ ...un, uW, uRide }, vertexShader: `attribute float iA; attribute vec4 aMat; uniform float uW,uRide; varying vec3 vP,vN; varying vec2 vM; void main(){ float mine=step(abs(floor(iA*${(n/(Math.PI*2)).toFixed(6)}+.5)-uRide),.5); vP=vN=vec3(0.); vM=vec2(0.); if(abs(aMat.y-1.-mine)>.5){ gl_Position=vec4(2.,2.,2.,1.); return; } float a=iA+uW; vec3 p=position+vec3(0.,0.,mine*${SEAT_Z.toFixed(2)})+vec3(cos(a)*${rr.toFixed(1)}+${C[0].toFixed(1)},sin(a)*${rr.toFixed(1)}+${C[1].toFixed(1)},${C[2].toFixed(1)}); vP=p; vN=normal; vM=vec2(aMat.x,iA); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: FIELD + FAR_AIR + `varying vec3 vP,vN; varying vec2 vM; void main(){ float k=step(.5,fract(vM.y*1.5915+.25)); vec3 c=fieldLight(vP,normalize(vN),normalize(uCam-vP),vec3(.5),.3)*.6+mix(uColA,uColB,k)*max(.25+vM.x*.9,.02)*(1.-.9*smoothstep(.1,.6,uDawn))+vec3(1.,.6,.25)*.10*(1.-smoothstep(.1,.6,uDawn)); if(vM.x<-.5) c*=.16; if(AIRON||uWalk>.001) c=farAir(c,vP); gl_FragColor=vec4(c,1.); }` }));
  const STEP = Math.PI*2/n, ride = { ...WHEEL, seatZ:SEAT_Z, // seatZ: the rider's gondola hangs this far from cz
    get angle() { return wheel.rotation.z; },
    cabinPos(idx, out) { const a = idx*STEP + wheel.rotation.z; out.x = C[0] + Math.cos(a)*rr; out.y = C[1] + Math.sin(a)*rr - .85; out.z = C[2]; return out; },
    bottomCabin() { return ((Math.round((-Math.PI/2 - wheel.rotation.z)/STEP) % n) + n) % n; },
    setRideCabin(idx) { uRide.value = idx; } };
  return { group, wheel:ride, update(dt) { wheel.rotation.z -= dt*.055; uW.value = wheel.rotation.z; } };
}

// waving flags on poles above the crowd
export function flags(THREE, un, atlas) {
  const R = rng(31), nx = 14, ny = 6, p = [], u = [], f = []; const push = (x, y, z, a, b, k) => { p.push(x, y, z); u.push(a, b); f.push(k); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (const [a, b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) push((i+a)/nx, (j+b)/ny, 0, (i+a)/nx, (j+b)/ny, 1);
  for (let k = 0; k < 3; k++) { const t = k*2.094, t2 = (k+1)*2.094, r = .022, A = [Math.cos(t)*r, Math.sin(t)*r], B = [Math.cos(t2)*r, Math.sin(t2)*r]; for (const [q, y] of [[A,0],[B,0],[B,1],[A,0],[B,1],[A,1]]) push(q[0], y, q[1], 0, y, 0); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 1));
  // [x, z, type]: kept to the sides near the stage so that the centre sight line stays open
  const L = [[-20,14,0],[21,17,1],[-24,28,2],[25,31,5],[-26,16,9],[29,14,0],[-36,24,4],[38,27,8],[-46,40,1],[49,38,2],[-13,47,3],[14.5,52,0],[-29,52,6],[30.5,48,1],[-55,58,10],[57,60,7],[-9.5,88,1],[10,83,9],[-20,72,0],[21,76,2],[-46,82,8],[47,86,4],[-31,100,11],[32,104,0],[-14,112,5],[13,118,1],[-52,118,3],[55,122,10],[0,133,0],[-27,138,2],[28,136,6]];
  const a = [], b = []; for (const [x, z, t] of L) { a.push(x, z, 4.6 + R()*1.7, t); b.push(R(), 2.5 + R()*1.1, R(), R()); } g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.instanceCount = L.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms:{ ...un, tA:{ value:atlas } }, side:THREE.DoubleSide, vertexShader: FIELD + `attribute float aF; attribute vec4 iA,iB; varying vec3 vP; varying vec3 vU; varying float vF,vS; uniform float uFill,uLeave; void main(){ float gone=0., foot=1.35; // carried home, or planted in the ground and left behind
      if(uFill<.999||uLeave>.0||uDawn>.01){ if(iB.x*.35+.6*smoothstep(5.,95.,iA.y)>uFill) gone=1.; float off=iB.z<.62?max(uLeave-.04-iB.z*.75,0.)*130.:0.; if(off>47.) gone=1.; vP.z=off; foot=iB.z<.62?1.35:1.35*(1.-smoothstep(.2,.35,uDawn)); if(gone>.5){ gl_Position=vec4(2.,2.,2.,1.); return; } } else vP.z=0.; float away=vP.z; float W=iB.y,H=W*.62,t=uTime*(3.2+iB.x)+iB.z*20.; vec3 p; float sway=.10*sin(uTime*.9+iB.x*9.)+.10*sin(uBeat*1.5708+iB.z*6.)*uEnergy, sw2=.08*sin(uTime*.7+iB.w*8.); float dir=iB.w<.5?-1.:1.; vS=0.;
      if(aF>.5){ float x=position.x; float w=sin(x*5.5-t*1.6+position.y*1.1)*.17*x+sin(x*11.-t*2.7)*.05*x; vS=cos(x*5.5-t*1.6+position.y*1.1)*x; p=vec3(x*W*dir*(.96-.05*x),iA.z-H+position.y*H-x*x*.18*W*.35+sin(x*4.-t)*.05*x,w*W*.6+x*.25*W*sin(uTime*.5+iB.x*5.)); } else p=vec3(position.x,foot+position.y*(iA.z-foot),position.z);
      p.x+=sway*(p.y-1.2); p.z+=sw2*(p.y-1.2); p+=vec3(iA.x,.1*abs(sin(uBeat*3.14159))*uEnergy,iA.y+away); vP=p; vU=vec3(dir<0.?1.-uv.x:uv.x,uv.y,iA.w); vF=aF; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: FIELD + `varying vec3 vP; varying vec3 vU; varying float vF,vS; uniform sampler2D tA; vec2 cel(float i, vec2 p){ return texture2D(tA,vec2((i+clamp(p.x,.01,.99))*.25,clamp(p.y,.01,.99))).rg*step(abs(p.x-.5),.5)*step(abs(p.y-.5),.5); }
      vec3 tri(float t, vec3 a, vec3 b, vec3 c){ return t<.3333?a:t<.6667?b:c; }
      void main(){ vec2 u=vU.xy; float t=floor(vU.z+.5); vec3 c=vec3(.12); vec3 W=vec3(.8),B=vec3(.03),Rr=vec3(.62,.03,.04),Bl=vec3(.02,.07,.38),Ye=vec3(.8,.5,.03),G=vec3(.02,.30,.10); float glow=0.;
        if(vF<.5) c=vec3(.10); else if(t<.5){ float e=cel(3.,(u-.5)*vec2(1.7,1.08)+.5).x; glow=e; c=mix(vec3(.035),uColA+.12,e); c=mix(c,uColA*.8,step(.93,abs(u.y-.5)*2.)); } else if(t<1.5) c=(abs(u.x-.361)<.083||abs(u.y-.5)<.136)?Bl:W; else if(t<2.5) c=tri(u.y,Bl*1.2,W,Rr); else if(t<3.5) c=tri(u.y,Ye,Rr,B); else if(t<4.5) c=tri(u.x,Bl,W,Rr); else if(t<5.5) c=tri(u.x,B,Ye,Rr); else if(t<6.5) c=tri(u.x,G,W,Rr); else if(t<7.5) c=tri(u.x,G,W,vec3(.75,.24,.03)); else if(t<8.5) c=tri(u.y,W,B,vec3(.02,.22,.55)); else if(t<9.5) c=(abs(u.x-.36)<.06||abs(u.y-.5)<.10)?Ye:vec3(.02,.14,.38);
        else if(t<10.5){ c=mix(vec3(.45,.03,.25),vec3(.02,.35,.42),step(.5,fract((u.x+abs(u.y-.5))*2.5))); } else { float x=u.x*5.6-.3; float k=floor(x); float L=k<.5?0.:k<2.5?1.:k<3.5?2.:1.; vec2 q=vec2(fract(x),(u.y-.5)*1.25+.5); float e=(k>=0.&&k<5.)?cel(L,q).x:0.; glow=e; c=mix(vec3(.03),W,e); }
        vec3 N=normalize(vec3(-vS*.75,.15,1.)),V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N; vec3 l=fieldLight(vP,N,V,c,.15); vec3 N2=-N; vec3 l2=fieldLight(vP,N2,V,c,0.); float sh=.75+.35*vS; c=(l+l2*.45)*1.1*sh+c*glow*.18; gl_FragColor=vec4(fieldAir(c,vP),1.); }` }));
  m.frustumCulled = false; m.renderOrder = .5; m.matrixAutoUpdate = false; return m;
}
