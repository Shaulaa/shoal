import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix4, Vector3 } from 'three';

import { createFishGeometry } from './geometry.js';
import { createFishMaterial } from './material.js';

const TWO_PI = Math.PI * 2;
const WORLD_UP = new Vector3(0, 1, 0);
const _matrix = new Matrix4();
const _forward = new Vector3();
const _right = new Vector3();
const _up = new Vector3();
const _point = new Vector3();

/**
 * All fish of one species: a single InstancedMesh plus flat per-fish state
 * arrays (position, heading, size, speed, wag phase) that the simulation
 * will drive from Phase 3 on.
 *
 * @param {{
 *   species: import('./species.js').Species,
 *   space: ReturnType<typeof import('../sim/space.js').createSwimSpace>,
 *   water: ReturnType<typeof import('../tank/water.js').createWater>,
 *   random: ReturnType<typeof import('../utils/random.js').createRandom>,
 *   settings: typeof import('../config.js').config.fish,
 * }} deps
 */
export function createSchool({ species, space, water, random, settings }) {
  const count = species.count;
  const model = createFishGeometry(species.shape);
  const { material, applySettings } = createFishMaterial({ species, model, water });
  const { geometry } = model;

  const position = new Float32Array(count * 3);
  const heading = new Float32Array(count * 3); // unit forward vector
  const size = new Float32Array(count);
  const speed = new Float32Array(count); // 0 (hovering) … 1 (species top speed)
  const phase = new Float32Array(count);

  // x: wag phase, y: wag intensity. Rewritten every frame.
  const swim = new InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(DynamicDrawUsage);
  // x: hue shift, y: lightness, z: pattern seed, w: spare. Fixed per fish.
  const variant = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute('aSwim', swim);
  geometry.setAttribute('aVariant', variant);

  const mesh = new InstancedMesh(geometry, material, count);
  mesh.name = `school-${species.id}`;
  mesh.receiveShadow = true;
  // Fish will roam the whole tank; per-instance culling isn't worth the bookkeeping.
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
    heading[i * 3] = Math.sin(yaw) * Math.cos(pitch);
    heading[i * 3 + 1] = Math.sin(pitch);
    heading[i * 3 + 2] = Math.cos(yaw) * Math.cos(pitch);

    speed[i] = random.range(settings.idleSpeed[0], settings.idleSpeed[1]);
    phase[i] = random.range(0, TWO_PI);

    variant.setXYZW(
      i,
      random.spread(species.variation.hue),
      1 + random.spread(species.variation.lightness),
      random.next(),
      0,
    );
  }

  /** Rebuilds instance matrices from position/heading/size. */
  function syncMatrices() {
    for (let i = 0; i < count; i++) {
      _forward.fromArray(heading, i * 3);
      _right.crossVectors(WORLD_UP, _forward).normalize();
      _up.crossVectors(_forward, _right);
      const s = size[i];
      _matrix.makeBasis(_right.multiplyScalar(s), _up.multiplyScalar(s), _forward.multiplyScalar(s));
      _matrix.setPosition(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]);
      mesh.setMatrixAt(i, _matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  syncMatrices();

  return {
    species,
    mesh,
    count,
    state: { position, heading, size, speed, phase },
    applySettings,

    /** @param {number} dt seconds */
    update(dt) {
      const { baseFrequency, speedFrequency } = species.swim;
      const speedScale = settings.speedScale;
      const data = swim.array;
      for (let i = 0; i < count; i++) {
        const v = MathUtils.clamp(speed[i] * speedScale, 0, 1.5);
        // Integrate the phase so changing speed changes the beat smoothly.
        phase[i] = (phase[i] + (baseFrequency + speedFrequency * v) * dt) % TWO_PI;
        data[i * 2] = phase[i];
        data[i * 2 + 1] = 0.45 + 0.55 * v; // faster fish sweep wider
      }
      swim.needsUpdate = true;
    },

    /** Shows only the first `n` fish (debug: FPS at different counts). */
    setVisibleCount(n) {
      mesh.count = MathUtils.clamp(Math.round(n), 0, count);
    },
  };
}
