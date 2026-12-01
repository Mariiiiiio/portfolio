import * as THREE from 'three';
import { loadAvatar, posedBox } from './avatar.js';

// The contact section's avatar: standing with his back to the viewer (he walked off into space in the hero), he turns
// round and waves when `trigger` scrolls into view, then idles facing the viewer. Leaving the view resets him.
// Its own small canvas and renderer; the hero's loop is already stopped by the time this section is on screen.
const TURN = 0.9, WAVES = 3; // seconds to turn round, waves per greeting
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export async function createWaver(canvas, { reduced, trigger }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0x8899bb, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-3, 4, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0x6fe2ff, 5); rim.position.set(3, 2, -6); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xffe2c4, 3); rim2.position.set(-3.5, 2.5, -6); scene.add(rim2);

  let redraw = null; // set for the still frame: redrawn as each texture arrives
  const bitmaps = new THREE.ImageBitmapLoader(); bitmaps.setOptions({ imageOrientation: 'flipY' });
  const tex = (url) => {
    const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
    bitmaps.load(url, (bmp) => { t.image = bmp; t.needsUpdate = true; redraw?.(); });
    return t;
  };
  const av = await loadAvatar({ load: tex });
  scene.add(av.root);
  if (new URLSearchParams(location.search).has('debug')) window.__waver = av; // measurement hook
  const wave = av.wave;
  // Loop for good and let the weight fade end the wave. A finite loop count made three.js disable the action the moment
  // the last wave finished, while the fade-out still had it at ~25%: the arm snapped down in one frame.
  wave.setLoop(THREE.LoopRepeat, Infinity);

  // frame the whole figure, waving hand included
  av.mixer.update(0);
  const box = posedBox(av), h = box.max.y - box.min.y;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 50);
  const fit = () => {
    const w = canvas.clientWidth, ht = canvas.clientHeight;
    renderer.setSize(w, ht, false); camera.aspect = w / ht;
    const d = (h * 0.62) / Math.tan(THREE.MathUtils.degToRad(13));
    camera.position.set(0, h * 0.55, d); camera.lookAt(0, h * 0.5, 0); camera.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(canvas); fit();


  let t0 = null, active = false;
  const timer = new THREE.Timer();
  const pose = (t) => { // t: seconds since the greeting started, or null = waiting with his back turned
    if (t === null) { av.root.rotation.y = Math.PI; wave.setEffectiveWeight(0); av.idle.setEffectiveWeight(1); return; }
    av.root.rotation.y = Math.PI * (1 - ease(t / TURN));
    const waveLen = wave.getClip().duration * WAVES, ws = t - TURN * 0.7; // start waving as he comes round
    const w = ease(ws / 0.3) * (1 - ease((ws - waveLen + 0.3) / 0.4));
    wave.setEffectiveWeight(w); av.idle.setEffectiveWeight(1 - w);
    if (ws < 0) wave.time = 0;
  };
  av.walk.setEffectiveWeight(0); av.idle.play(); wave.play();

  if (reduced) { // one still frame: facing the viewer, hand up
    av.root.rotation.y = 0; wave.setEffectiveWeight(1); av.idle.setEffectiveWeight(0);
    av.mixer.setTime(wave.getClip().duration * 0.45);
    redraw = () => renderer.render(scene, camera); redraw();
    return;
  }
  pose(null);
  renderer.setAnimationLoop(() => {
    if (!active) return;
    timer.update(); const dt = Math.min(timer.getDelta(), 0.1);
    if (t0 !== null) pose(timer.getElapsed() - t0);
    av.mixer.update(dt);
    renderer.render(scene, camera);
  });
  // greet when the trigger is well in view; reset (back turned) once it has left
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && e.intersectionRatio >= 0.6) { if (t0 === null) { timer.update(); t0 = timer.getElapsed(); wave.reset(); wave.play(); } }
    else if (!e.isIntersecting) { t0 = null; pose(null); }
  }, { threshold: [0, 0.6] }).observe(trigger);
  // render only while the canvas is on screen
  new IntersectionObserver(([e]) => { active = e.isIntersecting; if (active) timer.update(); }).observe(canvas);
}
