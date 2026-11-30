import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// The site's character: the owner's avatar as a rigged model. Pipeline (refs/model, review/):
// Gemini A-pose renders → TRELLIS.2 mesh → front/back renders projected onto its texture (review/bake.html) →
// Mixamo skeleton with an in-place 'walk' and an 'idle' (review/fbx.html) → meshopt GLB + WebP textures.
// Faces +z, feet at y = 0. Textures follow FBX UVs (v up), so they load with flipY.
export const AVATAR = {
  url: '/models/avatar.glb', color: '/models/avatar-color.webp', glow: '/models/avatar-glow.webp',
  speed: 0.7847, // ground speed of the planted foot in the walk clip at timeScale 1, model units/s (measured in review/fbx.html)
  rate: 0.75,    // walk playback speed: a little slow and floaty, it's space
};
export const LOOK = { every: 9, start: 4, turn: 0.8, hold: 1.2, deg: -55 }; // glance over the right shoulder now and then

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// load: (url) => THREE.Texture, so the caller decides how images are decoded (the site uses ImageBitmapLoader with flipY).
// buffer: optional ArrayBuffer of the GLB (Node, for the acceptance check).
export async function loadAvatar({ load, buffer } = {}) {
  if (typeof Worker !== 'undefined') MeshoptDecoder.useWorkers(2); // decode off the main thread in the browser
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = buffer ? await loader.parseAsync(buffer, '') : await loader.loadAsync(AVATAR.url);
  const root = gltf.scene;
  let skinned;
  const map = load?.(AVATAR.color), glow = load?.(AVATAR.glow);
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    skinned = o; o.frustumCulled = false; // bind-pose bounds don't follow the animation
    o.material = new THREE.MeshStandardMaterial({ map: map ?? null, emissiveMap: glow ?? null, emissive: glow ? 0xffffff : 0x000000, emissiveIntensity: 1.3, roughness: 0.75 });
  });
  const mixer = new THREE.AnimationMixer(root), clip = (n) => gltf.animations.find((a) => a.name === n);
  const walk = mixer.clipAction(clip('walk')), idle = mixer.clipAction(clip('idle')), wave = clip('wave') && mixer.clipAction(clip('wave'));
  walk.play(); idle.play(); walk.setEffectiveWeight(0); idle.setEffectiveWeight(1); walk.timeScale = AVATAR.rate;
  const bone = (n) => root.getObjectByName('mixamorig' + n);
  return { root, skinned, mixer, walk, idle, wave, head: bone('Head'), neck: bone('Neck'), hand: bone('RightHand'), toes: [bone('LeftToeBase'), bone('RightToeBase')], clipLen: clip('walk').duration };
}

// Size of the posed character in its own units (skinning applied).
export function posedBox(av) {
  av.root.updateMatrixWorld(true); av.skinned.skeleton.update(); av.skinned.computeBoundingBox();
  return av.skinned.boundingBox.clone().applyMatrix4(new THREE.Matrix4().copy(av.root.matrixWorld).invert().multiply(av.skinned.matrixWorld));
}

// One step of the animation. tt: seconds since the turn started (negative = still facing the camera, idling).
// turnDur/rampDur: intro timings. R: Earth radius in the avatar's own units (curvature under the planted foot).
// Returns the ground speed to roll the Earth at (avatar units/s): exactly how far the planted foot slid back this
// frame, so it stays pinned to the surface (the clip's foot speed isn't constant within a step).
const v = new THREE.Vector3();
export function stepAvatar(av, dt, tt, { turnDur, rampDur, R = Infinity }) {
  const stride = ease((tt - turnDur) / rampDur), toWalk = ease(tt / (turnDur * 0.6));
  av.walk.setEffectiveWeight(toWalk); av.idle.setEffectiveWeight(1 - toWalk);
  av.walk.timeScale = AVATAR.rate * (0.55 + 0.45 * stride); // steps in place while turning, then picks up
  av.mixer.update(dt);
  // look back: added on top of the clip's head and neck rotation
  const lt = (((tt - LOOK.start) % LOOK.every) + LOOK.every) % LOOK.every;
  const look = tt > 0 ? THREE.MathUtils.degToRad(LOOK.deg) * (ease(lt / LOOK.turn) - ease((lt - LOOK.turn - LOOK.hold) / LOOK.turn)) : 0;
  av.neck.rotation.y += look * 0.4; av.head.rotation.y += look * 0.6;
  // planted foot = the lower toe, in the avatar's own frame (root position reset so the curvature drop doesn't feed back)
  const lateral = av.root.position.x; av.root.position.set(0, 0, av.root.position.z); av.root.updateMatrixWorld(true);
  const toes = av.toes.map((t) => av.root.worldToLocal(t.getWorldPosition(v)).toArray()), k = toes[0][1] < toes[1][1] ? 0 : 1, z = toes[k][2];
  const prev = av.planted; av.planted = { k, z };
  // sideways: the clip's planted toe drifts outward a little as the foot rolls; shift the body the other way so the
  // toe stays put (a slight sway). The offset carries over between steps and eases back to centre.
  if (!prev || prev.k !== k) av.lat0 = { x: toes[k][0], base: lateral };
  else av.lat0.base *= Math.exp(-dt / 8); // drift back to centre slowly (tiny, sub-pixel slide), so minutes of walking never wander off
  av.root.position.x = av.lat0.base - (toes[k][0] - av.lat0.x) * av.root.scale.x * Math.cos(av.root.rotation.y);
  const slide = prev && prev.k === k && dt > 0 ? Math.max(0, (prev.z - z) / dt) : AVATAR.speed * av.walk.timeScale;
  // keep the planted foot on the curved surface: drop the body by the sphere's fall-off under that foot
  if (R !== Infinity) av.root.position.y = (Math.sqrt(Math.max(0, R * R - z * z)) - R) * av.root.scale.y;
  return slide * stride;
}
