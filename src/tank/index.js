import { Group } from 'three';

import { createStream } from '../utils/random.js';
import { createAerator } from './aerator.js';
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
  const aerator = createAerator({ at: layout.aerator, bounds, sand, water });
  hardscape.obstacles.push(aerator.obstacle);

  // Caustics are cast along the lamp's direction.
  const syncLightDirection = () => {
    water.uniforms.uLightDir.value.fromArray(config.lighting.lampDirection).normalize();
  };
  syncLightDirection();

  // Where bubbles come from: the air stone, plus a trickle from the top of some rocks.
  const bubbleSources = [
    { position: aerator.outlet, kind: 'stream' },
    ...layout.bubblingRocks.map((index) => {
      const rock = hardscape.obstacles[index];
      return { position: rock.center.clone().setY(rock.center.y + rock.radius * 0.45), kind: 'trickle' };
    }),
  ];

  const group = new Group();
  group.name = 'tank';
  group.add(
    surroundings.group,
    sand.mesh,
    hardscape.group,
    seaweed.mesh,
    aerator.group,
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
    bubbleSources,
    /** Live objects the day/night cycle adjusts (see fx/atmosphere.js). */
    lights: { lamp: lighting.lamp, ambient: lighting.ambient },
    room,
    seaweed,
    surroundings,
    glass,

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
      lighting: () => {
        lighting.applySettings();
        syncLightDirection();
      },
    },
  };
}
