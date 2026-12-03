// audio.js — all sound is synthesized with WebAudio. One job: engine hum,
// skid noise, start-light beeps and the finish fanfare, with no audio files
// and a mute toggle. Nothing here is a recording of anything.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, skidSrc = null, skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      // Engine: two detuned saws through a low-pass, pitch follows speed.
      engineOsc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      osc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter); osc2.connect(filter);
      filter.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.frequency.value = 60; osc2.frequency.value = 91;
      engineOsc.start(); osc2.start();
      // Skid: looped filtered noise.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf; skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass'; skidFilter.frequency.value = 900;
      skidGain = ctx.createGain(); skidGain.gain.value = 0;
      skidSrc.connect(skidFilter); skidFilter.connect(skidGain); skidGain.connect(ctx.destination);
      skidSrc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, type = 'sine', vol = 0.2) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    engine(speed01, drifting) {
      if (!ctx || muted || !started) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0.045 + speed01 * 0.05, t, 0.1);
      skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, t, 0.08);
    },
    lightBeep() { beep(660, 0.12, 'square', 0.15); },
    goBeep() { beep(990, 0.35, 'square', 0.2); },
    lapBeep() { beep(520, 0.1, 'sine', 0.15); setTimeout(() => beep(780, 0.14, 'sine', 0.15), 110); },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.2), i * 130));
    },
  };
}
