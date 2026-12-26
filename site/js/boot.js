// Starting without freezing the page, and choosing / adjusting the graphics level for the machine.
export const LADDER = ['mini','low','mid','high'];
export const breathe = (ms = 0) => new Promise(r => setTimeout(r, ms));

// Short test on a throwaway context: name of the graphics chip and how long a fixed amount of shader work takes (about 1 GFLOP).
export function probe() {
  const out = { name:'', ms:0, soft:false, ok:false };
  try {
    const c = document.createElement('canvas'); c.width = c.height = 512; const gl = c.getContext('webgl2', { antialias:false, depth:false, powerPreference:'high-performance' }); if (!gl) return out; out.ok = true;
    const e = gl.getExtension('WEBGL_debug_renderer_info'); out.name = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); out.soft = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(out.name);
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(v,0.,1.); }'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform float k; out vec4 o; void main(){ vec4 p=vec4(gl_FragCoord.xy*.0019,k,.37); for(int i=0;i<128;i++) p=p.yzwx*(p*.61+.17)-p.wxyz*.43; o=fract(p); }'));
    gl.linkProgram(p); gl.useProgram(p); const u = gl.getUniformLocation(p, 'k'), px = new Uint8Array(4), run = n => { const t = performance.now(); for (let i = 0; i < n; i++) { gl.uniform1f(u, i*.13+n); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now()-t; };
    run(1); let b = 1e9; for (let i = 0; i < 5; i++) { b = Math.min(b, run(4)); if (b > 40) break; } out.ms = b; gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) { console.error(e); }
  return out;
}
export function guessTier(p, touch) {
  if (p.soft || p.ms > 14) return 'mini'; if (touch) return 'low'; if (p.ms > 2.6) return 'low';
  return p.ms < 1.4 && /NVIDIA|GeForce|RTX|Radeon (RX|Pro)|Apple M|Arc/i.test(p.name) ? 'high' : 'mid';
}

// Compiles materials in the background and draws each mesh once into a tiny target, a few at a time, so the page stays alive.
export function createWarm(THREE, ctx) {
  const { renderer, scene, camera } = ctx, gl = renderer.getContext(), par = !!gl.getExtension('KHR_parallel_shader_compile'), done = new WeakSet(), props = renderer.properties;
  renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search); // reading the logs would block the page until everything is compiled
  const rt = new THREE.WebGLRenderTarget(32, 32, { type:THREE.HalfFloatType, depthBuffer:true, samples:ctx.Q.tier === 'high' ? 2 : 0 });
  const mats = m => Array.isArray(m.material) ? m.material : [m.material];
  return async function warm(roots, onP) {
    const list = []; for (const r of roots) r.traverse(o => { if (o.material && mats(o).some(m => !done.has(m))) { list.push(o); mats(o).forEach(m => done.add(m)); } });
    const start = o => { const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.compile(o, camera, scene); renderer.setRenderTarget(old); return mats(o).map(m => props.get(m).currentProgram).filter(Boolean); };
    const ahead = par ? 4 : 1, jobs = new Array(list.length); let begun = 0;
    for (let i = 0; i < list.length; i++) {
      while (begun < Math.min(list.length, i + ahead)) { jobs[begun] = start(list[begun]); begun++; await breathe(); }
      const t = performance.now(); if (par) while (jobs[i].some(p => !p.isReady()) && performance.now()-t < 45000) await breathe(12); else for (const p of jobs[i]) { gl.getProgramParameter(p.program, gl.LINK_STATUS); await breathe(); }
      const o = list[i], v = o.visible, old = renderer.getRenderTarget(), ma = o.matrixWorldAutoUpdate, fc = o.frustumCulled, g = o.geometry, ic = g.instanceCount; o.visible = true; o.frustumCulled = false; if (ic !== undefined) g.instanceCount = Math.min(2, Math.max(1, ic)); // empty lists too, otherwise the driver finishes the job in the middle of the show
      o.matrixWorldAutoUpdate = false; renderer.setRenderTarget(rt);
      try { renderer.render(o, camera); } finally { o.visible = v; o.frustumCulled = fc; if (ic !== undefined) g.instanceCount = ic; o.matrixWorldAutoUpdate = ma; renderer.setRenderTarget(old); }
      onP?.((i+1)/list.length); await breathe();
    }
  };
}

// Watches the frame rate. Slow: sharpness and scenery go down step by step, people near you and the stage stay to the last. Comfortable for a while: one step back up.
export function createGovernor({ touch, tier, start = 0, apply, giveUp }) {
  const SLOW = tier === 'mini' ? 1/18 : 1/42, FAST = tier === 'mini' ? 1/32 : 1/54; // the lightest level trades some smoothness for a readable picture
  const STEPS = [[1,0],[.85,0],[.85,1],[.72,1],[.72,2],[.60,2],[.60,3],[tier === 'mini' ? .54 : touch ? .55 : .48,3]], N = STEPS.length; let i = Math.min(N-1, Math.max(0, start|0)), t = 0, n = 0, sum = 0, good = 0, bad = 0, skip = .8, ups = 0;
  const set = k => { i = k; t = n = sum = good = 0; skip = .5; apply(STEPS[i][0], STEPS[i][1], i); };
  return { get step() { return i; }, apply:() => apply(STEPS[i][0], STEPS[i][1], i), pause(s = 1) { skip = Math.max(skip, s); t = n = sum = 0; },
    frame(raw) { if (raw > 3) { return; } if (skip > 0) { skip -= raw; return; } t += raw; n++; sum += Math.min(raw, 1); if (t < 1.1 || n < 4) return; const a = sum/n; t = n = sum = 0;
      if (a > SLOW) { good = 0; if (i < N-1) { bad = 0; ups = Math.max(ups, 1); set(Math.min(N-1, i + (a > .16 ? 4 : a > .09 ? 2 : 1))); } else if (a > (tier === 'mini' ? .2 : 1/20) && ++bad >= 5) { bad = -1e9; giveUp?.(a); } }
      else if (a < FAST) { good += 1.1; if (i > 0 && good > 14*(1+ups*2) && ups < 4) { ups++; set(i-1); } } else good = 0; } };
}
