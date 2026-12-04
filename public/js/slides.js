"use strict";
/* Slajdy */
/* ============ SLAJDY ============ */
const star = (fill, txt, size, pos, fs=16, color='#0a0a0a') => `<div class="sticker pop t4" style="width:${size}px;height:${size}px;${pos};font-size:${fs}px;color:${color};--r:8deg;z-index:3">
  <svg viewBox="0 0 100 100"><polygon fill="${fill}" points="50,0 59,22 82,12 76,36 100,42 80,57 92,79 68,76 62,100 50,80 38,100 32,76 8,79 20,57 0,42 24,36 18,12 41,22"/></svg><span>${txt}</span></div>`;
const marquee = (txt, bg, fg, pos, rot, rev) => `<div class="marquee ${rev?'rev':''}" style="--mbg:${bg};--mfg:${fg};${pos};transform:rotate(${rot}deg)"><div>${(esc(txt)+' ✦ ').repeat(16)}</div></div>`;
const count = n => `<span class="count" data-to="${Math.round(n)}">0</span>`;
const at = u => '@' + esc(u);
const fitSize = (txt, maxVmin, k) => `clamp(34px,${Math.min(maxVmin, k/Math.max(1,String(txt).length)).toFixed(1)}vmin,${maxVmin*6.5}px)`;

function quiz({bg,fg,acc,kick,q,options,correct,right,wrong}){
  const order = shuffle(options.map((o,i) => ({o,i})));
  return {bg,fg,acc,interactive:true, fx:{b:null,e:1}, html:`
    <div class="kick up z">${kick}</div>
    <div class="disp d-m up t1 z">${q}</div>
    <div class="opts up t2 z">${order.map(x => `<button class="opt" data-ok="${x.i===correct?1:0}">${x.o}</button>`).join('')}</div>
    <div class="verdict z"></div>`,
    onShow(el){
      const box = el.querySelector('.opts');
      box.querySelectorAll('.opt').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation(); if (box.classList.contains('done')) return; box.classList.add('done');
        const ok = b.dataset.ok === '1';
        box.querySelectorAll('.opt').forEach(o => o.classList.add(o.dataset.ok === '1' ? 'ok' : 'bad'));
        el.querySelector('.verdict').innerHTML = `<span class="pop" style="display:inline-block">${ok ? right : wrong}</span>`;
        Sound.sfx(ok ? 'win' : 'fail');
        if (ok){ const r = b.getBoundingClientRect(), f = el.getBoundingClientRect(); Fx.confetti({n:28, x:(r.left+r.width/2-f.left)/f.width, y:(r.top-f.top)/f.height}); }
        else b.classList.add('shake');
        finishInteractive();
      }));
    }};
}

function polarClock(byHour, peak, fg, acc){
  const mx = Math.max(...byHour) || 1, cx = 150, r0 = 34, R = 140; let p = '';
  const P = (rad, a) => `${(cx + rad*Math.cos(a)).toFixed(1)},${(cx + rad*Math.sin(a)).toFixed(1)}`;
  for (let h=0; h<24; h++){
    const a0 = (h/24)*Math.PI*2 - Math.PI/2 + .025, a1 = ((h+1)/24)*Math.PI*2 - Math.PI/2 - .025;
    const r = r0 + (R-r0) * Math.max(.06, byHour[h]/mx);
    p += `<path d="M${P(r0,a0)} L${P(r,a0)} A${r},${r} 0 0 1 ${P(r,a1)} L${P(r0,a1)} A${r0},${r0} 0 0 0 ${P(r0,a0)}Z" fill="${h===peak?acc:fg}" fill-opacity="${h===peak?1:.3}" style="animation-delay:${h*35}ms"/>`;
  }
  const lab = [0,6,12,18].map(h => { const a = (h/24)*Math.PI*2 - Math.PI/2; return `<text x="${(cx+19*Math.cos(a)).toFixed(1)}" y="${(cx+19*Math.sin(a)+4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="${fg}" opacity=".7">${h}</text>`; }).join('');
  return `<svg class="clock up t2" viewBox="0 0 300 300">${p}${lab}</svg>`;
}

