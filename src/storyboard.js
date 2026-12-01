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

// Interpolated frame at progress p (0..1).
export function at(p) {
  p = Math.min(1, Math.max(0, p));
  let i = SB.findIndex((k, j) => j < SB.length - 1 && p <= SB[j + 1].p);
  if (i < 0) i = SB.length - 2;
  const a = SB[i], b = SB[i + 1], t = smooth((p - a.p) / (b.p - a.p));
  const o = {};
  for (const k of ['ch', 'ns', 'ny', 'ed', 'et', 'br', 'cs']) o[k] = lerp(a[k], b[k], t);
  return o;
}

// Hero scroll assist (src/glide.js): rest points as scroll progress — the top and F2 (whole Earth, the name has become
// Mariiiiiio, the subtitle is up) — then the top of the work section. One gesture per step: two to leave the hero.
export const STOPS = [0, 0.35];
// Glide timing: seconds per screen height travelled, so every glide moves at the same speed (max only guards against
// absurd lengths); a wheel event after `gap` ms of quiet is a new gesture.
export const GLIDE = { perScreen: 1.4, min: 0.8, max: 8, gap: 160 };
