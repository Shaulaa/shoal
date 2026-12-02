/** @type {{ ctx: AudioContext, master: GainNode } | null} */
let shared = null;

/**
 * The one AudioContext every sound plays through, created on first use. All
 * callers run from a visitor's tap or click, so browsers allow it to start.
 *
 * @returns {{ ctx: AudioContext, master: GainNode } | null} null without Web Audio
 */
export function getAudio() {
  if (!shared) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.connect(ctx.destination);
    shared = { ctx, master };
  }
  if (shared.ctx.state === 'suspended' && document.visibilityState === 'visible') shared.ctx.resume();
  return shared;
}

/** Seconds of white noise, for clicks and splashes. */
export function whiteNoise(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Seconds of brown noise (deep, rumbly), for the water wash. */
export function brownNoise(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return buffer;
}
