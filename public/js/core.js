"use strict";
/* Rdzeń: narzędzia, tematy, parser eksportu, statystyki, persona */
const $ = s => document.querySelector(s);
const fmt = n => Math.round(n).toLocaleString('pl-PL');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MONTHS = ['Styczeń','Luty','Marzec','Kwiecień','Maj','Czerwiec','Lipiec','Sierpień','Wrzesień','Październik','Listopad','Grudzień'];
const MONTHS_GEN = ['stycznia','lutego','marca','kwietnia','maja','czerwca','lipca','sierpnia','września','października','listopada','grudnia'];
const M_SHORT = ['S','L','M','K','M','C','L','S','W','P','L','G'];
const DOW_ACC = ['niedziele','poniedziałki','wtorki','środy','czwartki','piątki','soboty'];
const DOW_SHORT = ['Nd','Pn','Wt','Śr','Cz','Pt','Sb'];
const AVG_SEC = 30;            // awaryjny szacunek, gdy znaczniki czasu są zbyt zgrubne
const SESSION_GAP = 10 * 60;   // przerwa dłuższa niż 10 min kończy sesję
const MAX_PER_VIDEO = 3 * 60;  // pojedynczy odstęp liczymy maksymalnie jako 3 min oglądania
const PF = {
  tiktok:    {app:'TikTok',    na:'na FYP',      w:'na Twoim FYP',      od:'od FYP',      bff:'TWÓJ TIKTOKOWY BFF'},
  instagram: {app:'Instagram', na:'na Reelsach', w:'w Twoich Reelsach', od:'od Reelsów',  bff:'TWÓJ INSTAGRAMOWY BFF'},
  both:      {app:'TikTok i Instagram', na:'na FYP i w Reelsach', w:'na Twoim FYP i w Reelsach', od:'od FYP i Reelsów', bff:'TWÓJ BFF'},
};
const fmtDur = sec => { const h = Math.floor(sec/3600), m = Math.round((sec%3600)/60); return h ? `${h} h${m ? ' '+m+' min' : ''}` : `${Math.max(1,m)} min`; };

/* Czas oglądania z odstępów między kolejnymi filmami, z podziałem na sesje.
   Odstęp między filmem A i B ≈ czas oglądania A. Przerwa > SESSION_GAP = koniec sesji;
   ostatni film sesji dostaje medianę odstępów. */
function watchTime(W){
  const n = W.length, out = {sec:0, method:'gaps', median:AVG_SEC, sessions:0, longest:null, avgSession:0};
  if (!n) return out;
  const t = new Float64Array(n);
  for (let i = 0; i < n; i++) t[i] = W[i].date.getTime() / 1000;
  t.sort();
  let zero = 0; const gaps = [];
  for (let i = 1; i < n; i++){ const g = t[i] - t[i-1]; if (g === 0) zero++; else if (g <= SESSION_GAP) gaps.push(Math.min(g, MAX_PER_VIDEO)); }
  if (n > 30 && (zero / (n-1) > .5 || gaps.length < n * .2)){ out.method = 'fallback'; out.sec = n * AVG_SEC; return out; }
  gaps.sort((a,b) => a-b);
  const med = Math.min(90, Math.max(5, gaps[Math.floor(gaps.length/2)] || AVG_SEC));
  out.median = med;
  let start = t[0], sec = 0, vids = 1, total = 0, count = 0, best = null;
  const close = end => {
    sec += med; total += sec; count++;
    if (!best || sec > best.sec) best = {sec, videos:vids, start:new Date(start*1000), end:new Date((end+med)*1000)};
  };
  for (let i = 1; i < n; i++){
    const g = t[i] - t[i-1];
    if (g > SESSION_GAP){ close(t[i-1]); start = t[i]; sec = 0; vids = 1; }
    else { sec += Math.min(g, MAX_PER_VIDEO); vids++; }
  }
  close(t[n-1]);
  Object.assign(out, {sec:total, sessions:count, longest:best, avgSession:total/count});
  return out;
}
const C = {ink:'#0b0b0f',cream:'#f4efe6',lime:'#c6ff2e',pink:'#ff2e63',blue:'#2a2aff',orange:'#ff5a1f',sun:'#ffd23f',lilac:'#7c4dff',blush:'#ffc6e5',night:'#0f0c2e',green:'#00704a',cyan:'#9be7ff'};
const plural = (n, one, few, many) => { n = Math.abs(Math.round(n)); if (n === 1) return one; const l = n%10, t = n%100; return (l>=2&&l<=4&&(t<12||t>14)) ? few : many; };
const dateNice = k => { const [,m,d] = k.split('-').map(Number); return `${d} ${MONTHS_GEN[m-1]}`; };
const shuffle = a => { a = a.slice(); for (let i=a.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; } return a; };
const sample = (a, n) => a.length <= n ? a.slice() : shuffle(a).slice(0, n);
const vidId = link => (String(link||'').match(/video\/(\d{6,})/) || [])[1] || null;

