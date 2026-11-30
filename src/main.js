import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import data from '../content/projects.json';
import { at } from './storyboard.js';

gsap.registerPlugin(ScrollTrigger);
// No refresh on window load: trigger positions come from CSS heights (svh), and that refresh was a 100ms+ forced layout.
ScrollTrigger.config({ autoRefreshEvents: 'visibilitychange,DOMContentLoaded,resize' });
const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- i18n ---------------- */
const UI = {
  en: {
    skip: 'Skip to work', 'nav.work': 'Work', 'nav.contact': 'Contact', 'nav.resume': 'Résumé',
    'hud.orbit': 'Low Earth orbit', 'hud.signal': 'Signal acquired', 'hud.scroll': 'Scroll to leave orbit ↓',
    'hero.sub': 'I build AI tools, Apple-platform apps and research systems that have to prove they work.',
    'work.stamp': 'Mission log · 6 projects', 'work.title1': 'Selected', 'work.title2': ' work', // the space lives in the EN string: Chinese headings have none
    'contact.stamp': 'Open channel', 'contact.title1': "Let's", 'contact.title2': ' talk.',
    'footer.credit': 'Earth imagery: NASA Visible Earth (Blue Marble, Black Marble). Character and site are original work.',
    problem: 'Problem', constraints: 'Constraints', decisions: 'Key decisions', evidence: 'Evidence', stack: 'Stack',
    repo: 'Source', site: 'Website', paper: 'Paper', example: 'Example conversation from the README',
  },
  zh: {
    skip: '跳到作品', 'nav.work': '作品', 'nav.contact': '聯絡', 'nav.resume': '履歷',
    'hud.orbit': '近地軌道', 'hud.signal': '訊號已連線', 'hud.scroll': '往下捲動，離開軌道 ↓',
    'hero.sub': '打造 AI 工具、Apple App，以及經得起驗證的研究系統。',
    'work.stamp': '任務日誌 · 6 個專案', 'work.title1': '精選', 'work.title2': '作品',
    'contact.stamp': '開放頻道', 'contact.title1': '聯絡我', 'contact.title2': '',
    'footer.credit': '地球影像：NASA Visible Earth（Blue Marble、Black Marble）。角色與網站為原創作品。',
    problem: '問題', constraints: '限制', decisions: '關鍵決策', evidence: '成果', stack: '技術',
    repo: '原始碼', site: '網站', paper: '論文', example: 'README 中的對話範例',
  },
};
let lang = localStorage.getItem('lang') === 'zh' ? 'zh' : 'en';

function setLang(l) {
  lang = l; localStorage.setItem('lang', l);
  document.documentElement.lang = l === 'zh' ? 'zh-Hant' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = UI[l][el.dataset.i18n]));
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === l));
  renderCases();
}
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));

/* ---------------- case studies ---------------- */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const TG = `You:  「幫我用 50 USDT 開個 BTC 網格，AI 建議的參數」
Bot:  ① Fetches BTC/USDT price
      ② Checks your balance
      ③ Gets AI-recommended grid range
      ④ Validates parameters
      ⑤ Shows you a summary and waits for confirmation
You:  「確認」
Bot:  ✅ Grid bot created — ID: bu_xxxxxxxx`;

function media(x) {
  if (!x.media.length) return `<figure data-clip class="overflow-hidden rounded-[14px] border border-line bg-panel p-6 md:p-10"><pre class="overflow-x-auto font-mono text-[13px] leading-relaxed text-ink/90"><code>${esc(TG)}</code></pre><figcaption class="stamp mt-6 text-mute">${UI[lang].example}</figcaption></figure>`;
  const img = (m, cls) => `<img src="${m.src}" width="${m.w}" height="${m.h}" alt="${esc(m.alt[lang])}" loading="lazy" decoding="async" class="${cls}">`;
  if (x.media[0].kind === 'phone') return `<div class="grid grid-cols-3 gap-3 md:gap-5">${x.media.map((m, i) => `<figure data-clip class="overflow-hidden rounded-[14px] border border-line bg-panel" style="transition-delay:${i * 90}ms">${img(m, 'w-full h-auto')}</figure>`).join('')}</div>`;
  const [first, ...rest] = x.media;
  return `<figure data-clip class="overflow-hidden rounded-[14px] border border-line bg-panel">${img(first, 'w-full h-auto')}</figure>
    ${rest.length ? `<div class="mt-3 grid gap-3 md:mt-5 md:grid-cols-2 md:gap-5">${rest.map((m) => `<figure data-clip class="overflow-hidden rounded-[14px] border border-line bg-panel ${m.kind === 'square' ? 'md:col-start-2 aspect-square' : ''}">${img(m, 'w-full h-full object-cover')}</figure>`).join('')}</div>` : ''}`;
}

