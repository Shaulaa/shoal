import {
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three';

import fragmentShader from '../shaders/bubbles.frag?raw';
import vertexShader from '../shaders/bubbles.vert?raw';
import noiseGlsl from '../shaders/noise.glsl?raw';
import waterGlsl from '../shaders/water.glsl?raw';

/**
 * Bubbles from the tank's sources: a steady stream from the air stone and
 * thin trickles from a few rocks. Motion lives in the vertex shader.
 *
 * @param {{
 *   sources: { position: import('three').Vector3, kind: 'stream' | 'trickle' }[],
 *   water: ReturnType<typeof import('../tank/water.js').createWater>,
 *   settings: typeof import('../config.js').config.atmosphere.bubbles,
 *   random: ReturnType<typeof import('../utils/random.js').createRandom>,
 * }} deps
 */
export function createBubbles({ sources, water, settings, random }) {
  const plan = sources.map((source) => ({
    source,
    count: source.kind === 'stream' ? settings.streamCount : settings.trickleCount,
  }));
  const count = plan.reduce((sum, p) => sum + p.count, 0);

  // Instance order by a golden-ratio sequence over each column's bubbles, so
  // drawing only the first n (adaptive quality) thins every column evenly.
  const order = plan
    .flatMap(({ source: s, count: n }) => Array.from({ length: n }, (_, k) => ({ s, k, n, rank: (k * 0.618034) % 1 })))
    .sort((a, b) => a.rank - b.rank);

  const sphere = new IcosahedronGeometry(1, 2);
  const geometry = new InstancedBufferGeometry().copy(sphere);
  sphere.dispose();
  geometry.instanceCount = count;

  const source = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const radius = new Float32Array(count);
  const speed = new Float32Array(count);
  const sway = new Float32Array(count);
  order.forEach(({ s, k, n }, i) => {
    const stream = s.kind === 'stream';
    // A little scatter around the outlet so the column isn't a single line.
    source.set([s.position.x + random.spread(stream ? 0.08 : 0.03), s.position.y, s.position.z + random.spread(stream ? 0.08 : 0.03)], i * 3);
    seed[i] = (k + random.range(0, 0.6)) / n; // evenly spaced along the column, a bit irregular
    const r = stream ? random.range(0.018, 0.055) : random.range(0.012, 0.03);
    radius[i] = r;
    speed[i] = 0.7 + r * 12; // big bubbles rise faster
    sway[i] = random.range(0.03, stream ? 0.14 : 0.06);
  });
  geometry.setAttribute('aSource', new InstancedBufferAttribute(source, 3));
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1));
  geometry.setAttribute('aRadius', new InstancedBufferAttribute(radius, 1));
  geometry.setAttribute('aSpeed', new InstancedBufferAttribute(speed, 1));
  geometry.setAttribute('aSway', new InstancedBufferAttribute(sway, 1));

  const uniforms = { ...water.uniforms, uBubbleBrightness: { value: 1 } };
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'bubbles',
      uniforms,
      vertexShader,
      fragmentShader: `${noiseGlsl}\n${waterGlsl}\n${fragmentShader}`,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    }),
  );
  mesh.name = 'bubbles';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2.6;

  return {
    mesh,
    setBrightness(value) {
      uniforms.uBubbleBrightness.value = value;
    },
    /** Draws only this share of the bubbles, thinning every column alike. */
    setFraction(fraction) {
      geometry.instanceCount = Math.round(count * fraction);
    },
  };
}
