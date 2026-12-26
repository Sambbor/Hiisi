// numeric checks: node check.mjs [file] [dance...]
const f=process.argv[2]||'./dances.mjs'; const m=await import(f); const only=process.argv.slice(3); const {DANCES,solve,REST}=m;
const ap=(r,v)=>[r[0]*v[0]+r[3]*v[1]+r[6]*v[2],r[1]*v[0]+r[4]*v[1]+r[7]*v[2],r[2]*v[0]+r[5]*v[1]+r[8]*v[2]], add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), len=a=>Math.hypot(...a);
const pt=(S,b,rest)=>add(S[b].o,ap(S[b].r,sub(rest,REST[b])));
const segd=(p,q,a,b)=>{ let best=9; for(let i=0;i<=8;i++){ const x=add(p,sub(q,p).map(v=>v*i/8)); const d=sub(b,a),t=Math.min(1,Math.max(0,dot(sub(x,a),d)/dot(d,d))); best=Math.min(best,len(sub(x,add(a,d.map(v=>v*t))))); } return best; };
// torso as ellipse stack in rest space of the owning bone. returns penetration depth of point x with radius r
const TOR=[[0,.90,.172,.118,-.01],[0,1.0,.162,.108,0],[1,1.10,.154,.104,.004],[1,1.20,.166,.110,.005],[2,1.30,.180,.117,.004],[2,1.39,.182,.108,0]];
const inv=(r,v)=>[r[0]*v[0]+r[1]*v[1]+r[2]*v[2],r[3]*v[0]+r[4]*v[1]+r[5]*v[2],r[6]*v[0]+r[7]*v[1]+r[8]*v[2]];
const torso=(S,x,r,bulk,f)=>{ let w=0; for(const [b,y,wx,wz,cz] of TOR){ const l=add(inv(S[b].r,sub(x,S[b].o)),REST[b]); if(Math.abs(l[1]-y)>.055) continue; let A=wx*(1+bulk*.1-(f?.08:0))+.006,B=wz*(1+bulk*.1)+(f&&y>1.2&&y<1.36&&l[2]>0?.03:0)+.006; const u=l[0]/A,v=(l[2]-cz)/B,k=Math.hypot(u,v)||1e-3, surf=1/k; const d=Math.hypot(l[0],l[2]-cz)*(1-surf); w=Math.max(w,r-d); } return w; };
let rows=[];
for(const d of DANCES){ if(only.length&&!only.includes(d)) continue; const PP=(m.PHRASE&&m.PHRASE[d])||8, N=PP*64, FR=[]; for(let k=0;k<N;k++) FR.push(solve(d,k/64));
  const R={d}; let minF=9,slide=0,maxSl=0,eMin=9,eMax=0,kMin=9,kMax=0,wrapV=0,pt_=0,ph=0,pl=0,pa=0,elT=0,where={},hop=0; const V=d==='walk'?m.WALK_M_PER_BEAT:d==='jog'?m.JOG_M_PER_BEAT:0;
  const note=(k,v,t,x='')=>{ if(!where[k]||v>where[k][0]) where[k]=[v,(t/64).toFixed(2)+x]; };
  for(let k=0;k<N;k++){ const S=FR[k],S2=FR[(k+1)%N];
    for(const [i,s] of [[12,1],[15,-1]]){ const pts=[[-.096,.007],[-.084,0],[-.04,0],[.05,0],[.140,0],[.164,.009]].flatMap(([z,y])=>[-.03,.03].map(x=>[REST[i][0]+x,y,z])); let lo=9; const w=pts.map(p=>pt(S,i,p)), w2=pts.map(p=>pt(S2,i,p)); for(const p of w) lo=Math.min(lo,p[1]); minF=Math.min(minF,lo);
      if(!['ride'].includes(d)){ let j=-1,mn=9; w.forEach((p,q)=>{ const a=p[1]+w2[q][1]; if(a<mn){mn=a;j=q;} }); if(w[j][1]<.004&&w2[j][1]<.004){ const v=Math.hypot(w2[j][0]-w[j][0],w2[j][2]-w[j][2]+V/64)*64; if(v>.02){ slide+=v/64; } if(v>maxSl){maxSl=v;note('sl',v,k,i===12?'L':'R');} } } }
    for(const [u,s] of [[4,1],[7,-1]]){ const a=S[u].o,b=S[u+1].o,c=S[u+2].o, h=pt(S,u+2,[REST[u+2][0],.80,.01]); const e=Math.acos(Math.min(1,dot(sub(b,a),sub(c,b))/len(sub(b,a))/len(sub(c,b)))); eMin=Math.min(eMin,e); if(e>eMax) eMax=e;
      for(const bulk of [-.28,0,.5]){ const f=bulk<-.2, ra=.045*(1+bulk*.24); for(const [p,q,r] of [[b,c,ra],[c,h,.036]]) for(let i=0;i<=5;i++){ const x=add(p,sub(q,p).map(v=>v*i/5)); let w=torso(S,x,r*(i===0&&p===b?.8:1),bulk,f); if(w>pt_){pt_=w;} note('tor',w,k,(s>0?'L':'R')+(p===b?'f':'h')+i); } }
      const hc=pt(S,3,[0,1.68,.0]),hd=pt(S,3,[0,1.60,.0]); for(const [p,q,r] of [[a,b,.05],[b,c,.042],[c,h,.036]]){ const w=r+.088-segd(p,q,hd,hc); if(w>ph) ph=w; note('head',w,k,(s>0?'L':'R')); }
      for(const t of [10,13]) for(const [p,q,r] of [[b,c,.042],[c,h,.036]]){ const w=r+.075-segd(p,q,S[t].o,S[t+1].o); if(w>pl) pl=w; note('leg',w,k,(s>0?'L':'R')); } }
    { const w=.084-segd(S[5].o,pt(S,6,[.225,.80,.01]),S[8].o,pt(S,9,[-.225,.80,.01])); if(w>pa) pa=w; note('arms',w,k); }
    { const w=.10-segd(S[11].o,S[12].o,S[14].o,S[15].o); note('shins',w,k); R.shins=Math.max(R.shins||0,w); }
    for(const t of [10,13]){ const a=S[t].o,b=S[t+1].o,c=S[t+2].o, e=Math.acos(Math.min(1,dot(sub(b,a),sub(c,b))/len(sub(b,a))/len(sub(c,b)))); kMin=Math.min(kMin,e); kMax=Math.max(kMax,e); }
    if(k%4===0){ const S3=FR[(k+4)%N]; for(let b=0;b<16;b++) wrapV=Math.max(wrapV,len(sub(S3[b].o,S[b].o))*16); if(wrapV===Math.max(wrapV)) ; }
  }
  const cm=x=>(x*100).toFixed(1); console.log(d.padEnd(10),'footY',cm(minF).padStart(5),'| slide cm/loop',cm(slide).padStart(6),'max m/beat',maxSl.toFixed(2),'@'+(where.sl?.[1]||''),'| elbow',eMin.toFixed(2),eMax.toFixed(2),'knee',kMin.toFixed(2),kMax.toFixed(2),'| torso',cm(pt_),'@'+(pt_>0?where.tor[1]:''),'head',cm(ph),'@'+(ph>0?where.head[1]:''),'thigh',cm(pl),'@'+(pl>0?where.leg[1]:''),'arms',cm(pa),'@'+(pa>0?where.arms[1]:''),'shins',cm(R.shins),'@'+where.shins[1]); }
