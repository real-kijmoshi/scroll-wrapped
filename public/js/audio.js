"use strict";
/* Muzyka i efekty: syntezowane w Web Audio, bez plików i licencji.
   Chill house 108 BPM: rozstrojone pady przez filtr, sub-bas z „sidechainem” od stopy,
   klaśnięcia i hi-haty, melodia z dźwięków akordu, pogłos (splot) i echo ping-pong.
   Warstwy wchodzą z energią slajdu: 0 = pad + dzwoneczki, 1 = + stopa i bas, 2 = pełny bit. */

function createEngine(ctx, out){
  const BPM = 108, S16 = 60 / BPM / 4;
  // Am7 – Fmaj7 – C/G – G6 (MIDI) i podstawy basu
  const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 60, 64, 67], [55, 59, 62, 64]];
  const ROOTS = [33, 29, 36, 31];
  const MOTIF = [[0, 3], [3, 2], [6, 1], [10, 0], [12, 1], [14, 2]];   // [krok, indeks dźwięku akordu]
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  let energy = 0;

  /* ---------- tor sygnału ---------- */
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 13000; tone.Q.value = 0.5;   // nic ostrego powyżej 11 kHz
  const master = ctx.createGain(); master.gain.value = 1;
  comp.connect(tone); tone.connect(master); master.connect(out);

  const duck = ctx.createGain(); duck.connect(comp);                // pady i bas „oddychają” ze stopą
  const music = ctx.createGain(); music.gain.value = 0.9; music.connect(duck);
  const drums = ctx.createGain(); drums.gain.value = 0.9; drums.connect(comp);

  // pogłos: odpowiedź impulsowa ze stereo-szumu z wykładniczym wybrzmieniem
  const verb = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++){ const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  verb.buffer = ir;
  const verbIn = ctx.createGain(), verbOut = ctx.createGain(); verbOut.gain.value = 0.42;
  const verbHp = ctx.createBiquadFilter(); verbHp.type = 'highpass'; verbHp.frequency.value = 220;   // bez dudnienia w pogłosie
  verbIn.connect(verbHp); verbHp.connect(verb); verb.connect(verbOut); verbOut.connect(duck);

  // echo ping-pong (lewo-prawo)
  const dl = ctx.createDelay(1), dr = ctx.createDelay(1), fb = ctx.createGain(), dIn = ctx.createGain(), dOut = ctx.createGain();
  dl.delayTime.value = S16 * 3; dr.delayTime.value = S16 * 3; fb.gain.value = 0.38; dOut.gain.value = 0.35;
  const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 3200;
  const merge = ctx.createChannelMerger(2);
  dIn.connect(dl); dl.connect(dr); dr.connect(dlp); dlp.connect(fb); fb.connect(dl);
  dl.connect(merge, 0, 0); dr.connect(merge, 0, 1); merge.connect(dOut); dOut.connect(duck); dOut.connect(verbIn);

  // wspólny filtr padów z wolnym LFO
  const padF = ctx.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 1100; padF.Q.value = 0.9;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.07; lfoG.gain.value = 260;
  lfo.connect(lfoG); lfoG.connect(padF.frequency); lfo.start();
  const padBus = ctx.createGain(); padBus.gain.value = 1; padF.connect(padBus); padBus.connect(music);
  const padSend = ctx.createGain(); padSend.gain.value = 0.55; padF.connect(padSend); padSend.connect(verbIn);

  // szum do perkusji
  const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  /* ---------- klocki ---------- */
  function env(g, t, a, peak, d, sus, rel, len){
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(peak * sus, t + a, d / 3);
    g.gain.setTargetAtTime(0.0001, t + len, rel / 4);
  }
  function osc(type, f, t, stop, dest, detune = 0){ const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(dest); o.start(t); o.stop(stop); return o; }
  function pan(v, dest){ const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = v; p.connect(dest); return p; }
  function noise(t, dur, dest){ const s = ctx.createBufferSource(); s.buffer = nb; s.connect(dest); s.start(t, Math.random() * 0.8); s.stop(t + dur); return s; }

  function pad(t, chord, len){
    chord.forEach((m, i) => {
      const g = ctx.createGain(); env(g, t, 1.1, energy === 0 ? 0.045 : 0.032, 1, 1, 1.6, len); g.connect(pan(i % 2 ? 0.65 : -0.65, padF));
      osc('sawtooth', hz(m), t, t + len + 2, g, -7); osc('sawtooth', hz(m), t, t + len + 2, g, 7);
      if (i === 0) osc('triangle', hz(m - 12), t, t + len + 2, g);
    });
  }
  function bass(t, m, len){
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    env(g, t, 0.006, 0.3, 0.25, 0.55, 0.12, len); g.connect(f); f.connect(music);
    osc('sine', hz(m), t, t + len + 0.4, g); const o2 = ctx.createGain(); o2.gain.value = 0.25; o2.connect(g); osc('triangle', hz(m + 12), t, t + len + 0.4, o2);
  }
  function kick(t){
    const g = ctx.createGain(); g.connect(drums);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.95, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    const o = osc('sine', 150, t, t + 0.42, g); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    const c = ctx.createGain(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500; c.gain.setValueAtTime(0.06, t); c.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
    hp.connect(c); c.connect(drums); noise(t, 0.02, hp);
    // sidechain: pady i bas na chwilę się cofają
    duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(0.5, t); duck.gain.setTargetAtTime(1, t + 0.04, 0.08);
  }
  function clap(t, lvl){
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.9;
    const g = ctx.createGain(); bp.connect(g); g.connect(pan(0.05, drums));
    const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(verbIn);
    g.gain.setValueAtTime(0.0001, t);
    [0, 0.011, 0.022].forEach((o, i) => { g.gain.linearRampToValueAtTime(lvl * (i === 2 ? 1 : 0.7), t + o + 0.001); g.gain.exponentialRampToValueAtTime(lvl * 0.15, t + o + 0.009); });
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    noise(t, 0.22, bp);
  }
  function hat(t, lvl, open){
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 10500;
    const g = ctx.createGain(); hp.connect(lp); lp.connect(g); g.connect(pan(0.25, drums));
    g.gain.setValueAtTime(lvl, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.18 : 0.045));
    noise(t, open ? 0.2 : 0.06, hp);
  }
  function pluck(t, m, lvl){
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(3400, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.3);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lvl, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    f.connect(g); g.connect(music);
    const sd = ctx.createGain(); sd.gain.value = 0.7; g.connect(sd); sd.connect(dIn);
    const sv = ctx.createGain(); sv.gain.value = 0.4; g.connect(sv); sv.connect(verbIn);
    osc('triangle', hz(m), t, t + 0.6, f); const o2 = ctx.createGain(); o2.gain.value = 0.3; o2.connect(f); osc('sine', hz(m + 12), t, t + 0.6, o2);
  }
  function bell(t, m){
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.085, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    g.connect(pan(Math.random() * 0.8 - 0.4, music)); const sv = ctx.createGain(); sv.gain.value = 0.9; g.connect(sv); sv.connect(verbIn); g.connect(dIn);
    osc('sine', hz(m), t, t + 1.7, g); const o2 = ctx.createGain(); o2.gain.value = 0.12; o2.connect(g); osc('sine', hz(m) * 3.01, t, t + 0.6, o2);
  }

  /* ---------- sekwencer: jeden krok = szesnastka ---------- */
  function step(t, s){
    const bar = Math.floor(s / 16) % 4, b = s % 16, ch = CHORDS[bar], swing = b % 2 ? S16 * 0.12 : 0;
    if (b === 0) pad(t, ch, S16 * 16);
    if (energy === 0 && (b === 0 || b === 6 || b === 10)) bell(t, ch[(b / 2 + bar) % 4] + 12);
    if (energy >= 1){
      if (b % 4 === 0 && (energy >= 2 || b === 0 || b === 8)) kick(t);
      if ([0, 3, 6, 8, 11, 14].includes(b) && (energy >= 2 || b % 8 === 0 || b === 6)) bass(t, ROOTS[bar] + (b === 14 ? 7 : 0), S16 * (b === 6 ? 2 : 1.6));
      if (b === 4 || b === 12) clap(t, energy >= 2 ? 0.2 : 0.12);
    }
    if (energy >= 2){
      if (b % 2 === 0 || b % 4 === 3) hat(t + swing, b % 4 === 2 ? 0.07 : 0.04, b === 14);
      const mo = MOTIF.find(x => x[0] === b);
      if (mo) pluck(t + swing, ch[(mo[1] + bar) % 4] + 12, 0.11);
    } else if (energy === 1){
      const mo = MOTIF.find(x => x[0] === b && (b === 0 || b === 10));
      if (mo) pluck(t, ch[(mo[1] + bar) % 4] + 12, 0.08);
    }
  }

  /* ---------- efekty ---------- */
  const fx = ctx.createGain(); fx.gain.value = 0.8; fx.connect(comp); const fxVerb = ctx.createGain(); fxVerb.gain.value = 0.6; fx.connect(fxVerb); fxVerb.connect(verbIn);
  const SFX = {
    whoosh(t){ const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(2200, t + 0.35);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      bp.connect(g); g.connect(fx); noise(t, 0.5, bp); },
    pop(t){ pluck(t, 84, 0.12); },
    boom(t){ const g = ctx.createGain(); g.connect(fx); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      const o = osc('sine', 110, t, t + 1.3, g); o.frequency.exponentialRampToValueAtTime(38, t + 0.6);
      [69, 76, 81].forEach((m, i) => bell(t + 0.02 + i * 0.03, m)); },
    win(t){ [72, 76, 79, 84].forEach((m, i) => pluck(t + i * 0.075, m, 0.12)); },
    fail(t){ [64, 60].forEach((m, i) => pluck(t + i * 0.14, m, 0.1)); },
    click(t){ pluck(t, 91, 0.05); },
  };
  return {
    S16, master, step,
    setEnergy(e, t){ energy = Math.max(0, Math.min(2, e | 0)); padF.frequency.setTargetAtTime([1100, 1500, 2400][energy], t, 1.2); },
    sfx(name, t){ SFX[name] && SFX[name](t); },
  };
}

