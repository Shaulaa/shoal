/**
 * Uniform spatial grid for neighbor queries, rebuilt every frame with a
 * counting sort: no allocations, O(fish + cells). Cells are small and each
 * query covers just the cells its radius reaches, so a fish with short sight
 * in a dense school doesn't wade through hundreds of far-away candidates.
 *
 * @param {{
 *   min: { x: number, y: number, z: number },
 *   max: { x: number, y: number, z: number },
 *   cellSize: number,
 *   capacity: number,
 * }} options
 */
export function createSpatialGrid({ min, max, cellSize, capacity }) {
  const inv = 1 / cellSize;
  const nx = Math.max(1, Math.ceil((max.x - min.x) * inv));
  const ny = Math.max(1, Math.ceil((max.y - min.y) * inv));
  const nz = Math.max(1, Math.ceil((max.z - min.z) * inv));
  const cellCount = nx * ny * nz;

  const cellStart = new Int32Array(cellCount + 1); // fish of cell c: sorted[cellStart[c] .. cellStart[c + 1])
  const cursor = new Int32Array(cellCount);
  const cellOf = new Int32Array(capacity);
  const sorted = new Int32Array(capacity);

  // Positions outside the box (shouldn't happen, but cheap to tolerate) land in edge cells.
  const coord = (v, lo, n) => {
    const c = Math.floor((v - lo) * inv);
    return c < 0 ? 0 : c >= n ? n - 1 : c;
  };

  /**
   * @param {Float32Array} position xyz per fish
   * @param {Int32Array} ids fish to index
   * @param {number} count how many entries of `ids` are in use
   */
  function rebuild(position, ids, count) {
    cellStart.fill(0);
    for (let k = 0; k < count; k++) {
      const i = ids[k];
      const c =
        coord(position[i * 3], min.x, nx) +
        nx * (coord(position[i * 3 + 1], min.y, ny) + ny * coord(position[i * 3 + 2], min.z, nz));
      cellOf[i] = c;
      cellStart[c + 1]++;
    }
    for (let c = 0; c < cellCount; c++) cellStart[c + 1] += cellStart[c];
    cursor.set(cellStart.subarray(0, cellCount));
    for (let k = 0; k < count; k++) {
      const i = ids[k];
      sorted[cursor[cellOf[i]]++] = i;
    }
  }

  /**
   * Writes the ids of every fish in the cells within `radius` of (x, y, z)
   * into `out` (a superset of the fish within `radius`; callers check distance).
   *
   * @param {Int32Array} out
   * @returns {number} how many ids were written
   */
  function query(x, y, z, radius, out) {
    const reach = Math.ceil(radius * inv);
    const x0 = coord(x - radius, min.x, nx);
    const x1 = coord(x + radius, min.x, nx);
    const cy = coord(y, min.y, ny);
    const cz = coord(z, min.z, nz);
    let n = 0;
    for (let iz = Math.max(0, cz - reach); iz <= Math.min(nz - 1, cz + reach); iz++) {
      for (let iy = Math.max(0, cy - reach); iy <= Math.min(ny - 1, cy + reach); iy++) {
        const row = nx * (iy + ny * iz);
        // Cells along x are contiguous in `sorted`, so one copy covers the row.
        const to = cellStart[row + x1 + 1];
        for (let k = cellStart[row + x0]; k < to; k++) out[n++] = sorted[k];
      }
    }
    return n;
  }

  return { rebuild, query, cellCount, dimensions: [nx, ny, nz] };
}
