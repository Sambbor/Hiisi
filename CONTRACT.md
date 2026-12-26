# HIISI – shared contract (read fully)
A first-person 3D hardstyle festival in the browser. Original Finnish-night world: "HIISI". Main stage = giant demon elk (Hiiden hirvi) mask
with LED antlers spanning the stage, rotating "Sampo" rings behind the head, standing-stone facade. Spectacle level: the biggest
outdoor hardstyle main stages + dark mystical indoor ones. NEVER copy logos, names or stage designs of real festivals. No copyrighted music.
Must look jaw-dropping, and run on a normal laptop AND a phone (quality tiers).

## Code rules
- Plain ES modules in `site/js/`, unminified, readable, no bundler. No `import 'three'`: every factory receives THREE (r170) as first argument. No three addons.
- WebGL2. No external assets/URLs (CSP). Everything procedural. User-visible strings Finnish. Code comments short English.
- Only edit files you own. No per-frame allocations in update(). InstancedBufferGeometry/InstancedMesh + ShaderMaterial for quantity. frustumCulled=false on instanced things moved in shader.
- Rendering: scene goes to a HalfFloat linear RT, then engine.js does bloom + ACES tonemap + sRGB + grain. So ShaderMaterials output LINEAR colour, may exceed 1 (HDR: LEDs 2-6, laser core 4-10). Do NOT include tonemapping/colorspace chunks. Bloom threshold ~1.0.
- Additive stuff: transparent, depthWrite:false, blending Additive. Opaque stuff writes depth. WATCH overdraw: huge additive quads near camera kill phones.
- Night scene: mostly black with strong coloured light. Contrast is everything. Not a milky haze.

## Coordinates (metres, y up)
Stage front edge at z=0, facing +z (audience). Stage x -58..58, up to ~48 high, depth to z=-22. Stage deck height 5. DJ booth platform: DJ eye at (0,8.8,-3) looking +z over crowd.
Elk head centre about (0,24,-4), muzzle pointing forward/down over the booth; antlers spread to x≈±42, y≈46. Sampo rings centred (0,27,-10), radii 13-22.
Crowd area x -75..75, z 7..150. Player spawns at (0,1.72,34), eye height 1.72. FOH tower around (0,0,70). Delay towers x=±38,z=60 & 110.

## ctx (made by engine.js)
ctx = { scene, camera, renderer, Q, U, S }
Q = quality { tier:'low'|'mid'|'high', crowdFar, crowdNear, beams(max moving heads), lasers(max laser beams), particles(0..1 scale), haze(bool) }
U = shared uniforms, use the SAME object refs in ShaderMaterials ({...U subset}):
  uTime(s) uBeat(float, continuous beat count) uBeatPhase(0..1) uKick(0..1, jumps to 1 on kick then decays ~0.25s) uEnergy(0..1 musical intensity)
  uMood(0..1 audience energy, raised by the player) uFire(0..1 light from flames now) uStrobe(0..1 white flash now) uBreak(0..1 calm break) uBuild(0..1 progress of buildup)
  uHands(0..1) uPhones(0..1 phone lights) uBands(0..1 LED wristbands) uColA uColB (vec3 linear palette) uCam(vec3 camera pos) uFlash(vec3 firework flash colour*intensity)
S = the same as plain JS numbers plus: S.section 'gate'|'intro'|'break'|'build'|'drop'|'raw'|'drop2', S.sectionBeat (float beats since section start), S.sectionLen (beats),
  S.bar (int), S.beatInt, S.newBeat (bool this frame), S.newBar, S.kickNow (bool this frame), S.calm (bool: reduced light: NO strobes/fast flashing), S.view 'crowd'|'dj'|'drone', S.player {x,y,z}, S.awake(0..1: "Hiisi herää" finale mode)
  S.colA,S.colB THREE.Color = palette. The SHOW (fx agent, show.js) writes colA/colB, fire, strobe, hands, phones, bands, flash into S; engine copies S->U every frame. Audio/main write the rest.

