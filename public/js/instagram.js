"use strict";
/* Parser eksportu Instagrama („Pobierz swoje informacje”, format JSON).
   Eksport to wiele plików JSON. Etykiety pól zależą od języka konta, więc
   nie polegamy na nich: autor = pierwsza tekstowa wartość, czas = znacznik czasu.
   Instagram zapisuje UTF-8 jako latin-1 (np. „Å‚” zamiast „ł”), więc to naprawiamy. */

const fixIG = s => {
  if (typeof s !== 'string') return s;
  if (!/[À-ÿ][\u0080-¿]/.test(s)) return s;
  try { return decodeURIComponent(escape(s)); } catch { return s; }
};

// Wyciąga z pozycji eksportu pary (etykieta, wartość), znacznik czasu i link,
// niezależnie od wersji formatu (string_map_data / string_list_data / label_values).
function igFields(item){
  const texts = []; let ts = null, href = null;
  const take = (label, v) => {
    if (!v || typeof v !== 'object') return;
    if (typeof v.timestamp === 'number') ts = Math.max(ts || 0, v.timestamp);
    if (typeof v.href === 'string') href = href || v.href;
    if (typeof v.value === 'string' && v.value.trim()) texts.push([String(label || '').toLowerCase(), fixIG(v.value.trim())]);
  };
  if (item.string_map_data) for (const [k, v] of Object.entries(item.string_map_data)) take(k, v);
  if (Array.isArray(item.string_list_data)) item.string_list_data.forEach(v => take('', v));
  if (Array.isArray(item.label_values)) item.label_values.forEach(v => {
    if (typeof v.timestamp_value === 'number') ts = Math.max(ts || 0, v.timestamp_value);
    if (typeof v.href === 'string') href = href || v.href;
    if (typeof v.value === 'string' && v.value.trim() && !/^\d{9,}$/.test(v.value)) texts.push([String(v.label || '').toLowerCase(), fixIG(v.value.trim())]);
  });
  if (typeof item.timestamp === 'number') ts = ts || item.timestamp;
  if (typeof item.timestamp_ms === 'number') ts = ts || item.timestamp_ms / 1000;
  const title = typeof item.title === 'string' && item.title.trim() ? fixIG(item.title.trim()) : null;
  return {texts, ts, href, title, date: ts ? new Date(ts * 1000) : null};
}
const igPick = (f, re) => (f.texts.find(([l]) => re.test(l)) || f.texts[0] || [])[1] || null;
const userFromHref = h => (String(h || '').match(/instagram\.com\/(?:_u\/)?([A-Za-z0-9._]+)\/?$/) || [])[1] || null;

function looksLikeInstagram(files){
  return files.some(f => /your_instagram_activity|ads_information|followers_and_following|personal_information|logged_information/i.test(f.path)
    || (f.json && typeof f.json === 'object' && !Array.isArray(f.json) && Object.keys(f.json).some(k => /^(impressions_history_|likes_media_likes|relationships_|searches_|comments_|saved_saved|profile_user|topics_)/.test(k))));
}

function parseInstagram(files){
  const D = {platform:'instagram', watch:[], likes:[], favs:[], searches:[], shares:[], comments:[], following:[], followers:[], posts:[], dms:{}, username:null, igTopics:[]};
  const arrays = json => Array.isArray(json) ? [['', json]] : Object.entries(json || {}).filter(([, v]) => Array.isArray(v));

  for (const {path, json} of files){
    if (!json || typeof json !== 'object') continue;
    const p = path.toLowerCase();

    // wiadomości: inbox/<rozmowa>/message_N.json
    if (Array.isArray(json.messages) && Array.isArray(json.participants)){
      const names = json.participants.map(x => fixIG(x.name));
      const name = fixIG(json.title) || names.find(n => n !== D.me) || names[0] || 'ktoś';
      const arr = (D.dms[name] ||= []);
      addAll(arr, json.messages, m => ({
        date: m.timestamp_ms ? new Date(m.timestamp_ms) : null,
        from: fixIG(m.sender_name || ''),
        content: fixIG(m.content || '') || (m.share && m.share.link) || ''
      }));
      continue;
    }
    // nazwa użytkownika z danych profilu
    if (json.profile_user){
      const f = igFields(Array.isArray(json.profile_user) ? json.profile_user[0] || {} : json.profile_user);
      D.username = D.username || igPick(f, /user ?name|nazwa użytkownika/);
      continue;
    }
    for (const [key, list] of arrays(json)){
      const k = (key || p).toLowerCase();
      const items = list.filter(x => x && typeof x === 'object');
      if (!items.length) continue;
      if (/videos_watched|reels_watched|clips_watched/.test(k) || /videos_watched|reels_watched/.test(p)){
        addAll(D.watch, items, x => { const f = igFields(x); return {date:f.date, user:igPick(f, /author|autor|owner|właściciel|konto|account/)}; });
      } else if (/likes_media_likes|liked_posts/.test(k) || /liked_posts/.test(p)){
        addAll(D.likes, items, x => { const f = igFields(x); return {date:f.date, user:f.title || userFromHref(f.href)}; });
      } else if (/saved_saved_media|saved_posts/.test(k) || /saved_posts/.test(p)){
        addAll(D.favs, items, x => { const f = igFields(x); return {date:f.date, user:f.title}; });
      } else if (/relationships_following/.test(k) || /following\.json$/.test(p)){
        addAll(D.following, items, x => { const f = igFields(x); return {date:f.date, user:f.title || (f.texts[0]||[])[1] || userFromHref(f.href)}; });
      } else if (/relationships_followers/.test(k) || /followers_\d+\.json$/.test(p)){
        addAll(D.followers, items, x => { const f = igFields(x); return {date:f.date, user:(f.texts[0]||[])[1]}; });
      } else if (/^searches_|search/.test(k) || /recent_searches|searches/.test(p)){
        addAll(D.searches, items, x => { const f = igFields(x); return {date:f.date, term:igPick(f, /search|szuk|wyszuk/) || ''}; });
      } else if (/^comments_|comment/.test(k) || /comments/.test(p)){
        addAll(D.comments, items, x => { const f = igFields(x); return {date:f.date, text:igPick(f, /comment|komentarz/) || ''}; });
      } else if (/topics_your_topics|your_topics/.test(k) || /your_topics/.test(p)){
        items.forEach(x => { const f = igFields(x); const v = igPick(f, /name|nazwa|temat/); if (v) D.igTopics.push(v); });
      }
    }
  }
  // „ja” w wiadomościach = nadawca obecny w największej liczbie rozmów
  const chatsBy = {};
  for (const arr of Object.values(D.dms)) new Set(arr.map(m => m.from.toLowerCase())).forEach(f => chatsBy[f] = (chatsBy[f]||0)+1);
  const me = (Object.entries(chatsBy).sort((a,b)=>b[1]-a[1])[0]||[''])[0];
  D.me = me;
  // rozmowy grupowe i samego siebie odrzucamy z listy „osób”
  for (const name of Object.keys(D.dms)) if (name.toLowerCase() === me) delete D.dms[name];
  for (const k of ['watch','likes','favs','searches','comments','following','followers']) D[k] = D[k].filter(x => x.date && !isNaN(x.date));
  for (const k of Object.keys(D.dms)){ D.dms[k] = D.dms[k].filter(x => x.date); if (!D.dms[k].length) delete D.dms[k]; }
  return D;
}