/* ============ TEMATY ============ */
const TOPICS = {
  food:{l:'Jedzenie',e:'🍜',k:'food foodtok foodie recipe recipes przepis przepisy jedzenie cooking gotowanie kuchnia ramen pizza baking pieczenie dessert deser mukbang asmrfood obiad śniadanie sniadanie healthyfood easyrecipe kolacja burger sushi pasta makaron ciasto cake pierogi'},
  fitness:{l:'Siłownia i fit',e:'💪',k:'gym gymtok fitness workout trening siłownia silownia gymmotivation bodybuilding calisthenics running bieganie fit fitnessmotivation powerlifting dieta diet protein cardio redukcji redukcja'},
  humor:{l:'Humor i memy',e:'😂',k:'funny humor comedy meme memes śmieszne smieszne heheszki żart zart skit relatable prank funnyvideos memy'},
  gaming:{l:'Gaming',e:'🎮',k:'gaming gamer gamers fortnite minecraft roblox valorant cs2 csgo counterstrike gta gta6 leagueoflegends fifa eafc twitch gamingtiktok ps5 xbox nintendo pokemon genshin streamer clutch'},
  beauty:{l:'Beauty',e:'💄',k:'makeup skincare beauty grwm nails paznokcie makijaż makijaz hair włosy wlosy glowup skincareroutine makeuptutorial hairstyle perfume perfumy'},
  fashion:{l:'Moda',e:'👟',k:'fashion outfit outfits ootd style moda streetwear outfitinspo sneakers thrift vintage fashiontiktok styling haul'},
  music:{l:'Muzyka',e:'🎧',k:'music muzyka song cover rap hiphop singing guitar gitara piano pianino kpop concert koncert newmusic remix producer singer polskirap'},
  dance:{l:'Taniec',e:'🕺',k:'dance dancing taniec dancechallenge choreography choreo dancer'},
  animals:{l:'Zwierzaki',e:'🐱',k:'cat cats dog dogs kot kota koty pies psy puppy kitten animals zwierzęta zwierzeta pets catsoftiktok dogsoftiktok kotek piesek animal hamster'},
  sport:{l:'Sport',e:'⚽',k:'football soccer piłka pilka piłkanożna pilkanozna nba basketball ufc mma f1 formula1 sport sports messi ronaldo lewandowski tennis tenis volleyball siatkówka siatkowka ekstraklasa championsleague goal'},
  education:{l:'Wiedza i nauka',e:'📚',k:'learn learnontiktok edukacja nauka science history historia facts ciekawostki ciekawostka didyouknow matura studytok study school szkoła szkola books booktok książki ksiazki psychology psychologia space kosmos'},
  travel:{l:'Podróże',e:'✈️',k:'travel traveltok podróże podroze trip vacation wakacje travelling beach plaża plaza mountains góry gory hotel roadtrip'},
  tech:{l:'Tech',e:'💻',k:'tech technology iphone apple android ai chatgpt coding programming programowanie setup gadgets pcbuild'},
  film:{l:'Filmy i seriale',e:'🎬',k:'movie movies film filmy serial seriale netflix series anime marvel edit edits movieclips tvshow scene cinema kino'},
  cars:{l:'Motoryzacja',e:'🏎️',k:'car cars auto auta samochód samochod bmw audi mercedes motorsport carsoftiktok jdm motocykl motorcycle drift tuning'},
  diy:{l:'DIY i sztuka',e:'🎨',k:'diy art drawing rysowanie craft handmade painting lifehack lifehacks cleaning sprzątanie sprzatanie decor homedecor artist satisfying'},
  gossip:{l:'Drama i plotki',e:'☕',k:'drama celebrity news plotki storytime tea gossip'},
};
const KW = new Map(); for (const [id,t] of Object.entries(TOPICS)) t.k.split(' ').forEach(w => KW.set(w, id));
const GENERIC = new Set('fyp foryou foryoupage fy fypシ fypage viral viralvideo trending trend tiktok polska poland dlaciebie xyzbca capcut fypp foru fyppp explore explorepage parati pourtoi duet stitch'.split(' '));

