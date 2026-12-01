/**
 * 3D simplex noise for CPU-side geometry (sand, rocks, corals).
 * Port of Stefan Gustavson's public-domain reference implementation,
 * with a seeded permutation table.
 */

const GRAD3 = new Float32Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1,
  -1,
]);
const F3 = 1 / 3;
const G3 = 1 / 6;

/**
 * @param {() => number} random uniform [0, 1) source, e.g. createRandom(seed).next
 * @returns {(x: number, y: number, z: number) => number} noise in roughly [-1, 1]
 */
export function createNoise3D(random) {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  const perm = new Uint8Array(512);
  const permMod12 = new Uint8Array(512);
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255];
    permMod12[i] = perm[i] % 12;
  }

  function corner(gi, x, y, z) {
    let t = 0.6 - x * x - y * y - z * z;
    if (t < 0) return 0;
    t *= t;
    const g = gi * 3;
    return t * t * (GRAD3[g] * x + GRAD3[g + 1] * y + GRAD3[g + 2] * z);
  }

  return function noise3(x, y, z) {
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const z0 = z - (k - t);

    // Which simplex corners to visit, from the ordering of x0, y0, z0.
    // (Plain assignments: this runs ~10^5 times while building geometry.)
    let i1 = 0, j1 = 0, k1 = 0, i2 = 0, j2 = 0, k2 = 0; // prettier-ignore
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; i2 = 1; j2 = 1; } // prettier-ignore
      else if (x0 >= z0) { i1 = 1; i2 = 1; k2 = 1; } // prettier-ignore
      else { k1 = 1; i2 = 1; k2 = 1; } // prettier-ignore
    } else if (y0 < z0) { k1 = 1; j2 = 1; k2 = 1; } // prettier-ignore
    else if (x0 < z0) { j1 = 1; j2 = 1; k2 = 1; } // prettier-ignore
    else { j1 = 1; i2 = 1; j2 = 1; } // prettier-ignore

    const ii = i & 255;
    const jj = j & 255;
    const kk = k & 255;

    return (
      32 *
      (corner(permMod12[ii + perm[jj + perm[kk]]], x0, y0, z0) +
        corner(permMod12[ii + i1 + perm[jj + j1 + perm[kk + k1]]], x0 - i1 + G3, y0 - j1 + G3, z0 - k1 + G3) +
        corner(
          permMod12[ii + i2 + perm[jj + j2 + perm[kk + k2]]],
          x0 - i2 + 2 * G3,
          y0 - j2 + 2 * G3,
          z0 - k2 + 2 * G3,
        ) +
        corner(permMod12[ii + 1 + perm[jj + 1 + perm[kk + 1]]], x0 - 1 + 3 * G3, y0 - 1 + 3 * G3, z0 - 1 + 3 * G3))
    );
  };
}

/**
 * Fractal sum of `noise` octaves, normalized back to roughly [-1, 1].
 *
 * @param {(x: number, y: number, z: number) => number} noise
 */
export function fbm(noise, x, y, z, octaves = 4, lacunarity = 2, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let freq = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x * freq, y * freq, z * freq);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}
