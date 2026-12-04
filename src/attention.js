// Attention: which part of the page a visitor is actually looking at, and for how long. Every half second the
// [data-track] element covering most of the screen gets the time, unless the tab is hidden or nothing has been
// touched for 2 minutes. On leaving (tab hidden, page closed) the new time goes to /api/a (worker/index.js).
// Nothing is stored on the device and nothing identifies the visitor: per page view, the time, seconds per section,
// the referring site, and desktop or mobile. Off for automated browsers and for the site owner (opening /stats/ sets localStorage.noTrack).
const TICK = 500, IDLE = 120e3, SEEN = 1000;

export function trackAttention() {
  if (navigator.webdriver || localStorage.getItem('noTrack')) return;
  const ref = document.referrer && new URL(document.referrer).hostname.replace(/^(www|m|l|lm)\./, '');
  const src = !ref ? 'direct' : ref === location.hostname ? 'internal' : ref;
  const device = matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop';
  const ms = {}, total = {}, ord = {}, seen = new Set(), view = crypto.randomUUID(); // ties this page view's beacons together
  let last = performance.now(), active = last, first = true;
  for (const t of ['scroll', 'wheel', 'pointermove', 'keydown', 'touchstart']) addEventListener(t, () => (active = performance.now()), { passive: true });

  setInterval(() => {
    const now = performance.now(), dt = Math.min(now - last, 2 * TICK); // timers stall in background tabs
    last = now;
    if (document.hidden || now - active > IDLE) return;
    let best = null, most = 0;
    document.querySelectorAll('[data-track]').forEach((el, i) => {
      const r = el.getBoundingClientRect(), h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      ord[el.dataset.track] = i;
      if (h > most) { most = h; best = el.dataset.track; }
    });
    if (best) { ms[best] = (ms[best] || 0) + dt; total[best] = (total[best] || 0) + dt; }
  }, TICK);

  const send = () => {
    const s = [];
    for (const id in ms) {
      const isNew = total[id] >= SEEN && !seen.has(id);
      if (isNew) seen.add(id);
      if (seen.has(id)) { s.push([id, Math.round(ms[id]), ord[id], +isNew]); delete ms[id]; } // under a second: keep it for later
    }
    if (!s.length && !first) return;
    navigator.sendBeacon('/api/a', JSON.stringify({ i: view, p: location.pathname, r: src.slice(0, 60), d: device, v: +first, s }));
    first = false;
  };
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && send());
  addEventListener('pagehide', send);
}
