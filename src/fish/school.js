import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MathUtils, Vector3 } from 'three';

import { createFishGeometry } from './geometry.js';
import { createFishMaterial } from './material.js';

const TWO_PI = Math.PI * 2;
const _point = new Vector3();

/**
 * All fish of one species: a single InstancedMesh drawn from a slice of the
 * shared fish state. The boids move the fish; the school turns that state
 * into instance matrices and tail-beat data every frame.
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
  const { count, offset } = state;
  const { position, velocity, forward, size, speed, phase, bank, cruise, wander } = state;
  const model = createFishGeometry(species.shape);
  const { material, applySettings } = createFishMaterial({ species, model, water });
  const { geometry } = model;

  // x: wag phase, y: wag intensity. Rewritten every frame.
  const swim = new InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(DynamicDrawUsage);
  // x: hue shift, y: lightness, z: pattern seed, w: highlight (followed fish).
  const variant = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute('aSwim', swim);
  geometry.setAttribute('aVariant', variant);

  const mesh = new InstancedMesh(geometry, material, count);
  mesh.name = `school-${species.id}`;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // Fish roam the whole tank; per-instance culling isn't worth the bookkeeping.
  mesh.frustumCulled = false;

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

  for (let i = 0; i < count; i++) {
    size[i] = random.range(species.size[0], species.size[1]);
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

    const pitch = random.spread(0.12);
    const fx = Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = Math.cos(yaw) * Math.cos(pitch);
    forward.set([fx, fy, fz], i * 3);

    // Personal cruise speed: fish in a school aren't clones.
    cruise[i] = random.range(0.88, 1.12);
    const v = species.boids.cruiseSpeed * cruise[i];
    velocity.set([fx * v, fy * v, fz * v], i * 3);
    speed[i] = v / species.boids.maxSpeed;
    phase[i] = random.range(0, TWO_PI);
    wander.set([random.spread(1), random.spread(0.5)], i * 2);
    bank[i] = 0;
    state.species[i] = speciesIndex;

    variant.setXYZW(
      i,
      random.spread(species.variation.hue),
      1 + random.spread(species.variation.lightness),
      random.next(),
      0,
    );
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
    count,
    state,
    applySettings,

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

    /** Draws only the first `n` fish (debug: FPS at different counts). */
    setVisibleCount(n) {
      mesh.count = MathUtils.clamp(Math.round(n), 0, count);
    },
  };
}
