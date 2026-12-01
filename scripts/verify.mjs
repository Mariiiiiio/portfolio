// Acceptance run: storyboard frames + measurements, fps, reduced motion, axe, Lighthouse (mobile).
// Usage: npm run build && npm run preview (in another shell) && npm run verify
// Writes report/index.html. Exits non-zero if a hard gate fails.
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SB, STOPS } from '../src/storyboard.js';
import { glideProfile } from './glide-profile.mjs';
import * as THREE from 'three';
import { loadAvatar, posedBox, stepAvatar, AVATAR, LOOK } from '../src/avatar.js';
import { CHAR_H } from '../src/scene.js';

const BASE = process.env.BASE || 'http://127.0.0.1:4173/';
const OUT = path.resolve('report');
fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });

function findChrome() { // reuse any Chromium Playwright already downloaded
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const dir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  for (const d of fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
    const p = path.join(dir, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
    if (fs.existsSync(p)) return p;
  }
  return undefined; // fall back to Playwright's default
}
const executablePath = findChrome();
const GPU_ARGS = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];
const R = { date: new Date().toISOString(), base: BASE };

/* 0 · foot lock, in plain Node: walk the real avatar model on a rolling Earth at every storyboard scale and measure
   how far the planted toe drifts on the surface. Same step function the site runs (src/avatar.js). */
{
  const buf = fs.readFileSync('public/models/avatar.glb');
  const av = await loadAvatar({ buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) });
  av.mixer.update(0); const H = posedBox(av).getSize(new THREE.Vector3()).y, bodyScale = CHAR_H / H;
  const frames = SB.map((k) => {
    const R = 1 / (bodyScale * k.cs), earth = new THREE.Object3D(); earth.position.y = -R; // avatar units, root at the top of the Earth
    const scene = new THREE.Scene(); scene.add(earth, av.root); av.planted = null;
    const dt = 1 / 120, v = new THREE.Vector3(); let slip = 0, lift = 0, ref = null, foot = -1, skip = 0;
    for (let i = 0; i < 8 * 120; i++) {
      const tt = 3 + i * dt; // well past the intro: full stride
      const speed = stepAvatar(av, dt, tt, { turnDur: 1.4, rampDur: 1.4, R });
      earth.rotation.x -= (speed / R) * dt; // the avatar faces +z here, so the ground rolls toward -z
      scene.updateMatrixWorld(true);
      const kf = av.planted.k; av.toes[kf].getWorldPosition(v); earth.worldToLocal(v);
      if (kf !== foot) { foot = kf; ref = null; skip = 6; continue; } // new step: let the contact settle for a few frames
      if (skip-- > 0) continue;
      if (!ref) ref = v.clone();
      else { // sliding = movement along the surface; the toe rising and dropping as the foot rolls heel-to-toe is not sliding
        const d = v.clone().sub(ref), n = ref.clone().normalize(); d.sub(n.multiplyScalar(d.dot(n)));
        slip = Math.max(slip, d.length()); lift = Math.max(lift, Math.abs(v.length() - ref.length()));
      }
    }
    return { f: k.f, slipPx: slip * (k.ch / 100) * 900 / H, rollPx: lift * (k.ch / 100) * 900 / H }; // px on a 900px-tall screen at that frame's character height
  });
  R.walk = { frames, cadence: 2 / (av.clipLen / AVATAR.rate), revSec: (2 * Math.PI) / (AVATAR.speed * AVATAR.rate * bodyScale), look: LOOK };
}

const browser = await chromium.launch({ executablePath, args: GPU_ARGS });

const log = (m) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
log('frames');
/* 1 · storyboard frames, measured */
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '?debug', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__hero?.measure());
  await page.waitForTimeout(4500); // let the opening (face camera, turn, start walking) finish
  R.gpu = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl'); const e = gl?.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  const span = await page.evaluate(() => document.querySelector('#hero').offsetHeight - innerHeight);
  R.frames = [];
  for (const k of SB) {
    await page.evaluate((y) => scrollTo(0, y), Math.round(k.p * span));
    await page.waitForTimeout(1600);
    const m = await page.evaluate(() => window.__hero.measure());
    const nameScale = await page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('#name')).transform).a);
    await page.screenshot({ path: path.join(OUT, 'frames', `${k.f}.png`) });
    R.frames.push({ ...k, got: { ch: m.ch, ed: m.ed, et: m.et, ns: nameScale } });
  }
  // handoff into the work section
  const top = await page.evaluate(() => document.querySelector('#work').offsetTop);
  for (const [i, y] of [[1, top - 900], [2, top - 450], [3, top]].entries()) {
    await page.evaluate((v) => scrollTo(0, v), y[1]); await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(OUT, 'frames', `handoff-${i + 1}.png`) });
  }
  await page.close();
}

