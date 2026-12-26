import * as THREE from './three.module.min.js'; import * as D from '../site/js/dances.js';
let t=performance.now(); D.bakeDances(THREE); console.log('bake',performance.now()-t|0,'ms');
// continuity: biggest jump of any joint between frames, per dance, and where
for(const d of Object.keys(D.PHRASE)){ let m=0,w='',a=0,aw=''; const F=[]; for(let k=0;k<514;k++)F.push(D.solve(d,k/16)); for(let k=1;k<513;k++)for(let b=0;b<16;b++){ const v=Math.hypot(...[0,1,2].map(i=>F[k][b].o[i]-F[k-1][b].o[i])); if(v>m){m=v;w=(k/16).toFixed(2)+' '+D.BONES[b];} const q=Math.hypot(...[0,1,2].map(i=>F[k+1][b].o[i]+F[k-1][b].o[i]-2*F[k][b].o[i])); if(q>a){a=q;aw=(k/16).toFixed(2)+' '+D.BONES[b];} } console.log(d.padEnd(10),'step',(m*100).toFixed(1),'cm @',w,'| jerk',(a*100).toFixed(1),'@',aw); }
