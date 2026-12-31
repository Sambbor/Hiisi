// Automatic light director: picks looks per section/bar, fires pyro cues, writes palette + light state into S.
import { BEAM0, LASER0, SHEET0 } from './fx.js';
import { sat, lerp, fract, smooth, hash } from './fx-util.js';

// linear RGB pairs [A,B]
const PAL={
  fireice:[[1,.13,.012],[.03,.5,1]], toxic:[[.07,1,.03],[.75,1,.8]], bluegold:[[.015,.09,1],[1,.5,.06]], redwhite:[[1,.012,.01],[1,.8,.68]],
  ice:[[.12,.45,1],[.7,.9,1]], amber:[[1,.26,.02],[.85,.025,.008]], magcyan:[[1,.02,.36],[.01,.72,1]], aurora:[[.02,1,.36],[.24,.05,1]],
  crown:[[1,.5,.06],[.05,.42,1]], gold:[[1,.52,.07],[1,.88,.66]], bloodice:[[1,.018,.012],[.08,.55,1]], white:[[.8,.92,1],[1,.95,.88]], ember:[[1,.30,.05],[.50,.03,.55]], rose:[[1,.07,.22],[.10,.22,1]], tide:[[.01,.60,.58],[1,.42,.08]], sunup:[[1,.50,.18],[1,.30,.36]], gate:[[1,.2,.015],[.02,.42,.50]],
};
// the same looks in the hall: cold underworld colours, ultraviolet, ice, swan-beak orange
const HALL={ gate:[[1,.22,.02],[.10,.42,.75]], fireice:[[.30,.02,1],[.35,.75,1]], amber:[[.16,.02,.85],[.05,.28,.9]], toxic:[[0,.85,.75],[.75,1,1]], bluegold:[[.02,.12,1],[1,.34,.03]], crown:[[.32,.03,1],[1,.34,.03]], gold:[[1,.40,.04],[.8,.85,1]], ragna:[[1,.20,.015],[.30,.02,1]], ice:[[.10,.40,1],[.7,.88,1]], bloodice:[[1,.015,.03],[.30,.65,1]] };
// b beams, l lasers, s sheet, sp speed, v = override for the second half of the phrase, st strobe style, gap = dark off-beats
const LOOK={
  // gate / intro / break
  idle:{pal:'gate',sp:.8,b:{aim:'slow',dim:'half',int:.85,rate:.8,col:'group'},l:{pat:'sky',int:.10,col:'b',sel:'top'},s:{pat:'sky',int:.30,col:'b'},hz:1,em:1},
  omen:{pal:'amber',sp:.7,b:{aim:'scan',dim:'sixth',int:.75,rate:.7,eyes:.5},l:{},s:{},hz:.8,em:.8},
  ritual:{pal:'amber',sp:.8,b:{aim:'star',dim:'half',int:.6,rate:.8,eyes:.9},l:{pat:'lonely',int:.45,col:'a'},s:{},hz:1,em:1},
  procession:{pal:'fireice',sp:1,b:{aim:'scan',dim:'kick',int:.8,rate:1.6,eyes:1,col:'a',gt:.5},l:{pat:'sky',int:.4,col:'b'},s:{},hz:1,em:1},
  still:{pal:'ice',sp:.6,b:{aim:'cathedral',dim:'off',int:0,rate:.6},l:{},s:{pat:'single',int:.42,col:'a'},hz:.2,em:.25},
  cathedral:{pal:'ice',sp:.7,b:{aim:'cathedral',dim:'breathe',int:.62,rate:.7,col:'group',white:.12},l:{},s:{pat:'single',int:.16,col:'a'},hz:.3,em:.3},
  northern:{pal:'aurora',sp:.8,b:{aim:'fan',dim:'breathe',int:.55,rate:.7,col:'group'},l:{pat:'sky',int:.22,col:'line'},s:{pat:'sky',int:.42},hz:.4,em:.3},
  hope:{pal:'bluegold',sp:.8,b:{aim:'cathedral',aim2:'fan',dim:'breathe',int:.75,rate:.7,col:'groupInv'},l:{pat:'fan',int:.25,col:'b'},s:{pat:'liquid',int:.35,col:'a'},hz:.6,em:.6},
  // warm-up at dusk, sunrise
  porch:{pal:'ember',sp:.7,b:{aim:'wave',dim:'half',int:.60,rate:.8,col:'group'},l:{},s:{},v:{b:{aim:'fan',dim:'offbeat',int:.55}},hz:.7,em:.15},
  lounge:{pal:'rose',sp:.8,b:{aim:'scan',dim:'third',int:.70,rate:1,col:'groupInv'},l:{pat:'sky',int:.28,col:'b',sel:'top'},s:{},v:{b:{aim:'cathedral',dim:'half',int:.6}},hz:.7,em:.1},
  tide:{pal:'tide',sp:.7,b:{aim:'cathedral',dim:'breathe',int:.55,rate:.8,col:'group'},l:{},s:{pat:'liquid',int:.30,col:'a'},v:{b:{aim:'waveX',dim:'offbeat',int:.55}},hz:.7,em:.1},
  morning:{pal:'sunup',sp:.4,b:{aim:'cathedral',dim:'breathe',int:.55,rate:.4,col:'group',white:.2},l:{},s:{},hz:.35,em:.1},
  // build
  climb:{pal:'bloodice',sp:1,b:{aim:'cross',dim:'groups2',int:.8,rate:2,col:'a'},l:{pat:'narrow',int:.35,col:'b'},s:{},hz:.6,em:.6},
  // drops
  inferno:{pal:'fireice',sp:1,b:{aim:'fan',dim:'kick',int:1.05,col:'group'},l:{pat:'fan',int:.8,col:'b',sel:'low'},s:{},v:{b:{aim:'cross',dim:'alt'},l:{pat:'cross',sel:'top'}},hz:1,em:1},
  poison:{pal:'toxic',sp:1,b:{aim:'waveX',dim:'chase',int:1,col:'b',gt:.55},l:{pat:'tunnel',int:1.1,col:'a',sel:'top'},s:{pat:'tunnel',int:.28,col:'a'},v:{b:{dim:'offbeat'},l:{pat:'wave',int:1.1,sel:'low'},s:{pat:'off'}},hz:.7,em:.4},
  royal:{pal:'bluegold',sp:1,b:{aim:'star',dim:'outward',int:1.15,col:'groupInv'},l:{pat:'sky',int:.7,col:'b',sel:'top'},s:{},v:{b:{aim:'starSpin',dim:'all',int:.75},l:{pat:'converge',int:.75}},hz:1,em:.8},
  liquid:{pal:'magcyan',sp:1,b:{aim:'up',dim:'third',int:.65,col:'a',g0:0},l:{},s:{pat:'liquid',int:.58,col:'b'},v:{s:{pat:'slice',int:.6,col:'b'},b:{dim:'groups',aim:'vee'}},hz:.6,em:.3},
  storm:{pal:'bloodice',sp:1,b:{aim:'bally',dim:'alt',int:1,col:'swap',rate:7},l:{pat:'grid',int:.8,col:'b',sel:'low'},s:{},v:{b:{aim:'focus',dim:'kick'},l:{pat:'burst',int:.85,gate:'half'}},hz:.9,em:.7},
  aurora:{pal:'aurora',sp:1,b:{aim:'wave',dim:'groups',int:1.05,col:'group'},l:{pat:'wave',int:.9,col:'a',sel:'swap'},s:{pat:'wings',int:.45,col:'b'},v:{b:{aim:'crossSwap',dim:'half'},l:{pat:'vfan',int:.95,sel:'all'}},hz:.8,em:.4},
  curtain:{pal:'fireice',sp:1,b:{aim:'curtain',dim:'kick',int:.95,col:'group',width:1.2},l:{pat:'cross',int:.85,col:'b',sel:'low'},s:{},v:{b:{aim:'tunnel',dim:'inward'},l:{pat:'tunnel',sel:'outer'}},hz:1,em:1},
  // raw
  butcher:{pal:'redwhite',sp:1,b:{aim:'hard',dim:'stac',int:1.25,col:'a',rate:16,decay:26},l:{pat:'strips',int:1,col:'b',gate:'offhit',sel:'outer'},s:{},gap:1,v:{b:{dim:'groups',col:'swapAll'},l:{pat:'strips',int:1,col:'a',gate:'both',sel:'all'}},hz:.55,em:.8},
  saw:{pal:'redwhite',sp:1,b:{aim:'vee',dim:'chaseFast',int:1.25,col:'a',rate:14,decay:24},l:{pat:'chase',int:1.3,col:'a',gate:'both'},s:{},gap:1,v:{b:{dim:'sparkle',col:'b'},l:{pat:'burst',gate:'q',int:1}},hz:.45,em:.8},
  guillotine:{pal:'bloodice',sp:1,b:{aim:'crowd',dim:'gate',int:.9,col:'a',rate:12,g0:.3,decay:26},l:{pat:'cross',int:.9,col:'b',gate:'offhit',sel:'top'},s:{pat:'slice',int:.5,col:'b',gate:1},gap:0,v:{b:{aim:'cross',dim:'offbeat'},s:{pat:'vert',int:.28,col:'a'}},hz:.5,em:.6},
  // finale
  ragnarok:{pal:'fireice',sp:1,b:{aim:'fan',dim:'kick',int:1.15,col:'tri',eyes:1},l:{pat:'fan',int:.8,col:'line'},s:{},v:{b:{aim:'crossSwap',dim:'all',int:.9},l:{pat:'sky',int:.9}},hz:1,em:1},
  crown:{pal:'crown',sp:1,b:{aim:'cathedral',dim:'kick',int:1.15,col:'group'},l:{pat:'sky',int:.7,col:'emit'},s:{},v:{b:{aim:'star',dim:'outward'},l:{pat:'converge'}},hz:1.1,em:1},
};
const DROPS=[['inferno','royal','poison','liquid'],['curtain','aurora','storm','royal'],['inferno','liquid','aurora','storm']], RAWS=[['butcher','saw','guillotine'],['guillotine','butcher','saw']],
  FINAL=[['ragnarok','royal','aurora','crown'],['ragnarok','poison','storm','crown']], BREAKS=[['still','cathedral','northern','hope'],['still','northern','cathedral','hope']];

