// Procedural Web Audio: a pitch-tracked engine oscillator, filtered noise
// for tire squeal and wall scrape, countdown beeps, surge and finish chimes.
// Everything is synthesized; the game ships no audio files.
export function makeAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let noiseGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();

      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 1400;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(nf);
      nf.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur = 0.14, vol = 0.16, type = 'square') {
    if (!ensure() || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  return {
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (noiseGain) noiseGain.gain.value = 0;
      return muted;
    },
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    engine(speedRatio, drifting, scraping) {
      if (!ctx || muted) return;
      engine.frequency.value = 60 + speedRatio * 190;
      engineGain.gain.value = 0.035 + speedRatio * 0.05;
      noiseGain.gain.value = scraping ? 0.14 : drifting ? 0.07 : 0;
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.4 : 0.16, 0.2);
    },
    surge() {
      beep(660, 0.2, 0.12, 'triangle');
      setTimeout(() => beep(990, 0.24, 0.12, 'triangle'), 60);
    },
    bump() {
      beep(140, 0.1, 0.16, 'square');
    },
    finish() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, 0.14, 'triangle'), i * 110));
    },
  };
}
