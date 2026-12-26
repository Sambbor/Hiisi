// Shared skeleton and dance library. Every dance is a phrase of 32 beats (PHRASE, four parts of 8 with their own steps and arms) or a plain 8-beat loop: pose(t in beats) -> 16 bone matrices.
// Turning on the spot is kept apart from the poses (TURN, turnV / turnAt), so that poses can be blended while somebody spins.
// Baked once into a half-float texture that the crowd and the player's avatar sample in the vertex shader.
// Figure space: feet at y=0, facing +z, the figure's LEFT is +x. Rest pose = standing straight, arms hanging down.
//
// How a dance is made (track()): 1. DANCE[name](p,t) gives the authored target pose: feet are planted keys, trunk and arms are targets.
//  2. trunk, head and arms go through damped springs (spine stiff, chest, head, elbow, hand looser), so they overlap and follow through; landings shake them.
//  3. the pelvis is moved so that the centre of mass follows the supporting feet like an inverted pendulum (fast steps: the body hardly travels, slow ones: full weight shift).
//  4. the pelvis is lowered where a planted leg would not reach. Two-bone IK for legs and (optionally) arms.
export const BONES = ['pelvis','spine','chest','head','upArmL','foreArmL','handL','upArmR','foreArmR','handR','thighL','shinL','footL','thighR','shinR','footR'];
// The meshes were modelled with arms a little short (elbow 1.14, wrist .88): armLong() in the shader stretches them to these joints
export const REST = [[0,.94,0],[0,1.08,0],[0,1.28,0],[0,1.52,.005],[.20,1.43,0],[.225,1.1168,0],[.225,.836,.01],[-.20,1.43,0],[-.225,1.1168,0],[-.225,.836,.01],
  [.095,.90,0],[.10,.49,.01],[.10,.085,-.01],[-.095,.90,0],[-.10,.49,.01],[-.10,.085,-.01]];
export const PARENT = [-1,0,1,2,2,4,5,2,7,8,0,10,11,0,13,14];
// New dances go to the END (ids are shared by several shaders). At most 31: 31*129 rows still fit a 4096 texture.
export const DANCES = ['idle','hakken','jumpstyle','shuffle','pump','headbang','stomp','mosh','clap','ride','carry','flag','phone','walk','cheer','hakken2',
  'idle2','idle3','talk','hug','sing','drink','sit','point','jog','groove','dj'];
export const ID = Object.fromEntries(DANCES.map((d,i)=>[d,i]));
export const PARTS = 4, ROWS = 129; // 16 frames per beat * 8 beats + 1 repeated row, so linear filtering loops cleanly
// Ground speed of the gaits: phase in beats = metres / (…_M_PER_BEAT * person scale). With exactly this factor the planted foot stands still.
export const WALK_M_PER_BEAT = .68, JOG_M_PER_BEAT = 1.10;
// how far the hands are closed, 0 open .. 1 fist
export const FIST = { idle:.45, hakken:.85, jumpstyle:.6, shuffle:.6, pump:1, headbang:.5, stomp:.7, mosh:1, clap:.05, ride:.15, carry:.85, flag:1, phone:.7, walk:.5, cheer:.12, hakken2:.85, idle2:.4, idle3:.35, talk:.25, hug:.3, sing:.15, drink:.75, sit:.4, point:.9, jog:.7, groove:.55, dj:.3 };
export const FIST_GLSL = `float fistOf(float d){ return ${Object.entries(FIST).map(([k,v])=>`d==${ID[k]}.?${v.toFixed(2)}:`).join('')}.3; }\n`;

export const PHRASE = { hakken:32, hakken2:32, jumpstyle:32, shuffle:32, pump:32, headbang:32, stomp:32, groove:32 }; const PER = d => PHRASE[d] || 8;
const { sin, cos, PI, abs, min, max, pow, floor, exp, sqrt, acos, atan2 } = Math, mix = (a,b,t)=>a+(b-a)*t, ss = (a,b,x)=>{ x=min(1,max(0,(x-a)/(b-a))); return x*x*(3-2*x); };
// periodic key track, monotone cubic: never overshoots, equal neighbouring keys give an exact hold (planted feet!). key = [t, value, 1 = arrive at full speed (stamp)]
const trk = (P, ...K) => { if(K[K.length-1][0]-K[0][0]>P-1e-6) K.pop(); const n=K.length, T=i=>K[((i%n)+n)%n][0]+floor(i/n)*P, V=i=>K[((i%n)+n)%n][1], S=i=>(V(i+1)-V(i))/(T(i+1)-T(i));
  const m=K.map((_,i)=>{ const a=S(i-1), b=S(i), h0=T(i)-T(i-1), h1=T(i+1)-T(i); return a*b<=0?0:3*(h0+h1)/((2*h1+h0)/a+(h1+2*h0)/b); }), hit=K.map((k,i)=>k[2]?1.6*S(i-1):m[i]);
  return t => { t=((t-K[0][0])%P+P)%P+K[0][0]; let i=n-1; while(i>0&&K[i][0]>t)i--; const h=T(i+1)-T(i), u=(t-T(i))/h, u2=u*u, u3=u2*u, a=V(i), b=V(i+1), j=(i+1)%n; return a+(b-a)*(3*u2-2*u3)+h*(m[i]*(u3-2*u2+u)+hit[j]*(u3-u2)); }; };
// foot track: rows [t, x, y, z, yaw, pitch, stamp]; x,z = where the flat foot stands (measured at the ankle for yaw 0, it turns on the ball), pitch > 0 heel up, < 0 toe up
const foot = (P, rows) => { rows=rows.slice().sort((a,b)=>a[0]-b[0]); const c=[1,2,3,4,5].map(k=>trk(P,...rows.map(r=>[r[0],r[k],k===2?r[6]:0]))); return (f,t)=>{ f.x=c[0](t); f.y=max(0,c[1](t)); f.z=c[2](t); f.yaw=c[3](t); f.pitch=c[4](t); }; };
const mirror = rows => rows.map(([t,x,y,z,yaw,pi,h])=>[t,-x,y,z,-yaw,pi,h]);
const osc = (t, per, ph=0) => cos(2*PI*(t-ph)/per);                          // 1 at t = ph
const puls = (t, k=1.6) => pow(.5+.5*cos(2*PI*t),k);                        // 1 on the beat
const bounce = trk(1,[0,-.75],[.13,-1],[.40,.35],[.60,1],[.80,.35]);        // knees absorb just after the beat, come up on the off-beat
const AC = [1,.82,1.05,.86,1,.80,1.10,.92], acc = trk(8,...AC.map((v,i)=>[i,v])); // no two beats are equally big

// ---- pose record. Angles in radians. Arms: f forward swing, s out to the side, e elbow, t inward turn of the upper arm; up = shoulder lift; wf wrist towards the palm, wd wrist towards the thumb, tw turn of the hand
// ik 0..1: palm goes to (x,y,z) given in rest coordinates of the chest (g 0) or of the figure (g 1), elbow towards (px,py,pz); pn 0..1: palm faces (nx,ny,nz)
const ARMK = ['f','s','e','t','up','wf','wd','tw','ik','x','y','z','g','px','py','pz','pn','nx','ny','nz'], BODYK = ['yaw','pitch','roll','sy','sp','sr','cy','cp','cr','hy','hp','hr'], ROOTK = ['x','y','z'], FOOTK = ['x','y','z','yaw','pitch','up'];
const mkArm = s => ({ f:.05,s:.10,e:.28,t:.1, up:0,wf:.12,wd:0,tw:-.3, ik:0,x:s*.25,y:.85,z:.1,g:0, px:s*.6,py:-1,pz:-.4, pn:0,nx:-s,ny:0,nz:0 });
const base = () => ({ x:0,y:0,z:0, yaw:0,pitch:0,roll:0, sy:0,sp:0,sr:0, cy:0,cp:0,cr:0, hy:0,hp:0,hr:0, wL:-1,
  L:{x:.12,y:0,z:0,yaw:.15,pitch:0,up:.25}, R:{x:-.12,y:0,z:0,yaw:-.15,pitch:0,up:.25}, aL:mkArm(1), aR:mkArm(-1) });
const arm = (a,f,s,e,t=0) => { a.f=f; a.s=s; a.e=e; a.t=t; };
// a hand above the head reaches further up than written: the arm really straightens
const hand = (a,x,y,z,g=0,w=1) => { a.ik=w; a.x=x; a.y=y+.30*max(0,y-1.62)*(1-g); a.z=z; a.g=g; };
const elbow = (a,x,y,z) => { a.px=x; a.py=y; a.pz=z; };
const palm = (a,x,y,z,w=1) => { a.pn=w; a.nx=x; a.ny=y; a.nz=z; };
const stand = (p,l,r,yl=.2,yr=yl,zl=0,zr=0) => { p.L.x=l; p.R.x=-r; p.L.yaw=yl; p.R.yaw=-yr; p.L.z=zl; p.R.z=zr; };

// ================================================================ feet of the stepping dances, as keys
// --- hakken: on beat n one heel digs in; the knee comes first, the shin flicks out, the foot snaps back under the body on the off-beat and carries while the other one goes
const HK=[[.24,0,.41,.32,-.42],[.24,0,.41,.32,-.42],[.21,.11,.47,.20,-.30],[.21,.11,.47,.20,-.30],[.02,0,.38,-.18,-.45],[.02,0,.38,-.18,-.45],[.42,0,.20,.75,-.40],[.30,.08,.44,.45,-.35]]; // x y z yaw pitch
// parts of the phrase: 0 basic | 1 turned, then low kicks into the air | 2 crossed in front, toe behind, wide heel | 3 small kicks for the spin, then deep wide heels
const HK32=[...HK, ...Array(4).fill([.22,0,.43,.28,-.44]),[.15,.20,.54,.08,-.22],[.15,.20,.54,.08,-.22],[.17,.27,.58,.10,-.18],[.17,.27,.58,.10,-.18],
  ...Array(4).fill([-.045,0,.37,-.30,-.42]),[.17,0,-.27,.12,.85],[.17,0,-.27,.12,.85],[.46,0,.14,.85,-.40],[.46,0,.14,.85,-.40], ...Array(4).fill([.13,.13,.40,.08,-.18]),[.30,0,.43,.45,-.45],[.30,0,.43,.45,-.45],[.32,0,.43,.50,-.45],[.32,0,.43,.50,-.45]];
