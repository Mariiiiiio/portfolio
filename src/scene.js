import * as THREE from 'three';
import { at } from './storyboard.js';
import { buildCharacter, walk, WALK, COL } from './character.js'; // fallback if the avatar model can't load
import { loadAvatar, posedBox, stepAvatar } from './avatar.js';

// Opening: face the camera, turn around stepping in place, then walk away, picking up speed. Seconds.
const INTRO = { idle: 1.6, turn: 1.4, ramp: 1.4 };
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

const FOV = 35, TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
export const CHAR_H = 0.958; // world units incl. antenna; Earth radius is 1. Tuned so the storyboard's character heights fall out of perspective (with cs).

const yieldTask = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0)));

export async function createHero(canvas, { reduced }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(max-width: 768px)').matches ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  await yieldTask(); // context creation is its own task
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 400);
  const sun = new THREE.Vector3(-0.55, 0.45, 0.7).normalize();

  scene.add(new THREE.AmbientLight(0x8899bb, 0.45));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.copy(sun).multiplyScalar(10); scene.add(key);
  // Backlights from behind the character: cyan on one side, warm white on the other, so the dark clothes keep an outline.
  const rim = new THREE.DirectionalLight(COL.cyan, 5.5); rim.position.set(3, 2, -6); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xffe2c4, 3.5); rim2.position.set(-3.5, 2.5, -6); scene.add(rim2);

  // ---------- Earth (NASA Blue Marble day + Black Marble night lights) ----------
  // ImageBitmapLoader decodes off the main thread; each texture is uploaded in its own task as it arrives, not inside a frame.
  // Phones get the 2k day map: at their resolution the 4k one adds nothing but upload time.
  const manager = new THREE.LoadingManager(), bitmaps = new THREE.ImageBitmapLoader(manager);
  bitmaps.setOptions({ imageOrientation: 'flipY' });
  const tex = (url) => {
    const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false;
    bitmaps.load(url, (bmp) => { t.image = bmp; t.needsUpdate = true; renderer.initTexture(t); });
    return t;
  };
  const small = matchMedia('(max-width: 768px)').matches;
  const earthU = { uDay: { value: tex(small ? '/textures/earth-day-2k.webp' : '/textures/earth-day.webp') }, uNight: { value: tex('/textures/earth-night.webp') }, uSun: { value: sun } };
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: earthU,
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal);
          vView=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uDay, uNight; uniform vec3 uSun; varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){
          float l=dot(normalize(vN),uSun);
          vec3 day=texture2D(uDay,vUv).rgb, night=texture2D(uNight,vUv).rgb;
          vec3 col=mix(night*vec3(1.2,1.0,.75)*1.6, day*(.2+.9*max(l,0.)), smoothstep(-.12,.25,l));
          float rim=pow(1.-max(dot(normalize(vN),vView),0.),3.);
          col+=vec3(.25,.6,1.)*rim*.9;
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.12, 64, 48),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vP; void main(){ vec3 v=normalize(cameraPosition-vP); float i=pow(clamp(-dot(vN,v)*2.1,0.,1.),2.5)*1.3; gl_FragColor=vec4(vec3(.32,.7,1.)*i,i); }`,
    }),
  );
  const planet = new THREE.Group();
  planet.add(earth); // ponytail: no cloud layer, NASA's cloud map URL is gone; add one if the close-up looks flat
  planet.rotation.z = 0.41; // axial tilt
  // The Earth rolls toward the camera under the walking character (about world x), instead of spinning on its axis,
  // at the walk's ground speed so the planted foot stays put. The day/night line stays fixed: the shader lights in world space.
  const roll = new THREE.Group(); roll.add(planet);
  scene.add(roll, atmosphere);

  await yieldTask();
  // ---------- Stars ----------
  const N = 2200, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(120 + Math.random() * 120);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, toneMapped: false });
  scene.add(new THREE.Points(starGeo, starMat));

  // ---------- Character: the owner's avatar (src/character.js), back to the camera, walking over the top of the Earth ----------
  // Built after the Earth is on screen (see the end of createHero); pivot places it on the planet.
  let rig = null, av = null, bodyScale = 1, born = 0;
  const pivot = new THREE.Group(); scene.add(pivot);

  // ---------- Frame solve: place the camera so Earth has the storyboard's diameter and top edge ----------
  let progress = 0, visible = true, cs = 1;

  function applyFrame() {
    const f = at(progress);
    const topN = 1 - 2 * f.et, botN = topN - 2 * f.ed / 100;
    const a1 = Math.atan(topN * TAN), a2 = Math.atan(botN * TAN);
    const half = (a1 - a2) / 2, mid = (a1 + a2) / 2, L = 1 / Math.sin(half);
    camera.position.set(0, -L * Math.sin(mid), L * Math.cos(mid));
    camera.rotation.set(0, 0, 0);
    camera.far = L + 260; camera.updateProjectionMatrix();
    // character stands on Earth's upper silhouette point, perpendicular to the view ray, facing the camera
    const phiC = Math.atan2(camera.position.y, camera.position.z), phi = phiC + Math.acos(1 / L);
    const up = new THREE.Vector3(0, Math.sin(phi), Math.cos(phi));
    pivot.position.copy(up);
    pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    pivot.scale.setScalar(f.cs); cs = f.cs;
    renderer.toneMappingExposure = f.br;
    starMat.opacity = 0.35 + 0.65 * (1 - f.br);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; applyFrame();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const timer = new THREE.Timer();
  function tick() {
    if (!visible) return;
    timer.update(); const t = timer.getElapsed() - born, dt = Math.min(timer.getDelta(), 0.1); // intro clock starts when the character appears
    if (av && !reduced) {
      const k = bodyScale * cs, tt = t - INTRO.idle; // model units -> world units; the turn starts at tt = 0
      av.root.rotation.y = Math.PI * ease(tt / INTRO.turn); // 0 = facing the camera
      const speed = stepAvatar(av, dt, tt, { turnDur: INTRO.turn, rampDur: INTRO.ramp, R: 1 / k }); // Earth radius is 1 world unit
      roll.rotation.x += speed * k * dt; // the Earth rolls at the planted foot's speed
    } else if (rig && !reduced) {
      const k = bodyScale * cs; // body units -> world units at this storyboard frame
      const tt = t - INTRO.idle;                 // the turn starts here; the walk clock runs from here so the cadence never jumps
      const turn = ease(tt / INTRO.turn), stride = ease((tt - INTRO.turn) / INTRO.ramp);
      rig.root.rotation.y = Math.PI * turn;     // 0 = facing the camera
      walk(rig, Math.max(0, tt), 1 / k, stride, tt > 0 ? Math.max(0.6, stride) : 0); // Earth radius is 1 world unit
      roll.rotation.x += WALK.V * stride * k * dt; // ground speed follows the stride, so the planted foot stays put
    }
    renderer.render(scene, camera);
  }
  // Compile shaders off the main thread (KHR_parallel_shader_compile) before the first frame, to keep load-time blocking down.
  await renderer.compileAsync(scene, camera);
  renderer.setAnimationLoop(reduced ? null : tick);
  if (reduced) { applyFrame(); manager.onLoad = tick; tick(); }

  // Character: the rigged avatar (meshopt GLB, decoded in workers; textures decoded off-thread like the Earth's).
  // If it can't load, fall back to the code-built character, built in chunks across tasks.
  await yieldTask(); // don't start inside the Earth-compile callback's task
  try {
    av = await loadAvatar({ load: tex });
    if (reduced) { av.walk.setEffectiveWeight(1); av.idle.setEffectiveWeight(0); av.mixer.setTime(av.clipLen * 0.25); } else av.mixer.update(0);
    bodyScale = CHAR_H / posedBox(av).getSize(new THREE.Vector3()).y;
    av.root.scale.setScalar(bodyScale);
    av.root.rotation.y = reduced ? Math.PI : 0; // faces +z: the intro turns it from facing the camera to walking away
    await yieldTask();
    await renderer.compileAsync(av.root, camera, scene);
    rig = { root: av.root, head: av.head };
  } catch (e) {
    console.warn('Avatar model unavailable, using the built character', e); av = null;
    rig = await buildCharacter(yieldTask);
    walk(rig, WALK.T * 0.25); // mid-stride: also the reduced-motion pose
    bodyScale = CHAR_H / new THREE.Box3().setFromObject(rig.root).getSize(new THREE.Vector3()).y;
    rig.root.scale.setScalar(bodyScale);
    rig.root.rotation.y = Math.PI;
    const mats = new Set(); rig.root.traverse((o) => o.isMesh && mats.add(o.material));
    const stub = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3))
      .setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0], 2));
    const list = [...mats];
    for (let i = 0; i < list.length; i += 4) { // a few materials per task: compiling all at once was one long task
      await yieldTask();
      const g = new THREE.Group(); list.slice(i, i + 4).forEach((m) => g.add(new THREE.Mesh(stub, m)));
      await renderer.compileAsync(g, camera, scene);
    }
  }
  await yieldTask();
  pivot.add(rig.root); born = timer.getElapsed();
  if (reduced) tick();

  const api = {
    setProgress(p) { progress = p; applyFrame(); if (reduced) tick(); },
    setVisible(v) { visible = v; },
    cameraDistance: () => camera.position.length(),
    // Measurement hook for the storyboard comparison report (projected sizes in vh).
    measure() {
      const box = av ? posedBox(av).applyMatrix4(av.root.matrixWorld) : new THREE.Box3().setFromObject(rig.root), ys = [];
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) ys.push(new THREE.Vector3(x, y, z).project(camera).y);
      // Earth measured independently of the camera solve: project sampled sphere points, take the extremes.
      let top = -Infinity, bot = Infinity; const v = new THREE.Vector3();
      for (let i = 0; i < 4000; i++) { v.randomDirection().project(camera); if (v.z < 1) { top = Math.max(top, v.y); bot = Math.min(bot, v.y); } }
      const hb = av ? box : new THREE.Box3().setFromObject(rig.head), hy = []; // the avatar's head is its top
      for (const x of [hb.min.x, hb.max.x]) for (const y of [hb.min.y, hb.max.y]) for (const z of [hb.min.z, hb.max.z]) hy.push(new THREE.Vector3(x, y, z).project(camera).y);
      // helmetTop / charTop: fraction of the viewport from the top, for checking the name clears the character
      return { ch: (Math.max(...ys) - Math.min(...ys)) * 50, ed: (top - bot) * 50, et: (1 - top) / 2, helmetTop: (1 - Math.max(...hy)) / 2, charTop: (1 - Math.max(...ys)) / 2 };
    },
  };
  return api;
}
