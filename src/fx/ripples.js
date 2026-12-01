import { Vector3, Vector4 } from 'three';

/** Must match RIPPLE_SLOTS in shaders/ripple.glsl. */
const SLOTS = 4;

/**
 * The last few ripples on one kind of surface (glass or water), as shader
 * uniforms. A new ripple overwrites the oldest slot.
 *
 * @param {{ value: number }} time shared clock uniform (seconds) the shaders also read
 */
export function createRipples(time) {
  const uniforms = {
    // xyz: origin, w: start time (far in the past = inactive)
    uRipples: { value: Array.from({ length: SLOTS }, () => new Vector4(0, 0, 0, -1e4)) },
    uRippleNormals: { value: Array.from({ length: SLOTS }, () => new Vector3(0, 1, 0)) },
  };
  let next = 0;

  return {
    uniforms,
    /**
     * @param {{ x: number, y: number, z: number }} point
     * @param {{ x: number, y: number, z: number }} normal outward normal of the surface that was hit
     */
    add(point, normal) {
      uniforms.uRipples.value[next].set(point.x, point.y, point.z, time.value);
      uniforms.uRippleNormals.value[next].set(normal.x, normal.y, normal.z);
      next = (next + 1) % SLOTS;
    },
  };
}
