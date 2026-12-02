"use strict";
/* Muzyka i efekty: syntezowane w Web Audio (bez plików i licencji).
   Celowo łagodne: wolne tempo, same sinusy i trójkąty przez filtr dolnoprzepustowy,
   bez szumowych perkusjonaliów i ostrych częstotliwości. Domyślnie cicho. */
const Sound = (() => {
  let ctx = null, master, music, sfxBus, filter, delay;
  let muted = localStorage.getItem('sw_muted') !== '0';   // domyślnie wyciszone; włącza się przyciskiem
  let playing = false, nextT = 0, step = 0, timer = null, energy = 0;
  const VOL = 0.2;                      // głośność całości
  const BPM = 82, EIGHTH = 60 / BPM / 2;
  // Fmaj7 – Em7 – Dm7 – Cmaj7: ciepłe, spokojne akordy (MIDI)
  const CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const CUT = [900, 1400, 2000];

  function init(){
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3;
    master = ctx.createGain(); master.gain.value = muted ? 0 : VOL;
    music = ctx.createGain(); music.gain.value = 0;
    filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = CUT[0]; filter.Q.value = 0.3;
    sfxBus = ctx.createBiquadFilter(); sfxBus.type = 'lowpass'; sfxBus.frequency.value = 2500;
    delay = ctx.createDelay(1); delay.delayTime.value = EIGHTH * 3;
    const fb = ctx.createGain(), wet = ctx.createGain(); fb.gain.value = 0.25; wet.gain.value = 0.3;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(filter);
    music.connect(filter); filter.connect(comp); sfxBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    return true;
  }
  // miękka obwiednia: bez twardych ataków, które „klikają”
  function tone(type, f, t, attack, hold, release, peak, dest){
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + attack + hold + release + 0.05);
    return o;
  }

  /* ---------- instrumenty ---------- */
  const pad = (t, chord, dur) => chord.forEach((m, i) => tone(i % 2 ? 'sine' : 'triangle', hz(m), t, 0.8, dur - 1.4, 0.6, 0.022, music));
  const bass = (t, m) => tone('sine', hz(m), t, 0.02, 0.35, 0.5, 0.11, music);
  function kick(t){ const o = tone('sine', 95, t, 0.005, 0.02, 0.28, 0.22, music); o.frequency.exponentialRampToValueAtTime(48, t + 0.15); }
  function bell(t, m){ const o = tone('sine', hz(m), t, 0.01, 0.02, 0.9, 0.035, music); const g = ctx.createGain(); g.gain.value = 0.7; o.connect(g); g.connect(delay); }

  function schedule(t, s){
    const bar = Math.floor(s / 8) % 4, b = s % 8, chord = CHORDS[bar];
    if (b === 0) pad(t, chord, EIGHTH * 8);
    if (energy >= 1){
      if (b === 0 || b === 4) kick(t);
      if (b === 0) bass(t, chord[0] - 12);
      if (b === 5) bass(t, chord[0] - 12 + 7);
    }
    if (energy >= 2 && (b === 2 || b === 6 || (b === 7 && bar % 2))) bell(t, chord[(b + bar) % 4] + 12);
  }
  function loop(){ while (nextT < ctx.currentTime + 0.2){ schedule(nextT, step++); nextT += EIGHTH; } }

  /* ---------- efekty: krótkie, ciche, bez szumu ---------- */
  const SFX = {
    whoosh(t){ const o = tone('sine', 220, t, 0.06, 0.02, 0.25, 0.05, sfxBus); o.frequency.exponentialRampToValueAtTime(440, t + 0.3); },
    pop(t){ const o = tone('sine', 520, t, 0.01, 0.02, 0.15, 0.07, sfxBus); o.frequency.exponentialRampToValueAtTime(780, t + 0.08); },
    boom(t){ const o = tone('sine', 120, t, 0.01, 0.05, 0.5, 0.16, sfxBus); o.frequency.exponentialRampToValueAtTime(60, t + 0.35); },
    win(t){ [72, 76, 79].forEach((m, i) => tone('sine', hz(m), t + i * 0.09, 0.01, 0.05, 0.5, 0.06, sfxBus)); },
    fail(t){ const o = tone('sine', 330, t, 0.01, 0.08, 0.35, 0.06, sfxBus); o.frequency.exponentialRampToValueAtTime(220, t + 0.35); },
    click(t){ tone('sine', 660, t, 0.005, 0.01, 0.06, 0.04, sfxBus); },
  };

  return {
    get muted(){ return muted; },
    unlock(){ if (init() && ctx.state === 'suspended') ctx.resume(); },
    start(){
      if (!init() || playing) return;
      if (ctx.state === 'suspended') ctx.resume();
      playing = true; nextT = ctx.currentTime + 0.1; step = 0;
      music.gain.cancelScheduledValues(ctx.currentTime);
      music.gain.setValueAtTime(0, ctx.currentTime); music.gain.linearRampToValueAtTime(0.8, ctx.currentTime + 3);
      timer = setInterval(loop, 40);
    },
    stop(){
      if (!playing) return; playing = false;
      music.gain.cancelScheduledValues(ctx.currentTime);
      music.gain.setValueAtTime(music.gain.value, ctx.currentTime); music.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8);
      setTimeout(() => { if (!playing) clearInterval(timer); }, 900);
    },
    setEnergy(e){
      energy = Math.max(0, Math.min(2, e | 0));
      if (ctx) filter.frequency.setTargetAtTime(CUT[energy], ctx.currentTime, 0.8);
    },
    sfx(name){
      if (!ctx || muted || !SFX[name]) return;   // nieznane efekty (np. dawne „tick”) są po prostu ciche
      SFX[name](ctx.currentTime + 0.01);
    },
    toggle(){
      muted = !muted; localStorage.setItem('sw_muted', muted ? '1' : '0');
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : VOL, ctx.currentTime, 0.1);
      return muted;
    },
  };
})();
