import {
  AdditiveBlending,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';

import fragmentShader from '../shaders/godrays.frag?raw';
import vertexShader from '../shaders/godrays.vert?raw';
import noiseGlsl from '../shaders/noise.glsl?raw';
import waterGlsl from '../shaders/water.glsl?raw';

/**
 * Soft additive light shafts falling from the surface along the lamp
 * direction. A handful of billboards, so they cost almost nothing.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   water: ReturnType<typeof import('../tank/water.js').createWater>,
 *   settings: typeof import('../config.js').config.atmosphere.rays,
 *   random: ReturnType<typeof import('../utils/random.js').createRandom>,
 * }} deps
 */
export function createGodRays({ bounds, water, settings, random }) {
  const { inner, surfaceY } = bounds;
  const count = settings.count;

  // Unit quad hanging down from its top edge: x ∈ [-0.5, 0.5], y ∈ [-1, 0].
  const quad = new PlaneGeometry(1, 1).translate(0, -0.5, 0);
  const geometry = new InstancedBufferGeometry().copy(quad);
  quad.dispose();
  geometry.instanceCount = count;

  const origins = new Float32Array(count * 3);
  const sizes = new Float32Array(count * 2);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // Spread across the tank, kept off the glass so tilted shafts stay inside.
    const t = (i + random.range(0.15, 0.85)) / count;
    origins.set([inner.min.x + 0.8 + t * (inner.max.x - inner.min.x - 1.6), surfaceY, random.range(inner.min.z + 0.6, inner.max.z - 0.6)], i * 3);
    sizes.set([random.range(0.5, 1.3), random.range(2.6, 4.4)], i * 2);
    phases[i] = random.range(0, 100);
  }
  geometry.setAttribute('aOrigin', new InstancedBufferAttribute(origins, 3));
  geometry.setAttribute('aSize', new InstancedBufferAttribute(sizes, 2));
  geometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));

  const uniforms = {
    ...water.uniforms,
    uRayStrength: { value: settings.strength },
    uRayColor: { value: new Color(settings.color) },
  };
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'god-rays',
      uniforms,
      vertexShader,
      fragmentShader: `${noiseGlsl}\n${waterGlsl}\n${fragmentShader}`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide, // the billboard may be seen from behind while it turns
    }),
  );
  mesh.name = 'god-rays';
  mesh.frustumCulled = false; // vertices are placed in the shader
  mesh.renderOrder = 2.5; // after the water body, before the surface and front glass

  return {
    mesh,
    /** @param {number} strength 0 hides the rays */
    setStrength(strength) {
      uniforms.uRayStrength.value = strength;
      mesh.visible = strength > 0.001;
    },
  };
}
