// Shared by the forest path, the sky and the field: where the path runs, where the sun is, how fog glows in the woods.
export const GATE = [0, 184], SUN = [.70, .12, -.70], DUSKDIR = [-.72, .0, -.69]; // stage faces south: the sun sets behind its left side and rises behind its right side
const PTS = [[-82,268],[-62,270],[-42,279],[-18,272],[-6,256],[-14,240],[-24,228],[-16,212],[-3,203],[0,192],[0,184],[0,170],[0,150]];
export const PATH = (() => { const o = []; for (let i = 0; i < PTS.length-1; i++) { const p0 = PTS[Math.max(0,i-1)], p1 = PTS[i], p2 = PTS[i+1], p3 = PTS[Math.min(PTS.length-1,i+2)], n = Math.ceil(Math.hypot(p2[0]-p1[0], p2[1]-p1[1]));
  for (let k = 0; k < n; k++) { const t = k/n, q = j => .5*(2*p1[j] + (p2[j]-p0[j])*t + (2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t*t + (3*p1[j]-p0[j]-3*p2[j]+p3[j])*t*t*t); o.push([q(0), q(1)]); } } o.push(PTS[PTS.length-1]); return o; })();
export const PATH_S = (() => { const s = [0]; for (let i = 1; i < PATH.length; i++) s.push(s[i-1] + Math.hypot(PATH[i][0]-PATH[i-1][0], PATH[i][1]-PATH[i-1][1])); return s; })();
export const PATH_LEN = PATH_S[PATH_S.length-1];
export const GATE_S = (() => { let b = 0; PATH.forEach((p, i) => { if (p[1] >= GATE[1]) b = i; }); return PATH_S[b]; })();
// nearest point: writes d (metres), s (metres from the start), x, z into `out`
export function nearPath(x, z, out = {}) { let bi = 0, bd = 1e9; for (let i = 0; i < PATH.length; i++) { const dx = PATH[i][0]-x, dz = PATH[i][1]-z, d = dx*dx+dz*dz; if (d < bd) { bd = d; bi = i; } } const a = PATH[Math.max(0, bi-1)], b = PATH[Math.min(PATH.length-1, bi+1)], ux = b[0]-a[0], uz = b[1]-a[1], L = Math.hypot(ux, uz)||1, t = Math.max(-1, Math.min(1, ((x-PATH[bi][0])*ux+(z-PATH[bi][1])*uz)/L)); out.x = PATH[bi][0]+ux/L*t; out.z = PATH[bi][1]+uz/L*t; out.d = Math.hypot(x-out.x, z-out.z); out.s = PATH_S[bi]+t; out.tx = ux/L; out.tz = uz/L; return out; }
export function pathAt(s, side = 0, out = {}) { s = Math.max(0, Math.min(PATH_LEN-.01, s)); let i = Math.min(PATH.length-2, Math.floor(s/PATH_LEN*(PATH.length-1))); while (i > 0 && PATH_S[i] > s) i--; while (i < PATH.length-2 && PATH_S[i+1] < s) i++; const a = PATH[i], b = PATH[i+1], L = PATH_S[i+1]-PATH_S[i]||1, t = (s-PATH_S[i])/L, tx = (b[0]-a[0])/L, tz = (b[1]-a[1])/L; out.x = a[0]+(b[0]-a[0])*t - tz*side; out.z = a[1]+(b[1]-a[1])*t + tx*side; out.tx = tx; out.tz = tz; return out; }
// GLSL. Needs LIT_UNIFORMS (uDusk, uDawn, uWalk, uColA.. are in there).
export const WOODS = /* glsl */`
// light of the show filling the mist between the trees; d = view direction (from the camera). Dusk blue, afterglow, stage colours on the beat, dawn.
vec3 woodsGlow(vec3 d){ vec3 s=normalize(vec3(-uCam.x,20.,-uCam.z)); float a=max(dot(d,s),0.), near=smoothstep(300.,180.,uCam.z), up=max(d.y,0.); float lvl=(.12+.88*uEnergy)*(.42+1.05*uKick*mix(1.,.4,uCalm))*uDim*(1.-.8*uDawn);
  float th=atan(d.y-s.y+.10,d.x*-s.z+d.z*s.x); float ray=(.5+.5*sin(th*13.+uTime*.21))*(.5+.5*sin(th*29.-uTime*.33+1.7))+.5*pow(.5+.5*sin(th*7.-uTime*.17+4.),4.); ray=mix(.42,ray,smoothstep(-.03,.10,d.y)); // shafts fanning out above the stage
  vec3 show=mix(uColB,uColA,smoothstep(.55,.97,a))*(.016+pow(a,3.)*.105+pow(a,14.)*(.16+.34*ray)*(.6+.4*near)+pow(a,60.)*.20)*lvl*(.72+.6*near);
  vec3 c=vec3(.005,.009,.019)*(1.+.4*uWalk)+vec3(.028,.050,.092)*uDusk*(1.-.35*up)+vec3(.105,.042,.030)*uDusk*pow(max(dot(d,normalize(vec3(-.72,.05,-.69))),0.),3.)*exp(-up*2.)+uFlash*.02;
  float w=smoothstep(.0,.8,uDawn), g=max(dot(d,vec3(.70,.12,-.70)),0.); c+=vec3(.085,.120,.185)*w+(vec3(.60,.26,.085)*g*g*g*.45+vec3(1.,.55,.22)*pow(g,14.)*.55)*w*uDawn; // morning
  return c+show; }
vec3 woodsFog(vec3 c, vec3 P){ vec3 v=P-uCam; float D=length(v); return mix(c,woodsGlow(v/max(D,.01)),1.-exp(-D*mix(.032,.016,uDawn))); }
`;
