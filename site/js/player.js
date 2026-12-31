// First-person walking, looking, jumping, own arms, sound desk (FOH) view and drone camera.
import { nearPath, pathAt } from './woods-lib.js'; import { WALK_M_PER_BEAT, JOG_M_PER_BEAT } from './dances.js'; import { collideBack } from './world-env.js';
export function createPlayer(THREE, ctx, canvas, stickEl) {
  const { camera, S, U, scene } = ctx, keys = new Set();
  const P = { yaw:0, pitch:.25, x:0, z:47, y:0, vy:0, hands:false, phone:false, third:false, thirdK:0, ride:false, dancing:false, pushX:0, pushZ:0, faceYaw:0, walking:false, walkPhase:0, flag:0, up:0, upT:false, moved:false, onJump:null, dragging:false, wheel:false, nearWheel:false, wheelAlt:0 };
  let bobK=0; const np={}, np2={};
  // FOH: the operator stands behind the lighting desk, input moves the target and the camera glides after it
  const FOH = { yaw:0, pitch:.12, yawMax:1.15, pitchMin:-.35, pitchMax:.95 }, foh = { yaw:0, pitch:.12, cy:0, cp:.12, idle:0, sky:0 };
  const fohAim = (y,p) => { foh.yaw=Math.max(-FOH.yawMax,Math.min(FOH.yawMax,y)); foh.pitch=Math.max(FOH.pitchMin,Math.min(FOH.pitchMax,p)); foh.idle=0; };
  P.resetFoh = (snap=false) => { fohAim(FOH.yaw,FOH.pitch); if(snap){ foh.cy=foh.yaw; foh.cp=foh.pitch; foh.sky=0; } };
  let camYaw=.55, camPitch=.16, vx=0, vz=0, rideK=0, wasThird=false;
  let fsw=0, lastYaw=0, still=0, lastPitch=0;
  let mvx=0, mvy=0, stick=null, look=null, hold=0, shake=0, lx=0, ly=0;

  // --- input
  function turn(dx,dy,k){ if(S.view==='crowd'&&P.third){ if(P.dancing){ camYaw-=dx*k; } else P.yaw-=dx*k; camPitch=Math.max(-.12,Math.min(1.1,camPitch+dy*k)); P.moved=true; return; }
    if(S.view==='foh'){ fohAim(foh.yaw-dx*k,foh.pitch-dy*k); return; } P.yaw-=dx*k; P.pitch=Math.max(-1.1,Math.min(1.35,P.pitch-dy*k)); P.moved=true; }
  canvas.addEventListener('pointerdown',e=>{ if(S.view==='drone')return;
    if(e.pointerType==='mouse'){ P.dragging=true; lx=e.clientX; ly=e.clientY;
      if(S.view==='crowd'&&!P.dancing&&!document.pointerLockElement) try{ canvas.requestPointerLock?.()?.catch?.(()=>{}); }catch{} return; }
    canvas.setPointerCapture?.(e.pointerId);
    if(S.view==='crowd' && !P.dancing && !P.wheel && e.clientX<innerWidth*.45 && !stick){ stick={id:e.pointerId,x:e.clientX,y:e.clientY}; stickEl.hidden=false; stickEl.style.left=e.clientX+'px'; stickEl.style.top=e.clientY+'px'; }
    else if(!look) look={id:e.pointerId,x:e.clientX,y:e.clientY}; });
  addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'){ if(S.view==='drone')return;
      if(document.pointerLockElement) turn(e.movementX,e.movementY,.0022); else if(P.dragging){ turn(e.clientX-lx,e.clientY-ly,.004); lx=e.clientX; ly=e.clientY; } return; }
    if(stick?.id===e.pointerId){ let dx=e.clientX-stick.x, dy=e.clientY-stick.y; const l=Math.hypot(dx,dy)||1, m=Math.min(1,l/50); mvx=dx/l*m; mvy=dy/l*m;
      stickEl.firstElementChild.style.transform=`translate(${mvx*42}px,${mvy*42}px)`; }
    if(look?.id===e.pointerId){ turn(e.clientX-look.x,e.clientY-look.y,.0055); look.x=e.clientX; look.y=e.clientY; } });
  const end=e=>{ if(e.pointerType==='mouse')P.dragging=false; if(stick?.id===e.pointerId){ stick=null; mvx=mvy=0; stickEl.hidden=true; stickEl.firstElementChild.style.transform=''; } if(look?.id===e.pointerId)look=null; };
  addEventListener('pointerup',end); addEventListener('pointercancel',end);
  addEventListener('blur',()=>keys.clear());
  P.key=(code,down)=>{ down?keys.add(code):keys.delete(code); };
  P.shove=(x,z)=>{ if(P.wheel)return; vx+=x; vz+=z; shake=1.6; };
  P.startDance=()=>{ P.exitWheel(); wasThird=P.third; P.third=true; P.dancing=true; P.ride=false; camYaw=.5; camPitch=.10; keys.clear(); mvx=mvy=0; stick=null; stickEl.hidden=true; if(document.pointerLockElement)document.exitPointerLock(); };
  P.stopDance=()=>{ P.dancing=false; P.third=wasThird; };
  P.jump=()=>{ if(P.y<=.02&&!P.dancing&&!P.ride&&!P.wheel){ P.vy=2.55; P.onJump?.(); } };

  // --- ferris wheel. P.x, P.z wait at the exit spot during the ride; only the camera and S.player go up
  const EXIT_BACK=2, EYE=.65, EASE=.6, seat={x:0,y:0,z:0}, from={x:0,y:0,z:0,yaw:0,pitch:0}; let w=null, cab=-1, board=1, openBack=false;
  const leaveWheel=()=>{ P.wheel=false; P.wheelAlt=0; cab=-1; w?.setRideCabin(-1); };
  P.setWheel=v=>{ if(P.wheel)P.exitWheel(); w=v||null; };
  P.enterWheel=()=>{ if(!w||S.hall||S.view!=='crowd'||P.wheel||P.dancing)return false;
    from.x=camera.position.x; from.y=camera.position.y; from.z=camera.position.z; from.yaw=P.yaw; from.pitch=P.pitch; board=0;
    cab=w.bottomCabin(); w.setRideCabin(cab); P.wheel=true; P.nearWheel=false; P.wheelAlt=0; P.ride=P.third=P.hands=P.phone=false; P.flag=0; P.thirdK=0;
    P.x=w.boardX; P.z=w.boardZ-EXIT_BACK; P.y=P.vy=0; vx=vz=0; mvx=mvy=0; stick=null; stickEl.hidden=true; shake=0; rideK=0; bobK=0; raise=0; P.walking=false; P.yaw=.35; P.pitch=-.05; return true; };
  P.exitWheel=()=>{ if(!P.wheel)return false; leaveWheel(); P.x=w.boardX; P.z=w.boardZ-EXIT_BACK; P.y=P.vy=0; vx=vz=0; P.yaw=P.faceYaw=.25; P.pitch=.12; return true; };
  P.toggleWheel=()=>P.wheel?P.exitWheel():P.nearWheel?P.enterWheel():false;
  // the evening, a blackout or a change of venue may move the player during a ride: then the ride is over
  function checkWheel(){ if(P.wheel){ if(P.x!==w.boardX||P.z!==w.boardZ-EXIT_BACK)leaveWheel(); else if(S.hall)P.exitWheel(); else w.setRideCabin(S.view==='crowd'?cab:-1); }
    P.nearWheel=!!w&&!S.hall&&S.view==='crowd'&&!P.dancing&&!P.ride&&!P.wheel&&Math.hypot(P.x-w.boardX,P.z-w.boardZ)<11.5; if(!P.wheel||S.view!=='crowd')P.wheelAlt=0; }
  function rideWheel(dt){ // sets the camera; the arrows and dragging look around, walking keys do nothing
    P.third=P.ride=P.hands=P.phone=false; P.flag=0; P.thirdK=0; P.walking=false; P.faceYaw=P.yaw; P.y=P.vy=0;
    if(keys.has('ArrowLeft'))P.yaw+=dt*1.7; if(keys.has('ArrowRight'))P.yaw-=dt*1.7; if(keys.has('ArrowUp'))P.pitch=Math.min(1.35,P.pitch+dt*1.1); if(keys.has('ArrowDown'))P.pitch=Math.max(-1.1,P.pitch-dt*1.1);
    w.cabinPos(cab,seat); board=Math.min(1,board+dt/EASE); const e=board*board*(3-2*board), sw=Math.sin(S.time*.9)*.012, k=S.calm?0:S.kick*S.energy*.005, lowY=w.cy-w.r-.85;
    P.wheelAlt=e*Math.max(0,Math.min(1,(seat.y-lowY)/(2*w.r)));
    const x=seat.x+sw, y=seat.y+EYE-k, z=seat.z+(w.seatZ||0); let dy=from.yaw-P.yaw; dy=Math.atan2(Math.sin(dy),Math.cos(dy));
    camera.position.set(from.x+(x-from.x)*e,from.y+(y-from.y)*e+Math.sin(board*Math.PI)*.5,from.z+(z-from.z)*e); // a small arc over the platform edge
    camera.rotation.set(P.pitch+(from.pitch-P.pitch)*(1-e)+k*.35,P.yaw+dy*(1-e),sw*e);
    S.third=0; S.player.x=camera.position.x; S.player.y=camera.position.y; S.player.z=camera.position.z; }
  // field limits. The evening adds the forest path; the back of the field opens once the player has come in through the gate
  function confine(){ const back=!S.hall&&!P.walkArea; if(!P.walkArea||P.z>184)openBack=false; else if(S.walk<.2)openBack=true;
    if(P.walkArea&&openBack){ collideBack(P); // fence and gate stones stand at z = 184, the way out narrows to the path
      if(P.z>182.4){ const g=2.4+(184-P.z)*.5; if(Math.abs(P.x)>g+.6)P.z=182.4; else P.x=Math.max(-g,Math.min(g,P.x)); }
      P.x=Math.max(-72,Math.min(72,P.x)); P.z=Math.max(9.5,P.z); }
    else if(P.walkArea&&P.z>145){ // forest path, gate and avenue
      if(P.z>184){ nearPath(P.x,P.z,np); const lim=2.4; if(np.d>lim){ const k=lim/np.d; P.x=np.x+(P.x-np.x)*k; P.z=np.z+(P.z-np.z)*k; } if(np.s<1.5){ const a=pathAt(1.5,0,np2); P.x+=(a.x-P.x)*.3; P.z+=(a.z-P.z)*.3; } }
      else if(P.z>150){ const w=2.4+Math.min(1,(184-P.z)/7)*5.8; if(Math.abs(P.x)>w){ if(P.z<151.5&&Math.abs(P.x)>w+.6){ P.z=150; P.x=Math.max(-72,Math.min(72,P.x)); } else P.x=Math.sign(P.x)*w; } } else P.x=Math.max(-72,Math.min(72,P.x)); }
    else { if(back)collideBack(P); const mx=S.hall?62:72; P.x=Math.max(-mx,Math.min(mx,P.x)); P.z=Math.max(9.5,Math.min(back?186:P.walkArea?150:145,P.z)); } }

  // --- own arms, lit by the stage
  const arms=new THREE.Group(); camera.add(arms); scene.add(camera);
  const mat=new THREE.ShaderMaterial({ uniforms:{ uColA:U.uColA,uColB:U.uColB,uFire:U.uFire,uStrobe:U.uStrobe,uFlash:U.uFlash,uKick:U.uKick,uBeat:U.uBeat,base:{value:new THREE.Vector3(.42,.27,.2)},glow:{value:0}, fist:{value:0} },
    vertexShader:`varying vec3 n,p; varying float b; attribute float band; uniform float fist; void main(){ n=normalize(normalMatrix*normal); vec3 q=position; float c=max(q.y-.10,0.)*fist; q.y-=c*.72; q.z+=c*.75-step(.0001,c)*.0; vec4 m=modelViewMatrix*vec4(q,1.); p=m.xyz; b=band; gl_Position=projectionMatrix*m; }`,
    fragmentShader:`varying vec3 n,p; varying float b; uniform vec3 uColA,uColB,uFlash,base; uniform float uFire,uStrobe,uKick,uBeat,glow;
      void main(){ vec3 N=normalize(n),V=normalize(-p); float front=max(0.,dot(N,normalize(vec3(-.25,.35,-1.)))), side=max(0.,dot(N,normalize(vec3(.8,.3,-.35)))), rim=pow(1.-max(0.,dot(N,V)),2.2);
        vec3 L=uColA*(front*.5+rim*.9)*(.5+.6*uKick)+uColB*(side*.35+rim*.45)*(.6+.4*uKick)+vec3(1.,.42,.12)*uFire*(front+rim)*1.1+uStrobe*(front+rim)*1.4+uFlash*.35*(front+.3);
        vec3 c=base*(L+vec3(.012,.016,.028)); if(b>.5){ c=mix(uColA,uColB,.5+.5*sin(uBeat*3.1416))*(.35+2.2*uKick); } gl_FragColor=vec4(c+glow,1.); }` });
  function armGeo(){ // forearm, palm and fingers along +Y
    const parts=[]; const add=(g,x,y,z,rx=0,rz=0,band=0)=>{ g.rotateX(rx); g.rotateZ(rz); g.translate(x,y,z); const q=g.toNonIndexed(); q.setAttribute('band',new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(band),1)); parts.push(q); };
    const pts=[[.056,-.75],[.053,-.4],[.05,-.3],[.046,-.16],[.036,-.06],[.03,0],[.031,.03]].map(a=>new THREE.Vector2(a[0],a[1]));
    add(new THREE.LatheGeometry(pts,14),0,0,0); add(new THREE.CylinderGeometry(.0365,.0385,.03,18,1,true),0,-.045,0,0,0,1);
    const palm=new THREE.SphereGeometry(.045,14,10); palm.scale(1,1.12,.48); add(palm,0,.07,0);
    [[-.032,.125,.05,.10],[-.011,.137,.058,.03],[.011,.135,.055,-.03],[.031,.122,.045,-.11]].forEach(([x,y,l,r])=>add(new THREE.CapsuleGeometry(.0098,l,4,8),x,y,-.004,-.12,r));
    add(new THREE.CapsuleGeometry(.0115,.045,4,8),-.055,.075,-.004,0,.75);
    let n=0; parts.forEach(g=>n+=g.attributes.position.count); const G=new THREE.BufferGeometry();
    for(const [k,s] of [['position',3],['normal',3],['band',1]]){ const a=new Float32Array(n*s); let o=0; parts.forEach(g=>{ a.set(g.attributes[k].array,o); o+=g.attributes[k].array.length; }); G.setAttribute(k,new THREE.BufferAttribute(a,s)); } return G; }
  const g=armGeo(), R=new THREE.Mesh(g,mat), L=new THREE.Mesh(g,mat); L.scale.x=-1; mat.side=THREE.DoubleSide; R.frustumCulled=L.frustumCulled=false; arms.add(R,L);
  const phone=new THREE.Group(); const body=new THREE.Mesh(new THREE.BoxGeometry(.074,.15,.009),new THREE.MeshBasicMaterial({color:0x050506}));
  const scr=new THREE.Mesh(new THREE.PlaneGeometry(.066,.138),new THREE.ShaderMaterial({uniforms:{uColA:U.uColA,uColB:U.uColB,uKick:U.uKick,uBeat:U.uBeat},vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform vec3 uColA,uColB;uniform float uKick,uBeat;void main(){vec2 p=(v-vec2(.5,.45))*vec2(1.,2.);float d=length(p);vec3 c=mix(uColA,uColB,v.y)*(.10+.5*smoothstep(.5,.0,abs(d-.35))*(.4+uKick));c+=step(length((v-vec2(.5,.07))*vec2(1.,2.)),.06)*vec3(.9,.05,.05);gl_FragColor=vec4(c,1.);}`}));
  scr.position.z=.0052; phone.add(body,scr); phone.position.set(-.002,.115,.034); R.add(phone);
  let raise=0, ph=0;
  // --- hand-held flag in first person: cloth and pole in one mesh
  const fc=document.createElement('canvas'); fc.width=512; fc.height=320; { const c=fc.getContext('2d'); c.fillStyle='#0a0a0c'; c.fillRect(0,0,512,320); c.strokeStyle='#f3eee6'; c.lineWidth=13; c.setTransform(.74,0,0,.74,34,84); c.stroke(new Path2D('M92 78V194M166 78V194M92 140L166 126M232 78V194M298 78V194M440 90L382 78L366 112L432 154L416 184L354 176M508 194V78')); c.lineWidth=7; c.stroke(new Path2D('M92 84C90 58 72 44 44 36L12 40M72 51L62 14M44 37L28 8M88 66L92 22M508 84C510 58 528 44 556 36L588 40M528 51L538 14M556 37L572 8M512 66L508 22')); c.fillStyle='#ff4a1c'; c.fill(new Path2D('M232 40l9 13-9 15-9-15zM298 40l9 13-9 15-9-15z')); }
  const ft=new THREE.CanvasTexture(fc); const fg=new THREE.PlaneGeometry(1,1,24,8); const flagM=new THREE.Mesh(fg,new THREE.ShaderMaterial({ side:THREE.DoubleSide, uniforms:{ t:{value:ft}, kind:{value:1}, uTime:U.uTime, uBeat:U.uBeat, uColA:U.uColA, uColB:U.uColB, uKick:U.uKick, uFire:U.uFire },
    vertexShader:`uniform float uTime,uBeat; varying vec2 v; varying float s; void main(){ v=uv; float w=uv.x; float ph=w*7.-uTime*6.; vec3 p=vec3(w*1.06+.008,1.12+uv.y*.66-w*w*.10+.035*w*sin(ph*.8),w*.16*sin(ph)); s=cos(ph)*w; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader:`uniform sampler2D t; uniform float kind,uKick,uFire; uniform vec3 uColA,uColB; varying vec2 v; varying float s; void main(){ vec3 c; if(kind<1.5){ c=texture2D(t,v).rgb; c*=c; } else { float x=v.x*18.,y=v.y*11.; c=(x>5.&&x<8.)||(y>4.&&y<7.)?vec3(.0,.03,.25):vec3(.72); } vec3 L=vec3(.10)+uColA*(.28+.3*uKick)*(.7+.4*s)+uColB*.16+vec3(1.,.4,.1)*uFire*.4; gl_FragColor=vec4(c*L*(.8+.28*s),1.); }` }));
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.007,.009,2.1,8),new THREE.MeshBasicMaterial({color:0x15130f})); pole.position.y=.76; flagM.add(pole); flagM.frustumCulled=pole.frustumCulled=false; flagM.visible=false; camera.add(flagM);

  // --- drone shots: [from, to, lookFrom, lookTo]
  const SH=[[[-70,16,95],[70,30,85],[0,17,0],[0,20,0]],[[0,10,108],[0,15,30],[0,18,0],[0,26,-6]],[[50,12,44],[14,36,64],[0,20,-4],[0,22,-6]],[[-34,30,-8],[-20,14,22],[0,6,60],[0,20,-4]],
    [[0,60,115],[0,24,64],[0,8,10],[0,20,0]],[[30,5,34],[-30,7,36],[0,25,-4],[0,26,-4]],[[-20,6,52],[14,44,74],[0,24,-4],[0,20,-6]],[[60,7,60],[30,5,40],[-10,18,0],[0,22,-4]]];
  var a=new THREE.Vector3(), b=new THREE.Vector3(), mix=(o,p,q,t)=>o.set(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t);
  let shot=1, shotBeat=0;
  const HSH=[[[-52,12,112],[40,30,96],[0,20,0],[0,24,0]],[[0,5,136],[0,20,42],[0,24,0],[0,27,-6]],[[44,14,40],[14,30,52],[0,22,-6],[0,26,-6]],[[-30,30,8],[-16,16,30],[0,6,70],[0,24,-4]],[[0,40,118],[0,24,58],[0,14,10],[0,24,0]],[[34,5,30],[-34,8,32],[0,25,-4],[0,28,-4]],[[-20,7,48],[10,36,70],[0,26,-4],[0,24,-6]],[[55,9,64],[34,6,38],[-8,20,0],[0,26,-4]]]; const SKY=[[[-34,9,104],[30,16,92],[0,74,-30],[0,88,-34]],[[74,84,52],[26,98,72],[0,108,-46],[0,114,-46]]]; let skyN=0, sky=false; P.skyShot=()=>{ sky=true; shot=(skyN++)%2; shotBeat=S.beat; };
  P.cut=()=>{ if(S.droneShow&&!sky){ P.skyShot(); return; } sky=false; shot=(shot+1+((Math.random()*3)|0))%SH.length; shotBeat=S.beat; };

  P.update=(dt)=>{
    const portrait=camera.aspect<.8; let fov=portrait?92:72;
    checkWheel();
    if(P.wheel&&S.view==='crowd'){ rideWheel(dt); fov+=S.calm?0:S.kick*S.energy*.3; }
    else if(S.view==='crowd'){
      let f=0,s=0; if(!P.dancing){ if(keys.has('KeyW')||keys.has('ArrowUp'))f++; if(keys.has('KeyS')||keys.has('ArrowDown'))f--; if(keys.has('KeyD'))s++; if(keys.has('KeyA'))s--;
        if(keys.has('ArrowLeft'))P.yaw+=dt*1.7; if(keys.has('ArrowRight'))P.yaw-=dt*1.7; f-=mvy; s+=mvx; }
      if(P.walkArea&&P.z>186&&f>.3&&Math.abs(s)<.45&&!S.dawn){ const n=nearPath(P.x,P.z,np), q=pathAt(n.s+5,0,np2); let e=Math.atan2(P.x-q.x,P.z-q.z)-P.yaw; e=Math.atan2(Math.sin(e),Math.cos(e)); if(Math.abs(e)<1.3)P.yaw+=e*Math.min(1,dt*.9); } // the path gently leads the way
      const l=Math.hypot(f,s), sp=(P.ride?1.3:keys.has('ShiftLeft')?5.5:3)/Math.max(1,l), sn=Math.sin(P.yaw), cs=Math.cos(P.yaw), wx=(-sn*f+cs*s)*sp, wz=(-cs*f-sn*s)*sp;
      P.x+=(wx+vx+P.pushX)*dt; P.z+=(wz+vz+P.pushZ)*dt; const fr=Math.exp(-dt*4); vx*=fr; vz*=fr; P.walking=l>.1; if(l>.1){ P.moved=true; { const v=Math.hypot(wx,wz); P.walkPhase+=dt*v/(v<2.2?WALK_M_PER_BEAT:JOG_M_PER_BEAT); } }
      const wantFace=P.third&&l>.1?Math.atan2(-wx,-wz):P.yaw; let df=wantFace-P.faceYaw; df=Math.atan2(Math.sin(df),Math.cos(df)); P.faceYaw+=df*Math.min(1,dt*9);
      confine();
      if(Math.abs(P.x)<6.4&&P.z>64&&P.z<76){ const ex=6.4-Math.abs(P.x), a=P.z-64, c=76-P.z; if(ex<a&&ex<c)P.x+=P.x<0?-ex:ex; else P.z=a<c?64:76; } // sound desk tower
      P.vy-=13.2*dt; P.y+=P.vy*dt; if(P.y<0){P.y=0;P.vy=0;}
      still=l>.1||P.pitch!==lastPitch||P.y>0?0:still+dt; if(S.droneShow&&still>1.2&&P.pitch<.70&&!P.third)P.pitch+=(.71-P.pitch)*Math.min(1,dt*.9); lastPitch=P.pitch; // glance up at the drones when standing still
      bobK+=((l>.1?1:0)-bobK)*Math.min(1,dt*7); const bob=(Math.abs(Math.sin(P.walkPhase*Math.PI))-.5)*.040*bobK, // the head rises between the footfalls
         near=Math.max(0,1-P.z/110); shake*=Math.exp(-dt*5);
      const k=S.calm?0:S.kick*S.energy*near*.013, sh=S.calm?0:shake; rideK+=((P.ride?1:0)-rideK)*Math.min(1,dt*3.5); P.thirdK+=((P.third?1:0)-P.thirdK)*Math.min(1,dt*6); P.up+=((P.upT&&P.dancing?1:0)-P.up)*Math.min(1,dt*2.2); if(P.upT&&P.dancing){ camYaw+=(.10-camYaw)*Math.min(1,dt*2.2); camPitch+=(-.10-camPitch)*Math.min(1,dt*2.2); } // upT: look up at the sleeping Hiisi over the dancer
      if(P.thirdK>.995)P.thirdK=1; if(P.thirdK<.005)P.thirdK=0; // land exactly, so first person is really first person again
      const sw=rideK*Math.sin(S.beat*Math.PI*.5), eye=1.72+P.y+bob-k*.6+rideK*(1.02+.02*Math.cos(S.beat*6.283));
      camera.position.set(P.x+sw*.05,eye,P.z); camera.rotation.set(P.pitch+k*.35+sh*.03*Math.sin(S.time*31),P.yaw+sh*.03*Math.sin(S.time*27),Math.sin(S.time*.7)*.004+sw*.015+sh*.05*Math.sin(S.time*19));
      if(P.thirdK>0){ // camera behind the avatar, stage in the background
        const e=P.thirdK*P.thirdK*(3-2*P.thirdK), ang=P.yaw+(P.dancing?camYaw+.10*Math.sin(S.time*.23):.16), dist=(portrait?4.7:P.dancing?3.15:3.3)*e+rideK*e*1.2, ty=1.12+rideK*.8+(portrait&&P.dancing?-.75:P.dancing?-.18:.30), cp=Math.cos(camPitch), px=P.x+Math.sin(ang)*cp*dist, pz=P.z+Math.cos(ang)*cp*dist, py=Math.max(.42,ty+.16+Math.sin(camPitch)*dist-k);
        a.set(P.x,ty+(portrait?.4:.55),P.z); camera.position.set(px,py,pz); b.set(P.x,ty+.35,P.z); camera.lookAt(b.x-Math.sin(ang)*1.0,ty+.62-camPitch*.5+P.up*(portrait?1.75:1.45),b.z-Math.cos(ang)*1.0); camera.position.lerp(a.set(P.x,eye,P.z),1-e); fov=(portrait?80:64)+P.up*(portrait?8:18); }
      else fov+=S.calm?0:S.kick*S.energy*.9;
      S.third=P.thirdK>.35?1:0; S.player.x=P.x; S.player.y=1.72+P.y; S.player.z=P.z;
    } else if(S.view==='foh'){
      const h=(keys.has('ArrowLeft')||keys.has('KeyA')?1:0)-(keys.has('ArrowRight')||keys.has('KeyD')?1:0), v=(keys.has('ArrowUp')||keys.has('KeyW')?1:0)-(keys.has('ArrowDown')||keys.has('KeyS')?1:0); if(h||v)fohAim(foh.yaw+h*dt*1.1,foh.pitch+v*dt*.7);
      foh.idle+=dt; foh.sky+=((S.droneShow&&foh.idle>1.2?Math.max(0,.52-foh.pitch):0)-foh.sky)*Math.min(1,dt*.9); // glance up at the drones, as in the crowd
      const e=1-Math.exp(-dt*11); foh.cy+=(foh.yaw-foh.cy)*e; foh.cp+=(foh.pitch-foh.cp)*e;
      const k=S.calm?0:S.kick*S.energy*.012; camera.position.set(0,(S.hall?4.05:6.55)-k,67.8); camera.rotation.set(foh.cp+foh.sky+k*.3,foh.cy,Math.sin(S.time*.6)*.002); fov+=k*40; // the bass shakes the scaffold a little
    } else {
      const len=S.section==='gate'?160:32; let t=(S.beat-shotBeat)/len; if(t>=1||t<0){P.cut();t=0;}
      const e=t*t*(3-2*t), sh=S.hall?HSH[S.section==='gate'?1:shot%8]:S.section==='gate'?SH[1]:sky?SKY[shot]:SH[shot]; mix(a,sh[0],sh[1],S.section==='gate'?.18+.3*(.5-.5*Math.cos(t*6.283)):e); mix(b,sh[2],sh[3],e); if(S.section==='gate'){ b.set(0,S.hall?(portrait?13:9):portrait?12:9,-2); if(S.hall){ a.z=62-10*Math.cos(t*6.283); a.y=9; } } camera.position.copy(a); camera.lookAt(b); fov=portrait?84:58;
      if(S.evening&&S.section==='gate'){ const s=20+9*Math.sin(S.time*.045), p=pathAt(s,.5*Math.sin(S.time*.07),np), q=pathAt(s+13,0,np2); camera.position.set(p.x,1.75,p.z); camera.lookAt(q.x,portrait?1.2:.9,q.z); fov=portrait?84:66; }
    }
    if(Math.abs(camera.fov-fov)>.02){ camera.fov+=(fov-camera.fov)*Math.min(1,dt*18); camera.updateProjectionMatrix(); }
    // arms
    const up=S.view==='crowd'&&P.thirdK>.3?0:S.view==='crowd'?(P.hands||P.phone||P.flag?1:P.y>.02?.55:0):0; // no arms at the desk or in the air
    raise+=(up-raise)*Math.min(1,dt*9); ph+=((P.phone&&S.view==='crowd'?1:0)-ph)*Math.min(1,dt*10); arms.visible=raise>.02&&P.thirdK<.35; flagM.visible=S.view==='crowd'&&P.flag>0&&P.thirdK<.35; if(flagM.visible){ flagM.material.uniforms.kind.value=P.flag; fsw+=((P.yaw-lastYaw)*-9-fsw*2.2)*Math.min(1,dt*6); flagM.rotation.set(.10+.05*Math.sin(S.beat*Math.PI*.5),-.10,-.10+fsw*.4+.14*Math.sin(S.beat*Math.PI*.25)); flagM.scale.setScalar(portrait?.36:.50); flagM.position.set(portrait?.175:.345,-1.13+raise*.47,-.595); mat.uniforms.fist.value+=(1-mat.uniforms.fist.value)*Math.min(1,dt*8); } else mat.uniforms.fist.value*=Math.exp(-dt*8); lastYaw=P.yaw; phone.visible=ph>.3;
    const pump=Math.exp(-S.beatPhase*3.2)*.05*(P.phone?.1:1)*Math.min(1,S.energy+.2), y=-.62+raise*.47, wx=portrait?.17:.33, sway=Math.sin(S.beat*Math.PI*.5)*.02;
    R.position.set(wx*(1-ph*.45)+sway,y+pump,-.62); R.rotation.set(-.28*(1-ph)-.04*ph,ph*.1,-.1*(1-ph)+sway); 
    const lh=(P.phone||P.flag)&&!P.hands?-.5:0; L.position.set(-wx+sway,y+pump*.9+lh,-.64); L.rotation.set(-.3,0,.12+sway);
  };
  P.state=()=>({yaw:P.yaw,pitch:P.pitch,x:P.x,z:P.z});
  return P;
}
