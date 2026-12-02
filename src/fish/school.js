import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MathUtils, Vector3 } from 'three';

import { createFishGeometry } from './geometry.js';
import { createFishMaterial } from './material.js';

const TWO_PI = Math.PI * 2;
const _point = new Vector3();

/**
 * All fish of one species: a single InstancedMesh drawn from a slice of the
 * shared fish state. The slice holds `species.limit` fish; the first `count`
 * are in the tank. The boids move them; the school turns that state into
 * instance matrices and tail-beat data every frame, and adds or removes fish.
 *
 * @param {{
 *   species: import('./species.js').Species,
 *   speciesIndex: number,
 *   state: ReturnType<typeof import('./state.js').sliceFishState>,
 *   space: ReturnType<typeof import('../sim/space.js').createSwimSpace>,
 *   water: ReturnType<typeof import('../tank/water.js').createWater>,
 *   random: ReturnType<typeof import('../utils/random.js').createRandom>,
 * }} deps
 */
export function createSchool({ species, speciesIndex, state, space, water, random }) {
  const capacity = state.count;
  const { offset } = state;
  const { position, velocity, forward, size, speed, phase, bank, cruise, wander, fear, hunger } = state;
  const model = createFishGeometry(species.shape);
  const { material, applySettings, setNight } = createFishMaterial({ species, model, water });
  const { geometry } = model;

  // x: wag phase, y: wag intensity. Rewritten every frame.
  const swim = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage);
  // x: hue shift, y: lightness, z: pattern seed, w: highlight (followed fish).
  const variant = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('aSwim', swim);
  geometry.setAttribute('aVariant', variant);

  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.name = `school-${species.id}`;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // Fish roam the whole tank; per-instance culling isn't worth the bookkeeping.
  mesh.frustumCulled = false;

  let count = Math.min(species.count, capacity);
  mesh.count = count;

  /** Body, personality and starting moods of fish i (everything but where it is). */
  function initFish(i) {
    size[i] = random.range(species.size[0], species.size[1]);
    cruise[i] = random.range(0.88, 1.12); // fish in a school aren't clones
    phase[i] = random.range(0, TWO_PI);
    wander.set([random.spread(1), random.spread(0.5)], i * 2);
    bank[i] = 0;
    fear[i] = 0;
    hunger[i] = random.range(0.15, 0.6);
    state.activity[i] = 0;
    const every = species.boids.behavior?.every;
    state.timer[i] = every ? random.range(every[0], every[1]) : 0;
    state.focus[i] = -1;
    state.species[i] = speciesIndex;
    variant.setXYZW(i, random.spread(species.variation.hue), 1 + random.spread(species.variation.lightness), random.next(), 0);
  }

  /** Points fish i along (yaw, pitch) at its cruise speed. */
  function aim(i, yaw, pitch) {
    const fx = Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = Math.cos(yaw) * Math.cos(pitch);
    forward.set([fx, fy, fz], i * 3);
    const v = species.boids.cruiseSpeed * cruise[i];
    velocity.set([fx * v, fy * v, fz * v], i * 3);
    speed[i] = v / species.boids.maxSpeed;
  }

  // --- Initial placement: loose clusters for schooling species ---------------
  // Group centers keep their distance from each other so clusters spread
  // through the tank instead of piling into one blob.
  const groupCenters = [];
  const minSeparation = species.spawn.radius * 3;
  for (let g = 0; g < species.spawn.groups; g++) {
    const center = { x: 0, y: 0, z: 0 };
    let best = null;
    let bestGap = -Infinity;
    for (let attempt = 0; attempt < 40; attempt++) {
      if (!space.randomPoint(random, species.spawn.radius, center)) continue;
      const gap = Math.min(Infinity, ...groupCenters.map((c) => Math.hypot(c.x - center.x, c.y - center.y, c.z - center.z)));
      if (gap > bestGap) {
        best = { ...center };
        bestGap = gap;
      }
      if (gap >= minSeparation) break;
    }
    if (best) groupCenters.push({ ...best, yaw: random.range(0, TWO_PI) });
  }

  for (let i = 0; i < capacity; i++) {
    initFish(i);
    const clearance = size[i] * 0.5;
    let yaw = random.range(0, TWO_PI);
    let placed = false;

    if (groupCenters.length > 0) {
      const group = groupCenters[i % groupCenters.length];
      for (let attempt = 0; attempt < 30 && !placed; attempt++) {
        const r = species.spawn.radius * Math.cbrt(random.next());
        _point.set(random.spread(1), random.spread(1), random.spread(1)).normalize().multiplyScalar(r);
        _point.y *= 0.5; // schools are flatter than they are wide
        _point.add(group);
        placed = space.isOpen(_point.x, _point.y, _point.z, clearance);
      }
      yaw = group.yaw + random.spread(0.35);
    }
    if (!placed && !space.randomPoint(random, clearance, _point)) {
      _point.copy(space.center); // last resort; practically unreachable in an open tank
    }
    _point.toArray(position, i * 3);
    aim(i, yaw, random.spread(0.12));
  }

  /**
   * Writes instance matrices straight into the buffer (column-major):
   * axes from forward + world up, rolled by the bank angle, scaled by size.
   */
  function syncMatrices() {
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      const p = i * 3;
      const fx = forward[p];
      const fy = forward[p + 1];
      const fz = forward[p + 2];
      // right = up × forward, flattened (forward is never vertical: pitch is limited)
      const rLen = Math.hypot(fz, fx) || 1;
      const r0x = fz / rLen;
      const r0z = -fx / rLen;
      // up = forward × right
      const u0x = fy * r0z;
      const u0y = fz * r0x - fx * r0z;
      const u0z = -fy * r0x;
      // Roll about forward: positive bank lowers the right side.
      const c = Math.cos(bank[i]);
      const sn = Math.sin(bank[i]);
      const s = size[i];
      const o = i * 16;
      m[o] = (r0x * c - u0x * sn) * s;
      m[o + 1] = -u0y * sn * s;
      m[o + 2] = (r0z * c - u0z * sn) * s;
      m[o + 3] = 0;
      m[o + 4] = (u0x * c + r0x * sn) * s;
      m[o + 5] = u0y * c * s;
      m[o + 6] = (u0z * c + r0z * sn) * s;
      m[o + 7] = 0;
      m[o + 8] = fx * s;
      m[o + 9] = fy * s;
      m[o + 10] = fz * s;
      m[o + 11] = 0;
      m[o + 12] = position[p];
      m[o + 13] = position[p + 1];
      m[o + 14] = position[p + 2];
      m[o + 15] = 1;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  syncMatrices();

  return {
    species,
    mesh,
    offset,
    capacity,
    state,
    applySettings,
    setNight,
    /** Fish of this species currently in the tank. */
    get count() {
      return count;
    },

    /**
     * Drops up to `n` new fish in through the surface, swimming down.
     *
     * @returns {Vector3[]} where each one entered the water
     */
    add(n) {
      const entries = [];
      for (let k = 0; k < n && count < capacity; k++) {
        const i = count;
        initFish(i);
        const clearance = size[i] * 0.5;
        const x = random.range(space.minX + clearance + 0.5, space.maxX - clearance - 0.5);
        const z = random.range(space.minZ + clearance, space.maxZ - clearance);
        position.set([x, space.maxY - clearance * 0.5, z], i * 3);
        aim(i, random.range(0, TWO_PI), -0.45); // nose down into the tank
        variant.needsUpdate = true;
        count++;
        entries.push(new Vector3(x, space.maxY, z));
      }
      mesh.count = count;
      return entries;
    },

    /**
     * Takes the last `n` fish out of the tank.
     *
     * @returns {number[]} global indices of the fish removed
     */
    remove(n) {
      const removed = [];
      for (let k = 0; k < n && count > 0; k++) {
        count--;
        variant.setW(count, 0); // drop a highlight it may have had
        removed.push(offset + count);
      }
      variant.needsUpdate = true;
      mesh.count = count;
      return removed;
    },

    /** Tail beat from current speed, then instance matrices. @param {number} dt seconds */
    update(dt) {
      const { baseFrequency, speedFrequency } = species.swim;
      const data = swim.array;
      for (let i = 0; i < count; i++) {
        const v = MathUtils.clamp(speed[i], 0, 1.5);
        // Integrate the phase so changing speed changes the beat smoothly.
        phase[i] = (phase[i] + (baseFrequency + speedFrequency * v) * dt) % TWO_PI;
        data[i * 2] = phase[i];
        data[i * 2 + 1] = 0.45 + 0.55 * v; // faster fish sweep wider
      }
      swim.needsUpdate = true;
      syncMatrices();
    },

    /** Turns the rim highlight on fish i (local index) on or off. */
    setHighlight(i, on) {
      variant.setW(i, on ? 1 : 0);
      variant.needsUpdate = true;
    },
  };
}
