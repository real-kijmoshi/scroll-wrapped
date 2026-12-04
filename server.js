#!/usr/bin/env node
// Scroll Wrapped: serwer bez zależności (Node 18+).
//  - serwuje frontend z ./public
//  - POST /api/oembed  -> proxy + cache do publicznego oEmbed TikToka (autor, opis, miniatura)
//  - POST /api/compare -> anonimowe porównanie z innymi użytkownikami (tylko liczby)
//  - POST /api/share   -> zapisuje kartę podsumowania, zwraca link /w/:id
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT) || 3000;
const PUB = path.join(__dirname, 'public');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const OEMBED = process.env.OEMBED_BASE || 'https://www.tiktok.com/oembed';
const MIN_COMPARE = Number(process.env.MIN_COMPARE ?? 20);
const MAX_CONC = Number(process.env.OEMBED_CONCURRENCY) || 8;
// RODO: dane administratora do polityki prywatności i okresy przechowywania
const CONTROLLER_NAME = process.env.CONTROLLER_NAME || '';
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || '';
const COMPARE_RETENTION_DAYS = Number(process.env.COMPARE_RETENTION_DAYS) || 400;
const SHARE_RETENTION_DAYS = Number(process.env.SHARE_RETENTION_DAYS) || 365;
fs.mkdirSync(path.join(DATA, 'shares'), { recursive: true });

/* ---------- trwały zapis JSON (atomowo, z opóźnieniem) ---------- */
const loadJSON = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const timers = {};
function saveLater(file, getData) {
  clearTimeout(timers[file]);
  timers[file] = setTimeout(async () => {
    const tmp = file + '.tmp';
    try { await fsp.writeFile(tmp, JSON.stringify(getData())); await fsp.rename(tmp, file); }
    catch (e) { console.error('save failed', file, e.message); }
  }, 1500);
}

/* ---------- limity per IP ---------- */
const buckets = new Map();
function allow(ip, kind, cost, max) {
  const k = kind + ip, now = Date.now();
  let b = buckets.get(k);
  if (!b || b.reset < now) { b = { n: 0, reset: now + 3600e3 }; buckets.set(k, b); }
  if (b.n + cost > max) return false;
  b.n += cost; return true;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k); }, 600e3).unref();

/* ---------- oEmbed: cache + kolejka ---------- */
const CACHE_F = path.join(DATA, 'oembed-cache.json');
const CACHE_MAX = 200000;
const cache = new Map(Object.entries(loadJSON(CACHE_F, {})));
function cacheGet(id) {
  const e = cache.get(id);
  if (!e) return undefined;
  if (e.m === null && Date.now() - e.t > 864e5) return undefined; // porażki ponawiamy po dobie
  return e.m;
}
function cacheSet(id, m) {
  cache.delete(id); cache.set(id, { m, t: Date.now() });
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  saveLater(CACHE_F, () => Object.fromEntries(cache));
}
let active = 0; const queue = [];
const limit = fn => new Promise((res, rej) => {
  const run = () => { active++; fn().then(res, rej).finally(() => { active--; if (queue.length) queue.shift()(); }); };
  active < MAX_CONC ? run() : queue.push(run);
});
const SAFE_LINK = /^https:\/\/(www\.|m\.|vm\.)?tiktok(v)?\.com\/[\w@.\-/]+\/?$/;
const FORMATS = [
  (id, link) => (link && SAFE_LINK.test(link) ? link : null),
  id => `https://www.tiktok.com/@/video/${id}`,
  id => `https://www.tiktok.com/video/${id}`,
];
let goodFmt = null;
async function oembedOnce(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(`${OEMBED}?url=${encodeURIComponent(url)}`, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; ScrollWrapped/1.0)', accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (r && r.status === 429) { await new Promise(s => setTimeout(s, 1500 * (attempt + 1))); continue; }
    if (!r || !r.ok) return null;
    const j = await r.json().catch(() => null);
    if (!j) return null;
    const u = j.author_unique_id || (String(j.author_url || '').match(/@([^/?]+)/) || [])[1];
    if (!u) return null;
    return {
      u: String(u).slice(0, 64), n: String(j.author_name || u).slice(0, 80),
      t: String(j.title || '').slice(0, 400), th: /^https:\/\//.test(j.thumbnail_url || '') ? j.thumbnail_url : '',
    };
  }
  return null;
}
async function resolveVideo(id, link) {
  const hit = cacheGet(id);
  if (hit !== undefined) return hit;
  const m = await limit(async () => {
    if (goodFmt !== null) { const u = FORMATS[goodFmt](id, link); if (u) { const r = await oembedOnce(u); if (r) return r; } }
    for (let i = 0; i < FORMATS.length; i++) {
      if (i === goodFmt) continue;
      const u = FORMATS[i](id, link); if (!u) continue;
      const r = await oembedOnce(u); if (r) { goodFmt = i; return r; }
    }
    return null;
  });
  cacheSet(id, m);
  return m;
}