/* 2 · frame rate while scrolling the hero (desktop viewport, real GPU via Metal) */
async function fps(viewport, label) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 600 ? 3 : 2 });
  await page.goto(BASE + '?fps', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.__t = []; (function f(t) { window.__t.push(t); if (window.__t.length < 100000) requestAnimationFrame(f); })(performance.now()); });
  for (let i = 0; i < 300; i++) { await page.mouse.wheel(0, 18); await page.waitForTimeout(16); }
  await page.screenshot({ path: path.join(OUT, `fps-${label}.png`) });
  const r = await page.evaluate(() => { const t = window.__t, d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); return { avg: 1000 * (d.length) / (t.at(-1) - t[0]), p95ms: d[Math.floor(d.length * 0.95)], frames: d.length }; });
  await page.close();
  return r;
}
log('fps');
R.fps = { desktop: await fps({ width: 1440, height: 900 }, 'desktop'), mobile: await fps({ width: 390, height: 844 }, 'mobile') };

log('reduced + axe');
/* 3 · reduced motion: static alternative + 4 · axe (run where every reveal is visible) */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, 'reduced.png') });
  R.reduced = await page.evaluate(() => ({
    heroHeight: document.querySelector('#hero').offsetHeight, viewport: innerHeight,
    lenis: document.documentElement.classList.contains('lenis'),
    hiddenReveals: [...document.querySelectorAll('[data-reveal]')].filter((e) => getComputedStyle(e).opacity !== '1').length,
  }));
  await page.addScriptTag({ path: path.resolve('node_modules/axe-core/axe.min.js') });
  const ax = await page.evaluate(() => axe.run(document, { resultTypes: ['violations'] }));
  R.axe = ax.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length }));
  await ctx.close();
}
/* 4b · phone width: nothing in the page may be wider than a 390px screen (content-visibility: render every case first) */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  R.phone = {};
  for (const [name, url] of [['home', BASE], ['resume', BASE + 'resume/']]) {
    await page.goto(url, { waitUntil: 'networkidle' });
    for (const art of await page.locator('#cases > article').all()) { await art.scrollIntoViewIfNeeded(); await page.waitForTimeout(120); }
    R.phone[name] = await page.evaluate(() => [...document.querySelectorAll('main *')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; })
      .map((el) => `${el.tagName.toLowerCase()} in ${el.closest('article')?.querySelector('h3')?.textContent ?? el.closest('section')?.id ?? 'main'}`).slice(0, 10));
  }
  await ctx.close();
}
/* 4c · hero glide (src/glide.js): one gesture per rest point; a trackpad burst is one gesture; a click stops it */
{
  const stopsIn = (pg) => pg.evaluate((st) => { const span = document.querySelector('#hero').offsetHeight - innerHeight; return [...st.map((v) => v * span), document.querySelector('#work').offsetTop].map(Math.round); }, STOPS);
  const settle = (pg) => pg.evaluate(async () => { // until scrollY has been still for 500ms; returns y and travel time
    const t0 = performance.now(); let last = scrollY, lastT = t0;
    while (performance.now() - lastT < 500) { await new Promise(requestAnimationFrame); if (Math.abs(scrollY - last) > 0.5) { last = scrollY; lastT = performance.now(); } }
    return { y: Math.round(scrollY), s: +((lastT - t0) / 1000).toFixed(2) };
  });
  const near = (a, b) => Math.abs(a - b) <= 3;
  const fresh = async (opts) => { const c = await browser.newContext(opts); const pg = await c.newPage(); await pg.goto(BASE, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1200); return pg; };
  const G = (R.glide = {});
  let pg = await fresh({ viewport: { width: 1440, height: 900 } }); await pg.mouse.move(720, 450);
  const S = await stopsIn(pg);
  G.notches = [];
  for (let i = 1; i < S.length; i++) { await pg.mouse.wheel(0, 100); const r = await settle(pg); G.notches.push({ ...r, ok: near(r.y, S[i]) }); }
  { await pg.mouse.wheel(0, 100); const r = await settle(pg); G.pastWork = r.y > S.at(-1) + 20; }
  await pg.context().close();
  pg = await fresh({ viewport: { width: 1440, height: 900 } }); await pg.mouse.move(720, 450);
  for (let i = 0; i < 50; i++) { await pg.mouse.wheel(0, Math.max(2, 60 * 0.93 ** i)); await pg.waitForTimeout(16); } // trackpad-like burst
  G.burst = near((await settle(pg)).y, S[1]);
  await pg.mouse.wheel(0, 100); await pg.waitForTimeout(900); await pg.mouse.down(); await pg.mouse.up();
  { const y1 = await pg.evaluate(() => scrollY); await pg.waitForTimeout(600); const y2 = await pg.evaluate(() => scrollY); G.clickStops = Math.abs(y2 - y1) < 3 && y1 > S[1] + 20; }
  await pg.mouse.wheel(0, -100); G.backUp = near((await settle(pg)).y, S[1]);
  await pg.keyboard.press('PageDown'); G.pageDown = near((await settle(pg)).y, S[2]);
  await pg.context().close();
  // motion quality of the glide into the work section (constant cruise, soft start and stop, no dropped frames)
  for (const [key, opts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
    const c = await browser.newContext(opts), q = await c.newPage();
    await q.goto(BASE + '?debug', { waitUntil: 'networkidle' }); await q.waitForTimeout(3000);
    (G.motion ??= {})[key] = await glideProfile(q); await c.close();
  }
  pg = await fresh({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const cdp = await pg.context().newCDPSession(pg), PS = await stopsIn(pg);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 640 }] });
  for (let y = 620; y >= 340; y -= 20) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y }] }); await pg.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  G.swipe = near((await settle(pg)).y, PS[1]);
  await pg.context().close();
}
await browser.close();

