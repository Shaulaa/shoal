import { getAudio, whiteNoise } from './context.js';

/**
 * Interaction sounds synthesized with the Web Audio API: no audio files, in
 * keeping with "every asset is made in code".
 *
 * @param {typeof import('../config.js').config.audio} settings
 */
export function createSounds(settings) {
  /** @type {GainNode | null} */
  let out = null;
  /** @type {AudioBuffer | null} */
  let noise = null;

  function ready() {
    if (!settings.effects) return null;
    const audio = getAudio();
    if (!audio) return null;
    if (!out) {
      out = audio.ctx.createGain();
      out.connect(audio.master);
      noise = whiteNoise(audio.ctx, 0.5);
    }
    out.gain.value = settings.volume;
    return audio.ctx;
  }

  /** A pitched blip: fast attack, exponential decay, optional pitch glide. */
  function tone(ctx, start, { from, to, peak, decay, type = 'sine' }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + decay);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + decay + 0.02);
  }

  /** A short filtered noise burst, the "contact" of a knuckle or a drop. */
  function click(ctx, start, { frequency, q, peak, decay }) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    source.connect(filter).connect(gain).connect(out);
    source.start(start, Math.random() * 0.4, decay + 0.02);
  }

  return {
    /** "Tok": a knuckle on thick glass. Slightly varied so repeats don't sound looped. */
    knock() {
      const ctx = ready();
      if (!ctx) return;
      const t = ctx.currentTime + 0.005;
      const pitch = 0.94 + Math.random() * 0.12;
      tone(ctx, t, { from: 540 * pitch, to: 470 * pitch, peak: 0.5, decay: 0.17 });
      tone(ctx, t, { from: 1380 * pitch, to: 1300 * pitch, peak: 0.16, decay: 0.06 });
      click(ctx, t, { frequency: 3200, q: 1.1, peak: 0.35, decay: 0.018 });
    },

    /** "Plip": food landing on the water, a rising bloop over a soft splash. */
    plop() {
      const ctx = ready();
      if (!ctx) return;
      const t = ctx.currentTime + 0.005;
      const pitch = 0.9 + Math.random() * 0.2;
      tone(ctx, t, { from: 420 * pitch, to: 1150 * pitch, peak: 0.22, decay: 0.08 });
      click(ctx, t, { frequency: 1800, q: 0.7, peak: 0.12, decay: 0.05 });
    },
  };
}