## Modules
- js/stage.js  `createStage(THREE,ctx)` -> { group, anchors, update(dt) }  anchors:
   flames:[Vector3] (≈14: deck front line, antler tips/facade tops) co2:[Vector3] (≈8 deck front) heads:[{p:Vector3,n:Vector3}] (≥56 moving heads: facade rows, antlers underside, deck floor, roofline)
   lasers:[{p,n}] (≈12 laser emitters: symmetric, booth sides, facade mid, top) fireworks:[Vector3] (≈9 launch points behind/on the stage) eyes:[Vector3,Vector3]
- js/world.js  `createWorld(THREE,ctx)` -> { group, update(dt) } sky, ground, forest, crowd, flags, towers, ferris wheel.
- js/fx.js  `createFx(THREE,ctx,anchors)` -> { group, update(dt), trigger(name, strength=1) } names: flames lasers strobe co2 fireworks confetti blinder blackout bands phones mines
- js/show.js  `createShow(THREE,ctx,fx)` -> { update(dt), look } automatic light director: chooses looks per section/bars, drives fx + S palette. Manual triggers from the player go to fx.trigger and must read clearly on top of the auto show.
- js/audio.js  see audio brief.
- js/engine.js, js/main.js, index.html: lead.

## Testing (no GPU here, software GL, 2 cores shared by several agents – be frugal)
`python3 dev/shot.py out.jpg "mods=stage,world,fx&section=drop&beat=9.1&run=2.0&cam=0,1.72,34,0,20,-5&tier=mid" [WxH]` renders one still through the real engine/bloom,
after simulating `run` seconds up to that beat. mods = any subset that exists. Cam = eye xyz, target xyz. fov=70 default (&fov=). Prints console errors. Default 960x540.
Look at your own stills with the Read tool, be a harsh critic, iterate. Typical cams: crowd 0,1.72,34,0,20,-5 | far 0,3,95,0,18,0 | dj 0,8.8,-3,0,4,50 | drone 45,28,70,0,16,0 | close 10,1.72,14,0,18,-4

# ROUND 2: dancing and close-up quality
`js/dances.js` (lead): skeleton BONES/REST (16 bones), dance ids `ID` {idle,hakken,jumpstyle,shuffle,pump,headbang,stomp,mosh,clap,ride,carry,flag,phone,walk,cheer,hakken2}, `bakeDances(THREE)` -> texture for `uDanceTex`,
`DANCE_GLSL` -> `skin(danceId, beat, vec3(boneA,boneB,weightB), inout p, inout n)` in figure space (feet y=0, facing +z, left=+x). Contact sheets: shots/s1.png, s2.png. ctx.danceTex = the baked texture (create lazily if missing: `ctx.danceTex ??= bakeDances(THREE)`).
New shared uniforms (in U, always present):
  uPl   vec4(player x, z, ring, third)  ring = radius (0..3.4 m) of the open dance circle around the player; third=1 when camera is third person
  uDance vec4(dance id the player is dancing, amount 0..1 of nearby people copying it, -, -)
  uPit  vec4(x, z, radius, amt) moshpit/wall-of-death area; amt 0..1 = violence (0 = people stand at the edge looking in, 1 = everyone inside moshing in a swirl)
  uSplit 0..1 wall of death: within the pit's z range (±radius) the crowd parts away from x=pit.x leaving an empty corridor half-width = split*radius*0.6
  uWave vec2(radius m, strength) shout ripple expanding from the player: people around that radius throw both arms up
`js/people.js` (world agent): `createPersonGeometry(THREE, detail 'near'|'hero')` skinned to the skeleton, and `personMaterial(THREE, ctx, opts)`; `createAvatar(THREE,ctx)` -> { group, set({x,z,y,yaw,dance,prev,blend,beat,visible,flag,carrier}) , update() } the player's own hero figure.

