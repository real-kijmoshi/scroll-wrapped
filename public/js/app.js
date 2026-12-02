"use strict";
/* Przepływ aplikacji: strona startowa, wczytanie pliku, loader, start opowieści */
const status = (m, err) => { const s = $('#status'); s.textContent = m; s.className = err ? 'err' : ''; };
const LD_MSGS = ['Liczę wszystkie „jeszcze tylko jeden”…', 'Sprawdzam, kogo oglądasz o 2 w nocy…', 'Czytam hasztagi…', 'Szukam Twojej obsesji…', 'Prawie gotowe…'];

async function prepare(year){
  const inY = arr => year === 'all' ? arr : arr.filter(x => x.date.getFullYear() === year);
  const samples = {watch: sample(inY(DATA.watch).filter(x => vidId(x.link)), 260), likes: sample(inY(DATA.likes).filter(x => vidId(x.link)), 140)};
  const need = samples.watch.concat(samples.likes).filter(x => !META.has(vidId(x.link)));
  showLoader(true);
  if ($('#enrichChk').checked && ENRICH_OK !== false && need.length){
    abortEnrich = false;
    let mi = 0; $('#ldTitle').textContent = 'Grzebię w Twoim feedzie…';
    const iv = setInterval(() => swapTitle(LD_MSGS[mi++ % LD_MSGS.length]), 2400);
    await enrich(need, (d, t, ok) => {
      $('#ldBar i').style.width = (d / t * 100) + '%';
      $('#ldCount').textContent = fmt(d); $('#ldMsg').textContent = `z ${fmt(t)} filmów · rozpoznano ${fmt(ok)}`;
    });
    clearInterval(iv);
    if (ENRICH_OK === false) status('Nie udało się pobrać twórców z TikToka. Reszta statystyk działa.', true);
  } else {
    await new Promise(r => setTimeout(r, 900)); // krótki moment na „budowanie napięcia”
  }
  const S = compute(DATA, year, samples);
  S.cmp = await fetchCompare(S);
  showLoader(false);
  startStory(S);
}
function showLoader(on){
  if (on){
    $('#landing').classList.add('hidden'); $('#story').classList.add('hidden'); $('#loader').classList.remove('hidden');
    $('#ldBar i').style.width = '0';
    $('#ldCount').textContent = fmt(DATA.watch.length); $('#ldMsg').textContent = 'filmów w Twojej historii';
  } else $('#loader').classList.add('hidden');
}
function swapTitle(t){ const el = $('#ldTitle'); el.classList.remove('swap'); el.getBoundingClientRect(); el.textContent = t; el.classList.add('swap'); }
$('#ldSkip').onclick = () => { abortEnrich = true; };

function loadScript(src){ return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Nie udało się wczytać biblioteki do ZIP. Rozpakuj plik i wrzuć sam .json.')); document.head.appendChild(s); }); }
// Wczytuje jeden lub wiele plików (.json albo .zip). Zwraca listę {path, json}.
async function readFiles(fileList){
  const out = []; let txtOnly = false;
  for (const file of fileList){
    if (/\.zip$/i.test(file.name) || /zip/.test(file.type)){
      if (!window.JSZip) await loadScript('vendor/jszip.min.js');
      const zip = await JSZip.loadAsync(file);
      const entries = Object.values(zip.files).filter(f => !f.dir && /\.json$/i.test(f.name) && !/__MACOSX/.test(f.name));
      if (!entries.length && Object.values(zip.files).some(f => /\.(txt|html)$/i.test(f.name))) txtOnly = true;
      for (let i = 0; i < entries.length; i++){
        status(`Rozpakowuję ${i+1} / ${entries.length}…`);
        out.push({path:entries[i].name, text:await entries[i].async('string')});
      }
    } else if (/\.json$/i.test(file.name) || /json/.test(file.type)){
      out.push({path:file.webkitRelativePath || file.name, text:await file.text()});
    }
  }
  if (!out.length) throw new Error(txtOnly ? 'Ten eksport nie jest w formacie JSON (TXT/HTML). Poproś o dane jeszcze raz i wybierz JSON.' : 'Nie znalazłem żadnego pliku .json.');
  for (const f of out){ try { f.json = JSON.parse(f.text); } catch { f.json = null; } f.text = null; }
  return out.filter(f => f.json);
}
async function handleFiles(fileList){
  Sound.unlock();
  try {
    status('Wczytuję…');
    const files = await readFiles([...fileList]);
    status('Liczę…'); await new Promise(r => setTimeout(r, 30));
    let D;
    if (looksLikeInstagram(files)) D = parseInstagram(files);
    else {
      // TikTok: jeden duży plik user_data_tiktok.json (ewentualnie kilka – łączymy)
      D = parseExport(files.length === 1 ? files[0].json : Object.fromEntries(files.map((f, i) => [f.path || 'f'+i, f.json])));
    }
    runData(D);
  } catch (e){ console.error(e); status(e.message || String(e), true); }
}
const handleFile = f => handleFiles([f]);
function run(json){ runData(parseExport(json)); }
function runData(D){
  DEMO = false;
  DATA = D; YEARS = yearsIn(DATA);
  if (!YEARS.length) return status('Nie znalazłem w plikach żadnej aktywności z datami. Sprawdź, czy to eksport z TikToka albo Instagrama w formacie JSON.', true);
  status(''); prepare(YEARS[0]);
}
function runDemo(){
  Sound.unlock();
  const {json, metaFor} = demoExport();
  DATA = parseExport(json); YEARS = yearsIn(DATA);
  // w demo filmy „rozpoznajemy” lokalnie, bez wysyłania czegokolwiek
  DATA.watch.concat(DATA.likes).forEach(x => { const id = vidId(x.link); if (id && !META.has(id)) META.set(id, metaFor()); });
  DEMO = true;
  prepare(YEARS[0]);
}

/* ---------- strona startowa ---------- */
if (!API) $('#cmpRow').classList.add('hidden');
const fileIn = $('#file'), drop = $('#drop');
document.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { Sound.unlock(); fileIn.click(); });
document.querySelectorAll('[data-demo]').forEach(b => b.onclick = runDemo);
drop.onclick = () => { Sound.unlock(); fileIn.click(); };
drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') fileIn.click(); };
fileIn.onchange = () => fileIn.files.length && handleFiles(fileIn.files);
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => e.dataTransfer.files.length && handleFiles(e.dataTransfer.files));

// sekcje pojawiają się przy przewijaniu
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold:.15});
document.querySelectorAll('.reveal').forEach(el => io.observe(el));
// pasek postępu przewijania strony
const prog = $('#scrollProg');
addEventListener('scroll', () => { const h = document.documentElement; prog.style.transform = `scaleX(${h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)})`; }, {passive:true});
// karty funkcji lekko się przechylają za kursorem
document.querySelectorAll('.feat').forEach(c => {
  c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); c.style.setProperty('--rx', ((e.clientY - r.top) / r.height - .5) * -10 + 'deg'); c.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 12 + 'deg'); });
  c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
});
// licznik w hero
(function heroCounter(){
  const el = $('#heroNum'); if (!el) return; let n = 0; const to = 24726;
  const st = performance.now();
  (function f(now){ const k = Math.min(1, (now - st) / 2200), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(f); })(st);
})();