/* ---------- porównania ---------- */
const SUB_F = path.join(DATA, 'submissions.json');
const subs = loadJSON(SUB_F, {}); // `${tokenHash}:${year}` -> rekord
const METRICS = ['watch', 'likes', 'comments', 'searches', 'streak', 'night', 'activeDays'];
const num = (v, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0; };
const str = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
function compare(body) {
  const token = str(body.token, 64), year = Number(body.year);
  if (token.length < 16 || !(year >= 2016 && year <= 2100)) throw new Error('bad input');
  const m = body.metrics || {};
  const platform = body.platform === 'instagram' ? 'instagram' : 'tiktok';
  const rec = {
    year, platform, t: Date.now(),
    m: { watch: num(m.watch, 1e6), likes: num(m.likes, 1e6), comments: num(m.comments, 1e6), searches: num(m.searches, 1e6),
         streak: num(m.streak, 366), night: num(m.night, 1), activeDays: num(m.activeDays, 366) },
    peakHour: Math.round(num(m.peakHour, 23)),
    topic: str(body.topic, 20),
    creators: (Array.isArray(body.creators) ? body.creators : []).slice(0, 5).map(c => str(c, 64).toLowerCase()).filter(Boolean),
  };
  const key = sha(token).slice(0, 32) + ':' + year + (platform === 'tiktok' ? '' : ':' + platform);
  const others = Object.entries(subs).filter(([k, r]) => k !== key && r.year === year && (r.platform || 'tiktok') === platform).map(([, r]) => r);
  subs[key] = rec;
  saveLater(SUB_F, () => subs);
  const n = others.length;
  if (n < Math.max(1, MIN_COMPARE)) return { n, enough: false };
  const pct = {};
  for (const k of METRICS) {
    const mine = rec.m[k]; let below = 0, eq = 0;
    for (const o of others) { const v = o.m[k]; if (v < mine) below++; else if (v === mine) eq++; }
    pct[k] = Math.round((below + eq / 2) / n * 100);
  }
  const share = f => Math.round(others.filter(f).length / n * 100);
  return {
    n, enough: true, pct,
    peakHourShare: share(o => o.peakHour === rec.peakHour),
    topicShare: rec.topic ? share(o => o.topic === rec.topic) : null,
    creatorFans: rec.creators.map(u => ({ u, n: others.filter(o => o.creators.includes(u)).length })).filter(c => c.n > 0),
    medianWatch: [...others.map(o => o.m.watch)].sort((a, b) => a - b)[Math.floor(n / 2)],
  };
}

