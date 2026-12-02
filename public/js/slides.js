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

function buildSlides(S, years){
  // Zasada: jedna główna rzecz na slajd, jedno zdanie pod nią, najwyżej jeden mały element.
  const L = [], yr = S.year === 'all' ? 'wszech czasów' : S.year, ys = S.year === 'all' ? '' : String(S.year);
  const hh = d => `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

  L.push({fx:{b:'rings',e:0}, bg:C.ink, fg:C.cream, acc:C.lime, html:`
    <div class="disp d-xl clip" style="color:${C.lime}">${ys || 'ALL'}</div>
    <div class="disp d-m up t2">Twój rok ${S.pf.na}.</div>`});

  if (S.watch){
    const n = S.watch, round = x => Math.max(100, Math.round(x/100)*100), hours = S.minutes/60;
    L.push(quiz({bg:C.blue, fg:'#fff', acc:C.lime, kick:'Rozgrzewka', q:'Ile filmów przewinęło się przez Twój ekran w tym roku?',
      options:[fmt(n), fmt(round(n*.55)), fmt(round(n*1.7))], correct:0,
      right:'Bingo 🎯', wrong:'Pudło 😬'}));
    L.push({fx:{b:null,e:2,boom:1}, bg:C.lime, fg:C.ink, acc:C.pink, html:`
      <div class="kick up">Obejrzane filmy</div>
      <div class="disp slam" style="font-size:${fitSize(fmt(n), 21, 118)}">${count(n)}</div>
      <div class="disp d-s up t2">czyli ok. <span class="hl">${fmt(hours)} ${plural(hours,'godzina','godziny','godzin')}</span> scrollowania.</div>`});
  }

  const LS = S.wt.longest;
  if (S.wt.method === 'gaps' && LS && LS.videos >= 10){
    L.push({fx:{b:null,e:2,boom:1}, bg:C.ink, fg:C.cream, acc:C.pink, html:`
      <div class="kick up">Najdłuższa sesja</div>
      <div class="disp d-l slam t1" style="color:${C.pink}">${fmtDur(LS.sec)}</div>
      <div class="disp d-s up t2">${fmt(LS.videos)} ${plural(LS.videos,'film','filmy','filmów')} bez przerwy, ${dateNice(dayKey(LS.start))} od ${hh(LS.start)}.</div>`});
  }

  if (S.creators.length){
    const c1 = S.creators[0];
    if (S.creators.length >= 3){
      L.push(quiz({bg:C.pink, fg:'#fff', acc:C.lime, kick:'Zgadnij', q:'Kto był u Ciebie najczęściej?',
        options:[at(c1.u), at(S.creators[1].u), at(S.creators[S.creators.length-1].u)], correct:0,
        right:'No jasne 💅', wrong:'Algorytm wie lepiej 👀'}));
    }
    L.push({fx:{b:null,e:2,boom:1}, bg:C.ink, fg:'#fff', acc:C.pink, html:`
      <div class="kick up">Twój twórca nr 1</div>
      <div class="disp slam t1" style="font-size:${fitSize('@'+c1.u, 14, 125)};color:${C.pink};word-break:break-all;line-height:.95">${at(c1.u)}</div>
      <div class="disp d-s up t2">${S.creatorBasis === 'watch' ? `${S.exact ? '' : 'ok. '}${fmt(c1.est)} obejrzanych filmów.` : 'najczęściej w Twoich polubieniach.'}${c1.followKnown && !c1.follows ? ' I nawet nie obserwujesz 👀' : ''}</div>`});
    if (S.creators.length >= 3){
      L.push({fx:{b:null,e:1}, bg:C.cream, fg:C.ink, acc:C.blue, html:`
        <div class="kick up">Twoja piątka</div>
        <div class="z" style="margin-top:6px">${S.creators.map((c,i) => `<div class="rank up t${i+1}"><div class="n">${i+1}</div><div class="t">${at(c.u)}</div></div>`).join('')}</div>`});
    }
  }

  if (S.topics.length){
    const t1 = S.topics[0];
    L.push({fx:{b:null,e:1}, bg:C.orange, fg:C.ink, acc:C.cream, html:`
      <div class="kick up">Twój feed</div>
      <div class="disp d-m up t1">${Math.round(t1.pct*100)}% to <em>${t1.l.toLowerCase()}</em> ${t1.e}</div>
      <div class="z" style="display:flex;flex-direction:column;gap:12px;margin-top:8px">${S.topics.slice(1,4).map((t,i) => `<div class="topic up t${i+2}"><div class="lb">${t.e} ${t.l}</div><div class="pc">${Math.round(t.pct*100)}%</div><div class="tr"><i data-w="${Math.max(4,t.pct*100)}"></i></div></div>`).join('')}</div>`});
  } else if (S.igTopics && S.igTopics.length >= 3){
    L.push({fx:{b:null,e:1}, bg:C.orange, fg:C.ink, acc:C.cream, html:`
      <div class="kick up">Zdaniem algorytmu</div>
      <div class="disp d-m up t1">Interesują Cię: <em>${S.igTopics.slice(0,3).map(esc).join(', ')}</em>.</div>`});
  }

  if (S.watch){
    L.push({fx:{b:null,e:1}, bg:C.night, fg:'#fff', acc:C.lime, html:`
      <div class="kick up">Złota godzina</div>
      <div class="disp d-l up t1">${String(S.peakHour).padStart(2,'0')}:00</div>
      ${polarClock(S.byHour, S.peakHour, '#fff', C.lime)}
      <div class="body up t4">${S.nightShare > .15 ? `${Math.round(S.nightShare*100)}% filmów po 23:00.` : 'Wtedy oglądasz najwięcej.'}</div>`});

    L.push({fx:{b:null,e:2,boom:1}, bg:C.blush, fg:C.ink, acc:C.pink, html:`
      <div class="kick up">Rekordowy dzień</div>
      <div class="disp d-xl slam t1" style="color:${C.pink}">${count(S.topDay[1])}</div>
      <div class="disp d-s up t2">filmów ${dateNice(S.topDay[0])}.</div>`});

    if (S.streak > 1) L.push({fx:{b:null,e:1}, bg:C.green, fg:C.cream, acc:C.lime, html:`
      <div class="kick up">Najdłuższa seria</div>
      <div class="disp d-xl clip t1" style="color:${C.lime}">${S.streak}</div>
      <div class="disp d-s up t2">${plural(S.streak,'dzień','dni','dni')} z rzędu, codziennie choć jeden film.</div>`});
  }

  if (S.likes){
    const every = S.watch ? Math.max(1, Math.round(S.watch/S.likes)) : 0;
    L.push({fx:{b:null,e:2,boom:1}, bg:C.pink, fg:'#fff', acc:C.ink, html:`
      <div class="kick up">Polubienia</div>
      <div class="disp d-xl slam t1">${count(S.likes)}</div>
      <div class="disp d-s up t2">${every > 1 ? `Serduszko dostał co ${every}. film.` : plural(S.likes,'polubienie','polubienia','polubień')}</div>`});
  }

  if (S.people.length){
    const b = S.people[0], meP = b.total ? Math.round(b.mine/b.total*100) : 50;
    L.push({fx:{b:null,e:1}, bg:C.lilac, fg:'#fff', acc:C.blush, html:`
      <div class="kick up">Osoba roku</div>
      <div class="disp slam t1" style="font-size:${fitSize(b.name, 17, 130)};word-break:break-word">${esc(b.name)}</div>
      <div class="disp d-s up t2">${fmt(b.total)} wiadomości${b.vids ? `, ${fmt(b.vids)} wysłanych filmików` : ''}.</div>
      <div class="split up t3 z"><div style="flex-basis:${meP}%;background:${C.blush};color:${C.ink}">Ty ${meP}%</div><div style="flex-basis:${100-meP}%">${100-meP}%</div></div>`});
  }

  if (S.topSearches.length){
    const t = S.topSearches[0][0];
    L.push({fx:{b:null,e:1}, bg:'#ffffff', fg:C.ink, acc:C.blue, html:`
      <div class="kick up">Najczęściej szukane</div>
      <div class="sbar up t1 z">🔎 <span class="typed" data-txt="${esc(t)}"></span><span class="caret"></span></div>
      <div class="z" style="margin-top:4px">${S.topSearches.slice(1,4).map(([q],i) => `<div class="rank up t${i+3}"><div class="n">${i+2}</div><div class="t">${esc(q)}</div></div>`).join('')}</div>`,
      onShow(el){ const sp = el.querySelector('.typed'), s = sp.dataset.txt; let i = 0; setTimeout(() => { const iv = setInterval(() => { if (!sp.isConnected) return clearInterval(iv); sp.textContent = s.slice(0, ++i); if (i >= s.length) clearInterval(iv); }, 75); }, 500); }});
  }

  if (S.comments && S.topEmoji.length){
    L.push({fx:{b:null,e:1}, bg:C.sun, fg:C.ink, acc:C.pink, html:`
      <div class="kick up">Emoji roku</div>
      <div class="pop t1" style="font-size:clamp(90px,30vmin,160px);line-height:1">${S.topEmoji[0]}</div>
      <div class="disp d-s up t2">w ${fmt(S.comments)} ${plural(S.comments,'komentarzu','komentarzach','komentarzach')}.</div>`});
  }

  if (S.cmp && S.cmp.enough){
    const w = S.cmp.pct.watch;
    L.push({fx:{b:null,e:2}, bg:C.cyan, fg:C.ink, acc:C.pink, html:`
      <div class="kick up">Ty vs reszta</div>
      <div class="disp d-m up t1">${w >= 50 ? `Oglądasz więcej niż <span class="hl">${w}%</span> osób.` : `<span class="hl">${100-w}%</span> osób ogląda więcej.`}</div>
      <div class="fine up t3">na tle ${fmt(S.cmp.n)} ${plural(S.cmp.n,'osoby','osób','osób')}</div>`});
  }

  const p = S.persona;
  L.push({fx:{b:null,e:2,boom:1}, bg:C.ink, fg:C.cream, acc:C.lime, html:`
    <div class="kick up">Twój typ</div>
    <div class="card pop t1" style="--r:-2deg">
      <div style="font-size:64px;line-height:1">${p.emoji}</div>
      <div class="disp d-m" style="margin:10px 0 6px;line-height:.9">${p.name}</div>
      <div class="body">${p.desc}</div>
    </div>`});

  L.push({fx:{b:null,e:1,c:1}, bg:C.blue, fg:'#fff', acc:C.lime, final:true, html:`
    <div class="kick up">Scroll Wrapped ${yr}</div>
    <div class="poster up t1 z">
      <div class="pr"><span>Filmy</span><span>${fmt(S.watch)}</span></div>
      <div class="pr"><span>Czas</span><span>~${fmt(S.minutes/60)} h</span></div>
      ${S.creators[0] ? `<div class="pr"><span>Twórca nr 1</span><span>${at(S.creators[0].u)}</span></div>` : ''}
      ${S.topics[0] ? `<div class="pr"><span>Temat</span><span>${S.topics[0].e} ${S.topics[0].l}</span></div>` : ''}
      <div class="pr"><span>Typ</span><span>${p.emoji} ${p.name}</span></div>
    </div>
    <div class="endbtns up t2 z">
      <button class="btn" id="saveBtn">Zapisz kartę ↓</button>
      ${API ? `<button class="btn alt" id="linkBtn">Link ↗</button>` : ''}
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
