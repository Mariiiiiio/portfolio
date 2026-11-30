import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The site's character: the owner's own avatar, modelled from their concept sheet (front / side / back, 2026-11-30).
// Navy bucket hat with gadgets, sunglasses with a HUD lens, charcoal hoodie, black cargo pants, white Air Force 1s,
// white gloves with black straps, a big grey tech pack with antennas, tanks, thrusters and coloured cables.
// Built from primitives; cloth reads as cloth through folds (vertex creases), weave bump maps and sheen.
// Faces +z, so a camera at -z sees its back. Soles at y = 0, hips at y = L.
export const L = 1.75; // hip to sole with a straight leg, body units
export const COL = {
  hoodie: 0x3a3c43, pants: 0x232429, hat: 0x232b40, pack: 0x69727e, packDark: 0x3d444e, glove: 0xeef1f6, strap: 0x202329,
  skin: 0xd9a27c, hair: 0x2e231c, leather: 0xf4f4f2, cupsole: 0xecebe6, stitch: 0xcfcfcb, metal: 0x8a939f, glass: 0x0b0f18,
  cyan: 0x6fe2ff, green: 0x5dff8a, red: 0xff4b5c, orange: 0xff9a3c, pink: 0xff5fa8, blue: 0x4a7bff, flame: 0xffa040,
};

// Fabric creases on simple tubes: push vertices in and out around the local y axis in bands that wobble around
// the limb, weighted by w(y) (bunching at ankles, waist). Cheap stand-in for sculpted cloth.
function folds(geo, { amp, freq, w = () => 1, seed = 0 }) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (Math.hypot(v.x, v.z) < 1e-4) continue;
    const a = Math.atan2(v.z, v.x), k = 1 + amp * w(v.y) * Math.sin(v.y * freq + Math.sin(a * 2 + seed) * 1.4 + seed);
    p.setXYZ(i, v.x * k, v.y, v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}
// Small random outward bumps (hair)
function fluff(geo, amp, seed = 1) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + amp * Math.sin(v.x * 41 + seed) * Math.sin(v.y * 37 + seed * 2) * Math.sin(v.z * 43 + seed * 3));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Canvas textures. In Node (verify.mjs only needs geometry) there is no canvas, so cloth renders flat there.
const hasCanvas = typeof document !== 'undefined';
function canvasTex(w, h, draw, repeat, color = !repeat) {
  if (!hasCanvas) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true })); // CPU-backed: skips a GPU raster pass that blocked the main thread at load
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// One repeating tile per weave (a single knit stitch pair, or one twill period) so there is almost nothing to rasterise;
// the GPU repeats it. rx, ry are repeats of the old 256px swatch, which held 16 x 21 stitches or 32 twill periods.
const weave = (kind, rx, ry) => kind === 'twill'
  ? canvasTex(16, 16, (g) => {
      g.fillStyle = '#777'; g.fillRect(0, 0, 16, 16); g.strokeStyle = '#bbb'; g.lineWidth = 3;
      for (const o of [-16, -8, 0, 8, 16]) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + 16, 16); g.stroke(); }
    }, [rx * 16, ry * 16])
  : canvasTex(16, 12, (g) => {
      g.fillStyle = '#777'; g.fillRect(0, 0, 16, 12); g.fillStyle = '#ccc';
      for (const [dx, r] of [[5, 0.5], [11, -0.5]]) { g.beginPath(); g.ellipse(dx, 6, 3.6, 6, r, 0, 7); g.fill(); }
    }, [rx * 16, ry * 21.3]);

// Painted face, in the head sphere's UV space (u = longitude, v = latitude; the face centre is u = 0.25).
// Shading toward the sides, blush, a nose shadow and nostril, a closed lopsided smile, chin shadow.
const faceTex = () => canvasTex(1024, 512, (g) => {
  const r = 0.37, at = (x, y) => { const z = Math.sqrt(Math.max(1e-4, r * r - x * x - y * y)); return [(Math.atan2(z, -x) / (2 * Math.PI)) * 1024, (Math.acos(y / r) / Math.PI) * 512]; };
  const blob = (x, y, rad, c0, c1) => { const [bx, by] = at(x, y), gr = g.createRadialGradient(bx, by, 1, bx, by, rad); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(bx - rad, by - rad, rad * 2, rad * 2); };
  const line = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => { const [a, b] = at(x, y); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); };
  g.fillStyle = '#c98c63'; g.fillRect(0, 0, 1024, 512); // sides and back, a little darker
  blob(0, -0.04, 190, 'rgba(236,184,146,1)', 'rgba(236,184,146,0)'); // lit front of the face
  blob(0, -0.27, 110, 'rgba(150,84,52,0.45)', 'rgba(150,84,52,0)'); // under the chin
  for (const sx of [-1, 1]) blob(sx * 0.17, -0.09, 40, 'rgba(232,120,104,0.35)', 'rgba(232,120,104,0)'); // blush
  line([[0.028, -0.01], [0.036, -0.06], [0.016, -0.083]], 5, 'rgba(128,64,38,0.65)'); // nose shadow
  blob(-0.016, -0.084, 7, 'rgba(110,52,32,0.7)', 'rgba(110,52,32,0)'); // nostril
  blob(-0.01, -0.03, 14, 'rgba(255,226,200,0.5)', 'rgba(255,226,200,0)'); // nose highlight
  blob(0.012, -0.178, 20, 'rgba(198,112,100,0.55)', 'rgba(198,112,100,0)'); // lips, a little rosy
  { const [a, b] = at(-0.06, -0.152), [c, d] = at(0.01, -0.178), [e, f] = at(0.085, -0.14); // closed smirk, higher on the HUD side
    g.strokeStyle = '#6b3020'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(c, d, e, f); g.stroke(); }
  blob(0.01, -0.205, 14, 'rgba(150,84,52,0.3)', 'rgba(150,84,52,0)'); // lower-lip shadow
});