const ev=(a,n=16)=>Array.from({length:n},(_,i)=>a+i*2);
const digs = (beats, st, side) => { const r=[]; for(const n of beats){ const [x,y,z,yw,pi]=st[n%32], bk=z<0; r.push([n-.56,.105,0,-.03,.22,.42],[n-.36,.105,.11,-.13,.16,.85],[n-.15,mix(.10,x,.75),.075+y*.6,mix(-.02,z,.58),mix(.2,yw,.6),bk?.60:.12],[n,x,y,z,yw,pi,y?0:1],[n+.13,x,y,z,yw,pi],[n+.18,mix(.11,x,.95),y+.018,z*.96,yw,pi*.9],[n+.32,mix(.11,x,.45),.07,z*.40,mix(.2,yw,.4),bk?.35:-.05],[n+.47,.105,0,-.03,.12,0,1],[n+.78,.105,0,-.03,.12,0],[n+1.02,.105,0,-.03,.42,.06],[n+1.22,.105,0,-.03,.30,.02]); } return foot(32, side>0?r:mirror(r)); };
const hakL=digs(ev(0),HK32,1), hakR=digs(ev(1),HK32,-1);
// --- double hakken: heel taps on 0 1 2 2.5 3 3.5 4 5 6 6.5 7 7.5 (the steps of the dance game)
// where the heel lands: 0 front, 1 to the side, 2 crossed in front
const H2W=[[.15,.34,.25,-.42],[.27,.22,.62,-.42],[-.04,.33,-.25,-.42]], four=(l,o,m)=>[0,1,2,3].flatMap(b=>l.map(([n,w])=>[n+o+b*8,m[b][w]])), H2M=[[0,1],[1,1],[2,0],[0,1]];
const H2L=four([[0,0],[2,0],[2.5,1],[4,0],[6,1],[6.5,1]],0,H2M), H2R=four([[1,0],[3,0],[3.5,1],[5,0],[7,1],[7.5,1]],0,H2M);
const taps = (list, side) => { const r=[]; list.forEach(([n,w],i)=>{ const [x,z,yw,pt]=H2W[w], prev=list[(i+list.length-1)%list.length][0]-(i?0:32), next=list[(i+1)%list.length][0]+(i===list.length-1?32:0), chain=n-prev<.6, more=next-n<.6;
    if(chain) r.push([n-.24,x*.9,.09,z*.72,yw*.8,.05]); else r.push([n-.46,.105,0,-.03,.2,.40],[n-.30,.105,.12,-.08,.2,.65],[n-.13,x*.85,.10,z*.7,yw*.7,.05]);
    r.push([n,x,0,z,yw,pt,1],[n+.09,x,0,z,yw,pt],[n+.14,x*.99,.016,z*.96,yw,pt*.9]); if(!more) r.push([n+.26,mix(.105,x,.5),.06,z*.42,yw*.5,0],[n+.40,.105,0,-.03,.15,0,1],[n+.52,.105,0,-.03,.2,0]); }); return foot(32, side>0?r:mirror(r)); };
const h2L=taps(H2L,1), h2R=taps(H2R,-1);
// --- jumpstyle: every beat lands on one leg while the other kicks: R L R L forward, R L back, R high, both
const land=(n)=>[[n,.075,0,0,.10,0,1],[n+.30,.075,0,0,.10,0],[n+.44,.075,0,0,.10,.55]];
const kickF=(n,k=1)=>[[n-.36,.09,.13,-.16,.08,.95],[n-.14,.10,.22,.26,.06,.35],[n+.07,.12,.41*k,.72,.05,-.22],[n+.30,.11,.28*k,.48,.05,.05],[n+.66,.09,.10,.05,.08,.15]];
const kickB=(n)=>[[n-.34,.09,.16,.12,.08,.10],[n-.12,.10,.20,-.20,.06,.70],[n+.08,.11,.34,-.44,.05,1.25],[n+.32,.10,.24,-.30,.05,1.0],[n+.66,.09,.10,-.03,.08,.30]];
const hopTo=(n)=>[[n-.32,.10,.085,.0,.12,.45]];
const kickS=(n)=>[[n-.36,.12,.13,-.10,.30,.90],[n-.14,.24,.22,.12,.45,.35],[n+.07,.55,.36,.20,.75,-.05],[n+.30,.38,.25,.14,.55,.10],[n+.66,.11,.10,.03,.2,.2]];            // out to the side
const kickX=(n)=>[[n-.36,.09,.13,-.16,.08,.95],[n-.14,.06,.22,.26,-.05,.35],[n+.07,-.13,.36,.62,-.30,-.18],[n+.30,-.02,.26,.42,-.15,.05],[n+.66,.09,.10,.05,.08,.15]];            // across the standing leg
const kickK=(n)=>[[n-.36,.09,.13,-.16,.08,.95],[n-.12,.10,.30,.06,.06,.75],[n+.07,.09,.47,.16,.0,.50],[n+.30,.10,.34,.12,.05,.5],[n+.66,.09,.10,.03,.08,.2]];                    // knee up, foot under it
const KICK={ F:n=>kickF(n), H:n=>kickF(n,1.22), B:kickB, S:kickS, X:kickX, K:kickK }, JSP=['FFFFBBH','FFFFBBH','XXSSBBH','KKFFBBH'], wind=n=>[[n-.36,.10,.13,-.14,.08,.90],[n-.14,.10,.22,.26,.06,.35]]; // one letter per beat, on beat 7 both feet land
const jsL=foot(32,JSP.flatMap((k,b)=>{ const o=b*8; return [...land(o),...KICK[k[1]](o+1),...land(o+2),...KICK[k[3]](o+3),...land(o+4),...KICK[k[5]](o+5),...land(o+6),...hopTo(o+7),[o+7,.20,0,.02,.35,0,1],[o+7.30,.20,0,.02,.35,0],[o+7.44,.20,0,.02,.3,.50],[o+7.70,.12,.08,.01,.15,.40]]; }));
const jsR=foot(32,mirror(JSP.flatMap((k,b)=>{ const o=b*8; return [...KICK[k[0]](o).slice(2),...land(o+1),...KICK[k[2]](o+2),...land(o+3),...KICK[k[4]](o+4),...land(o+5),...KICK[k[6]](o+6).slice(0,4),[o+7,.20,0,.02,.35,0,1],[o+7.30,.20,0,.02,.35,0],[o+7.44,.20,0,.02,.3,.50],...wind(o+8)]; })));
// --- shuffle: running man for a bar (the front foot glides back), then T-step: two beats to the right, two back. The carrying foot swivels on heel and ball in turn, so it travels without sliding
const SW=.42, SD=.418*sin(SW), F1=.20, B1=-.22;
const rm=(n)=>[[n,.085,0,F1,.05,0,1],[n+.12,.085,0,F1-.03,.05,0],[n+.80,.085,0,B1+.05,.08,.12],[n+1,.085,0,B1,.08,.42],[n+1.22,.085,.10,-.24,.08,.85],[n+1.52,.085,.27,.04,.05,.55],[n+1.80,.085,.14,.24,.05,.05]];
const swivel=(t0,t1,x0,s)=>{ const r=[]; for(let i=0;i<=(t1-t0)*16;i++){ const u=i/16, n=floor(u), h=(u-n)*2, e=h<1?ss(0,1,h):1-ss(0,1,h-1), a=SW*(2*e-1); let x=x0-n*SD, z=0; if(h>1){ x-=.209*(sin(SW)-sin(a)); z=.209*(cos(a)-cos(SW)); } r.push([t0+u,s*x,0,z,s*a,.05*sin(PI*min(1,h))*(h<1?1:0)]); } return r; }; // s = side of the carrying foot, moves inwards
const tap=(t,x,s)=>[[t,s*x,0,.03,s*.75,.30,1],[t+.10,s*x,0,.03,s*.75,.30]], knee=(t,x,s)=>[t,s*x,.20,.10,s*.05,.55];
// third part: charleston instead of the running man: heels to the front, toes to the back
const cT=(n,z,pi)=>[[n,.09,0,z,.08,pi,1],[n+.13,.09,0,z,.08,pi],[n+.50,.095,.10,z*.30,.05,pi*.4]], cP=(n)=>[[n,.085,0,0,.05,0,1],[n+.30,.085,0,0,.05,0]];
const shB=(o,ch)=>[...(ch?[...cT(o,.35,-.40),...cP(o+1),[o+1.45,.085,0,0,.05,.40],[o+1.68,.09,.10,-.16,.05,.80],...cT(o+2,-.27,.85),...cP(o+3),[o+3.42,.085,.10,-.06,0,.5],[o+3.68,.10,.15,.03,-.25,.30]]:[...rm(o),[o+2,.085,0,F1,.05,0,1],[o+2.12,.085,0,F1-.03,.05,0],[o+2.80,.085,0,B1+.05,.08,.12],[o+3,.085,0,B1,.08,.42],[o+3.22,.09,.10,-.20,.0,.80],[o+3.60,.10,.17,.02,-.25,.30]]),
  ...swivel(4,5.5,.11,1).map(r=>[r[0]+o,...r.slice(1)]),knee(o+5.72,.02,1),...tap(o+6,.36-SD,1),knee(o+6.5,.10-SD*.4,1),...tap(o+7,.36,1),knee(o+7.52,.11,1),[o+7.82,.085,.12,.24,.05,.05]];
const shA=(o,ch)=>[...(ch?mirror([...cP(o),[o+.42,.085,0,0,.05,.3],[o+.68,.09,.10,.14,.05,.1],...cT(o+1,.35,-.40),...cP(o+2),[o+2.45,.085,0,0,.05,.40],[o+2.68,.09,.10,-.16,.05,.80],...cT(o+3,-.27,.85).slice(0,2)]):[[o,-.085,0,B1,-.08,.42,1],[o+.22,-.085,.10,-.24,-.08,.85],[o+.52,-.085,.27,.04,-.05,.55],[o+.80,-.085,.14,.24,-.05,.05],...mirror([...rm(o+1).slice(0,-1),[o+2.78,.085,.14,.24,.05,.05]]),[o+3,-.085,0,F1,-.05,0,1],[o+3.12,-.085,0,F1-.03,-.05,0],[o+3.42,-.085,0,.04,-.05,.25]]),
  knee(o+3.66,.10,-1),...tap(o+4,.36,-1),knee(o+4.5,.10+SD*.6,-1),...tap(o+5,.36+SD,-1),knee(o+5.55,.10+SD,-1),...swivel(6,7.5,.11+SD,-1).map(r=>[r[0]+o,...r.slice(1)]),[o+7.62,-.10,.03,-.08,-.2,.35],[o+7.75,-.095,.03,-.15,-.1,.40]];
const shL=foot(32,[0,8,16,24].flatMap(o=>shB(o,o===16))), shR=foot(32,[0,8,16,24].flatMap(o=>shA(o,o===16)));
// --- gaits, a cycle is two beats: heel strike on the beat, roll, push off from the ball, swing through
const gait=(V,z0,T,pi,sw)=>{ const r=[]; for(let i=0;i<=16;i++){ const t=T*i/16; r.push([t,.082,0,z0-V*t,.09,pi(t)]); } for(let i=1;i<20;i++){ const u=i/20, d=2-T, a=z0-V*T, h=u*u*(3-2*u), z=a+(z0-a)*h+d*-V*((u*u*u-2*u*u+u)+(u*u*u-u*u)), [y,p]=sw(u); r.push([T+d*u,.082,y,z,.09,p]); } return r; };
const wPitch=trk(2,[0,-.34],[.17,0],[.62,0],[1.0,.34],[1.24,.95],[1.42,.72],[1.68,.05],[1.86,-.28]), wY=trk(1,[0,0],[.22,.055],[.50,.045],[.74,.046],[.90,.024],[1,0,1]);
const WG=gait(WALK_M_PER_BEAT,.375,1.24,wPitch,u=>[wY(u*.9999),wPitch(1.24+.76*u)]), wkL=foot(2,WG), wkR=foot(2,mirror(WG).map(r=>[r[0]+1,...r.slice(1)]));
const jPitch=trk(2,[0,-.06],[.08,0],[.26,0],[.44,.36],[.62,1.0],[.85,1.45],[1.2,1.05],[1.5,.35],[1.8,-.10]), jY=trk(1,[0,0],[.25,.20],[.45,.27],[.72,.17],[.90,.07],[1,0,1]);
const JG=gait(JOG_M_PER_BEAT,.20,.62,jPitch,u=>[jY(u*.9999),jPitch(.62+1.38*u)]), jgL=foot(2,JG), jgR=foot(2,mirror(JG).map(r=>[r[0]+1,...r.slice(1)]));
// --- stomp: left on 0, right on 1; second bar a little forward and wider
const STP=[[.21,.02],[.22,.03],[.21,.02],[.23,.0],[.21,.10],[.22,.11],[.24,.06],[.24,.03], [.28,.04],[.28,.04],[.31,.02],[.31,.02],[.31,.06],[.31,.06],[.28,.02],[.28,.02], // x z lift: basic | low and wide | knees high | forward and back
  [.15,.02,.30],[.15,.02,.30],[.15,.03,.33],[.15,.03,.33],[.15,.03,.33],[.15,.02,.33],[.16,.02,.30],[.18,.02,.22], [.20,.13],[.20,.18],[.21,.20],[.21,.12],[.21,.02],[.21,-.08],[.22,-.08],[.22,.0]];
