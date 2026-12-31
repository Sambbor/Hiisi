// Renderer, shared state (S), shared uniforms (U), HDR bloom post chain.
export const TIERS = {
  mini: { tier:'low',  mini:true, crowdFar:2400, farMesh:500, crowdNear:44, beams:22, lasers:48, particles:0.2, haze:false, px:0.62, bloom:3 }, // office machines and software rendering
  low:  { tier:'low',  crowdFar:2400, crowdNear:120, beams:36, lasers:90,  particles:0.4, haze:false, px:1.0,  bloom:4 },
  mid:  { tier:'mid',  crowdFar:4500, crowdNear:240, beams:60, lasers:160, particles:0.75, haze:true, px:1.25, bloom:5 },
  high: { tier:'high', crowdFar:9000, crowdNear:420, beams:76, lasers:240, particles:1.0, haze:true,  px:1.5,  bloom:6 },
};
const FLOATS = ['Time','Beat','BeatPhase','Kick','Energy','Mood','Fire','Strobe','Break','Build','Hands','Phones','Bands','Dusk','Dawn','Walk','Fill','Leave'];

export function createCtx(THREE, canvas, tier) {
  const Q = { ...TIERS[tier] };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:false, alpha:false, powerPreference:'high-performance', stencil:false });
  renderer.setClearColor(0x000000, 1);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 1200);
  camera.rotation.order = 'YXZ';
  const U = {}, S = { section:'gate', sectionBeat:0, sectionLen:64, bar:0, beatInt:0, newBeat:false, newBar:false, kickNow:false,
    calm:false, view:'drone', player:{x:0,y:1.72,z:34}, awake:0,
    colA:new THREE.Color(1,.18,.04), colB:new THREE.Color(.1,.6,1), flash:new THREE.Color(0,0,0) };
  for (const k of FLOATS) { U['u'+k] = { value:0 }; S[k[0].toLowerCase()+k.slice(1)] = 0; }
  U.uColA = { value:new THREE.Vector3(1,.18,.04) }; U.uColB = { value:new THREE.Vector3(.1,.6,1) };
  // player interaction with the crowd (written by dance.js)
  U.uPl = { value:new THREE.Vector4(0,47,0,0) }; U.uDance = { value:new THREE.Vector4(0,0,0,0) }; U.uPit = { value:new THREE.Vector4(0,30,0,0) }; U.uSplit = { value:0 }; U.uWave = { value:new THREE.Vector2(0,0) }; U.uRain = { value:0 }; U.uSight = { value:new THREE.Vector4(0,0,0,0) };
  Object.assign(S, { rain:0, roar:0, roarNow:0, third:0, dance:0, danceAmt:0, ring:0, pit:{x:0,z:30,r:0,amt:0}, split:0, wave:{r:0,k:0}, sight:0 });
  // kick engine (written by audio/main, read by show and fx): attack 0..1, sub sustain 0..1, build-up tension 0..1, kickroll 0..1; live = listening, lookAhead = sectionLen of a build is exact
  Object.assign(S, { kickAtk:0, kickSub:0, hiRise:0, kickRoll:0, live:false, lookAhead:false });
  S.fill = 1; U.uLamps = { value:[0,1,2,3].map(() => new THREE.Vector4(0,0,0,0)) };
  U.uCam = { value:new THREE.Vector3() }; U.uFlash = { value:new THREE.Vector3() };
  return { scene, camera, renderer, Q, U, S };
}

export function syncUniforms(ctx) {
  const { U, S, camera } = ctx;
  for (const k of ['fire','strobe','kick','energy','mood','break','build','hands','phones','bands','dusk','dawn','walk','fill','leave','kickAtk','kickSub','hiRise','kickRoll']) if (!Number.isFinite(S[k])) S[k] = 0; // one bad value would black out the frame
  for (const c of [S.colA,S.colB,S.flash]) if (!Number.isFinite(c.r+c.g+c.b)) c.setRGB(0,0,0);
  U.uTime.value=S.time; U.uBeat.value=S.beat; U.uBeatPhase.value=S.beatPhase; U.uKick.value=S.kick; U.uEnergy.value=S.energy; U.uMood.value=S.mood;
  U.uFire.value=S.fire; U.uStrobe.value=S.calm?0:S.strobe; U.uBreak.value=S.break; U.uBuild.value=S.build; U.uHands.value=S.hands; U.uPhones.value=S.phones; U.uBands.value=S.bands;
  U.uDusk.value=S.dusk; U.uDawn.value=S.dawn; U.uWalk.value=S.walk; U.uFill.value=S.fill; U.uLeave.value=S.leave;
  U.uColA.value.set(S.colA.r,S.colA.g,S.colA.b); U.uColB.value.set(S.colB.r,S.colB.g,S.colB.b);
  U.uPl.value.set(S.player.x,S.player.z,S.ring,S.third); U.uDance.value.set(S.dance,S.danceAmt,0,0); U.uPit.value.set(S.pit.x,S.pit.z,S.pit.r,S.pit.amt); U.uSplit.value=S.split; U.uRain.value=S.rain; U.uWave.value.set(S.wave.r,S.wave.k);
  U.uFlash.value.set(S.flash.r,S.flash.g,S.flash.b); U.uCam.value.copy(camera.position);
}

