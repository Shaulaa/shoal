import { Group } from 'three';

import { createBoids } from '../sim/boids.js';
import { createSwimSpace } from '../sim/space.js';
import { createStream } from '../utils/random.js';
import { createSchool } from './school.js';
import { species as allSpecies } from './species.js';
import { createFishState, sliceFishState } from './state.js';

/**
 * Every fish in the tank: one school (InstancedMesh) per species, all backed
 * by one shared state that the boids simulate in a single pass.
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

  const capacity = allSpecies.reduce((sum, s) => sum + s.count, 0);
  const state = createFishState(capacity);

  let offset = 0;
  const schools = allSpecies.map((species, index) => {
    const school = createSchool({
      species,
      speciesIndex: index,
      state: sliceFishState(state, offset, species.count),
      space,
      water: tank.water,
      // Salts from 100 up, clear of the tank's own streams.
      random: createStream(config.tank.seed, 100 + index),
    });
    offset += species.count;
    return school;
  });

  const boids = createBoids({ state, schools, space, settings: config.sim });

  const group = new Group();
  group.name = 'fish';
  schools.forEach((school) => group.add(school.mesh));

  return {
    group,
    schools,
    space,
    state,
    boids,
    /** @param {number} dt seconds */
    update(dt) {
      const simDt = dt * config.sim.timeScale;
      boids.update(simDt);
      for (const school of schools) school.update(simDt);
    },
  };
}
