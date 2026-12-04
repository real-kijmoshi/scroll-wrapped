"use strict";
/* Parser eksportu Instagrama („Pobierz swoje informacje”, format JSON).
   Eksport to wiele plików JSON, a ich format zmienia się między wersjami:
   - starszy: string_map_data / string_list_data + title,
   - nowszy: label_values, w tym zagnieżdżone „dict” (np. Właściciel → Nazwa użytkownika).
   Etykiety zależą od języka konta, więc nie polegamy na nich ślepo.
   Instagram zapisuje UTF-8 jako latin-1 („Å‚” zamiast „ł”), więc to naprawiamy. */

const fixIG = s => {
  if (typeof s !== 'string') return s;
  if (!/[À-ÿ][\u0080-¿]/.test(s)) return s;
  try { return decodeURIComponent(escape(s)); } catch { return s; }
};

// Zbiera z pozycji eksportu wszystkie pary (etykieta, wartość), znacznik czasu i link, w dowolnej głębokości.
function igFields(item){
  const texts = []; let ts = null, href = null;
  (function walk(o, label, depth){
    if (!o || typeof o !== 'object' || depth > 6) return;
    if (Array.isArray(o)){ o.forEach(x => walk(x, label, depth + 1)); return; }
    const lab = String(o.label ?? label ?? '').toLowerCase();
    for (const k of ['timestamp', 'timestamp_value', 'creation_timestamp']) if (typeof o[k] === 'number' && o[k] > 1e8) ts = Math.max(ts || 0, o[k]);
    if (typeof o.timestamp_ms === 'number') ts = ts || o.timestamp_ms / 1000;
    if (typeof o.href === 'string') href = href || o.href;
    if (typeof o.value === 'string' && o.value.trim() && !/^\d{9,}$/.test(o.value)) texts.push([lab, fixIG(o.value.trim())]);
    if (o.string_map_data) for (const [k, v] of Object.entries(o.string_map_data)) walk(v, k, depth + 1);
    for (const k of ['string_list_data', 'label_values', 'dict', 'vec', 'media']) if (o[k]) walk(o[k], lab, depth + 1);
  })(item, '', 0);
  const title = typeof item.title === 'string' && item.title.trim() ? fixIG(item.title.trim()) : null;
  return {texts, ts, href, title, date: ts ? new Date(ts * 1000) : null};
}
const igPick = (f, re) => (f.texts.find(([l]) => re.test(l)) || f.texts[0] || [])[1] || null;
const userFromHref = h => (String(h || '').match(/instagram\.com\/(?:_u\/)?([A-Za-z0-9._]+)\/?(?:\?.*)?$/) || [])[1] || null;
const looksLikeUser = v => typeof v === 'string' && /^[A-Za-z0-9._]{1,30}$/.test(v);
// Nazwa konta: najpierw pole „nazwa użytkownika”, potem autor/właściciel, potem link, potem tytuł
function igUser(f){
  const by = re => (f.texts.find(([l, v]) => re.test(l) && looksLikeUser(v)) || [])[1];
  return by(/user ?name|nazwa użytkownika|nazwa uzytkownika/) || by(/author|autor|owner|właściciel|wlasciciel|konto|account|profile/)
    || userFromHref(f.href) || (looksLikeUser(f.title) ? f.title : null) || (f.texts.find(([, v]) => looksLikeUser(v)) || [])[1] || f.title || null;
}

function looksLikeInstagram(files){
  return files.some(f => /your_instagram_activity|ads_information|followers_and_following|personal_information|logged_information/i.test(f.path)
    || (f.json && typeof f.json === 'object' && !Array.isArray(f.json) && Object.keys(f.json).some(k => /^(impressions_history_|likes_media_likes|relationships_|searches_|comments_|saved_saved|profile_user|topics_|story_activities_|ig_)/.test(k))));
}

