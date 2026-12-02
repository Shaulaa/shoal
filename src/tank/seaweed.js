import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Vector2,
} from 'three';

import noiseGlsl from '../shaders/noise.glsl?raw';
import swayGlsl from '../shaders/seaweed-sway.glsl?raw';

const SEGMENTS = 14;
const _base = new Color();
const _tip = new Color();
const _color = new Color();

/**
 * Seaweed: ribbon blades grouped in clumps, merged into one mesh. Each vertex
 * carries its blade's root, how far up the blade it sits and a phase, so the
 * sway is computed entirely in the vertex shader.
 *
 * @param {{
 *   layout: typeof import('./layout.js').layout.seaweed,
 *   settings: typeof import('../config.js').config.seaweed,
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   random: ReturnType<typeof import('../utils/random.js').createRandom>,
 *   sand: ReturnType<typeof import('./sand.js').createSand>,
 *   water: ReturnType<typeof import('./water.js').createWater>,
 *   obstacles: import('three').Sphere[],
 * }} deps
 */
export function createSeaweed({ layout, settings, bounds, random, sand, water, obstacles }) {
  const { innerSize, surfaceY } = bounds;
  const halfX = innerSize.x / 2 - 0.15;
  const halfZ = innerSize.z / 2 - 0.15;

  const positions = [];
  const colors = [];
  const roots = [];
  const bends = [];
  const phases = [];
  const flutters = [];
  const indices = [];

  function addBlade({ x, z, height, width, palette }) {
    const rootY = sand.heightAt(x, z) - 0.05;
    // Never poke through the surface.
    height = Math.min(height, surfaceY - rootY - 0.25);
    if (height < 0.3) return;

    const angle = random.range(0, Math.PI * 2);
    const twist = random.spread(1.4);
    const leanAngle = random.range(0, Math.PI * 2);
    const lean = random.range(0, 0.12) * height;
    const phase = random.range(0, Math.PI * 2);
    _base.set(palette[0]);
    _tip.set(palette[1]);
    const shade = random.range(0.85, 1.1);

    const first = positions.length / 3;
    for (let s = 0; s <= SEGMENTS; s++) {
      const t = s / SEGMENTS;
      // Widest a little above the base, tapering to a point.
      const w = width * Math.sin(Math.PI * (0.15 + 0.85 * t));
      const a = angle + twist * t;
      const dx = (Math.cos(a) * w) / 2;
      const dz = (Math.sin(a) * w) / 2;
      const cx = x + Math.cos(leanAngle) * lean * t * t;
      const cz = z + Math.sin(leanAngle) * lean * t * t;
      const y = rootY + t * height;

      positions.push(cx - dx, y, cz - dz, cx + dx, y, cz + dz);
      _color.lerpColors(_base, _tip, Math.pow(t, 0.8)).multiplyScalar(shade);
      for (let side = 0; side < 2; side++) {
        colors.push(_color.r, _color.g, _color.b);
        roots.push(x, rootY, z, height);
        bends.push(t);
        phases.push(phase);
        // The flat face points perpendicular to the blade's width.
        flutters.push(-Math.sin(angle), Math.cos(angle));
      }
    }

    for (let s = 0; s < SEGMENTS; s++) {
      const a = first + s * 2;
      indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }

  for (const clump of layout) {
    const palette = settings.palettes[clump.palette];
    const cx = clump.u * innerSize.x;
    const cz = clump.v * innerSize.z;
    for (let i = 0; i < clump.count; i++) {
      const angle = random.range(0, Math.PI * 2);
      const distance = clump.radius * Math.sqrt(random.next());
      const x = MathUtils.clamp(cx + Math.cos(angle) * distance, -halfX, halfX);
      const z = MathUtils.clamp(cz + Math.sin(angle) * distance, -halfZ, halfZ);
      if (obstacles.some((o) => Math.hypot(x - o.center.x, z - o.center.z) < o.radius * 0.75)) continue;

      // Blades near the clump's middle grow tallest.
      const centrality = 1 - distance / Math.max(clump.radius, 1e-3);
      const height = MathUtils.lerp(clump.height[0], clump.height[1], 0.4 * random.next() + 0.6 * centrality);
      addBlade({ x, z, height, width: random.range(0.12, 0.24), palette });
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aRoot', new Float32BufferAttribute(roots, 4));
  geometry.setAttribute('aBend', new Float32BufferAttribute(bends, 1));
  geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aFlutter', new Float32BufferAttribute(flutters, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  // Swaying tips can leave the rest-pose bounds; pad so culling never clips them.
  geometry.boundingSphere.radius += 1.5;

  const swayUniforms = {
    uSwayStrength: { value: 0 },
    uSwaySpeed: { value: 0 },
    uCurrent: { value: new Vector2() },
    uTranslucency: { value: 0 },
  };

  const material = water.extend(
    new MeshStandardMaterial({
      name: 'seaweed',
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.6,
      metalness: 0,
    }),
    'seaweed',
    (shader) => {
      Object.assign(shader.uniforms, swayUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${noiseGlsl}\n${swayGlsl}\nvarying float vSeaweedBend;\nvoid main() {`)
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed += seaweedOffset();\nvSeaweedBend = aBend;',
        );
      // Thin blades let the lamp's light through, most at the thin upper part.
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform float uTranslucency;\nvarying float vSeaweedBend;\nvoid main() {')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uTranslucency * ( 0.35 + 0.65 * vSeaweedBend );',
        );
    },
  );

  const mesh = new Mesh(geometry, material);
  mesh.name = 'seaweed';
  mesh.receiveShadow = true;

  function applySettings() {
    swayUniforms.uSwayStrength.value = settings.swayStrength;
    swayUniforms.uSwaySpeed.value = settings.swaySpeed;
    swayUniforms.uTranslucency.value = settings.translucency;
    const angle = MathUtils.degToRad(settings.currentAngle);
    swayUniforms.uCurrent.value.set(Math.cos(angle), Math.sin(angle));
  }

  applySettings();
  return { mesh, uniforms: swayUniforms, applySettings };
}
