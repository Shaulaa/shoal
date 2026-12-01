import { Group } from 'three';

import { createSwimSpace } from '../sim/space.js';
import { createStream } from '../utils/random.js';
import { createSchool } from './school.js';
import { species as allSpecies } from './species.js';

/**
 * Every fish in the tank, one school (InstancedMesh) per species.
 *
 * @param {{
 *   config: typeof import('../config.js').config,
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   tank: ReturnType<typeof import('../tank/index.js').createTank>,
 * }} deps
 */
export function createFish({ config, bounds, tank }) {
  const space = createSwimSpace({
    bounds,
    heightAt: tank.heightAt,
    obstacles: tank.obstacles,
    margin: config.fish.wallMargin,
  });

  const schools = allSpecies.map((species, index) =>
    createSchool({
      species,
      space,
      water: tank.water,
      // Salts from 100 up, clear of the tank's own streams.
      random: createStream(config.tank.seed, 100 + index),
      settings: config.fish,
    }),
  );

  const group = new Group();
  group.name = 'fish';
  schools.forEach((school) => group.add(school.mesh));

  return {
    group,
    schools,
    space,
    /** @param {number} dt */
    update(dt) {
      for (const school of schools) school.update(dt);
    },
  };
}
