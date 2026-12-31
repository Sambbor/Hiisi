// Boot, game loop, audience energy, UI.
import { createCtx, createPost, syncUniforms } from './engine.js';
import { createPlayer } from './player.js';
import { createDance, MOVES } from './dance.js';
import { createHall } from './hall.js';
import { createDrones, createRain } from './sky.js';
import { bakeSteps } from './dances.js';
import { createEvening } from './evening.js';
import { createSleep } from './sleep.js';
import { createFohUi } from './foh-ui.js';
import { ID } from './dances.js';
import { probe, guessTier, breathe, createWarm, createGovernor, LADDER } from './boot.js';
const $=id=>document.getElementById(id), store={ get(k,d){ try{ return localStorage.getItem('hiisi-'+k)??d; }catch{ return d; } }, set(k,v){ try{ localStorage.setItem('hiisi-'+k,v); }catch{} } };
const touch=matchMedia('(pointer:coarse)').matches, less=matchMedia('(prefers-reduced-motion:reduce)').matches;
const SEC={ intro:'Avaus', break:'Katko', build:'Nostatus', drop:'Pudotus', raw:'Raaka', drop2:'Loppunousu', gate:'', warm:'Lämppäri', hush:'', dawn:'Aamu' };
const FX=[['flames','Liekit'],['lasers','Laserit'],['co2','Savu'],['fireworks','Raketit'],['confetti','Konfetti'],['strobe','Strobo'],['blinder','Sokaisu'],['blackout','Pimennys'],['drones','Droonit'],['roar','Hirvi']];
const SFX={ flames:'flame', co2:'co2', fireworks:'firework', confetti:'confetti', roar:'elk' };
let msgT; function say(t,ms=4200){ $('msg').textContent=t; $('msg').hidden=false; clearTimeout(msgT); msgT=setTimeout(()=>$('msg').hidden=true,ms); }
const fail=e=>{ console.error(e); $('enter').textContent='Ei käynnisty'; $('enter').disabled=true; $('gate').querySelector('p').textContent='3D-grafiikka ei käynnistynyt tässä selaimessa. Kokeile uusinta Chromea, Edgeä tai Safaria ja varmista, että laitteistokiihdytys on päällä.'; };