# ROUND 3: "Koko ilta" – one evening from dusk to sunrise (READ THIS FULLY)
The player walks a winding forest path at dusk towards the bass (~1 min), passes the festival gate, joins the warm-up on a half-full field while the sky darkens,
a blackout, the main set at night, and finally sunrise while the crowd walks home. ~11 min. Field venue only. Everything must keep working and look UNCHANGED when all new values are at their defaults.
New S values = uniforms (engine.js copies them; defaults in brackets):
  S.dusk -> uDusk [0]  1 = late-August Finnish dusk (sun just set), fades to 0 during the warm-up
  S.dawn -> uDawn [0]  0..1: ~.0-.4 blue hour with a growing orange band, ~.4-.7 the sun edge rises over the forest, 1 = low golden sun, light morning mist, readable colours
  S.walk -> uWalk [0]  1 = camera is in the forest (woods fog, woods lighting), 0 on the field; eased over the last metres before the gate
  S.fill -> uFill [1]  share of the crowd that has arrived (.35 at the start of the warm-up .. 1)
  S.leave -> uLeave [0] 0..1 over ~100 s at dawn: people turn round and walk away to the south (+z); at 1 about 6-10 % remain
  uLamps vec4[4] (xyz, intensity 0..1): the lanterns nearest to the camera, for lighting PEOPLE in the woods (written by path.js into ctx.U.uLamps.value). Uniform array: declare `uniform vec4 uLamps[4];` where used.
New sections: 'warm' (warm-up, kick on every beat, energy .4-.6), 'hush' (blackout before the main set), 'dawn' (sunrise music, no kick). uDusk,uDawn,uWalk are already declared in LIT_UNIFORMS.
Compass: the stage faces south, so -z = north. Sun sets behind the LEFT side of the stage (DUSKDIR) and rises behind the RIGHT side (SUN), both in js/woods-lib.js.
js/woods-lib.js (owner: forest agent; others import only): PATH geometry (from (-82,268) winding to the gate at (0,184), then straight to (0,150)), nearPath, pathAt, WOODS glsl (woodsGlow(dir), woodsFog(c,P)).
Player corridor: |distance to path| < 2.4 m, eye 1.72. Between z=184 and z=150 a straight avenue |x|<9.
Harness params: dusk, dawn, walk, fill, leave, mods=path. e.g. dev/shot.py out.jpg "mods=path,stage,world,fx&section=warm&beat=9.1&run=2&dusk=1&walk=1&tier=mid&cam=-62,1.72,270,-42,2.2,279"
Machine has 2 cores shared by three workers and software GL: a still takes 10-40 s. Use 960x540 or smaller, one shot at a time, never leave processes running.
Ownership this round – edit ONLY your files:
  forest agent: js/path.js (new), js/woods-lib.js
  sky agent: js/world.js, world-env.js, world-lib.js, world-crowd.js, stage-lib.js, people.js
  lead: engine.js, main.js, player.js, evening.js (new), show.js, audio.js, index.html, stage.js, dance.js, sky.js, fx*.js, dev/, synth/

# ROUND 4: people up close (READ THIS FULLY)
Goal: the festival people must hold up at 0.7-4 m from the camera. Today they look like shop dummies: egg heads, tube necks, hair like a helmet, painted faces with a permanently round mouth,
visible seams at shoulder/neck/wrist, mitten hands, clothes like body paint, stiff joints, everybody identical in build. Target: a good stylised-realistic indie game (clean confident forms, believable proportions and
fabric, lively faces), NOT photorealism and NOT uncanny. Everything original and procedural, no external assets, no likeness of real persons, adults only.
Code split just done (pixel identical to before):
  js/people-lib.js   part ids PT, profile tables TOP HIP LEG ARM, table/levels/angles/ss/g2            owner: BODY agent
  js/people.js       Body mesh builder, createPersonGeometry, LOOK, BODY_VS, BODY_FS (lighting, body, clothes), avatar   owner: BODY agent
  js/people-head.js  HEADT, face relief, buildHead(B,H), HEAD_VS (isHead, headWear, globals gFace gGaze gHead), HEAD_FS (headBase, headSkin)   owner: HEAD agent
  js/dances.js, js/dance.js   skeleton, poses, bake, DANCE_GLSL skin(); player's dance game                owner: MOTION agent
  js/world-crowd.js, js/path.js (walkers only)                                                             owner: CROWD agent
  lead: everything else (player.js, main.js, evening.js, hall.js, show.js, index.html, dev/). Ask in the final report if you need a change there.
Part ids: head 5-12 and 16-29, body 0-4, 13-15 and 30-39. New ids: add them in your own file (head: export from people-head.js), keep the numbers in your range.
Levels of detail, createPersonGeometry(THREE, detail): 'far' ~90 tris, 'low' ~300, 'near' ~670 (keep these three within +10 %), NEW 'close' 5-7k tris for the crowd members nearest to the camera
  (low tier: NEW 'closelow' ~2k), 'hero' for the player's own figure, up to ~12k. Head share: close ~2.4k, closelow ~800, hero up to 4.5k. H in buildHead gets {detail,hero,low,...}; BODY agent adds H.close / H.closelow flags
  (until then 'close'/'closelow' may be tested with 'hero'). BODY agent: make 'close' and 'closelow' valid names as your very first edit so that the others can use them.