const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export function createPost(THREE, ctx) {
  const { renderer, Q, U } = ctx;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  quad.frustumCulled = false; qs.add(quad);
  const mat = (fs, un) => new THREE.ShaderMaterial({ vertexShader:VS, fragmentShader:'varying vec2 vUv;\n'+fs, uniforms:un, depthTest:false, depthWrite:false });
  const down = mat(`uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 s(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; c=min(c,vec3(24.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,1.5,l)/(1.+l*.04);} return c; }
    void main(){ vec3 c=s(vec2(0.))*4.+s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)); gl_FragColor=vec4(c/8.,1.); }`,
    { t:{value:null}, px:{value:new THREE.Vector2()}, first:{value:0} });
  const up = mat(`uniform sampler2D t, base; uniform vec2 px; uniform float r;
    vec3 s(float x,float y){ return texture2D(t,vUv+vec2(x,y)*px).rgb; }
    void main(){ vec3 c=(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.)+2.*(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))+4.*s(0.,0.))/16.; gl_FragColor=vec4(texture2D(base,vUv).rgb+c*r,1.); }`,
    { t:{value:null}, base:{value:null}, px:{value:new THREE.Vector2()}, r:{value:.85} });
  const final = mat(`uniform sampler2D t,b; uniform float uTime,uStrobe,uKick,aber,bl,expo; uniform vec2 res;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uTime)*43758.5453); }
    void main(){ vec2 d=vUv-.5; float r2=dot(d,d); vec2 o=d*r2*(.006+aber*.02);
      vec3 c=vec3(texture2D(t,vUv+o).r,texture2D(t,vUv).g,texture2D(t,vUv-o).b);
      c+=texture2D(b,vUv).rgb*bl; c*=expo; c=max(vec3(0.),c-.012); c=aces(c);
      float lu=dot(c,vec3(.3,.59,.11)); c=max(vec3(0.),mix(vec3(lu),c,1.12)); c=mix(c,c*c*(3.-2.*c),.35);
      c=pow(c,vec3(1./2.2)); c*=1.-r2*.55; c+=(h(gl_FragCoord.xy)-.5)*.025; gl_FragColor=vec4(c,1.); }`,
    { t:{value:null}, b:{value:null}, uTime:U.uTime, uStrobe:U.uStrobe, uKick:U.uKick, aber:{value:0}, bl:{value:.115}, expo:{value:.8}, res:{value:new THREE.Vector2()} });
  let rt, dn=[], ups=[];
  const mk=(w,h,depth)=>new THREE.WebGLRenderTarget(Math.max(2,w|0),Math.max(2,h|0),{type:THREE.HalfFloatType,depthBuffer:!!depth,samples:depth&&Q.tier==='high'?2:0,generateMipmaps:false});
  function setSize(w,h){ [rt,...dn,...ups].forEach(x=>x&&x.dispose()); dn=[];ups=[]; rt=mk(w,h,true); let a=w/2,b=h/2;
    for(let i=0;i<Q.bloom;i++){ dn.push(mk(a,b)); ups.push(mk(a,b)); a/=2;b/=2; } final.uniforms.res.value.set(w,h); }
  const pass=(m,target)=>{ quad.material=m; renderer.setRenderTarget(target); renderer.render(qs,qc); };
  function render(){ renderer.setRenderTarget(rt); renderer.clear(); renderer.render(ctx.scene,ctx.camera);
    let src=rt; dn.forEach((d,i)=>{ down.uniforms.t.value=src.texture; down.uniforms.px.value.set(1/src.width,1/src.height); down.uniforms.first.value=i?0:1; pass(down,d); src=d; });
    let acc=dn[dn.length-1];
    for(let i=dn.length-2;i>=0;i--){ up.uniforms.t.value=acc.texture; up.uniforms.base.value=dn[i].texture; up.uniforms.px.value.set(1/acc.width,1/acc.height); pass(up,ups[i]); acc=ups[i]; }
    final.uniforms.t.value=rt.texture; final.uniforms.b.value=acc.texture; pass(final,null); }
  const { expo, bl } = final.uniforms;
  const unit = x => Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
  let dazzle = 0, bright = false, afterglow = 0;
  function update(dt) {
    dt = Number.isFinite(dt) ? Math.min(.1, Math.max(0, dt || 0)) : 0;
    const S = ctx.S, f = S.flash;
    const flash = f ? unit(.2126*f.r + .7152*f.g + .0722*f.b) : 0;
    const field = S.sleep != null || S.section === 'hush' ? 0 : (1-unit(S.blackout))*(1-unit(S.walk));
    const music = unit(S.energy)*(1-.9*unit(S.break)) + .35*unit(S.build) + .1*unit(S.kick);
    const burst = Math.max(unit(S.fire), unit(S.strobe), flash, unit(S.awake));
    // Retain short flashes through the pupil's response delay.
    afterglow = Math.max(burst, afterglow*Math.exp(-dt/.42));
    const lum = field * unit(music + afterglow);
    const dusk = unit(S.dusk/.3), dawn = unit(S.dawn/.2);
    let target = 1.10 - .35*lum;
    target += (.92-.1*lum-target)*dusk;
    target += (.82-target)*dawn;

    // Pupil latency on a bright edge, then faster contraction than dilation.
    let eye = Number.isFinite(expo.value) ? expo.value : .8;
    if (S.calm) {
      target = Math.min(.96, Math.max(.78, target));
      eye = Math.min(.96, Math.max(.78, eye));
      dazzle = 0;
    } else if (!bright && lum > .78 && eye > .95 && !dawn && !dusk) dazzle = .14;
    bright = lum > .78 || (bright && lum > .5);
    const hold = Math.min(dt, dazzle);
    dazzle -= hold;
    const tau = target > eye ? 3.4 : S.calm ? 2.4 : .65;
    expo.value = eye + (target-eye)*(1-Math.exp(-(dt-hold)/tau));
    const lift = unit((eye-.95)/.12)*unit((lum-.55)/.3)*(1-dawn)*(1-dusk);
    bl.value = S.calm ? .115 : .115 + .03*lift;
  }
  return { setSize, render, update, get expo(){ return expo.value; }, final, warmables:[down, up, final].map(m => new THREE.Mesh(quad.geometry, m)) };
}
