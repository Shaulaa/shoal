import { Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial } from 'three';

const FREE = 0;
const FLOATING = 1;
const SINKING = 2;
const RESTING = 3;

/**
 * Food pellets: a fixed pool, recycled oldest-first. A pellet floats for a
 * moment, sinks with a gentle wobble, settles on sand or rock and fades if
 * nobody eats it. The boids steer fish towards pellets and remove the ones
 * they eat (see `eat`).
 *
 * @param {{
 *   settings: typeof import('../config.js').config.food,
 *   space: ReturnType<typeof import('./space.js').createSwimSpace>,
 *   surfaceY: number,
 *   water: ReturnType<typeof import('../tank/water.js').createWater>,
 * }} deps
 */
export function createFood({ settings, space, surfaceY, water }) {
  const max = settings.maxPellets;
  const position = new Float32Array(max * 3);
  const phase = new Uint8Array(max);
  const age = new Float32Array(max); // seconds in the current phase
  const born = new Float32Array(max); // drop order, for recycling the oldest
  const anchor = new Float32Array(max * 2); // x, z the wobble swings around
  const wobble = new Float32Array(max); // per-pellet wobble offset
  const floatFor = new Float32Array(max); // how long this pellet floats
  let alive = 0;
  let serial = 0;

  const radius = settings.pelletRadius;
  const mesh = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    water.extend(new MeshStandardMaterial({ name: 'food', roughness: 0.7 }), 'food'),
    max,
  );
  mesh.name = 'food';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  const base = new Color(settings.color);
  const tint = new Color();
  for (let i = 0; i < max; i++) {
    mesh.setColorAt(i, tint.copy(base).multiplyScalar(0.8 + 0.35 * Math.random()));
  }
  mesh.instanceColor.needsUpdate = true;

  function freeSlot() {
    let oldest = 0;
    for (let i = 0; i < max; i++) {
      if (phase[i] === FREE) return i;
      if (born[i] < born[oldest]) oldest = i;
    }
    return oldest; // pool full: recycle the oldest pellet
  }

  function remove(i) {
    if (phase[i] === FREE) return;
    phase[i] = FREE;
    alive--;
  }

  /** Scatters a pinch of pellets onto the surface around (x, z). */
  function drop(x, z) {
    for (let k = 0; k < settings.pelletsPerDrop; k++) {
      const i = freeSlot();
      if (phase[i] === FREE) alive++;
      const angle = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * settings.spread;
      const px = Math.min(space.maxX, Math.max(space.minX, x + Math.cos(angle) * r));
      const pz = Math.min(space.maxZ, Math.max(space.minZ, z + Math.sin(angle) * r));
      position.set([px, surfaceY - radius * 0.6, pz], i * 3);
      anchor.set([px, pz], i * 2);
      phase[i] = FLOATING;
      age[i] = 0;
      born[i] = serial++;
      wobble[i] = Math.random() * Math.PI * 2;
      floatFor[i] = settings.floatTime * (0.6 + 0.8 * Math.random());
    }
  }

  /** Returns true if (x, y, z) is inside a rock; nudges the pellet onto its surface. */
  function restOnRock(i, x, y, z) {
    for (const o of space.obstacles) {
      const dx = x - o.center.x;
      const dy = y - o.center.y;
      const dz = z - o.center.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < o.radius * 0.85) {
        const k = (o.radius * 0.85) / (d || 1);
        position.set([o.center.x + dx * k, o.center.y + dy * k, o.center.z + dz * k], i * 3);
        return true;
      }
    }
    return false;
  }

  /** @param {number} dt seconds */
  function update(dt) {
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < max; i++) {
      const o = i * 16;
      if (phase[i] === FREE) {
        m.fill(0, o, o + 16); // zero scale: hidden
        continue;
      }
      age[i] += dt;
      const p = i * 3;

      if (phase[i] === FLOATING && age[i] > floatFor[i]) {
        phase[i] = SINKING;
        age[i] = 0;
      } else if (phase[i] === SINKING) {
        // Wobble grows as the pellet leaves the surface, then stays gentle.
        const sway = settings.wobble * Math.min(1, age[i] * 1.5);
        const t = age[i] * settings.wobbleFrequency + wobble[i];
        const x = anchor[i * 2] + Math.sin(t) * sway;
        const z = anchor[i * 2 + 1] + Math.cos(t * 0.8 + wobble[i]) * sway;
        const y = position[p + 1] - settings.sinkSpeed * dt;
        position[p] = x;
        position[p + 1] = y;
        position[p + 2] = z;
        const ground = space.sandAt(x, z) + radius;
        if (y <= ground) {
          position[p + 1] = ground;
          phase[i] = RESTING;
          age[i] = 0;
        } else if (restOnRock(i, x, y, z)) {
          phase[i] = RESTING;
          age[i] = 0;
        }
      } else if (phase[i] === RESTING && age[i] > settings.restLifetime) {
        remove(i);
        m.fill(0, o, o + 16);
        continue;
      }

      // Uneaten pellets shrink away over their last 1.5 s on the bottom.
      const fade = phase[i] === RESTING ? Math.min(1, (settings.restLifetime - age[i]) / 1.5) : 1;
      const s = radius * fade;
      const spin = age[i] * 1.7 + wobble[i];
      const c = Math.cos(spin) * s;
      const sn = Math.sin(spin) * s;
      m[o] = c;
      m[o + 1] = 0;
      m[o + 2] = -sn;
      m[o + 3] = 0;
      m[o + 4] = 0;
      m[o + 5] = s * 0.8; // slightly flattened, like a flake of fish food
      m[o + 6] = 0;
      m[o + 7] = 0;
      m[o + 8] = sn;
      m[o + 9] = 0;
      m[o + 10] = c;
      m[o + 11] = 0;
      m[o + 12] = position[p];
      m[o + 13] = position[p + 1];
      m[o + 14] = position[p + 2];
      m[o + 15] = 1;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    mesh,
    max,
    position,
    /** Is pellet i in the water (not yet eaten or faded)? */
    isAlive: (i) => phase[i] !== FREE,
    /** Pellets currently in the water. */
    get count() {
      return alive;
    },
    drop,
    update,
    /** Removes pellet i (a fish ate it). */
    eat: remove,
  };
}
