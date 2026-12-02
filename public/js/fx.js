"use strict";
/* Efekty wizualne: konfetti, animowane tła, kinetyczna typografia, paralaksa */
const Fx = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cv = null, g = null, parts = [], running = false;

  function canvas() {
    if (cv && cv.isConnected) return;
    cv = document.createElement('canvas'); cv.className = 'confetti';
    document.getElementById('frame').appendChild(cv); g = cv.getContext('2d');
  }
  function resize() {
    const r = cv.parentElement.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    cv.width = r.width * d; cv.height = r.height * d; g.setTransform(d, 0, 0, d, 0, 0);
    return r;
  }
  function confetti({ colors = ['#c6ff2e', '#ff2e63', '#2a2aff', '#ffd23f', '#fff'], n = 120, x = 0.5, y = 0.35, spread = 1 } = {}) {
    if (reduced) return;
    canvas(); const r = resize();
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1 * spread, v = 6 + Math.random() * 9;
      parts.push({ x: r.width * x, y: r.height * y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 8, h: 4 + Math.random() * 10,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length], shape: Math.random() < 0.25 ? 1 : 0, life: 0 });
    }
    if (!running) { running = true; requestAnimationFrame(step); }
  }
  function step() {
    const W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    parts = parts.filter(p => p.y < H && p.life < 400);
    for (const p of parts) {
      p.life++; p.vy += 0.28; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c;
      if (p.shape) { g.beginPath(); g.arc(0, 0, p.w / 2, 0, 7); g.fill(); }
      else g.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.life / 6)), p.w, p.h * Math.abs(Math.cos(p.life / 6)) + 1);
      g.restore();
    }
    if (parts.length) requestAnimationFrame(step); else { running = false; g.clearRect(0, 0, W, H); }
  }

  /* Animowane tła: płaskie kształty, nie rozmyte gradienty */
  function bg(kind, fg, acc) {
    if (!kind || reduced) return '';
    const L = `<div class="bgfx bg-${kind}" style="--c1:${fg};--c2:${acc}">`;
    switch (kind) {
      case 'rings': return L + `<svg viewBox="0 0 400 400" class="par" style="--k:14">${[60, 100, 140, 180].map((r, i) =>
        `<circle cx="200" cy="200" r="${r}" fill="none" stroke="var(--c1)" stroke-width="${i === 1 ? 10 : 2}" stroke-dasharray="${i % 2 ? '4 14' : '220 60'}" style="animation-duration:${18 + i * 6}s;animation-direction:${i % 2 ? 'reverse' : 'normal'}"/>`).join('')}</svg></div>`;
      case 'burst': return L + `<div class="rays par" style="--k:10"></div></div>`;
      case 'grid': return L + `<div class="floor"></div><div class="sun par" style="--k:8"></div></div>`;
      case 'orbs': return L + [0, 1, 2].map(i => `<i class="orb par" style="--k:${10 + i * 12};--s:${[220, 140, 90][i]}px;left:${[62, -10, 70][i]}%;top:${[8, 62, 74][i]}%;animation-delay:${-i * 2}s"></i>`).join('') + `</div>`;
      case 'stripes': return L + `<div class="stripes par" style="--k:6"></div></div>`;
      case 'dots': return L + `<div class="dots par" style="--k:12"></div></div>`;
      case 'stars': return L + Array.from({ length: 40 }, (_, i) => `<i class="star" style="left:${(i * 37) % 100}%;top:${(i * 61) % 100}%;animation-delay:${-(i % 7) * 0.4}s;--z:${1 + (i % 3)}px"></i>`).join('') + `</div>`;
    }
    return '';
  }

  /* Kinetyczna typografia: dzieli nagłówek na słowa, które wjeżdżają po kolei */
  function splitWords(el) {
    if (reduced || el.dataset.split) return;
    el.dataset.split = '1'; let i = 0;
    (function walk(node) {
      for (const ch of [...node.childNodes]) {
        if (ch.nodeType === 3) {
          const parts = ch.textContent.split(/(\s+)/);
          if (parts.length === 1 && !parts[0]) continue;
          const frag = document.createDocumentFragment();
          for (const p of parts) {
            if (!p) continue;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); continue; }
            const s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i++); s.textContent = p; frag.appendChild(s);
          }
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1) {
          if (ch.classList.contains('count') || ch.classList.contains('nosplit')) { ch.classList.add('w'); ch.style.setProperty('--i', i++); }
          else if (ch.tagName !== 'BR') walk(ch);
        }
      }
    })(el);
  }

  /* Paralaksa: ruch kursora / przechylenie telefonu */
  function parallax(frame) {
    if (reduced) return;
    const set = (x, y) => { frame.style.setProperty('--px', x.toFixed(3)); frame.style.setProperty('--py', y.toFixed(3)); };
    frame.addEventListener('pointermove', e => { const r = frame.getBoundingClientRect(); set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5); });
    window.addEventListener('deviceorientation', e => { if (e.gamma == null) return; set(Math.max(-0.5, Math.min(0.5, e.gamma / 60)), Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 60))); });
  }

  return { reduced, confetti, bg, splitWords, parallax };
})();
