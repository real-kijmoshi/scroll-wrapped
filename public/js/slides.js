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
  return {bg,fg,acc,interactive:true, fx:{b:'grid',e:1}, html:`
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
        if (ok){ const r = b.getBoundingClientRect(), f = el.getBoundingClientRect(); Fx.confetti({n:70, x:(r.left+r.width/2-f.left)/f.width, y:(r.top-f.top)/f.height}); }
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

function buildSlides(S, years){
  const L = [], yr = S.year === 'all' ? 'wszech czasów' : S.year, ys = S.year === 'all' ? '' : String(S.year);

  L.push({fx:{b:'rings',e:0}, bg:C.ink, fg:C.cream, acc:C.lime, html:`
    ${marquee('TWÓJ ROK '+S.pf.na.toUpperCase(), C.lime, C.ink, 'top:14%', -7)}
    ${marquee('SCROLL WRAPPED '+ys, C.pink, '#fff', 'bottom:10%', 5, true)}
    <div class="z" style="margin-top:30px">
      <div class="disp d-xl clip" style="color:${C.lime}">${ys || 'ALL'}</div>
      <div class="disp d-m up t2" style="margin-top:10px">${S.username ? at(S.username) : 'Hej Ty'},<br><em>dużo</em> scrollowania za Tobą.</div>
      <div class="body up t3" style="margin-top:12px;opacity:.8">Zebraliśmy dowody.</div>
    </div>`});

  if (S.watch){
    const n = S.watch, round = x => Math.max(100, Math.round(x/100)*100);
    L.push(quiz({bg:C.blue, fg:'#fff', acc:C.lime, kick:'Rozgrzewka', q:'Ile filmów przewinęło się przez Twój ekran w tym roku?',
      options:[fmt(n), fmt(round(n*.55)), fmt(round(n*1.7))], correct:0,
      right:'Bingo. Znasz się aż za dobrze 🎯', wrong:'Pudło 😬 Prawda boli…'}));
    const hours = S.minutes/60, hp = hours/19.7, work = hours/8;
    L.push({fx:{b:'burst',e:2,c:1,boom:1}, bg:C.lime, fg:C.ink, acc:C.pink, html:`
      <div class="kick up">Obejrzane filmy</div>
      <div class="disp slam" style="font-size:${fitSize(fmt(n), 21, 118)}">${count(n)}</div>
      <div class="disp d-s up t2">To ok. <span class="hl">${fmt(hours)} ${plural(hours,'godzina','godziny','godzin')}</span> z kciukiem na ekranie.</div>
      <div class="body up t3">${hp >= 1 ? `W tym czasie można obejrzeć całą sagę o Harrym Potterze <b>${fmt(hp)}×</b>` : `To jak ${fmt(hours*60/105)} filmów kinowych`} albo przepracować <b>${fmt(work)} ${plural(work,'dzień','dni','dni')}</b> na etacie.</div>
      <div class="fine up t4">*${S.wt.method === 'gaps' ? `liczone z odstępów między filmami, ${fmt(S.wt.sessions)} ${plural(S.wt.sessions,'sesja','sesje','sesji')}` : `szacunek ~${AVG_SEC} s na film (zbyt zgrubne znaczniki czasu)`} · ${fmt(S.activeDays)} ${plural(S.activeDays,'aktywny dzień','aktywne dni','aktywnych dni')}</div>
      ${star(C.pink, `${fmt(n/Math.max(1,S.activeDays))}<br><small style="font-size:11px">dziennie</small>`, 116, 'right:-10px;top:64px', 24, '#fff')}`});
  }

  if (S.creators.length){
    const c1 = S.creators[0];
    if (S.creators.length >= 3){
      L.push(quiz({bg:C.pink, fg:'#fff', acc:C.lime, kick:'Zgadnij', q:'Kto był u Ciebie na ekranie najczęściej?',
        options:[at(c1.u), at(S.creators[1].u), at(S.creators[S.creators.length-1].u)], correct:0,
        right:'No jasne, że tak 💅', wrong:'Hmm, algorytm wie lepiej 👀'}));
    }
    const th = c1.th.length ? c1.th.concat([null,null,null]).slice(0,3) : [null,null,null];
    L.push({fx:{b:'orbs',e:2,c:1,boom:1}, bg:C.ink, fg:'#fff', acc:C.pink, html:`
      <div class="kick up">Twój twórca nr 1</div>
      <div class="thumbs">${th.map((t,i) => `<div class="thumb pop t${i+1}" style="--r:${[-8,3,10][i]}deg;${t ? `background-image:url('${esc(t)}')` : ''}">${t ? '' : ['🎬','✨','🔥'][i]}</div>`).join('')}</div>
      <div class="disp up t3" style="font-size:${fitSize('@'+c1.u, 14, 125)};color:${C.pink};word-break:break-all;line-height:.95">${at(c1.u)}</div>
      <div class="body up t4">${c1.n && c1.n.toLowerCase() !== c1.u.toLowerCase() ? esc(c1.n)+' · ' : ''}${S.creatorBasis === 'watch' ? `${S.exact ? '' : 'ok. '}<b>${fmt(c1.est)}</b> obejrzanych filmów w tym roku.` : `najczęściej pojawia się w Twoich polubieniach.`}</div>
      ${c1.followKnown && !c1.follows ? `<div class="up t5"><span class="badge">…a nawet tego konta nie obserwujesz 👀</span></div>` : ''}`});
    if (S.creators.length >= 2){
      L.push({fx:{b:'stripes',e:1}, bg:C.cream, fg:C.ink, acc:C.blue, html:`
        <div class="kick up">Twoja piątka</div>
        <div class="disp d-m up t1">Ludzie, którzy <em>mieszkają</em> ${S.pf.w}</div>
        <div class="z" style="margin-top:6px">${S.creators.map((c,i) => `<div class="rank up t${i+2}"><div class="n">${i+1}</div><div class="t">${at(c.u)}</div><div class="c">${S.creatorBasis==='watch' ? (S.exact ? '' : '~')+fmt(c.est)+' filmów' : ''}</div></div>`).join('')}</div>
        <div class="fine up t6">${S.exact ? `Na podstawie ${fmt(S.resolved)} ${S.creatorBasis === 'watch' ? 'obejrzanych filmów' : 'polubień'}.` : `Na podstawie próbki ${fmt(S.resolved)} rozpoznanych filmów.`}</div>`});
    }
  } else if (S.newFollowNames.length){
    L.push({fx:{b:'stripes',e:1}, bg:C.cream, fg:C.ink, acc:C.blue, html:`
      <div class="kick up">Nowi w Twoim życiu</div>
      <div class="disp d-m up t1">Obserwowane konta: <span class="hl">+${fmt(S.newFollowing)}</span> w tym roku</div>
      <div class="z">${S.newFollowNames.slice(0,5).map((u,i) => `<div class="rank up t${i+2}"><div class="n">${i+1}</div><div class="t">${at(u)}</div></div>`).join('')}</div>
      <div class="fine up t6">Ostatnio zaobserwowane. Twórców, których naprawdę oglądasz, nie udało się rozpoznać.</div>`});
  }

  if (!S.topics.length && S.igTopics && S.igTopics.length >= 3){
    L.push({fx:{b:'dots',e:1}, bg:C.orange, fg:C.ink, acc:C.cream, html:`
      <div class="kick up">Zdaniem algorytmu</div>
      <div class="disp d-m up t1">Instagram uważa, że <em>kręci Cię</em>…</div>
      <div class="chips up t2" style="gap:9px">${S.igTopics.map((t,i) => `<span class="chip pop t${Math.min(6,i+2)}" style="font-size:${i < 3 ? 20 : 15}px;--r:${(i%3-1)*3}deg">${esc(t)}</span>`).join('')}</div>
      <div class="fine up t6">Lista zainteresowań z eksportu Instagrama.</div>`});
  }

  if (S.topics.length){
    const t1 = S.topics[0];
    L.push({fx:{b:'dots',e:1}, bg:C.orange, fg:C.ink, acc:C.cream, html:`
      <div class="kick up">Twój feed w tym roku</div>
      <div class="disp d-m up t1">${Math.round(t1.pct*100)}% to <em>${t1.l.toLowerCase()}</em> ${t1.e}</div>
      <div class="z" style="display:flex;flex-direction:column;gap:12px;margin-top:4px">${S.topics.map((t,i) => `<div class="topic up t${i+2}"><div class="lb">${t.e} ${t.l}</div><div class="pc">${Math.round(t.pct*100)}%</div><div class="tr"><i data-w="${Math.max(4,t.pct*100)}"></i></div></div>`).join('')}</div>
      ${S.topTags.length ? `<div class="chips up t6">${S.topTags.slice(0,6).map(t => `<span class="chip">#${esc(t)}</span>`).join('')}</div>` : ''}`});
  }

  const LS = S.wt.longest;
  if (S.wt.method === 'gaps' && LS && LS.videos >= 10){
    const hh = d => `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    const k = `${LS.start.getFullYear()}-${String(LS.start.getMonth()+1).padStart(2,'0')}-${String(LS.start.getDate()).padStart(2,'0')}`;
    L.push({fx:{b:'grid',e:2,boom:1}, bg:C.ink, fg:C.cream, acc:C.pink, html:`
      <div class="kick up">Najdłuższa sesja</div>
      <div class="disp d-l slam t1" style="color:${C.pink}">${fmtDur(LS.sec)}</div>
      <div class="disp d-s up t2">bez odkładania telefonu. <em>${fmt(LS.videos)} ${plural(LS.videos,'film','filmy','filmów')}</em> z rzędu.</div>
      <div class="body up t3">${dateNice(k)}, od ${hh(LS.start)} do ${hh(LS.end)}.${LS.start.getDate() !== LS.end.getDate() ? ' Tak, przez północ. 🌙' : ''}</div>
      <div class="grid2 up t4">
        <div class="tile"><b>${fmt(S.wt.median)} s</b><span>na jeden film (mediana)</span></div>
        <div class="tile"><b>${fmtDur(S.wt.avgSession)}</b><span>średnia sesja</span></div>
      </div>
      <div class="body up t5" style="opacity:.8">${S.wt.median <= 15 ? 'Kciuk szybszy niż myśl. Ledwo zaczyna się film, a Ty już dalej.' : S.wt.median >= 40 ? 'Oglądasz do końca. Twórcy Cię kochają.' : 'Ani za szybko, ani za wolno. Złoty środek.'}</div>`});
  }

  if (S.watch){
    L.push({fx:{b:'stars',e:1}, bg:C.night, fg:'#fff', acc:C.lime, html:`
      <div class="kick up">Złota godzina</div>
      <div class="disp d-l up t1">Twój kciuk szczytuje o <span style="color:${C.lime}">${String(S.peakHour).padStart(2,'0')}:00</span></div>
      ${polarClock(S.byHour, S.peakHour, '#fff', C.lime)}
      <div class="body up t4">${S.nightShare > .1 ? `<b>${Math.round(S.nightShare*100)}%</b> filmów obejrzanych między 23:00 a 5:00. Sen jest przereklamowany? 😴` : 'Całkiem zdrowy rytm. Szanujemy.'}</div>`});

    const mx = Math.max(...S.byMonth) || 1;
    L.push({fx:{b:'burst',e:2,boom:1}, bg:C.blush, fg:C.ink, acc:C.pink, html:`
      <div class="kick up">Rekord</div>
      <div class="disp d-xl slam t1" style="color:${C.pink}">${count(S.topDay[1])}</div>
      <div class="disp d-s up t2">filmów <em>jednego dnia</em>: ${dateNice(S.topDay[0])}. Co tam się działo?</div>
      ${S.year !== 'all' ? `<div class="body up t3" style="margin-top:8px">A najmocniejszy miesiąc? <b>${MONTHS[S.peakMonth]}</b> (${fmt(S.byMonth[S.peakMonth])} filmów).</div>
      <div class="bars up t4" style="--acc2:${C.pink}">${S.byMonth.map((v,i) => `<div class="b ${i===S.peakMonth?'top':''}"><span data-h="${Math.max(4,v/mx*100)}"></span><em>${M_SHORT[i]}</em></div>`).join('')}</div>` : ''}`});

    const md = Math.max(...S.byDow) || 1, order = [1,2,3,4,5,6,0];
    L.push({fx:{b:'rings',e:1}, bg:C.green, fg:C.cream, acc:C.lime, html:`
      ${S.streak > 1 ? `<div class="kick up">Najdłuższa seria</div>
      <div class="disp d-xl clip t1" style="color:${C.lime}">${S.streak}</div>
      <div class="disp d-s up t2">${plural(S.streak,'dzień','dni','dni')} z rzędu bez ani jednej przerwy ${S.pf.od}</div>` : ''}
      <div class="body up t3" style="margin-top:10px">Najwięcej scrollujesz w <b>${DOW_ACC[S.peakDow]}</b>.</div>
      <div class="bars up t4" style="height:110px;--acc2:${C.lime}">${order.map(i => `<div class="b ${i===S.peakDow?'top':''}"><span data-h="${Math.max(4,S.byDow[i]/md*100)}"></span><em>${DOW_SHORT[i]}</em></div>`).join('')}</div>`});
  }

  if (S.likes || S.favs){
    const every = S.likes && S.watch ? Math.max(1, Math.round(S.watch/S.likes)) : 0;
    const hearts = Array.from({length:14}, (_,i) => `<span class="heart" style="left:${(i*7.3)%100}%;animation-duration:${5+(i%5)}s;animation-delay:${-(i*.7)}s">${['❤️','🤍','💖','❤️‍🔥'][i%4]}</span>`).join('');
    L.push({fx:{b:null,e:2,boom:1}, bg:C.pink, fg:'#fff', acc:C.ink, html:`${hearts}
      <div class="kick up z">Serduszka</div>
      <div class="disp d-xl slam t1 z">${count(S.likes)}</div>
      <div class="disp d-s up t2 z">${plural(S.likes,'polubienie','polubienia','polubień')}${every ? `, czyli <em>co ${every}.</em> film dostał serduszko` : ''}</div>
      <div class="body up t3 z">${fmt(S.favs)} filmów zapisanych „na później”${S.shares ? ` i ${fmt(S.shares)} udostępnionych dalej` : ''}. Ktoś je potem w ogóle obejrzał? 🤔</div>`});
  }

  if (S.people.length){
    const b = S.people[0], meP = b.total ? Math.round(b.mine/b.total*100) : 50;
    L.push({fx:{b:'orbs',e:1}, bg:C.lilac, fg:'#fff', acc:C.blush, html:`
      ${marquee(S.pf.bff, C.blush, C.ink, 'top:8%', -4)}
      <div class="kick up z" style="margin-top:40px">Osoba roku</div>
      <div class="disp up t1 z" style="font-size:${fitSize(b.name, 17, 130)};word-break:break-all">${esc(b.name)}</div>
      <div class="disp d-s up t2 z">${fmt(b.total)} wiadomości${b.vids ? ` i <span class="hl">${fmt(b.vids)} wysłanych filmików</span>` : ''}</div>
      <div class="split up t3 z"><div style="flex-basis:${meP}%;background:${C.blush};color:${C.ink}">Ty ${meP}%</div><div style="flex-basis:${100-meP}%">${100-meP}%</div></div>
      <div class="body up t4 z">${meP > 55 ? 'Ty piszesz więcej. Ktoś tu jest zaangażowany 😌' : meP < 45 ? `${esc(b.name)} pisze więcej. Ktoś tu jest uwielbiany 😌` : 'Idealna równowaga. Duet doskonały.'}${b.emoji ? ` Wasze emoji: <span style="font-size:1.4em">${b.emoji}</span>` : ''}${b.late > 20 ? ` · ${fmt(b.late)} wiadomości po 23:00 🌙` : ''}</div>
      ${S.people.length > 1 ? `<div class="body up t5 z" style="opacity:.85">Dalej na podium: ${S.people.slice(1,3).map(p => `<b>${esc(p.name)}</b> (${fmt(p.total)})`).join(', ')}</div>` : ''}`});
  }

  if (S.topSearches.length){
    const t = S.topSearches[0][0];
    L.push({fx:{b:'grid',e:1}, bg:'#ffffff', fg:C.ink, acc:C.blue, html:`
      <div class="kick up">Wyszukiwania</div>
      <div class="disp d-m up t1">${fmt(S.searches)} ${plural(S.searches,'wyszukiwanie','wyszukiwania','wyszukiwań')}. Lupka zna Cię <em>lepiej niż ktokolwiek</em>.</div>
      <div class="sbar up t2 z">🔎 <span class="typed" data-txt="${esc(t)}"></span><span class="caret"></span></div>
      <div class="z" style="margin-top:4px">${S.topSearches.slice(1).map(([s,c],i) => `<div class="rank up t${i+3}"><div class="n">${i+2}</div><div class="t">${esc(s)}</div><div class="c">${c}×</div></div>`).join('')}</div>`,
      onShow(el){ const sp = el.querySelector('.typed'), s = sp.dataset.txt; let i = 0; setTimeout(() => { const iv = setInterval(() => { if (!sp.isConnected) return clearInterval(iv); sp.textContent = s.slice(0, ++i); Sound.sfx('type'); if (i >= s.length) clearInterval(iv); }, 75); }, 600); }});
  }

  if (S.comments){
    L.push({fx:{b:null,e:1,boom:1}, bg:C.sun, fg:C.ink, acc:C.pink, html:`
      ${S.topEmoji.length ? `<div class="emojibg">${S.topEmoji.slice(0,3).join('').repeat(60)}</div>` : ''}
      <div class="kick up z">W komentarzach</div>
      <div class="disp d-xl slam t1 z">${count(S.comments)}</div>
      <div class="disp d-s up t2 z">${plural(S.comments,'komentarz','komentarze','komentarzy')} pod cudzymi filmami</div>
      ${S.topEmoji.length ? `<div class="body up t3 z">Twoje emoji roku:</div><div class="z pop t4" style="font-size:clamp(56px,16vmin,96px);--r:-4deg">${S.topEmoji.slice(0,3).join(' ')}</div>` : ''}
      ${S.topWords.length ? `<div class="chips up t5 z">${S.topWords.map(w => `<span class="chip" style="background:#fff">${esc(w)}</span>`).join('')}</div>` : ''}`});
  }

  if (S.cmp && S.cmp.enough){
    const k = S.cmp, w = k.pct.watch, hh = String(S.peakHour).padStart(2,'0');
    const rows = [['Filmy','watch'],['Polubienia','likes'],['Komentarze','comments'],['Wyszukiwania','searches'],['Seria dni','streak']].filter(([,m]) => k.pct[m] != null);
    const fan = (k.creatorFans || []).sort((a,b) => b.n - a.n)[0];
    L.push({fx:{b:'stripes',e:2,c:1}, bg:C.cyan, fg:C.ink, acc:C.pink, html:`
      <div class="kick up">Ty vs reszta</div>
      <div class="disp d-m up t1">${w >= 50 ? `Oglądasz więcej niż <span class="hl">${w}%</span> osób` : `<span class="hl">${100-w}%</span> osób ogląda więcej. <em>Balans</em> to Twoja supermoc.`}</div>
      <div class="vs up t2">${rows.map(([l,m]) => `<div class="vr"><span>${l}</span><b>${k.pct[m] >= 50 ? 'top '+Math.max(1,100-k.pct[m])+'%' : 'poniżej średniej'}</b><div class="tr"><i data-left="${k.pct[m]}"></i></div></div>`).join('')}</div>
      <div class="body up t4">${k.peakHourShare < 25 ? `Tylko ${k.peakHourShare}% osób ma złotą godzinę o ${hh}:00.` : `${k.peakHourShare}% osób też najwięcej scrolluje o ${hh}:00.`}${fan ? ` ${at(fan.u)} jest w top 5 u ${fmt(fan.n)} ${plural(fan.n,'innej osoby','innych osób','innych osób')}.` : ''}</div>
      <div class="fine up t5">Na tle ${fmt(k.n)} ${plural(k.n,'osoby','osób','osób')}, które sprawdziły swój ${S.year}${k.demo ? ' (w demo: dane przykładowe)' : ''}.</div>`});
  }

  const p = S.persona;
  L.push({fx:{b:'burst',e:2,c:1,boom:1}, bg:C.ink, fg:C.cream, acc:C.lime, html:`
    <div class="kick up">Twój typ scrollera</div>
    <div class="card pop t1" style="--r:-3deg">
      <div style="font-size:72px;line-height:1">${p.emoji}</div>
      <div class="disp d-m" style="margin:8px 0 6px;line-height:.9">${p.name}</div>
      <div class="body" style="margin-bottom:12px">${p.desc}</div>
      ${S.watch ? `<div class="tr"><span>Złota godzina</span><span>${String(S.peakHour).padStart(2,'0')}:00</span></div>` : ''}
      ${S.topics[0] ? `<div class="tr"><span>Żywioł</span><span>${S.topics[0].e} ${S.topics[0].l}</span></div>` : ''}
      ${S.creators[0] ? `<div class="tr"><span>Obsesja</span><span>${at(S.creators[0].u)}</span></div>` : ''}
      ${S.people[0] ? `<div class="tr"><span>Wspólnik</span><span>${esc(S.people[0].name)}</span></div>` : ''}
    </div>`});

  L.push({fx:{b:'rings',e:1,c:1}, bg:C.blue, fg:'#fff', acc:C.lime, final:true, html:`
    <div class="kick up">Scroll Wrapped ${yr}</div>
    <div class="disp d-m up t1" style="word-break:break-all">${S.username ? at(S.username) : 'Twój rok'}</div>
    <div class="poster up t2 z">
      <div class="pr"><span>Filmy</span><span>${fmt(S.watch)}</span></div>
      <div class="pr"><span>Czas</span><span>~${fmt(S.minutes/60)} h</span></div>
      ${S.creators[0] ? `<div class="pr"><span>Twórca nr 1</span><span>${at(S.creators[0].u)}</span></div>` : ''}
      ${S.topics[0] ? `<div class="pr"><span>Temat</span><span>${S.topics[0].e} ${S.topics[0].l}</span></div>` : ''}
      ${S.people[0] ? `<div class="pr"><span>BFF</span><span>${esc(S.people[0].name)}</span></div>` : ''}
      <div class="pr"><span>Polubienia</span><span>${fmt(S.likes)}</span></div>
      <div class="pr"><span>Typ</span><span>${p.emoji} ${p.name}</span></div>
    </div>
    <div class="endbtns up t3 z">
      <button class="btn" id="saveBtn">Zapisz kartę ↓</button>
      ${API && !DEMO ? `<button class="btn alt" id="linkBtn">Link ↗</button>` : ''}
      <button class="btn alt" id="replayBtn">Od nowa</button>
      ${years.length > 1 ? `<select id="yearSel"><option value="all">Wszystkie lata</option>${years.map(y => `<option value="${y}" ${y===S.year?'selected':''}>${y}</option>`).join('')}</select>` : ''}
    </div>`,
    onShow(el){
      el.querySelector('#saveBtn').onclick = e => { e.stopPropagation(); saveCard(STATS); };
      el.querySelector('#replayBtn').onclick = e => { e.stopPropagation(); startStory(STATS); };
      const lb = el.querySelector('#linkBtn'); if (lb) lb.onclick = e => { e.stopPropagation(); shareLink(STATS, lb); };
      const sel = el.querySelector('#yearSel'); if (sel) sel.onchange = e => { const v = e.target.value; prepare(v === 'all' ? 'all' : Number(v)); };
    }});
  return L;
}

