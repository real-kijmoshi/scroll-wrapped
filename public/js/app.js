"use strict";
/* Przepływ aplikacji: strona startowa, wczytanie pliku, loader, start opowieści */
const status = (m, err) => { const s = $('#status'); s.textContent = m; s.className = err ? 'err' : ''; };
const LD_MSGS = ['Liczę wszystkie „jeszcze tylko jeden”…', 'Sprawdzam, kogo oglądasz o 2 w nocy…', 'Czytam hasztagi…', 'Szukam Twojej obsesji…', 'Prawie gotowe…'];

async function prepare(year){
  const inY = arr => year === 'all' ? arr : arr.filter(x => x.date.getFullYear() === year);
  // ile filmów rozpoznać: stała liczba (~2/3 z historii, ~1/3 z polubień) albo procent historii z danego roku
  const pool = {watch: inY(DATA.watch).filter(x => vidId(x.link)), likes: inY(DATA.likes).filter(x => vidId(x.link))};
  const {nW, nL} = sampleSplit(pool.watch.length, pool.likes.length);
  const samples = {watch: sample(pool.watch, nW), likes: sample(pool.likes, nL)};
  // pierwszy film roku rozpoznajemy zawsze (slajd „pierwszy film”), ale nie wliczamy go do próbki
  let firstW = null; for (const x of inY(DATA.watch)) if (vidId(x.link) && (!firstW || x.date < firstW.date)) firstW = x;
  const need = samples.watch.concat(samples.likes, firstW ? [firstW] : []).filter(x => !META.has(vidId(x.link)));
  showLoader(true);
  if ($('#enrichChk').checked && ENRICH_OK !== false && need.length){
    abortEnrich = false;
    let mi = 0; $('#ldTitle').textContent = 'Grzebię w Twoim feedzie…';
    const iv = setInterval(() => swapTitle(LD_MSGS[mi++ % LD_MSGS.length]), 2400);
    // bez liczb, które zdradzałyby wynik: tylko procent postępu
    await enrich(need, (d, t) => {
      const pct = Math.round(d / t * 100);
      $('#ldBar i').style.width = pct + '%'; $('#ldCount').textContent = pct + '%';
    });
    clearInterval(iv);
    if (ENRICH_OK === false) status('Nie udało się pobrać twórców z TikToka. Reszta statystyk działa.', true);
  } else {
    await new Promise(r => setTimeout(r, 900)); // krótki moment na „budowanie napięcia”
  }
  const S = compute(DATA, year, samples);
  S.enrichTried = $('#enrichChk').checked && need.length > 0;
  S.cmp = await fetchCompare(S);
  showLoader(false);
  startStory(S);
}
function showLoader(on){
  if (on){
    $('#landing').classList.add('hidden'); $('#story').classList.add('hidden'); $('#loader').classList.remove('hidden');
    $('#ldBar i').style.width = '0'; $('#ldCount').textContent = '';
    const enriching = $('#enrichChk').checked;
    $('#ldMsg').textContent = enriching ? 'rozpoznaję twórców i tematy' : 'liczę';
    $('#ldBar').classList.toggle('hidden', !enriching); $('#ldSkip').classList.toggle('hidden', !enriching);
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
    if (!yearsIn(D).length) return status('Nie znalazłem w plikach żadnej aktywności z datami. Sprawdź, czy to eksport z TikToka albo Instagrama w formacie JSON.', true);
    D.platform = D.platform || 'tiktok';
    DATASETS[D.platform] = D;
    // po dodaniu drugiej platformy domyślnie pokazujemy oba razem
    VIEW = DATASETS.tiktok && DATASETS.instagram ? 'both' : D.platform;
    useView();
  } catch (e){ console.error(e); status(e.message || String(e), true); }
}
const handleFile = f => handleFiles([f]);
function run(json){ runData(parseExport(json)); }
function runData(D){ D.platform = D.platform || 'tiktok'; DATASETS[D.platform] = D; VIEW = D.platform; useView(); }
// Wczytane eksporty (po jednym na platformę) i to, co pokazujemy: tiktok / instagram / both
const DATASETS = {}; let VIEW = 'tiktok';
function useView(){
  DATA = VIEW === 'both' ? mergeData(DATASETS.tiktok, DATASETS.instagram) : DATASETS[VIEW];
  YEARS = yearsIn(DATA);
  status(''); showSetup();
}

