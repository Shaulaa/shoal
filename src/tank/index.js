import { Group } from 'three';

import { createStream } from '../utils/random.js';
import { createGlass } from './glass.js';
import { layout } from './layout.js';
import { createLighting } from './lighting.js';
import { createHardscape } from './rocks.js';
import { createRoom } from './room.js';
import { createSand } from './sand.js';
import { createSeaweed } from './seaweed.js';
import { createSurroundings } from './surroundings.js';
import { createWater } from './water.js';

/**
 * The whole aquarium environment: glass, water, sand, hardscape, plants,
 * lighting and surroundings.
 *
 * @param {{
 *   config: typeof import('../config.js').config,
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   onShadowsDirty: () => void,
 * }} deps
 */
export function createTank({ config, bounds, onShadowsDirty }) {
  const { seed } = config.tank;

  const room = createRoom(config.room);
  const water = createWater({ bounds, settings: config.water, room });
  const sand = createSand({ bounds, settings: config.sand, random: createStream(seed, 1), water });
  const hardscape = createHardscape({
    layout,
    settings: config.hardscape,
    bounds,
    random: createStream(seed, 2),
    sand,
    water,
  });
  const seaweed = createSeaweed({
    layout: layout.seaweed,
    settings: config.seaweed,
    bounds,
    random: createStream(seed, 3),
    sand,
    water,
    obstacles: hardscape.obstacles,
  });
  const glass = createGlass({ bounds, settings: config.glass, room, water });
  const surroundings = createSurroundings({ bounds, settings: config.surroundings });
  const lighting = createLighting({ bounds, settings: config.lighting, onShadowsDirty });

  const group = new Group();
  group.name = 'tank';
  group.add(
    surroundings.group,
    sand.mesh,
    hardscape.group,
    seaweed.mesh,
    ...water.meshes,
    glass.group,
    lighting.group,
  );

  return {
    group,
    /** Sand height at world (x, z). */
    heightAt: sand.heightAt,
    /** Spheres around rocks and corals, for fish avoidance. */
    obstacles: hardscape.obstacles,
    /** Water fog hook (water.extend) for anything else that lives in the tank. */
    water,
    /** Ring effects for interactions: knocks on the glass, food landing on the water. */
    ripples: { glass: glass.ripples, surface: water.surfaceRipples },

    /** @param {number} _dt @param {number} elapsed */
    update(_dt, elapsed) {
      water.update(elapsed);
    },

    /** Re-reads config after live edits (debug panel). */
    applySettings: {
      room: room.applySettings,
      water: water.applySettings,
      sand: sand.applySettings,
      seaweed: seaweed.applySettings,
      glass: glass.applySettings,
      surroundings: surroundings.applySettings,
      lighting: lighting.applySettings,
    },
  };
}