Vertex shader protocol (every shader that draws people: crowd, walkers, avatar): set globals gFace (jaw open 0..1, smile -1..1, brows -1..1, eyes closed 0..1), gGaze (eye yaw, pitch in radians, + = figure's left / up), gHead (extra head yaw, pitch),
  then on = dress(p,n,aC,look,rnd,fist,phone) in rest space, then skin(...), then place in world, then bodyOut(position,rnd,look,aC). Defaults 0 must give a pleasant neutral face. HEAD agent implements them as real geometry deformation
  (jaw, lips, cheeks, brows, lids; head turn must bend the neck smoothly, so it has to act on neck vertices of the torso too: provide `void headTurn(inout vec3 p, inout vec3 n)` in HEAD_VS; BODY agent calls it at the end of dress() for all parts, it fades out below the collar).
  CROWD agent drives them per person (singing, shouting on the drop, smiling, blinking, looking at the stage / friends / player). Blink and small eye movement should come from the CROWD/avatar side or a helper `void faceAuto(vec4 r, float beat, float energy, float time)` that HEAD agent provides in HEAD_VS and the others call before overriding.
rnd (vec4 per person, 0..1) and hsh(r,k) give stable individual traits. hsh keys in use: 1-26 (see code). New keys: HEAD 40-59, BODY 60-79, CROWD 80-99. Same person must look the same in all LODs (colours, outfit, hairstyle, hat).
Studio for fast stills (~2 s each):
  python3 dev/shot.py out.jpg "mods=people&n=3&gap=.34&cam=0,1.66,.95,0,1.64,0&fov=36&beat=3&run=.1&dance=idle" 1280x720
  params: n, detail, dance (comma list), pb (pose beat), step (beat offset per figure), seed, look (sex,top,bottoms,head | auto), face=jaw,smile,brow,blink  gaze=eyeYaw,eyePitch,headYaw,headPitch  yaw, gap, light=white|warm, dawn=0..1 and dusk (soft daylight), bg, tier.
  In the scene: "mods=world,stage,fx&section=raw&beat=9.3&run=1&tier=high&cam=3,1.72,47,-6,1.35,53&fov=62" (close crowd), section=dawn&dawn=.95&leave=.5&cam=13,1.72,74,11,1.4,68&fov=50 (daylight).
Frame budget: this is a game running at 60 fps on laptops and phones. Fragment cost matters most where people fill the screen: no loops over many samples, no extra textures beyond one small procedural atlas if needed.
WebGL2/GLSL ES 3 via three r170 ShaderMaterial; must compile on ANGLE/Metal/Mali: no dynamic indexing tricks, max 12 varyings, no NaN (pow of negative, normalize(0)).
Shared machine, 2 cores, four workers: one shot at a time, no processes left behind. Re-check stills of others' areas only if your change can affect them; files of others may be mid-edit: if something outside your file fails to compile, wait a minute and retry.
NOTE from BODY to MOTION / CROWD: skin() in dances.js now blends two bones as a rigid turn about the shared joint (restJ = REST in GLSL, keep the skeleton as it is) and leaves gBend (0..1) for cloth creases; if you rewrite DANCE_GLSL keep skin(), restJ() and gBend.

## ROUND 4 / poses (MOTION agent)
New dances are appended to DANCES in js/dances.js (old ids unchanged). Real motion is installed (placeholders are gone); always use ID.name, never numbers.
| id | meaning | tempo to feed | fist 0..1 | hands |
|---|---|---|---|---|
| idle  | stands, weight shifts slowly from leg to leg, arms hang | beat*.5 | .45 | empty |
| idle2 | weight on one leg, arms crossed | beat*.5 | .4 | empty |
| idle3 | one hand on the hip, other hangs, looks around | beat*.5 | .35 | empty |
| talk  | body and head turned to a friend at the figure's LEFT (+x), right hand gestures, nods and laughs | beat*.5 | .25 | empty |
| hug   | LEFT arm behind the neck and on the far shoulder of a neighbour who stands .50 m to the figure's left, both sway. Neighbour: same pose, mirrored, beat + 2 | beat or beat*.5 | .3 | empty |
| sing  | one hand on the heart, the other reaches to the stage, slowly swaps | beat*.5 | .15 | empty |
| drink | cup in the RIGHT hand at chest height, one sip per 8 beats (about beats 3-5), left hand hangs | beat*.5 | .75 | cup in the right hand: in rest space centre (-.205,.80,.03), axis = rest +z (up when held), radius .035, height .11 |
| sit   | sits on the grass, knees up, arms around the knees; replaces sitting() in world-crowd.js (y offset 0, just use the dance; seat is .15 m behind the figure's origin, toes .42 m in front) | beat*.25-.5 | .4 | empty |
| point | right arm points at the stage in time with the kick, left hand rests | beat | 1 (index finger if the mesh can) | empty |
| jog   | easy run, for the player at 3 m/s and hurrying people | metres / JOG_M_PER_BEAT | .7 | empty |
| groove | relaxed side step (step, touch), for warm-up and breaks | beat | .5 | empty |
| dj    | both hands on the decks, nods, now and then one hand up to the headphones | beat | .3 | empty |
Phone stays in the RIGHT hand (dance 'phone'). Do not mirror phone, drink (cup side), talk/hug (friend side) unless you mirror the partner position too.
Walking: phase in beats = metres / WALK_M_PER_BEAT / person scale (exported from dances.js, .68, i.e. factor 1.47 instead of 1.35). Women are drawn with p.y*.95 only, so no change for them. Then planted feet do not slide.
Fists: dances.js exports FIST (table) and FIST_GLSL (`float fistOf(float d)` for ALL dances). BODY: please replace the old list in people.js by `import { FIST_GLSL } from './dances.js'; const FISTS = FIST_GLSL;` – the old one knows only the first 16 dances and closes headbang hands that now rest above the thighs.
Per-person life, in DANCE_GLSL (all optional):
  beat = feel(beat, r)            timing: snaps early or drags up to +-.08 beat between the beats, whole beats stay exact, free (no texture reads). Not for walk, jog, carry, ride.
  posture(r, p, n)                call right after skin(), before mirroring back and place(): small constant lean / stoop from .55 m upwards, feet stay planted, free. Not for ride, carry, hug.
  skinAmp(d, beat, amp, aB, p, n) smaller moves: amp 1 full .. .6 lazy, blends towards idle, twice the texture reads -> only the nearest figures. Range mix(.72,1.,hash), only for dances with low arms (hakken, hakken2, shuffle, jumpstyle, stomp, groove, mosh): a raised arm would shrink, so never for pump, cheer, clap, point, ride, phone, flag, dj.
Tempo: 150 bpm dances are built for `beat`; idle, idle2, idle3, talk, sing, drink, phone, sit for `beat*.5` (they contain slow weight shifts, at full beat they fidget).
Groups that dance the same thing: offset by whole beats (2, 4, 6), feet still land together. Hug pairs: partner at +.50 m, mirrored, same facing, beat+2.
Texture: 27 dances * 129 rows = 3483 rows (limit 4096, so at most 31 dances).

## ROUND 4 / performance rules for people
- Geometry has groups: 0 body (closed, front faces only, no discard), 1 head / hair / headwear (both sides), 2 the shoulders again (only for `plug:true`, closes hairline gaps). Use `personMaterials()` (array) for meshes in the scene and copy `groups` when you make an instanced geometry; `personMaterial()` is the all-in-one version for the studio.
- Defines: LOD 0 close / hero, 1 near + closelow, 2 low; NOCUT = hair without discard (everything except LOD 0). In shaders use SEAM / FOLD (people.js) and VA / VB (people-head.js) for fine detail, so that it disappears in the cheaper levels with its mean value kept.
- Colours per person, stage light level, light pools, sun visibility and fog are computed per vertex in bodyOut(); set vP and vN before calling it. FIELD must come before BODY_VS. 14 varyings, that is the limit.
- People have renderOrder -5 .. -4.7: before stage and ground, nearest first. Instances out of view are left out on the CPU (lists) or end early in the vertex shader (outV).
