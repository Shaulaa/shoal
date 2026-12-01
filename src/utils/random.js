/**
 * Independent random stream derived from a base seed, so each part of the
 * world (sand, rocks, each fish species…) can draw numbers without
 * reshuffling the others when one of them changes.
 *
 * @param {number} seed
 * @param {number} salt distinct per consumer
 */
export function createStream(seed, salt) {
  // mulberry32 mixes its state well, so a plain XOR of the salt is enough.
  return createRandom((Math.imul(seed, 2654435761) ^ salt) >>> 0);
}

/**
 * Small seeded PRNG (mulberry32). The whole tank is generated from one seed,
 * so the same seed always builds the same aquascape.
 *
 * @param {number} seed
 */
export function createRandom(seed) {
  let state = seed >>> 0;

  /** @returns {number} float in [0, 1) */
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    /** float in [min, max) */
    range: (min, max) => min + (max - min) * next(),
    /** symmetric jitter in [-amount, amount) */
    spread: (amount) => (next() * 2 - 1) * amount,
    /** @template T @param {T[]} items @returns {T} */
    pick: (items) => items[Math.floor(next() * items.length)],
    /** A fresh integer seed, for handing to a sub-generator. */
    seed: () => Math.floor(next() * 4294967296),
  };
}
