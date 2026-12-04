"use strict";
/* Karta PNG do udostępnienia */
/* ============ KARTA DO UDOSTĘPNIENIA ============ */
async function saveCard(S){
  try { await document.fonts.ready; } catch {}
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), F = '"Bricolage Grotesque","Arial Black",sans-serif', SF = '"Instrument Serif",Georgia,serif';
  g.fillStyle = C.blue; g.fillRect(0,0,W,H);
  g.save(); g.translate(W/2, 260); g.rotate(-.1); g.fillStyle = C.lime; g.fillRect(-W, -50, W*2, 100);
  g.fillStyle = C.ink; g.font = `800 56px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(('SCROLL WRAPPED ' + (S.year==='all'?'':S.year) + ' ✦ ').repeat(4), 0, 4); g.restore();
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  const big = S.year === 'all' && S.years ? `${S.years[0].y}–${String(S.years[S.years.length - 1].y).slice(2)}` : String(S.year);
  g.font = `800 ${big.length > 4 ? 170 : 230}px ${F}`; g.fillText(big, 62, 560, 960);
  g.font = `italic 400 80px ${SF}`; g.fillText(S.username ? '@'+S.username : 'mój rok '+S.pf.na, 74, 660, 930);
  const rows = [['Filmy', fmt(S.watch)], ['Czas', '~'+fmt(S.minutes/60)+' h']];
  if (S.creators[0]) rows.push(['Twórca nr 1', '@'+S.creators[0].u]);
  if (S.topics[0]) rows.push(['Temat', S.topics[0].e+' '+S.topics[0].l]);
  if (S.people[0]) rows.push(['BFF', S.people[0].name]);
  rows.push(['Złota godzina', String(S.peakHour).padStart(2,'0')+':00'], ['Polubienia', fmt(S.likes)]);
  const x = 70, w = 940, rh = 108, y = 730;
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.roundRect(x, y, w, rh*rows.length, 36); g.stroke();
  rows.forEach(([k,v], i) => {
    const yy = y + i*rh;
    if (i){ g.lineWidth = 3; g.beginPath(); g.moveTo(x, yy); g.lineTo(x+w, yy); g.stroke(); }
    g.globalAlpha = .7; g.font = `600 40px ${F}`; g.textAlign = 'left'; g.fillText(k, x+36, yy+68); g.globalAlpha = 1;
    g.font = `800 50px ${F}`; g.textAlign = 'right'; g.fillText(v, x+w-36, yy+70, 560);
  });
  g.textAlign = 'left';
  const p = S.persona, py = y + rh*rows.length + 80;
  g.save(); g.translate(70, py); g.rotate(-.035);
  g.fillStyle = C.ink; g.beginPath(); g.roundRect(16, 16, 930, 230, 40); g.fill();
  g.fillStyle = C.lime; g.beginPath(); g.roundRect(0, 0, 930, 230, 40); g.fill(); g.strokeStyle = C.ink; g.lineWidth = 5; g.stroke();
  g.fillStyle = C.ink; g.font = `600 36px ${F}`; g.fillText('Mój typ scrollera', 40, 72);
  g.font = `800 90px ${F}`; g.fillText(`${p.emoji} ${p.name}`, 40, 178, 850); g.restore();
  g.fillStyle = '#fff'; g.globalAlpha = .55; g.font = `600 30px ${F}`; g.fillText('scroll wrapped ✦ nieoficjalne', 70, 1870); g.globalAlpha = 1;
  c.toBlob(async blob => {
    const name = `scroll-wrapped-${S.year}.png`, file = new File([blob], name, {type:'image/png'});
    if (navigator.canShare && navigator.canShare({files:[file]}) && matchMedia('(pointer:coarse)').matches){
      try { await navigator.share({files:[file], title:'Mój Scroll Wrapped'}); return; } catch(e){ if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}