const stomps=(beats,side)=>{ const r=[]; beats.forEach((n,i)=>{ const [x,z,h=.13]=STP[n], [xp,zp]=STP[beats[(i+beats.length-1)%beats.length]]; r.push([n-.56,xp,0,zp,.28,.40],[n-.30,x-.03,h,z+(h>.2?.10:.02),.24,h>.2?.45:.30],[n,x,0,z,.28,0,1],[n+.45,x,0,z,.28,0],[n+1.05,x,0,z,.28,.30],[n+1.25,x,0,z,.28,.34]); }); return foot(32,side>0?r:mirror(r)); };
const stL=stomps(ev(0),1), stR=stomps(ev(1),-1);
// --- groove: step left, touch, step right, touch
const grL=foot(4,[[0,.27,0,0,.25,0,1],[2.55,.27,0,0,.25,.30],[2.78,.17,.05,.02,.2,.35],[2.95,.02,.012,.03,.2,.38],[3,.0,0,.03,.2,.38,1],[3.45,.0,0,.03,.2,.38],[3.74,.14,.06,.01,.25,.2]]);
const grR=foot(4,mirror([[2,.27,0,0,.25,0,1],[4.55,.27,0,0,.25,.30],[4.78,.17,.05,.02,.2,.35],[4.95,.02,.012,.03,.2,.38],[5,.0,0,.03,.2,.38,1],[5.45,.0,0,.03,.2,.38],[5.74,.14,.06,.01,.25,.2]]));
// --- pump: knees and heels bounce, small hops on 2-3 and 6-7. mosh: run on the spot, shoulder first
const hops=(x,z,yaw,lag)=>[2,3,6,7].flatMap(n=>[[n-.60+lag,x,0,z,yaw,.42],[n-.30+lag,x,.055,z,yaw,.42],[n+lag*.5,x,0,z,yaw,0,1],[n+.12,x,0,z,yaw,0]]).concat([0,1,4,5].flatMap(n=>[[n-.45,x,0,z,yaw,.20],[n,x,0,z,yaw,0],[n+.15,x,0,z,yaw,0]]));
const pmL=foot(8,hops(.15,.05,.2,0)), pmR=foot(8,mirror(hops(.15,-.05,.25,.03)));
const run=(o,W=.16)=>[0,2,4,6].flatMap(n=>[[n+o,W,0,.03,.2,0,1],[n+o+.25,W,0,.03,.2,0],[n+o+.55,W,0,.03,.2,.55],[n+o+.62,W,.02,.01,.2,.65],[n+o+1.0,W-.01,.17,-.16,.15,.95],[n+o+1.45,W,.22,.10,.1,.45],[n+o+1.75,W,.10,.12,.15,.05]]);
const msL=foot(8,run(0)), msR=foot(8,mirror(run(1)));

