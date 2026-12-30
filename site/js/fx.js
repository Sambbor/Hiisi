// Festival FX rig: owns all light/pyro meshes. show.js writes `fx.rig`; players call fx.trigger(), the desk also fx.hold() and fx.dropHit().
import { noiseTexture, sat, clamp, hash, lerp, smooth } from './fx-util.js';
import { createBeams } from './fx-beams.js';
import { createLasers } from './fx-lasers.js';
import { createFireworks } from './fx-pyro.js';
import { createJets } from './fx-jets.js';
import { createAir } from './fx-air.js';
import { createCrowdFx } from './fx-crowd.js';

export const BEAM0={aim:'up',aim2:'',g2:2,dim:'all',col:'group',int:1,g0:1,gm:1,gt:1,rate:4,decay:16,len:95,width:1,white:0,roll:2,eyes:0};
export const LASER0={pat:'fan',int:0,col:'emit',gate:'',white:0,width:1,len:160,p:0,sel:'all'};
export const SHEET0={pat:'off',int:0,col:'',gate:0,white:0};

export function createFx(THREE,ctx,anchors){
  const { S,Q,renderer,camera }=ctx, group=new THREE.Group();
  const com={ uNz:{value:noiseTexture(THREE)}, uT:{value:50}, uPx:{value:.003}, uCam:{value:new THREE.Vector3()}, blinder:0 };
  const beams=createBeams(THREE,ctx,anchors,com), lasers=createLasers(THREE,ctx,anchors,com,beams), jets=createJets(THREE,ctx,anchors,com), fw=createFireworks(THREE,ctx,anchors,com,beams), air=createAir(THREE,ctx,anchors,com,fw.rnd);
  const crowd=createCrowdFx(THREE,ctx,anchors,com,fw,air,beams);
  group.add(crowd.puffs,crowd.decals,beams.mesh,beams.flares,lasers.mesh,lasers.sheets,jets.mesh,fw.mesh,air.conf,air.embers); if(air.haze) group.add(air.haze);
  const rig={ beam:{...BEAM0}, laser:{...LASER0}, sheet:{...SHEET0}, speed:1, master:1, embers:.5, haze:1, eyeIce:false,
    // kick character: kOn = somebody drives S.kickAtk / S.kickSub, otherwise everything below stays neutral. roll, rollStep come from show.js, the beam* / laser* values are what the lamps get this frame
    kOn:false, kAtk:0, kSub:0, duck:1, roll:0, rollStep:0, beamPunch:0, beamDuck:1, beamRoll:0, laserPunch:0, laserDuck:1, laserRoll:0 };
  const buf=new THREE.Vector2(), F=anchors.flames, X=anchors.co2, W=anchors.fireworks, byX=(a,b)=>a.x-b.x;
  const ymin=Math.min(...F.map(p=>p.y)), deckF=F.filter(p=>p.y<ymin+6).sort(byX), topF=F.filter(p=>p.y>=ymin+6).sort(byX), allF=F.slice().sort(byX), jetsX=X.slice().sort(byX), launch=W.slice().sort(byX);
  // mines & comets: antler tips (the most visible high points), else above the launch line
  let tips=(anchors.antlerTips||[]).slice().sort(byX); if(tips.length>12){ const n=tips.length; tips=Array.from({length:12},(_,i)=>tips[Math.round(i*(n-1)/11)]); } if(tips.length<4) tips=launch.map(p=>new THREE.Vector3(p.x,p.y+24,p.z));
  const maxX=Math.max(...F.map(p=>Math.abs(p.x)));
  const lifeline=(set,delay)=>set==='deck'?deckF:set==='top'?topF:allF;
  let ph=0, lastBeat=null, seq=0; const cA=[1,.3,.05], cB=[.2,.6,1];
  // player overlay timers (seconds left)
  const P={ laser:0, strobe:0, black:0, white:0, blind:0, bands:0, phones:0, n:0 }; const saveB={...BEAM0}, saveL={...LASER0};
  // live pads: held = still down, holdT = fx clock when it went down, TAP = shorter presses count as a normal hit
  const held={ strobe:false, blinder:false, blackout:false, lasers:false }, holdT={ strobe:0, blinder:0, blackout:0, lasers:0 }, TAP={ strobe:.32, blinder:.32, blackout:.38, lasers:.45 }, LASOUT=.6;
  let lasOut=false, lasIx=0, lasM=1, swell=0;
  const out={ fire:0, fireX:0, flash:new THREE.Color(0,0,0), strobe:0, bands:0, phones:0, black:0, blinder:0 };
  const fx={ group, rig, out, onEvent:null, beams, flames, co2, firework, salvo, mines, comets, gerbs, blinder, confetti:s=>{ air.confetti(s); emit('confetti',1); }, update, trigger, hold, releaseAll, dropHit, held, crowdFx:crowd.crowdFx, strobe:(t)=>{ P.strobe=Math.max(P.strobe,t); } };
  fx.setLoad=l=>{ if(air.haze)air.haze.visible=l<1; air.embers.visible=l<3; };
  const emit=(n,s)=>{ if(fx.onEvent) fx.onEvent(n,s); };

  // mode: all | lr | rl | out | in | alt | cross | odd | even ; set: deck|top|all ; h metres ; dur seconds ; step seconds between neighbours
  function flames(mode='all',set='deck',h=13,dur=.35,step=.07,delay=0,hero=false){ const L=lifeline(set), n=L.length; if(!n) return; const top=set==='top';
    for(let i=0;i<n;i++){ const p=L[i]; let d=0, dx=0; const mid=Math.abs(p.x)<9; if(mid&&!hero) continue; /* keep Hiisi's face clear */ const c=Math.abs(i-(n-1)/2);
      if(mode==='lr') d=i*step; else if(mode==='rl') d=(n-1-i)*step; else if(mode==='out') d=c*step; else if(mode==='in') d=((n-1)/2-c)*step; else if(mode==='alt') d=(i&1)*step; else if(mode==='odd'&&!(i&1)) continue; else if(mode==='even'&&(i&1)) continue;
      if(mode==='cross') dx=(i&1?1:-1)*.42; else if(mode==='fan') dx=p.x/maxX*.5; if(mid) dx=p.x>0?.24:-.24;
      jets.jet(0,p,h*(p.y>ymin+6?.95:1.5),mid?Math.min(dur,.3):dur,delay+d,dx,1,.02);
      const D=mid?Math.min(dur,.3):dur, T=com.uT.value+delay+d, ne=Q.tier==='low'?2:5, hh=h*(top||p.y>ymin+6?.95:1.5); // embers torn off the flame
      for(let q=0;q<ne;q++){ const y=.25+.7*fw.rnd(); fw.star(p.x+dx*y*hh+(fw.rnd()-.5)*1.6,p.y+y*hh,p.z+.6+(fw.rnd()-.5),(fw.rnd()-.5)*7+dx*6,5+9*fw.rnd(),1+fw.rnd()*6,T+.12+fw.rnd()*D,1.1+1.5*fw.rnd(),.10,.035,1,.34,.05,3,1.1,2.4); }
      if(p.y<ymin+6&&(i&1^mode.length&1)) crowd.linger(p.x+dx*h*.5,delay+d+D*.8,false); }
    emit('flames',Math.min(1,h/16)); }
  function co2(mode='all',h=12,dur=.5,step=.06,delay=0,hero=false){ const n=jetsX.length; for(let i=0;i<n;i++){ if(!hero&&Math.abs(jetsX[i].x)<5) continue; const c=Math.abs(i-(n-1)/2); if(mode==='odd'&&!(i&1)||mode==='even'&&(i&1)) continue; const d=mode==='lr'?i*step:mode==='rl'?(n-1-i)*step:mode==='out'?c*step:0; jets.jet(1,jetsX[i],h*1.35,dur,delay+d,Math.abs(jetsX[i].x)<5?Math.sign(jetsX[i].x)*.34:mode==='cross'?(i&1?.4:-.4):jetsX[i].x/maxX*.16,1,.2); crowd.linger(jetsX[i].x,delay+d+dur*.7,true); } emit('co2',1); }
  const pal=()=>{ const m=(c,o)=>{ const k=1/Math.max(.05,c.r,c.g,c.b); o[0]=c.r*k;o[1]=c.g*k;o[2]=c.b*k; }; m(S.colA,cA); m(S.colB,cB); };
  // u -1..1 across the launch line behind the stage
  function spot(u){ return launch[clamp(Math.round((u*.5+.5)*(launch.length-1)),0,launch.length-1)]; }
  function firework(kind,u=0,h=80,delay=0,s=1,fly=1.25,swap=false){ pal(); const p=spot(u); fw.shell(kind,p.x,p.y,p.z,h,delay,swap?cB:cA,(fw.rnd()<.4)?fw.G:swap?cA:cB,s,fly); emit('firework',s); }
  function salvo(kind,n,h,step,s,fly,delay=0){ for(let i=0;i<n;i++){ const u=n>1?i/(n-1)*2-1:0; firework(kind,u*.92,h+10*(1-u*u)+((i*7)%3)*3,delay+i*step,s,fly,!!(i&1)); } }
  function mines(mode='all',s=1,step=.05,delay=0){ pal(); const L=tips; for(let i=0;i<L.length;i++){ const c=Math.abs(i-(L.length-1)/2); fw.mine(L[i].x,L[i].y,L[i].z,delay+(mode==='lr'?i:mode==='rl'?L.length-1-i:mode==='out'?c:0)*step,i&1?cB:cA,fw.G,s); } emit('mines',s); }
  function comets(v=46,step=.05,delay=0){ pal(); for(let i=0;i<tips.length;i++){ const p=tips[i],s=i&1?1:-1; fw.comet(p.x,p.y,p.z,s*v*.5,v,0,delay+i*step,i&1?cA:cB); if(i&1) fw.comet(p.x,p.y,p.z,-s*v*.5,v,0,delay+i*step,i&1?cB:cA); } emit('mines',.7); }
  function gerbs(h=9,dur=1.6,delay=0){ for(let i=0;i<deckF.length;i++) fw.gerb(deckF[i].x,deckF[i].y,deckF[i].z,h,dur,delay,fw.W); emit('gerbs',1); }
  function blinder(v=1){ P.blind=Math.max(P.blind,v); emit('blinder',v); }

  // Hiisi breathes fire over the front rows; the jaw anchor follows the moving head
  function breath(s=1){ const p=anchors.jaw, d=anchors.jawDir; if(!p||!d) return; const ice=anchors.breath==='ice'?1:0; for(let i=-1;i<=1;i++) jets.jet(ice,p,(24+6*(i===0))*s*(ice?.85:1),ice?.45:1.0,.10+.09*Math.abs(i),d.x+i*.16,d.y+.04*Math.abs(i),d.z,2); if(!ice) jets.jet(0,p,20*s,.7,.75,d.x,d.y+.06,d.z,2);
    for(let q=0;q<(Q.tier==='low'?14:44);q++) fw.star(p.x,p.y,p.z,d.x*30+(fw.rnd()-.5)*22,d.y*30+(fw.rnd()-.3)*12,d.z*(16+20*fw.rnd()),com.uT.value+.1+fw.rnd()*.9,1.2+1.6*fw.rnd(),.12,.045,ice?.6:1,ice?.85:.36,ice?1:.06,3,1.,3.); emit('roar',s); }
  // player pads: always readable over the auto show
  function trigger(name,strength=1){ const s=clamp(strength||1,.3,1.5), n=++P.n;
    switch(name){
      case 'flames': flames('all','all',15*s,.75,0,0,true); flames(n&1?'cross':'fan','deck',13*s,.45,0,.95); if(n&1) flames('out','deck',15*s,.3,.05,1.5); else flames('lr','all',15*s,.3,.04,1.5); break;
      case 'lasers': lasOut=false; P.laser=4.5; P.black=Math.max(P.black,.12); emit('lasers',s); break;
      case 'strobe': P.strobe=1.7*s; emit('strobe',s); break;
      case 'co2': co2('all',16*s,.55,0,0,true); co2('cross',15*s,.4,0,.85); co2('all',16*s,.35,0,1.5); break;
      case 'fireworks': { const k=['peony','chrys','cross','ring','willow'][n%5]; comets(48); salvo(k,5,78,.12,1.1,.55,.05); salvo(k==='willow'?'strobe':'willow',4,88,.16,1,.9,.8); break; }
      case 'mines': mines('out',1.2,.05); comets(52,.03,.35); mines('all',1.3,0,.95); break;
      case 'confetti': air.confetti(.6*s); co2('all',9,.35); P.blind=Math.max(P.blind,.6); emit('confetti',s); break;
      case 'blinder': blinder(1.5*s); P.white=1.1; break;
      case 'blackout': P.black=1.25; P.white=2.3; emit('blackout',s); break;
      case 'roar': S.roarWant=1; break;
      case 'bands': P.bands=7; break; case 'phones': P.phones=9; break;
    } }

  // momentary pads. Press returns 1 when the pad took the hold. Release returns 0, or 1 when a long blackout burst open
  function hold(name,active=true){ if(TAP[name]===undefined) return 0; const now=com.uT.value;
    if(active){ if(held[name]) return 1; held[name]=true; holdT[name]=now; // update() keeps the timers up from here on
      switch(name){
        case 'strobe': P.strobe=Math.max(P.strobe,.3); break;
        case 'blinder': P.blind=Math.max(P.blind,1.5); break;
        case 'lasers': P.n++; lasOut=false; P.laser=4.5; P.black=Math.max(P.black,.12); break;
        case 'blackout': P.black=1.25; P.white=2.3; P.blind=0; if(!held.strobe) P.strobe=0; out.black=1; break;
      }
      emit(name,1); return 1; }
    if(!held[name]) return 0; held[name]=false; const t=now-holdT[name], tap=t<TAP[name];
    switch(name){
      case 'strobe': P.strobe=tap?.55-t:0; if(!tap) out.strobe=0; break;
      case 'blinder': if(P.black<=0) P.white=tap?1.1-t:.15; break; // the lamps cool down on their own
      case 'lasers': lasOut=!tap; P.laser=tap?3.5:LASOUT; break;
      case 'blackout': if(tap){ P.black=1.25-t; P.white=2.3-t; break; } burst(); emit('blinder',1); return 1;
    }
    return 0; }
  // out of the dark in one hit, softer in calm mode
  function burst(){ P.black=0; out.black=0; P.blind=Math.max(P.blind,S.calm?.7:1.25); P.white=S.calm?0:.55; }
  // window blur, view switch, calm toggle: let go of everything without any extra hit
  function releaseAll(){
    if(held.strobe){ P.strobe=0; out.strobe=0; } if(held.lasers){ lasOut=true; P.laser=LASOUT; }
    if(held.blackout){ P.black=P.white=0; out.black=0; } else if(held.blinder&&P.black<=0) P.white=0;
    held.strobe=held.blinder=held.blackout=held.lasers=false; }
  // Drop-isku: everything on the one. It also opens a blackout that is still held
  function dropHit(isHall=S.hall){ held.blackout=false; burst(); emit('blinder',1);
    if(isHall){ gerbs(13,1.3); mines('all',1.35,0); } else { flames('all','deck',15,.5,0,0,true); mines('all',1.3,0); }
    co2('all',15,.38,0,0,true); }

  // what kind of kick is hitting: snap from the attack, dark gaps after short gated kicks, full light under long distorted tails
  const u01=v=>v>0?(v<1?v:1):0; let weight=0;
  function kickFeel(dt){ const a=u01(S.kickAtk), s=u01(S.kickSub); if(a>0||s>0) rig.kOn=true;
    rig.kAtk=rig.kOn?a:u01(S.kick); rig.kSub=rig.kOn?s:u01(S.kick)*u01(S.energy);
    const on=S.live&&rig.kOn&&(S.section==='drop'||S.section==='drop2'||S.section==='raw');
    const want=on&&!S.calm?Math.max(lerp(.16,1,smooth(.2,.65,rig.kSub)),rig.kAtk):1; rig.duck=Math.abs(want-rig.duck)<.002?want:rig.duck+(want-rig.duck)*(1-Math.exp(-dt*(want>rig.duck?70:24)));
    weight+=((on?rig.kSub-.4:0)-weight)*(1-Math.exp(-dt*(S.calm?1:4))); } // slow breath of haze and embers

  let em=.5; const PL=['tunnel','sky','burst','cross'];
  function update(dt){ dt=Math.min(dt,.1); com.uT.value+=dt; const b=S.sectionBeat; if(S.roarNow>0) breath(S.roarNow); kickFeel(dt);
    let db=lastBeat===null?0:S.beat-lastBeat; lastBeat=S.beat; if(S.section==='gate'||db<0||db>1) db=dt*2; ph+=db*rig.speed;
    buf.set(1280,720); renderer.getDrawingBufferSize(buf); com.uCam.value.copy(camera.position); com.uPx.value=2/(camera.projectionMatrix.elements[5]*Math.max(240,buf.y));
    for(const k in P) if(k!=='n'&&k!=='blind'&&P[k]>0) P[k]=Math.max(0,P[k]-dt);
    P.blind=P.blind>.01?P.blind*Math.exp(-dt*(S.calm?1.6:P.blind>.8?2:4.2)):0;
    if(held.strobe) P.strobe=Math.max(P.strobe,.3); if(held.lasers) P.laser=4.5; if(held.blinder){ P.blind=Math.max(P.blind,1.3); if(P.black<=0) P.white=Math.max(P.white,.3); }
    if(held.blackout){ P.black=1.25; P.white=2.3; if(!held.blinder) P.blind=0; } // the show's own blinder hits stay dark too
    const bl=Math.min(1.3,P.blind)*(S.calm?.45:1);
    let master=rig.master; const R=rig.beam, L=rig.laser;
    // overlays are applied on temporary copies, so the director's look survives
    let ob=null, ol=null; 
    if(P.black>0&&P.white!==0&&P.white>P.black-.01&&P.white>1.05){ master*=.0; } else if(P.black>0) master*=.05;
    else if(P.white>0){ ob=Object.assign(saveB,R); ob.aim='fan'; ob.dim='all'; ob.int=1.5; ob.white=.85; ob.g0=ob.gm=ob.gt=1; master=Math.max(master,.9); }
    const ob0=ob; // the blinder pad may use the heads even when the desk has killed them, the laser pad may not
    if(P.laser>0&&P.black<=0){ ol=Object.assign(saveL,L); const f=lasOut?sat(P.laser/LASOUT):1, m0=master, l0=rig.laserMaster??master; // f: a released hold fades back into the show
      if(held.lasers) lasIx=Math.floor((com.uT.value-holdT.lasers)/1.2)+P.n; else if(!lasOut) lasIx=Math.floor((4.5-P.laser)/1.13)+P.n;
      const q=PL[lasIx&3]; ol.pat=q; ol.int=L.int+(1.5-L.int)*f; ol.gate=q==='burst'?'q':''; ol.col='line'; ol.width=1.25; ob=ob||Object.assign(saveB,R); ob.int*=1-.65*f; master=m0+(Math.max(m0,.9)-m0)*f; lasM=l0+(master-l0)*f; }
    // strobe: ~10 Hz square, slow swell in calm mode
    let st=0; if(P.strobe>0) st=S.calm?0:(Math.floor(com.uT.value*18)&1?1:0); swell=S.calm?swell+((P.strobe>0?1:0)-swell)*(1-Math.exp(-dt*2.5)):0; out.swell=swell<.01?0:swell;
    com.blinder=Math.max(bl,st*.75,out.swell*.35);
    if(ob) rig.beam=ob; if(ol) rig.laser=ol; const b2=b;
    crowd.update(dt,Math.min(1.2,rig.laser.int+rig.sheet.int)*(rig.laserMaster??master),out.fireX); rig.spot=crowd.spot; if(ol) rig.laserMaster=lasM;
    const punch=rig.kOn&&!S.calm?rig.kAtk:0; // player pads stay clean: no ducking or chase under them
    rig.beamPunch=ob?0:punch; rig.beamDuck=ob?1:rig.duck; rig.beamRoll=ob?0:rig.roll; rig.laserPunch=ol?0:punch; rig.laserDuck=ol?1:rig.duck; rig.laserRoll=ol?0:rig.roll;
    lasers.update(dt,rig,b2,ph,master); beams.update(dt,rig,b2,ph,rig.beamsOff&&!ob0?0:master); rig.beam=R; rig.laser=L;
    out.fire=jets.update(); out.fireX=jets.st.x; for(let i=0;i<jets.NG;i++){ const j=i*4,G=jets.glow,v=Math.min(1.3,G[j+3]); beams.setFlare(beams.extraBase+2+i,G[j],G[j+1],G[j+2],v<.03?0:9+5*v,.31*v,.092*v,.013*v,-1); } S.fireX=out.fireX;
    fw.update(out.flash); air.update(); em+=(rig.embers-em)*(1-Math.exp(-dt)); air.uAmt.value=sat(Math.min(1,em+out.fire*.8)+weight*.25); air.uHz.value=(1+.45*weight)*rig.haze*(.25+.75*Math.min(1,rig.level??rig.master));
    out.strobe=st; out.blinder=bl; out.bands=P.bands>0?Math.min(1,P.bands/1.5):0; out.phones=P.phones>0?Math.min(1,P.phones/2,(9-P.phones)/.8+.1):0; out.black=P.black>0?1:0; }
  return fx;
}