const COLS = { 1: '', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' };
function renderCases() {
  const L = UI[lang];
  $('#cases').innerHTML = data.projects.map((x, i) => {
    const t = x[lang];
    const linkLabel = x.slug === 'fusionpalmid' ? L.paper : L.site;
    return `<article class="grid gap-10 md:grid-cols-12 md:gap-10" aria-labelledby="t-${x.slug}">
      <header class="md:col-span-4">
        <div class="md:sticky md:top-28">
          <p class="stamp text-signal" data-reveal>${String(i + 1).padStart(2, '0')} / ${String(data.projects.length).padStart(2, '0')}</p>
          <h3 id="t-${x.slug}" class="mt-4 text-[clamp(36px,4.4vw,64px)] leading-[.95] tracking-[-.035em]" data-reveal>${esc(t.title)}</h3>
          <p class="mt-5 max-w-[38ch] text-[17px] leading-snug text-ink/80" data-reveal>${esc(t.tagline)}</p>
          <p class="mt-8 flex flex-wrap gap-2" data-reveal>${x.stack.map((s) => `<span class="rounded-full border border-line px-3 py-1 font-mono text-[11px] text-mute">${esc(s)}</span>`).join('')}</p>
          <p class="mt-8 flex gap-6" data-reveal>
            <a class="stamp text-ink underline decoration-line underline-offset-8 transition-colors hover:text-signal hover:decoration-signal" href="${x.repo}" target="_blank" rel="noopener">${L.repo} ↗</a>
            ${x.link ? `<a class="stamp text-ink underline decoration-line underline-offset-8 transition-colors hover:text-signal hover:decoration-signal" href="${x.link}" target="_blank" rel="noopener">${linkLabel} ↗</a>` : ''}
          </p>
        </div>
      </header>
      <div class="md:col-span-8">
        ${media(x)}
        <dl class="mt-12 border-t border-line">
          ${[['problem', esc(t.problem)], ['constraints', esc(t.constraints)], ['decisions', `<ul class="space-y-3">${t.decisions.map((d) => `<li class="relative pl-5 before:absolute before:left-0 before:top-[.7em] before:size-1.5 before:rounded-full before:bg-signal">${esc(d)}</li>`).join('')}</ul>`]]
            .map(([k, v]) => `<div class="grid gap-3 border-b border-line py-7 md:grid-cols-[160px_1fr] md:gap-8" data-reveal><dt class="stamp pt-1 text-mute">${L[k]}</dt><dd class="text-[16px] leading-relaxed text-ink/85">${v}</dd></div>`).join('')}
        </dl>
        <div class="mt-10" data-reveal>
          <p class="stamp text-mute">${L.evidence}</p>
          <div class="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-[14px] border border-line bg-line ${COLS[Math.min(4, t.evidence.length)]}">
            ${t.evidence.map((e) => `<div class="bg-space p-5 md:p-6"><p class="text-[clamp(24px,2.6vw,38px)] leading-none tracking-tight text-signal" data-count="${esc(e.value)}">${esc(e.value)}</p><p class="mt-3 text-[13px] leading-snug text-mute">${esc(e.label)}</p></div>`).join('')}
          </div>
        </div>
      </div>
    </article>`;
  }).join('');
  bindReveals();
}

/* ---------------- reveals + count-up ---------------- */
let io;
function bindReveals() {
  io?.disconnect();
  io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); io.unobserve(e.target);
    e.target.querySelectorAll('[data-count]').forEach(countUp);
  }), { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('[data-reveal]:not(.in), [data-clip]:not(.in)').forEach((el) => io.observe(el));
}
function countUp(el) {
  const m = el.dataset.count.match(/^([~]?)(\d+(?:\.\d+)?)(.*)$/);
  if (!m || reduced) return;
  const [, pre, num, post] = m, dec = (num.split('.')[1] || '').length, o = { v: 0 };
  gsap.to(o, { v: +num, duration: 1.4, ease: 'expo.out', onUpdate: () => (el.textContent = pre + o.v.toFixed(dec) + post) });
}

/* ---------------- hero: name scramble + storyboard ---------------- */
const FROM = 'Wallace Chen', TO = 'Mariiiiiio', GLYPH = '01<>/#*+=%';
function nameAt(p) { // deterministic in p, so scrubbing backwards reverses it
  const t = (p - 0.16) / 0.16;
  if (t <= 0) return FROM;
  if (t >= 1) return TO;
  const n = Math.max(FROM.length, TO.length), out = [];
  for (let i = 0; i < n; i++) {
    const k = t * (n + 4) - i;
    out.push(k > 4 ? TO[i] ?? '' : k > 0 ? GLYPH[(i * 7 + Math.floor(p * 400)) % GLYPH.length] : FROM[i] ?? '');
  }
  return out.join('');
}

