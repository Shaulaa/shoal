import { brownNoise, getAudio, whiteNoise } from './context.js';

/**
 * Ambient water sound, synthesized: a slow wash of filtered brown noise, the
 * fizz of the air stone's stream, and random little bubble blips. Off until
 * the visitor turns it on (PRD: default off); pauses while the tab is hidden.
 *
 * @param {typeof import('../config.js').config.audio} settings
 */
export function createAmbience(settings) {
  /** @type {{ ctx: AudioContext, out: GainNode, sources: AudioScheduledSourceNode[], timer: number } | null} */
  let running = null;

  function bubbleBlip(ctx, out) {
    const t = ctx.currentTime + 0.01;
    const from = 450 + Math.random() * 900;
    const length = 0.05 + Math.random() * 0.05;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(from * (1.5 + Math.random() * 0.4), t + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.03 + Math.random() * 0.06, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  function scheduleBubbles() {
    if (!running) return;
    // Exponential gaps (mean ~0.3 s): irregular, like real bubbles, never a loop.
    const gap = -Math.log(1 - Math.random()) * 300;
    running.timer = window.setTimeout(() => {
      if (!running) return;
      bubbleBlip(running.ctx, running.out);
      if (Math.random() < 0.3) bubbleBlip(running.ctx, running.out); // sometimes two at once
      scheduleBubbles();
    }, gap);
  }

  function start() {
    if (running) return true;
    const audio = getAudio();
    if (!audio) return false;
    const { ctx, master } = audio;

    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(master);
    out.gain.setTargetAtTime(settings.ambientVolume, ctx.currentTime, 0.8); // fade in

    // Water wash: looping brown noise through a low-pass whose cutoff breathes slowly.
    const wash = ctx.createBufferSource();
    wash.buffer = brownNoise(ctx, 4);
    wash.loop = true;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 520;
    lowpass.Q.value = 0.4;
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.08;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 180;
    swell.connect(swellDepth).connect(lowpass.frequency);
    const washLevel = ctx.createGain();
    washLevel.gain.value = 0.55;
    wash.connect(lowpass).connect(washLevel).connect(out);

    // Air stone: a fine fizz, fluttering.
    const fizz = ctx.createBufferSource();
    fizz.buffer = whiteNoise(ctx, 2);
    fizz.loop = true;
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 2600;
    bandpass.Q.value = 0.8;
    const fizzLevel = ctx.createGain();
    fizzLevel.gain.value = 0.035;
    const flutter = ctx.createOscillator();
    flutter.frequency.value = 5.5;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = 0.015;
    flutter.connect(flutterDepth).connect(fizzLevel.gain);
    fizz.connect(bandpass).connect(fizzLevel).connect(out);

    const sources = [wash, swell, fizz, flutter];
    sources.forEach((source) => source.start());
    running = { ctx, out, sources, timer: 0 };
    scheduleBubbles();
    return true;
  }

  function stop() {
    if (!running) return;
    const { ctx, out, sources, timer } = running;
    running = null;
    window.clearTimeout(timer);
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.25); // fade out, then tear down
    window.setTimeout(() => {
      sources.forEach((source) => source.stop());
      out.disconnect();
    }, 1500);
  }

  // Don't keep playing in a background tab.
  document.addEventListener('visibilitychange', () => {
    if (!running) return;
    if (document.visibilityState === 'hidden') running.ctx.suspend();
    else running.ctx.resume();
  });

  return {
    start,
    stop,
    get playing() {
      return running !== null;
    },
  };
}