// ================================================================ the dances
// weight of one part of a phrase, soft edges just before its first beat; over(): blend an arm towards another way of holding it
const part=(a,b)=>t=>{ t=((t%32)+32)%32; const f=x=>ss(a-.50,a+.10,x)*(1-ss(b-.50,b+.10,x)); return max(f(t),f(t-32),f(t+32)); }, P1=part(8,16), P2=part(16,24), P3=part(24,32), P3a=part(24,28), P3b=part(28,32), P1b=part(12,16), P2a=part(16,20), P2b=part(20,24);
const over=(A,s,w,set)=>{ if(w<.002) return; const B=mkArm(s); set(B); const ik=mix(A.ik,B.ik,w); for(const k of ARMK){ const pos='xyzgpxpypz'.includes(k)&&k!=='p', nn=k==='nx'||k==='ny'||k==='nz'; if(pos&&(A.ik<.001||B.ik<.001)){ if(A.ik<.001) A[k]=B[k]; } else if(nn&&(A.pn<.001||B.pn<.001)){ if(A.pn<.001) A[k]=B[k]; } else if((k==='f'||k==='s'||k==='e'||k==='t')&&(A.ik>.999||B.ik>.999)){ if(A.ik>.999) A[k]=B[k]; } else if(k!=='pn'&&k!=='ik') A[k]=mix(A[k],B[k],w); } A.pn=mix(A.pn,B.pn,w); A.ik=ik; };
const duo=(p,w,fn)=>{ over(p.aL,1,w,A=>fn(A,1)); over(p.aR,-1,w,A=>fn(A,-1)); };
const fistUp=(A,s,h,w=0)=>{ hand(A,s*(.25+.01*h)+w,mix(1.70,2.02,h),mix(.13,.25,h),0); elbow(A,s*.75,-.70,.42); palm(A,-s*.55,0,.75,.8); A.up=.012*h; A.wf=.12-.10*h; };
const sL=n=>n%2?-1:1;
const bobD=trk(1,[0,-.8],[.12,-1],[.45,.55],[.62,1],[.82,.2]);            // dancing knees
const DANCE = {
  // stands and listens: slow change of the standing leg, the free knee is soft, a small nod
  idle(p,t){ const w=trkIdle(t), b=puls(t); stand(p,.125,.135,.28,.22,.03,-.02); p.wL=.5+.36*w; p.y=-.012-.008*b-.006*(1-w*w); p.roll=.060*w; p.sr=-.045*w; p.cr=-.035*w; p.yaw=.05*w; p.cy=-.04*w+.03*osc(t,8,2); p.sp=.02; p.cp=.05+.012*osc(t,4,1); p.hp=.03+.045*b; p.hy=.10*osc(t,8,5.5); p.hr=.03*osc(t,8,1);
    arm(p.aL,.04+.03*osc(t,8,1),.09,.26+.03*osc(t,4,1),.12); arm(p.aR,.09+.03*osc(t,8,3),.10,.34+.03*osc(t,4,2),.15); p.aL.up=p.aR.up=.006*osc(t,4,1); p.aL.tw=-.45; p.aR.tw=-.35; },
  hakken(p,t){ hakL(p.L,t); hakR(p.R,t); const a=acc(t), sw=swg(t)*a, b=bobD(t); p.y=-.085+.034*b; // sw 1: left heel forward
    p.yaw=-.30*sw; p.roll=-.055*sw; p.pitch=.05; p.sy=.10*sw; p.sp=.10+.02*osc(t,8,6); p.sr=.05*sw; p.cy=.36*sw; p.cp=.15; p.cr=.05*sw; p.hy=.05*sw; p.hp=.12-.05*b; p.hr=-.05*sw+.05*osc(t,8,3);
    arm(p.aL,.24-.44*sw,.17+.04*b,1.18-.20*sw,.34); arm(p.aR,.24+.44*sw,.17+.04*b,1.18+.20*sw,.34); p.aL.tw=p.aR.tw=-.35; p.aL.wf=p.aR.wf=.15; p.aL.up=p.aR.up=.012*b;
    { const a1=P1(t), a2=P2(t), a3=P3a(t), a4=P3b(t), k1=P1b(t), ro=2*PI*t; p.y+=-.012*a2-.025*a4+.022*(a3+k1)*(.5-.5*b); p.pitch-=.05*k1; p.sp-=.05*k1; p.cp+=.05*a2+.05*a4; p.cy+=.10*sw*a1; p.sr+=.05*sw*a2; p.hp-=.10*a4+.06*a3; p.roll-=.03*sw*a4;
      duo(p,a1,(A,s)=>{ const h=.5-.5*sw*s; arm(A,.30+.95*h,.20-.06*h,1.95-1.30*h,.30); A.tw=-.35; A.wf=.05; });        // straight punches against the heel
      duo(p,a2,(A,s)=>{ const q=ro*.5+(s>0?0:PI); hand(A,s*.03,1.27+.085*sin(q),.335+.085*cos(q)); elbow(A,s*1.,-.35,-.05); palm(A,0,-.2,-1,.6); A.wf=.05; }); // the mill: forearms roll round each other
      duo(p,a3,(A,s)=>{ arm(A,.25-.25*s*sw,.85+.08*b,.75,.1); A.tw=-.3; });                                               // open for the spin
      over(p.aR,-1,a4,A=>fistUp(A,-1,punch(t))); over(p.aL,1,a4,A=>{ arm(A,.35+.35*punch(t+.5),.22,1.35,.4); A.tw=-.35; }); } },
  hakken2(p,t){ h2L(p.L,t); h2R(p.R,t); const sw=h2s(t), b=.7*bobD(t)+.3*osc(t,.5,.32); p.y=-.105+.026*b; p.yaw=-.26*sw; p.roll=-.05*sw; p.pitch=.06; p.sy=.08*sw; p.sp=.16; p.sr=.05*sw; p.cy=.32*sw+.10*osc(t,8,5); p.cp=.17; p.cr=.05*sw; p.hp=.16-.05*b; p.hr=.05*osc(t,4,1);
    const f=.10*osc(t,.5,0); arm(p.aL,.62-.36*sw+f,.18,1.48+.12*sw,.40); arm(p.aR,.62+.36*sw+f,.18,1.48-.12*sw,.40); p.aL.tw=p.aR.tw=-.25;
    { const a1=P1(t), a2=P2(t), a3=P3a(t), a4=P3b(t), ro=2*PI*t; p.sp+=.05*a2; p.cr+=.06*sw*a1; p.y+=.012*a3;
      duo(p,a1,(A,s)=>{ const h=.5-.5*sw*s; arm(A,.35+.80*h,.20,1.85-1.10*h,.30); A.tw=-.3; }); duo(p,a2,(A,s)=>{ const q=ro+(s>0?0:PI); hand(A,s*.03,1.27+.075*sin(q),.335+.075*cos(q)); elbow(A,s*1.,-.35,-.05); palm(A,0,-.2,-1,.6); });
      duo(p,a3,(A,s)=>{ arm(A,.20-.2*s*sw,.80,.80,.1); A.tw=-.3; }); duo(p,a4,(A,s)=>fistUp(A,s,s>0?1-punch(t*.5):punch(t*.5))); } },
  jumpstyle(p,t){ jsL(p.L,t); jsR(p.R,t); const k=jsK(t), s=jsS(t); p.y=jsY(t); // k: kick forward + / back -, s: side of the kicking leg
    const f=max(0,k), b=max(0,-k); p.pitch=-.13*f+.24*b; p.yaw=-.24*s*(f-b); p.roll=-.05*s; p.sp=.09*f+.06*b+.03; p.cp=.10*f+.05*b+.02; p.cy=.34*s*(f-b); p.sy=.06*s*(f-b); p.cr=.03*s; p.hp=.05-.12*b; p.hr=.03*s; const both=jsB(t), air=jsY(t)*2.2+.10;
    arm(p.aL,.18-.52*s*k+.25*b,.24+.55*both+.6*max(0,air)*.5,.72-.10*s*k,.2); arm(p.aR,.18+.52*s*k+.25*b,.24+.55*both+.6*max(0,air)*.5,.72+.10*s*k,.2); p.aL.tw=p.aR.tw=-.4;
    { const a1=P1(t), a2=P2a(t), a3=P3a(t), u=((t-30.14)%32+32)%32/.86, j=u<1?sin(PI*u):0, hi=ss(29.6,30.6,t)*(1-ss(31.3,31.95,t)), X=t>15&&t<17.6?1:0; p.y+=.17*j; p.L.y+=.17*j+.10*j; p.R.y+=.17*j; // the last bar ends in a high jump with a full turn
      p.roll+=.10*s*k*P2(t)*(t>17.5&&t<19.6?1:0); p.cp-=.05*a3; p.sp+=.10*max(0,k)*a3; p.pitch+=.08*max(0,k)*a3; p.hp-=.10*hi;
      duo(p,a1,(A,q)=>{ arm(A,.30-.62*q*s*k,.42,.95,.15); A.tw=-.35; }); duo(p,a2,(A,q)=>{ arm(A,.25-.25*q*s*k,.95,.55,.05); A.tw=-.2; }); duo(p,a3*(t<26.3?1:0)*ss(26.3,25.6,t)+0,(A,q)=>{ arm(A,.95-.35*q*s,.25,1.55,.35); A.tw=-.3; });
      duo(p,ss(29.1,29.9,t)*(1-ss(31.3,31.95,t)),A=>{ arm(A,.75,.30,1.05,.15); A.tw=-.3; }); // arms gather in front, then up
      duo(p,hi,(A,q)=>{ hand(A,q*(.30-.05*j),1.90+.07*j,.14); elbow(A,q*1.,-.4,.1); palm(A,-q*.4,0,.9,.8); }); } },
  shuffle(p,t){ shL(p.L,t); shR(p.R,t); const T=shT(t), R=1-T, sw=osc(t,2,0), u=puls(t,1), b=.5-.5*osc(t,1,.02); // running man arms pump against the legs, T-step arms open and close
    p.y=-.060+.034*b-.012*T; p.pitch=.05*R; p.yaw=-.14*sw*R+T*.10*shD(t)*osc(t,1,0); p.sp=.07; p.cp=.08; p.cy=.30*sw*R-T*.20*shD(t)*osc(t,1,0); p.sr=T*.05*shD(t)*u; p.cr=T*.05*shD(t)*u; p.roll=-T*.06*shD(t)*u; p.hp=.06; p.hr=T*.05*shD(t);
    const A=sg=>{ const a=sg>0?p.aL:p.aR; arm(a, R*(.22-.48*sg*sw)+T*(.42), R*.18+T*(.18+.36*u), R*(1.35-.12*sg*sw)+T*(1.30-.55*u), R*.38+T*.25); a.tw=-.3; }; A(1); A(-1);
    { const a1=P1(t), a2=P2a(t), a3=P3a(t), a4=P3b(t), w=osc(t,4,2); p.cy+=a2*.22*osc(t,2,0); p.y-=.010*a2; p.pitch+=a2*.10*osc(t,4,2.2);
      duo(p,a1*R,(A,s)=>{ arm(A,.62-.55*s*sw,.24,1.50,.42); A.tw=-.3; }); duo(p,a2,(A,s)=>{ arm(A,.25-.62*s*osc(t,2,0),.34,.70,.1); A.tw=-.25; }); duo(p,a3,(A,s)=>{ arm(A,.18-.2*s*sw,.80+.08*b,.85,.1); A.tw=-.3; });
      duo(p,a4,(A,s)=>{ hand(A,s*(.24+.20*u)+.03*w,1.74+.20*u,.20); elbow(A,s*1.,-.55,.1); palm(A,-s*.5,0,.9,.8); }); } },
  // right fist: drawn back beside the head, punched up and forward exactly on the beat; the whole body bounces with it
  pump(p,t){ pmL(p.L,t); pmR(p.R,t); const a=acc(t), h=punch(t)*a, j=hopY(t); p.y=j-.004; const w=osc(t,8,0); p.x=0; p.yaw=.10+.05*w; p.roll=.02*w; p.pitch=.02; p.sp=.02+.05*h; p.sy=.03; p.cy=.04-.16*(1-h)+.10*h; p.cp=.02+.05*h; p.cr=.05+.05*h; p.sr=.02; p.hp=-.12+.07*h; p.hy=.05; p.hr=-.03;
    const A=p.aR; hand(A,-.25-.01*h+.02*w,mix(1.72,2.035,h),mix(.13,.27,h),0); elbow(A,-.75,-.70,.42); palm(A,.55,0,.75,.8); A.up=.012*h; A.wf=.12-.10*h; arm(p.aL,.16+.12*h,.17,1.02+.16*h,.55); p.aL.tw=-.35;
    { const a1=P1(t), a2=P2(t), a3=P3(t), h1=punch2(t), h2=punch2(t+1), w4=osc(t,4,0); p.cy+=a1*.16*(h1-h2); p.roll+=.05*a1*(h1-h2)+.05*a3*w4; p.cr+=.06*a3*w4; p.sr+=.04*a3*w4; p.y+=a2*(j>0?j*.75:0); p.L.y+=a2*max(0,j)*.7; p.R.y+=a2*max(0,j)*.7;
      over(p.aR,-1,a1,A=>fistUp(A,-1,h1*a)); over(p.aL,1,a1,A=>fistUp(A,1,h2*a)); duo(p,a2,(A,s)=>fistUp(A,s,h)); duo(p,a3,(A,s)=>{ fistUp(A,s,.55+.45*h,.14*w4); }); } },
  // hands on the thighs' height, movement from hips and back, the neck only finishes it. Beats 3 and 7: coming up for air
  headbang(p,t){ stand(p,.25,.25,.30,.30,.12,-.08); const h=hbK(t), h2=hbK(t+.07); p.y=-.075-.055*h; p.z=0; p.pitch=.10+.16*h2; p.sp=.10+.20*h2; p.cp=.10+.20*h; p.hp=.12+.52*h; p.yaw=.05*osc(t,8,1); p.cy=.08*osc(t,4,1); p.hr=.06*osc(t,8,2); p.roll=.03*osc(t,4,0); p.L.pitch=.02; 
    for(const [A,s] of [[p.aL,1],[p.aR,-1]]){ hand(A,s*.245,1.02-.03*h,.30+.03*h,0,1); elbow(A,s*1.,-.5,-.55); palm(A,-s,-.35,0,.7); }
    { const a1=P1(t), a2=P2(t), a3=P3(t), side=hbS(t), ci=PI*t*.5; p.cy+=a2*.30*side; p.yaw+=a2*.10*side; for(const A of [p.aL,p.aR]) A.y+=.05*a2; p.roll+=a2*.05*side; // left knee, right knee
      p.hp+=a3*(.20+.34*cos(ci*2)-(.12+.52*h)*.75); p.hr+=a3*.46*sin(ci*2); p.cr+=a3*.12*sin(ci*2-.4); p.cp+=a3*(.08*cos(ci*2-.4)-.10*h); // the head goes round, the hair flies
      over(p.aR,-1,a1,A=>{ hand(A,-.27,mix(1.62,1.90,h),mix(.20,.34,h)); elbow(A,-.8,-.7,.4); palm(A,.55,0,.75,.8); }); } },
  stomp(p,t){ stL(p.L,t); stR(p.R,t); const s=stS(t), a=acc(t), b=bobD(t), d=puls(t,1.3)*a; p.y=-.052+.034*b; p.roll=.055*s; p.yaw=-.10*s; p.sr=-.05*s; p.cr=-.055*s; p.cy=.20*s+.08*osc(t,8,6); p.sp=.07; p.cp=.07+.03*d; p.hp=.02+.07*d; p.hr=-.06*s; // s 1: weight on the left
    for(const [A,q] of [[p.aL,1],[p.aR,-1]]){ const v=osc(t,2,.06)*q; arm(A,.34-.30*v+.10*d,.17+.05*b,1.32-.12*v-.14*d,.58); A.tw=-.30; A.up=.012*b; }
    { const a1=P1(t), a2=P2(t), a3=P3(t), r=.5-.5*osc(t,1,.5); p.y+=-.050*a1+.020*a2; p.sp+=.06*a1; p.cy+=.12*s*a1; p.pitch-=.03*a2; p.hp-=.08*a3;
      duo(p,a1,(A,q)=>{ const h=.5+.5*q*s; arm(A,.55+.25*h,.42-.12*h,1.75-1.0*h,.55); A.tw=-.3; });                         // heavy fists down with the foot
      duo(p,a2,(A,q)=>{ arm(A,.42-.72*q*osc(t,2,.06),.24,1.30,.20); A.tw=-.3; });                                          // marching arms
      duo(p,a3,(A,q)=>{ hand(A,q*.27,mix(1.72,1.97,r),.18); elbow(A,q*1.,-.5,.1); palm(A,-q*.2,1,.1,.9); A.wf=-.35+.3*r; }); } },
  mosh(p,t){ msL(p.L,t); msR(p.R,t); const s=osc(t,2,0), b=bobD(t); p.y=-.085+.035*b; p.pitch=.13; p.yaw=-.16*s+.12*osc(t,8,3); p.roll=.05*s; p.sp=.14; p.sr=-.05*s; p.cy=.36*s; p.cp=.14; p.cr=-.08*s; p.hp=-.04; p.hy=.08*osc(t,8,5);
    for(const [A,q] of [[p.aL,1],[p.aR,-1]]){ hand(A,q*.155+.03*s,1.335+.05*q*s+.03*b,.315+.10*q*s,0); elbow(A,q*1.,-.62,-.10); palm(A,-q*.8,-.4,.1,.7); A.wf=-.05; } },
  // hands meet a little above the forehead exactly on the beat, open on the off-beat
  clap(p,t){ const w=osc(t,4,1), o=clapO(t)*acc(t), h=1-min(1,clapO(t)); stand(p,.15,.15,.25,.25,.02,-.02); p.wL=.5+.22*w; p.y=-.022+.014*bounce(t); p.roll=.03*w; p.sr=-.03*w; p.cr=-.02*w; p.sp=.02; p.cp=-.02+.03*h; p.cy=.05*osc(t,8,0); p.hp=-.10+.05*h; p.hy=.06*osc(t,8,3); p.L.pitch=.10*(1-h)*(1-w)*.5; p.R.pitch=.10*(1-h)*(1+w)*.5;
    for(const [A,s] of [[p.aL,1],[p.aR,-1]]){ hand(A,s*(-.046+.215*o),1.815-.040*o,.325-.04*o,0); elbow(A,s*.80,-1,.05); palm(A,-s,0,.0,1); A.wf=-.62+.56*o; A.up=.012; } },
  // on the shoulders: seat follows the carrier's bounce, shins hang in front of his chest, arms in the air
  ride(p,t){ const c=pose('carry',t), S=skeleton(c)[2], w=osc(t,4,1), b=puls(t,1.2); p.y=S.o[1]-1.242+.004; p.x=S.o[0]*1; p.z=S.o[2]-.010; const hx=S.o[0]; for(const [F,s] of [[p.L,1],[p.R,-1]]){ F.x=hx+s*.15; F.y=.485+(S.o[1]-1.242); F.z=.315+S.o[2]; F.yaw=0; F.pitch=.45; F.up=.25; }
    p.roll=.03*w; p.sp=.05; p.sr=.03*w; p.cr=.04*w; p.cp=.02+.03*b; p.cy=.08*osc(t,8,0); p.hp=-.06+.05*b; for(const [A,s] of [[p.aL,1],[p.aR,-1]]){ hand(A,s*(.33-.05*b)+.05*w,1.86+.09*b+.03*s*w,.14+.10*b,0); elbow(A,s*1.,-.45,.05); palm(A,-s*.4,0,.9,.8); } },
  carry(p,t){ const w=osc(t,4,1); stand(p,.17,.17,.25,.25,.05,-.05); p.y=-.040+.010*bounce(t); p.roll=.02*w; p.wL=.5+.18*w; p.sr=-.01*w; p.sp=.04; p.cp=.03; p.hp=.16; p.hy=.08*osc(t,8,2); for(const [A,s] of [[p.aL,1],[p.aR,-1]]){ hand(A,s*.185,1.225,.355,0); elbow(A,s*.75,-1,-.1); palm(A,-s,0,-.25,1); } },
  // pole in both hands; its line is the same as in the flag shader of people.js
  flag(p,t){ const w=sin(t*PI/2), c=cos(t*PI/2), b=puls(t,1.2); stand(p,.20,.20,.3,.25,.09,-.09); p.wL=.5+.24*w; p.y=-.050-.012*b; p.roll=.03*w; p.sr=-.03*w; p.cr=-.03*w; p.cy=.16*w; p.sy=.06*w; p.yaw=.05*w; p.sp=.02; p.cp=.02+.03*b; p.hp=-.08+.04*b; p.hy=.06*w; const hx=-.13-.10*w, hy=1.47+.04*c, hz=.375+.03*c, v=[-.10*w,1,-.10+.08*c], l=.40/Math.hypot(...v);
    hand(p.aR,hx,hy,hz,1); elbow(p.aR,-1.,-.7,-.1); palm(p.aR,.6,.0,.8,.7); hand(p.aL,hx-v[0]*l,hy-v[1]*l,hz-v[2]*l,1); elbow(p.aL,1.2,-.6,.12); palm(p.aL,-.4,.0,-.9,.7); },
  // films the stage: the phone hand is steady while the body gently bounces below it, the left hand supports now and then
  phone(p,t){ const w=trkIdle(t+1), b=puls(t,1.2), g=ss(.0,1,-osc(t,8,1)+.4); stand(p,.13,.13,.22,.25,.02,-.02); p.wL=.5+.32*w; p.y=-.014-.010*b; p.roll=.045*w; p.sr=-.035*w; p.cr=-.03*w; p.cy=.10+.03*w; p.sp=.0; p.cp=.0; p.hp=-.09+.02*b; p.hy=-.07; p.hr=.02*w;
    hand(p.aR,-.165+.012*osc(t,8,3),1.765+.008*osc(t,4,1),.375,.6); elbow(p.aR,-.32,-1,-.02); palm(p.aR,.97,.0,-.25,.85); p.aR.wf=.02; arm(p.aL,.12+.05*g,.10,.42+.45*g,.22+.25*g); p.aL.tw=-.35; },
  walk(p,t){ wkL(p.L,t); wkR(p.R,t); const c=osc(t,2,0), s=sin(PI*t), c1=osc(t,2,.10); p.y=-.036-.016*osc(t,1,.10); p.x=.020*sin(PI*(t-.05)); p.yaw=-.11*c; p.roll=.042*sin(PI*(t-.08)); p.pitch=.015; p.sp=.025; p.cy=.20*c1; p.sr=-.025*s; p.cr=-.020*s; p.cp=.03; p.hp=.02+.015*osc(t,1,.2); // c 1: left heel strikes, right arm in front
    for(const [A,q] of [[p.aL,-1],[p.aR,1]]){ const f=q*osc(t,2,.12), v=.06*sin(PI*t*.5+q); arm(A,.06+.34*f,.085,.30+.17*f+.05*v,.10); A.tw=-.40; A.wf=.12+.05*q*s; } },
  jog(p,t){ jgL(p.L,t); jgR(p.R,t); const c=osc(t,2,.12), s=sin(PI*(t-.1)); p.y=-.040-.036*osc(t,1,.27); p.x=.010*s; p.z=.0; p.yaw=-.13*osc(t,2,.0); p.roll=.04*s; p.pitch=.06; p.sp=.05; p.cy=.30*osc(t,2,.05); p.cp=.05; p.sr=-.03*s; p.hp=.0;
    for(const [A,q] of [[p.aL,-1],[p.aR,1]]){ const f=q*c; arm(A,.06+.52*f,.14,1.42+.18*f,.22); A.tw=-.1; A.wf=.12; } },
  // both arms up, reaching: long stretch towards the stage, sways through the ribs, a hop now and then
  cheer(p,t){ const w=osc(t,4,1), b=puls(t,1.2), r=osc(t,8,2); stand(p,.15,.15,.25,.25,.03,-.02); p.wL=.5+.25*w; const up=.5-.5*osc(t,1,.1); p.y=-.022+.036*up; p.L.pitch=.30*up*(.5-.45*w); p.R.pitch=.30*up*(.5+.45*w); p.roll=.045*w; p.sr=-.03*w; p.cr=-.05*w; p.cy=.07*r; p.sp=-.02; p.cp=-.03+.03*b; p.hp=-.13+.04*b; p.hy=.05*r; p.hr=.05*w;
    for(const [A,s] of [[p.aL,1],[p.aR,-1]]){ const k=s*osc(t,8,s>0?1:5); hand(A,s*.30+.07*w,1.885+.055*b+.03*k,.17+.06*b+.05*s*r,0); elbow(A,s*1.,-.4,.1); palm(A,-s*.35,.0,1,.8); A.up=.015+.008*k; A.wf=-.18+.30*b; } },
  idle2(p,t){ const w=-.75+.35*osc(t,8,6), b=puls(t); stand(p,.17,.10,.42,.10,.07,-.01); p.wL=.5+.5*w; p.y=-.012-.006*b; p.roll=.085*w; p.sr=-.055*w; p.cr=-.045*w; p.yaw=-.10; p.cy=.08+.03*osc(t,8,1); p.sp=-.02; p.cp=.02+.012*osc(t,4,0); p.hp=.05+.05*b*(.6+.4*osc(t,8,1)); p.hy=.12*osc(t,8,4)+.05; p.hr=-.03;
    hand(p.aL,-.105,1.222,.198,0); elbow(p.aL,1.,-.85,-.15); palm(p.aL,-.2,.1,-1,.7); hand(p.aR,.115,1.150,.272,0); elbow(p.aR,-1.,-.85,-.12); palm(p.aR,.2,-.2,-1,.7); const br=.004*osc(t,4,0); p.aL.y+=br; p.aR.y+=br; p.aL.up=p.aR.up=.008+br; },
  idle3(p,t){ const w=.70+.25*osc(t,8,2), b=puls(t); stand(p,.10,.18,.12,.45,-.01,.05); p.wL=.5+.5*w; p.y=-.012-.006*b; p.roll=.090*w; p.sr=-.05*w; p.cr=-.05*w; p.yaw=.10; p.cy=-.05; p.cp=.03+.012*osc(t,4,0); p.sp=.0; p.hp=.02+.04*b; p.hy=i3L(t); p.hr=.03;
    hand(p.aL,.185,1.005,.045,0); elbow(p.aL,1.,.15,-.55); palm(p.aL,-.9,-.3,-.2,1); p.aL.wf=.0; arm(p.aR,.06+.03*osc(t,8,3),.09,.24,.12); p.aR.tw=-.4; },
  // friend on the left (+x)
  talk(p,t){ const w=.45*osc(t,8,1), g=tkG(t), l=tkL(t); stand(p,.13,.13,.45,-.05,-.03,.04); p.wL=.5+.4*w; p.y=-.014-.008*l; p.yaw=.22; p.roll=.05*w; p.sr=-.03*w; p.cr=-.03*w; p.sy=.10; p.cy=.22; p.sp=.02-.03*l; p.cp=.05-.05*l; p.hy=.78+.05*osc(t,4,1); p.hp=.03+.06*osc(t,2,.5)*(1-l)-.12*l; p.hr=.05*osc(t,8,3);
    hand(p.aR,-.225+.05*g,1.10+.13*g+.03*osc(t,2,1)*g,.27+.10*g,0); elbow(p.aR,-.6,-1,-.3); palm(p.aR,.45,.75*g,.1-.5*(1-g),.8); p.aR.wf=-.05-.15*g*osc(t,2,1.2); arm(p.aL,.10,.09,.40+.06*l,.15); p.aL.tw=-.35; },
  hug(p,t){ const w=osc(t,4,0), b=puls(t,1.1); stand(p,.15,.15,.25,.25,.01,-.01); p.wL=.5+.34*w; p.y=-.020-.012*b; p.roll=.045*w; p.sr=-.02*w; p.cr=.015*w; p.cy=.06; p.cp=.02+.02*b; p.hp=-.03+.05*b; p.hy=.05; p.hr=-.09*w;
    hand(p.aL,.665+0*w,1.445,-.015,.85); elbow(p.aL,.1,.55,-1); palm(p.aL,-.1,-1,.25,.9); p.aL.wf=.45; p.aL.up=.012; arm(p.aR,.08+.04*w,.10,.35,.15); p.aR.tw=-.35; },
  // slow song: one hand on the heart, the other opens towards the stage; they change over the loop
  sing(p,t){ const k=sgK(t), w=osc(t,8,2), b=puls(t,1); stand(p,.14,.13,.25,.25,.06,-.04); p.wL=.5+.34*w; p.y=-.014-.008*b; p.roll=.05*w; p.sr=-.03*w; p.cr=-.03*w; p.cy=.14*(1-2*k)*-1; p.sp=-.01; p.cp=-.02+.02*osc(t,4,0); p.hp=-.12+.05*osc(t,4,2); p.hr=.07*w; p.hy=.03*w;
    const S=(A,s,r)=>{ const m=.5-.5*cos(PI*r), arc=sin(PI*r); hand(A,mix(-s*.035,s*.24,m)+s*.05*arc,mix(1.315,1.655,m)-.03*arc,mix(.170,.545,m)+.06*arc,0); elbow(A,s*1.,mix(-.45,-.9,m),mix(.1,-.1,m)); palm(A,mix(0,-s*.35,m),mix(0,.75,m),mix(-1,.25,m),1); A.wf=mix(.05,-.30,m); }; S(p.aR,-1,k); S(p.aL,1,1-k); },
  drink(p,t){ const s=dkS(t), w=.55*osc(t,8,6), b=puls(t); stand(p,.13,.14,.25,.30,.03,-.02); p.wL=.5+.45*w; p.y=-.014-.007*b; p.roll=.06*w; p.sr=-.04*w; p.cr=-.035*w; p.cy=.05; p.cp=.03-.05*s; p.sp=.0-.02*s; p.hp=.03+.04*b*(1-s)-.20*s; p.hy=.10*osc(t,8,0)*(1-s);
    hand(p.aR,mix(-.175,-.055,s),mix(1.13,1.562,s),mix(.27,.215,s),0); elbow(p.aR,-.85,mix(-1,-.55,s),mix(-.35,.25,s)); palm(p.aR,.95,0,mix(-.25,-.35,s),1); p.aR.wf=.05; p.aR.wd=mix(-.05,.10,s); arm(p.aL,.06,.09,.28,.12); p.aL.tw=-.4; },
  // on the grass, knees up, arms around them
  sit(p,t){ const b=osc(t,4,0), w=osc(t,8,1); p.y=-.765; p.z=-.17; p.pitch=-.10; p.roll=.02*w; p.sp=.26; p.cp=.30+.02*b; p.cr=-.02*w; p.hp=.02+.03*osc(t,2,0); p.hy=.10*w; for(const [F,s] of [[p.L,1],[p.R,-1]]){ F.x=s*.125; F.z=.24+(s>0?.05:0); F.yaw=s*.12; F.up=3; F.pitch=0; }
    const q=.006*b; hand(p.aL,.025,.405+q,.335,1); elbow(p.aL,1.,.15,-.1); palm(p.aL,-.35,.10,-1,.8); hand(p.aR,-.035,.365+q,.385,1); elbow(p.aR,-1.,.15,-.1); palm(p.aR,.35,.10,-1,.8); },
  // finger to the stage on every beat, the other hand rests
  point(p,t){ const h=punch(t)*acc(t), w=osc(t,8,1), b=bounce(t); stand(p,.16,.15,.30,.22,.10,-.07); p.wL=.55+.18*w+.10*h; p.y=-.040+.018*b; p.R.pitch=.10+.12*h; p.yaw=.14; p.roll=.03*w; p.sy=.04; p.sr=-.02*w; p.cy=.02+.12*h; p.cp=.02+.05*h; p.sp=.02; p.cr=.03*h; p.hp=-.03+.06*h; p.hy=-.02;
    hand(p.aR,mix(-.29,-.27,h),mix(1.62,1.785,h),mix(.26,.47,h),0); elbow(p.aR,-1.,-.8,-.05); palm(p.aR,.5,-.85,0,.8); p.aR.wf=.10-.12*h; arm(p.aL,.22+.06*h,.15,1.05,.45); p.aL.tw=-.2; },
  groove(p,t){ grL(p.L,t); grR(p.R,t); const s=grS(t), b=bounce(t), r=osc(t,4,3.4); p.y=-.045+.020*b; p.roll=.05*s; p.yaw=-.06*s; p.sr=-.05*s; p.cr=-.05*r; p.cy=.14*r+.05*osc(t,8,0); p.sp=.04; p.cp=.06; p.hp=.04+.07*puls(t); p.hr=.04*r; // s 1: over the left foot
    for(const [A,q] of [[p.aL,1],[p.aR,-1]]){ const v=osc(t,2,1); arm(A,.36+.16*v+.10*q*r,.14+.05*q*r,1.12+.16*v,.30); A.tw=-.15; A.up=.008*b; }
    { const a1=P1(t), a2=P2(t), a3=P3(t), c=.5-.5*osc(t,2,1); p.cr-=.06*r*a1; p.hp-=.10*a1; p.y-=.020*a3; p.roll+=.03*s*a3;
      duo(p,a1,(A,q)=>{ hand(A,q*.24+.13*r,1.88+.03*osc(t,1,0),.16); elbow(A,q*1.,-.45,.1); palm(A,-q*.4,0,.9,.8); A.wf=-.1; }); // arms sway overhead
      duo(p,a2,(A,q)=>{ hand(A,q*(.046+.21*c),1.24+.02*c,.40-.03*c); elbow(A,q*.9,-1,-.1); palm(A,-q,0,0,1); A.wf=-.45+.4*c; });   // claps on two and four
      duo(p,a3,(A,q)=>{ arm(A,.35+.50*q*s,.30,1.25-.35*q*s,.3); A.tw=-.2; }); } },
  dj(p,t){ const u=djH(t), b=puls(t,1.3), w=osc(t,8,3); stand(p,.16,.16,.25,.25,.06,-.05); p.wL=.5+.25*w; p.y=-.020-.014*b; p.pitch=.08; p.roll=.03*w; p.sp=.12; p.cp=.12; p.sr=-.02*w; p.cr=-.02*w; p.cy=.10*w; p.hp=.22+.12*b; p.hy=.16*osc(t,8,5)*(1-u); p.hr=-.10*u;
    hand(p.aL,.24+.05*w,.945,.475,1); elbow(p.aL,1.,-.4,-.5); palm(p.aL,0,-1,.15,1); p.aL.wf=.10-.10*b; hand(p.aR,mix(-.24,-.135,u)+.03*osc(t,2,0)*(1-u),mix(.945,1.60,u),mix(.475,.10,u),1-u); elbow(p.aR,-1.,mix(-.4,-.6,u),mix(-.5,.35,u)); palm(p.aR,u*.9,u-1,.1,1); },
};
// ---- slow curves used above
var trkIdle=trk(8,[0,1],[2.9,.85],[4.3,-1],[6.9,-.85]), swg=trk(2,[0,1],[.14,1],[1,-1],[1.14,-1]), h2s=trk(8,[0,1],[1,-1],[2,.9],[2.5,1],[3,-.9],[3.5,-1],[4,1],[5,-1],[6,.9],[6.5,1],[7,-.9],[7.5,-1]);
var jsK=trk(8,[0,1],[.55,.15],[1.07,1],[1.55,.15],[2.07,1],[2.55,.15],[3.07,1.05],[3.6,0],[4.08,-1],[4.55,-.45],[5.08,-1],[5.55,0],[6.07,1.15],[6.7,0],[7.5,0]), jsS=trk(8,[0,-1],[.3,-1],[.95,1],[1.3,1],[1.95,-1],[2.3,-1],[2.95,1],[3.3,1],[3.95,-1],[4.3,-1],[4.95,1],[5.3,1],[5.95,-1],[6.3,-1],[7,0],[7.4,0]), jsB=trk(8,[6.4,0],[6.85,1],[7.15,.8],[7.7,0]);
var jsY=trk(1,[0,-.045,1],[.17,-.090],[.42,-.030],[.70,.034]), hopY=trk(4,[0,-.045,1],[.13,-.062],[.5,.002],[1,-.045,1],[1.13,-.075],[1.42,-.005],[1.70,.056],[2,-.035,1],[2.15,-.080],[2.42,-.005],[2.70,.056],[3,-.035,1],[3.15,-.075],[3.55,.0]);
var punch=trk(1,[0,1,1],[.12,.93],[.55,0],[.62,0]), clapO=trk(1,[0,0,1],[.10,.04],[.48,1],[.62,.95]), hbK=trk(4,[0,1],[.10,.96],[.50,.10],[1,1],[1.1,.96],[1.5,.10],[2,1.05],[2.12,1],[2.9,.0],[3.3,-.12],[3.6,-.05]);
var punch2=trk(2,[0,1,1],[.13,.93],[.70,.04],[1.50,0]), hbS=trk(4,[0,1],[1.6,1],[2.05,-1],[3.6,-1]);
// turning on the spot, radians to the left over the phrase. Feet turn on the ball between two beats
const spin=(t,a,b,n)=>{ let v=0; for(let i=0;i<n;i++) v+=ss(a+(b-a)*i/n+.12,a+(b-a)*(i+1)/n+.02,t)*.72/n; return 2*PI*(v+.28*ss(a,b,t)); }, qt=(t,...K)=>{ let v=0; for(let i=0;i<K.length;i+=2) v+=K[i+1]*ss(K[i]-.80,K[i]-.02,t); return v; };
const TURN={ hakken:t=>qt(t,8,.65,12,-1.3,16,.65)+spin(t,24,28,4), hakken2:t=>qt(t,8,-.6,12,1.2,16,-.6)-spin(t,24,28,4), jumpstyle:t=>qt(t,9,PI/2,11,PI/2,13,PI/2,15,PI/2)+(t>30?2*PI*ss(30.10,31.02,t):0), shuffle:t=>qt(t,8,.60,12,-.60)-spin(t,24,28,4), stomp:t=>qt(t,8,.5,12,-1,16,.5), pump:t=>0, groove:t=>qt(t,24,.6,28,-1.2,31.9,.6) };
export const turnAt=(name,beat)=>{ const f=TURN[name]; return f?f(((beat%32)+32)%32):0; };
var shT=trk(8,[0,0],[3.45,0],[4,1],[7.45,1]), shD=trk(8,[4,-1],[5.4,-1],[6,1],[7.4,1]), stS=trk(2,[0,1],[.25,1],[1,-1],[1.25,-1]), grS=trk(4,[0,1],[1.4,1],[2.1,-1],[3.4,-1],[4,1]);
var i3L=trk(8,[0,0],[1.5,0],[2.4,.45],[4,.40],[4.8,-.25],[6,-.30],[6.9,0]), tkG=trk(8,[0,.3],[.8,1],[1.8,.55],[2.6,1],[3.8,.9],[4.8,.1],[6.8,.05]), tkL=trk(8,[4.3,0],[5.1,1],[5.8,.8],[6.8,0]), sgK=trk(8,[0,1],[2.6,1],[4,0],[6.6,0],[8,1]), dkS=trk(8,[1.8,0],[3.1,1],[4.5,1],[5.7,0]), djH=trk(8,[3.6,0],[4.6,1],[6.6,1],[7.5,0]);
// sec: length of a beat in play; bal 0: pelvis x z as authored; sway > 1: softer pendulum, larger weight shift; lead 1: arms and head reach their targets exactly on time
const OPT = { idle:{sec:.8}, idle2:{sec:.8}, idle3:{sec:.8}, talk:{sec:.8}, hug:{sec:.6}, sing:{sec:.8}, drink:{sec:.8}, sit:{sec:.8,bal:0,look:.3}, phone:{sec:.7,look:.9}, cheer:{sec:.5,lead:.9,stiff:1.2}, clap:{lead:1,stiff:2.2,shake:.5}, pump:{lead:1,stiff:1.7}, point:{lead:1,stiff:1.7}, headbang:{lead:1,stiff:1.3,look:.25}, ride:{bal:0,lead:.9}, carry:{lead:1,shake:0}, flag:{lead:1,stiff:1.6,shake:.4}, walk:{bal:0,sec:.5,lead:.8}, jog:{bal:0,lead:.9}, stomp:{sway:1.6,lead:.9,stiff:1.3}, groove:{sway:1.8,lead:.8}, hakken:{sway:1.3,lead:.9,stiff:1.35}, hakken2:{lead:.9,stiff:1.6}, jumpstyle:{lead:.9,stiff:1.2}, shuffle:{lead:.9,stiff:1.3}, mosh:{sway:1.3,lead:.9}, dj:{lead:.9,sec:.5} };

