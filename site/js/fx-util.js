// Shared helpers for the light & pyro show.
export const clamp=(x,a,b)=>x<a?a:x>b?b:x, sat=x=>x<0?0:x>1?1:x, lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{ x=sat((x-a)/(b-a)); return x*x*(3-2*x); };
export const fract=x=>x-Math.floor(x);
export const hash=n=>fract(Math.sin(n*127.1+11.7)*43758.5453);
export const hash2=(a,b)=>fract(Math.sin(a*127.1+b*311.7+3.1)*43758.5453);

// 256² RGBA tileable fbm. r: billows, g: finer fbm, b: ridged filaments, a: low-frequency
export function noiseTexture(THREE){
  const N=256, d=new Uint8Array(N*N*4);
  const layer=(seed,base,oct,ridge)=>{
    const out=new Float32Array(N*N); let amp=1,tot=0;
    for(let o=0,f=base;o<oct;o++,f*=2,amp*=.55){ tot+=amp;
      const g=new Float32Array(f*f); for(let i=0;i<f*f;i++) g[i]=hash2(i+seed*977,o*13.7+seed);
      for(let y=0;y<N;y++){ const v=y/N*f,y0=v|0,y1=(y0+1)%f; let ty=v-y0; ty=ty*ty*(3-2*ty);
        for(let x=0;x<N;x++){ const u=x/N*f,x0=u|0,x1=(x0+1)%f; let tx=u-x0; tx=tx*tx*(3-2*tx);
          let n=lerp(lerp(g[y0*f+x0],g[y0*f+x1],tx),lerp(g[y1*f+x0],g[y1*f+x1],tx),ty);
          if(ridge) n=1-Math.abs(n*2-1); out[y*N+x]+=n*amp; } } }
    let lo=1e9,hi=-1e9; for(const v of out){ if(v<lo)lo=v; if(v>hi)hi=v; }
    for(let i=0;i<out.length;i++) out[i]=(out[i]-lo)/(hi-lo); return out; };
  const L=[layer(1,4,5),layer(2,8,5),layer(3,6,4,true),layer(4,3,3)];
  for(let i=0;i<N*N;i++) for(let c=0;c<4;c++) d[i*4+c]=L[c][i]*255;
  const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat); t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter; t.generateMipmaps=true; t.needsUpdate=true; return t;
}

// strip geometry: x 0..1 along (n segments), y -1..1 across
export function strip(THREE,n,count){
  const g=new THREE.InstancedBufferGeometry(), p=[], ix=[];
  for(let i=0;i<=n;i++){ p.push(i/n,-1,0, i/n,1,0); if(i<n){ const a=i*2; ix.push(a,a+1,a+2, a+2,a+1,a+3); } }
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.setIndex(ix); g.instanceCount=count; return g;
}
export function inst(THREE,g,name,count,size=4){
  const a=new THREE.InstancedBufferAttribute(new Float32Array(count*size),size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name,a); return a;
}
export function mesh(THREE,g,o,order){
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,...o}));
  m.frustumCulled=false; m.renderOrder=order; m.matrixAutoUpdate=false; return m;
}

// 32³ tileable volume noise. r: soft billows, g: finer turbulence
export function noise3D(THREE){
  const N=32, d=new Uint8Array(N*N*N*4), lay=(seed,base,oct,ch)=>{ const o=new Float32Array(N*N*N); let amp=1;
    for(let k=0,f=base;k<oct;k++,f*=2,amp*=.55){ const g=new Float32Array(f*f*f); for(let i=0;i<g.length;i++) g[i]=hash2(i+seed*577,k*7.3+seed); const at=(x,y,z)=>g[((z%f)*f+(y%f))*f+(x%f)];
      for(let z=0,i=0;z<N;z++) for(let y=0;y<N;y++) for(let x=0;x<N;x++,i++){ const u=x/N*f,v=y/N*f,w=z/N*f,a=u|0,b=v|0,c=w|0; let r=u-a,s=v-b,t=w-c; r=r*r*(3-2*r);s=s*s*(3-2*s);t=t*t*(3-2*t);
        o[i]+=amp*lerp(lerp(lerp(at(a,b,c),at(a+1,b,c),r),lerp(at(a,b+1,c),at(a+1,b+1,c),r),s),lerp(lerp(at(a,b,c+1),at(a+1,b,c+1),r),lerp(at(a,b+1,c+1),at(a+1,b+1,c+1),r),s),t); } }
    let lo=1e9,hi=-1e9; for(const q of o){ if(q<lo)lo=q; if(q>hi)hi=q; } for(let i=0;i<o.length;i++) d[i*4+ch]=(o[i]-lo)/(hi-lo)*255; };
  lay(5,4,3,0); lay(9,8,2,1); const t=new THREE.Data3DTexture(d,N,N,N); t.format=THREE.RGBAFormat; t.type=THREE.UnsignedByteType; t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping; t.minFilter=t.magFilter=THREE.LinearFilter; t.generateMipmaps=false; t.needsUpdate=true; return t;
}