/* ---------- krok ustawień: dobrowolne zgody + wielkość próbki ---------- */
const MAX_SAMPLE = 20000;   // ok. 13 min przy ~25 filmach/s
let sampleMode = localStorage.getItem('sw_sample_mode') === 'pct' ? 'pct' : 'count';
// Podział próbki między historię oglądania i polubienia; w trybie procentowym ten sam procent z obu
function sampleSplit(w, l){
  if (sampleMode === 'pct'){
    const p = (Number($('#samplePct').value) || 5) / 100;
    let nW = Math.round(w * p), nL = Math.round(l * p);
    const k = Math.min(1, MAX_SAMPLE / Math.max(1, nW + nL));
    return {nW: Math.round(nW * k), nL: Math.round(nL * k)};
  }
  const N = Number($('#sampleN').value) || 500, nW = Math.min(w, Math.round(N * 0.65));
  return {nW, nL: Math.min(l, N - nW)};
}
const yearPool = () => { const y = YEARS[0], f = x => vidId(x.link) && x.date.getFullYear() === y; return [DATA.watch.filter(f).length, DATA.likes.filter(f).length]; };
const sampleSize = () => { const {nW, nL} = sampleSplit(...yearPool()); return nW + nL; };
function showSetup(){
  const ig = DATA.platform === 'instagram';
  // Instagram podaje autorów w eksporcie, więc nie ma czego wysyłać do TikToka
  $('#enrichBlock').classList.toggle('hidden', ig || !DATA.watch.some(x => vidId(x.link)));
  $('#cmpRow').classList.toggle('hidden', !API || VIEW === 'both');
  $('#enrichChk').checked = false; $('#cmpChk').checked = false;
  $('#drop').classList.add('hidden'); $('#setup').classList.remove('hidden');
  // łączenie platform: propozycja dodania drugiego pliku albo wybór zakresu
  const both = !!(DATASETS.tiktok && DATASETS.instagram);
  $('#combineAsk').hidden = both; $('#combineMode').hidden = !both;
  $('#otherPlat').textContent = DATASETS.tiktok ? 'Instagrama' : 'TikToka';
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === VIEW));
  updateSample();
  $('#setup').scrollIntoView({behavior:'smooth', block:'center'});
}
function updateSample(){
  if (!DATA) return;
  const pct = sampleMode === 'pct', [w, l] = yearPool(), n = sampleSize();
  $('#sampleN').hidden = pct; $('#samplePct').hidden = !pct;
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === sampleMode));
  $('#sampleLabel').textContent = pct ? `${$('#samplePct').value}% Twoich filmów z ${YEARS[0]}` : 'Ile filmów sprawdzić';
  const capped = pct && Math.round((w + l) * $('#samplePct').value / 100) > MAX_SAMPLE;
  $('#sampleOut').textContent = fmt(n) + ' filmów' + (capped ? ' (limit)' : '');
  const sec = Math.max(5, Math.round(n / 25));   // ~25 filmów/s przez serwer
  $('#sampleEta').textContent = sec < 60 ? `ok. ${sec} s` : `ok. ${Math.round(sec/60)} min`;
  $('#sampleBox').classList.toggle('off', !$('#enrichChk').checked);
  localStorage.setItem('sw_sample', $('#sampleN').value); localStorage.setItem('sw_sample_pct', $('#samplePct').value); localStorage.setItem('sw_sample_mode', sampleMode);
}
$('#sampleN').value = localStorage.getItem('sw_sample') || 500;
$('#samplePct').value = localStorage.getItem('sw_sample_pct') || 5;
$('#sampleN').oninput = updateSample; $('#samplePct').oninput = updateSample;
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { sampleMode = b.dataset.mode; updateSample(); });
$('#enrichChk').onchange = updateSample;
$('#goBtn').onclick = () => {
  Sound.unlock();
  // anonimowy licznik dla statystyk: tylko platforma i wybrane opcje, bez identyfikatorów
  if (API) fetch('/api/event', {method:'POST', keepalive:true, headers:{'content-type':'application/json'}, body:JSON.stringify({
    type:'start', platform:DATA.platform || 'tiktok', enrich:$('#enrichChk').checked, compare:$('#cmpChk').checked, sample:sampleSize()})}).catch(() => {});
  prepare(YEARS[0]);
};
$('#addOther').onclick = () => { Sound.unlock(); fileIn.value = ''; fileIn.click(); };
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { VIEW = b.dataset.view; useView(); });
$('#cancelBtn').onclick = () => { DATA = null; delete DATASETS.tiktok; delete DATASETS.instagram; $('#setup').classList.add('hidden'); $('#drop').classList.remove('hidden'); fileIn.value = ''; };

/* ---------- strona startowa ---------- */
// przełącznik TikTok / Instagram: zmienia teksty i instrukcję (rozpoznawanie pliku i tak jest automatyczne)
const PLAT_TEXT = {
  tiktok:{app:'TikTok', lead:'Wrzuć eksport swoich danych z TikToka. Policzymy, kogo oglądasz najczęściej, o której scrollujesz najwięcej, ile trwała Twoja najdłuższa sesja i komu wysyłasz najwięcej filmików. Wynik dostajesz jako krótką opowieść z muzyką, jak podsumowanie roku w Spotify.', drop:'Upuść tu plik z TikToka', dropsmall:'user_data_tiktok.json albo cały .zip'},
  instagram:{app:'Instagram', lead:'Wrzuć eksport swoich danych z Instagrama. Policzymy, czyje rolki oglądasz najczęściej, komu lajkujesz relacje, o której scrollujesz najwięcej, ile reklam przewinęło się przez Twój feed i z kim piszesz najwięcej. Wynik dostajesz jako krótką opowieść z muzyką.', drop:'Upuść tu plik z Instagrama', dropsmall:'cały .zip z eksportu (format JSON)'},
};
function setPlatform(pl){
  document.querySelectorAll('[data-plat]').forEach(b => b.setAttribute('aria-selected', b.dataset.plat === pl));
  document.querySelectorAll('[data-p]').forEach(el => { el.textContent = PLAT_TEXT[pl][el.dataset.p]; });
  document.querySelectorAll('[data-plat-only]').forEach(el => el.hidden = el.dataset.platOnly !== pl);
  document.title = `Scroll Wrapped: Twój rok na ${pl === 'instagram' ? 'Instagramie' : 'TikToku'}`;
  if (location.hash !== '#' + pl) history.replaceState(null, '', pl === 'instagram' ? '#instagram' : location.pathname);
}
document.querySelectorAll('.plat-tabs [data-plat]').forEach(b => b.onclick = () => setPlatform(b.dataset.plat));
setPlatform(location.hash === '#instagram' ? 'instagram' : 'tiktok');

const fileIn = $('#file'), drop = $('#drop');
drop.onclick = () => { Sound.unlock(); fileIn.click(); };
drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') fileIn.click(); };
fileIn.onchange = () => fileIn.files.length && handleFiles(fileIn.files);
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => e.dataTransfer.files.length && handleFiles(e.dataTransfer.files));
