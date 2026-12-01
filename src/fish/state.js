/**
 * Flat per-fish state for every fish in the tank (structure of arrays).
 * The boids read and write it in one pass across species; each school works
 * on its own slice through `sliceFishState` views of the same memory.
 *
 * @param {number} capacity total fish across all species
 */
export function createFishState(capacity) {
  return {
    capacity,
    position: new Float32Array(capacity * 3),
    velocity: new Float32Array(capacity * 3),
    forward: new Float32Array(capacity * 3), // unit facing direction
    size: new Float32Array(capacity), // total body length
    speed: new Float32Array(capacity), // |velocity| / species max speed, drives the tail beat
    phase: new Float32Array(capacity), // tail wag phase
    bank: new Float32Array(capacity), // roll into turns, radians
    cruise: new Float32Array(capacity), // personal cruise speed multiplier
    wander: new Float32Array(capacity * 2), // slowly drifting steering bias (lateral, vertical)
    fear: new Float32Array(capacity), // 0 calm … 1+ panicking; decays back to 0
    fleeFrom: new Float32Array(capacity * 3), // where the scare came from
    hunger: new Float32Array(capacity), // 0 full … 1 starving; rises slowly, eating lowers it
    activity: new Uint8Array(capacity), // current behavior episode (see ACTIVITY in sim/boids.js)
    timer: new Float32Array(capacity), // seconds left in the current episode
    focus: new Int32Array(capacity), // fish this one is fixed on (the predator's mark), or -1
    species: new Uint8Array(capacity), // index into the species list
  };
}

/** Stride (values per fish) of each state array. */
const STRIDE = { position: 3, velocity: 3, forward: 3, wander: 2, fleeFrom: 3 };

/**
 * Views of fish [offset, offset + count) that share memory with `state`.
 *
 * @param {ReturnType<typeof createFishState>} state
 * @param {number} offset
 * @param {number} count
 */
export function sliceFishState(state, offset, count) {
  /** @type {Record<string, any>} */
  const slice = { offset, count };
  for (const [key, value] of Object.entries(state)) {
    if (!ArrayBuffer.isView(value)) continue;
    const stride = STRIDE[key] ?? 1;
    slice[key] = value.subarray(offset * stride, (offset + count) * stride);
  }
  return /** @type {ReturnType<typeof createFishState> & { offset: number, count: number }} */ (slice);
}
