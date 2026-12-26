// Everything the player can do in the crowd: dance game, dance circle, shout, moshpit, wall of death, flag, shoulders.
import { ID, turnAt, WALK_M_PER_BEAT, JOG_M_PER_BEAT } from './dances.js';
// Steps per 8 beats: [beat, foot]. B = both feet, either key counts.
const alt=(a,b,o=0)=>Array.from({length:8},(_,i)=>[i,(i+o)%2?b:a]);
export const MOVES=[
  { id:'hakken', name:'Hakken', steps:alt('L','R') },
  { id:'hakken2', name:'Tuplahakken', steps:[...alt('L','R'),[2.5,'L'],[3.5,'L'],[6.5,'L'],[7.5,'L']].sort((a,b)=>a[0]-b[0]) },
  { id:'jumpstyle', name:'Jumpstyle', steps:['R','L','R','L','R','L','R','B'].map((f,i)=>[i,f]) },
  { id:'shuffle', name:'Shuffle', steps:[...alt('L','R').slice(0,4),[4,'R'],[5,'R'],[6,'L'],[7,'L']] },
  { id:'stomp', name:'Stomppi', steps:alt('L','R') },
  { id:'pump', name:'Nyrkki', steps:alt('B','B') },
  { id:'headbang', name:'Headbang', steps:alt('B','B').filter(e=>e[0]!==3&&e[0]!==7) },
];
export function createDance(ctx, P, audio, fx, ui) {
  const { S }=ctx, D={ on:false, move:0, combo:0, best:0, notes:[], groove:.8, flag:0, ride:false };
  const LEAD=3.2, PERFECT=.05; // beats of preview, seconds of tolerance
  let nextBeat=0, prevId='idle', curId='idle', blend=1, amp=1, gait=0, lastX=0, lastZ=0, speed=0, ringT=0, amtT=0, pit=null, shoutBeat=-9, answer=-1, wave=null, lastBar=-1, bump=0;
  const pool=[]; const spb=()=>60/(S.bpm||150);
  D.start=(i=D.move)=>{ D.move=i; if(!D.on){ D.on=true; D.combo=0; D.groove=.8; P.startDance(); } D.notes.length=0; nextBeat=Math.ceil(S.beat+2); ui.dance(true,i); };
  D.stop=()=>{ if(!D.on)return; D.on=false; D.notes.length=0; P.stopDance(); ui.dance(false,D.move); };
  D.toggle=()=>D.on?D.stop():D.start(); D.cycle=d=>D.start((D.move+d+MOVES.length)%MOVES.length);
  function note(b,f){ const n=pool.pop()||{}; n.b=b; n.f=f; n.el=ui.note(f); D.notes.push(n); }
  function drop(i){ const n=D.notes[i]; ui.free(n.el); pool.push(n); D.notes.splice(i,1); }
  const MILE={ 8:'Rinki aukeaa', 24:'Rinki tanssii mukana', 48:'Koko kenttä tanssii', 96:'Hakkenkuningas' };
  D.step=f=>{ if(!D.on)return; const s=spb(); const OK=D.script?.20:.125; let bi=-1,bd=1e9; for(let i=0;i<D.notes.length;i++){ const n=D.notes[i]; if(n.f!=='B'&&f!=='B'&&n.f!==f)continue; const d=Math.abs(n.b-S.beat)*s; if(d<bd){bd=d;bi=i;} }
    ui.press(f,bd<OK); if(bd>=OK){ D.groove=Math.max(.35,D.groove-.10); return; }
    D.onStep?.(true); drop(bi); D.combo++; const p=bd<PERFECT; ui.hit(p?'Täysosuma':'Tahdissa',D.combo); ui.mood((p?.013:.008)*(1+Math.min(1.2,D.combo/40))); D.groove=Math.min(1,D.groove+.09);
    if(D.combo>D.best){ D.best=D.combo; ui.best(D.best); }
    if(D.script)return; const m=MILE[D.combo]; if(m){ ui.banner(D.combo===96?m+'!':m); audio.sfx('cheer'); fx.crowdFx?.('combo',P.x,P.z,Math.min(1,D.combo/48+.3)); } else if(D.combo%16===0) fx.crowdFx?.('combo',P.x,P.z,.5); };

  D.shout=()=>{ if(S.beat-shoutBeat<2)return; shoutBeat=S.beat; audio.sfx('hey',{gain:1}); wave={r:0,k:1}; answer=Math.ceil(S.beat+.6); fx.crowdFx?.('shout',P.x,P.z,1); const e=Math.abs(S.beatPhase>.5?S.beatPhase-1:S.beatPhase); ui.mood(e<.25?.03:.015); ui.hit(e<.25?'Huuto tahdissa':'Hei!',0); };
  const spot=(x,z)=>{ x=Math.max(-15,Math.min(15,x)); z=Math.max(16,Math.min(52,z)); return [x,z]; };
  function open(x,z,r,wall,mine){ [x,z]=spot(x,z); pit={x,z,r,wall,mine,t:S.beat,go:wall?1e9:S.beat+8,end:1e9}; fx.crowdFx?.('pit',x,z,.6); if(mine){ ui.banner(wall?'Wall of death':'Pitti aukeaa'); audio.sfx('cheer'); ui.mood(.03); } }
  D.pit=()=>{ if(pit&&pit.mine&&S.beat-pit.t<16)return; const y=P.yaw; open(P.x-Math.sin(y)*7.5,P.z-Math.cos(y)*7.5,7,S.section==='build'||S.section==='break',true); };
  D.setFlag=()=>{ D.flag=(D.flag+1)%3; if(D.flag)ui.mood(.01); return D.flag; };
  D.setRide=()=>{ if(D.on)D.stop(); D.ride=!D.ride; P.ride=D.ride; if(D.ride){ ui.mood(.03); audio.sfx('cheer',{gain:.6}); } return D.ride; };

  D.update=dt=>{ const s=spb(), crowd=S.view==='crowd';
    if(D.on){ const st=D.script||MOVES[D.move].steps, easy=!D.script&&D.combo<8, limit=S.beat+LEAD;
      while(nextBeat<=limit){ const base=Math.floor(nextBeat/8)*8; for(const [b,f] of st){ const at=base+b; if(at<nextBeat-1e-6||at>=nextBeat+1)continue; if(easy&&b%4>=2)continue; note(at,f); } nextBeat++; }
      if(nextBeat-S.beat>LEAD+6||nextBeat<S.beat-1){ while(D.notes.length)drop(0); nextBeat=Math.ceil(S.beat+1); } // song jumped
      for(let i=D.notes.length-1;i>=0;i--){ const n=D.notes[i], d=n.b-S.beat; if(-d*s>(D.script?.20:.125)+.03){ D.onStep?.(false); drop(i); if(D.combo>5)ui.hit('Askel ohi',0); D.combo=0; D.groove=Math.max(.35,D.groove-.15); continue; } ui.place(n.el,1-d/LEAD); } }
    // circle and copying neighbours
    ringT=D.on&&crowd?(D.combo>=8?Math.min(3.1,2.1+D.combo*.03):1.25):0; amtT=D.on&&D.combo>=8?Math.min(1,.3+D.combo/48):0;
    S.ring+=(ringT-S.ring)*Math.min(1,dt*1.8); if(S.ring<.02)S.ring=0; S.danceAmt+=(amtT-S.danceAmt)*Math.min(1,dt*1.2); if(D.on)S.dance=ID[MOVES[D.move].id];
    // shout ripple and the crowd's answer
    if(wave){ wave.r+=dt*15; wave.k=Math.max(0,1-wave.r/42); if(wave.k<=0)wave=null; } S.wave.r=wave?wave.r:0; S.wave.k=wave?wave.k:0;
    if(answer>0&&S.beat>=answer){ answer=-1; audio.sfx('hey',{gain:.8,pan:-.3}); audio.sfx('hey',{gain:.6,pan:.4,delay:.03}); }
    // pits: opened by the player, or by the crowd in hard sections
    if(S.bar!==lastBar){ lastBar=S.bar; if(!pit&&S.sectionBeat<4&&(S.section==='raw'||S.section==='build')&&Math.random()<.6) open((Math.random()<.5?-1:1)*(8+Math.random()*6),22+Math.random()*14,6.5,S.section==='build',false); }
    let amt=0, split=0, r=0;
    if(pit){ const loud=S.section==='drop'||S.section==='raw'||S.section==='drop2', age=S.beat-pit.t; if(age<-4||age>400)pit=null; else {
      if(pit.wall&&pit.go>1e8&&loud){ pit.go=S.beat; if(Math.hypot(P.x-pit.x,P.z-pit.z)<14){ ui.banner('Nyt!'); audio.sfx('cheer'); } fx.crowdFx?.('pit',pit.x,pit.z,1); }
      if(pit.wall&&pit.go>1e8&&age>128)pit.end=Math.min(pit.end,S.beat);
      if(S.beat>=pit.go){ if(pit.end>1e8)pit.end=pit.go+48; amt=Math.min(1,(S.beat-pit.go)/1.5); }
      split=pit.wall&&S.beat<pit.go?Math.min(1,age/12):pit.wall?Math.max(0,1-(S.beat-pit.go)/1.2):0; r=pit.r*Math.min(1,age/6);
      if(S.beat>pit.end){ const k=1-(S.beat-pit.end)/6; if(k<=0)pit=null; else { r*=k; amt*=k; split*=k; } }
      if(pit){ S.pit.x=pit.x; S.pit.z=pit.z; } } }
    S.pit.r=pit?r:0; S.pit.amt=pit?amt:0; S.split=pit?split:0; P.pushX=P.pushZ=0;
    if(pit&&crowd&&!D.on&&!D.ride&&amt>.3){ const dx=P.x-pit.x, dz=P.z-pit.z, d=Math.hypot(dx,dz)||1; if(d<r){ // swirl and shoves
        P.pushX=-dz/d*1.5-dx/d*.25; P.pushZ=dx/d*1.5-dz/d*.25; if(S.kickNow&&S.beat-bump>.9){ bump=S.beat; if(Math.random()<.6){ const a=Math.random()*6.28; P.shove(Math.cos(a)*2.6,Math.sin(a)*2.6); ui.mood(.012); } } } }
    // avatar pose. Steps follow the ground: phase = metres / stride, so the planted foot stands still; quick walking (3 m/s) is a jog
    { const dx=P.x-lastX, dz=P.z-lastZ, d=Math.hypot(dx,dz); lastX=P.x; lastZ=P.z; if(d<1&&dt>0){ speed+=(d/dt-speed)*Math.min(1,dt*8); if(P.walking)gait=(gait+d/(curId==='jog'?JOG_M_PER_BEAT:WALK_M_PER_BEAT))%8; } }
    const step=speed>(curId==='jog'?1.7:2.1)?'jog':'walk';
    let want=D.ride?'ride':D.on?MOVES[D.move].id:P.y>.02?'pump':D.flag?'flag':P.walking?step:P.phone?'phone':P.hands?'cheer':S.section==='break'||S.energy<.3?'idle':'stomp';
    // one change at a time: a running blend is turned round or finished (faster), never cut
    const beatOf=id=>id==='walk'||id==='jog'?gait:id==='idle'||id==='phone'?S.beat*.5:S.beat, full=D.on?.82+.18*D.groove:1, busy=want!==curId;
    if(blend>=1){ if(busy&&amp<.995)amp=Math.min(1,amp+dt*5); else if(busy){ prevId=curId; curId=want; blend=0; } else amp+=(full-amp)*Math.min(1,dt*4); }
    else if(want===prevId&&blend<.5){ prevId=curId; curId=want; blend=1-blend; }
    blend=Math.min(1,blend+dt*(busy&&blend<1?8:4.5)); const e=blend*blend*(3-2*blend);
    const A=D.pose; A.dance=ID[curId]; A.prev=blend<1?ID[prevId]:ID.idle; A.blend=blend<1?e:amp; A.beat=beatOf(curId); A.prevBeat=blend<1?beatOf(prevId):S.beat*.5; A.x=P.x; A.z=P.z; A.y=P.y; { const u=turnAt(curId,A.beat), v=blend<1?turnAt(prevId,A.prevBeat):0, k=blend<1?e:1, c=Math.cos(u)*k+Math.cos(v)*(1-k), q=Math.sin(u)*k+Math.sin(v)*(1-k); A.yaw=P.faceYaw+Math.PI+Math.atan2(q,c+1e-3); } A.visible=crowd&&P.thirdK>.35; A.flag=D.flag; A.carrier=D.ride;
  };
  D.pose={x:0,z:0,y:0,yaw:0,dance:0,prev:0,blend:1,beat:0,prevBeat:0,visible:false,flag:0,carrier:false};
  return D;
}