const DOW_NOM = ['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'];
const TH = {   // [tło, tekst, akcent]
  ink:['#0b0b0f','#f4efe6','#c6ff2e'], indigo:['#140c33','#f4efe6','#ff7ab6'], blue:['#2a2aff','#ffffff','#c6ff2e'],
  lime:['#c6ff2e','#0b0b0f','#2a2aff'], orange:['#ff5a1f','#0b0b0f','#f4efe6'], night:['#0f0c2e','#f4efe6','#ff2e63'],
  pink:['#ff2e63','#ffffff','#c6ff2e'], cream:['#f4efe6','#0b0b0f','#2a2aff'], sun:['#ffd23f','#0b0b0f','#ff2e63'],
  forest:['#0c2418','#d8ffb0','#ff2e63'], blush:['#ffc6e5','#0b0b0f','#ff2e63'], space:['#05060f','#dfe6ff','#ffd23f'],
  lilac:['#7c4dff','#ffffff','#ffd23f'], green:['#00704a','#f4efe6','#c6ff2e'], cyan:['#9be7ff','#0b0b0f','#ff2e63'],
};
const slide = (theme, fx, ghost, html, extra = {}) => ({bg:TH[theme][0], fg:TH[theme][1], acc:TH[theme][2], fx, ghost, html, ...extra});

/* Porównania czasu: wybieramy trzy najbardziej „namacalne” (liczba między 2 a ~500) */
function equivalents(min){
  const h = min / 60, km = Math.round(h * 5);   // marsz ~5 km/h
  const places = [[300,'Krakowa'],[570,'Berlina'],[1050,'Wiednia… i z powrotem'],[1600,'Paryża'],[1800,'Rzymu'],[2300,'Madrytu'],[3200,'Lizbony'],[4500,'Kairu'],[7000,'Pekinu']];
  const place = [...places].reverse().find(p => km >= p[0]);
  const all = [
    {n: min / 686, e:'💍', t:'× cała trylogia „Władca Pierścieni” (wersje rozszerzone)'},
    {n: min / 540, e:'✈️', t:'× lot Warszawa → Nowy Jork'},
    {n: min / 95,  e:'⚽', t:'× mecz piłkarski z przerwą'},
    {n: min / 420, e:'📚', t:'× książka przeczytana od deski do deski'},
    {n: min / 3.5, e:'🎧', t:'× piosenka po 3,5 minuty'},
  ].map(x => ({...x, n: Math.round(x.n)})).filter(x => x.n >= 2 && x.n <= 600);
  // dni pracy na etacie są zawsze (8 h dziennie)
  const work = Math.floor(min / 480);
  const pick = (work >= 1 ? [{n: work, e:'💼', t:'× dzień pracy na etacie (8 h)'}] : []).concat(all.slice(0, work >= 1 ? 1 : 2));
  if (place) pick.push({n: km, e:'🚶', t:`km pieszo — dalej niż z Warszawy do ${place[1]}`});
  else if (all[2]) pick.push(all[2]);
  return pick.slice(0, 3);
}