// Swoosh outline in the shoe's side plane (x forward, y up)
const swoosh = new THREE.Shape();
swoosh.moveTo(-0.17, 0.03); swoosh.quadraticCurveTo(-0.05, -0.08, 0.21, 0.07); swoosh.quadraticCurveTo(-0.03, -0.03, -0.15, 0.06); swoosh.quadraticCurveTo(-0.19, 0.06, -0.17, 0.03);
const chestPrint = () => canvasTex(640, 225, (g) => { // arched varsity print on the hoodie front, as on the sheet
  g.scale(0.625, 0.625); // drawn in 1024 x 360 units
  const word = 'DELICIOUS', R = 900, cx = 512, cy = 1150, span = 0.66; // arc radius and centre (px), total angle (rad)
  g.font = 'bold 165px Rockwell, "Roboto Slab", Georgia, serif'; g.textAlign = 'center';
  for (const pass of ['outline', 'fill']) [...word].forEach((ch, i) => {
    const a = -span / 2 + (span * i) / (word.length - 1);
    g.save(); g.translate(cx + R * Math.sin(a), cy - R * Math.cos(a)); g.rotate(a); g.scale(0.8, 1.15);
    if (pass === 'outline') { g.lineJoin = 'round'; g.lineWidth = 22; g.strokeStyle = '#f2a83b'; g.strokeText(ch, 0, 0); }
    else { g.fillStyle = '#c4301f'; g.fillText(ch, 0, 0); g.lineWidth = 3; g.strokeStyle = '#7a1a10'; g.strokeText(ch, 0, 0); }
    g.restore();
  });
});
// The HUD visor glass: tinted, with a grid, a target reticle with ticks, readouts and bars (from the face study).
const hudScreen = () => canvasTex(512, 200, (g) => {
  g.fillStyle = 'rgba(30,170,235,0.32)'; g.fillRect(0, 0, 512, 200);
  g.strokeStyle = 'rgba(170,240,255,0.28)'; g.lineWidth = 1;
  for (let x = 8; x < 512; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 200); g.stroke(); }
  for (let y = 8; y < 200; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.strokeStyle = '#d6f8ff'; g.fillStyle = '#d6f8ff';
  for (const [r, w] of [[64, 5], [46, 3], [26, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(150, 100, r, 0, 7); g.stroke(); }
  for (let a = 0; a < 4; a++) { const c = Math.cos(a * Math.PI / 2), d = Math.sin(a * Math.PI / 2); g.beginPath(); g.moveTo(150 + c * 70, 100 + d * 70); g.lineTo(150 + c * 84, 100 + d * 84); g.stroke(); }
  g.beginPath(); g.arc(150, 100, 7, 0, 7); g.fill();
  g.font = 'bold 20px ui-monospace, Menlo, monospace';
  ['TARGET LOCK', 'SIG 98.2%', '0x3F 7A 21', 'ALT 410KM'].forEach((t, i) => g.fillText(t, 250, 42 + i * 30));
  for (let i = 0; i < 8; i++) g.fillRect(250 + i * 26, 182 - (i * 37 % 50) - 14, 16, (i * 37 % 50) + 14);
  g.strokeStyle = '#9ff1ff'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 194);
});
// Glowing circuit traces printed round the upper hoodie (shoulders and upper chest, clear of the drawstrings).
const circuitTex = () => canvasTex(512, 128, (g) => {
  g.strokeStyle = '#8af4ff'; g.lineWidth = 3; g.lineJoin = 'round';
  const paths = [[[34, 6], [34, 46], [64, 76], [118, 76]], [[58, 6], [58, 36], [86, 58], [148, 58], [168, 38]], [[22, 122], [22, 92], [48, 70]], [[96, 122], [96, 100], [130, 100]],
    [[478, 6], [478, 46], [448, 76], [394, 76]], [[454, 6], [454, 36], [426, 58], [364, 58], [344, 38]], [[490, 122], [490, 92], [464, 70]], [[416, 122], [416, 100], [382, 100]]];
  for (const p of paths) {
    g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    const [ex, ey] = p.at(-1); g.beginPath(); g.arc(ex, ey, 6, 0, 7); g.stroke();
  }
});
// Diagonal two-colour stripes for braided and ribbed cables (u runs along the cable).
const stripes = (a, b) => canvasTex(16, 16, (g) => {
  g.fillStyle = a; g.fillRect(0, 0, 16, 16); g.strokeStyle = b; g.lineWidth = 4;
  for (const o of [-16, 0, 16]) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + 16, 16); g.stroke(); }
}, [40, 1], true);

