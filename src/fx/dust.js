import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, MathUtils, Points, ShaderMaterial } from 'three';

import fragmentShader from '../shaders/dust.frag?raw';
import vertexShader from '../shaders/dust.vert?raw';
import noiseGlsl from '../shaders/noise.glsl?raw';
import waterGlsl from '../shaders/water.glsl?raw';

/**
 * Suspended specks drifting slowly through the water: they give the water
 * volume and depth. Motion lives in the vertex shader.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   water: ReturnType<typeof import('../tank/water.js').createWater>,
 *   settings: typeof import('../config.js').config.atmosphere.dust,
 *   random: ReturnType<typeof import('../utils/random.js').createRandom>,
 * }} deps
 */
export function createDust({ bounds, water, settings, random }) {
  const count = settings.count;
  const homes = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    homes.set([random.next(), random.next(), random.next()], i * 3);
    sizes[i] = random.range(settings.size[0], settings.size[1]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(homes, 3));
  geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));

  const uniforms = {
    ...water.uniforms,
    uBoxMin: { value: bounds.inner.min.clone().setY(bounds.floorY + 0.2) },
    uBoxMax: { value: bounds.inner.max.clone() },
    uPointScale: { value: 500 },
    uDustBrightness: { value: settings.brightness },
    uDustColor: { value: new Color(settings.color) },
  };
  const points = new Points(
    geometry,
    new ShaderMaterial({
      name: 'dust',
      uniforms,
      vertexShader,
      fragmentShader: `${noiseGlsl}\n${waterGlsl}\n${fragmentShader}`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  points.name = 'dust';
  points.frustumCulled = false;
  points.renderOrder = 2.7;

  return {
    points,
    setBrightness(value) {
      uniforms.uDustBrightness.value = value;
    },
    /** Draws only this share of the specks (they're in random order, so any prefix is an even spread). */
    setFraction(fraction) {
      geometry.setDrawRange(0, Math.round(count * fraction));
    },
    /**
     * Keeps mote sizes in world units: call when the viewport or FOV changes.
     *
     * @param {number} drawingBufferHeight pixels
     * @param {number} fov vertical field of view, degrees
     */
    resize(drawingBufferHeight, fov) {
      uniforms.uPointScale.value = drawingBufferHeight / (2 * Math.tan(MathUtils.degToRad(fov) / 2));
    },
  };
}
