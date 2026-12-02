"use strict";
/* Wizualizacje slajdów. Każda funkcja zwraca HTML; Vis.run(el) uruchamia animacje po pokazaniu slajdu. */
const Vis = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Liczba jak w automacie: każda cyfra przewija się do swojej wartości */
  function odo(n){
    let i = 0;
    return `<span class="odo" aria-label="${fmt(n)}">` + [...fmt(n)].map(ch => /\d/.test(ch)
      ? `<span class="od"><span class="od-r" style="--d:${ch};--i:${i++}">${'01234567890123456789'.split('').map(d => `<span>${d}</span>`).join('')}</span></span>`
      : `<span class="od-s">${ch === ' ' || ch === ' ' ? '&thinsp;' : ch}</span>`).join('') + `</span>`;
  }

  /* Kropki: każda kropka to `per` filmów. Spadają na swoje miejsca. */
  const dots = (n, per, color, hi) => `<canvas class="viz-dots" data-n="${Math.ceil(n / per)}" data-c="${color}" data-hi="${hi}"></canvas>`;
  function runDots(cv){
    const n = Math.min(1200, Number(cv.dataset.n)), r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    // dobierz rozmiar siatki tak, żeby wszystkie kropki się zmieściły
    let cols = Math.ceil(Math.sqrt(n * r.width / r.height)), rows = Math.ceil(n / cols);
    const step = Math.min(r.width / cols, r.height / rows), rad = Math.max(1.2, step * 0.36);
    const offX = (r.width - cols * step) / 2 + step / 2;
    const pts = Array.from({length:n}, (_, i) => ({x: offX + (i % cols) * step, y: r.height - step / 2 - Math.floor(i / cols) * step, d: (Math.floor(i / cols) * 22 + Math.random() * 260)}));
    const st = performance.now(), dur = 900;
    (function f(now){
      if (!cv.isConnected) return;
      g.clearRect(0, 0, r.width, r.height);
      let done = true;
      for (let i = 0; i < pts.length; i++){
        const p = pts[i], k = Math.min(1, Math.max(0, (now - st - p.d) / dur));
        if (k < 1) done = false;
        if (k <= 0) continue;
        const e = 1 - Math.pow(1 - k, 3);
        g.globalAlpha = Math.min(1, k * 2);
        g.fillStyle = i === n - 1 ? cv.dataset.hi : cv.dataset.c;
        g.beginPath(); g.arc(p.x, p.y - (1 - e) * r.height * 0.6, rad, 0, 7); g.fill();
      }
      if (!done && !reduced) requestAnimationFrame(f);
      else if (reduced){ g.globalAlpha = 1; pts.forEach((p, i) => { g.fillStyle = i === n - 1 ? cv.dataset.hi : cv.dataset.c; g.beginPath(); g.arc(p.x, p.y, rad, 0, 7); g.fill(); }); }
    })(st);
  }

  /* Kalendarz roku z kratek: im jaśniej, tym więcej filmów tego dnia */
  function heat(dayCounts, year, fg, acc, topKey){
    const start = new Date(year, 0, 1), offset = (start.getDay() + 6) % 7; // tydzień od poniedziałku
    const max = Math.max(1, ...Object.values(dayCounts));
    const cell = 7, gap = 1.6, weeks = 54;
    let out = '';
    for (let d = new Date(start), i = 0; d.getFullYear() === year; d.setDate(d.getDate() + 1), i++){
      const k = `${year}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`, v = dayCounts[k] || 0;
      const col = Math.floor((i + offset) / 7), row = (i + offset) % 7;
      const op = v ? 0.18 + 0.82 * Math.pow(v / max, 0.6) : 0.07;
      const isTop = k === topKey;
      out += `<rect x="${col * (cell + gap)}" y="${row * (cell + gap)}" width="${cell}" height="${cell}" rx="1.6" fill="${isTop ? acc : fg}" fill-opacity="${isTop ? 1 : op.toFixed(2)}" style="animation-delay:${col * 18}ms"${isTop ? ' class="top"' : ''}/>`;
    }
    const W = weeks * (cell + gap), H = 7 * (cell + gap);
    const months = ['S','L','M','K','M','C','L','S','W','P','L','G'].map((m, i) => {
      const di = Math.round((new Date(year, i, 1) - start) / 864e5);
      return `<text x="${Math.floor((di + offset) / 7) * (cell + gap)}" y="${H + 9}" font-size="7" fill="${fg}" opacity=".55" font-family="Space Mono, monospace">${m}</text>`;
    }).join('');
    return `<svg class="viz-heat" viewBox="0 0 ${W} ${H + 12}">${out}${months}</svg>`;
  }

  /* Oś doby: od kiedy do kiedy trwała sesja (także przez północ) */
  function day24(start, end, fg, acc){
    const h = d => d.getHours() + d.getMinutes() / 60;
    const a = h(start), b = h(end), W = 300, x = t => t / 24 * W;
    const segs = b >= a && end - start < 864e5 ? [[a, b]] : [[a, 24], [0, b]];
    const ticks = [0, 6, 12, 18, 24].map(t => `<line x1="${x(t)}" x2="${x(t)}" y1="16" y2="34" stroke="${fg}" stroke-opacity=".3"/><text x="${x(t)}" y="48" text-anchor="middle" font-size="9" fill="${fg}" opacity=".6" font-family="Space Mono, monospace">${String(t).padStart(2,'0')}</text>`).join('');
    return `<svg class="viz-day" viewBox="-6 0 ${W + 12} 52"><rect x="0" y="22" width="${W}" height="6" rx="3" fill="${fg}" fill-opacity=".14"/>${ticks}${segs.map(([s, e], i) => `<rect class="seg" x="${x(s)}" y="18" width="${Math.max(3, x(e) - x(s))}" height="14" rx="5" fill="${acc}" style="animation-delay:${400 + i * 500}ms"/>`).join('')}</svg>`;
  }

  /* Dwa koła: Ty i osoba roku, wielkość = liczba wiadomości */
  function duo(me, them, name, fg, acc){
    const t = Math.max(1, me + them), r1 = 30 + 70 * Math.sqrt(me / t), r2 = 30 + 70 * Math.sqrt(them / t);
    return `<svg class="viz-duo" viewBox="0 0 300 220">
      <circle class="c1" cx="${150 - r1 * .55}" cy="110" r="${r1}" fill="${acc}" fill-opacity=".9"/>
      <circle class="c2" cx="${150 + r2 * .55}" cy="110" r="${r2}" fill="${fg}" fill-opacity=".85"/>
      <text x="${150 - r1 * .55}" y="114" text-anchor="middle" font-size="15" font-weight="800" fill="#0b0b0f">Ty ${Math.round(me / t * 100)}%</text>
      <text x="${150 + r2 * .55}" y="114" text-anchor="middle" font-size="15" font-weight="800" fill="#0b0b0f">${Math.round(them / t * 100)}%</text></svg>`;
  }

  /* Kółka: każde to pełna doba (albo tydzień przy bardzo dużych liczbach); zapełniają się po kolei */
  function rings(totalMin){
    const unit = totalMin / 1440 > 42 ? 10080 : 1440, full = Math.floor(totalMin / unit), part = (totalMin % unit) / unit;
    const n = Math.min(full + (part > 0.02 ? 1 : 0), 60), C = 2 * Math.PI * 15;
    const items = Array.from({length:n}, (_, i) => {
      const fill = i < full ? 1 : part, d = 500 + i * Math.max(40, 1400 / n);
      return `<svg viewBox="0 0 36 36" class="ring${i < full ? ' full' : ''}"><circle cx="18" cy="18" r="15" class="tr"/><circle cx="18" cy="18" r="15" class="fl" style="--len:${(C * fill).toFixed(1)};--c:${C.toFixed(1)};animation-delay:${d}ms"/></svg>`;
    }).join('');
    return `<div class="rings up t2">${items}</div><div class="fine up t2">każde kółko to ${unit === 1440 ? 'doba (24 h)' : 'tydzień (7 × 24 h)'}</div>`;
  }
  /* Tarcza doby: jaka część 24 godzin to średnio TikTok */
  function dial(minPerDay){
    const C = 2 * Math.PI * 42, len = Math.max(1.5, C * Math.min(1, minPerDay / 1440));
    const ticks = Array.from({length:24}, (_, h) => { const a = h / 24 * Math.PI * 2 - Math.PI / 2, r1 = h % 6 ? 47 : 45; return `<line x1="${50 + r1 * Math.cos(a)}" y1="${50 + r1 * Math.sin(a)}" x2="${50 + 49 * Math.cos(a)}" y2="${50 + 49 * Math.sin(a)}"/>`; }).join('');
    return `<svg class="viz-dial pop t1" viewBox="0 0 100 100"><g class="tk">${ticks}</g><circle cx="50" cy="50" r="42" class="tr"/><circle cx="50" cy="50" r="42" class="fl" style="--len:${len.toFixed(1)};--c:${C.toFixed(1)}"/></svg>`;
  }
  /* Minuty dnia: każdy kwadracik to minuta, zapalają się po kolei (do 4 godzin) */
  function minutes(m){
    const n = Math.max(1, Math.min(240, Math.round(m))), step = Math.max(8, Math.min(30, 1500 / n));
    return `<div class="mins">${Array.from({length:n}, (_, i) => `<i style="animation-delay:${600 + i * step}ms"></i>`).join('')}</div>`;
  }
  /* Stoper: dni / godziny / minuty liczą się w górę */
  function stopwatch(el){
    const total = Number(el.dataset.stopwatch), st = performance.now() + 300, dur = 2600;
    const u = k => el.querySelector(`[data-u="${k}"]`); let lastM = -1;
    (function f(now){
      if (!el.isConnected) return;
      const k = Math.max(0, Math.min(1, (now - st) / dur)), e = 1 - Math.pow(1 - k, 3), s = total * e;
      const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
      u('d').textContent = fmt(d); u('h').textContent = String(h).padStart(2, '0'); u('m').textContent = String(m).padStart(2, '0');
      if (d !== lastM && k > 0){ lastM = d; if (d > 0 && d % Math.max(1, Math.round(total / 86400 / 12)) === 0) Sound.sfx('click'); }
      if (k < 1) requestAnimationFrame(f); else el.classList.add('done');
    })(performance.now());
  }

  /* Uruchomienie animacji w świeżo pokazanym slajdzie */
  function run(el){
    el.querySelectorAll('.odo').forEach(o => requestAnimationFrame(() => requestAnimationFrame(() => o.classList.add('go'))));
    el.querySelectorAll('canvas.viz-dots').forEach(c => setTimeout(() => runDots(c), 350));
    el.querySelectorAll('[data-stopwatch]').forEach(stopwatch);
    el.querySelectorAll('.flip').forEach(c => setTimeout(() => { c.classList.add('go'); Sound.sfx('pop'); }, 900));
  }
  return {odo, dots, heat, day24, duo, rings, dial, minutes, run};
})();
