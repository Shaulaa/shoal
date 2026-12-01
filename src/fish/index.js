import { Group } from 'three';

import { createBoids } from '../sim/boids.js';
import { createFood } from '../sim/food.js';
import { createSwimSpace } from '../sim/space.js';
import { fishName } from '../ui/names.js';
import { createStream } from '../utils/random.js';
import { createSchool } from './school.js';
import { species as allSpecies } from './species.js';
import { createFishState, sliceFishState } from './state.js';

/**
 * Every fish in the tank: one school (InstancedMesh) per species, all backed
 * by one shared state that the boids simulate in a single pass, plus the food
 * visitors drop in.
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

  const food = createFood({ settings: config.food, space, surfaceY: bounds.surfaceY, water: tank.water });
  const boids = createBoids({ state, schools, space, food, settings: config.sim });

  const group = new Group();
  group.name = 'fish';
  schools.forEach((school) => group.add(school.mesh));
  group.add(food.mesh);

  /** The school a global fish index belongs to. */
  const schoolOf = (index) => schools.find((s) => index >= s.offset && index < s.offset + s.count);

  return {
    group,
    schools,
    space,
    state,
    boids,
    food,

    /** @param {number} dt seconds */
    update(dt) {
      const simDt = dt * config.sim.timeScale;
      boids.update(simDt);
      food.update(simDt);
      for (const school of schools) school.update(simDt);
    },

    /** Scares the fish around a point (a knock on the glass). */
    startle(point, strength = 1) {
      return boids.startle(point.x, point.y, point.z, strength);
    },

    /** Copies fish `index`'s position into `out`. */
    positionOf(index, out) {
      return out.fromArray(state.position, index * 3);
    },

    /** Outlines one fish (the one the camera follows), or none with -1. */
    highlight(index, on) {
      const school = schoolOf(index);
      school?.setHighlight(index - school.offset, on);
    },

    /** What the fish card shows about fish `index`. */
    describe(index) {
      const school = schoolOf(index);
      return {
        name: fishName(config.tank.seed, index),
        species: school.species.name,
        blurb: school.species.blurb,
        color: school.species.look.signature,
        size: state.size[index],
      };
    },
  };
}