// --- what the lighting director can pick at the FOH desk (names for the UI, a/b = preview colours made from the real palette)
const hex=c=>'#'+c.map(v=>Math.round(255*Math.pow(sat(v),1/2.2)).toString(16).padStart(2,'0')).join('');
export const PALETTES=[['fireice','Tuli'],['aurora','Revontuli'],['bloodice','Veri'],['gold','Kulta'],['toxic','Myrkky'],['bluegold','Sini'],['magcyan','Neon'],['redwhite','Puna'],['crown','Kruunu'],['white','Valko']].map(([id,name])=>({ id, name, a:hex(PAL[id][0]), b:hex(PAL[id][1]) }));
// the first six are the most different from each other, a compact desk can show only those
export const LJ_LOOKS=[['inferno','Inferno'],['cathedral','Katedraali'],['poison','Tunneli'],['storm','Myrsky'],['butcher','Raaka'],['crown','Kruunu'],['aurora','Aalto'],['royal','Tähti'],['liquid','Neste'],['ragnarok','Ragnarök']].map(([id,name])=>({ id, name }));

export function createShow(THREE,ctx,fx){
  const { S,Q }=ctx, R=fx.rig, tA=new THREE.Color(), tB=new THREE.Color();
  let sec='', lastSec='', lastB=0, lastQ=-1, look='', half=false, snap=true, bps=2.5, pb=null, flashK=0, pre=0, hands=0, phones=0, bands=0, nF=0, wasAwake=false;
  const count={ intro:0,break:0,build:0,drop:0,raw:0,drop2:0,gate:0 };
  const kinds=['peony','chrys','cross','ring'], lite=Q.tier==='low';
  // desk state: null / true / 1 = the automatic show as it is
  let palLock=null, lookLock=null, lockHalf=false, dimV=1;
  // live listening: hiS = smoothed tension, hiPk, enPk = recent peaks of tension and energy, hush = silence before the drop, tense = the look is bent by the tension, high = beams already up
  const u01=v=>v>0?(v<1?v:1):0; let hiS=0, hiPk=0, enPk=0, hush=0, hushT=0, tense=false, high=false;
  // kickroll: rollA = amount, rollStep = one step per hit
  let rollA=0, rollStep=0, atkWas=0, atkLow=1, rising=false, sinceHit=0, gapWas=false;
  let drops=0, dropRank=0;
  const rank=()=>!show.auto||lookLock||S.awake>.5||sec==='drop2'?3:dropRank;
  const show={ auto:true, look:'', update, beamsOn:true, lasersOn:true, autoPyro:true, dimmer:1,
    resetArc(){ drops=dropRank=pre=0; sec=''; wasAwake=false; },
    get dropRank(){ return dropRank; },
    setPalette(id){ palLock=PALETTES.some(p=>p.id===id)?id:null; snap=true; return palLock; },
    setLook(id){ lookLock=LJ_LOOKS.some(l=>l.id===id)?id:null; look=''; snap=true; return lookLock; }, // look='' makes the next update load the rig again
    get paletteId(){ return palLock; }, get lookId(){ return lookLock; } };

  function useLook(name,v){ if(lookLock){ name=lookLock; v=lockHalf; } if(name===look&&v===half) return; const L=LOOK[name]; if(name!==look&&sec!=='break'&&sec!=='gate'&&sec!=='intro') snap=true; look=name; half=v; show.look=name+(v?'+':'');
    Object.assign(R.beam,BEAM0,L.b); Object.assign(R.laser,LASER0,L.l); Object.assign(R.sheet,SHEET0,L.s);
    if(v&&L.v){ if(L.v.b)Object.assign(R.beam,L.v.b); if(L.v.l)Object.assign(R.laser,L.v.l); if(L.v.s)Object.assign(R.sheet,L.v.s); }
    R.speed=L.sp||1; R.haze=L.hz??1; R.embers=L.em??.5; }
  // phrase = 16 beats, second 8 beats use the variation; short sections use shorter phrases
  function phrase(list,ib,len){ const n=len>=32?16:Math.max(4,len>>1), i=Math.floor(ib/n); useLook(list[i%list.length],(ib%n)>=n/2); }
  // After the opening hit of a drop one element leads at a time, 8 beats each: [beams, lasers, sheets]
  const WARM=['porch','lounge','tide'];
  const ACTS=[[.50,.10,0],[.22,1.15,1],[1.1,.08,.25],[.55,.55,.4]]; const foc=[1,1,1];
  function focus(ib,b,len,dt){ let full=ib<4?1:0; if(sec==='drop2') full=Math.max(full,smooth(.42,.56,b/len)); if(S.awake>.5) full=Math.max(full,.6); const drop=sec==='drop'||sec==='drop2', A=drop&&show.auto&&!lookLock&&rank()>=2?ACTS[(ib>>3)&3]:null, q=drop||sec==='raw'?(S.roar||0):0;
    for(let i=0;i<3;i++){ const t=(A?lerp(A[i],1,full):1)*(1-q*(i?.85:.55)*(ib<2?.35:1)); foc[i]+=(t-foc[i])*(ib<1?1:1-Math.exp(-dt*(t>foc[i]?9:5))); } }
  const kind=()=>kinds[nF++%kinds.length];

  function onBeat(ib,len){ const left=len-ib, p32=ib%32, wk=S.awake>.5;
    if(!show.auto) return;
    if(!show.autoPyro){ if(ib===0&&(sec==='drop'||sec==='drop2')) explode(sec==='drop2'); else if(ib===0&&sec==='raw'){ flashK=1; fx.blinder(.9); } return; } // lights keep their accents
    switch(sec){
      case 'intro': if(ib===len>>1) fx.flames('out','deck',9,.3,.12); if(left===8) fx.flames('lr','deck',10,.3,.1); if(left===2) fx.co2('all',9,.5); break;
      case 'break': if(ib>0&&ib===Math.floor(len*.75)) fx.firework('willow',-.45,86,0,1,1.4),fx.firework('willow',.45,92,.45,1,1.5); break;
      case 'warm': if(ib%32===16) fx.co2('out',8,.35); break;
      case 'build': if(left===16) fx.co2('all',9,.35); if(left===8) fx.co2('odd',11,.3); if(left===6) fx.co2('even',11,.3); if(left===4) fx.co2('all',12,.25);
        break;
      case 'drop': case 'drop2': {
        const level=rank(), big=level===3;
        if(ib===0){ explode(big); break; }
        if(left===4 && level>=2){
          if(big){
            fx.mines('all',1.4); fx.flames('all','all',15,.8,0,0,true);
            fx.salvo('willow',5,90,.06,1.15,.9,.2);
            if(!S.calm) fx.salvo('strobe',4,80,.1,1,1,.5);
          } else fx.flames('lr','all',14,.2,.05);
        } else if(p32===0 && level>=2){
          fx.flames('all','all',16,.55); fx.salvo(kind(),big?5:3,80,.12,1,1);
        } else if(p32===16){
          if(level>=2) fx.flames('cross','deck',16,.5);
          fx.co2('all',15,.4,0,level>=2?.4:0,true);
          if(big) fx.comets(48,.04);
        } else if(p32===24 && big){
          fx.flames('out','all',15,.32,.06); fx.mines('lr',1.1,.06);
        }
        if(level===1 && ib===(len>=48?32:16)) fx.salvo(kind(),5,82,.1,1,1);
        if(big){
          if(ib%16===8) fx.salvo(p32===8?'willow':kind(),4,86,.18,1,1.2);
          if(left<=16&&left>4&&ib%2===0) fx.firework(kind(),hash(ib)*2-1,78+hash(ib*3)*18,0,1,1);
          if(left===8) fx.confetti(.5);
        }
        break;
      }
      case 'raw': {
        const fire=rank()>=2;
        if(ib===0){
          if(fire) fx.flames('all','deck',14,.22);
          fx.co2('cross',11,.3); flashK=1; fx.blinder(.9);
        } else if(left===2){
          if(fire) fx.flames('all','all',16,.3); else fx.co2('all',13,.3);
        } else if(ib%16===0){
          if(fire) fx.flames('all','all',14,.2); else fx.co2('all',12,.3);
          fx.mines('all',1);
        } else if(ib%16===8) fx.co2('cross',11,.25);
        break;
      }
    }
    // Hiisi awake: gold rain
    if(wk&&sec!=='break'&&sec!=='build'&&sec!=='raw'&&!sec.startsWith('drop')){ if(ib%2===0) fx.flames((ib>>1)&1?'odd':'even','deck',12+4*(ib%4===0),.22); if(ib%8===4) fx.salvo(ib%16===4?'willow':kind(),3,84,.15,1,1.1); if(ib%32===16) fx.confetti(.35); if(ib%16===12) fx.mines('out',1.1,.05); }
  }
  function explode(big){
    const level=big?3:rank();
    snap=true; flashK=1; fx.blinder(level===0?1:1.35);
    if(!show.autoPyro){ pre=0; return; }
    if(level>=2) fx.flames('all','all',15,.55,0,0,true);
    fx.co2('all',15,.38,0,0,true); fx.mines('all',big?1.35:1.1);
    if(big) fx.comets(54);
    if(level>=1&&!pre) fx.salvo(big?'chrys':'peony',big?5:4,82,.05,1.05,0,.05);
    if(big){ fx.salvo('willow',4,88,.2,1,1.1,.35); fx.confetti(.6); }
    pre=0;
  }

  // counts the hits of a roll from the attack peaks and hands the chase to the rig
  function kickroll(dt,tps){ const a=u01(S.kickAtk), free=!S.calm&&S.sleep==null&&fx.out.black<=0&&!(darkWas>.5&&!gapWas)&&sec!=='gate'&&sec!=='hush'&&sec!=='dawn'&&(show.auto||R.beam.dim!=='off');
    const want=free?smooth(.35,.5,u01(S.kickRoll)):0; rollA+=(want-rollA)*(1-Math.exp(-dt*(want>rollA?30:9))); if(want===0&&rollA<.01){ rollA=0; rollStep=0; }
    let hit=false; sinceHit+=dt; if(rising){ if(a<atkWas){ rising=false; atkLow=a; } } else { atkLow=Math.min(atkLow,a); if(a>.4&&a>atkLow+.22&&sinceHit>.04){ hit=rising=true; sinceHit=0; } } atkWas=a;
    if(!hit&&rollA>0&&sinceHit*tps>.6){ hit=true; sinceHit=.1/tps; } // no clear peaks: keep walking in eighths
    if(hit&&rollA>0) rollStep=(rollStep+1)%12; R.roll=rollA; R.rollStep=rollStep; }
  // break or intro of a live song under tension T: beams close in and rise, lasers narrow, everything a little faster
  function tighten(T){ const B=R.beam, L=R.laser; high=T>(high?.5:.62); B.aim=high?'up':'cross'; B.aim2=''; if(high) B.dim='groups2'; else if(B.dim==='off') B.dim='breathe';
    B.int=lerp(B.int,.95,T); B.rate=lerp(B.rate,3,T); B.g0=lerp(B.g0,1,T); B.gt=lerp(B.gt,1,T); L.pat='narrow'; L.sel='all'; L.p=lerp(.2,1,T); L.int=lerp(L.int,.95,T); R.sheet.int*=1-.7*T; R.speed+=.9*T; }

  function start(b){
    // Ignore short live beat corrections within the same drop.
    if(sec==='drop' && (lastSec!=='drop'||lastB>=16)) dropRank=Math.min(3,drops++);
    if(sec==='drop2'||S.awake>.5) dropRank=3;
    tense=high=false; if(sec!=='break'&&sec!=='intro'&&sec!=='build') hiS=hiPk=hush=0; snap=true; look=''; pb=null; const n=count[sec]=(count[sec]||0)+1; if((sec==='break')&&lastSec.startsWith('drop')) flashK=.5; if(sec!=='drop'&&sec!=='drop2') pre=0; return n; }

  function update(dt){
    dt=Number.isFinite(dt)?Math.min(.1,Math.max(0,dt)):0; const b=Math.max(0,S.sectionBeat), len=Math.max(4,S.sectionLen||64), left=len-b, calm=S.calm, f=fract(b);
    if(S.section!==sec||S.sectionBeat<lastB-2){ lastSec=sec; sec=S.section; lastQ=S.sectionBeat<(S.live?4:1.5)?-1:Math.floor(S.sectionBeat); start(b); }
    if(S.sectionBeat>lastB&&dt>.002&&sec!=='gate') bps=lerp(bps,Math.min(4,Math.max(1.5,(S.sectionBeat-lastB)/dt)),.03); lastB=S.sectionBeat;
    const n=(count[sec]||1)-1, ib=Math.floor(S.sectionBeat), ip=Math.max(0,ib);
    let master=1, white=0, dark=0, st=0, hT=.3, pT=0, bT=.2, palK=null, pd=1, eyesOnly=false; lockHalf=(ip%16)>=8;
    const live=!!S.live, guess=live&&!S.lookAhead, tps=live&&S.bpm>0?S.bpm/60:bps, steer=live&&show.auto&&!lookLock, quiet=sec==='break'||sec==='intro'||sec==='build'; let gap=false; // guess: the end of a build is not known
    if(live&&quiet){ const hi=u01(S.hiRise); hiS+=(hi-hiS)*(1-Math.exp(-dt*(hi>hiS?5:1.5))); hiPk=Math.max(hi,hiPk-dt*.35);
      const en=u01(S.energy); enPk=Math.max(en,enPk-dt*.2);
      const hole=steer&&hiPk>.5&&en<.22&&en<enPk-.15&&u01(S.kickSub)<.12; hushT=hole?hushT+dt:0; const hw=hole&&hushT<2.5?1:0; // hiRise itself may hold through the silence, so the energy tells; a song that just ends gets its light back
      hush+=(hw-hush)*(1-Math.exp(-dt*(calm?3:hw?14:10))); if(hw===0&&hush<.01) hush=0; } else hiS=hiPk=enPk=hush=hushT=0;
    kickroll(dt,tps); const bent=tense&&sec!=='build'; if(bent) look=''; tense=false; // load the clean look again under the changes
    const wk=S.awake>.5; if(wk&&!wasAwake){
      dropRank=3;
      const opening=sec.startsWith('drop')&&lastQ<0&&(ib===0||live&&ib>0);
      if(show.auto&&!opening) explode(true);
    } wasAwake=wk;

    if(!show.auto){ // base look only: quiet beams breathing with the track, player owns the rest
      useLook(sec==='break'||sec==='build'?'cathedral':sec==='gate'?'idle':'procession',false); R.beam.eyes=0; hT=.55; bT=.3;
    } else switch(sec){
      case 'gate': useLook('idle',false); hT=.12; bT=.05; break;
      case 'intro': useLook(ib<len*.25?'omen':ib<len*.62?'ritual':'procession',false); hT=lerp(.2,.6,b/len); bT=.25; master=smooth(-1,4,b); break;
      case 'break': { const L=BREAKS[n%BREAKS.length], u=b/len; useLook(L[u<.14?0:u<.42?1:u<.72?2:3],false); master=lerp(.55,1,smooth(0,8,b)); hT=.35+.3*u; pT=smooth(2,10,b)*(1-.35*smooth(.8,1,u)); bT=.35*(1-pT*.4); pd=lerp(.32,.8,smooth(.1,.95,u)); break; }
      case 'build': { const u=guess?Math.max(Math.min(.55,b/32),hiS):live?Math.max(sat(b/len),.85*hiS):sat(b/len), end=smooth(.0,1,u); useLook('climb',false); const r=u<.35?1:u<.62?2:4;
        if(!lookLock){ R.beam.aim=u<.3?'cross':u<.6?'waveX':'up'; R.beam.dim=u<.35?'groups2':u<.62?'alt':'roll'; R.beam.roll=u<.82?2:4; R.beam.rate=2+4*u; R.beam.int=.65+.6*u; R.laser.p=u; R.laser.int=.24+.86*u; R.laser.gate=u>.62?(u>.82?'q':'half'):''; } R.speed=1+u;
        white=end*end*end*.95; if(u>.5) st=Math.exp(-fract(b*r)*4)*(u-.4)*.55; hT=.45+.55*u; pT=.5*(1-sat(u*2.5)); bT=.3+.5*u;
        // instant live mode only guesses the end of the build: no blackout and no rockets there. With look-ahead the length is exact
        const known=!guess&&(!live||left>-1); if(live&&left>8) pre=0; if(len>=8&&left<1.5&&known) dark=1;
        // rockets climb in the blackout and burst exactly on the drop
        if(known&&show.autoPyro&&(drops>0||lookLock||wk)&&!pre&&left<2.6&&left>1.2&&len>=8){ pre=1; const s=left/tps; fx.salvo('peony',lite?3:5,82,0,1.1,s,0); } break; }
      case 'drop': { phrase(DROPS[n%DROPS.length],ip,len); hT=.72; bT=.65; if(ib%32===31&&f>.45){ dark=1; gap=true; } break; }
      case 'drop2': phrase(FINAL[n%FINAL.length],ip,len); hT=.9; bT=.9; if(ib%32===31&&f>.5){ dark=1; gap=true; } if(left<4){ if(!lookLock){ R.beam.dim='all'; R.beam.aim='fan'; R.laser.int=.45; } palK='gold'; } break;
      case 'raw': { phrase(RAWS[n%RAWS.length],ip,len); hT=.65; bT=.35; const L=LOOK[look]; if(L.gap){ const bar4=ib&3; if(bar4===3&&f>.5){ dark=.95; gap=true; } else if(!calm) master=f<.62?1:live&&R.kOn?lerp(.22,1,smooth(.25,.65,u01(S.kickSub))):.22; } if(ib%32===14||ib%32===15) st=fract(b*4)<.5?.75:0; if((ip%16===7||ip%32>=30)&&len>=16){ dark=1; st=0; eyesOnly=true; gap=false; } break; }
      case 'warm': { const w=n*2+(ip>>5); useLook(WARM[w%3],(ip&31)>=16); master=lerp(.55,.9,sat((n*64+b)/320)); hT=.30+.25*sat(n/4); bT=.12+.2*sat(n/4); break; }
      case 'hush': useLook('still',false); master=b<8?0:.35*smooth(8,20,b); dark=b<1?.96:lerp(.96,.72,smooth(8,24,b)); if(left<4) dark=1; hT=.12; pT=smooth(3,12,b)*1.0; bT=.05; break;
      case 'dawn': { const d=S.dawn; useLook('morning',false); master=.75*(1-smooth(.12,.55,d)); dark=.94*smooth(.30,.85,d); pd=lerp(.75,.3,smooth(.1,.7,d)); hT=.30*(1-smooth(.1,.5,d)); pT=.30*(1-smooth(.1,.4,d)); bT=.25*(1-smooth(0,.4,d)); break; }
      default: phrase(DROPS[0],ip,len);
    }
    if(steer&&(sec==='break'||sec==='intro')&&hiS>(bent?.06:.12)){ tense=true; const T=smooth(.06,.92,hiS); tighten(T); white=Math.max(white,.35*T*T); hT=Math.min(.9,hT+.25*T); master=lerp(master,1,T*.7); }
    if(rollA>0){ if(sec==='raw') master=lerp(master,1,rollA); if(gap) dark*=1-rollA; } gapWas=gap; // a roll fills the choreographed gaps
    if(hush>0) dark=Math.max(dark,.88*hush);
    if(calm){ master=Math.max(master,.6); dark*=.55; st=st>0?.0:0; }
    if(S.sleep!=null){ master=0; dark=.97; st=0; hT=pT=0; bT=.55*S.sleep; } // Hiisi sleeps
    // palette. A colour picked at the desk is shown as picked in both venues
    const pn=palLock||palK||(wk&&sec!=='break'?((ib>>4)&1?'gold':'ragna'):LOOK[look].pal), P=(S.hall&&!palLock&&HALL[pn])||PAL[pn]||PAL.fireice; tA.setRGB(P[0][0],P[0][1],P[0][2]); tB.setRGB(P[1][0],P[1][1],P[1][2]);
    if(white>0){ tA.lerp(WHITE,white); tB.lerp(WHITE,white); }
    if(pd<1){ tA.multiplyScalar(pd); tB.multiplyScalar(pd); } const bk=fx.out.black; dark=Math.max(dark,bk*(calm?.6:1)); if(dark>0){ const k=1-.97*dark; tA.multiplyScalar(k); tB.multiplyScalar(k); }
    const k=(snap&&!(calm&&sec===lastLookSec))||dark>.5?1:1-Math.exp(-dt*(calm?1.5:darkWas>.5?60:sec==='break'||sec==='gate'?1.2:6)); S.colA.lerp(tA,k); S.colB.lerp(tB,k); snap=false; darkWas=dark; lastLookSec=sec;
    R.beam.white=Math.max(LOOK[look].b.white||0,white); R.laser.white=white*.6; focus(ip,b,len,dt); const dq=S.droneShow&&sec==='break'?.42:1; R.master=master*(1-dark)/pd*dq*lerp(foc[0],1,rollA*.7); R.sheetMaster=master*(1-dark)/pd*dq*foc[2]; R.eyeMaster=eyesOnly?1:R.master/Math.max(.2,foc[0]); R.laserMaster=(sec==='raw'&&show.auto&&!calm?1:master)*(1-dark)/pd*dq*lerp(foc[1],1,rollA*.7); // raw: laser hits survive the dark off-beat
    if(sec==='drop'&&rank()===0){
      const gain=ip<32?0:.65;
      R.laserMaster*=gain; R.sheetMaster*=gain;
    }
    if(eyesOnly) R.beam.eyes=1; else if(sec==='raw') R.beam.eyes=0;
    // desk faders come last: group kills and the grand master. Pads (fx.trigger) are added later in fx.js, so they still read on top
    const dm=Number.isFinite(show.dimmer)?sat(show.dimmer):1; dimV=Math.abs(dm-dimV)<.002?dm:dimV+(dm-dimV)*(1-Math.exp(-dt*14)); const bK=show.beamsOn?dimV:0, lK=show.lasersOn?dimV:0;
    R.level=R.master*dimV; R.beamsOff=!show.beamsOn; R.master*=bK; R.eyeMaster*=bK; R.laserMaster*=lK; R.sheetMaster*=lK;

    // cues once per beat
    if(ib!==lastQ){ if(S.live&&lastQ<0&&ib>0) onBeat(0,len); else if(ib>lastQ&&ib>=0&&ib-lastQ<4) onBeat(ib,len); /* live sections are found a moment late, the opening hit still fires */ lastQ=ib; if(show.auto===false&&ib===0&&(sec==='drop'||sec==='drop2')) flashK=.6; }

    // light state for stage/world
    flashK*=Math.exp(-dt*(calm?2:9)); const pst=fx.out.strobe; S.strobe=calm?0:Math.min(1,Math.max(st*dimV,flashK>.02?flashK*dimV:0,pst,fx.out.blinder*.18)); if(dark>.5&&pst<.5) S.strobe=0;
    S.fire=fx.out.fire; S.flash.copy(fx.out.flash);
    const m=.75+.35*S.mood; hands+=(hT*m-hands)*(1-Math.exp(-dt*1.8)); phones+=(pT-phones)*(1-Math.exp(-dt*.9)); bands+=(bT*(1-dark*.4)-bands)*(1-Math.exp(-dt*2.5));
    S.hands=sat(hands+(sec==='drop'||sec==='drop2'||sec==='raw'?S.kick*.12:0)); S.phones=sat(Math.max(phones,fx.out.phones)); S.bands=sat(Math.max(bands,fx.out.bands)); S.blackout=dimV<1?1-(1-dark)*dimV:dark; // stage LEDs and the light on the field follow the grand master
  }
  let darkWas=0, lastLookSec=''; const WHITE=new THREE.Color(1,.97,.93); PAL.ragna=[[1,.42,.04],[1,.07,.012]];
  return show;
}