// ---- small 3x3 maths, columns [xx,xy,xz, yx,yy,yz, zx,zy,zz]
const mul=(a,b)=>[a[0]*b[0]+a[3]*b[1]+a[6]*b[2],a[1]*b[0]+a[4]*b[1]+a[7]*b[2],a[2]*b[0]+a[5]*b[1]+a[8]*b[2], a[0]*b[3]+a[3]*b[4]+a[6]*b[5],a[1]*b[3]+a[4]*b[4]+a[7]*b[5],a[2]*b[3]+a[5]*b[4]+a[8]*b[5], a[0]*b[6]+a[3]*b[7]+a[6]*b[8],a[1]*b[6]+a[4]*b[7]+a[7]*b[8],a[2]*b[6]+a[5]*b[7]+a[8]*b[8]];
const ap=(m,v)=>[m[0]*v[0]+m[3]*v[1]+m[6]*v[2],m[1]*v[0]+m[4]*v[1]+m[7]*v[2],m[2]*v[0]+m[5]*v[1]+m[8]*v[2]], apT=(m,v)=>[dot3(m,0,v),dot3(m,3,v),dot3(m,6,v)], dot3=(m,i,v)=>m[i]*v[0]+m[i+1]*v[1]+m[i+2]*v[2];
const RX=a=>{const c=cos(a),s=sin(a);return[1,0,0,0,c,s,0,-s,c];}, RY=a=>{const c=cos(a),s=sin(a);return[c,0,-s,0,1,0,s,0,c];}, RZ=a=>{const c=cos(a),s=sin(a);return[c,s,0,-s,c,0,0,0,1];};
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], mulS=(a,s)=>[a[0]*s,a[1]*s,a[2]*s], len=a=>sqrt(dot(a,a)), nrm=a=>mulS(a,1/(len(a)||1)), crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eul=(y,p,r)=>mul(RY(y),mul(RX(p),RZ(r))), J=REST, seg=(a,b)=>len(sub(J[a],J[b]));
const LA=seg(10,11), LB=seg(11,12), UA=seg(4,5), FA=seg(5,6), PALM=.074; // palm centre below the wrist
// axes of a limb piece: y points from the lower to the upper end, z as close as possible to the bend direction
const limb=(from,to,z)=>{ const y=nrm(sub(from,to)), q=nrm(sub(z,mulS(y,dot(z,y)))), x=crs(y,q); return [x[0],x[1],x[2],y[0],y[1],y[2],q[0],q[1],q[2]]; };
const bendAt=(L,a,b)=>acos(min(1,max(-1,(a*a+L*L-b*b)/(2*a*L))));

