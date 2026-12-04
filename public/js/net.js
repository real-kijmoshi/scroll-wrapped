"use strict";
/* Sieć: rozpoznawanie twórców (oEmbed), anonimowe porównanie, linki */
/* ============ TWÓRCY + TEMATY (oEmbed TikToka) ============ */
const META = new Map();   // videoId -> {u, n, t, th} | null
let FMT = null, ENRICH_OK = null, abortEnrich = false;
const FORMATS = [
  (id, link) => link && /tiktok/.test(link) ? link : null,
  id => `https://www.tiktok.com/@/video/${id}`,
  id => `https://www.tiktok.com/video/${id}`,
];
async function fetchMeta(id, link){
  const tryFmt = async i => {
    const u = FORMATS[i](id, link); if (!u) return null;
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 7000);
    try {
      const r = await fetch('https://www.tiktok.com/oembed?url=' + encodeURIComponent(u), {signal:ctl.signal});
      if (!r.ok) return null;
      const j = await r.json();
      const uid = j.author_unique_id || (String(j.author_url||'').match(/@([^/?]+)/)||[])[1];
      return uid ? {u:uid, n:j.author_name||uid, t:j.title||'', th:j.thumbnail_url||''} : null;
    } catch { return null; } finally { clearTimeout(to); }
  };
  if (FMT !== null) return tryFmt(FMT);
  for (let i=0;i<FORMATS.length;i++){ const m = await tryFmt(i); if (m){ FMT = i; return m; } }
  return null;
}
async function enrichDirect(items, onProg){
  const todo = [...new Map(items.map(x => [vidId(x.link), x.link])).entries()].filter(([id]) => id && !META.has(id));
  const total = todo.length; let done = 0, okN = 0, i = 0;
  if (!total || ENRICH_OK === false) return;
  async function worker(){
    while (i < todo.length && !abortEnrich){
      const [id, link] = todo[i++];
      const m = await fetchMeta(id, link);
      META.set(id, m); done++; if (m) okN++;
      onProg(done, total, okN);
      if (done >= 12 && okN === 0){ ENRICH_OK = false; abortEnrich = true; }
    }
  }
  await Promise.all(Array.from({length:6}, worker));
  if (okN > 0) ENRICH_OK = true;
}
const API = /^https?:$/.test(location.protocol);
async function enrich(items, onProg){
  if (!API) return enrichDirect(items, onProg);
  const todo = [...new Map(items.map(x => [vidId(x.link), x.link])).entries()].filter(([id]) => id && !META.has(id));
  if (!todo.length || ENRICH_OK === false) return;
  const chunks = []; for (let i=0; i<todo.length; i+=40) chunks.push(todo.slice(i, i+40));
  let done = 0, ok = 0, ci = 0;
  async function worker(){
    while (ci < chunks.length && !abortEnrich){
      const ch = chunks[ci++];
      try {
        const r = await fetch('/api/oembed', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({items:ch.map(([id,link]) => ({id, link}))})});
        if (r.status === 429){ abortEnrich = true; break; }
        const j = await r.json();
        for (const [id] of ch){ const m = j.results?.[id] ?? null; META.set(id, m); if (m) ok++; }
      } catch { ch.forEach(([id]) => META.set(id, null)); }
      done += ch.length; onProg(done, todo.length, ok);
      if (done >= 80 && ok === 0){ ENRICH_OK = false; abortEnrich = true; }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  if (ok > 0) ENRICH_OK = true;
}
function anonToken(){
  let t = localStorage.getItem('sw_token');
  if (!t){ t = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join(''); localStorage.setItem('sw_token', t); }
  return t;
}
async function fetchCompare(S){
  // tryb „razem” pomijamy: suma z dwóch aplikacji nie jest porównywalna z wynikami z jednej
  if (!API || S.year === 'all' || !S.watch || S.platform === 'both' || !$('#cmpChk').checked) return null;
  try {
    const r = await fetch('/api/compare', {method:'POST', headers:{'content-type':'application/json'}, signal:AbortSignal.timeout(5000), body:JSON.stringify({
      token:anonToken(), year:S.year, platform:S.platform, topic:S.topics[0]?.id || '', creators:S.creators.map(c => c.u),
      metrics:{watch:S.watch, likes:S.likes, comments:S.comments, searches:S.searches, streak:S.streak, night:S.nightShare, activeDays:S.activeDays, peakHour:S.peakHour}})});
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
function toast(msg){ const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#frame').appendChild(t); setTimeout(() => t.remove(), 2600); }
async function shareLink(S, btn){
  btn.disabled = true; btn.textContent = '…';
  try {
    const r = await fetch('/api/share', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({
      year:S.year, platform:S.platform, watch:S.watch, hours:S.minutes/60, likes:S.likes, peakHour:S.peakHour, streak:S.streak,
      topCreator:S.creators[0]?.u || '', creators:S.creators.map(c => c.u), topic:S.topics[0] ? {e:S.topics[0].e, l:S.topics[0].l, pct:S.topics[0].pct} : null,
      persona:S.persona, beat:S.cmp?.enough ? S.cmp.pct.watch : null})});
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Błąd serwera');
    const res = await r.json(), url = location.origin + res.url;
    // klucz do usunięcia linku zostaje tylko w tej przeglądarce (prawo do usunięcia danych)
    const mine = JSON.parse(localStorage.getItem('sw_shares') || '[]'); mine.push({id:res.id, key:res.deleteKey}); localStorage.setItem('sw_shares', JSON.stringify(mine));
    if (navigator.share && matchMedia('(pointer:coarse)').matches){ try { await navigator.share({url, title:'Mój Scroll Wrapped'}); } catch {} }
    else { await navigator.clipboard.writeText(url).catch(() => prompt('Skopiuj link:', url)); toast('Link skopiowany ✓ (bez nazwy konta, wiadomości i wyszukiwań)'); }
    btn.textContent = 'Link ✓';
  } catch(e){ toast(e.message); btn.textContent = 'Link ↗'; }
  btn.disabled = false;
}

/* Usuwa z serwera wszystko, co ta przeglądarka tam zostawiła: dane porównania i utworzone linki. */
async function deleteMyData(){
  const token = localStorage.getItem('sw_token');
  const shares = JSON.parse(localStorage.getItem('sw_shares') || '[]');
  const r = await fetch('/api/forget', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({token, shares})});
  if (!r.ok) throw new Error('Serwer nie odpowiedział. Spróbuj ponownie.');
  const j = await r.json();
  localStorage.removeItem('sw_token'); localStorage.removeItem('sw_shares');
  return j;
}
