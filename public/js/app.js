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

function loadScript(src){ return new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(src, document.baseURI).href; s.onload = ok; s.onerror = () => no(new Error('Twoja przeglądarka nie umie otworzyć .zip. Zaktualizuj ją albo rozpakuj plik i wrzuć same pliki .json.')); document.head.appendChild(s); }); }
const isWanted = n => /\.json$/i.test(n) && !/__MACOSX|\/\._/.test(n);
// Pliki JSON z .zip: najpierw wbudowany czytnik, JSZip tylko w starych przeglądarkach
async function zipJsons(file, onEntry){
  if (Zip.supported){
    const all = await Zip.list(file), entries = all.filter(e => !e.dir && isWanted(e.name));
    const out = [];
    for (let i = 0; i < entries.length; i++){ onEntry(i, entries.length); out.push({path:entries[i].name, text:await Zip.text(file, entries[i])}); }
    return {out, other: all.some(e => /\.(txt|html)$/i.test(e.name))};
  }
  if (!window.JSZip) await loadScript('vendor/jszip.min.js');
  const zip = await JSZip.loadAsync(file), files = Object.values(zip.files);
  const entries = files.filter(f => !f.dir && isWanted(f.name)), out = [];
  for (let i = 0; i < entries.length; i++){ onEntry(i, entries.length); out.push({path:entries[i].name, text:await entries[i].async('string')}); }
  return {out, other: files.some(f => /\.(txt|html)$/i.test(f.name))};
}
// Wczytuje jeden lub wiele plików (.json albo .zip). Zwraca listę {path, json}.
async function readFiles(fileList){
  const out = []; let txtOnly = false;
  for (const file of fileList){
    if (/\.zip$/i.test(file.name) || /zip/.test(file.type)){
      const r = await zipJsons(file, (i, n) => status(`Rozpakowuję ${i+1} / ${n}…`));
      if (!r.out.length && r.other) txtOnly = true;
      out.push(...r.out);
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
  DATA = D; YEARS = yearsIn(DATA);
  if (!YEARS.length) return status('Nie znalazłem w plikach żadnej aktywności z datami. Sprawdź, czy to eksport z TikToka albo Instagrama w formacie JSON.', true);
  status(''); prepare(YEARS[0]);
}

/* ---------- strona startowa ---------- */
if (!API) $('#cmpRow').classList.add('hidden');
const fileIn = $('#file'), drop = $('#drop');
drop.onclick = () => { Sound.unlock(); fileIn.click(); };
drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') fileIn.click(); };
fileIn.onchange = () => fileIn.files.length && handleFiles(fileIn.files);
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => e.dataTransfer.files.length && handleFiles(e.dataTransfer.files));
