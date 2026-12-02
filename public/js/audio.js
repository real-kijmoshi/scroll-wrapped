"use strict";
/* Muzyka i efekty dźwiękowe. Wszystko syntezowane na żywo w Web Audio:
   zero plików audio, zero problemów z licencjami. Muzyka ma 3 poziomy energii,
   które zmieniają się razem ze slajdami. */
const Sound = (() => {
  let ctx = null, master, music, sfxBus, filter, delay, noise;
  let muted = localStorage.getItem('sw_muted') === '1';
  let playing = false, nextT = 0, step = 0, timer = null, energy = 0, lastTick = 0;
  const BPM = 116, SIXTEENTH = 60 / BPM / 4;
  // Am – F – C – G (MIDI)
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const CUT = [1100, 2600, 9000];

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85;
    music = ctx.createGain(); music.gain.value = 0;
    filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = CUT[0]; filter.Q.value = 0.8;
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.7;
    delay = ctx.createDelay(1); delay.delayTime.value = SIXTEENTH * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const wet = ctx.createGain(); wet.gain.value = 0.28;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(filter);
    music.connect(filter); filter.connect(comp); sfxBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  const env = (g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  function osc(type, f, t, dur, peak, dest, a = 0.005) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); env(g, t, a, peak, dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + dur + 0.05);
    return o;
  }
  function noiseHit(t, dur, peak, type, freq, dest, q = 1) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q; env(g, t, 0.002, peak, dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    return f;
  }

  /* ---------- instrumenty ---------- */
  function kick(t) { const o = osc('sine', 150, t, 0.38, 0.95, music, 0.002); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); }
  function clap(t) { noiseHit(t, 0.16, 0.42, 'bandpass', 1700, music, 0.9); noiseHit(t + 0.012, 0.1, 0.25, 'bandpass', 2300, music); }
  function hat(t, open) { noiseHit(t, open ? 0.22 : 0.035, open ? 0.09 : 0.11, 'highpass', 7500, music); }
  function bass(t, m) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = hz(m); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + 0.2);
    env(g, t, 0.005, 0.32, 0.24); o.connect(f); f.connect(g); g.connect(music); o.start(t); o.stop(t + 0.32);
  }
  function pad(t, chord, dur) {
    chord.forEach(m => [-6, 6].forEach(det => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = det;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.35); g.gain.setValueAtTime(0.045, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(music); o.start(t); o.stop(t + dur + 0.05);
    }));
  }
  function pluck(t, m) {
    const o = osc('square', hz(m), t, 0.16, 0.07, music, 0.003);
    const g = ctx.createGain(); g.gain.value = 0.6; o.connect(g); g.connect(delay);
  }

  function schedule(t, s) {
    const bar = Math.floor(s / 16) % 4, b = s % 16, chord = CHORDS[bar];
    if (b === 0) pad(t, chord, SIXTEENTH * 16);
    if (b % 2 === 0) hat(t, energy >= 2 && b % 4 === 2);
    if (energy >= 1) {
      if (b === 0 || b === 8 || (energy >= 2 && (b === 4 || b === 12)) || (energy === 1 && b === 10)) kick(t);
      if (b === 4 || b === 12) clap(t);
      if ([0, 3, 6, 8, 11, 14].includes(b)) bass(t, chord[0] - 24);
    }
    if (energy >= 2) {
      const arp = [0, 1, 2, 1, 0, 2, 1, 2];
      if (b % 2 === 0) pluck(t, chord[arp[(b / 2) % 8]] + 12 + (b >= 8 ? 12 : 0));
    }
  }
  function loop() {
    while (nextT < ctx.currentTime + 0.15) { schedule(nextT, step++); nextT += SIXTEENTH; }
  }

  /* ---------- efekty ---------- */
  const SFX = {
    whoosh(t) { const f = noiseHit(t, 0.4, 0.35, 'bandpass', 400, sfxBus, 1.4); f.frequency.exponentialRampToValueAtTime(4200, t + 0.32); },
    pop(t) { const o = osc('sine', 520, t, 0.12, 0.35, sfxBus, 0.002); o.frequency.exponentialRampToValueAtTime(1250, t + 0.06); },
    boom(t) { const o = osc('sine', 120, t, 0.7, 0.9, sfxBus, 0.002); o.frequency.exponentialRampToValueAtTime(35, t + 0.4); noiseHit(t, 0.35, 0.25, 'lowpass', 900, sfxBus); },
    tick(t) { osc('square', 2400, t, 0.015, 0.03, sfxBus, 0.001); },
    type(t) { noiseHit(t, 0.025, 0.12, 'highpass', 3000, sfxBus); },
    win(t) { [72, 76, 79, 84].forEach((m, i) => osc('triangle', hz(m), t + i * 0.07, 0.3, 0.22, sfxBus)); },
    fail(t) { const o = osc('sawtooth', 220, t, 0.35, 0.15, sfxBus); o.frequency.exponentialRampToValueAtTime(90, t + 0.3); },
    sparkle(t) { for (let i = 0; i < 7; i++) osc('sine', 1800 + Math.random() * 2600, t + i * 0.045, 0.12, 0.06, sfxBus); },
    click(t) { osc('sine', 900, t, 0.04, 0.12, sfxBus, 0.001); },
  };

  return {
    get muted() { return muted; },
    unlock() { if (init() && ctx.state === 'suspended') ctx.resume(); },
    start() {
      if (!init() || playing) return;
      if (ctx.state === 'suspended') ctx.resume();
      playing = true; nextT = ctx.currentTime + 0.08; step = 0;
      music.gain.cancelScheduledValues(ctx.currentTime);
      music.gain.setValueAtTime(0.0001, ctx.currentTime); music.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 1.5);
      timer = setInterval(loop, 25);
    },
    stop() {
      if (!playing) return; playing = false;
      music.gain.cancelScheduledValues(ctx.currentTime);
      music.gain.setValueAtTime(music.gain.value, ctx.currentTime); music.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      setTimeout(() => { if (!playing) clearInterval(timer); }, 700);
    },
    setEnergy(e) {
      energy = Math.max(0, Math.min(2, e | 0));
      if (ctx) filter.frequency.setTargetAtTime(CUT[energy], ctx.currentTime, 0.4);
    },
    sfx(name) {
      if (!ctx || muted || !SFX[name]) return;
      if (name === 'tick' || name === 'type') { const n = performance.now(); if (n - lastTick < 55) return; lastTick = n; }
      SFX[name](ctx.currentTime + 0.005);
    },
    toggle() {
      muted = !muted; localStorage.setItem('sw_muted', muted ? '1' : '0');
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.05);
      return muted;
    },
  };
})();
