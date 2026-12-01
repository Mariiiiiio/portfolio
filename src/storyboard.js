// Single source of truth for the hero scroll. Same numbers as the approved storyboard in review/index.html.
// p: scroll progress 0..1 · ch: character height (vh) · ns: name scale · ny: name centre (fraction of viewport)
// ed: Earth diameter (vh) · et: Earth top edge (fraction of viewport) · br: brightness 0..1
// cs: character scale correction (near frames: perspective alone overshoots the storyboard height by ~20%)
// Changed from the review draft: ny for F2-F4 moved up (.16/.13/.10 -> .10/.08/.07) so the name clears the helmet.
// F0/F1 moved up too (.42/.30 -> .26/.21), the user's call after the character redesign; cs F0-F2 retuned for the rigged avatar model.
export const SB = [
  { f: 'F0', p: 0.00, ch: 62, ns: 1.00, ny: 0.26, ed: 260, et: 0.86, br: 1.00, cs: 0.757 },
  { f: 'F1', p: 0.15, ch: 50, ns: 0.78, ny: 0.21, ed: 150, et: 0.70, br: 0.88, cs: 0.80 },
  { f: 'F2', p: 0.35, ch: 34, ns: 0.55, ny: 0.10, ed: 70,  et: 0.50, br: 0.70, cs: 1.035 },
  { f: 'F3', p: 0.55, ch: 20, ns: 0.40, ny: 0.08, ed: 38,  et: 0.52, br: 0.50, cs: 1.08 },
  { f: 'F4', p: 0.78, ch: 9,  ns: 0.22, ny: 0.07, ed: 16,  et: 0.55, br: 0.30, cs: 1.15 },
  { f: 'F5', p: 1.00, ch: 3,  ns: 0.00, ny: 0.07, ed: 6,   et: 0.55, br: 0.15, cs: 1.05 },
];

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const KEYS = ['ch', 'ns', 'ny', 'ed', 'et', 'br', 'cs'];

// From F2 on (the glide into the work section crosses F3 and F4 at constant scroll speed) the keyframes are joined by
// a monotone cubic spline (PCHIP): the picture keeps moving through F3 and F4 instead of easing to a halt at each one,
// which read as stop-go stutter. It still passes exactly through every keyframe and never overshoots one. Slopes are 0
// at F2 (a rest point) and F5 (the hero's end). F0-F2 keep the per-segment smoothstep.
const SPLINE_FROM = 2;
const slopes = Object.fromEntries(KEYS.map((k) => {
  const m = SB.map(() => 0);
  for (let i = SPLINE_FROM + 1; i < SB.length - 1; i++) {
    const h0 = SB[i].p - SB[i - 1].p, h1 = SB[i + 1].p - SB[i].p;
    const d0 = (SB[i][k] - SB[i - 1][k]) / h0, d1 = (SB[i + 1][k] - SB[i][k]) / h1;
    m[i] = d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1); // weighted harmonic mean
  }
  return [k, m];
}));

// Interpolated frame at progress p (0..1).
export function at(p) {
  p = Math.min(1, Math.max(0, p));
  let i = SB.findIndex((k, j) => j < SB.length - 1 && p <= SB[j + 1].p);
  if (i < 0) i = SB.length - 2;
  const a = SB[i], b = SB[i + 1], h = b.p - a.p, t = (p - a.p) / h;
  const o = {};
  for (const k of KEYS) {
    if (i < SPLINE_FROM) { o[k] = lerp(a[k], b[k], smooth(t)); continue; }
    const t2 = t * t, t3 = t2 * t; // cubic Hermite
    o[k] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * slopes[k][i] + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * slopes[k][i + 1];
  }
  return o;
}

// Hero scroll assist (src/glide.js): rest points as scroll progress — the top and F2 (whole Earth, the name has become
// Mariiiiiio, the subtitle is up) — then the top of the work section. One gesture per step: two to leave the hero.
export const STOPS = [0, 0.35];
// Glide timing: seconds per screen height travelled, so every glide moves at the same speed (max only guards against
// absurd lengths); a wheel event after `gap` ms of quiet is a new gesture.
export const GLIDE = { perScreen: 1.4, min: 0.8, max: 8, gap: 160,
  // F2 -> work section: about 5 s, a 0.3 s start, constant speed, then a 0.3 s stop (the owner's choice, 2026-12-01)
  intoWork: { secs: 5, rampIn: 0.3, rampOut: 0.3 } };
