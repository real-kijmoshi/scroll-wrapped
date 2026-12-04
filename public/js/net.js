"use strict";
/* Sieć: anonimowe porównanie z innymi i linki do udostępnienia */
const API = /^https?:$/.test(location.protocol);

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
