import './style.css';
import data from '../content/resume.json';

// Résumé page: bilingual, same language setting as the portfolio (localStorage 'lang'); prints to a clean A4 PDF.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const section = (title, inner) => `<section class="mt-14 print:mt-8"><h2 class="stamp border-b border-line pb-3 text-signal break-after-avoid print:text-black">${esc(title)}</h2>${inner}</section>`;
const list = (items) => `<ul class="mt-4 space-y-2 text-[15px] text-ink/85">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

function render(lang) {
  const L = data[lang], t = L.labels;
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  localStorage.setItem('lang', lang);
  for (const el of document.querySelectorAll('[data-r]')) el.textContent = t[el.dataset.r] ?? L[el.dataset.r];
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  document.querySelector('#body').innerHTML =
    section(t.experience, L.experience.map((x) => `
      <article class="grid gap-2 border-b border-line py-7 break-inside-avoid md:grid-cols-[190px_1fr] md:gap-8 print:py-4">
        <p class="font-mono text-[13px] leading-relaxed text-mute">${esc(x.dates)}<br>${esc(x.place)}</p>
        <div><h3 class="text-[19px] tracking-tight">${esc(x.role)} <span class="text-mute">· ${esc(x.org)}</span></h3>
        <ul class="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ink/85 marker:text-mute">${x.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>
      </article>`).join('')) +
    section(t.education, L.education.map((x) => `
      <article class="grid gap-2 border-b border-line py-6 break-inside-avoid md:grid-cols-[190px_1fr] md:gap-8 print:py-3">
        <p class="font-mono text-[13px] text-mute">${esc(x.dates)}</p>
        <div><h3 class="text-[19px] tracking-tight">${esc(x.org)}</h3><p class="mt-1 text-[15px] text-ink/85">${esc(x.degree)}</p></div>
      </article>`).join('')) +
    `<div class="grid gap-x-10 md:grid-cols-2">${section(t.awards, list(data.awards))}${section(t.certs, list(data.certs))}${section(t.skills, list(data.skills))}${section(t.languages, list(L.languages))}</div>`;
}

document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => render(b.dataset.lang)));
document.querySelector('#print').addEventListener('click', () => window.print());
render(localStorage.getItem('lang') === 'zh' ? 'zh' : 'en');