function parseInstagram(files){
  const D = {platform:'instagram', watch:[], likes:[], favs:[], searches:[], shares:[], comments:[], following:[], followers:[], posts:[], dms:{}, username:null, igTopics:[],
    storyLikes:[], postsSeen:[], ads:[], own:[], unfollowed:[]};
  const arrays = json => Array.isArray(json) ? [['', json]] : Object.entries(json || {}).filter(([, v]) => Array.isArray(v));
  const add = (target, items, fn) => addAll(target, items, x => fn(igFields(x), x));

  for (const {path, json} of files){
    if (!json || typeof json !== 'object') continue;
    const p = path.toLowerCase();

    // wiadomości: inbox/<rozmowa>/message_N.json
    if (Array.isArray(json.messages) && Array.isArray(json.participants)){
      const names = json.participants.map(x => fixIG(x.name));
      if (names.length > 2) continue;                      // rozmowy grupowe pomijamy
      const name = fixIG(json.title) || names[0] || 'ktoś';
      addAll(D.dms[name] ||= [], json.messages, m => ({
        date: m.timestamp_ms ? new Date(m.timestamp_ms) : null,
        from: fixIG(m.sender_name || ''),
        content: fixIG(m.content || '') || (m.share && m.share.link) || ''
      }));
      continue;
    }
    // nazwa użytkownika z danych profilu
    if (json.profile_user){
      const f = igFields(Array.isArray(json.profile_user) ? json.profile_user[0] || {} : json.profile_user);
      D.username = D.username || (f.texts.find(([l, v]) => /user ?name|nazwa użytkownika/.test(l) && looksLikeUser(v)) || [])[1] || null;
      continue;
    }
    for (const [key, list] of arrays(json)){
      const k = (key || p).toLowerCase(), where = k + ' ' + p;
      const items = list.filter(x => x && typeof x === 'object');
      if (!items.length) continue;
      // kolejność ma znaczenie: najpierw nazwy bardziej szczegółowe
      if (/videos_watched|reels_watched|clips_watched/.test(where)){
        add(D.watch, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/posts_seen|posts_viewed/.test(where)){
        add(D.postsSeen, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/ads_seen|ads_viewed/.test(where)){
        add(D.ads, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/story_likes|story_activities_story_likes/.test(where)){
        add(D.storyLikes, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/comment_likes|liked_comments/.test(where)){
        // polubione komentarze: na razie nie używamy
      } else if (/likes_media_likes|liked_posts/.test(where)){
        add(D.likes, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/saved_saved_media|saved_posts/.test(where)){
        add(D.favs, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/unfollowed/.test(where)){
        add(D.unfollowed, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/relationships_following|following\.json/.test(where)){
        add(D.following, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/relationships_followers|followers_\d+\.json/.test(where)){
        add(D.followers, items, f => ({date:f.date, user:igUser(f)}));
      } else if (/ig_stories|media\/stories/.test(where)){
        add(D.own, items, f => ({date:f.date, kind:'story'}));
      } else if (/ig_reels|media\/reels/.test(where)){
        add(D.own, items, f => ({date:f.date, kind:'reel'}));
      } else if (/media\/posts|posts_\d+\.json/.test(where) && !/seen|viewed|liked/.test(where)){
        add(D.own, items, f => ({date:f.date, kind:'post'}));
      } else if (/^searches_|search/.test(where)){
        add(D.searches, items, f => ({date:f.date, term:igPick(f, /search|szuk|wyszuk/) || ''}));
      } else if (/^comments_|comment/.test(where)){
        add(D.comments, items, f => ({date:f.date, text:igPick(f, /comment|komentarz/) || ''}));
      } else if (/topics_your_topics|your_topics/.test(where)){
        items.forEach(x => { const f = igFields(x); const v = igPick(f, /name|nazwa|temat/); if (v) D.igTopics.push(v); });
      }
    }
  }
  // „ja” w wiadomościach = nadawca obecny w największej liczbie rozmów
  const chatsBy = {};
  for (const arr of Object.values(D.dms)) new Set(arr.map(m => m.from.toLowerCase())).forEach(f => chatsBy[f] = (chatsBy[f]||0)+1);
  D.me = (Object.entries(chatsBy).sort((a,b)=>b[1]-a[1])[0]||[''])[0];
  for (const name of Object.keys(D.dms)) if (name.toLowerCase() === D.me) delete D.dms[name];
  for (const k of ['watch','likes','favs','searches','comments','following','followers','storyLikes','postsSeen','ads','own','unfollowed']) D[k] = D[k].filter(x => x.date && !isNaN(x.date));
  for (const k of Object.keys(D.dms)){ D.dms[k] = D.dms[k].filter(x => x.date); if (!D.dms[k].length) delete D.dms[k]; }
  return D;
}