// pose record -> [{r:3x3, o:joint position}] for all bones
export function skeleton(p) {
  const out=new Array(16), r0=eul(p.yaw,p.pitch,p.roll), o0=add(J[0],[p.x,p.y,p.z]); out[0]={r:r0,o:o0};
  const child=(i,pi,loc)=>{ const P=out[pi]; out[i]={ r:mul(P.r,loc), o:add(P.o,ap(P.r,sub(J[i],J[pi]))) }; };
  child(1,0,eul(p.sy,p.sp,p.sr)); child(2,1,eul(p.cy,p.cp,p.cr)); child(3,2,eul(p.hy,p.hp,p.hr));
  const C=out[2];
  for(const [a,i,s] of [[p.aL,4,1],[p.aR,7,-1]]){
    let U=mul(RX(-a.f),mul(RZ(s*a.s),RY(-s*a.t))), F, sh, tip; const at=lift=>add(sub(J[i],J[2]),[-s*.35*lift,lift,0]); // everything in chest space
    const low=u=>.046*ss(.15,.95,-u[4]); // shoulder blade lifts with a raised arm
    if(a.ik<.999){ sh=at(a.up+low(U)); F=mul(U,RX(-a.e)); }
    if(a.ik>.001){ let g=sub([a.x,a.y,a.z],J[2]); if(a.g>.001){ const w=apT(C.r,sub([a.x,a.y,a.z],C.o)); g=add(mulS(g,1-a.g),mulS(w,a.g)); } let pole=nrm([a.px,a.py,a.pz]);
      if(a.ik<.999){ const el=add(sh,ap(U,[0,-UA,0])), pf=add(el,ap(F,[0,-FA-PALM,0])); g=add(mulS(pf,1-a.ik),mulS(g,a.ik)); pole=nrm(add(mulS(nrm(sub(el,mulS(add(sh,pf),.5))),1-a.ik),mulS(pole,a.ik))); }
      let el; for(let k=0;k<2;k++){ sh=at(a.up+(k?low(U):.012)); const d=sub(g,sh), lb=FA+PALM, L=min((UA+lb)*.992,max(.12,len(d))), u=nrm(d), q=nrm(sub(pole,mulS(u,dot(pole,u)))), an=bendAt(L,UA,lb); el=add(sh,add(mulS(u,UA*cos(an)),mulS(q,UA*sin(an)))); tip=add(sh,mulS(u,L)); U=limb(sh,el,sub(tip,el)); }
      F=limb(el,tip,U.slice(6)); { const x=[U[0],U[1],U[2]], y=[F[3],F[4],F[5]], z=crs(x,y); F=[...x,...y,...z]; } }
    let tw=a.tw; if(a.pn>.001){ const n=[a.nx,a.ny,a.nz], v=apT(F,n); const w=atan2(v[2],-v[0]*s); tw=mix(tw,min(1.5,max(-1.5,w)),a.pn); }
    F=mul(F,RY(s*tw*.45)); out[i]={ r:mul(C.r,U), o:add(C.o,ap(C.r,sh)) }; child(i+1,i,[1,0,0,0,1,0,0,0,1]); out[i+1].r=mul(C.r,F); child(i+2,i+1,mul(RY(s*tw*.55),mul(RZ(-s*a.wf),RX(-a.wd)))); }
  for(const [f,i,s] of [[p.L,10,1],[p.R,13,-1]]){ const hip=add(o0,ap(r0,sub(J[i],J[0]))); let ank=ankle(f), d=sub(ank,hip), L=len(d), mx=(LA+LB)*.996; if(L>mx){ ank=add(hip,mulS(d,mx/L)); d=sub(ank,hip); L=mx; }
    const dir=mulS(d,1/L), ky=f.yaw*.75+p.yaw*.25+s*.10, pole=[sin(ky),f.up,cos(ky)], z=nrm(sub(pole,mulS(dir,dot(pole,dir)))), a=bendAt(L,LA,LB), knee=add(hip,add(mulS(dir,LA*cos(a)),mulS(z,LA*sin(a)))); // knee points where the foot points
    out[i]={r:limb(hip,knee,z),o:hip}; out[i+1]={r:limb(knee,ank,z),o:knee}; out[i+2]={r:eul(f.yaw,f.pitch,0),o:ank}; }
  return out;
}
// The sole is a stiff plate with a little toe spring: it rolls over the ball / the heel edge, its lowest point is at height f.y
const BALL=.150, HEEL=-.074, SOLE=[[-.085,.006],[-.074,0],[.150,0],[.174,.009]];
function ankle(f){ const c=cos(f.pitch), s=sin(f.pitch), px=f.pitch>0?BALL:HEEL; let lo=1; for(const [z,y] of SOLE) lo=min(lo,(y-.085)*c-z*s); const dz=px-(px*c+(-.085)*s); // rolling about the contact keeps it in place
  const k=.135, cy=cos(f.yaw), sy=sin(f.yaw); return [f.x-sy*k+sy*dz, f.y-lo, f.z-.01+k-cy*k+cy*dz]; }