log('lighthouse');
/* 5 · Lighthouse, default mobile config (simulated Moto G Power, slow 4G) */
// Runs the CLI in a child process: the Node API hung inside this script, the CLI does not.
{
  const runs = [];
  for (let i = 0; i < 3; i++) { // median of 3, Lighthouse's own recommendation
    log(`lighthouse run ${i + 1}`);
    const base = path.join(OUT, `lh-${i}`);
    const r = spawnSync(process.execPath, ['node_modules/lighthouse/cli/index.js', BASE, `--chrome-path=${executablePath}`, '--chrome-flags=--headless=new',
      '--only-categories=performance,accessibility,best-practices,seo', '--output=json', '--output=html', `--output-path=${base}`, '--quiet'], { timeout: 240000, stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`lighthouse run ${i + 1} failed (${r.signal || r.status})`);
    const lhr = JSON.parse(fs.readFileSync(`${base}.report.json`, 'utf8')), a = lhr.audits;
    runs.push({ i, score: lhr.categories, lcp: a['largest-contentful-paint'].numericValue, cls: a['cumulative-layout-shift'].numericValue, tbt: a['total-blocking-time'].numericValue, fcp: a['first-contentful-paint'].numericValue });
  }
  runs.sort((x, y) => x.lcp - y.lcp);
  const med = runs[1];
  fs.copyFileSync(path.join(OUT, `lh-${med.i}.report.html`), path.join(OUT, 'lighthouse.html'));
  for (let i = 0; i < 3; i++) for (const ext of ['json', 'html']) fs.rmSync(path.join(OUT, `lh-${i}.report.${ext}`), { force: true });
  R.lighthouse = { lcp: med.lcp, cls: med.cls, tbt: med.tbt, fcp: med.fcp, scores: Object.fromEntries(Object.entries(med.score).map(([k, v]) => [k, Math.round(v.score * 100)])), allLcp: runs.map((r) => Math.round(r.lcp)) };
}

/* gates */
const gates = [
  ['LCP < 2.5 s (mobile, median of 3)', R.lighthouse.lcp < 2500],
  ['CLS < 0.1', R.lighthouse.cls < 0.1],
  ['Reduced motion: hero is one screen, no smooth scroll, all content visible', R.reduced.heroHeight <= R.reduced.viewport && !R.reduced.lenis && R.reduced.hiddenReveals === 0],
  ['Phone (390px): nothing wider than the screen, home and résumé', !R.phone.home.length && !R.phone.resume.length],
  [`Hero glide: ${R.glide.notches.length} gestures reach the work section (${R.glide.notches.map((n) => n.s + ' s').join(' / ')}), then normal scroll; trackpad burst = one stop; click stops it; up, PageDown and a phone swipe work`, R.glide.notches.every((n) => n.ok && n.s >= 1 && n.s <= 7.5) && R.glide.pastWork && R.glide.burst && R.glide.clickStops && R.glide.backUp && R.glide.pageDown && R.glide.swipe],
  [`Glide into the work section is smooth (desktop + phone): ${R.glide.motion.desktop.seconds} s, cruise within ${R.glide.motion.desktop.cruiseTenthsDevPct}%, soft start (${R.glide.motion.desktop.firstStepPx}px first frame), smooth stop, ${R.glide.motion.desktop.longFrames + R.glide.motion.phone.longFrames} frames over 25 ms`, R.glide.motion.desktop.ok && R.glide.motion.phone.ok],
  ['axe: no critical or serious violations', !R.axe.some((v) => ['critical', 'serious'].includes(v.impact))],
  ['Foot lock: planted foot drifts < 1 px on the rolling Earth in every frame', R.walk.frames.every((f) => f.slipPx < 1)],
  ['Storyboard: character, Earth and name within ±15% of target in every frame', R.frames.every((f) => [['ch', f.ch], ['ed', f.ed], ['ns', f.ns]].every(([k, t]) => t === 0 || Math.abs(f.got[k] - t) / t <= 0.15))],
];
R.gates = gates.map(([name, pass]) => ({ name, pass }));
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(R, null, 2));
const { renderReport } = await import('./report-template.mjs');
fs.writeFileSync(path.join(OUT, 'index.html'), renderReport(R));
for (const g of R.gates) console.log(g.pass ? 'PASS' : 'FAIL', g.name);
console.log('report →', path.join(OUT, 'index.html'));
process.exit(R.gates.every((g) => g.pass) ? 0 : 1);
