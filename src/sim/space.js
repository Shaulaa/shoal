/**
 * The open water fish may occupy: inside the glass, above the sand, below the
 * surface and outside rocks/corals. Spawning uses it now; boids (Phase 3)
 * will steer by the same limits.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   heightAt: (x: number, z: number) => number,
 *   obstacles: import('three').Sphere[],
 *   margin: number,
 * }} deps
 */
export function createSwimSpace({ bounds, heightAt, obstacles, margin }) {
  const { inner, surfaceY } = bounds;
  const minX = inner.min.x + margin;
  const maxX = inner.max.x - margin;
  const minZ = inner.min.z + margin;
  const maxZ = inner.max.z - margin;
  const maxY = surfaceY - margin;

  /** Is a fish of radius `clearance` free at (x, y, z)? */
  function isOpen(x, y, z, clearance = 0) {
    if (x < minX + clearance || x > maxX - clearance) return false;
    if (z < minZ + clearance || z > maxZ - clearance) return false;
    if (y > maxY - clearance || y < heightAt(x, z) + margin + clearance) return false;
    for (const o of obstacles) {
      const dx = x - o.center.x;
      const dy = y - o.center.y;
      const dz = z - o.center.z;
      const r = o.radius + clearance;
      if (dx * dx + dy * dy + dz * dz < r * r) return false;
    }
    return true;
  }

  /**
   * Random open point, by rejection sampling.
   *
   * @param {ReturnType<typeof import('../utils/random.js').createRandom>} random
   * @param {number} clearance
   * @param {{ x: number, y: number, z: number }} out
   * @returns {boolean} false if no open point was found (out is left unchanged)
   */
  function randomPoint(random, clearance, out) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const x = random.range(minX, maxX);
      const z = random.range(minZ, maxZ);
      const y = random.range(heightAt(x, z) + margin, maxY);
      if (isOpen(x, y, z, clearance)) {
        out.x = x;
        out.y = y;
        out.z = z;
        return true;
      }
    }
    return false;
  }

  /** Middle of the open water, above the average sand level. */
  const center = {
    x: (minX + maxX) / 2,
    y: (bounds.sandTopY + margin + maxY) / 2,
    z: (minZ + maxZ) / 2,
  };

  return { isOpen, randomPoint, center, minX, maxX, minZ, maxZ, maxY };
}
