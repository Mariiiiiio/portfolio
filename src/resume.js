import './style.css';
import data from '../content/resume.json';
import { trackAttention } from './attention.js';

// Résumé page. (The print stylesheet in style.css still makes Cmd+P come out as a clean A4 document.)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const section = (key, inner) => `<section data-track="${key}" class="mt-14 print:mt-8"><h2 class="stamp border-b border-line pb-3 text-signal break-after-avoid print:text-black">${esc(data.labels[key])}</h2>${inner}</section>`;
const list = (items) => `<ul class="mt-4 space-y-2 text-[15px] text-ink/85">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

function render() {
  const L = data, t = L.labels;
  for (const el of document.querySelectorAll('[data-r]')) el.textContent = t[el.dataset.r] ?? L[el.dataset.r];
  document.querySelector('#body').innerHTML =
    section('experience', L.experience.map((x) => `
      <article class="grid gap-2 border-b border-line py-7 break-inside-avoid md:grid-cols-[190px_1fr] md:gap-8 print:py-4">
        <p class="font-mono text-[13px] leading-relaxed text-mute">${esc(x.dates)}<br>${esc(x.place)}</p>
        <div><h3 class="text-[19px] tracking-tight">${esc(x.role)} <span class="text-mute">· ${esc(x.org)}</span></h3>
        <ul class="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ink/85 marker:text-mute">${x.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>
      </article>`).join('')) +
    section('education', L.education.map((x) => `
      <article class="grid gap-2 border-b border-line py-6 break-inside-avoid md:grid-cols-[190px_1fr] md:gap-8 print:py-3">
        <p class="font-mono text-[13px] text-mute">${esc(x.dates)}</p>
        <div><h3 class="text-[19px] tracking-tight">${esc(x.org)}</h3><p class="mt-1 text-[15px] text-ink/85">${esc(x.degree)}</p></div>
      </article>`).join('')) +
    `<div class="grid gap-x-10 md:grid-cols-2">${section('awards', list(data.awards))}${section('certs', list(data.certs))}${section('skills', list(data.skills))}${section('languages', list(L.languages))}</div>`;
}

render();
trackAttention();