const Sound = (() => {
  let ctx = null, eng = null, out = null;
  let muted = localStorage.getItem('sw_muted') === '1';   // domyślnie gra; wyciszenie zapamiętujemy
  let playing = false, nextT = 0, s = 0, timer = null;
  const VOL = 0.55;
  function init(){
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    eng = createEngine(ctx, out);
    return true;
  }
  const target = () => (muted || !playing) ? 0 : VOL;
  return {
    get muted(){ return muted; },
    unlock(){ if (init() && ctx.state === 'suspended') ctx.resume(); },
    start(){
      if (!init() || playing) return;
      if (ctx.state === 'suspended') ctx.resume();
      playing = true; nextT = ctx.currentTime + 0.1; s = 0;
      out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(target(), ctx.currentTime, 0.8);
      timer = setInterval(() => { while (nextT < ctx.currentTime + 0.2){ eng.step(nextT, s++); nextT += eng.S16; } }, 30);
    },
    stop(){
      if (!playing) return; playing = false;
      out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      setTimeout(() => { if (!playing) clearInterval(timer); }, 1200);
    },
    setEnergy(e){ if (eng) eng.setEnergy(e, ctx.currentTime); },
    sfx(name){ if (ctx && !muted && playing) eng.sfx(name, ctx.currentTime + 0.01); },
    toggle(){ muted = !muted; localStorage.setItem('sw_muted', muted ? '1' : '0'); if (ctx) out.gain.setTargetAtTime(target(), ctx.currentTime, 0.15); return muted; },
  };
})();