(async()=>{ try{
  const THREE=await import('../vendor/three.module.min.js');
  const [{createStage},{createWorld},{createFx},{createShow},{createAudio},{createAvatar}]=await Promise.all(['stage','world','fx','show','audio','people'].map(m=>import(`./${m}.js`)));
  // --- graphics level: measured, capped if the page died last time ('boot' stays in the store when the browser had to stop us)
  if(store.get('gen','')!=='5'){ store.set('gen','5'); if(!touch&&store.get('tier','auto')==='low')store.set('tier','auto'); }
  const tierPref=store.get('tier','auto'), died=store.get('boot',''), chip=probe(); $('tier').value=tierPref; if(!chip.ok)throw new Error('WebGL2 puuttuu');
  let tier=tierPref; if(tierPref==='auto'){ tier=guessTier(chip,touch); const cap=store.get('cap',''); if(cap&&LADDER.indexOf(cap)<LADDER.indexOf(tier))tier=cap; }
  if(died){ const k=Math.max(0,Math.min(LADDER.indexOf(tier),LADDER.indexOf(died)-1)); tier=LADDER[k]; store.set('cap',tier); if(tierPref!=='auto'){ store.set('tier','auto'); $('tier').value='auto'; } }
  if(chip.soft||tier==='mini'||died){ $('slow').textContent=chip.soft?'Selaimen laitteistokiihdytys on pois päältä, joten peli piirretään prosessorilla ja se näyttää karulta. Kytke kiihdytys päälle selaimen asetuksista kohdasta Järjestelmä ja käynnistä selain uudelleen.':died?'Edellinen kerta jumittui, joten peli avataan nyt kevyempänä.':'Tällä koneella on hidas näytönohjain, joten peli avataan kevyimpänä versiona.'; $('slow').hidden=false; }
  store.set('boot',tier); let bootT=0; const alive=()=>{ if(bootT>=0){ bootT=-1; store.set('boot',''); } }, risky=()=>{ bootT=0; store.set('boot',tier); }; addEventListener('pagehide',()=>store.set('boot',''));
  const btn=$('enter'), pr={ audio:0, prep:0 }; let ready=false, hold=true; const showP=()=>{ if(!ready)btn.textContent=`Ladataan ${Math.round(Math.min(pr.audio*.45+pr.prep*.55,.99)*100)} %`; }, prep=async v=>{ pr.prep=v; showP(); await breathe(); };
  let audio=null; const audioP=createAudio({ base:'audio/', onProgress:p=>{ pr.audio=(typeof p==='number'?p:p.progress||0); showP(); } });
  const ctx=createCtx(THREE,$('c'),tier), {S,Q,camera,renderer,scene}=ctx, warm=createWarm(THREE,ctx);
  await prep(.02); { const g=bakeSteps(THREE); let r; while(!(r=g.next()).done){ await breathe(); } ctx.danceTex=r.value; } await prep(.05);
  const post=createPost(THREE,ctx), world=createWorld(THREE,ctx); await prep(.16);
  // --- two venues, each built the first time it is visited
  const VENUES={}; let stage, fx, show, venue='';
  async function prepVenue(v,onP){ if(VENUES[v])return; const b=buildVenue(v); await breathe(); await warm([b.stage.group,b.fx.group],onP); b.fx.setLoad(ctx.load|0); }
  function buildVenue(v){ const hall=v==='hall', st=hall?createHall(THREE,ctx):createStage(THREE,ctx), f=createFx(THREE,ctx,st.anchors), s=createShow(THREE,ctx,f); let gT=0;
    if(hall){ f.salvo=()=>{ if(S.time>gT){ gT=S.time+1.4; f.gerbs(11,1.5); } }; f.firework=()=>{}; f.comets=()=>{}; const m=f.mines; f.mines=(a,k=1,b,c)=>m(a,k*.6,b,c); } // no rockets under a roof: fountains instead
    st.group.visible=f.group.visible=false; scene.add(st.group,f.group); return VENUES[v]={ stage:st, fx:f, show:s }; }
  const drones=createDrones(THREE,ctx), rain=createRain(THREE,ctx); scene.add(world.group,drones.mesh,rain.mesh);
  const P=createPlayer(THREE,ctx,$('c'),$('stick')), avatar=createAvatar(THREE,ctx); scene.add(avatar.group);
  P.setWheel(world.wheel);

  // --- the whole evening: path and gate are built when the mode is first chosen
  let path=null, night=false; async function needPath(onP){ if(path)return; const p=createPathFn(THREE,ctx); await breathe(); await warm([p.group],onP); if(!path){ path=p; scene.add(path.group); } }
  const {createPath:createPathFn}=await import('./path.js');

  // --- size and adaptive resolution
  const px0=Math.min(devicePixelRatio||1,Q.px); let scale=px0; ctx.load=0;
  function resize(){ const w=innerWidth,h=innerHeight; if(!w||!h)return; renderer.setPixelRatio(scale); renderer.setSize(w,h,false); post.setSize(Math.round(w*scale),Math.round(h*scale)); camera.aspect=w/h; camera.updateProjectionMatrix(); }
  addEventListener('resize',resize); resize();
  const gov=createGovernor({ touch, tier, start:(k=>k[0]===tier?Math.max(0,+k[1]-1):0)(store.get('gov','').split(':')), giveUp(){ const k=LADDER.indexOf(tier); if(k>0&&tierPref==='auto'&&!touch){ store.set('cap',LADDER[k-1]); store.set('gov',''); say('Peli on raskas tälle koneelle. Kun lataat sivun uudelleen, se avautuu kevyempänä.',9000); } },
    apply(f,l,i){ store.set('gov',tier+':'+i); ctx.load=l; world.setLoad(l); for(const k in VENUES)VENUES[k].fx.setLoad(l); const s=px0*f; if(Math.abs(s-scale)>.005){ scale=s; resize(); } } });

  // --- audio
  let inside=false, loadingOwn=false; audio=await audioP;
  if(audio.canListenTab){ $('tab0').hidden=$('tab1').hidden=false; }
  if(audio.canLookAhead){ $('look0l').hidden=$('look1l').hidden=false; }
  audio.onliveend=msg=>{ label(); say(msg||'Äänen kuuntelu päättyi.',6000); };
  const audioReady=()=>audio.ready.then(()=>{
    for(const select of trackMenus)select.disabled=false;
    if(night)preload(); else gateStatus();
  }).catch(e=>{ console.error(e); btn.disabled=false; if(night)setNight(false); btn.textContent='Astu kentälle'; say('Hiiden biisi ei latautunut. Voit tuoda oman biisin.'); });
  await prep(.18);
  const vol=+store.get('vol',.85); $('vol').value=vol; audio.setVolume(vol);
  const setSync=ms=>{ ms=Math.max(-200,Math.min(200,Math.round(ms))); $('sync').value=ms; $('syncv').textContent=(ms>0?'+':'')+ms+' ms'; audio.setLiveLatency?.(ms/1000); store.set('sync',ms); };
  setSync(+store.get('sync','0')||0); $('sync').oninput=e=>setSync(+e.target.value);
  let lookAheadPref=!!audio.canLookAhead&&store.get('lookahead','0')==='1';
  const setLookAhead=(v,notify)=>{ lookAheadPref=!!v&&!!audio.canLookAhead; $('look0').checked=$('look1').checked=lookAheadPref; store.set('lookahead',lookAheadPref?1:0); if(notify&&audio.liveSource==='tab')say('Paina "Jaa välilehden ääni" uudelleen vaihtaaksesi 2,4 s synkkapuskurin tilaa.',6000); };
  setLookAhead(lookAheadPref,false); $('look0').onchange=e=>setLookAhead(e.target.checked,false); $('look1').onchange=e=>setLookAhead(e.target.checked,true);

  // --- audience energy
  let mood=.2, awakeUntil=-1, combo=0, lastHitBeat=-9, hitT=0, bannerT=0; const cool={};
  const hit=t=>{ $('hit').textContent=t; hitT=1.1; };
  const score=(t,n)=>{ hit(n>2?`${t} × ${n}`:t); if(E.on&&n>0){ E.stats.hits++; E.stats.combo=Math.max(E.stats.combo,n); } };
  const banner=t=>{ $('banner').textContent=t; $('banner').classList.add('on'); bannerT=2.6; };
  P.onJump=()=>{ if(!inside||S.view!=='crowd')return; const err=S.beatPhase>.5?S.beatPhase-1:S.beatPhase, sec=Math.abs(err)*60/(S.bpm||150), bi=Math.round(S.beat); if(bi===lastHitBeat)return;
    if(sec<.09){ combo=bi-lastHitBeat<=4?combo+1:1; lastHitBeat=bi; mood+=(sec<.045?.022:.013)*(1+Math.min(1,combo/16)); if(E.on){ E.stats.hits++; E.stats.combo=Math.max(E.stats.combo,combo); } }
    else combo=0; };
  // --- evening mode
  let whisT, helpT=0; const autoSfx={}; const whisper=t=>{ $('whisper').textContent=t; $('whisper').classList.add('on'); clearTimeout(whisT); whisT=setTimeout(()=>$('whisper').classList.remove('on'),4600); };
  const SKIP={ walk:'Ohita polku', warm:'Siirry pääsettiin', main:'Siirry auringonnousuun' };
  const lateD={}, Z=createSleep(ctx,lateD,audio,{ whisper, stomp:MOVES.findIndex(m=>m.id==='stomp'), stompId:ID.stomp,
    quiet(){ P.exitWheel(); if(E.on){ S.fill=1; if(P.z>75){ P.x=0; P.z=47; P.yaw=P.faceYaw=0; P.pitch=.25; } } /* the dark carries latecomers to the field */ if(S.view!=='crowd')setView('crowd'); D.stop(); if(D.ride)D.setRide(); P.hands=P.phone=false; if(document.pointerLockElement&&touch)document.exitPointerLock(); $('msg').hidden=true; helpT=.01; },
    help(){ help(touch?'Paina Vasen ja Oikea vuorotellen, kun palkki osuu alareunaan ja maa sykkii.':'Paina nuolta vasemmalle ja oikealle vuorotellen, kun palkki osuu alareunaan ja maa sykkii.'); },
    sleeping(on){ P.upT=on; $('hud').classList.toggle('sleeping',on); $('sec').textContent=on?'Hiisi nukkuu':''; }, pulse(v,beat){ $('pulse').style.opacity=v.toFixed(3); if(beat&&touch&&beat!==buzz){ buzz=beat; try{ navigator.vibrate?.(28); }catch{} } },
    awake(){ calmDown(); mood=1.1; if(E.on)E.stats.hits++; } }); let buzz=0;
  const E=createEvening(ctx,P,audio,{ whisper, banner,
    phase(p){ const h=$('hud').classList; h.toggle('walk',p==='walk'); h.toggle('evening',p!=='off'); h.toggle('dawn',p==='dawn'||p==='over'); foh?.setEvening(p!=='off'); if(p==='dawn'){ P.exitWheel(); D.stop(); if(D.ride)D.setRide(); } $('skip').hidden=!SKIP[p]; $('skip').textContent=SKIP[p]?SKIP[p]+(touch?'':' (N)'):''; $('again').textContent=p==='off'?'Aloita koko ilta':'Lopeta ilta'; if(p==='walk')help(touch?'Vedä vasemmalta: kävele ääntä kohti. Vedä oikealta: katsele ympärillesi.':'Kävele ääntä kohti: W ja hiiri. Shift juoksee.'); if(p==='warm')help(HELP.crowd); if(p==='main')help('Yö on sinun. Valot ja Kopteri aukeavat vasemmalta alhaalta.'); },
    gate(){ banner('Tervetuloa Hiiteen'); path.pass?.(); }, roar(){ autoSfx.roar=S.time+4; S.roarWant=1; },
    end(s){ if(document.pointerLockElement)document.exitPointerLock(); D.stop(); const L=[s.metres>20?`Kävelit ${Math.round(s.metres/10)*10} metriä.`:'',s.hits>1?`Osuit tahtiin ${s.hits} kertaa, paras putki ${s.combo}.`:'',s.awake>1?`Hiisi heräsi ${s.awake} kertaa.`:s.awake?'Hiisi heräsi.':''].filter(Boolean); $('endt').replaceChildren(...L.map(t=>{ const p=document.createElement('p'); p.textContent=t; return p; })); $('end').hidden=false; $('e-stay').focus({preventScroll:true}); } },Z);
  const calmDown=()=>{ S.awake=0; awakeUntil=-1; mood=.2; M.sec=''; }; // the beat counter restarts, so an old awakening must not linger
  const resetArc=()=>{ for(const v of Object.values(VENUES))v.show.resetArc?.(); };
  // The track and evening pack can finish in either order.
  let eveningProgress=null, songProgress=null, songRequest=0;
  const trackMenus=[$('track0'),$('track1')];
  function gateStatus(){
    if(!ready||inside||!audio.isReady)return;
    const loadingSong=songProgress!==null, loadingNight=night&&eveningProgress!==null;
    btn.disabled=loadingSong||loadingNight;
    if(loadingSong)btn.textContent=`Ladataan biisiä ${Math.round(songProgress*100)} %`;
    else if(loadingNight)btn.textContent=`Ladataan iltaa ${Math.round(eveningProgress*100)} %`;
    else btn.textContent=night&&!audio.isEvening?'Yritä uudelleen':TXT[night?'night':venue][1];
  }
  async function preload(){
    if(!audio.isReady||eveningProgress!==null)return;
    if(audio.isEvening){ gateStatus(); return; }
    eveningProgress=0; gateStatus();
    try{ await audio.loadEvening(p=>{ eveningProgress=p; gateStatus(); }); }
    catch(e){ console.error(e); if(night&&!inside)say('Illan musiikki ei latautunut. Valitse kenttä tai halli, tai yritä uudelleen.'); }
    finally{ eveningProgress=null; gateStatus(); }
  }
  function syncMenus(id){
    $('track0').value=id;
    $('track1').value=audio.live||audio.duration?'':id;
  }
  async function chooseTrack(id){
    const request=++songRequest;
    for(const select of trackMenus)select.value=id;
    songProgress=0; gateStatus();
    if(inside) say('Ladataan biisiä…',60000);
    try{
      const selected=await audio.selectTrack(id,p=>{
        if(songProgress!==null&&$('track0').value===id){ songProgress=p; gateStatus(); }
      });
      if(!selected||request!==songRequest)return;
      resetArc();
      if(!inside)return;
      if(audio.live||audio.duration){
        vibe(false,true); calmDown(); audio.useBuiltIn('intro');
      }
      label();
      say(`Pääsetti · ${audio.trackName}`,2300);
    }catch(e){
      if(request===songRequest){ console.error(e); say('Biisi ei latautunut. Yritä uudelleen.'); }
    }finally{
      if(request===songRequest){ songProgress=null; syncMenus(audio.trackId); gateStatus(); }
    }
  }
  for(const select of trackMenus){
    select.replaceChildren(...audio.tracks.map(t=>new Option(`${t.title} · ${t.bpm} BPM`,t.id)));
    select.onchange=()=>{ chooseTrack(select.value); select.blur(); };
  }
  const prompt=new Option('Valitse biisi','');
  prompt.disabled=true;
  $('track1').prepend(prompt);
  syncMenus(audio.trackId);
  // --- dance game widgets
  const flash=(el,ok)=>{ el.classList.remove('hit','miss'); el.classList.add(ok?'hit':'miss'); setTimeout(()=>el.classList.remove('hit','miss'),110); };
  const D=createDance(ctx,P,audio,{ crowdFx:(...a)=>fx.crowdFx(...a) },{ mood:v=>{ mood+=v; }, hit:score, banner, best:n=>{ store.set('best',n); },
    note:f=>{ const e=document.createElement('div'); e.className='note '+f; $(f==='R'?'colR':'colL').append(e); return e; }, free:e=>e.remove(), place:(e,k)=>{ e.style.transform=`translateY(${(k*112).toFixed(1)}px)`; e.style.opacity=k>1.02?.3:1; },
    press:(f,ok)=>{ if(f!=='R')flash($('footL'),ok); if(f!=='L')flash($('footR'),ok); },
    dance:(on,i)=>{ $('dance').hidden=!on; $('hud').classList.toggle('dancing',on); [...$('chips').children].forEach((b,k)=>b.setAttribute('aria-pressed',on&&k-1===i)); if(on)help(touch?'Paina Vasen tai Oikea, kun palkki osuu alareunaan. Kahdeksan putkeen avaa ringin.':'Paina nuolta vasemmalle tai oikealle, kun palkki osuu alareunaan. Ylös ja alas vaihtaa tanssin, Q lopettaa.'); else helpT=.01; } });
  Object.setPrototypeOf(lateD,D); for(const k of ['script','onStep','move'])Object.defineProperty(lateD,k,{ get:()=>D[k], set:v=>{ D[k]=v; } });
  D.best=+store.get('best',0)||0;
  { const b=document.createElement('button'); b.className='stop'; b.textContent='Lopeta'; b.onclick=D.stop; $('chips').append(b); MOVES.forEach((m,i)=>{ const c=document.createElement('button'); c.textContent=m.name; c.onclick=()=>D.start(i); $('chips').append(c); }); }
  for(const f of ['L','R']) $('foot'+f).addEventListener('pointerdown',e=>{ e.preventDefault(); D.step(f); });
  // put Hiisi to sleep: only with the festival's own song, on the field
  function nap(){ if(!inside||E.on||Z.on||S.hall)return; if(audio.live||audio.state().custom){ say('Hiisi nukahtaa vain omaan biisiinsä. Palaa Hiiden biisiin asetuksista.'); return; } if(Z.start())say('Hiisi nukahtaa kohta. Kuuntele.',2600); }
  function fire(name){ if(E.phase==='walk'||Z.on&&Z.phase!=='fall')return; if(S.calm&&name==='strobe'){ say('Strobo on pois päältä, koska rauhalliset valot on valittu.'); return; }
    if(S.hall&&name==='drones') stage.boost(); else if(S.hall&&name==='fireworks'){ fx.gerbs(13,2.4); fx.mines('out',1.2,.06); fx.mines('all',1.4,0,1.3); } else if(name==='drones'){ if(!drones.active){ drones.start(64); if(S.view==='drone')P.skyShot(); } } else fx.trigger(name,1); if(SFX[name]&&name!=='roar')audio.sfx(SFX[name]); const el=$('p-'+name); if(el){ el.classList.add('hot'); setTimeout(()=>el.classList.remove('hot'),220); }
    if((cool[name]||0)<S.time){ cool[name]=S.time+5; mood+=.035; } }

  // --- views and buttons
  const VIEWS=['crowd','foh','drone'];
  const HELP={ crowd:touch?'Vedä vasemmalta: kävele. Vedä oikealta: katso. Paina Tanssi, niin pääset hakkaamaan.':'WASD kävelee, hiiri kääntää katsetta, välilyönti hyppää. Paina Q, niin pääset hakkaamaan.',
    foh:touch?'Olet valotornissa. Pidä Laserit, Strobo, Sokaisu tai Pimennys pohjassa, niin tehoste jatkuu. Tahti odottaa seuraavaa iskua.':'Olet valotornissa. Pidä 2, 6, 7 tai 8 pohjassa, niin tehoste jatkuu. Shift + numero odottaa iskua, välilyönti on Drop-isku.',
    drone:'Kuvakopteri lentää itse. Näpäytä, niin kuvakulma vaihtuu.' };
  const canPlay=()=>!(E.phase==='walk'||Z.on&&Z.phase!=='fall');
  function setView(v){ if(v==='dj')v='foh'; if((E.phase==='walk'||Z.on&&Z.phase!=='fall')&&v!=='crowd')return; foh.releaseAll(); D.stop(); if(v!=='crowd'){ P.exitWheel(); if(D.ride)D.setRide(); } S.view=v; VIEWS.forEach(x=>$('v-'+x).setAttribute('aria-pressed',x===v)); $('acts').hidden=v!=='crowd'; $('foh').hidden=v!=='foh'; if(v==='foh'){ P.resetFoh(true); foh.sync(); } if(v!=='crowd'){P.phone=P.hands=false;} if(v==='drone')P.cut();
    if(v!=='crowd'&&document.pointerLockElement)document.exitPointerLock(); audio.setPlace?.(v); help(E.on&&v==='foh'?(touch?'Olet valotornissa. Pidä Laserit, Strobo, Sokaisu tai Pimennys pohjassa. Illan ohjelma soi itsestään.':'Olet valotornissa. Pidä 2, 6, 7 tai 8 pohjassa, välilyönti on Drop-isku. Illan ohjelma soi itsestään.'):HELP[v]); }
  function help(t){ $('help').textContent=t; $('help').style.opacity=1; helpT=8; }
  VIEWS.forEach(v=>$('v-'+v).onclick=()=>setView(v));
  const MUS=[['break','Katko','Q'],['build','Nostatus','W'],['drop','Pudotus','E'],['raw','Raaka','R']];
  const M={ sec:'', b0:0, until:-1 };
  const queue=k=>{ if(E.on||Z.on)return; if(V.on&&(audio.live||audio.soft)){ const b=st.beat*(st.bpm<100?2:1); V.sec=k; V.b0=Math.floor(b); V.hold=b+(k==='build'?16:64); V.slot=Math.floor(b/8); return; }
    if(audio.live||audio.soft){ M.sec=k; M.b0=Math.floor(S.beat); M.until=S.beat+(k==='build'?16:64); return; } audio.queue(k); };
  const onFx=(n,k)=>{ if(!inside||E.phase==='walk'||!SFX[n]||(autoSfx[n]||0)>S.time)return; autoSfx[n]=S.time+.7; audio.sfx(S.hall&&n==='roar'?'swan':SFX[n],{gain:n==='roar'?.5*k:.45*Math.min(1,k||1)}); };
  const foh=createFohUi($('foh'),{ ctx, getShow:()=>show, getFx:()=>fx, fire, queue, FX, MUS, onAutoChange:v=>{ $('auto').checked=v; },
    onHold:(k,on)=>{ if(!on)return; if(!canPlay())return false; if((cool[k]||0)<S.time){ cool[k]=S.time+5; mood+=.035; } },
    onDropHit:()=>{ if(!canPlay())return; fx.dropHit(S.hall); if((cool.drophit||0)<S.time){ cool.drophit=S.time+5; mood+=.035; } } });
  const holdBtn=(id,on,off)=>{ const b=$(id); b.addEventListener('pointerdown',e=>{e.preventDefault();on();}); if(off)for(const n of ['pointerup','pointercancel','pointerleave'])b.addEventListener(n,off); };
  const togWheel=()=>{ if(!P.wheel){ if(!P.nearWheel||!canPlay())return; D.stop(); if(D.ride)D.setRide(); D.flag=P.flag=0; P.hands=P.phone=false; if(P.enterWheel())help(touch?'Olet maailmanpyörässä. Katsele ympärillesi vetämällä ruutua.':'Olet maailmanpyörässä. Katsele ympärillesi hiirellä tai nuolilla, T tai Esc poistuu.'); } else P.exitWheel(); };
  holdBtn('a-jump',()=>{ if(!P.wheel)P.jump(); }); const togHands=()=>{ if(!P.wheel)P.hands=!P.hands; }, togPhone=()=>{ if(!P.wheel)P.phone=!P.phone; }, togFlag=()=>{ if(!P.wheel)P.flag=D.setFlag(); }, togCam=()=>{ if(!P.dancing&&!P.wheel)P.third=!P.third; }; $('a-hands').onclick=togHands; $('a-phone').onclick=togPhone; $('a-dance').onclick=()=>{ if(!P.wheel)D.start(); }; $('a-shout').onclick=D.shout; $('a-pit').onclick=()=>{ if(!P.wheel)D.pit(); }; $('a-ride').onclick=()=>{ if(!P.wheel)D.setRide(); }; $('a-wheel').onclick=togWheel; $('a-flag').onclick=togFlag; $('a-nap').onclick=()=>{ if(!P.wheel)nap(); }; $('cam').onclick=togCam;
  const wheelLockIds=['a-dance','a-pit','a-ride','a-flag','a-phone','a-hands','a-nap','a-jump']; let wasWheel=false;
  $('c').addEventListener('click',()=>{ if(inside&&S.view==='drone')P.cut(); });
  addEventListener('keydown',e=>{ if(!inside||!$('end').hidden||e.ctrlKey||e.metaKey||/INPUT|SELECT/.test(e.target.tagName)&&e.target.type!=='checkbox')return; const c=e.code;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(c)){ e.preventDefault(); if(document.activeElement!==document.body)document.activeElement.blur(); }
    if(!e.repeat&&c==='KeyN'&&E.on&&!$('skip').hidden){ $('skip').click(); return; }
    if(!e.repeat){ if(E.phase==='walk'&&!['KeyF','KeyE','KeyH','Space'].includes(c)){ P.key(c,true); return; } const late=e.shiftKey||/^Numpad\d$/.test(c)&&e.getModifierState('NumLock')&&!/^\d$/.test(e.key); if(S.view==='foh'&&foh.onKey(c,late))return; const n=/^(Digit|Numpad)([0-9])$/.exec(c); if(n)fire(FX[(+n[2]+9)%10][0]); if(c==='KeyB')tap(e); if(c==='KeyH')$('hud').classList.toggle('idle');
      if(S.view==='crowd'){
        if(c==='KeyT'){ togWheel(); return; }
        if(P.wheel){ if(c==='Escape'){ P.exitWheel(); return; } if(c==='KeyR')D.shout(); }
        else {
          if(c==='KeyQ'){ D.toggle(); return; } if(c==='KeyR')D.shout(); if(c==='KeyF')togPhone(); if(c==='KeyG')togFlag(); if(c==='KeyC')togCam();
          if(D.on){ if(c==='ArrowLeft'||c==='KeyA')D.step('L'); if(c==='ArrowRight'||c==='KeyD')D.step('R'); if(c==='Space')D.step('B'); if(c==='ArrowUp')D.cycle(-1); if(c==='ArrowDown')D.cycle(1); if(c==='Escape')D.stop(); return; }
          if(c==='Space')P.jump(); if(c==='KeyE')togHands(); if(c==='KeyX')D.pit(); if(c==='KeyZ')nap(); if(c==='KeyV')D.setRide();
        } } }
    P.key(c,true); });
  addEventListener('keyup',e=>{ foh.onKeyUp(e.code); P.key(e.code,false); });
  addEventListener('blur',()=>foh.releaseAll());
  document.addEventListener('visibilitychange',()=>{ if(document.hidden)foh.releaseAll(); });
  $('full').onclick=()=>{ if(document.fullscreenElement)document.exitFullscreen(); else document.documentElement.requestFullscreen?.()?.catch(()=>say('Koko näyttö ei ole käytettävissä tässä näkymässä.')); };
  $('gear').onclick=()=>{ const h=$('set').hidden; $('set').hidden=!h; $('gear').setAttribute('aria-expanded',h); };
  $('vol').oninput=e=>{ audio.setVolume(+e.target.value); store.set('vol',e.target.value); };
  $('tier').onchange=e=>{ store.set('tier',e.target.value); say('Grafiikkataso vaihtuu, kun lataat sivun uudelleen.'); };
  const wet=v=>{ rain.on=v; $('rain').checked=v; store.set('rain',v?1:0); }; wet(store.get('rain','0')==='1'); $('rain').onchange=e=>wet(e.target.checked);
  $('auto').onchange=e=>{ show.auto=e.target.checked; foh.sync(); };
  const TXT={ field:['Suomalainen yö, kivikehä ja lava, jolla herää Hiiden hirvi. Tanssi hakkenia yleisössä, ohjaa valoja tornista tai katso kuvakopterista.','Astu kentälle','Hiiden kenttä'], hall:['Pimeä kivihalli mustan joen rannalla. Lavalla nukkuu Tuonelan joutsen, ja drop avaa sen siivet.','Astu halliin','Tuonela'], night:['Yksi kokonainen ilta: metsäpolku hämärässä, lämppäri, pääsetti yöllä ja auringonnousu lavan takaa. Kestää noin 10 minuuttia.','Lähde polulle','Koko ilta'] };
  function setVenue(v){ if(v===venue)return; for(const k in VENUES){ VENUES[k].stage.group.visible=VENUES[k].fx.group.visible=k===v; } S.hall=v==='hall'; $('a-nap').hidden=S.hall; const V0=VENUES[v]||buildVenue(v); V0.stage.group.visible=V0.fx.group.visible=true; venue=v; stage=V0.stage; fx=V0.fx; show=V0.show; fx.onEvent=onFx; show.auto=$('auto').checked; world.outdoor.visible=!S.hall; S.roar=S.roarNow=0;
    if(S.hall)drones.mesh.visible=false; $('rainl').hidden=S.hall; foh.setVenue(S.hall); audio.setRoom(S.hall); store.set('venue',v);
    pick(v); $('swap').textContent='Siirry: '+TXT[v==='hall'?'field':'hall'][2]; }
  function pick(v){ $('intro').textContent=TXT[v][0]; if(!btn.disabled)btn.textContent=TXT[v][1]; for(const k of ['night','field','hall'])$('ve-'+k).setAttribute('aria-pressed',k===v); store.set('venue',v); }
  // start screen choice: the evening uses the field plus the forest path
  async function setNight(on,onP){ if(on){ await prepVenue('field',onP); await needPath(onP); } night=on; if(on){ setVenue('field'); pick('night'); E.preview(true); preload(); } else { E.preview(false); if(!E.on)pick(venue); gateStatus(); } }
  const veil=(t,f)=>{ if(!$('fade').hidden)return; $('fade').hidden=false; $('fade').textContent=t; setTimeout(async()=>{ hold=true; risky(); try{ await f(p=>{ $('fade').textContent=`${t} ${Math.round(p*100)} %`; }); }catch(e){ console.error(e); say('Tätä ei saatu auki. Kokeile kevyempää grafiikkaa.'); } hold=false; gov.pause(1.5); setTimeout(()=>{ $('fade').hidden=true; },500); },80); };
  function rouse(){ if(!Z.on)return; Z.cancel(); if(!E.on)audio.start('intro'); }
  function travel(v){ if(v===(night&&!inside?'night':venue)||!$('fade').hidden)return; rouse(); if(!inside&&(v==='night'||night)){ veil(TXT[v][2],async p=>{ if(v==='night')await setNight(true,p); else { await prepVenue(v,p); setNight(false); setVenue(v); pick(v); gateStatus(); } }); return; } if(E.on){ E.stop(); calmDown(); audio.start('intro'); } veil(TXT[v][2],async p=>{ await prepVenue(v,p); setVenue(v); if(inside)setTimeout(()=>banner(TXT[v][2]),500); }); }
  for(const k of ['night','field','hall'])$('ve-'+k).onclick=()=>travel(k); $('swap').onclick=()=>{ $('set').hidden=true; $('gear').setAttribute('aria-expanded',false); travel(venue==='hall'?'field':'hall'); };
  const V1=store.get('venue','field'), W1=V1==='hall'?'hall':'field'; { const b=buildVenue(W1); await prep(.30); await warm([...post.warmables,b.stage.group,b.fx.group,world.group,avatar.group,drones.mesh,rain.mesh],p=>{ pr.prep=.30+(V1==='night'?.45:.69)*p; showP(); }); } setVenue(W1); if(V1==='night')await setNight(true,p=>{ pr.prep=.75+.24*p; showP(); }); gov.apply();
  const calm=v=>{ foh.releaseAll(); S.calm=v; $('calm0').checked=$('calm1').checked=v; foh.sync(); store.set('calm',v?1:0); }; calm(store.get('calm',less?'1':'0')==='1'); $('calm0').onchange=$('calm1').onchange=e=>calm(e.target.checked);

  // --- entering, own track
  function go(){ inside=true; $('gate').hidden=true; $('hud').hidden=false; setView('crowd'); document.activeElement?.blur(); }
  const label=()=>{
    const own=!!audio.duration||audio.live, src=audio.liveSource;
    if(own&&songProgress!==null){ ++songRequest; songProgress=null; }
    syncMenus(audio.trackId);
    $('track').textContent=src==='tab'?(audio.lookAheadActive?'Seurataan välilehden ääntä (2,4 s synkka)':'Seurataan välilehden ääntä'):src==='mic'?'Seurataan huoneen musiikkia':'Soi nyt: '+(audio.trackName||'Hiisi');
    $('tempo').hidden=$('vibel').hidden=!own||!audio.setTempo;
    $('syncl').hidden=!audio.live;
    $('mic0').classList.toggle('on',src==='mic'); $('mic1').classList.toggle('on',src==='mic');
    $('tab0').classList.toggle('on',src==='tab'); $('tab1').classList.toggle('on',src==='tab');
    $('builtin').hidden=!own;
  };
  const evening=async p=>{ Z.cancel(); P.exitWheel(); await prepVenue('field',p); await needPath(p); calmDown(); resetArc(); D.stop(); if(D.ride)D.setRide(); P.hands=P.phone=false; D.flag=P.flag=0; setVenue('field'); $('end').hidden=true; go(); E.start(); label(); };
  btn.onclick=()=>{ audio.unlock(); if(night){ if(!audio.isEvening){ preload(); return; } risky(); evening(); return; } risky(); audio.start('intro'); go(); label(); };
  const toNight=()=>{ Z.cancel(); P.exitWheel(); $('end').hidden=true; E.stop(); calmDown(); resetArc(); audio.start('intro'); label(); setView('crowd'); };
  $('skip').onclick=()=>{ $('skip').hidden=true; const w=E.phase; if(w==='walk'){ $('whisper').classList.remove('on'); veil('Portti',()=>E.skip()); } else { E.skip(); say(w==='warm'?'Pääsetti alkaa hetken päästä.':'Aamu alkaa hetken päästä.'); } document.activeElement?.blur(); };
  const again=()=>{ audio.unlock(); veil('Koko ilta',async pv=>{ try{ await audio.loadEvening(p=>{ $('fade').textContent=`Ladataan iltaa ${Math.round(p*100)} %`; }); }catch(e){ console.error(e); say('Illan musiikki ei latautunut. Yritä uudelleen.'); return; } if(E.on)E.stop(); await evening(pv); }); };
  $('again').onclick=()=>{ $('gear').click(); if(E.on)toNight(); else again(); }; $('e-stay').onclick=()=>$('end').hidden=true; $('e-new').onclick=again; $('e-night').onclick=toNight;
  async function own(file){ if(!file||loadingOwn)return; rouse(); loadingOwn=true; audio.unlock(); if(night&&!inside)setNight(false); say('Luetaan biisiä ja etsitään tahtia…',600000);
    vibe(false,true); try{ await audio.loadCustom(file,p=>say(`Etsitään tahtia… ${Math.round((typeof p==='number'?p:0)*100)} %`,600000)); E.stop(); calmDown(); resetArc(); $('end').hidden=true; if(!inside)go(); label(); say(`${audio.trackName||file.name}: ${Math.round(audio.state().bpm)} BPM.${audio.setTempo?' Jos tahti on väärin, naputa sitä '+(touch?'asetuksissa.':'B-näppäimellä.')+(audio.soft?' Yleisön menon voi nostaa asetuksista.':''):''}`,7000); }
    catch(e){ console.error(e); say(e.message||'Tiedostoa ei voitu lukea. Kokeile MP3- tai WAV-tiedostoa.',7000); } loadingOwn=false; $('file0').value=$('file1').value=''; }
  $('file0').onchange=$('file1').onchange=e=>own(e.target.files[0]); $('file0').onclick=$('file1').onclick=()=>audio.unlock();
  addEventListener('dragover',e=>e.preventDefault()); addEventListener('drop',e=>{ e.preventDefault(); own(e.dataTransfer.files[0]); });
  // --- party mode: the crowd goes for it even when the song itself was read as calm. Loud parts = drop/raw, quieter ones groove.
  const V={ on:false, sec:'intro', b0:0, max:.3, slot:-1, hold:-1 }, LVL={ drop:.95, drop2:1, raw:.88, build:.75, intro:.64, break:.28 };
  const vibe=(on,quiet)=>{ if(on&&!V.on){ V.sec='drop'; V.slot=-1; V.hold=-1; V.b0=1e9; V.max=.3; } V.on=on; $('vibe').value=on?'full':'song'; if(on&&!quiet)say('Yleisö lähtee täysillä mukaan.'); };
  function party(){ const mul=st.bpm<100?2:1, b=st.beat*mul; if(V.b0>b)V.b0=Math.floor(b); V.max=Math.max(V.max*.99995,st.energy); const rel=st.energy/V.max, slot=Math.floor(b/8);
    if(slot!==V.slot){ V.slot=slot; if(b>=V.hold){ const loud=V.sec==='drop'||V.sec==='raw', want=rel>(loud?.42:.55)?(loud?(b-V.b0>=63?(V.sec==='drop'?'raw':'drop'):V.sec):'drop'):rel>.24?'intro':'break'; if(want!==V.sec){ V.sec=want; V.b0=slot*8; } } }
    S.bpm=st.bpm*mul; S.beat=b; S.section=V.sec; S.sectionBeat=Math.max(0,b-V.b0); S.sectionLen=V.sec==='build'?16:64; S.energy=LVL[V.sec]*(.8+.2*Math.min(1,rel)); const f=b-Math.floor(b); S.kickNow=V.sec!=='break'&&Math.floor(b)!==prevBeat; S.kick=V.sec==='break'?st.kick:Math.exp(-f*3.4); if(V.sec==='build'&&S.sectionBeat>=16){ V.sec='drop'; V.b0=Math.floor(b); V.hold=b+48; } }
  $('vibe').onchange=e=>vibe(e.target.value==='full',e.target.value!=='full');
  let wasLocked=false, taps=[], tapN=0;
  const retime=o=>{ if(!audio.state().custom&&!audio.live){ say('Hiiden oman biisin tahti on aina oikein. Naputus toimii omassa biisissä ja kuuntelutilassa.'); return; } if(!audio.setTempo)return; audio.setTempo(o); D.stop(); const n=Math.round(audio.state().bpm); if(audio.soft){ vibe(true,true); say(`Tahti: ${n} BPM. Yleisö lähtee mukaan.`); } else say(`Tahti: ${n} BPM`); };
  function tap(e){ const n=e?.timeStamp||performance.now(); if(taps.length&&n-taps[taps.length-1]>2200)taps=[]; taps.push(n); if(taps.length>12)taps.shift(); const k=taps.length; if(k<4){ say(`Naputa biisin tahtia vielä ${4-k} kertaa`); return; }
    let sx=0,sy=0,sxy=0,sxx=0; taps.forEach((t,i)=>{ const y=t-taps[0]; sx+=i; sy+=y; sxy+=i*y; sxx+=i*i; }); retime({ bpm:60000/((k*sxy-sx*sy)/(k*sxx-sx*sx)), beatNow:true }); }
  $('t-half').onclick=()=>retime({factor:.5}); $('t-dbl').onclick=()=>retime({factor:2}); $('t-tap').onpointerdown=e=>{ e.preventDefault(); tap(e); }; $('t-tap').onclick=e=>{ if(e.detail===0)tap(e); };
  async function mic(){ rouse(); audio.unlock(); try{ await audio.listen(); if(night&&!inside)setNight(false); E.stop(); calmDown(); resetArc(); $('end').hidden=true; if(!inside)go(); label(); wasLocked=false; say('Kuunnellaan. Laita musiikki soimaan kaiuttimista, tahti löytyy muutamassa sekunnissa.',60000); } catch(e){ console.error(e); say(e.message||'Mikrofoni ei ole käytettävissä.',9000); } }
  async function tab(){ rouse(); audio.unlock(); try{ await audio.listenTab({ liveSfx:true, lookAhead:lookAheadPref }); if(night&&!inside)setNight(false); E.stop(); calmDown(); resetArc(); $('end').hidden=true; if(!inside)go(); label(); wasLocked=false; if(audio.lookAheadFallback)say(audio.lookAheadFallback,9000); else if(audio.lookAheadActive)say('Droppi osuu -puskuri (2,4 s) päällä! Laita musiikki soimaan välilehdeltä.',9000); else say('Välilehden ääni yhdistetty! Laita musiikki soimaan, tahti löytyy muutamassa sekunnissa.',9000); } catch(e){ console.error(e); say(e.message||'Välilehden ääntä ei saatu käyttöön.',9000); } }
  $('mic0').onclick=$('mic1').onclick=mic;
  $('tab0').onclick=$('tab1').onclick=tab;
  $('builtin').onclick=()=>chooseTrack(audio.trackId);

  // --- loop
  let st=null, last=performance.now(), prevBeat=-1, prevSec=''; S.time=20;
  function step(dt){
    S.time+=dt; st=audio.state(); S.live=!!audio.live; S.lookAhead=!!audio.lookAheadActive;
    if(inside&&st.playing){ S.beat=st.beat; S.section=st.section; S.sectionBeat=st.sectionBeat; S.sectionLen=st.sectionLen||64; S.energy=st.energy; S.kickNow=st.kickNow; S.kick=st.kick; S.bpm=st.bpm; S.kickAtk=st.kickAtk||0; S.kickSub=st.kickSub||0; S.hiRise=st.hiRise||0; S.kickRoll=st.kickRoll||0; if(V.on&&(st.custom||st.live))party();
      else if(M.sec&&(st.live||audio.soft)){ if(S.beat<M.b0-4)M.sec=''; else if(S.beat>=M.until){ if(M.sec==='build'){ M.sec='drop'; M.b0=Math.floor(S.beat); M.until=S.beat+32; } else M.sec=''; } if(M.sec){ S.section=M.sec; S.sectionBeat=Math.max(0,S.beat-M.b0); S.sectionLen=M.sec==='build'?16:64; S.energy=Math.max(S.energy,LVL[M.sec]*.85); } }
      if(M.sec==='build'||(V.on&&V.sec==='build'))S.lookAhead=true;
      Z.update(dt); E.update(dt,st); }
    else { S.beat+=dt*1.2; S.section=inside?S.section:'gate'; S.sectionBeat=S.beat%64; S.sectionLen=64; S.energy=.12; S.kickNow=false; S.kick*=Math.exp(-dt*6); S.kickAtk=S.kickSub=S.hiRise=S.kickRoll=0; }
    const bi=Math.floor(S.beat); S.newBeat=bi!==prevBeat; prevBeat=bi; S.beatInt=bi; S.beatPhase=S.beat-bi; const sb=Math.floor(S.sectionBeat); S.bar=sb>>2; S.newBar=S.newBeat&&(sb&3)===0;
    if(S.newBeat){ foh.tick(sb); foh.onBeat(); }
    S.break+=((S.section==='break'?1:0)-S.break)*Math.min(1,dt*2.5); S.build=S.section==='build'?Math.min(1,S.sectionBeat/S.sectionLen):0;
    if(S.section!==prevSec){ if(inside){ $('sec').textContent=SEC[S.section]||''; if(S.section==='drop'||S.section==='drop2'){ if(!audio.live)audio.sfx('cheer'); if(S.view==='drone')P.cut(); } MUS.forEach(m=>$('m-'+m[0]).classList.toggle('on',S.section.startsWith(m[0]))); } prevSec=S.section; }
    if(inside){ const loud=S.section==='break'||S.section==='build'; mood-=dt*.0075; if(S.view==='crowd'&&E.phase!=='walk'){ if(P.hands)mood+=dt*(loud?.022:.012); if(P.phone&&S.section==='break')mood+=dt*.022; }
      if(awakeUntil<S.beat){ if(S.awake>0)S.awake=Math.max(0,S.awake-dt); if((!audio.live&&mood>=1&&S.dawn===0||E.finale)&&S.awake===0){ awakeUntil=S.beat+64; S.awake=1; banner(S.hall?'Tuonela heräsi':'Hiisi heräsi'); audio.sfx('horn'); audio.sfx('cheer'); } else if(awakeUntil>0&&S.awake===0){ awakeUntil=-1; mood=.5; } } else mood=1;
      if(Z.on&&Z.phase!=='fall')mood=.05+.9*Z.p; mood=Math.max(.05,Math.min(1,mood)); $('fill').style.transform=`scaleX(${mood.toFixed(3)})`; }
    S.mood=mood; if(inside)audio.crowd({energy:S.energy,mood,level:1-.94*S.leave});
    if(hitT>0&&(hitT-=dt)<=0)$('hit').textContent=''; if(bannerT>0&&(bannerT-=dt)<=0)$('banner').classList.remove('on'); if(helpT>0&&(helpT-=dt)<=0)$('help').style.opacity=0;
    $('a-hands').classList.toggle('on',P.hands); if(S.newBeat&&!$('set').hidden)$('bpm').textContent=`Tahti nyt: ${Math.round(st.bpm)} BPM`; $('a-phone').classList.toggle('on',P.phone); $('a-flag').classList.toggle('on',P.flag>0); $('a-ride').classList.toggle('on',P.ride); $('cam').hidden=S.view!=='crowd'||P.dancing||P.wheel; $('cam').setAttribute('aria-pressed',P.third);
    $('a-wheel').hidden=!(P.nearWheel||P.wheel); $('a-wheel').classList.toggle('on',P.wheel);
    if(P.wheel!==wasWheel){ wasWheel=P.wheel; $('a-wheel').innerHTML=(P.wheel?'Poistu':'Pyörään')+'<kbd>T</kbd>'; for(const id of wheelLockIds)$(id).disabled=P.wheel; }
    if(st.live&&st.locked!==wasLocked){ wasLocked=st.locked; if(wasLocked)say(`Tahti löytyi: ${Math.round(st.bpm)} BPM`); }
    if(inside){ D.update(dt); Z.crowd(dt); } P.update(dt); show.update(dt);
    if(inside&&!E.on)audio.setFar?.(!S.hall&&!audio.live&&S.view==='crowd'?Math.max(P.wheelAlt*.28,Math.max(0,(P.z-148)/45)*.16):0);
    if(P.hands&&S.view==='crowd')S.hands=Math.min(1,S.hands+.25);
    camera.updateMatrixWorld(); syncUniforms(ctx); avatar.set(D.pose); avatar.update(dt); stage.update(dt); if(path){ if(S.evening)path.update(dt); else path.group.visible=false; } if(!S.hall)drones.update(dt,renderer.domElement.height); const wetOn=rain.on; if(S.hall)rain.on=false; rain.update(dt,inside?audio:null); rain.on=wetOn; S.droneShow=drones.active&&!S.hall; world.update(dt); fx.update(dt); post.update(dt); post.render();
  }
  function frame(now){ const raw=(now-last)/1000; if(raw>.25)setTimeout(()=>requestAnimationFrame(frame),40); else requestAnimationFrame(frame); last=now; if(document.hidden||hold){ gov.pause(.8); return; } // very slow machine: leave time for clicks
    if(bootT>=0&&raw<1.5&&(bootT+=raw)>7)alive(); gov.frame(raw); const dt=Math.min(.05,Math.max(.001,raw)); step(dt);
  }
  ready=true; hold=false; audioReady();
  window.__hiisi={Z,world,quality:()=>({tier,step:gov.step,scale:+scale.toFixed(2),load:ctx.load,ms:+chip.ms.toFixed(1),chip:chip.name}),get hold(){return hold},travel,E,get path(){return path},get fx(){return fx},get stage(){return stage},drones,rain,D,avatar,ctx,audio,P,foh,step,setView,fire,go};
  if(!new URLSearchParams(location.search).has('manual')) requestAnimationFrame(frame);
}catch(e){ fail(e); } })();