// ---- from the authored targets to the final loop
let N=128; const MASS=[.14,.14,.20,.08,.028,.016,.007,.028,.016,.007,.105,.047,.014,.105,.047,.014], MC=[[0,-.02,.0],[0,.10,.0],[0,.08,.0],[0,.13,.01],[0,-.13,0],[0,-.12,0],[0,-.06,0],[0,-.13,0],[0,-.12,0],[0,-.06,0],[0,-.18,0],[0,-.18,0],[0,-.05,.05],[0,-.18,0],[0,-.18,0],[0,-.05,.05]], MT=MASS.reduce((a,b)=>a+b);
export function com(S){ const c=[0,0,0]; for(let i=0;i<16;i++){ const q=add(S[i].o,ap(S[i].r,MC[i])); for(let k=0;k<3;k++) c[k]+=q[k]*MASS[i]/MT; } return c; }
// damped spring driven by a periodic target, half a lap is enough to settle into the loop. hz in 1/beat, ahead = read the target early (beats)
function spring(v, hz, z, ahead){ let lo=v[0], hi=v[0]; for(const q of v){ lo=min(lo,q); hi=max(hi,q); } if(hi-lo<1e-6) return v;
  const M=4, w=2*PI*hz, h=1/(16*M), a=w*w*h, b=2*z*w*h, o=new Float64Array(N), g=new Float64Array(N*M), s=Math.round(ahead*16*M); for(let k=0;k<N*M;k++){ const q=k%M/M, i=(k-k%M)/M; g[((k-s)%(N*M)+N*M)%(N*M)]=v[i]*(1-q)+v[(i+1)%N]*q; }
  let x=v[0], d=0; for(let k=N*M/2;k<2*N*M;k++){ d+=a*(g[k%(N*M)]-x)-b*d; if(k>=N*M&&k%M===0) o[k/M-N]=x; x+=d*h; } return o; }
const DEF={ sec:.4, bal:1, sway:1, lead:.6, shake:1, look:.55, stiff:1 }, cache={};
export function track(name){
  if(cache[name]) return cache[name]; const N0=N; try { return build(name); } finally { N=N0; } }
function build(name){ N=16*PER(name); const D=DANCE[name], o={...DEF,...OPT[name]}, F=[], raw=[]; for(let k=0;k<N;k++){ const p=base(); D(p,k/16); raw.push(p); F.push(p); } N=16*PER(name);
  // vertical jolts of the pelvis shake everything that hangs on it
  const y=raw.map(p=>p.y), jolt=y.map((_,k)=>max(-3,min(3,(y[(k+1)%N]+y[(k+N-1)%N]-2*y[k])*256))*o.shake);
  const run=(get,set,hz,z)=>{ const f=hz*o.sec*o.stiff, v=raw.map(get), r=spring(v,f,z,2*z/(2*PI*f)*o.lead); for(let k=0;k<N;k++) set(F[k],r[k]); };
  raw.forEach((p,k)=>{ const j=jolt[k]; p.sp+=.012*j; p.cp+=.016*j; p.hp+=.030*j; for(const a of [p.aL,p.aR]){ a.e-=.035*j*(1-a.ik); a.up-=.004*j; a.wd-=.04*j; } p.hy-=o.look*(p.yaw+p.sy+p.cy); p.hp-=o.look*.8*(p.pitch+p.sp+p.cp); p.hr-=o.look*.8*(p.roll+p.sr+p.cr); });
  for(const [ks,hz,z] of [[['sy','sp','sr'],8,.75],[['cy','cp','cr'],6.5,.68],[['hy','hp','hr'],4.6,.60]]) for(const k of ks) run(p=>p[k],(p,v)=>{p[k]=v;},hz,z);
  for(const A of ['aL','aR']) for(const k of ARMK) { const [hz,z]=k==='f'||k==='s'||k==='t'||k==='up'?[6,.66]:k==='e'?[5,.55]:k==='wf'||k==='wd'||k==='tw'?[4,.48]:k==='x'||k==='y'||k==='z'?[6,.70]:[5,1]; run(p=>p[A][k],(p,v)=>{p[A][k]=v;},hz,z); }
  // balance: support point from the contacts, centre of mass = support low-passed with the pendulum time sqrt(h/g)
  const load=(f)=>f.y>.012?0:1-.75*ss(0,.55,abs(f.pitch)), sup=raw.map(p=>{ const a=p.wL<0?load(p.L):p.wL, b=p.wL<0?load(p.R):1-p.wL; if(a+b<.01) return null; const q=f=>{ const c=f.pitch>.02?.13:f.pitch<-.02?-.06:.045; return [f.x+sin(f.yaw)*(c-.135),f.z+.125+cos(f.yaw)*(c-.135)]; }, l=q(p.L), r=q(p.R); return [(l[0]*a+r[0]*b)/(a+b),(l[1]*a+r[1]*b)/(a+b)]; });
  if(o.bal>0&&sup.some(s=>s)){ for(let k=0;k<N;k++) if(!sup[k]){ let i=k,j=k; while(!sup[(i+N)%N]) i--; while(!sup[j%N]) j++; const a=sup[(i+N)%N], b=sup[j%N], u=(k-i)/(j-i); sup[k]=[mix(a[0],b[0],u),mix(a[1],b[1],u)]; }
    const T=.31/o.sec/o.sway*16, q=exp(-1/T), want=[0,1].map(c=>{ let v=sup.map(s=>s[c]); for(const dir of [1,-1]){ let x=v[0]; const r=v.slice(); for(let k=0;k<3*N;k++){ const i=((dir*k)%N+N)%N; x=x*q+v[i]*(1-q); r[i]=x; } v=r; } return v; });
    const ax=raw.map(p=>[p.x,p.z]); let off=F.map(()=>[0,0]);
    for(let it=0;it<2;it++){ const e=F.map((p,k)=>{ if(k%2) return null; p.x=off[k][0]; p.z=off[k][1]; const c=com(skeleton(p)); return [want[0][k]-c[0],want[1][k]-c[2]]; }); off=off.map((v,k)=>{ const a=k%2?e[k-1]:e[k], b=k%2?e[(k+1)%N]:a; return [v[0]+(a[0]+b[0])*.5/.80,v[1]+(a[1]+b[1])*.5/.80]; }); }
    F.forEach((p,k)=>{ p.x=ax[k][0]+off[k][0]*o.bal; p.z=ax[k][1]+off[k][1]*o.bal; }); }
  // a planted leg never over-stretches: lower the pelvis, softly in time
  let need=F.map(p=>{ let d=0; for(const [f,i] of [[p.L,10],[p.R,13]]){ if(f.y>.03&&!o.reach) continue; const hip=add(add(J[0],[p.x,p.y,p.z]),ap(eul(p.yaw,p.pitch,p.roll),sub(J[i],J[0]))), a=ankle(f), h2=(LA+LB)**2*.988-(hip[0]-a[0])**2-(hip[2]-a[2])**2; d=max(d,hip[1]-a[1]-sqrt(max(.01,h2))); } return d; });
  const wide=need.map((_,k)=>{ let m=0; for(let j=-2;j<=2;j++) m=max(m,need[(k+j+N)%N]); return m; }); F.forEach((p,k)=>{ let s=0,w=0; for(let j=-2;j<=2;j++){ const g=3-abs(j); s+=g*wide[(k+j+N)%N]; w+=g; } p.y-=s/w; });
  return cache[name]=F;
}
const lerpPose=(a,b,u)=>{ const o=base(); for(const k of [...ROOTK,...BODYK]) o[k]=mix(a[k],b[k],u); for(const A of ['aL','aR']) for(const k of ARMK) o[A][k]=mix(a[A][k],b[A][k],u); for(const A of ['L','R']) for(const k of FOOTK) o[A][k]=mix(a[A][k],b[A][k],u); return o; };
// Cross-fade of two moves for one figure: the records are mixed, not the bones, so arms keep their length. k 0 = a, 1 = b. out: 48 vec4 for uBones
const armMix=(a,b,k)=>{ const o={}; for(const q of ARMK) o[q]=mix(a[q],b[q],k); const pick=(ks,s)=>{ for(const q of ks) o[q]=s[q]; };
  if(a.ik<.02&&b.ik>.02) pick(['x','y','z','g','px','py','pz'],b); else if(b.ik<.02&&a.ik>.02) pick(['x','y','z','g','px','py','pz'],a); if(a.ik>.98&&b.ik<.02) pick(['f','s','e','t'],b); else if(b.ik>.98&&a.ik<.02) pick(['f','s','e','t'],a); if(a.pn<.02&&b.pn>.02) pick(['nx','ny','nz'],b); else if(b.pn<.02&&a.pn>.02) pick(['nx','ny','nz'],a); return o; };