/* ---------- udostępnianie ---------- */
const SHARE_ID = /^[A-Za-z0-9_-]{8,12}$/;
function cleanShare(b) {
  return {
    year: str(b.year, 4), platform: ['instagram', 'both'].includes(b.platform) ? b.platform : 'tiktok', // nazwa konta celowo nie jest zapisywana
    watch: num(b.watch, 1e7), hours: num(b.hours, 1e5), likes: num(b.likes, 1e7), peakHour: Math.round(num(b.peakHour, 23)),
    streak: num(b.streak, 366), topCreator: str(b.topCreator, 64), creators: (Array.isArray(b.creators) ? b.creators : []).slice(0, 5).map(c => str(c, 64)),
    topic: b.topic ? { e: str(b.topic.e, 8), l: str(b.topic.l, 30), pct: num(b.topic.pct, 1) } : null,
    persona: { emoji: str(b.persona?.emoji, 8), name: str(b.persona?.name, 40), desc: str(b.persona?.desc, 120) },
    beat: b.beat ? num(b.beat, 100) : null, t: Date.now(),
  };
}
const sha = x => crypto.createHash('sha256').update(String(x)).digest('hex');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('pl-PL');
function sharePage(id, s) {
  const title = `Mój rok: ${fmt(s.watch)} filmów ${({instagram:'na Instagramie', both:'na TikToku i Instagramie'})[s.platform] || 'na TikToku'} w ${s.year}`;
  const desc = `${s.persona.emoji} ${s.persona.name} · ~${fmt(s.hours)} h scrollowania${s.topCreator ? ' · nr 1: @' + s.topCreator : ''}`;
  const rows = [['Obejrzane filmy', fmt(s.watch)], ['Czas', `~${fmt(s.hours)} h`], ['Polubienia', fmt(s.likes)],
    ['Złota godzina', String(s.peakHour).padStart(2, '0') + ':00'], ['Najdłuższa seria', `${fmt(s.streak)} dni`]];
  if (s.topic) rows.push(['Temat roku', `${s.topic.e} ${s.topic.l}`]);
  return `<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">
<meta property="og:image" content="/og.png"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/fonts.css">
<style>
*{box-sizing:border-box;margin:0;padding:0}body{min-height:100vh;background:#2b3bff;color:#fff;font-family:"Bricolage Grotesque","Arial Black",sans-serif;display:flex;justify-content:center;padding:28px 18px 60px}
.w{width:100%;max-width:520px}.k{font-size:13px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
h1{font-size:clamp(80px,26vw,150px);letter-spacing:-.06em;line-height:.8;margin:28px 0 10px;color:#d4ff3a}
.u{font-family:"Instrument Serif",Georgia,serif;font-style:italic;font-size:40px;line-height:1;margin-bottom:24px;overflow-wrap:anywhere}.u small{display:block;font-family:"Bricolage Grotesque",sans-serif;font-style:normal;font-size:16px;font-weight:600;opacity:.75;margin-top:8px}
.p{border:3px solid #fff;border-radius:22px;overflow:hidden}.r{display:flex;justify-content:space-between;gap:12px;padding:13px 16px;border-bottom:2px solid #fff;font-weight:800;font-size:18px}
.r:last-child{border:0}.r span:first-child{opacity:.7;font-weight:600}
.c{margin-top:26px;background:#d4ff3a;color:#0a0a0a;border:3px solid #0a0a0a;border-radius:24px;padding:20px;box-shadow:9px 9px 0 #0a0a0a;transform:rotate(-2deg)}
.c b{display:block;font-size:44px;letter-spacing:-.04em;line-height:.95;margin:6px 0}
.cr{margin-top:28px}.cr div{display:flex;gap:12px;align-items:baseline;border-bottom:2px solid rgba(255,255,255,.5);padding:7px 0;font-weight:800;font-size:20px}
.cr i{font-style:normal;width:26px;color:#d4ff3a}
.beat{margin-top:22px;font-size:22px;font-weight:800}.beat em{font-family:"Instrument Serif",serif;font-weight:400;color:#d4ff3a;font-size:1.3em}
a.b{display:inline-block;margin-top:34px;background:#fff;color:#0a0a0a;padding:15px 24px;border-radius:999px;font-weight:800;text-decoration:none}
.f{margin-top:18px;font-size:12px;opacity:.6}
</style></head><body><div class="w">
<div class="k">Scroll Wrapped ✦ ${esc(s.year)}</div>
<h1>${fmt(s.watch)}</h1>
<div class="u">${s.username ? '@' + esc(s.username) : (({instagram:'mój rok na Instagramie', both:'mój rok na TikToku i Instagramie'})[s.platform] || 'mój rok na TikToku')}<small>obejrzanych filmów w ${esc(s.year)}</small></div>
<div class="p">${rows.map(([k, v]) => `<div class="r"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>
${s.beat != null ? `<div class="beat">Ogląda więcej niż <em>${s.beat}%</em> osób, które sprawdziły swój rok.</div>` : ''}
${s.creators.length ? `<div class="cr"><div class="k" style="border:0">Top twórcy</div>${s.creators.map((c, i) => `<div><i>${i + 1}</i>@${esc(c)}</div>`).join('')}</div>` : ''}
<div class="c"><span class="k">Typ scrollera</span><b>${esc(s.persona.emoji)} ${esc(s.persona.name)}</b>${esc(s.persona.desc)}</div>
<a class="b" href="/">Sprawdź swój rok →</a>
<p class="f">Nieoficjalny projekt fanowski. Niezwiązany z TikTok ani ByteDance.</p>
</div></body></html>`;
}

/* ---------- HTTP ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
const SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'content-security-policy': CSP, 'permissions-policy': 'camera=(), microphone=(), geolocation=()' };
function send(res, code, body, type = 'application/json') {
  const buf = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(code, { 'content-type': type, 'content-length': buf.length, ...SEC });
  res.end(buf);
}
function readBody(req, max) {
  return new Promise((res, rej) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > max) { rej(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { res(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { rej(Object.assign(new Error('bad json'), { code: 400 })); } });
    req.on('error', rej);
  });
}
/* ---------- anonimowe statystyki dla panelu administratora ----------
   Zapisujemy wyłącznie zagregowane liczniki dzienne. Unikalnych odwiedzających liczymy
   jak Plausible: skrót z (losowa sól dnia + IP + przeglądarka), trzymany tylko w pamięci;
   sól i zbiór skrótów są wyrzucane o północy, więc nie da się nikogo rozpoznać ani śledzić. */
const STATS_F = path.join(DATA, 'stats.json');
const stats = loadJSON(STATS_F, { days: {} });
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
// wersja = numer z package.json + skrót plików frontendu; zmienia się przy każdej zmianie kodu,
// więc przeglądarki i CDN-y zawsze pobierają świeże JS/CSS (?v=...)
const VERSION = (() => {
  const h = crypto.createHash('sha256');
  for (const dir of ['js', 'css']) for (const f of fs.readdirSync(path.join(PUB, dir)).sort()) h.update(f).update(fs.readFileSync(path.join(PUB, dir, f)));
  let v = '0'; try { v = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version; } catch {}
  return v + '-' + h.digest('hex').slice(0, 7);
})();
const today = () => new Date().toISOString().slice(0, 10);
let saltDay = '', salt = '', seen = new Set();
function day() {
  const d = today();
  if (d !== saltDay) { saltDay = d; salt = crypto.randomBytes(16).toString('hex'); seen = new Set(); }
  return (stats.days[d] ||= { views: 0, visitors: 0, mobile: 0, desktop: 0, refs: {}, starts: 0, tiktok: 0, instagram: 0, enrich: 0, compare: 0, sampleSum: 0, oembed: 0, compareSaved: 0, shares: 0, shareViews: 0, forgets: 0 });
}
function bump(field, n = 1) { const d = day(); d[field] = (d[field] || 0) + n; saveLater(STATS_F, () => stats); }
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|curl|wget|python|headless/i;
function countVisit(req, host) {
  const ua = String(req.headers['user-agent'] || '');
  if (!ua || BOT.test(ua)) return;
  const d = day(); d.views++;
  const h = crypto.createHash('sha256').update(salt + ipOf(req) + ua).digest('base64').slice(0, 16);
  if (!seen.has(h)) {
    seen.add(h); d.visitors++;
    d[/Mobi|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop']++;
    let ref = ''; try { ref = new URL(String(req.headers.referer || '')).hostname.replace(/^www\./, ''); } catch {}
    if (ref && ref !== host && Object.keys(d.refs).length < 200) d.refs[ref] = (d.refs[ref] || 0) + 1;
  }
  saveLater(STATS_F, () => stats);
}
// porównanie haseł w stałym czasie
const pwOk = given => ADMIN_PASSWORD && given && crypto.timingSafeEqual(crypto.createHash('sha256').update(String(given)).digest(), crypto.createHash('sha256').update(ADMIN_PASSWORD).digest());
async function adminData() {
  const dir = path.join(DATA, 'shares'), list = [];
  for (const f of await fsp.readdir(dir).catch(() => [])) {
    const r = loadJSON(path.join(dir, f), null);
    if (r) list.push({ id: f.replace(/\.json$/, ''), t: r.t, platform: r.platform, year: r.year, watch: r.watch, persona: r.persona?.name || '', creator: r.topCreator || '' });
  }
  list.sort((a, b) => b.t - a.t);
  const days = Object.keys(stats.days).sort().slice(-365).map(k => ({ date: k, ...stats.days[k] }));
  return { days, storage: { videosCached: cache.size, compareEntries: Object.keys(subs).length, shares: list.length }, recentShares: list.slice(0, 50) };
}

const ipOf = req => (process.env.TRUST_PROXY ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '') || req.socket.remoteAddress || '?';

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = ipOf(req);
  try {
    if (req.method === 'POST' && url.pathname === '/api/oembed') {
      const body = await readBody(req, 64e3);
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, 60)
        .map(x => ({ id: String(x?.id || ''), link: String(x?.link || '') })).filter(x => /^\d{6,25}$/.test(x.id));
      const uncached = items.filter(x => cacheGet(x.id) === undefined).length;
      if (!allow(ip, 'oe', uncached, 25000)) return send(res, 429, { error: 'Za dużo zapytań, spróbuj za godzinę.' });
      const out = {};
      await Promise.all(items.map(async x => { out[x.id] = await resolveVideo(x.id, x.link); }));
      if (uncached) bump('oembed', uncached);
      return send(res, 200, { results: out });
    }
    if (req.method === 'POST' && url.pathname === '/api/compare') {
      if (!allow(ip, 'cmp', 1, 60)) return send(res, 429, { error: 'Za dużo zapytań.' });
      const result = compare(await readBody(req, 8e3)); bump('compareSaved');
      return send(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/share') {
      if (!allow(ip, 'sh', 1, 30)) return send(res, 429, { error: 'Za dużo zapytań.' });
      const s = cleanShare(await readBody(req, 8e3));
      const id = crypto.randomBytes(7).toString('base64url');
      const deleteKey = crypto.randomBytes(18).toString('base64url');   // zostaje tylko w przeglądarce autora
      s.delHash = sha(deleteKey);
      await fsp.writeFile(path.join(DATA, 'shares', id + '.json'), JSON.stringify(s));
      bump('shares');
      return send(res, 200, { id, url: `/w/${id}`, deleteKey });
    }
    // RODO art. 17: usunięcie wszystkiego, co ta przeglądarka zostawiła na serwerze
    if (req.method === 'POST' && url.pathname === '/api/forget') {
      if (!allow(ip, 'fg', 1, 30)) return send(res, 429, { error: 'Za dużo zapytań.' });
      const body = await readBody(req, 16e3);
      let compare = 0, shares = 0;
      const token = str(body.token, 64);
      if (token.length >= 16) {
        const prefix = sha(token).slice(0, 32) + ':';
        for (const k of Object.keys(subs)) if (k.startsWith(prefix)) { delete subs[k]; compare++; }
        if (compare) saveLater(SUB_F, () => subs);
      }
      for (const x of (Array.isArray(body.shares) ? body.shares : []).slice(0, 200)) {
        const id = String(x?.id || ''), key = String(x?.key || '');
        if (!SHARE_ID.test(id) || !key) continue;
        const f = path.join(DATA, 'shares', id + '.json'), rec = loadJSON(f, null);
        if (rec && rec.delHash && rec.delHash === sha(key)) { await fsp.unlink(f).catch(() => {}); shares++; }
      }
      bump('forgets');
      return send(res, 200, { ok: true, compare, shares });
    }
    if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, { ok: true, version: VERSION, cached: cache.size, cachedResolved: [...cache.values()].filter(e => e.m).length, submissions: Object.keys(subs).length });
    if (req.method === 'GET' && url.pathname.startsWith('/w/')) {
      const id = url.pathname.slice(3);
      if (!SHARE_ID.test(id)) return send(res, 404, 'Nie ma takiej strony', 'text/plain; charset=utf-8');
      const s = loadJSON(path.join(DATA, 'shares', id + '.json'), null);
      if (!s) return send(res, 404, 'Nie ma takiej strony', 'text/plain; charset=utf-8');
      if (!BOT.test(String(req.headers['user-agent'] || ''))) bump('shareViews');
      return send(res, 200, sharePage(id, s), TYPES['.html']);
    }
    // anonimowe zdarzenie „start”: platforma i wybrane opcje, bez żadnych identyfikatorów
    if (req.method === 'POST' && url.pathname === '/api/event') {
      if (!allow(ip, 'ev', 1, 60)) return send(res, 204, '');
      const b = await readBody(req, 2e3);
      if (b.type === 'start') {
        bump('starts'); bump(b.platform === 'instagram' ? 'instagram' : 'tiktok');
        if (b.enrich) { bump('enrich'); bump('sampleSum', Math.min(20000, Math.max(0, Number(b.sample) || 0))); }
        if (b.compare) bump('compare');
      }
      return send(res, 204, '');
    }
    /* ---------- panel administratora (działa tylko z ustawionym ADMIN_PASSWORD) ---------- */
    if (url.pathname === '/admin' || url.pathname === '/admin.html') {
      if (!ADMIN_PASSWORD) return send(res, 404, 'not found', 'text/plain');
      const html = await fsp.readFile(path.join(__dirname, 'admin', 'admin.html'));
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...SEC });
      return res.end(html);
    }
    if (req.method === 'POST' && url.pathname.startsWith('/api/admin/')) {
      if (!ADMIN_PASSWORD) return send(res, 404, { error: 'not found' });
      const pw = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!pwOk(pw)) {
        if (!allow(ip, 'adm', 1, 10)) return send(res, 429, { error: 'Za dużo nieudanych prób. Spróbuj za godzinę.' });
        return send(res, 401, { error: 'Złe hasło.' });
      }
      if (url.pathname === '/api/admin/stats') return send(res, 200, await adminData());
      if (url.pathname === '/api/admin/delete-share') {
        const id = String((await readBody(req, 1e3)).id || '');
        if (!SHARE_ID.test(id)) return send(res, 400, { error: 'Złe id.' });
        await fsp.unlink(path.join(DATA, 'shares', id + '.json')).catch(() => {});
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: 'not found' });
    }
    if (req.method === 'GET' && url.pathname === '/privacy.html') {
      const tpl = await fsp.readFile(path.join(PUB, 'privacy.html'), 'utf8');
      const fill = (v, what) => v ? esc(v) : `<mark>[${what}: ustaw zmienną środowiskową]</mark>`;
      return send(res, 200, tpl.replaceAll('{{CONTROLLER}}', fill(CONTROLLER_NAME, 'CONTROLLER_NAME'))
        .replaceAll('{{CONTACT}}', CONTACT_EMAIL ? `<a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a>` : fill('', 'CONTACT_EMAIL'))
        .replaceAll('{{COMPARE_DAYS}}', String(COMPARE_RETENTION_DAYS)).replaceAll('{{SHARE_DAYS}}', String(SHARE_RETENTION_DAYS)), TYPES['.html']);
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (url.pathname === '/' || url.pathname === '/index.html') {
        countVisit(req, String(req.headers.host || '').split(':')[0].replace(/^www\./, ''));
        const html = (await fsp.readFile(path.join(PUB, 'index.html'), 'utf8')).replaceAll('{{V}}', VERSION);
        res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache', ...SEC });
        return res.end(req.method === 'HEAD' ? undefined : html);
      }
      const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const file = path.normalize(path.join(PUB, rel));
      if (!file.startsWith(PUB + path.sep)) return send(res, 403, 'forbidden', 'text/plain');
      const data = await fsp.readFile(file).catch(() => null);
      if (!data) return send(res, 404, 'not found', 'text/plain');
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': url.searchParams.get('v') === VERSION || /\.woff2$/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache', ...SEC });
      return res.end(req.method === 'HEAD' ? undefined : data);
    }
    send(res, 405, { error: 'method not allowed' });
  } catch (e) {
    if (!res.headersSent) send(res, e.code >= 400 && e.code < 500 ? e.code : 500, { error: e.code ? e.message : 'server error' });
    if (!e.code) console.error(e);
  }
});
/* ---------- retencja (RODO art. 5 ust. 1 lit. e) ---------- */
async function prune() {
  const now = Date.now();
  let n = 0;
  for (const [k, r] of Object.entries(subs)) if (now - (r.t || 0) > COMPARE_RETENTION_DAYS * 864e5) { delete subs[k]; n++; }
  if (n) saveLater(SUB_F, () => subs);
  const cutoff = new Date(now - 730 * 864e5).toISOString().slice(0, 10);
  for (const k of Object.keys(stats.days)) if (k < cutoff) delete stats.days[k];
  const dir = path.join(DATA, 'shares');
  for (const f of await fsp.readdir(dir).catch(() => [])) {
    const rec = loadJSON(path.join(dir, f), null);
    if (!rec || now - (rec.t || 0) > SHARE_RETENTION_DAYS * 864e5) await fsp.unlink(path.join(dir, f)).catch(() => {});
  }
  // starsze linki mogły jeszcze zawierać nazwę konta: usuwamy to pole
  for (const f of await fsp.readdir(dir).catch(() => [])) {
    const p = path.join(dir, f), rec = loadJSON(p, null);
    if (rec && 'username' in rec) { delete rec.username; await fsp.writeFile(p, JSON.stringify(rec)); }
  }
}
prune(); setInterval(prune, 864e5).unref();
if (!CONTROLLER_NAME || !CONTACT_EMAIL) console.warn('UWAGA (RODO): ustaw CONTROLLER_NAME i CONTACT_EMAIL, żeby polityka prywatności podawała administratora danych.');

server.listen(PORT, () => console.log(`Scroll Wrapped ${VERSION} działa: http://localhost:${PORT}`));
