import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Sphere,
  TubeGeometry,
  Vector3,
} from 'three';

import { addGrain } from './grain.js';

/**
 * An air stone on the sand and the airline tube running up the back glass to
 * it. Bubbles stream up from the stone (see fx/bubbles.js).
 *
 * @param {{
 *   at: { u: number, v: number },
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   sand: ReturnType<typeof import('./sand.js').createSand>,
 *   water: ReturnType<typeof import('./water.js').createWater>,
 * }} deps
 */
export function createAerator({ at, bounds, sand, water }) {
  const { innerSize, inner, size } = bounds;
  const x = at.u * innerSize.x;
  const z = at.v * innerSize.z;
  const ground = sand.heightAt(x, z);

  const stoneHeight = 0.2;
  const stone = new Mesh(
    new CylinderGeometry(0.16, 0.19, stoneHeight, 18, 1),
    water.extend(
      new MeshStandardMaterial({ name: 'air-stone', color: '#7d7f7a', roughness: 1 }),
      'air-stone',
      // Porous look: heavy grain.
      (shader) => addGrain(shader, { uGrainAmount: { value: 0.5 }, uGrainFrequency: { value: 40 } }),
    ),
  );
  stone.name = 'air-stone';
  stone.position.set(x, ground + stoneHeight / 2 - 0.04, z);
  stone.castShadow = true;
  stone.receiveShadow = true;

  // Airline: from the stone to the back glass, straight up it, over the rim.
  const back = inner.min.z + 0.04;
  const path = new CatmullRomCurve3([
    new Vector3(x, ground + stoneHeight - 0.02, z),
    new Vector3(x + 0.05, ground + 0.3, (z + back) / 2),
    new Vector3(x + 0.1, ground + 0.5, back),
    new Vector3(x + 0.12, size.y - 0.2, back),
    new Vector3(x + 0.12, size.y + 0.08, back - 0.05),
    new Vector3(x + 0.12, size.y + 0.1, inner.min.z - 0.25),
  ]);
  const tube = new Mesh(
    new TubeGeometry(path, 64, 0.025, 8, false),
    water.extend(new MeshStandardMaterial({ name: 'airline', color: '#1f2b24', roughness: 0.35 }), 'airline'),
  );
  tube.name = 'airline';

  const group = new Group();
  group.name = 'aerator';
  group.add(stone, tube);

  return {
    group,
    /** Where bubbles leave the stone. */
    outlet: new Vector3(x, ground + stoneHeight, z),
    /** So fish steer around it. */
    obstacle: new Sphere(stone.position.clone(), 0.32),
  };
}
