/** Spacing of the cached sand height samples, in world units. */
const HEIGHT_CELL = 0.2;

/**
 * The open water fish may occupy: inside the glass, above the sand, below the
 * surface and outside rocks/corals. Spawning and the boids share these limits.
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

  // The sand surface is noise-based and costly to evaluate; hundreds of fish
  // query it every frame, so sample it once and interpolate.
  const cols = Math.ceil((maxX - minX) / HEIGHT_CELL) + 1;
  const rows = Math.ceil((maxZ - minZ) / HEIGHT_CELL) + 1;
  const heights = new Float32Array(cols * rows);
  let lowestFloor = Infinity;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const h = heightAt(minX + c * HEIGHT_CELL, minZ + r * HEIGHT_CELL) + margin;
      heights[r * cols + c] = h;
      lowestFloor = Math.min(lowestFloor, h);
    }
  }

  /** Lowest allowed y for a fish center at (x, z): sand height plus the margin. */
  function floorAt(x, z) {
    let fx = (x - minX) / HEIGHT_CELL;
    let fz = (z - minZ) / HEIGHT_CELL;
    fx = fx < 0 ? 0 : fx > cols - 1.001 ? cols - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > rows - 1.001 ? rows - 1.001 : fz;
    const c = fx | 0;
    const r = fz | 0;
    const tx = fx - c;
    const tz = fz - r;
    const i = r * cols + c;
    const top = heights[i] + (heights[i + 1] - heights[i]) * tx;
    const bottom = heights[i + cols] + (heights[i + cols + 1] - heights[i + cols]) * tx;
    return top + (bottom - top) * tz;
  }

  /** Actual sand surface height at (x, z), from the cached field. */
  const sandAt = (x, z) => floorAt(x, z) - margin;

  /** Is a fish of radius `clearance` free at (x, y, z)? */
  function isOpen(x, y, z, clearance = 0) {
    if (x < minX + clearance || x > maxX - clearance) return false;
    if (z < minZ + clearance || z > maxZ - clearance) return false;
    if (y > maxY - clearance || y < floorAt(x, z) + clearance) return false;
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
      const y = random.range(floorAt(x, z), maxY);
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

  return {
    isOpen,
    randomPoint,
    floorAt,
    sandAt,
    obstacles,
    center,
    minX,
    maxX,
    minZ,
    maxZ,
    maxY,
    /** Lowest floor anywhere, for sizing the neighbor grid. */
    minY: lowestFloor,
  };
}
