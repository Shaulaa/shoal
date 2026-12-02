import { Group } from 'three';

import { ACTIVITY, createBoids } from '../sim/boids.js';
import { createFood } from '../sim/food.js';
import { createSwimSpace } from '../sim/space.js';
import { fishName } from '../ui/names.js';
import { createStream } from '../utils/random.js';
import { createSchool } from './school.js';
import { species as allSpecies } from './species.js';
import { createFishState, sliceFishState } from './state.js';

/** How a fish is doing, in a word, for its card. */
function moodOf(species, hunger, activity) {
  if (species.role === 'predator') {
    if (activity === ACTIVITY.LUNGE) return 'Lunging';
    return activity === ACTIVITY.EPISODE ? 'Stalking' : 'Patrolling';
  }
  if (species.boids.behavior?.type === 'forage' && activity === ACTIVITY.EPISODE) return 'Sifting the sand';
  if (hunger < 0.25) return 'Full';
  return hunger < 0.6 ? 'Peckish' : 'Hungry';
}

/**
 * Every fish in the tank: one school (InstancedMesh) per species, all backed
 * by one shared state that the boids simulate in a single pass, plus the food
 * visitors drop in. State is sized for every species' limit, so fish can be
 * added and removed without reallocating.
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

  const capacity = allSpecies.reduce((sum, s) => sum + s.limit, 0);
  const state = createFishState(capacity);

  let offset = 0;
  const schools = allSpecies.map((species, index) => {
    const school = createSchool({
      species,
      speciesIndex: index,
      state: sliceFishState(state, offset, species.limit),
      space,
      water: tank.water,
      // Salts from 100 up, clear of the tank's own streams.
      random: createStream(config.tank.seed, 100 + index),
    });
    offset += species.limit;
    return school;
  });

  const food = createFood({ settings: config.food, space, surfaceY: bounds.surfaceY, water: tank.water });
  // Conditions the fish react to (set by the day/night cycle).
  const environment = { night: 0 };
  const boids = createBoids({ state, schools, space, food, environment, settings: config.sim });

  const group = new Group();
  group.name = 'fish';
  schools.forEach((school) => group.add(school.mesh));
  group.add(food.mesh);

  /** The school a global fish index belongs to. */
  const schoolOf = (index) => schools.find((s) => index >= s.offset && index < s.offset + s.capacity);

  return {
    group,
    schools,
    species: allSpecies,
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

    /** Fish of species `s` in the tank, and how many it may hold. */
    countOf: (s) => schools[s].count,
    limitOf: (s) => schools[s].capacity,
    get total() {
      return schools.reduce((sum, school) => sum + school.count, 0);
    },

    /** Drops up to `n` fish of species `s` in through the surface; returns the entry points. */
    add: (s, n) => schools[s].add(n),

    /** Takes up to `n` fish of species `s` out; returns their global indices. */
    remove: (s, n) => schools[s].remove(n),

    /** 0 day … 1 night: schools huddle and slow down, some species glow. */
    setNight(night) {
      environment.night = night;
      for (const school of schools) school.setNight(night);
    },

    /** Scares the fish around a point (a knock on the glass). */
    startle(point, strength = 1) {
      return boids.startle(point.x, point.y, point.z, strength);
    },

    /** Copies fish `index`'s position into `out`. */
    positionOf(index, out) {
      return out.fromArray(state.position, index * 3);
    },

    /** Outlines one fish (the one the camera follows). */
    highlight(index, on) {
      const school = schoolOf(index);
      school?.setHighlight(index - school.offset, on);
    },

    /** What the fish card shows about fish `index`. */
    describe(index) {
      const { species } = schoolOf(index);
      return {
        name: fishName(config.tank.seed, index),
        species: species.name,
        blurb: species.blurb,
        color: species.look.signature,
        size: state.size[index],
        mood: moodOf(species, state.hunger[index], state.activity[index]),
      };
    },
  };
}
