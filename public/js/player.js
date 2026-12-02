"use strict";
/* Odtwarzacz: pionowy feed jak na FYP. Przeciągnij / przewiń / tapnij / strzałki. */
const DUR = 8000;
let slides = [], idx = -1, acc = 0, t0 = 0, paused = false, raf = 0, busy = false, STATS = null, DATA = null, YEARS = [];

function startStory(S){
  STATS = S; slides = buildSlides(S, YEARS);
  $('#bars').innerHTML = slides.map(() => '<div><i></i></div>').join('');
  $('#landing').classList.add('hidden'); $('#loader').classList.add('hidden'); $('#story').classList.remove('hidden');
  document.body.classList.add('locked');
  $('#stage').innerHTML = ''; idx = -1;
  updateMute();
  Sound.start();
  show(0, 1);
  cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
}

function show(i, dir){
  i = Math.max(0, Math.min(slides.length - 1, i));
  if (i === idx || busy) return false;
  const prev = idx; idx = i; dir = dir || (idx > prev ? 1 : -1);
  const s = slides[idx], fr = $('#frame'), stage = $('#stage');
  fr.style.setProperty('--fg', s.fg); fr.style.setProperty('--bg', s.bg); $('#story').style.setProperty('--sbg', s.bg);
  const el = document.createElement('section');
  el.className = 'slide';
  for (const [k, v] of [['--bg', s.bg], ['--fg', s.fg], ['--acc', s.acc]]) el.style.setProperty(k, v);
  const ys = STATS.year === 'all' ? '' : STATS.year;
  el.innerHTML = (s.ghost ? `<div class="ghost" aria-hidden="true"><span>${esc(s.ghost)}</span></div>` : '') + Fx.bg(s.fx?.b, s.fg, s.acc) + `<div class="content">${s.html}</div>` +
    `<div class="foot"><span>Scroll Wrapped ${ys}</span><span>${String(idx + 1).padStart(2, '0')} / ${slides.length}</span></div>`;

  // przejście: nowy slajd wjeżdża z dołu (albo z góry), stary odjeżdża i się przyciemnia
  const olds = [...stage.children];
  if (prev >= 0 && !Fx.reduced){
    el.style.transform = `translateY(${dir * 100}%)`;
    stage.appendChild(el); el.getBoundingClientRect();
    el.style.transition = 'transform .62s cubic-bezier(.76,0,.24,1)';
    el.style.transform = 'translateY(0)';
    olds.forEach(o => { o.style.transition = 'transform .62s cubic-bezier(.76,0,.24,1), filter .62s'; o.style.transform = `translateY(${-dir * 28}%) scale(.92)`; o.style.filter = 'brightness(.45)'; });
    busy = true; setTimeout(() => { busy = false; }, 480);
    Sound.sfx('whoosh');
  } else stage.appendChild(el);
  setTimeout(() => olds.forEach(o => o.remove()), 700);

  [...$('#bars').children].forEach((b, j) => b.firstElementChild.style.width = j < idx ? '100%' : '0');
  $('#hint').classList.toggle('gone', idx > 0);
  acc = 0; t0 = performance.now(); paused = false; $('#frame').classList.remove('paused');
  Sound.setEnergy(s.fx?.e ?? 1);

  // nagłówki rozbite na słowa
  el.querySelectorAll('.disp.up, .disp.clip').forEach(h => {
    const d = getComputedStyle(h).animationDelay;
    h.classList.remove('up', 'clip'); h.classList.add('kin'); h.style.setProperty('--d', d); Fx.splitWords(h);
  });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.querySelectorAll('[data-h]').forEach(b => b.style.height = b.dataset.h + '%');
    el.querySelectorAll('[data-w]').forEach(b => b.style.width = b.dataset.w + '%');
    el.querySelectorAll('[data-left]').forEach(b => b.style.left = b.dataset.left + '%');
  }));
  el.querySelectorAll('.count').forEach(c => animateCount(c, 450));
  // dźwięki pod animacje
  [...el.querySelectorAll('.slam, .pop')].slice(0, 4).forEach(x => {
    const d = parseFloat(getComputedStyle(x).animationDelay) * 1000 || 0;
    setTimeout(() => { if (el.isConnected) Sound.sfx(x.classList.contains('slam') && s.fx?.boom ? 'boom' : 'pop'); }, d + 120);
  });
  if (s.fx?.c) setTimeout(() => { if (el.isConnected){ Fx.confetti({colors:[s.acc, s.fg, C.lime, C.pink, C.sun]}); } }, 1500);
  Vis.run(el);
  s.onShow && s.onShow(el);
  return true;
}

function finishInteractive(){ slides[idx].interactive = false; acc = DUR - 2800; t0 = performance.now(); paused = false; }

