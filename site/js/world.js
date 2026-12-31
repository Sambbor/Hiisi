// Festival ground around the stage: sky, forest, field, crowd, flags, towers, ferris wheel.
import { ownUniforms, makeAtlas } from './stage-lib.js';
import { createCrowd } from './world-crowd.js';
import { skyMesh, groundMesh, forest, structures, flags } from './world-env.js';

export function createWorld(THREE, ctx) {
  const { U, Q } = ctx, group = new THREE.Group(), own = ownUniforms(THREE, ctx), atlas = makeAtlas(THREE, ctx), un = { ...U, ...own.u }, low = Q.tier === 'low';
  const crowd = createCrowd(THREE, ctx, own), st = structures(THREE, U, own, un, Q.tier);
  const outdoor = new THREE.Group(); group.add(outdoor, crowd.group); outdoor.add(skyMesh(THREE, un, low), groundMesh(THREE, un, low), forest(THREE, un, Q.tier), st.group, flags(THREE, un, atlas));
  return { setLoad:crowd.setLoad, wheel:st.wheel, group, outdoor, crowdCount: crowd.count, update(dt) { own.upd(dt); crowd.update(dt); st.update(dt); } };
}
