import { Color, Group, MathUtils } from 'three';

import { createStream } from '../utils/random.js';
import { createBubbles } from './bubbles.js';
import { daylightAt, localHours } from './daylight.js';
import { createDust } from './dust.js';
import { createGodRays } from './godrays.js';

const { lerp } = MathUtils;
const _night = new Color();

/**
 * Light shafts, bubbles, drifting specks, and the day/night cycle that
 * follows the visitor's clock. Daytime values come from the regular config
 * (so the debug panel still edits them); night values from
 * config.atmosphere.night; everything in between is blended every frame.
 *
 * @param {{
 *   config: typeof import('../config.js').config,
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   tank: ReturnType<typeof import('../tank/index.js').createTank>,
 *   fish: ReturnType<typeof import('../fish/index.js').createFish>,
 * }} deps
 */
export function createAtmosphere({ config, bounds, tank, fish }) {
  const settings = config.atmosphere;
  const random = createStream(config.tank.seed, 200);

  const rays = createGodRays({ bounds, water: tank.water, settings: settings.rays, random });
  const bubbles = createBubbles({ sources: tank.bubbleSources, water: tank.water, settings: settings.bubbles, random });
  const dust = createDust({ bounds, water: tank.water, settings: settings.dust, random });

  const group = new Group();
  group.name = 'atmosphere';
  group.add(rays.mesh, bubbles.mesh, dust.points);

  const { lamp, ambient } = tank.lights;
  const water = tank.water.uniforms;
  const room = tank.room.uniforms;
  const backdrop = tank.surroundings.backdropUniforms;
  const plants = tank.seaweed.uniforms;
  const glass = tank.glass.uniforms;

  /** Day value `dayHex` blended towards night value `nightHex` into `target`. */
  const blend = (target, dayHex, nightHex, night) => target.set(dayHex).lerp(_night.set(nightHex), night);

  const state = { hours: 12, night: 0 };

  function apply(night) {
    const n = settings.night;
    const { lighting } = config;

    blend(lamp.color, lighting.lampColor, n.lampColor, night);
    lamp.intensity = lerp(lighting.lampIntensity, n.lampIntensity, night);
    blend(ambient.color, lighting.ambientSky, n.ambientSky, night);
    ambient.groundColor.set(lighting.ambientGround).multiplyScalar(1 - 0.6 * night);
    ambient.intensity = lerp(lighting.ambientIntensity, n.ambientIntensity, night);

    blend(water.uWaterColor.value, config.water.color, n.waterColor, night);
    room.uRoomLightColor.value.set(config.room.lightColor).multiplyScalar(lerp(1, n.roomLight, night));
    room.uRoomColor.value.set(config.room.color).multiplyScalar(lerp(1, n.roomLight * 2, night));
    // The glass tint is lit by the tank: without dimming it the panes glow at night.
    glass.uGlassTint.value.set(config.glass.tint).multiplyScalar(lerp(1, n.glassTint, night));
    blend(backdrop.uBackdropTop.value, config.surroundings.backdropTop, n.backdropTop, night);
    blend(backdrop.uBackdropBottom.value, config.surroundings.backdropBottom, n.backdropBottom, night);
    plants.uTranslucency.value = lerp(config.seaweed.translucency, n.seaweedTranslucency, night);

    rays.setStrength(lerp(settings.rays.strength, settings.rays.moonStrength, night));
    dust.setBrightness(settings.dust.brightness * lerp(1, n.dustBrightness, night));
    bubbles.setBrightness(lerp(1, n.bubbleBrightness, night));
    fish.setNight(night);
  }

  return {
    group,
    /** Current time of day (hours) and how much it's night (0…1). */
    state,

    update() {
      state.hours = settings.followClock ? localHours() : settings.hour;
      state.night = 1 - daylightAt(state.hours, settings);
      apply(state.night);
    },

    /** Keeps dust specks the right size on screen. */
    resize: dust.resize,

    /** Share of dust and bubbles drawn (adaptive quality). */
    setDetail(fraction) {
      dust.setFraction(fraction);
      bubbles.setFraction(fraction);
    },
  };
}