function buildSlides(S, years){
  // Opowieść od pierwszego filmu roku do podsumowania. Na każdym slajdzie jedna rzecz i jeden obraz z danych.
  const L = [], yr = S.year === 'all' ? 'wszech czasów' : S.year, ys = S.year === 'all' ? '' : String(S.year);
  const hh = d => `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  const dk = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  // autor filmu: Instagram podaje go w eksporcie, TikTok tylko po rozpoznaniu
  // autor filmu jest tylko w eksporcie Instagrama
  const metaOf = x => x && x.user ? {u:x.user} : null;
  const all = S.year === 'all', Y0 = all && S.years ? S.years[0].y : null, Y1 = all && S.years ? S.years[S.years.length - 1].y : null;
  const dFull = d => `${dateNice(dk(d))} ${d.getFullYear()}`;

  // 1. start
  L.push(slide('ink', {b:'rings', e:0}, 'SCROLL', `
    <div class="kick up">Scroll Wrapped</div>
    <div class="disp d-xl up t1" style="color:var(--acc)${all ? ';font-size:clamp(64px,19vmin,120px)' : ''}">${ys ? Vis.odo(Number(ys)).replace(/&thinsp;/g,'') : `${Y0}–${String(Y1).slice(2)}`}</div>
    <div class="disp d-m up t2">${all ? `Wszystkie Twoje lata ${S.pf.na}.` : `Twój rok ${S.pf.na}.`}<br><em>Zaczynamy.</em></div>`));

  // 2. pierwszy film roku
  if (S.first && all){
    // pierwszy film w ogóle: data z rokiem i ile to już lat
    const m = metaOf(S.first), mo = Math.max(0, Math.round((Date.now() - S.first.date) / (30.44 * 864e5))), yrs = Math.floor(mo / 12), rest = mo % 12;
    L.push(slide('indigo', {b:'stars', e:0}, 'START', `
      <div class="kick up">Twój pierwszy film w historii</div>
      <div class="disp d-l up t1" style="color:var(--acc)">${dFull(S.first.date)}</div>
      <div class="disp d-s up t2">godz. ${hh(S.first.date)}. To było ${yrs ? `${yrs} ${plural(yrs,'rok','lata','lat')}${rest ? ` i ${rest} ${plural(rest,'miesiąc','miesiące','miesięcy')}` : ''}` : `${mo} ${plural(mo,'miesiąc','miesiące','miesięcy')}`} temu.</div>
      ${m ? `<div class="pill up t3">od ${at(m.u)}</div>` : ''}`));
  } else if (S.first){
    const m = metaOf(S.first);
    L.push(slide('indigo', {b:null, e:0}, 'START', `
      <div class="kick up">Pierwszy film roku</div>
      <div class="disp d-xl up t1" style="color:var(--acc)">${hh(S.first.date)}</div>
      <div class="disp d-s up t2">${dateNice(dk(S.first.date))}. ${S.first.date.getMonth() === 0 && S.first.date.getDate() === 1 && S.first.date.getHours() < 3 ? 'Nowy rok, stary nawyk 🥂' : 'Tak zaczęła się ta historia.'}</div>
      ${m ? `<div class="pill up t3">od ${at(m.u)}</div>` : ''}`));
  }

  // 3–4. liczba filmów
  if (S.watch){
    const n = S.watch, round = x => Math.max(100, Math.round(x/100)*100), hours = S.minutes/60;
    L.push(quiz({...Object.fromEntries(['bg','fg','acc'].map((k,i) => [k, TH.blue[i]])), kick:'Rozgrzewka', q:'Ile filmów przewinęło się przez Twój ekran?',
      options:[fmt(n), fmt(round(n*.55)), fmt(round(n*1.7))], correct:0, right:'Bingo 🎯', wrong:'Pudło 😬'}));
    const per = n > 60000 ? 100 : n > 20000 ? 50 : n > 6000 ? 20 : n > 1500 ? 5 : 1;
    L.push(slide('lime', {b:null, e:2, boom:1}, 'FILMY', `
      <div class="kick up">Obejrzane filmy</div>
      <div class="disp up t1" style="font-size:${fitSize(fmt(n), 21, 118)}">${Vis.odo(n)}</div>
      ${Vis.dots(n, per, '#0b0b0f', '#2a2aff')}
      <div class="body up t3">Każda kropka to ${per > 1 ? `${per} filmów` : 'jeden film'}. A ile to czasu? →</div>`));

    // 5. czas: stoper + doby jako zapełniające się kółka
    const totalMin = S.minutes, days = Math.floor(totalMin / 1440);
    L.push(slide('night', {b:null, e:2, boom:1, c: days >= 3 ? 1 : 0}, 'CZAS', `
      <div class="kick up">Czas z kciukiem na ekranie</div>
      <div class="stopwatch up t1" data-stopwatch="${Math.round(totalMin * 60)}">
        <span><b data-u="d">0</b><i>dni</i></span><span><b data-u="h">00</b><i>godz.</i></span><span><b data-u="m">00</b><i>min</i></span>
      </div>
      ${Vis.rings(totalMin)}
      <div class="disp d-s up t3">${days >= 1 ? `${fmt(days)} ${plural(days,'pełna doba','pełne doby','pełnych dób')} non stop.` : `Prawie ${fmt(totalMin / 60)} h non stop.`}</div>
      <div class="fine up t4">${S.wt.method === 'gaps' ? `liczone z odstępów między filmami w ${fmt(S.wt.sessions)} ${plural(S.wt.sessions,'sesji','sesjach','sesjach')}` : 'szacunek: ok. 30 s na film'}</div>`));

    // 6. porównania: trzy rzeczy, które zajęłyby tyle samo czasu
    const eq = equivalents(totalMin);
    if (eq.length) L.push(slide('sun', {b:null, e:1}, 'ALBO', `
      <div class="kick up">W tym samym czasie</div>
      <div class="disp d-m up t1">Ten czas to…</div>
      <div class="equiv">${eq.map((x, i) => `<div class="eq pop t${i * 2 + 2}" style="--r:${[-2, 1.5, -1][i]}deg"><span class="e">${x.e}</span><span class="n">${Vis.odo(x.n)}</span><span class="t">${x.t}</span></div>`).join('')}</div>`));

    // 7. przeciętny dzień: tarcza doby + procent czasu na jawie
    const yearDays = all ? (S.spanDays || Math.max(1, S.activeDays)) : (S.year % 4 ? 365 : 366);
    const awake = totalMin / (yearDays * 16 * 60), perHour = awake * 60;
    L.push(slide('orange', {b:null, e:1}, 'CODZIENNIE', `
      <div class="kick up">Przeciętny dzień</div>
      <div class="disp d-xl up t1">${Vis.odo(Math.round(S.minPerDay))}<span class="unit">min</span></div>
      <div class="body up t1">dziennie, ok. ${fmt(S.perDay)} filmów</div>
      ${Vis.minutes(S.minPerDay)}
      <div class="fine up t2">każdy kwadracik to minuta${S.minPerDay > 240 ? ' (pokazujemy pierwsze 4 godziny)' : ''}</div>
      <div class="disp d-s up t3">To ${perHour >= 1 ? `ok. ${fmt(perHour)} min` : 'niecała minuta'} z każdej godziny, kiedy nie śpisz.</div>
      <div class="awake up t4"><i style="--w:${Math.min(100, awake * 100).toFixed(2)}%"></i><span>${(awake * 100).toFixed(1).replace('.', ',')}% Twojego czasu na jawie w ${S.year === 'all' ? 'tym okresie' : S.year}</span></div>`));
  }

  // 6. najdłuższa sesja
  // TikTok + Instagram razem: quiz i podział czasu między aplikacjami
  if (S.split && S.split.tiktok.watch && S.split.instagram.watch){
    const t = S.split.tiktok, g = S.split.instagram, tot = t.minutes + g.minutes || 1, tp = Math.round(t.minutes / tot * 100);
    const win = t.minutes >= g.minutes ? 'TikTok' : 'Instagram', hhh = h => h == null ? '–' : String(h).padStart(2, '0') + ':00';
    L.push(quiz({...Object.fromEntries(['bg','fg','acc'].map((k,i) => [k, TH.lilac[i]])), kick:'Zgadnij', q:'Gdzie spędzasz więcej czasu?',
      options:[win, win === 'TikTok' ? 'Instagram' : 'TikTok', 'Mniej więcej po równo'], correct: Math.abs(tp - 50) <= 5 ? 2 : 0,
      right:'Dokładnie tak 🎯', wrong:'Niespodzianka 👀'}));
    L.push(slide('ink', {b:null, e:2, boom:1}, 'VS', `
      <div class="kick up">TikTok vs Instagram</div>
      <div class="disp d-l up t1">${Math.max(tp, 100 - tp)}% <em>to ${win}</em></div>
      <div class="vsbar up t2"><i class="tk" style="--w:${tp}%"><span>TikTok ${tp}%</span></i><i class="ig" style="--w:${100 - tp}%"><span>${100 - tp}% Instagram</span></i></div>
      <div class="vsgrid up t3">
        <div><b>${fmt(t.minutes / 60)} h</b><span>na TikToku · ${fmt(t.watch)} filmów · szczyt ${hhh(t.peakHour)}</span></div>
        <div><b>${fmt(g.minutes / 60)} h</b><span>na Instagramie · ${fmt(g.watch)} filmów · szczyt ${hhh(g.peakHour)}</span></div>
      </div>
      ${S.bothCreators && S.bothCreators[0] ? `<div class="pill up t4">${at(S.bothCreators[0].u)} oglądasz i tu, i tu</div>` : ''}`));
  }

  const LS = S.wt.longest;
  if (S.wt.method === 'gaps' && LS && LS.videos >= 10){
    L.push(slide('night', {b:null, e:2, boom:1}, 'SESJA', `
      <div class="kick up">Najdłuższa sesja</div>
      <div class="disp d-l up t1" style="color:var(--acc)">${fmtDur(LS.sec)}</div>
      <div class="disp d-s up t2">${fmt(LS.videos)} ${plural(LS.videos,'film','filmy','filmów')} bez przerwy.</div>
      ${Vis.day24(LS.start, LS.end, '#f4efe6', '#ff2e63')}
      <div class="body up t4" style="opacity:.8">${dateNice(dk(LS.start))}, ${hh(LS.start)}–${hh(LS.end)}${LS.start.getDate() !== LS.end.getDate() ? ', przez północ 🌙' : ''}.</div>`));
  }

  // 7–9. twórcy
  if (S.creators.length){
    const c1 = S.creators[0];
    if (S.creators.length >= 3) L.push(quiz({...Object.fromEntries(['bg','fg','acc'].map((k,i) => [k, TH.pink[i]])), kick:'Zgadnij', q:'Kto był u Ciebie najczęściej?',
      options:[at(c1.u), at(S.creators[1].u), at(S.creators[S.creators.length-1].u)], correct:0, right:'No jasne 💅', wrong:'Algorytm wie lepiej 👀'}));
    L.push(slide('ink', {b:'burst', e:2, boom:1, c:1}, 'OBSESJA', `
      <div class="kick up">Twój twórca nr 1</div>
      <div class="avatar pop t1">${esc(c1.u[0] || '?').toUpperCase()}</div>
      <div class="disp up t2" style="font-size:${fitSize('@'+c1.u, 14, 125)};color:var(--acc);word-break:break-all;line-height:.95">${at(c1.u)}</div>
      <div class="disp d-s up t3">${S.creatorBasis === 'watch' ? `${S.exact ? '' : 'ok. '}${fmt(c1.est)} filmów w tym roku.` : 'najczęściej w Twoich polubieniach.'}</div>
      ${c1.followKnown && !c1.follows ? `<div class="pill up t4">…a nawet tego konta nie obserwujesz 👀</div>` : ''}`, {acc:'#ff2e63'}));
    if (S.creators.length >= 3) L.push(slide('cream', {b:null, e:1}, 'TOP 5', `
      <div class="kick up">Twoja piątka</div>
      <div class="podium">${S.creators.map((c,i) => `<div class="rank up t${i+1}"><div class="n">${i+1}</div><div class="t">${at(c.u)}</div><div class="c">${S.creatorBasis==='watch' ? (S.exact ? '' : '~')+fmt(c.est) : ''}</div></div>`).join('')}</div>`));
  }

  // Instagram: relacje
  if (S.ig && S.ig.storyLikes){
    const [a, b] = S.ig.topStory;
    L.push(slide('indigo', {b:null, e:1}, 'RELACJE', `
      <div class="kick up">Relacje</div>
      <div class="disp d-xl up t1" style="color:var(--acc)">${Vis.odo(S.ig.storyLikes)}</div>
      <div class="disp d-s up t2">${plural(S.ig.storyLikes,'polubiona relacja','polubione relacje','polubionych relacji')}.</div>
      ${a ? `<div class="pill up t3">najczęściej ${at(a[0])}: ${fmt(a[1])}×</div>${b ? `<div class="body up t4" style="opacity:.8">potem ${at(b[0])} (${fmt(b[1])}×)</div>` : ''}` : ''}`));
  }

  // 10. tematy
  if (S.topics.length){
    const t1 = S.topics[0];
    L.push(slide('sun', {b:null, e:1}, 'FEED', `
      <div class="kick up">Twój feed</div>
      <div class="emoji-xl pop t1">${t1.e}</div>
      <div class="disp d-m up t2">${Math.round(t1.pct*100)}% to <em>${t1.l.toLowerCase()}</em>.</div>
      <div class="stack up t3">${S.topics.slice(0,5).map(t => `<i style="flex-basis:${t.pct*100}%" title="${esc(t.l)}"><span>${t.e}</span></i>`).join('')}</div>
      <div class="legend up t4">${S.topics.slice(0,5).map(t => `<span>${t.e} ${t.l} ${Math.round(t.pct*100)}%</span>`).join('')}</div>`));
  } else if (S.igTopics && S.igTopics.length >= 3){
    L.push(slide('sun', {b:null, e:1}, 'FEED', `
      <div class="kick up">Zdaniem algorytmu</div>
      <div class="disp d-m up t1">Interesują Cię: <em>${S.igTopics.slice(0,3).map(esc).join(', ')}</em>.</div>`));
  }

  if (S.watch){
    // 11. rok w kratkach + rekord
    // wszystkie lata: wyścig lat, zmiana złotej godziny, rekordy w historii
    if (all && S.years && S.years.length > 1){
      const ys2 = S.years, maxW = Math.max(...ys2.map(x => x.watch)), best = ys2.reduce((a, b) => b.watch > a.watch ? b : a);
      const lastFull = ys2.length > 2 ? ys2[ys2.length - 2] : null, prevFull = ys2.length > 2 ? ys2[ys2.length - 3] : null;
      const growth = lastFull && prevFull && prevFull.watch ? Math.round((lastFull.watch - prevFull.watch) / prevFull.watch * 100) : null;
      L.push(slide('lime', {b:null, e:2, boom:1}, 'LATA', `
        <div class="kick up">Rok po roku</div>
        <div class="disp d-m up t1"><em>${best.y}</em> był rekordowy.</div>
        <div class="race">${ys2.map((x, i) => `<div class="rr" style="--i:${i}"><span class="yy">${x.y}</span><i style="--w:${(x.watch / maxW * 100).toFixed(1)}%"${x.y === best.y ? ' class="top"' : ''}></i><span class="nn">${fmt(x.watch)}</span></div>`).join('')}</div>
        <div class="body up t4">${growth != null ? `W ${lastFull.y} ${growth >= 0 ? `o ${growth}% więcej filmów` : `o ${-growth}% mniej filmów`} niż w ${prevFull.y}.` : `Łącznie ${fmt(S.watch)} filmów w ${ys2.length} ${plural(ys2.length,'rok','lata','lat')}.`}</div>`));
      const h0 = ys2[0].peakHour, h1 = ys2[ys2.length - 1].peakHour, hs = h => String(h).padStart(2, '0') + ':00';
      L.push(slide('night', {b:'stars', e:1}, 'RYTM', `
        <div class="kick up">Jak zmieniał się Twój rytm</div>
        <div class="disp d-m up t1">${h0 === h1 ? `Od lat ta sama godzina: <em>${hs(h1)}</em>.` : `Z <em>${hs(h0)}</em> na <em>${hs(h1)}</em>.`}</div>
        <div class="rhythm">${ys2.map((x, i) => `<div class="rh pop t${Math.min(6, i + 2)}"><b>${hs(x.peakHour)}</b><span>${x.y}</span><i style="--p:${(x.peakHour / 23 * 100).toFixed(0)}%"></i></div>`).join('')}</div>
        <div class="body up t5" style="opacity:.8">${h1 >= 23 || h1 <= 3 ? 'Coraz później. Sowa w pełnej formie 🦉' : h1 > h0 ? 'Scrollowanie przesuwa się na później.' : h1 < h0 ? 'Scrollowanie przesuwa się na wcześniej.' : 'Stałość godna podziwu.'}</div>`));
    }
    if (all) L.push(slide('forest', {b:null, e:2, boom:1}, 'REKORD', `
      <div class="kick up">Rekordowy dzień w historii</div>
      <div class="disp d-xl up t1" style="color:var(--acc)">${Vis.odo(S.topDay[1])}</div>
      <div class="disp d-s up t2">filmów ${dateNice(S.topDay[0])} ${S.topDay[0].slice(0, 4)}.</div>
      ${S.topYM ? `<div class="pill up t3">najmocniejszy miesiąc: ${MONTHS[S.topYM.m].toLowerCase()} ${S.topYM.y} (${fmt(S.topYM.n)})</div>` : ''}`));
    if (S.year !== 'all') L.push(slide('forest', {b:null, e:2, boom:1}, String(S.year), `
      <div class="kick up">Twój rok dzień po dniu</div>
      ${Vis.heat(S.dayCounts, S.year, '#d8ffb0', '#ff2e63', S.topDay[0])}
      <div class="disp d-l up t2" style="color:var(--acc)">${Vis.odo(S.topDay[1])}</div>
      <div class="disp d-s up t3">filmów ${dateNice(S.topDay[0])}. Rekord roku.</div>`));

    // 12. miesiące
    const mx = Math.max(...S.byMonth) || 1;
    if (S.year !== 'all') L.push(slide('blush', {b:null, e:1}, MONTHS[S.peakMonth].toUpperCase(), `
      <div class="kick up">Miesiąc roku</div>
      <div class="disp d-l up t1">${MONTHS[S.peakMonth]}</div>
      <div class="bars tall up t2" style="--acc2:var(--acc)">${S.byMonth.map((v,i) => `<div class="b ${i===S.peakMonth?'top':''}"><span data-h="${Math.max(3,v/mx*100)}"></span><em>${M_SHORT[i]}</em></div>`).join('')}</div>
      <div class="body up t3">${fmt(S.byMonth[S.peakMonth])} filmów w jeden miesiąc.</div>`));

    // 13. złota godzina
    L.push(slide('night', {b:'stars', e:1}, 'GODZINA', `
      <div class="kick up">Złota godzina</div>
      <div class="disp d-l up t1" style="color:${TH.blue[2]}">${String(S.peakHour).padStart(2,'0')}:00</div>
      ${polarClock(S.byHour, S.peakHour, '#f4efe6', TH.blue[2])}
      <div class="body up t4">Wtedy kciuk pracuje najciężej.</div>`, {acc:TH.blue[2]}));

    // 14. najpóźniej w nocy
    if (S.lateNight) L.push(slide('space', {b:'stars', e:0}, 'NOC', `
      <div class="moon pop t1"></div>
      <div class="kick up">Najpóźniej w nocy</div>
      <div class="disp d-xl up t2" style="color:var(--acc)">${hh(S.lateNight.date)}</div>
      <div class="disp d-s up t3">${dateNice(dk(S.lateNight.date))}. ${S.lateNight.date.getHours() >= 3 ? 'Ptaki już śpiewały 🐦' : 'Jeszcze jeden i spać.'}</div>
      ${S.nightShare > .05 ? `<div class="body up t4" style="opacity:.75">${Math.round(S.nightShare*100)}% wszystkich filmów obejrzanych między 23:00 a 5:00.</div>` : ''}`));

    // 15. dzień tygodnia
    const md = Math.max(...S.byDow) || 1, order = [1,2,3,4,5,6,0];
    L.push(slide('lilac', {b:null, e:1}, DOW_SHORT[S.peakDow].toUpperCase(), `
      <div class="kick up">Ulubiony dzień</div>
      <div class="disp d-l up t1" style="text-transform:capitalize">${DOW_NOM[S.peakDow]}</div>
      <div class="bars up t2" style="--acc2:var(--acc);height:130px">${order.map(i => `<div class="b ${i===S.peakDow?'top':''}"><span data-h="${Math.max(4,S.byDow[i]/md*100)}"></span><em>${DOW_SHORT[i]}</em></div>`).join('')}</div>`));

    // 16. seria
    if (S.streak > 1) L.push(slide('green', {b:null, e:1}, 'SERIA', `
      <div class="kick up">Najdłuższa seria</div>
      <div class="disp d-xl up t1" style="color:var(--acc)">${Vis.odo(S.streak)}</div>
      <div class="disp d-s up t2">${plural(S.streak,'dzień','dni','dni')} z rzędu, codziennie choć jeden film.</div>
      <div class="streak up t3">${Array.from({length:Math.min(S.streak, 60)}, (_, i) => `<i style="animation-delay:${600 + i * 25}ms"></i>`).join('')}</div>
      ${S.streakEnd ? `<div class="body up t4" style="opacity:.75">Do ${dateNice(S.streakEnd)}.</div>` : ''}`));
  }

  // 17. polubienia
  if (S.likes){
    const every = S.watch ? Math.max(1, Math.round(S.watch/S.likes)) : 0;
    L.push(slide('pink', {b:null, e:2, boom:1}, '♥', `
      <div class="heart-xl pop t1">♥</div>
      <div class="kick up">Polubienia</div>
      <div class="disp d-xl up t2">${Vis.odo(S.likes)}</div>
      <div class="disp d-s up t3">${every > 1 ? `Serduszko dostał co ${every}. film.` : plural(S.likes,'polubienie','polubienia','polubień')}${S.favs ? ` ${fmt(S.favs)} zapisanych na później.` : ''}</div>`));
  }

  // Instagram: reklamy i posty między rolkami
  if (S.ig && (S.ig.ads || S.ig.postsSeen)){
    L.push(slide('sun', {b:null, e:1}, 'REKLAMY', `
      <div class="kick up">Między rolkami</div>
      ${S.ig.ads ? `<div class="disp d-xl up t1">${Vis.odo(S.ig.ads)}</div>
      <div class="disp d-s up t2">${plural(S.ig.ads,'reklama','reklamy','reklam')} w Twoim feedzie.</div>` : `<div class="disp d-xl up t1">${Vis.odo(S.ig.postsSeen)}</div><div class="disp d-s up t2">obejrzanych postów.</div>`}
      ${S.ig.topAds.length ? `<div class="body up t3">Najczęściej reklamowali się: ${S.ig.topAds.map(([u]) => `<b>${esc(u)}</b>`).join(', ')}.</div>` : ''}
      ${S.ig.ads && S.ig.postsSeen ? `<div class="pill up t4">do tego ${fmt(S.ig.postsSeen)} obejrzanych postów</div>` : ''}`));
  }
  // Instagram: Twoje publikacje
  if (S.ig){
    const o = S.ig.own, items = [['Posty', o.post], ['Relacje', o.story], ['Rolki', o.reel], ['Odobserwowane', S.ig.unfollowed]];
    if (items.some(x => x[1])) L.push(slide('cream', {b:null, e:1}, 'TY', `
      <div class="kick up">Po drugiej stronie ekranu</div>
      <div class="disp d-m up t1">A Ty też coś <em>wrzucasz</em>.</div>
      <div class="tiles4">${items.map(([l, v], i) => `<div class="ptile pop t${i + 2}" style="--r:${[-2, 1, 2, -1][i]}deg"><b>${Vis.odo(v)}</b><span>${l}</span></div>`).join('')}</div>`));
  }

  // 18. osoba roku
  if (S.people.length){
    const b = S.people[0];
    L.push(slide('blue', {b:null, e:1}, 'BFF', `
      <div class="kick up">Osoba roku</div>
      <div class="disp up t1" style="font-size:${fitSize(b.name, 15, 120)};word-break:break-word">${esc(b.name)}</div>
      ${Vis.duo(b.mine, b.total - b.mine, b.name, '#ffffff', '#c6ff2e')}
      <div class="disp d-s up t3">${fmt(b.total)} wiadomości${b.vids ? `, w tym ${fmt(b.vids)} filmików` : ''}.</div>`));
  }

  // 19. wyszukiwania
  if (S.topSearches.length){
    const t = S.topSearches[0][0];
    L.push(slide('cream', {b:null, e:1}, '?', `
      <div class="kick up">Najczęściej szukane</div>
      <div class="sbar up t1 z">🔎 <span class="typed" data-txt="${esc(t)}"></span><span class="caret"></span></div>
      <div class="z" style="margin-top:4px">${S.topSearches.slice(1,4).map(([q],i) => `<div class="rank up t${i+3}"><div class="n">${i+2}</div><div class="t">${esc(q)}</div></div>`).join('')}</div>`,
      {onShow(el){ const sp = el.querySelector('.typed'), s = sp.dataset.txt; let i = 0; setTimeout(() => { const iv = setInterval(() => { if (!sp.isConnected) return clearInterval(iv); sp.textContent = s.slice(0, ++i); if (i >= s.length) clearInterval(iv); }, 75); }, 500); }}));
  }

  // 20. emoji
  if (S.comments && S.topEmoji.length){
    L.push(slide('sun', {b:null, e:1}, '', `
      <div class="kick up">Emoji roku</div>
      <div class="emoji-xl pop t1" style="font-size:clamp(120px,40vmin,220px)">${S.topEmoji[0]}</div>
      <div class="disp d-s up t2">Najczęściej w ${fmt(S.comments)} ${plural(S.comments,'komentarzu','komentarzach','komentarzach')}${S.topEmoji[1] ? `, tuż przed ${S.topEmoji.slice(1,3).join(' ')}` : ''}.</div>`));
  }

  // 21. Ty vs reszta
  if (S.cmp && S.cmp.enough){
    const w = Math.max(1, Math.min(99, S.cmp.pct.watch));
    L.push(slide('cyan', {b:null, e:2}, 'VS', `
      <div class="kick up">Ty vs reszta</div>
      <div class="disp d-xl up t1" style="color:var(--acc)">${w >= 50 ? 'top ' + Math.max(1, 100 - w) : w}%</div>
      <div class="disp d-s up t2">${w >= 50 ? `Oglądasz więcej niż ${w}% osób.` : `${100-w}% osób ogląda więcej.`}</div>
      <div class="fine up t3">na tle ${fmt(S.cmp.n)} ${plural(S.cmp.n,'osoby','osób','osób')}</div>`));
  }

  // 22. typ (karta odwraca się)
  const p = S.persona;
  L.push(slide('ink', {b:'burst', e:2, boom:1}, 'TY', `
    <div class="kick up">Twój typ</div>
    <div class="flip"><div class="flip-in">
      <div class="face back">?</div>
      <div class="face front"><div style="font-size:72px;line-height:1">${p.emoji}</div><div class="disp d-m" style="margin:12px 0 8px;line-height:.9">${p.name}</div><div class="body">${p.desc}</div></div>
    </div></div>`));

  // 23. podsumowanie
  L.push(slide('blue', {b:null, e:1, c:1}, ys, `
    <div class="kick up">Scroll Wrapped ${yr}</div>
    <div class="poster up t1 z">
      <div class="pr"><span>Filmy</span><span>${fmt(S.watch)}</span></div>
      <div class="pr"><span>Czas</span><span>~${fmt(S.minutes/60)} h</span></div>
      ${S.creators[0] ? `<div class="pr"><span>Twórca nr 1</span><span>${at(S.creators[0].u)}</span></div>` : ''}
      ${S.topics[0] ? `<div class="pr"><span>Temat</span><span>${S.topics[0].e} ${S.topics[0].l}</span></div>` : ''}
      ${LS && S.wt.method === 'gaps' ? `<div class="pr"><span>Najdłuższa sesja</span><span>${fmtDur(LS.sec)}</span></div>` : ''}
      <div class="pr"><span>Typ</span><span>${p.emoji} ${p.name}</span></div>
    </div>
    <div class="endbtns up t2 z">
      <button class="btn" id="saveBtn">Zapisz kartę ↓</button>
      ${API ? `<button class="btn alt" id="linkBtn">Link ↗</button>` : ''}
      <button class="btn alt" id="replayBtn">Od nowa</button>
      ${years.length > 1 ? `<select id="yearSel"><option value="all">Wszystkie lata</option>${years.map(y => `<option value="${y}" ${y===S.year?'selected':''}>${y}</option>`).join('')}</select>` : ''}
    </div>`, {final:true, onShow(el){
      el.querySelector('#saveBtn').onclick = e => { e.stopPropagation(); saveCard(STATS); };
      el.querySelector('#replayBtn').onclick = e => { e.stopPropagation(); startStory(STATS); };
      const lb = el.querySelector('#linkBtn'); if (lb) lb.onclick = e => { e.stopPropagation(); shareLink(STATS, lb); };
      const sel = el.querySelector('#yearSel'); if (sel) sel.onchange = e => { const v = e.target.value; prepare(v === 'all' ? 'all' : Number(v)); };
    }}));
  return L;
}
