import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { createNoise3D, fbm } from '../utils/noise.js';
import { addGrain } from './grain.js';

const _color = new Color();
const _dark = new Color();
const _light = new Color();

/**
 * Sand bed: a noise-displaced plane (sloping up towards the back, with dunes
 * and ripples) plus the cut-away layer you see through the glass.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   settings: typeof import('../config.js').config.sand,
 *   random: ReturnType<typeof import('../utils/random.js').createRandom>,
 *   water: ReturnType<typeof import('./water.js').createWater>,
 * }} deps
 */
export function createSand({ bounds, settings, random, water }) {
  const noise = createNoise3D(random.next);
  const { inner, innerSize, floorY, sandTopY } = bounds;
  const halfD = innerSize.z / 2;

  /** Sand surface height at world (x, z). Used to seat rocks, plants and (later) fish. */
  function heightAt(x, z) {
    // -1 at the front glass, +1 at the back: aquascapes slope up towards the back.
    const back = MathUtils.clamp(-z / halfD, -1, 1);
    let h = sandTopY + back * settings.slope * 0.5;
    h += fbm(noise, x * 0.16, 0, z * 0.16, 3) * settings.duneHeight;
    // Ripples run along the tank, bent and faded by noise so they don't look ruled.
    const warp = noise(x * 0.3, 5, z * 0.3) * 1.5;
    const fade = 0.55 + 0.45 * noise(x * 0.45, 9, z * 0.45);
    h += Math.sin(x * 0.35 + z * 9 + warp) * settings.rippleHeight * fade;
    return h;
  }

  _dark.set(settings.colorDark);
  _light.set(settings.colorLight);

  function surfaceColor(x, z, out) {
    const patches = fbm(noise, x * 0.22, 11, z * 0.22, 3);
    const specks = noise(x * 1.7, 23, z * 1.7);
    return out.lerpColors(_dark, _light, MathUtils.clamp(0.55 + 0.4 * patches + 0.15 * specks, 0, 1));
  }

  // --- Top surface -------------------------------------------------------
  const segX = Math.round(innerSize.x * settings.segmentsPerUnit);
  const segZ = Math.round(innerSize.z * settings.segmentsPerUnit);
  const top = new PlaneGeometry(innerSize.x, innerSize.z, segX, segZ).rotateX(-Math.PI / 2);
  top.deleteAttribute('uv');

  const topPos = top.attributes.position;
  const topColors = new Float32Array(topPos.count * 3);
  for (let i = 0; i < topPos.count; i++) {
    const x = topPos.getX(i);
    const z = topPos.getZ(i);
    topPos.setY(i, heightAt(x, z));
    surfaceColor(x, z, _color).toArray(topColors, i * 3);
  }
  top.setAttribute('color', new Float32BufferAttribute(topColors, 3));
  top.computeVertexNormals();

  // --- Cut-away layer against each glass wall ------------------------------
  // Walked so "along" runs left-to-right as seen from outside that wall,
  // which makes the triangles face out through the glass.
  const { min, max } = inner;
  const walls = [
    { from: [min.x, max.z], to: [max.x, max.z], normal: [0, 0, 1] }, // front
    { from: [max.x, max.z], to: [max.x, min.z], normal: [1, 0, 0] }, // right
    { from: [max.x, min.z], to: [min.x, min.z], normal: [0, 0, -1] }, // back
    { from: [min.x, min.z], to: [min.x, max.z], normal: [-1, 0, 0] }, // left
  ];
  const layers = walls.map((wall, index) => buildWall(wall, index));

  function buildWall({ from, to, normal }, wallIndex) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const columns = Math.round(length * settings.segmentsPerUnit);
    const rows = 10;
    const positions = [];
    const colors = [];
    const normals = [];
    const indices = [];
    // Shading normal tipped upwards: a truly vertical face gets almost no light
    // from the lamp above and reads as mud. Real sand behind glass glows.
    const tilt = Math.hypot(normal[0], 0.8, normal[2]);
    const shadingNormal = [normal[0] / tilt, 0.8 / tilt, normal[2] / tilt];

    for (let c = 0; c <= columns; c++) {
      const t = c / columns;
      const x = MathUtils.lerp(from[0], to[0], t);
      const z = MathUtils.lerp(from[1], to[1], t);
      const topY = heightAt(x, z);
      for (let r = 0; r <= rows; r++) {
        const y = MathUtils.lerp(floorY, topY, r / rows);
        positions.push(x, y, z);
        normals.push(...shadingNormal);
        // Strata: wavy bands, darker and coarser towards the bottom.
        const band = noise(x * 0.5 + wallIndex * 17, y * 7, z * 0.5);
        const depth = (topY - y) / Math.max(topY - floorY, 1e-3);
        surfaceColor(x, z, _color).multiplyScalar(0.95 + 0.3 * band - 0.25 * depth);
        colors.push(_color.r, _color.g, _color.b);
      }
    }

    for (let c = 0; c < columns; c++) {
      for (let r = 0; r < rows; r++) {
        const a = c * (rows + 1) + r;
        const b = (c + 1) * (rows + 1) + r;
        indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }

  const geometry = mergeGeometries([top, ...layers]);
  top.dispose();
  layers.forEach((layer) => layer.dispose());

  const grainUniforms = {
    uGrainAmount: { value: settings.grain },
    uGrainFrequency: { value: settings.grainFrequency },
  };
  const material = water.extend(
    new MeshStandardMaterial({ name: 'sand', vertexColors: true, roughness: 0.95, metalness: 0 }),
    'sand',
    (shader) => addGrain(shader, grainUniforms),
  );

  const mesh = new Mesh(geometry, material);
  mesh.name = 'sand';
  mesh.receiveShadow = true;

  return {
    mesh,
    heightAt,
    applySettings() {
      grainUniforms.uGrainAmount.value = settings.grain;
    },
  };
}
