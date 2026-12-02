// Attention stats. The site itself is static assets (served before this Worker runs); only /api/* reaches this code.
//   POST /api/a      one visit's per-section reading time, from src/attention.js (no cookies, no IP, no visitor id)
//   GET  /api/stats  totals for public/stats/, behind the STATS_KEY secret (set in the Cloudflare dashboard)
// Storage: one SQLite-backed Durable Object holding daily totals per page, source, device and section.
import { DurableObject } from 'cloudflare:workers';

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS visits (day TEXT, page TEXT, src TEXT, device TEXT, n INTEGER, PRIMARY KEY (day, page, src, device))');
    sql.exec('CREATE TABLE IF NOT EXISTS dwell (day TEXT, page TEXT, src TEXT, device TEXT, section TEXT, ord INTEGER, seen INTEGER, ms INTEGER, PRIMARY KEY (day, page, src, device, section))');
  }
  add({ p, r, d, v, s }) {
    const day = new Date().toISOString().slice(0, 10), sql = this.ctx.storage.sql;
    if (v) sql.exec('INSERT INTO visits VALUES (?, ?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', day, p, r, d);
    for (const [id, ms, ord, seen] of s)
      sql.exec('INSERT INTO dwell VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET ms = ms + excluded.ms, seen = seen + excluded.seen, ord = excluded.ord', day, p, r, d, id, ord, seen, ms);
  }
  report(days) {
    const from = days ? new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10) : '', sql = this.ctx.storage.sql;
    return {
      visits: sql.exec('SELECT page, src, device, SUM(n) AS n FROM visits WHERE day >= ? GROUP BY 1, 2, 3', from).toArray(),
      dwell: sql.exec('SELECT page, src, device, section, MAX(ord) AS ord, SUM(seen) AS seen, SUM(ms) AS ms FROM dwell WHERE day >= ? GROUP BY 1, 2, 3, 4', from).toArray(),
    };
  }
}

// The beacon comes from anyone's browser: accept only the shape attention.js sends, with sane bounds.
// ponytail: no rate limit; a flood would only skew a private chart. Add Cloudflare's rate-limiting binding if that happens.
const PAGES = ['/', '/resume/'], DEVICES = ['desktop', 'mobile'];
const int = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
function clean(b) {
  if (!b || !PAGES.includes(b.p) || !DEVICES.includes(b.d) || !/^[a-z0-9.-]{1,60}$/.test(b.r) || !int(b.v, 1) || !Array.isArray(b.s) || b.s.length > 30) return null;
  const s = b.s.filter((x) => Array.isArray(x) && /^[a-z0-9-]{1,40}$/.test(x[0]) && int(x[1], 36e5) && int(x[2], 50) && int(x[3], 1));
  return s.length === b.s.length ? { p: b.p, r: b.r, d: b.d, v: b.v, s } : null;
}

async function authorised(req, key) {
  const got = new TextEncoder().encode(req.headers.get('authorization') || ''), want = new TextEncoder().encode(`Bearer ${key}`);
  return !!key && got.byteLength === want.byteLength && crypto.subtle.timingSafeEqual(got, want);
}

export default {
  async fetch(req, env) {
    const { pathname, searchParams } = new URL(req.url), stats = () => env.STATS.get(env.STATS.idFromName('all'));
    if (pathname === '/api/a' && req.method === 'POST') {
      if (+req.headers.get('content-length') > 4096) return new Response(null, { status: 413 });
      let b = null;
      try { b = clean(JSON.parse(await req.text())); } catch {}
      if (b) await stats().add(b);
      return new Response(null, { status: b ? 204 : 400 });
    }
    if (pathname === '/api/stats') {
      if (!(await authorised(req, env.STATS_KEY))) return new Response('Unauthorised', { status: 401 });
      return Response.json(await stats().report(+searchParams.get('days') || 0), { headers: { 'cache-control': 'no-store' } });
    }
    return env.ASSETS.fetch(req);
  },
};