export function poseBones(out, a, ta, b, tb, k){ let p=pose(DANCES[k<.001?a:b],k<.001?ta:tb); if(k>.001&&k<.999){ const q=pose(DANCES[a],ta), m=lerpPose(q,p,k); m.aL=armMix(q.aL,p.aL,k); m.aR=armMix(q.aR,p.aR,k); p=m; }
  const S=skeleton(p); for(let i=0;i<16;i++){ const {r,o}=S[i], t=sub(o,ap(r,REST[i])); for(let q=0;q<3;q++){ const j=(i*3+q)*4; out[j]=r[q]; out[j+1]=r[3+q]; out[j+2]=r[6+q]; out[j+3]=t[q]; } } return out; }
export function pose(name, t){ const F=track(name), P=PER(name), n=F.length, x=((t%P)+P)%P*16, i=floor(x), u=x-i; return u<1e-6?F[i%n]:lerpPose(F[i%n],F[(i+1)%n],u); }
export const solve = (name, t) => skeleton(pose(name, t));

// Texture layout: height = DANCES.length*ROWS, width = 4 parts of 48 texels (16 bones * 3 rows of a 3x4 matrix: rest space -> posed figure space) and one texel for the turn of each part (cos, sin)
const TW=PARTS*48+PARTS;
export function *bakeSteps(THREE) {
  const W=TW, H=DANCES.length*ROWS, f16=THREE.DataUtils.toHalfFloat, data=new Uint16Array(W*H*4);
  for(let di=0;di<DANCES.length;di++){ const d=DANCES[di], P=PER(d); track(d); yield di/DANCES.length; for(let v=0;v<PARTS;v++) for(let k=0;k<ROWS;k++){ const row=(di*ROWS+k)*W, w=row+PARTS*48+v, a=turnAt(d,v*8+k/16); data[w*4]=f16(cos(a)); data[w*4+1]=f16(sin(a)); if(v&&P===8){ data.copyWithin((row+v*48)*4,row*4,(row+48)*4); continue; }
      const S=solve(d,(v*8+k/16)%P); for(let b=0;b<16;b++){ const {r,o}=S[b], t=sub(o,ap(r,REST[b])); for(let q=0;q<3;q++){ const i=(row+v*48+b*3+q)*4; data[i]=f16(r[q]); data[i+1]=f16(r[3+q]); data[i+2]=f16(r[6+q]); data[i+3]=f16(t[q]); } } } }
  const T=new THREE.DataTexture(data,W,H,THREE.RGBAFormat,THREE.HalfFloatType); T.minFilter=T.magFilter=THREE.LinearFilter; T.generateMipmaps=false; T.needsUpdate=true; return T;
}
export function bakeDances(THREE) { const g=bakeSteps(THREE); for(;;){ const r=g.next(); if(r.done) return r.value; } }
// GLSL: vec4 rows of bone b in dance d at beat t. aB = boneA, boneB, weightOfB.
//  skin(d, beat, aB, p, n)                 plain pose, without the turn
//  turnV(d, beat)                          how far the dancer has turned on the spot; add it to his facing (one texture read)
//  feel(beat, r)                           per-person timing: someone snaps early into the beat, another drags; whole beats stay where they are. No texture reads.
//  posture(r, p, n)                        per-person stance after skin(): leans, stoops, sways the shoulders a little; feet stay planted. No texture reads.
//  skinAmp(d, beat, amp, aB, p, n)         amp 1 = full move, .6 = lazy: blends towards standing (idle at half tempo). Doubles the texture reads: near figures only, and only dances with low arms (a raised arm would shrink).
//  Never use feel() for walk and jog: their phase is distance.
export const ARMLONG = `float armB(float b){ return step(3.5,b)*step(b,9.5); }\nvec3 armLong(vec3 p, vec3 aB){ float d=1.43-p.y; if(d>0.) p.y-=mix(armB(aB.x),armB(aB.y),aB.z)*(.08*min(d,.55)+.06*max(d-.55,0.)); return p; }\n`;
export const DANCE_GLSL = /* glsl */`
#ifdef BONES
uniform vec4 uBones[48]; // one figure posed on the CPU (poseBones)
void boneM(float d, float beat, float b, out vec4 r0, out vec4 r1, out vec4 r2){ int i=int(b+.5)*3; r0=uBones[i]; r1=uBones[i+1]; r2=uBones[i+2]; }
vec2 turnV(float d, float beat){ return vec2(1.,0.); }
#else
uniform sampler2D uDanceTex;
void boneM(float d, float beat, float b, out vec4 r0, out vec4 r1, out vec4 r2){ float q=beat*.125,fl=floor(q), v=(d*${ROWS}.+.5+(q-fl)*${ROWS-1}.)/${DANCES.length*ROWS}.; float x=(mod(fl,${PARTS}.)*48.+b*3.+.5)/${TW}.; r0=textureLod(uDanceTex,vec2(x,v),0.); r1=textureLod(uDanceTex,vec2(x+1./${TW}.,v),0.); r2=textureLod(uDanceTex,vec2(x+2./${TW}.,v),0.); }
vec2 turnV(float d, float beat){ float q=beat*.125,fl=floor(q); return textureLod(uDanceTex,vec2((${PARTS*48}.5+mod(fl,${PARTS}.))/${TW}.,(d*${ROWS}.+.5+(q-fl)*${ROWS-1}.)/${DANCES.length*ROWS}.),0.).xy; } // cos and sin of the turn to the left
#endif
${ARMLONG}// BODY agent: joint-centred rigid blend. The two bones share the joint of the child (always the higher index), so the blended rotation is re-orthonormalised
// and turned about that joint: no collapsing elbows, knees or shoulders. gBend: 0 straight .. 1 folded, only where two bones meet (cloth creases use it).
float gBend=0.;
vec3 restJ(float b){ if(b<3.5) return vec3(0.,b<.5?.94:b<1.5?1.08:b<2.5?1.28:1.52,b<2.5?0.:.005); float s=1.; if(b>6.5&&b<9.5||b>12.5){ s=-1.; b-=3.; }
  return b<4.5?vec3(.20*s,1.43,0.):b<5.5?vec3(.225*s,1.1168,0.):b<6.5?vec3(.225*s,.836,.01):b<10.5?vec3(.095*s,.90,0.):b<11.5?vec3(.10*s,.49,.01):vec3(.10*s,.085,-.01); }
void skin(float d, float beat, vec3 aB, inout vec3 p, inout vec3 n){ p=armLong(p,aB); vec4 a0,a1,a2,b0,b1,b2,q=vec4(p,1.); boneM(d,beat,aB.x,a0,a1,a2); if(aB.z<.001){ p=vec3(dot(a0,q),dot(a1,q),dot(a2,q)); n=normalize(vec3(dot(a0.xyz,n),dot(a1.xyz,n),dot(a2.xyz,n))); return; }
  boneM(d,beat,aB.y,b0,b1,b2); float w=aB.z; gBend=max(gBend,(3.-dot(a0.xyz,b0.xyz)-dot(a1.xyz,b1.xyz)-dot(a2.xyz,b2.xyz))*w*(1.-w)); a0=mix(a0,b0,w); a1=mix(a1,b1,w); a2=mix(a2,b2,w);
  vec4 j=vec4(restJ(max(aB.x,aB.y)),1.); vec3 o=vec3(dot(a0,j),dot(a1,j),dot(a2,j)), v=p-j.xyz, x=normalize(a0.xyz), y=normalize(a1.xyz-x*dot(x,a1.xyz)), z=cross(x,y); p=o+vec3(dot(x,v),dot(y,v),dot(z,v)); n=normalize(vec3(dot(x,n),dot(y,n),dot(z,n))); }
float feel(float beat, vec4 r){ float a=6.28318*fract(beat*.5); return beat+(fract(r.x*5.7+r.w*2.3)-.5)*.11*sin(a*2.)+(fract(r.y*7.1+r.z*3.1)-.5)*.10*sin(a); }
void posture(vec4 r, inout vec3 p, inout vec3 n){ vec2 l=(fract(r.xy*vec2(9.1,6.7)+r.zw*2.1)-.5)*vec2(.07,.12)+vec2(0.,.012); float h=max(p.y-.55,0.), k=h*h/(h+.35); p.xz+=l*k; p.y-=dot(l*k,l)*.5; n.y-=dot(n.xz,l)*step(.55,p.y); n=normalize(n); }
void skinAmp(float d, float beat, float amp, vec3 aB, inout vec3 p, inout vec3 n){ vec3 q=p,m=n; skin(d,beat,aB,p,n); if(amp<.99){ skin(0.,beat*.5,aB,q,m); p=mix(q,p,amp); n=normalize(mix(m,n,amp)); } }
`;
