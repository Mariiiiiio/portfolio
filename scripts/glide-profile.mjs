// Motion check for the hero glide into the work section (F2 -> work), from Lenis's own clock and fractional scroll:
// constant cruise speed, no jolt at the start, a smooth stop, no dropped frames. Used by verify.mjs.
// Expects a page opened with ?debug (window.__lenis) and resting at the top. Phones (hasTouch) swipe, desktops use the wheel.
import { GLIDE, at } from '../src/storyboard.js';

export async function glideProfile(page) {
  const { width, height } = page.viewportSize(), touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  const cdp = touch && (await page.context().newCDPSession(page));
  const gesture = async () => {
    if (!touch) return page.mouse.wheel(0, 100);
    const x = width / 2, y0 = height * 0.75;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let k = 1; k <= 14; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 - k * 20 }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await page.mouse.move(width / 2, height / 2);
  await gesture(); await page.waitForTimeout(3500); // first glide, to F2
  await page.evaluate(() => { const l = window.__lenis; window.__g = []; window.__off = l.on('scroll', () => window.__g.push([l.time, l.animatedScroll])); });
  await gesture();
  await page.waitForTimeout((GLIDE.intoWork.secs + 1.5) * 1000);
  const s = await page.evaluate(() => { window.__off(); return window.__g; });
  const { rampIn, rampOut } = GLIDE.intoWork;
  const t0 = s[0][0], y0 = s[0][1], tEnd = s.at(-1)[0], yEnd = s.at(-1)[1], dur = (tEnd - t0) / 1000;
  const v = s.slice(1).map(([t, y], i) => [(t - s[i][0]) / 1000, (y - s[i][1]) / ((t - s[i][0]) / 1000), t]); // [dt, px/s, at]
  const cruiseV = (yEnd - y0) / (dur - rampIn / 2 - rampOut / 2);
  // position at any time, interpolated between frames
  const yAt = (t) => { for (let i = 1; i < s.length; i++) if (s[i][0] >= t) { const [ta, ya] = s[i - 1], [tb, yb] = s[i]; return ya + ((yb - ya) * (t - ta)) / (tb - ta || 1); } return yEnd; };
  const c0 = t0 + (rampIn + 0.05) * 1000, c1 = tEnd - (rampOut + 0.05) * 1000;
  const tenths = Array.from({ length: 10 }, (_, k) => yAt(c0 + ((k + 1) / 10) * (c1 - c0)) - yAt(c0 + (k / 10) * (c1 - c0)));
  const mean = tenths.reduce((a, b) => a + b) / 10, cruiseDev = Math.max(...tenths.map((x) => Math.abs(x / mean - 1))) * 100;
  const stop = v.filter(([, , t]) => t > tEnd - rampOut * 1000);
  const stopMonotonic = stop.every(([, sp], i) => i === 0 || sp <= stop[i - 1][1] + cruiseV * 0.01);
  const firstStep = s[1][1] - y0, cruiseStep = cruiseV / 60;
  const maxJump = Math.max(...v.slice(1).map(([, sp], i) => Math.abs(sp - v[i][1]))) / cruiseV * 100;
  const longFrames = v.filter(([dt]) => dt > 0.025).length;
  // the picture: how fast the Earth and the character shrink on each frame (from the scroll, via the storyboard). Over
  // the hero part of the glide that rate may rise and then fall, but never dip and pick up again (a visible stall).
  const span = await page.evaluate(() => document.querySelector('#hero').offsetHeight - innerHeight);
  const pic = s.filter(([, y]) => y / span <= 1).map(([t, y]) => [t, at(y / span)]);
  const stall = (k) => {
    const r = pic.slice(1).map(([t, f], i) => Math.abs(f[k] - pic[i][1][k]) / ((t - pic[i][0]) / 1000 || 1));
    const top = r.indexOf(Math.max(...r)), floor = Math.max(...r) * 0.02;
    let worst = 0; // largest relative dip-then-recovery
    for (let i = 1; i < r.length; i++) if (i <= top ? r[i] < r[i - 1] * 0.95 - floor : r[i] > r[i - 1] * 1.05 + floor) worst = Math.max(worst, Math.abs(r[i] / (r[i - 1] || 1) - 1));
    return +(worst * 100).toFixed(1);
  };
  const stalls = { earth: stall('ed'), character: stall('ch') };
  return {
    seconds: +dur.toFixed(2), from: Math.round(y0), to: Math.round(yEnd), frames: s.length,
    cruiseTenthsDevPct: +cruiseDev.toFixed(2), stopMonotonic, firstStepPx: +firstStep.toFixed(3), cruiseStepPx: +cruiseStep.toFixed(1),
    maxSpeedJumpPct: +maxJump.toFixed(1), longFrames, pictureStallPct: stalls,
    ok: cruiseDev <= 1 && stopMonotonic && firstStep < cruiseStep / 4 && longFrames === 0 && maxJump <= 15 && !stalls.earth && !stalls.character,
  };
}