// pause: awaited between body parts so a caller can spread the build over several tasks (the site does, to keep load jank down).
export async function buildCharacter(pause = async () => {}) {
  const cloth = (color, bump, o = {}) => new THREE.MeshPhysicalMaterial({
    color, roughness: 0.85, sheen: 0.45, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25),
    bumpMap: bump, bumpScale: bump ? 1.5 : 0, ...o,
  });
  // Non-cloth parts use the cheaper standard material: physical (clearcoat) shading cost ~100ms of TBT on software GL.
  const P = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o });
  const glow = (c, k = 1.6) => P(c, { emissive: c, emissiveIntensity: k });
  const hoodie = cloth(COL.hoodie, weave('knit', 10, 6)), pants = cloth(COL.pants, weave('twill', 5, 5));
  const hatM = cloth(COL.hat, weave('twill', 6, 3), { side: THREE.DoubleSide });
  const pack = P(COL.pack, { metalness: 0.35, roughness: 0.55 }), packDark = P(COL.packDark, { metalness: 0.4, roughness: 0.5 });
  const metal = P(COL.metal, { metalness: 0.6, roughness: 0.35 }), glove = P(COL.glove, { roughness: 0.6 }), strap = P(COL.strap, { roughness: 0.6 });
  const skin = P(COL.skin, { roughness: 0.7 }), hair = P(COL.hair, { roughness: 0.85 }), glass = P(COL.glass, { roughness: 0.08, metalness: 0.3 });
  const leather = P(COL.leather, { roughness: 0.4 }), cupsole = P(COL.cupsole, { roughness: 0.7 }), stitch = P(COL.stitch, { roughness: 0.8 });
  const cyan = glow(COL.cyan);
  const add = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; };
  const grp = (p, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); p.add(o); return o; };
  const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);
  const ring = (r, t) => { const g = new THREE.TorusGeometry(r, t, 10, 40); g.rotateX(Math.PI / 2); return g; };
  const tube = (p, pts, r, mat) => add(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 24, r, 8), mat);

  await pause();
  const root = new THREE.Group(), body = grp(root);

  // ---- hoodie, front per the sheet: arched varsity print, hood wrapped round the neck, drawstrings with metal tips,
  //      kangaroo pocket with slanted openings, segmented tech collar with lights
  add(body, folds(new THREE.CapsuleGeometry(0.52, 0.7, 10, 36, 18), { amp: 0.03, freq: 20, w: (y) => 0.35 + Math.exp(-((y + 0.45) ** 2) * 8) }), hoodie, 0, 2.32).scale.set(1, 1, 0.74);
  add(body, ring(0.5, 0.06), hoodie, 0, 1.56).scale.set(1, 1, 0.76); // ribbed hem
  add(body, folds(new THREE.TorusGeometry(0.3, 0.13, 12, 32), { amp: 0.08, freq: 24 }), hoodie, 0, 3.08, -0.2).rotation.x = Math.PI * 0.38; // hood, down
  add(body, folds(new THREE.TorusGeometry(0.3, 0.072, 12, 36), { amp: 0.06, freq: 20 }), hoodie, 0, 2.96, 0.04).rotation.x = Math.PI * 0.44; // hood opening round the neck, thick
  for (const s of [-1, 1]) { const l = add(body, folds(new THREE.CapsuleGeometry(0.05, 0.2, 6, 12, 6), { amp: 0.05, freq: 30 }), hoodie, s * 0.125, 2.91, 0.31); l.rotation.set(-0.45, 0, -s * 0.69); } // V lapels
  await pause();
  add(body, rbox(0.74, 0.36, 0.06, 0.05), hoodie, 0, 1.84, 0.36); // kangaroo pocket
  for (const s of [-1, 1]) {
    add(body, new THREE.BoxGeometry(0.02, 0.26, 0.012), P(0x141518), s * 0.34, 1.86, 0.395).rotation.z = s * 0.35; // pocket opening
    add(body, new THREE.TorusGeometry(0.02, 0.007, 6, 14), metal, s * 0.07, 2.84, 0.375); // grommet
    add(body, new THREE.CylinderGeometry(0.012, 0.012, 0.38, 6), P(0x8c9096), s * 0.07, 2.65, 0.39); // drawstring
    add(body, new THREE.CylinderGeometry(0.017, 0.017, 0.07, 8), metal, s * 0.07, 2.43, 0.39); // metal aglet
  }
  const print = chestPrint();
  if (print) add(body, new THREE.CylinderGeometry(0.535, 0.535, 0.34, 40, 1, true, -0.75, 1.5), P(0xffffff, { map: print, transparent: true, roughness: 0.8 }), 0, 2.42).scale.set(1, 1, 0.74);
  const circuit = circuitTex(); // glowing traces round the shoulders, as on the screenshots
  if (circuit) add(body, new THREE.CylinderGeometry(0.475, 0.53, 0.3, 40, 1, true, -1.25, 2.5), P(0xffffff, { map: circuit, emissive: 0xffffff, emissiveMap: circuit, emissiveIntensity: 1.2, transparent: true }), 0, 2.78).scale.set(1, 1, 0.74);
  await pause();
  // cyber collar, per the face study: three stacked bands of metal plates with glowing slots round the front of the neck,
  // a base plate with a screen and red indicators, conduits into the hoodie
  const collarDark = P(0x23272e, { metalness: 0.5, roughness: 0.45 }), red = glow(COL.red, 1.2);
  add(body, new THREE.CylinderGeometry(0.19, 0.215, 0.26, 28), collarDark, 0, 3.15); // inner sleeve
  for (let b = 0; b < 3; b++) {
    const y = 3.08 + b * 0.07, r = 0.225 - b * 0.012;
    for (let a = -1.9; a <= 1.91; a += 0.38) {
      add(body, new THREE.BoxGeometry(0.075, 0.052, 0.03), metal, Math.sin(a) * r, y, Math.cos(a) * r).rotation.y = a;
      add(body, new THREE.BoxGeometry(0.05, 0.011, 0.01), cyan, Math.sin(a) * (r + 0.016), y + 0.008, Math.cos(a) * (r + 0.016)).rotation.y = a;
    }
    for (const a of [-1.52, 1.52]) add(body, new THREE.SphereGeometry(0.009, 8, 6), red, Math.sin(a) * (r + 0.018), y - 0.012, Math.cos(a) * (r + 0.018));
  }
  add(body, rbox(0.17, 0.08, 0.05, 0.015), metal, 0, 3.02, 0.29); // base plate
  add(body, new THREE.PlaneGeometry(0.09, 0.035), cyan, 0, 3.025, 0.316);
  for (const x of [-0.06, 0.06]) add(body, new THREE.SphereGeometry(0.009, 8, 6), red, x, 3.025, 0.317);
  for (const s of [-1, 1]) tube(body, [[s * 0.17, 3.1, 0.13], [s * 0.22, 3.0, 0.2], [s * 0.24, 2.9, 0.27]], 0.016, collarDark); // conduits
  add(body, new THREE.CylinderGeometry(0.13, 0.14, 0.26, 16), skin, 0, 3.24); // neck
  // pack straps down the chest with clips and orange buttons; cyan circuit traces; cable loops by the collar
  for (const s of [-1, 1]) {
    const st = grp(body, s * 0.37, 2.55, 0.3); st.rotation.y = s * 0.6; // follows the chest curve, outside the print
    add(st, rbox(0.13, 0.8, 0.05, 0.02), pack); // grey strap
    for (const e of [-1, 1]) add(st, new THREE.BoxGeometry(0.008, 0.78, 0.01), cyan, e * 0.06, 0, 0.026); // cyan piping
    add(st, rbox(0.11, 0.09, 0.04, 0.01), metal, 0, 0.22, 0.03);
    add(st, new THREE.SphereGeometry(0.045, 12, 10), glow(0xffb02e, 0.5), 0, -0.2, 0.04);
  }
  tube(body, [[-0.12, 2.95, 0.33], [-0.2, 2.85, 0.385], [-0.2, 2.7, 0.39], [-0.15, 2.62, 0.395]], 0.008, cyan);
  tube(body, [[0.14, 2.9, 0.36], [0.2, 2.8, 0.39], [0.2, 2.68, 0.392]], 0.008, cyan);
  tube(body, [[-0.3, 2.95, 0.38], [-0.18, 2.72, 0.43], [-0.08, 2.82, 0.42], [-0.12, 2.98, 0.36]], 0.016, glow(COL.pink, 0.3));
  tube(body, [[0.3, 2.95, 0.38], [0.2, 2.7, 0.43], [0.1, 2.8, 0.42], [0.14, 2.98, 0.36]], 0.016, glow(COL.cyan, 0.5));
  for (const [x, y, z] of [[-0.29, 2.93, 0.385], [-0.12, 2.96, 0.37], [0.29, 2.93, 0.385], [0.14, 2.96, 0.37]]) add(body, new THREE.CylinderGeometry(0.022, 0.022, 0.045, 10), metal, x, y, z); // metal ferrules

  await pause();
  // ---- legs: baggy cargo pants (thigh pockets, bunching at the ankle), knees, white Nike Air Force 1 lows (the owner's request)
  const knees = [];
  const legs = [-1, 1].map((s) => {
    const hip = grp(body, s * 0.24, L);
    add(hip, folds(new THREE.CapsuleGeometry(0.22, 0.5, 8, 28, 12), { amp: 0.04, freq: 18, seed: s }), pants, 0, -0.42);
    add(hip, rbox(0.1, 0.3, 0.28, 0.04), pants, s * 0.22, -0.55, 0.02); // cargo pocket
    add(hip, new THREE.BoxGeometry(0.11, 0.04, 0.29), pants, s * 0.22, -0.39, 0.02); // pocket flap
    const knee = grp(hip, 0, -0.85); knees.push(knee);
    add(knee, folds(new THREE.CapsuleGeometry(0.2, 0.45, 8, 28, 14), { amp: 0.06, freq: 24, seed: s + 2, w: (y) => 0.25 + 0.75 * Math.min(1, Math.max(0, -y / 0.4)) }), pants, 0, -0.32);
    add(knee, rbox(0.42, 0.13, 0.68, 0.05), cupsole, 0, -0.835, 0.08); // thick cupsole, bottom at -0.9
    add(knee, rbox(0.426, 0.012, 0.686, 0.005), stitch, 0, -0.83, 0.08); // sole stitch line
    add(knee, rbox(0.38, 0.24, 0.42, 0.1), leather, 0, -0.66, -0.04); // heel and collar
    add(knee, new THREE.SphereGeometry(0.2, 24, 16), leather, 0, -0.76, 0.24).scale.set(0.95, 0.55, 1.1); // toe box
    add(knee, rbox(0.2, 0.12, 0.26, 0.05), leather, 0, -0.63, 0.15).rotation.x = -0.5; // tongue and laces
    add(knee, rbox(0.12, 0.08, 0.03, 0.01), stitch, 0, -0.6, -0.26); // heel tab
    for (const x of [0.19, -0.196]) { // swoosh on both sides, white on white
      const w = add(knee, new THREE.ExtrudeGeometry(swoosh, { depth: 0.006, bevelEnabled: false }), stitch, x, -0.72, 0.05);
      w.rotation.y = -Math.PI / 2;
    }
    knee.add(Object.assign(new THREE.Object3D(), { name: 'sole' })).children.at(-1).position.y = -0.9; // L below the hip when straight
    return hip;
  });

  await pause();
  // ---- arms: sleeves bent a little at the elbow, wrist bracers with screens (back, side, front),
  //      big white gloves with fingers and black straps on the back of the hand, as on the sheet
  const arms = [-1, 1].map((s) => {
    const sh = grp(body, s * 0.64, 2.92);
    add(sh, folds(new THREE.CapsuleGeometry(0.17, 0.42, 8, 24, 10), { amp: 0.025, freq: 22, seed: s + 4 }), hoodie, s * 0.04, -0.33).rotation.z = s * 0.1;
    const el = grp(sh, s * 0.07, -0.68); el.rotation.x = -0.22;
    add(el, folds(new THREE.CapsuleGeometry(0.155, 0.36, 8, 24, 10), { amp: 0.03, freq: 26, seed: s + 6 }), hoodie, 0, -0.26);
    add(el, new THREE.CylinderGeometry(0.175, 0.17, 0.22, 20), metal, 0, -0.44);
    add(el, rbox(0.12, 0.14, 0.03, 0.01), cyan, s * 0.02, -0.44, -0.175); // screen, back of the wrist
    add(el, rbox(0.12, 0.14, 0.03, 0.01), glow(COL.green, 1.2), s * 0.02, -0.44, 0.175); // screen, front
    add(el, rbox(0.03, 0.13, 0.12, 0.01), cyan, s * 0.18, -0.44, 0); // screen, outer side
    // big white glove, per the screenshots: black frame round back and palm with white pads, fingers in three rounded
    // segments curling toward the palm, a two-segment thumb; built flat in the hand group so it merges into few meshes
    const hand = grp(el, 0, -0.6); hand.scale.setScalar(1.25); hand.rotation.y = -s * 0.6; // back of the hand turned forward-out
    add(hand, rbox(0.1, 0.22, 0.22, 0.04), strap, 0, -0.1); // black frame
    for (const side of [-1, 1]) add(hand, rbox(0.02, 0.15, 0.165, 0.02), glove, side * 0.049, -0.1, 0); // white pads
    add(hand, new THREE.BoxGeometry(0.105, 0.035, 0.215), strap, 0, -0.215, 0); // knuckle band
    [0.15, 0.175, 0.16, 0.125].forEach((len, i) => { // long chunky fingers, as on the screenshots
      let px = 0, py = -0.235, phi = 0; const seg = len / 3;
      for (let k = 0; k < 3; k++) {
        const dx = -s * Math.sin(phi), dy = -Math.cos(phi);
        add(hand, new THREE.CapsuleGeometry(0.033, seg * 0.55, 4, 10), glove, px + dx * seg / 2, py + dy * seg / 2, -0.078 + i * 0.052).rotation.z = -s * phi;
        px += dx * (seg + 0.006); py += dy * (seg + 0.006); phi += 0.16;
      }
    });
    add(hand, new THREE.CapsuleGeometry(0.035, 0.03, 4, 10), glove, -s * 0.02, -0.1, 0.13).rotation.x = -0.6; // thumb
    add(hand, new THREE.CapsuleGeometry(0.032, 0.025, 4, 10), glove, -s * 0.03, -0.16, 0.17).rotation.x = -0.3;
    add(hand, new THREE.CylinderGeometry(0.1, 0.1, 0.04, 16), strap, 0, -0.01); // wrist cuff
    return sh;
  });

  await pause();
  // ---- head, front per the sheet: tapered jaw with a painted face (shading, blush, nose, smile), layered spiky fringe
  //      with highlights, side hair over the temples, ears; black sunglasses with a glint on the dark lens and a
  //      protruding HUD housing that runs back to the temple module
  const head = grp(body, 0, 3.6); // raised so the neck and its collar show
  const skull = new THREE.SphereGeometry(0.37, 48, 32);
  { const p = skull.attributes.position; // taper the jaw toward a soft chin
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y >= 0) continue; const t = Math.min(1, -y / 0.37) ** 1.4; p.setX(i, p.getX(i) * (1 - 0.3 * t)); if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) * (1 - 0.08 * t)); }
    skull.computeVertexNormals(); }
  const face = faceTex();
  add(head, skull, face ? P(0xffffff, { map: face, roughness: 0.7 }) : skin).scale.set(0.95, 1.06, 1);
  add(head, new THREE.SphereGeometry(0.024, 12, 10), skin, 0, -0.075, 0.365).scale.set(0.8, 1, 0.7); // nose tip, below the frame
  add(head, new THREE.CapsuleGeometry(0.018, 0.05, 4, 8), skin, 0, -0.045, 0.358).rotation.x = -0.3; // nose bridge
  for (const s of [-1, 1]) add(head, new THREE.CapsuleGeometry(0.017, 0.1, 4, 8), hair, s * 0.14, 0.142, 0.335).rotation.set(0, s * 0.3, s * (Math.PI / 2 - 0.12)); // thick dark brows
  const innerEar = P(0xb7754f, { roughness: 0.8 });
  for (const s of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.085, 14, 12), skin, s * 0.345, -0.03, -0.02).scale.set(0.42, 1, 0.75);
    add(head, new THREE.SphereGeometry(0.045, 10, 8), innerEar, s * 0.36, -0.03, -0.01).scale.set(0.3, 1, 0.7);
  }
  // hair: top and sides stop above the ears; only the back comes down to the nape
  add(head, fluff(new THREE.SphereGeometry(0.385, 32, 16, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.47), 0.05), hair).scale.set(0.96, 1.05, 1.02);
  add(head, fluff(new THREE.SphereGeometry(0.385, 24, 20, Math.PI * 1.5 - 1.25, 2.5, Math.PI * 0.3, Math.PI * 0.5), 0.05), hair).scale.set(0.96, 1.05, 1.02);
  const hairHi = P(0x4d3424, { roughness: 0.8 }), spike = (h, mat, x, y, z, rz, rx = Math.PI - 0.35, w = 0.06) => {
    const c = add(head, new THREE.ConeGeometry(w, h, 5), mat, x, y, z); c.rotation.set(rx, 0, rz); c.scale.z = 0.45; return c;
  };
  for (let i = 0; i < 8; i++) { const x = -0.28 + i * 0.08; spike(0.2, hair, x, 0.2 - Math.abs(x) * 0.15, Math.sqrt(0.37 ** 2 - x * x - 0.02) + 0.01, x * 1.5); } // fringe
  for (let i = 0; i < 5; i++) { const x = -0.2 + i * 0.1; spike(0.15, hairHi, x + 0.03, 0.19 - Math.abs(x) * 0.12, Math.sqrt(0.37 ** 2 - x * x - 0.02) + 0.03, x * 1.3 - 0.15, Math.PI - 0.45, 0.045); } // highlight locks
  for (const [s, n] of [[-1, 3], [1, 2]]) for (let i = 0; i < n; i++) spike(0.13, i % 2 ? hairHi : hair, s * (0.33 + i * 0.015), 0.17 - i * 0.04, 0.14 - i * 0.06, -s * 0.3, Math.PI - 0.15, 0.06); // temples, short
  // eyewear, per the face study: square black wayfarer frame with a thick brow bar, dark lens with a glint on the right eye;
  // over the left eye a wraparound HUD visor (tinted glass, reticle, grid, readouts) ending in a housing by the ear
  const frame = P(0x111215, { roughness: 0.25, metalness: 0.2 });
  // the left rim sits behind the translucent visor, where it read as a black blob: only the right rim is built
  add(head, rbox(0.27, 0.15, 0.035, 0.025), frame, -0.15, 0.03, 0.372).rotation.y = -0.12; // rim
  add(head, rbox(0.29, 0.045, 0.045, 0.02), frame, -0.15, 0.09, 0.378).rotation.y = -0.12; // brow bar
  for (const sx of [-1, 1]) add(head, new THREE.BoxGeometry(0.02, 0.03, 0.34), frame, sx * 0.3, 0.07, 0.19); // temple arms
  add(head, new THREE.BoxGeometry(0.05, 0.03, 0.03), frame, 0, 0.06, 0.39); // bridge
  add(head, rbox(0.23, 0.115, 0.02, 0.03), glass, -0.15, 0.025, 0.392).rotation.y = -0.12; // dark lens
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
  for (const [x, h] of [[-0.2, 0.08], [-0.165, 0.045]]) add(head, new THREE.PlaneGeometry(0.014, h), glint, x, 0.045, 0.405).rotation.z = 0.6;
  const vR = 0.44, v0 = 0.02, v1 = 1.1, visor = grp(head, 0, 0.035, -0.02), hud = hudScreen();
  add(visor, new THREE.CylinderGeometry(vR, vR, 0.2, 32, 1, true, v0, v1 - v0), hud ? P(0xffffff, { map: hud, emissive: 0xffffff, emissiveMap: hud, emissiveIntensity: 1.1, transparent: true, side: THREE.DoubleSide }) : glow(COL.cyan, 0.9));
  const arc = (y) => Array.from({ length: 9 }, (_, k) => { const t = v0 + ((v1 - v0) * k) / 8; return [vR * Math.sin(t), y, vR * Math.cos(t)]; });
  for (const y of [-0.1, 0.1]) tube(visor, arc(y), 0.012, metal); // rim top and bottom
  const hs = grp(visor, vR * Math.sin(v1 + 0.04), 0, vR * Math.cos(v1 + 0.04)); hs.rotation.y = v1 + 0.04; // housing by the ear
  add(hs, rbox(0.1, 0.21, 0.07, 0.015), metal);
  for (const [y, c] of [[0.06, cyan], [0.02, cyan], [-0.03, red]]) add(hs, new THREE.BoxGeometry(0.05, 0.016, 0.01), c, 0, y, 0.037);
  add(hs, new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8), metal, -0.03, -0.14, 0.02); // hanging mic
  add(hs, new THREE.SphereGeometry(0.018, 8, 6), collarDark, -0.03, -0.185, 0.02);
  tube(head, [[0.4, 0.02, 0.12], [0.37, 0.06, -0.04], [0.31, 0.12, -0.16]], 0.01, collarDark); // wire back over the ear
  const hat = grp(head, 0, 0.29); hat.rotation.x = -0.1; hat.scale.setScalar(1.05); // brim sits above the glasses, as on the sheet
  const prof = [[0, 0.44], [0.24, 0.435], [0.34, 0.41], [0.39, 0.33], [0.42, 0.06], [0.44, 0.02], [0.6, -0.08], [0.66, -0.13]].map(([x, y]) => new THREE.Vector2(x, y));
  add(hat, folds(new THREE.LatheGeometry(prof, 48), { amp: 0.012, freq: 30 }), hatM); // natural creases
  const seam = P(0x3d4866, { roughness: 0.9 });
  for (const [r, y] of [[0.52, -0.026], [0.58, -0.064], [0.418, 0.1], [0.398, 0.28]]) add(hat, ring(r, 0.0035), seam, 0, y); // topstitching
  await pause();
  // hat gear on the crown's left side: module with a green screen and an orange status chip, a segmented antenna,
  // a red braided cable looping down to an eyelet, a black ribbed cable to the brim
  const mod = grp(hat, 0.3, 0.2, 0.29); mod.rotation.y = 0.78;
  add(mod, rbox(0.15, 0.11, 0.045, 0.012), metal);
  add(mod, new THREE.PlaneGeometry(0.1, 0.065), glow(COL.green, 0.9), -0.01, 0.005, 0.024);
  add(mod, rbox(0.05, 0.06, 0.04, 0.01), metal, 0.1, -0.02, 0);
  add(mod, new THREE.BoxGeometry(0.02, 0.02, 0.01), glow(COL.orange, 1.4), 0.1, -0.02, 0.022);
  const ant = grp(hat, 0.36, 0.26, 0.24); ant.rotation.set(-0.15, 0, -0.45);
  let ay = 0;
  for (const [r, h] of [[0.022, 0.16], [0.016, 0.14], [0.011, 0.12]]) {
    add(ant, new THREE.CylinderGeometry(r * 0.9, r, h, 10), metal, 0, ay + h / 2);
    add(ant, new THREE.TorusGeometry(r + 0.006, 0.006, 6, 12), metal, 0, ay + h).rotation.x = Math.PI / 2;
    ay += h;
  }
  add(ant, new THREE.SphereGeometry(0.018, 8, 6), metal, 0, ay + 0.01);
  const braid = stripes('#c0283a', '#2a0a10'), rib = stripes('#2a2c31', '#0b0c0f');
  tube(hat, [[0.36, 0.17, 0.27], [0.49, 0.1, 0.2], [0.53, -0.02, 0.08], [0.43, 0.08, 0.05]], 0.014, braid ? P(0xffffff, { map: braid, roughness: 0.5 }) : P(0xc0283a));
  tube(hat, [[0.31, 0.15, 0.3], [0.4, 0.04, 0.3], [0.44, -0.035, 0.27]], 0.012, rib ? P(0xffffff, { map: rib, roughness: 0.6 }) : collarDark);
  add(hat, new THREE.TorusGeometry(0.02, 0.006, 6, 14), metal, 0.418, 0.08, 0.05).rotation.y = 1.45; // eyelet on the crown
  add(hat, ring(0.02, 0.006), metal, 0.44, -0.04, 0.27); // eyelet on the brim

  await pause();
  // ---- tech pack: main block, wide top module with screens, centre column with the light strip, side tanks
  const pk = grp(body, 0, -0.15); // the whole pack: top edge at shoulder height, as on the sheet
  add(pk, rbox(1.0, 1.1, 0.42, 0.08), pack, 0, 2.35, -0.6);
  add(pk, rbox(1.3, 0.42, 0.5, 0.06), pack, 0, 3.0, -0.62);
  for (const [x, led] of [[-0.36, COL.green], [0.36, COL.red]]) {
    add(pk, rbox(0.34, 0.18, 0.02, 0.01), glass, x, 3.02, -0.875);
    for (let i = 0; i < 3; i++) add(pk, new THREE.BoxGeometry(0.04, 0.03, 0.02), glow(i === 2 ? led : COL.green, 1.4), x - 0.1 + i * 0.07, 3.02, -0.888);
  }
  add(pk, rbox(0.34, 0.95, 0.16, 0.04), packDark, 0, 2.3, -0.86);
  for (let i = 0; i < 4; i++) add(pk, new THREE.BoxGeometry(0.28, 0.025, 0.02), pack, 0, 1.98 + i * 0.07, -0.945);
  add(pk, new THREE.BoxGeometry(0.06, 0.5, 0.02), cyan, 0, 2.52, -0.945);
  for (const s of [-1, 1]) {
    add(pk, new THREE.CapsuleGeometry(0.17, 0.5, 8, 20), pack, s * 0.42, 2.05, -0.86);
    for (let i = 0; i < 3; i++) add(pk, ring(0.175, 0.02), packDark, s * 0.42, 1.88 + i * 0.16, -0.86);
    add(pk, new THREE.CylinderGeometry(0.08, 0.12, 0.14, 14), packDark, s * 0.42, 1.62, -0.86);
    tube(pk, [[s * 0.5, 2.95, -0.4], [s * 0.42, 3.1, -0.05], [s * 0.36, 2.85, 0.32]], 0.05, packDark); // shoulder strap
  }
  // antennas: one tall on the left (sways with the walk), two short on the right
  const antenna = grp(pk, -0.52, 3.21, -0.62); antenna.rotation.z = 0.12;
  add(antenna, new THREE.CylinderGeometry(0.025, 0.025, 1.0, 8), metal, 0, 0.5);
  add(antenna, new THREE.SphereGeometry(0.05, 10, 8), cyan, 0, 1.02);
  for (const [x, z, h, r] of [[0.42, -0.5, 0.55, -0.12], [0.56, -0.72, 0.72, -0.24]]) {
    const a = grp(pk, x, 3.21, z); a.rotation.z = r;
    add(a, new THREE.CylinderGeometry(0.02, 0.02, h, 8), metal, 0, h / 2);
    add(a, new THREE.BoxGeometry(0.05, 0.05, 0.05), glow(COL.red, 1.2), 0, h);
  }
  // coloured cables looping from the pack sides to the hips and arms
  [[-1, COL.red, 0], [1, COL.blue, 0], [-1, COL.pink, 0.12], [1, COL.orange, 0.12], [-1, COL.cyan, 0.24]].forEach(([s, c, o]) =>
    tube(pk, [[s * 0.55, 2.55 - o, -0.62], [s * (0.78 + o * 0.4), 2.1 - o, -0.48], [s * 0.62, 1.72 - o * 0.5, -0.22], [s * 0.45, 1.62, -0.05]], 0.022, P(c, { roughness: 0.4, emissive: c, emissiveIntensity: 0.25 })));

  // thruster flames under the tanks
  const flameMat = P(COL.flame, { emissive: COL.flame, emissiveIntensity: 2.2, transparent: true, opacity: 0.9 });
  const flames = [-1, 1].map((s) => { const f = add(pk, new THREE.ConeGeometry(0.07, 0.26, 12), flameMat, s * 0.42, 1.42, -0.86); f.rotation.x = Math.PI; return f; });

  flames.forEach((f) => (f.userData.keep = true)); // animated: not merged
  await pause();
  await mergeStatic(root, pause);
  return { root, body, head, legs, knees, arms, flames, antenna };
}

