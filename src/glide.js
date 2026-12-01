import { STOPS, GLIDE } from './storyboard.js';

// Hero scroll assist. Inside the hero, one gesture glides to the next rest point instead of nudging the page a few
// pixels: a mouse-wheel notch, a trackpad swipe (its inertia tail belongs to the same gesture), a phone swipe, or
// Space / PageDown / arrow keys. Rest points: the storyboard frames in STOPS, then the top of the work section, so the
// 600svh hero takes two gestures instead of ~45 wheel notches. Past the work section scrolling is normal.
// Control stays with the visitor: a click, tap or other key mid-glide stops it on the spot, scrolling the other way
// turns it round, and another deliberate gesture the same way goes one stop further.
// Returns Lenis's `virtualScroll` hook (Lenis sees every wheel/touch event there first, on non-passive listeners).
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // in-out cubic: soft start, soft landing
// Into the work section: slow to fast. Speed rises steadily for the first 85% of the time (the Earth receding, the
// fade into the work section), then a short settle so it doesn't stop dead. Constant acceleration, then braking.
const A = 0.85, accel = (t) => (t < A ? (t * t) / A : 1 - (1 - t) ** 2 / (1 - A));

export function heroGlide(getLenis) {
  const hero = document.querySelector('#hero'), work = document.querySelector('#work'), EPS = 4;
  const stops = () => { const span = hero.offsetHeight - innerHeight; return [...STOPS.map((p) => p * span), work.offsetTop]; };
  const next = (dir, from) => { const s = stops(); return dir > 0 ? s.find((v) => v > from + EPS) : s.reverse().find((v) => v < from - EPS); };
  const inZone = (dir, y) => (dir > 0 ? y < work.offsetTop - EPS : y > EPS && y <= work.offsetTop + EPS);
  let gliding = null, lastWheel = -1e9, lastDir = 0, touch = null;

  function glide(dir, from) {
    const lenis = getLenis(), target = next(dir, from);
    if (target === undefined) return;
    gliding = { dir, target };
    const secs = Math.min(GLIDE.max, Math.max(GLIDE.min, (Math.abs(target - lenis.scroll) / innerHeight) * GLIDE.perScreen));
    const intoWork = dir > 0 && target >= work.offsetTop - EPS;
    lenis.scrollTo(target, { duration: secs, easing: intoWork ? accel : ease, lock: true, force: true, onComplete: () => (gliding = null) });
  }
  function halt() {
    if (!gliding) return;
    const lenis = getLenis(); lenis.stop(); lenis.start(); // stop() drops the running animation where it is
    gliding = null;
  }

  addEventListener('pointerdown', halt, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift' || e.target.closest?.('button,input,textarea,select,[contenteditable]')) return;
    const k = e.key, dir = k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey) ? 1 : k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey) ? -1 : 0;
    if (!dir) { halt(); return; }
    const y = getLenis().scroll;
    if (!gliding && !inZone(dir, y)) return;
    e.preventDefault();
    glide(dir, gliding && dir === gliding.dir ? gliding.target : y);
  });

  return ({ deltaY, event }) => {
    const y = getLenis().scroll, type = event.type;
    if (type === 'touchstart') { halt(); touch = { decided: false, take: false, dy: 0, fired: false }; return true; }
    if (type === 'touchmove') {
      if (!touch) return true;
      touch.dy += deltaY; // finger up = positive = scroll down
      // decide on the first move: once the browser starts a native scroll, later touchmoves can't be cancelled
      if (!touch.decided) { const dir = Math.sign(deltaY); if (!dir) return true; touch.decided = true; touch.take = inZone(dir, y); }
      if (!touch.take) return true;
      if (event.cancelable) event.preventDefault();
      if (!touch.fired && Math.abs(touch.dy) > 24) { touch.fired = true; glide(Math.sign(touch.dy), y); }
      return false;
    }
    if (type === 'touchend') { const took = touch?.take; touch = null; return !took; }
    // wheel: a new gesture after a pause, or on a change of direction; the rest is the same gesture (trackpad inertia)
    const dir = Math.sign(deltaY); if (!dir) return true;
    const fresh = event.timeStamp - lastWheel > GLIDE.gap || dir !== lastDir;
    lastWheel = event.timeStamp; lastDir = dir;
    if (gliding) {
      if (event.cancelable) event.preventDefault();
      if (fresh) glide(dir, dir === gliding.dir ? gliding.target : y); // same way: one stop further; other way: turn round
      return false;
    }
    if (!inZone(dir, y)) return true;
    if (event.cancelable) event.preventDefault();
    if (fresh) glide(dir, y);
    return false;
  };
}
