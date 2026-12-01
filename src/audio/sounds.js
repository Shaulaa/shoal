/**
 * Interaction sounds synthesized with the Web Audio API: no audio files, in
 * keeping with "every asset is made in code". The AudioContext is created on
 * the first sound, which always follows a tap, so browsers allow it to play.
 *
 * @param {typeof import('../config.js').config.audio} settings
 */
export function createSounds(settings) {
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {AudioBuffer | null} */
  let noise = null;

  function ready() {
    if (!settings.effects) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.connect(ctx.destination);
      // Half a second of white noise, reused for clicks.
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    master.gain.value = settings.volume;
    return ctx;
  }

  /** A pitched blip: fast attack, exponential decay, optional pitch glide. */
  function tone(start, { from, to, peak, decay, type = 'sine' }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + decay);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + decay + 0.02);
  }

  /** A short filtered noise burst, the "contact" of a knuckle or a drop. */
  function click(start, { frequency, q, peak, decay }) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    source.connect(filter).connect(gain).connect(master);
    source.start(start, Math.random() * 0.4, decay + 0.02);
  }

  return {
    /** "Tok": a knuckle on thick glass. Slightly varied so repeats don't sound looped. */
    knock() {
      if (!ready()) return;
      const t = ctx.currentTime + 0.005;
      const pitch = 0.94 + Math.random() * 0.12;
      tone(t, { from: 540 * pitch, to: 470 * pitch, peak: 0.5, decay: 0.17 });
      tone(t, { from: 1380 * pitch, to: 1300 * pitch, peak: 0.16, decay: 0.06 });
      click(t, { frequency: 3200, q: 1.1, peak: 0.35, decay: 0.018 });
    },

    /** "Plip": food landing on the water, a rising bloop over a soft splash. */
    plop() {
      if (!ready()) return;
      const t = ctx.currentTime + 0.005;
      const pitch = 0.9 + Math.random() * 0.2;
      tone(t, { from: 420 * pitch, to: 1150 * pitch, peak: 0.22, decay: 0.08 });
      click(t, { frequency: 1800, q: 0.7, peak: 0.12, decay: 0.05 });
    },
  };
}