// Draw calls cost main-thread time every frame. Within each rigid part (a group that moves as one), merge the meshes
// that share a material into one mesh: ~250 meshes become a few dozen, same look.
async function mergeStatic(root, pause) {
  const groups = []; root.traverse((o) => !o.isMesh && groups.push(o));
  for (const g of groups) {
    const byMat = new Map();
    for (const m of g.children) if (m.isMesh && !m.userData.keep) (byMat.get(m.material) ?? byMat.set(m.material, []).get(m.material)).push(m);
    for (const [mat, ms] of byMat) {
      if (ms.length < 2) continue;
      const geos = ms.map((m) => { m.updateMatrix(); const q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
        for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; });
      const merged = new THREE.Mesh(mergeGeometries(geos), mat);
      ms.forEach((m) => { g.remove(m); m.geometry.dispose(); }); g.add(merged);
    }
    if (byMat.size > 2) await pause();
  }
}

// Low-gravity walk, a pure function of time so any frame can be reproduced.
// Foot lock: the stance foot (straight leg) moves backward in a straight line at ground speed V, so the hip angle is
// solved from that foot position (asin) and the hip drops to keep the foot on the ground, following the Earth's
// curvature when R (Earth radius in body units) is given. The swing leg bends at the knee to clear the ground.
// The scene rolls the Earth at V (scaled to world units) so the planted foot stays put.
export const WALK = { T: 2.5, A: 0.3, lift: 0.07, knee: 0.75 }; // T: seconds per two steps · A: max hip angle
const D = L * Math.sin(WALK.A);
WALK.V = (4 * D) / WALK.T; // body units per second
export const LOOK = { every: 9, start: 4, turn: 0.8, hold: 1.2, deg: -55 }; // over the right shoulder

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
// stride (0..1) scales step length and ground speed; step (0..1) scales knee bend and foot lift. stride 0 + step > 0 = stepping in place.
export function walk(rig, t, R = Infinity, stride = 1, step = 1) {
  const u0 = (((t / WALK.T) % 1) + 1) % 1, z = [], lift = [], bend = [], d = D * stride;
  for (let i = 0; i < 2; i++) {
    const u = (u0 + i * 0.5) % 1;
    if (u < 0.5) { z[i] = d * (1 - 4 * u); lift[i] = 0; bend[i] = 0; } // stance: straight leg, constant speed
    else { const k = (u - 0.5) / 0.5, s = Math.sin(Math.PI * k); z[i] = -d * Math.cos(Math.PI * k); lift[i] = WALK.lift * step * s; bend[i] = WALK.knee * step * s; } // swing
  }
  const st = u0 < 0.5 ? 0 : 1, hy = (v) => Math.sqrt(L * L - v * v);
  const ground = (v) => (R === Infinity ? 0 : Math.sqrt(R * R - v * v) - R); // surface height under the foot
  rig.body.position.y = hy(z[st]) - L + ground(z[st]);
  for (let i = 0; i < 2; i++) {
    rig.legs[i].rotation.x = -Math.asin(z[i] / L);
    rig.legs[i].position.y = L + (i === st ? 0 : lift[i] + Math.max(0, hy(z[i]) - hy(z[st]) + ground(z[i]) - ground(z[st])));
    rig.knees[i].rotation.x = bend[i];
  }
  const sw = Math.cos(2 * Math.PI * (u0 - 0.08)); // arms counter-swing, a little late: reads as floaty
  const arm = 0.28 * Math.max(stride, 0.4 * step);
  rig.arms[0].rotation.x = arm * sw; rig.arms[1].rotation.x = -arm * sw;
  rig.antenna.rotation.x = 0.05 * Math.sin(4 * Math.PI * u0 - 1.2); // lags the bob
  const tt = (((t - LOOK.start) % LOOK.every) + LOOK.every) % LOOK.every;
  rig.head.rotation.y = THREE.MathUtils.degToRad(LOOK.deg) * (ease(tt / LOOK.turn) - ease((tt - LOOK.turn - LOOK.hold) / LOOK.turn));
  rig.flames.forEach((f, i) => (f.scale.y = 0.85 + 0.15 * Math.sin(t * 31 + i * 2.3)));
}