/* ============ PARSOWANIE ============ */
function parseDate(v){
  if (v == null || v === '') return null;
  if (typeof v === 'number') return new Date(v < 1e12 ? v*1000 : v);
  const s = String(v).trim();
  let d = new Date(s.replace(' ','T') + (/(Z|[+-]\d\d:?\d\d)$/i.test(s) || !/\d\d:\d\d/.test(s) ? '' : 'Z'));
  if (isNaN(d)) d = new Date(s);
  return isNaN(d) ? null : d;
}
function pick(o, ...names){
  if (!o || typeof o !== 'object') return undefined;
  for (const k of Object.keys(o)) if (names.includes(k.toLowerCase().replace(/[\s_]/g,''))) return o[k];
}
// pętla zamiast push(...arr): przy 100k+ elementów spread przekracza limit argumentów/stosu
function addAll(target, items, fn){ for (let i = 0; i < items.length; i++) target.push(fn(items[i])); }
function parseExport(json){
  const D = {watch:[],likes:[],favs:[],searches:[],shares:[],comments:[],following:[],followers:[],posts:[],dms:{},username:null};
  const dateOf = x => parseDate(pick(x,'date','time','timestamp','createtime'));
  const linkOf = x => pick(x,'link','videolink','url');
  function classify(arr, path){
    const items = arr.filter(x => x && typeof x === 'object' && !Array.isArray(x));
    if (!items.length) return;
    const p = path.join('/').toLowerCase(), f = items[0];
    if (p.includes('chat history') || p.includes('direct message')){
      if (pick(f,'from') !== undefined || pick(f,'content') !== undefined){
        const name = String(path[path.length-1]).replace(/^chat history with\s*/i,'').replace(/:\s*$/,'').trim() || 'ktoś';
        addAll(D.dms[name] ||= [], items, x => ({date:dateOf(x), from:String(pick(x,'from')??''), content:String(pick(x,'content')??'')}));
      }
      return;
    }
    if (pick(f,'searchterm') !== undefined){ addAll(D.searches, items, x => ({date:dateOf(x), term:String(pick(x,'searchterm')||'').trim()})); return; }
    if (p.includes('comment') && pick(f,'comment') !== undefined){ addAll(D.comments, items, x => ({date:dateOf(x), text:String(pick(x,'comment')||'')})); return; }
    const simple = t => addAll(t, items, x => ({date:dateOf(x), link:linkOf(x), user:pick(x,'username','uniqueid')}));
    if (p.includes('browsing') || p.includes('watch history')) return simple(D.watch);
    if (p.includes('like list') || p.includes('liked')) return simple(D.likes);
    if (p.includes('favorite video') || p.includes('favourite video')) return simple(D.favs);
    if (p.includes('share history')) return simple(D.shares);
    if (p.includes('follower') || p.includes('fans')) return simple(D.followers);
    if (p.includes('following')) return simple(D.following);
    if ((/^(video|post)s?\//.test(p) || p.includes('/posts') || p.includes('/videos')) && linkOf(f) !== undefined) return simple(D.posts);
  }
  (function walk(n, path){
    if (Array.isArray(n)) return classify(n, path);
    if (n && typeof n === 'object') for (const [k,v] of Object.entries(n)){
      if (!D.username && typeof v === 'string' && /^user\s?name$/i.test(k) && path.join('/').toLowerCase().includes('profile')) D.username = v;
      walk(v, path.concat(k));
    }
  })(json, []);
  for (const k of ['watch','likes','favs','searches','shares','comments','following','followers','posts']) D[k] = D[k].filter(x => x.date);
  for (const k of Object.keys(D.dms)){ D.dms[k] = D.dms[k].filter(x => x.date); if (!D.dms[k].length) delete D.dms[k]; }
  // "ja" w wiadomościach = nadawca obecny w największej liczbie czatów (albo nazwa z profilu)
  const chatsBy = {};
  for (const arr of Object.values(D.dms)) new Set(arr.map(m => m.from.toLowerCase())).forEach(f => chatsBy[f] = (chatsBy[f]||0)+1);
  D.me = (D.username || '').toLowerCase() || (Object.entries(chatsBy).sort((a,b)=>b[1]-a[1])[0]||[''])[0];
  return D;
}
function yearsIn(D){
  const c = {}; const add = arr => arr.forEach(x => { const y = x.date.getFullYear(); c[y] = (c[y]||0)+1; });
  ['watch','likes','favs','searches','shares','comments','following','followers','posts'].forEach(k => add(D[k]));
  Object.values(D.dms).forEach(add);
  return Object.keys(c).map(Number).sort((a,b)=>b-a);
}

function topicOf(title){
  const low = title.toLowerCase();
  const tags = (low.match(/#[\p{L}\p{N}_]+/gu) || []).map(t => t.slice(1));
  const words = low.match(/[\p{L}\p{N}]+/gu) || [];
  const score = {};
  tags.forEach(t => { const id = KW.get(t); if (id) score[id] = (score[id]||0) + 2; });
  words.forEach(w => { const id = KW.get(w); if (id) score[id] = (score[id]||0) + 1; });
  const best = Object.entries(score).sort((a,b)=>b[1]-a[1])[0];
  return {topic: best ? best[0] : null, tags: tags.filter(t => !GENERIC.has(t) && t.length > 2)};
}

/* ============ STATYSTYKI ============ */
const STOP = new Set('jest jestem jesteś jakby tylko bardzo może mogę także tego tych które który która takie taki teraz kiedy gdzie było była były będzie będę mnie tobie ciebie sobie jeszcze więc zawsze nawet dlaczego czemu wszystko wszyscy przez przed potem tutaj chyba właśnie żeby albo nigdy ktoś coś ten też this that with have just like your what when from they them their there were will would about really dont'.split(' '));
const isTikLink = s => /tiktok(v)?\.com|vm\.tiktok|instagram\.com\/(reels?|p)\//i.test(s);

function compute(D, year, samples){
  const inY = arr => year === 'all' ? arr : arr.filter(x => x.date.getFullYear() === year);
  const W = inY(D.watch), S = {year, username:D.username, platform:D.platform || 'tiktok'};
  S.pf = PF[S.platform];
  S.watch = W.length; S.wt = watchTime(W); S.minutes = S.wt.sec / 60;
  const byDay = new Map(), byMonth = Array(12).fill(0), byHour = Array(24).fill(0), byDow = Array(7).fill(0);
  const key = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  for (const {date:d} of W){ const k = key(d); byDay.set(k,(byDay.get(k)||0)+1); byMonth[d.getMonth()]++; byHour[d.getHours()]++; byDow[d.getDay()]++; }
  Object.assign(S, {byMonth, byHour, byDow, activeDays:byDay.size});
  let top = null; for (const [k,v] of byDay) if (!top || v > top[1]) top = [k,v]; S.topDay = top;
  const days = [...byDay.keys()].sort(); let best = 0, cur = 0, prev = null, bestEnd = null;
  for (const k of days){ const t = Date.parse(k+'T12:00:00'); cur = (prev !== null && Math.round((t-prev)/864e5) === 1) ? cur+1 : 1; if (cur > best){ best = cur; bestEnd = k; } prev = t; }
  S.streak = best; S.streakEnd = bestEnd;
  S.dayCounts = Object.fromEntries(byDay);
  // pierwszy film roku i najpóźniejsza nocna godzina (00:00–04:59)
  let first = null, late = null, lateMin = -1;
  for (const x of W){
    if (!first || x.date < first.date) first = x;
    const h = x.date.getHours();
    if (h < 5){ const m = h * 60 + x.date.getMinutes(); if (m > lateMin){ lateMin = m; late = x; } }
  }
  S.first = first; S.lateNight = late;
  S.perDay = S.activeDays ? S.watch / S.activeDays : 0;
  S.minPerDay = S.activeDays ? S.minutes / S.activeDays : 0;
  S.peakHour = byHour.indexOf(Math.max(...byHour)); S.peakMonth = byMonth.indexOf(Math.max(...byMonth)); S.peakDow = byDow.indexOf(Math.max(...byDow));
  S.nightShare = W.length ? (byHour.slice(0,5).reduce((a,b)=>a+b,0) + byHour[23]) / W.length : 0;
  S.likes = inY(D.likes).length; S.favs = inY(D.favs).length; S.shares = inY(D.shares).length; S.posts = inY(D.posts).length;
  S.newFollowing = inY(D.following).length; S.newFollowers = inY(D.followers).length;

  const srch = inY(D.searches).filter(s => s.term); S.searches = srch.length;
  const sc = {}, disp = {}; srch.forEach(s => { const k = s.term.toLowerCase(); sc[k] = (sc[k]||0)+1; disp[k] ||= s.term; });
  S.topSearches = Object.entries(sc).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v]) => [disp[k], v]);

  const com = inY(D.comments); S.comments = com.length; const ec = {}, wc = {};
  com.forEach(c => {
    (c.text.match(/\p{Extended_Pictographic}/gu)||[]).forEach(e => ec[e] = (ec[e]||0)+1);
    (c.text.toLowerCase().replace(/@\S+/g,'').match(/[\p{L}']{4,}/gu)||[]).forEach(w => { if (!STOP.has(w)) wc[w] = (wc[w]||0)+1; });
  });
  S.topEmoji = Object.entries(ec).sort((a,b)=>b[1]-a[1]).slice(0,5).map(e => e[0]);
  S.topWords = Object.entries(wc).sort((a,b)=>b[1]-a[1]).slice(0,6).map(w => w[0]);

  // ludzie z wiadomości
  S.people = Object.entries(D.dms).map(([name, arr]) => {
    const m = inY(arr); if (!m.length) return null;
    const mine = m.filter(x => x.mine ?? (x.from.toLowerCase() === D.me)).length;
    const vids = m.filter(x => isTikLink(x.content)).length;
    const em = {}; m.forEach(x => (x.content.match(/\p{Extended_Pictographic}/gu)||[]).forEach(e => em[e] = (em[e]||0)+1));
    const late = m.filter(x => { const h = x.date.getHours(); return h >= 23 || h < 4; }).length;
    return {name, total:m.length, mine, vids, emoji:(Object.entries(em).sort((a,b)=>b[1]-a[1])[0]||[])[0], late};
  }).filter(Boolean).sort((a,b) => (b.total + b.vids*3) - (a.total + a.vids*3)).slice(0,5);

  // twórcy i tematy
  const followSet = new Set(D.following.map(f => String(f.user||'').toLowerCase()).filter(Boolean));
  if (S.platform === 'instagram'){
    // Instagram podaje autora każdego obejrzanego filmu, więc liczymy dokładnie, bez próbki
    const src = W.some(x => x.user) ? W : inY(D.likes);
    const cr = {}; src.forEach(x => { if (!x.user) return; const k = x.user.toLowerCase(); (cr[k] ||= {u:x.user, n:'', c:0, th:[]}).c++; });
    S.creatorBasis = src === W ? 'watch' : 'likes';
    S.creators = Object.values(cr).filter(c => c.c >= 2).sort((a,b)=>b.c-a.c).slice(0,5)
      .map(c => ({...c, est:c.c, follows:followSet.has(c.u.toLowerCase()), followKnown:followSet.size > 0}));
    S.resolved = src.length; S.exact = true;
    S.ig = igExtras(D, inY);
    S.topics = []; S.topTags = []; S.igTopics = (D.igTopics || []).slice(0, 10);
    S.newFollowNames = inY(D.following).map(f => f.user).filter(Boolean).slice(-6).reverse();
    S.persona = persona(S);
    return S;
  }
  const ws = samples.watch.map(x => META.get(vidId(x.link))).filter(Boolean);
  const ls = samples.likes.map(x => META.get(vidId(x.link))).filter(Boolean);
  const byWatch = ws.length >= 20, base = byWatch ? ws : ws.concat(ls);
  const tkWatch = W.filter(x => x.pf !== 'instagram').length;   // w trybie „razem” skalujemy tylko część z TikToka
  const scale = byWatch ? tkWatch / samples.watch.filter(x => META.get(vidId(x.link))).length : 1;
  S.creatorBasis = byWatch ? 'watch' : 'mixed';
  const cr = {};
  base.forEach(m => { const k = m.u.toLowerCase(); (cr[k] ||= {u:m.u, n:m.n, c:0, th:[]}).c++; if (m.th && cr[k].th.length < 3) cr[k].th.push(m.th); });
  const crList = Object.values(cr).sort((a,b)=>b.c-a.c);
  S.creators = crList.filter(c => c.c >= 2).slice(0,5)
    .map(c => ({...c, est: Math.round(c.c*scale), follows: followSet.has(c.u.toLowerCase()), followKnown: followSet.size > 0}));
  if (S.platform === 'both'){
    // twórcy z obu aplikacji łączeni po nazwie konta: TikTok z próbki (szacunek), Instagram dokładnie
    const all = {};
    Object.values(cr).forEach(c => { const tk = Math.round(c.c * scale); all[c.u.toLowerCase()] = {u:c.u, n:c.n, c:c.c, th:c.th, est:tk, tk, ig:0}; });
    W.forEach(x => { if (x.pf !== 'instagram' || !x.user) return; const k = x.user.toLowerCase(); (all[k] ||= {u:x.user, n:'', c:0, th:[], est:0, tk:0, ig:0}); all[k].est++; all[k].ig++; });
    const list = Object.values(all).filter(c => c.est >= 2).sort((a, b) => b.est - a.est);
    S.creators = list.slice(0, 5).map(c => ({...c, follows:followSet.has(c.u.toLowerCase()), followKnown:followSet.size > 0}));
    S.bothCreators = list.filter(c => c.tk > 0 && c.ig > 0).slice(0, 3);
    S.creatorBasis = 'watch'; S.exact = !ws.length;
    // podział między aplikacjami: liczba filmów, czas i złota godzina każdej z nich
    const part = pf => { const w = W.filter(x => (x.pf || 'tiktok') === pf), bh = Array(24).fill(0); w.forEach(x => bh[x.date.getHours()]++);
      return {watch:w.length, minutes:watchTime(w).sec / 60, peakHour: w.length ? bh.indexOf(Math.max(...bh)) : null}; };
    S.split = {tiktok:part('tiktok'), instagram:part('instagram')};
    S.ig = igExtras(D, inY); S.igTopics = (D.igTopics || []).slice(0, 10);
  }
  const tc = {}, hc = {}; let classified = 0;
  ws.concat(ls).forEach(m => { const {topic, tags} = topicOf(m.t); if (topic){ tc[topic] = (tc[topic]||0)+1; classified++; } tags.forEach(t => hc[t] = (hc[t]||0)+1); });
  S.topics = classified >= 5 ? Object.entries(tc).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,c]) => ({id, ...TOPICS[id], pct: c/classified})) : [];
  S.topTags = Object.entries(hc).sort((a,b)=>b[1]-a[1]).slice(0,8).map(t => t[0]);
  S.resolved = ws.length + ls.length;
  S.newFollowNames = inY(D.following).map(f => f.user).filter(Boolean).slice(-6).reverse();
  S.persona = persona(S);
  return S;
}

// dane tylko z Instagrama: relacje, posty w feedzie, reklamy, własne publikacje
function igExtras(D, inY){
  const top = (arr, n) => { const c = {}; arr.forEach(x => { if (x.user) c[x.user] = (c[x.user] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n); };
  const sl = inY(D.storyLikes || []), ads = inY(D.ads || []), own = inY(D.own || []);
  return {
    storyLikes: sl.length, topStory: top(sl, 3),
    postsSeen: inY(D.postsSeen || []).length,
    ads: ads.length, topAds: top(ads, 3),
    own: {post: own.filter(x => x.kind === 'post').length, story: own.filter(x => x.kind === 'story').length, reel: own.filter(x => x.kind === 'reel').length},
    unfollowed: inY(D.unfollowed || []).length,
  };
}

function persona(S){
  const h = S.peakHour;
  const animal = (S.nightShare > .28 || h >= 23 || h <= 3) ? ['Sowa','f','🦉','Najlepsze filmy zaczynają się po północy.']
    : h <= 10 ? ['Skowronek','m','🐦','Pierwsze, co robisz rano? Wiadomo.']
    : h <= 17 ? ['Wiewiórka','f','🐿️','Zbierasz filmiki w każdej przerwie.']
    : ['Leniwiec','m','🦥','Wieczór, kanapa, FYP. Rytuał.'];
  const ADJ = {food:['Głodna','Głodny'],fitness:['Wysportowana','Wysportowany'],humor:['Rozbawiona','Rozbawiony'],gaming:['Grająca','Grający'],beauty:['Zadbana','Zadbany'],
    fashion:['Modna','Modny'],music:['Rozśpiewana','Rozśpiewany'],dance:['Roztańczona','Roztańczony'],animals:['Kocia','Koci'],sport:['Kibicująca','Kibicujący'],
    education:['Mądra','Mądry'],travel:['Podróżująca','Podróżujący'],tech:['Techniczna','Techniczny'],film:['Serialowa','Serialowy'],cars:['Turbo','Turbo'],
    diy:['Kreatywna','Kreatywny'],gossip:['Plotkująca','Plotkujący']};
  // TikTok: temat z hasztagów; Instagram: pierwsze zainteresowanie, które da się dopasować do kategorii
  const igT = (S.igTopics || []).map(n => (n.toLowerCase().match(/[\p{L}]+/gu) || []).map(w => KW.get(w)).find(Boolean)).find(Boolean);
  const t = S.topics[0]?.id || igT;
  let adj = t ? ADJ[t] : null;
  if (!adj){ const r = S.watch ? S.likes/S.watch : 0; adj = r > .12 ? ['Kochliwa','Kochliwy'] : S.searches > 300 ? ['Ciekawska','Ciekawski'] : S.comments > 150 ? ['Gadatliwa','Gadatliwy'] : ['Tajemnicza','Tajemniczy']; }
  return {name:`${adj[animal[1]==='f'?0:1]} ${animal[0]}`, emoji:animal[2], desc:animal[3]};
}

