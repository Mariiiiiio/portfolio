// Builds report/index.html from verify.mjs results. The storyboard sketch is the same drawing as review/index.html.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function sketch(s) {
  const W = 320, H = 180, R = s.ed / 100 * H / 2, top = s.et * H, ch = s.ch / 100 * H, g = Math.round(s.br * 255);
  const stars = Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * i * 37 + i * 71) % W}" cy="${(i * i * 13 + i * 29) % H}" r="${i % 5 ? 0.6 : 1}" fill="#fff" opacity="${0.25 + 0.6 * (1 - s.br)}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Storyboard ${s.f}"><rect width="${W}" height="${H}" fill="#05060a"/>
  <defs><radialGradient id="e${s.f}" cx=".4" cy=".3"><stop offset="0" stop-color="#4b8fd6"/><stop offset=".75" stop-color="#173a66"/><stop offset="1" stop-color="#6fe2ff"/></radialGradient></defs>${stars}
  ${s.ns > 0 ? `<text x="${W / 2}" y="${s.ny * H}" dominant-baseline="middle" text-anchor="middle" fill="rgb(${g},${g},${g})" font-family="Geist, sans-serif" font-size="${30 * s.ns}" letter-spacing="-1">${s.p < 0.24 ? 'Wallace Chen' : 'Mariiiiiio'}</text>` : ''}
  <circle cx="${W / 2}" cy="${top + R}" r="${R}" fill="url(#e${s.f})" opacity="${s.br}"/>
  <rect x="${W / 2 - ch * 0.2}" y="${top - ch}" width="${ch * 0.4}" height="${ch}" rx="${ch * 0.18}" fill="#e8ecf2" opacity="${s.br}"/>
  <rect width="${W}" height="${H}" fill="#000" opacity="${(1 - s.br) * 0.45}"/></svg>`;
}

const pct = (got, want) => (want ? `${got >= want ? '+' : ''}${(((got - want) / want) * 100).toFixed(1)}%` : '—');
const LENS = [
  ['1-back.png', 'Back (how the site shows it most)'], ['2-front.png', 'Front'], ['3-three-quarter.png', '¾ front'],
  ['4-side.png', 'Side'], ['5-face.png', 'Face close-up'], ['6-site-hero.png', 'In the site, text hidden'],
];
// Every Mario-identifying feature and what the character has instead. Checked against src/character.js.
const NOT_MARIO = [
  ['Red cap, short brim, round dome', 'Navy bucket hat with an all-round brim, an antenna and chips'],
  ['Round badge with a letter', 'Nothing on the hat; the only lettering is the "DELICIOUS" print on the hoodie front'],
  ['Red shirt + blue denim overalls, straps and back pocket', 'Charcoal hoodie and black cargo pants; the big tech pack covers the back'],
  ['Two yellow buttons', 'None'],
  ['Red + blue pairing', 'Black, navy and grey with cyan; red, blue, pink and orange appear only as thin cables and LEDs'],
  ['White puffy four-finger gloves', 'White gloves with black straps (kept from the design sheet; shared with Mario on their own)'],
  ['Brown round shoes', 'White Nike Air Force 1 lows'],
  ['Mustache, big nose, sideburns', 'The owner\'s own face: sunglasses with a HUD lens, no mustache; dark hair shows under the hat'],
  ['Signature poses (fist up, jump)', 'A slow walk away from the viewer; an occasional 55° look back'],
];
const RECOG = [
  ['剛剛看到的是什麼？', 'What did you just see?'],
  ['它讓你想到哪個角色、品牌、遊戲或電影？', 'Does it remind you of any character, brand, game or film? Which one?'],
  ['說出一個你記得的特徵。', 'Name one detail you remember.'],
  ['（給他看 6-site-hero.png）這個角色在做什麼？', '(Show 6-site-hero.png) What is the character doing?'],
];
const QUESTIONS = [
  'Without looking again: what is this person\'s name, or what do they go by?',
  'In one sentence, what kind of work do they do?',
  'Name one project you remember. What did it do?',
  'What was the first thing your eyes went to?',
  'Did anything feel confusing, slow or distracting? What?',
  'If you were hiring, would you scroll further or close the tab? Why?',
];

export function renderReport(R) {
  const L = R.lighthouse;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Acceptance report · Portfolio</title>
<style>
:root{--bg:#090909;--card:#111114;--line:#26262a;--ink:#f7f9fa;--mute:#8b8c90;--sig:#6fe2ff;--bad:#ff6b6b}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,sans-serif}
main{max-width:1240px;margin:0 auto;padding:56px 24px 120px}
h1{font-size:44px;letter-spacing:-.03em;margin:0 0 8px;font-weight:500} h2{font-size:28px;letter-spacing:-.02em;margin:72px 0 16px;font-weight:500}
.mono{font:12px ui-monospace,monospace;letter-spacing:.06em} .mute{color:var(--mute)} code{font:12px ui-monospace,monospace}
table{width:100%;border-collapse:collapse;font-size:13px} th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mute);font:500 11px ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase}
.pass{color:var(--sig)} .fail{color:var(--bad)}
.pair{display:grid;grid-template-columns:1fr 1.6fr;gap:12px;align-items:start;margin-bottom:20px}
.pair svg,.pair img,.shot{width:100%;border-radius:10px;border:1px solid var(--line);display:block}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 24px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.big{font-size:34px;letter-spacing:-.02em} a{color:var(--sig)}
</style></head><body><main>
<p class="mono" style="color:var(--sig)">ACCEPTANCE REPORT · ${esc(R.date.slice(0, 16).replace('T', ' '))} UTC</p>
<h1>Portfolio, local build</h1>
<p class="mute">Generated by <code>npm run verify</code> against <code>${esc(R.base)}</code> (production build via <code>vite preview</code>). GPU: <code>${esc(R.gpu)}</code>.</p>

<h2>Gates</h2>
<div class="card"><table><tbody>${R.gates.map((g) => `<tr><td class="${g.pass ? 'pass' : 'fail'} mono">${g.pass ? 'PASS' : 'FAIL'}</td><td>${esc(g.name)}</td></tr>`).join('')}</tbody></table></div>

<h2>Lighthouse · mobile</h2>
<p class="mute">Default mobile config: emulated Moto G Power, simulated slow 4G and 4× CPU slowdown. Median of 3 runs by LCP (runs: ${L.allLcp.join(' / ')} ms). <a href="lighthouse.html">Full Lighthouse report</a></p>
<div class="grid">
  <div class="card"><p class="mono mute">LCP</p><p class="big ${L.lcp < 2500 ? 'pass' : 'fail'}">${(L.lcp / 1000).toFixed(2)} s</p><p class="mute">target &lt; 2.5 s</p></div>
  <div class="card"><p class="mono mute">CLS</p><p class="big ${L.cls < 0.1 ? 'pass' : 'fail'}">${L.cls.toFixed(3)}</p><p class="mute">target &lt; 0.1</p></div>
  <div class="card"><p class="mono mute">FCP · TBT</p><p class="big">${(L.fcp / 1000).toFixed(2)} s · ${Math.round(L.tbt)} ms</p></div>
  <div class="card"><p class="mono mute">Scores</p><p class="big">${Object.values(L.scores).join(' · ')}</p><p class="mute">${Object.keys(L.scores).join(' · ')}</p></div>
</div>

<h2>3D hero frame rate</h2>
<p class="mute">Measured with requestAnimationFrame while scrolling the hero for about 5 s, in headless Chromium on this Mac's GPU (Metal). It is not a real phone: the mobile row only changes the viewport and pixel ratio. A real mid-range phone needs its own check.</p>
<div class="grid">
${Object.entries(R.fps).map(([k, v]) => `<div class="card"><p class="mono mute">${k.toUpperCase()}</p><p class="big">${v.avg.toFixed(0)} fps</p><p class="mute">p95 frame ${v.p95ms.toFixed(1)} ms · ${v.frames} frames</p><img class="shot" src="fps-${k}.png" alt="${k} screenshot during the fps run, with the fps counter"></div>`).join('')}
</div>

<h2>Storyboard vs build</h2>
<p class="mute">Left: the storyboard you approved, with the name moved up (F2–F4 first, then F0–F1 after the character redesign) so it clears the character's head. Right: the build at the same scroll position. Sizes are measured in the page: the character's projected bounding box, Earth's projected silhouette from 4,000 sampled surface points, and the name's computed CSS scale.</p>
<div class="card" style="margin-bottom:24px"><table><thead><tr><th>Frame</th><th>Scroll</th><th>Character vh</th><th>Earth Ø vh</th><th>Earth top</th><th>Name scale</th></tr></thead><tbody>
${R.frames.map((f) => `<tr><td class="mono">${f.f}</td><td class="mono">${Math.round(f.p * 100)}%</td>
<td>${f.ch} → <b>${f.got.ch.toFixed(1)}</b> <span class="mute">${pct(f.got.ch, f.ch)}</span></td>
<td>${f.ed} → <b>${f.got.ed.toFixed(1)}</b> <span class="mute">${pct(f.got.ed, f.ed)}</span></td>
<td>${f.et} → <b>${f.got.et.toFixed(3)}</b></td>
<td>${f.ns} → <b>${f.got.ns.toFixed(2)}</b> <span class="mute">${pct(f.got.ns, f.ns)}</span></td></tr>`).join('')}
</tbody></table></div>
${R.frames.map((f) => `<div class="pair">${sketch(f)}<img src="frames/${f.f}.png" alt="Build at ${f.f}, ${Math.round(f.p * 100)}% scroll"></div>`).join('')}
<h2>Character · originality and motion</h2>
<p class="mute">The owner's avatar as a rigged model (<code>src/avatar.js</code>): TRELLIS.2 mesh from the A-pose render, the front and back renders projected onto its texture (<code>review/bake.html</code>), Mixamo skeleton with walk and idle clips, meshopt GLB + WebP textures. It walks away from the viewer over the Earth. Renders for the Google Lens check are in <code>report/lens/</code>.</p>
<div class="grid" style="grid-template-columns:repeat(6,1fr)">${LENS.map(([f, t]) => `<figure style="margin:0"><img class="shot" src="lens/${f}" alt="${esc(t)}"><figcaption class="mute" style="font-size:12px;margin-top:6px">${esc(f)} · ${esc(t)}</figcaption></figure>`).join('')}</div>
<div class="card" style="margin-top:16px"><p class="mono mute">Feature breakdown</p><table><thead><tr><th>Mario feature</th><th>In this character</th></tr></thead><tbody>${NOT_MARIO.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div>
<div class="card" style="margin-top:12px"><p class="mono mute">Foot lock · ${R.walk.cadence.toFixed(2)} steps/s · Earth turns once every ${R.walk.revSec.toFixed(0)} s at cs = 1</p>
<table><thead><tr><th>Frame</th><th>Planted-foot drift on the Earth</th></tr></thead><tbody>${R.walk.frames.map((f) => `<tr><td class="mono">${f.f}</td><td class="${f.slipPx < 1 ? 'pass' : 'fail'}">${f.slipPx.toFixed(3)} px</td></tr>`).join('')}</tbody></table>
<p class="mute">Computed in Node with the real model and the same step function the site runs, at each frame's character scale: sliding of the planted toe along the surface (heel-to-toe roll excluded). Pixels are on a 900px-tall screen.</p></div>

<h2>Google Lens check · you run this</h2>
<div class="card"><p class="mute">Upload each image in <code>report/lens/</code> to <a href="https://lens.google.com/">Google Lens</a> and read the visual matches. Uploading sends the image to Google, so this is your call to make.</p>
<p>It <b class="pass">passes</b> if no match is Mario, Nintendo or another existing character. It <b class="fail">fails</b> if one is. Then note which feature it matched on and send that back for a redesign.</p>
<table><thead><tr><th>Image</th><th>Top visual matches</th><th>Mario / Nintendo / existing character?</th></tr></thead><tbody>${LENS.map(([f]) => `<tr><td class="mono">${f}</td><td></td><td></td></tr>`).join('')}</tbody></table></div>

<h2>Recognition test · 5 strangers</h2>
<div class="card"><p class="mute">Use people who haven't seen the site. Show <code>1-back.png</code> only. <b>Don't show the site</b>: the name "Mariiiiiio" in large type would plant the answer. Show the image for 5 seconds, hide it, then ask the questions below in order. Write every answer down word for word, and don't hint at anything.</p>
<ol>${RECOG.map(([zh, en]) => `<li style="margin:8px 0">${esc(zh)}<br><span class="mute">${esc(en)}</span></li>`).join('')}</ol>
<p>It <b class="pass">passes</b> if none of the 5 names Mario, Nintendo or any specific existing character in question 1 or 2. If someone does, their answer to question 3 shows which feature triggered it.</p>
<table><thead><tr><th>#</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th></tr></thead><tbody>${[1, 2, 3, 4, 5].map((i) => `<tr><td>${i}</td><td></td><td></td><td></td><td></td></tr>`).join('')}</tbody></table></div>

<h2>Handoff into the work section</h2>
<div class="grid">${[1, 2, 3].map((i) => `<img class="shot" src="frames/handoff-${i}.png" alt="Handoff step ${i}">`).join('')}</div>

<h2>Reduced motion</h2>
<p class="mute">With <code>prefers-reduced-motion: reduce</code>, the hero is one static screen showing the whole Earth, character, name and subtitle. There is no smooth scroll and no scrubbing, and every section is visible without reveal animations.
Measured: hero ${R.reduced.heroHeight}px against a ${R.reduced.viewport}px viewport · Lenis ${R.reduced.lenis ? 'on' : 'off'} · ${R.reduced.hiddenReveals} hidden elements.</p>
<img class="shot" src="reduced.png" alt="Reduced-motion static hero">

<h2>axe-core</h2>
${[['English', R.axe], ['中文', R.axeZh]].map(([n, v]) => `<div class="card" style="margin-bottom:12px"><p class="mono mute">${n} · ${v.length} violation(s)</p>${v.length ? `<table><tbody>${v.map((x) => `<tr><td class="mono ${['critical', 'serious'].includes(x.impact) ? 'fail' : ''}">${esc(x.impact)}</td><td><code>${esc(x.id)}</code></td><td>${esc(x.help)}</td><td>${x.nodes} node(s)</td></tr>`).join('')}</tbody></table>` : '<p class="pass">None.</p>'}</div>`).join('')}

<h2>5-second test · questions for 3–5 people</h2>
<div class="card"><p class="mute">Show the homepage for 5 seconds without scrolling, hide it, then ask. Next, let them scroll freely for 60 seconds and ask again. Write their answers down word for word, and don't explain anything in between.</p>
<ol>${QUESTIONS.map((q) => `<li style="margin:8px 0">${esc(q)}</li>`).join('')}</ol>
<p class="mute">It is working if most people get the name in question 1 and something close to "builds AI tools and apps" in question 2, and nobody mentions the 3D as slow in question 5.</p></div>
</main></body></html>`;
}