function heroFrame(p, hero) {
  const f = at(p), name = $('#name');
  name.style.top = `${f.ny * 100}svh`;
  name.style.transform = `translate(-50%,-50%) scale(${Math.max(f.ns, 0.001)})`;
  name.style.opacity = String(Math.min(1, f.ns * 3) * (0.35 + 0.65 * f.br));
  $('#name-text').textContent = nameAt(p);
  $('#sub').style.opacity = String(Math.max(0, Math.min(1, (p - 0.24) / 0.08, (0.72 - p) / 0.1)));
  const cue = $('#cue'); if (cue) cue.style.opacity = String(Math.max(0, 1 - p / 0.06));
  $('#pct').textContent = String(Math.round(p * 100)).padStart(2, '0');
  $('#brand').style.opacity = reduced ? '1' : String(Math.max(0, Math.min(1, (p - 0.72) / 0.1))); // reduced: one static frame, brand always on
  if (hero) {
    hero.setProgress(p);
    const L = hero.cameraDistance(); $('#alt').textContent = Math.round((L - 1) * 6371).toLocaleString('en');
  }
}

/* ---------------- boot ---------------- */
setLang(lang);
let hero = null;

if (reduced) {
  // Static alternative: one composed frame (whole Earth, character, name and subtitle), no scroll scrubbing.
  $('#brand').style.opacity = '1';
  $('#sub').style.opacity = '1';
  $('#cue').remove();
} else {
  const lenis = new Lenis({ lerp: 0.09 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(a.getAttribute('href') === '#top' ? 0 : a.getAttribute('href')); }));

  ScrollTrigger.create({ trigger: '#hero', start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: (s) => heroFrame(s.progress, hero) });
  heroFrame(0, null);
}

const navSolid = (on) => ['bg-space/70', 'backdrop-blur-[10px]', 'border-line'].forEach((c) => $('#nav').classList.toggle(c, on));

// Handoff: as the work section rises, the space stage fades out under its new background.
ScrollTrigger.create({
  trigger: '#work', start: 'top bottom', end: 'top 15%', scrub: true,
  onUpdate: (s) => { $('#stage').style.opacity = String(1 - s.progress); hero?.setVisible(s.progress < 1); },
});
ScrollTrigger.create({
  // On past the top of the work section, off only when scrolling back above it (onToggle also fired at the page bottom).
  trigger: '#work', start: 'top 60px',
  onEnter: () => navSolid(true), onLeaveBack: () => navSolid(false),
});

// Three.js loads after first paint so the name (the LCP element) is never blocked by WebGL.
const boot = () => import('./scene.js').then(async ({ createHero }) => {
  try { hero = await createHero($('#space'), { reduced }); } catch (e) {
    console.warn('WebGL unavailable, using the static Earth', e);
    document.documentElement.classList.add('no-webgl');
    return;
  }
  if (reduced) { hero.setProgress(0.35); heroFrame(0.35, hero); $('#name-text').textContent = FROM; }
  else heroFrame(ScrollTrigger.getAll()[0]?.progress ?? 0, hero);
});
'requestIdleCallback' in window ? requestIdleCallback(boot, { timeout: 1200 }) : setTimeout(boot, 200);

// Contact: the avatar turns round and waves (src/wave.js). Loaded only as the section approaches, long after first paint.
new IntersectionObserver(([e], io) => {
  if (!e.isIntersecting) return;
  io.disconnect();
  if (document.documentElement.classList.contains('no-webgl')) { $('#waver').remove(); return; }
  import('./wave.js').then(({ createWaver }) => createWaver($('#waver'), { reduced, trigger: $('#contact-title') }))
    .catch((err) => { console.warn('Contact avatar unavailable', err); $('#waver').remove(); });
}, { rootMargin: '0px 0px 800px 0px' }).observe($('#contact'));

if (new URLSearchParams(location.search).has('fps')) {
  const el = Object.assign(document.createElement('div'), { className: 'stamp fixed bottom-16 right-5 z-[70] rounded bg-ink px-2 py-1 text-space' });
  document.body.append(el);
  let n = 0, last = performance.now();
  (function loop(now) { n++; if (now - last >= 1000) { el.textContent = `${n} fps`; window.__fps = n; n = 0; last = now; } requestAnimationFrame(loop); })(last);
}
if (new URLSearchParams(location.search).has('debug')) window.__hero = { measure: () => hero?.measure(), frame: (p) => heroFrame(p, hero) };