function animateCount(el, delay = 0){
  const to = Number(el.dataset.to), d = 1500;
  setTimeout(() => {
    const st = performance.now();
    (function f(now){
      if (!el.isConnected) return;
      const k = Math.min(1, (now - st) / d), e = 1 - Math.pow(1 - k, 4);
      el.textContent = fmt(to * e);
      if (k < 1) requestAnimationFrame(f);
      else el.classList.add('done');
    })(st);
  }, delay);
}

function tick(now){
  const s = slides[idx];
  if (s){
    const hold = s.final || s.interactive;
    const prog = hold ? 0 : Math.min(1, (acc + (paused ? 0 : now - t0)) / DUR);
    const bar = $('#bars').children[idx]; if (bar) bar.firstElementChild.style.width = (s.final ? 100 : prog * 100) + '%';
    if (prog >= 1) show(idx + 1, 1);
  }
  raf = requestAnimationFrame(tick);
}
const pause = () => { if (!paused){ acc += performance.now() - t0; paused = true; $('#frame').classList.add('paused'); } };
const resume = () => { if (paused){ t0 = performance.now(); paused = false; $('#frame').classList.remove('paused'); } };

/* ---------- gesty ---------- */
(function gestures(){
  const fr = $('#frame');
  let sx = 0, sy = 0, st = 0, dragging = false, active = false, holdT = 0;
  const cur = () => $('#stage').lastElementChild;
  fr.addEventListener('pointerdown', e => {
    if (e.target.closest('button, select, a, input, .rail')) return;
    active = true; dragging = false; sx = e.clientX; sy = e.clientY; st = performance.now();
    holdT = setTimeout(pause, 220);
    fr.setPointerCapture(e.pointerId);
  });
  fr.addEventListener('pointermove', e => {
    if (!active) return;
    const dy = e.clientY - sy;
    if (!dragging && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(e.clientX - sx)){ dragging = true; clearTimeout(holdT); }
    if (dragging && cur() && !busy){
      const atEdge = (dy > 0 && idx === 0) || (dy < 0 && idx === slides.length - 1);
      const k = atEdge ? 0.18 : 0.55;
      cur().style.transition = 'none';
      cur().style.transform = `translateY(${dy * k}px) scale(${1 - Math.min(Math.abs(dy) / 3000, .05)})`;
    }
  });
  const end = e => {
    if (!active) return; active = false; clearTimeout(holdT);
    const dy = e.clientY - sy, dt = performance.now() - st, c = cur();
    resume();
    if (dragging){
      const fast = Math.abs(dy) / dt > 0.5;
      const moved = (dy < -70 || (fast && dy < -25)) ? show(idx + 1, 1) : (dy > 70 || (fast && dy > 25)) ? show(idx - 1, -1) : false;
      if (!moved && c){ c.style.transition = 'transform .4s cubic-bezier(.2,1.4,.4,1)'; c.style.transform = ''; }
    } else if (dt < 220){
      const r = fr.getBoundingClientRect();
      if (slides[idx]?.final && (e.clientX - r.left) / r.width > 0.3) return;
      show(idx + ((e.clientX - r.left) / r.width < 0.3 ? -1 : 1));
    }
    dragging = false;
  };
  fr.addEventListener('pointerup', end);
  fr.addEventListener('pointercancel', end);

  let wheelAcc = 0, wheelLock = 0;
  fr.addEventListener('wheel', e => {
    e.preventDefault();
    if (performance.now() < wheelLock) return;
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) > 45){ show(idx + Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = performance.now() + 750; }
  }, {passive:false});

  document.addEventListener('keydown', e => {
    if ($('#story').classList.contains('hidden')) return;
    if (['ArrowDown','ArrowRight','PageDown',' '].includes(e.key)){ e.preventDefault(); show(idx + 1, 1); }
    if (['ArrowUp','ArrowLeft','PageUp'].includes(e.key)){ e.preventDefault(); show(idx - 1, -1); }
    if (e.key === 'm' || e.key === 'M') toggleMute();
    if (e.key === 'Escape') closeStory();
  });
  Fx.parallax(fr);
})();

function updateMute(){ $('#muteBtn').innerHTML = Sound.muted ? ICONS.off : ICONS.on; $('#muteBtn').setAttribute('aria-label', Sound.muted ? 'Włącz dźwięk' : 'Wycisz'); }
function toggleMute(){ Sound.unlock(); Sound.toggle(); if (!Sound.muted) Sound.start(); updateMute(); }
const ICONS = {
  on: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  off: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
};
$('#muteBtn').onclick = e => { e.stopPropagation(); toggleMute(); };
$('#cardBtn').onclick = e => { e.stopPropagation(); Sound.sfx('click'); saveCard(STATS); };
function closeStory(){
  cancelAnimationFrame(raf); Sound.stop();
  $('#story').classList.add('hidden'); $('#landing').classList.remove('hidden'); document.body.classList.remove('locked');
}
$('#closeBtn').onclick = e => { e.stopPropagation(); closeStory(); };
