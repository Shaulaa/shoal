import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Integer part of the `aPart` attribute. Fins add `0.9 × edge` on top, where
 * edge runs 0 at the attachment → 1 at the fin's outer edge (shaders use it
 * for fin color and pectoral flapping).
 */
export const PART = { body: 0, tail: 1, dorsal: 2, anal: 3, pectoral: 4 };
const EDGE_SCALE = 0.9;

/**
 * Mesh from a grid of points: `point(a, b, out)` fills out[0..2] for grid
 * coordinates a, b ∈ [0, 1] and returns that vertex's aPart value.
 */
function grid(rows, cols, point) {
  const positions = [];
  const parts = [];
  const indices = [];
  const p = [0, 0, 0];

  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      parts.push(point(i / rows, j / cols, p));
      positions.push(p[0], p[1], p[2]);
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j;
      const b = a + cols + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aPart', new Float32BufferAttribute(parts, 1));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Builds a fish from its species shape. The model is normalized: total length
 * 1, nose at z = +0.5, tail tip at z = -0.5, facing +z, back towards +y.
 * Instances scale it to their size.
 *
 * @param {import('./species.js').Species['shape']} shape
 * @returns {{
 *   geometry: BufferGeometry,
 *   eye: { z: number, y: number, radius: number },
 *   halfHeight: number,
 * }}
 */
export function createFishGeometry(shape) {
  const { bodyLength, height, width, maxAt, nose, peduncle, arch } = shape;

  /** Body thickness 0…1 along the body, u = 0 nose … 1 tail end. */
  function thickness(u) {
    let r;
    if (u < maxAt) {
      r = Math.pow(Math.sin((Math.PI / 2) * (u / maxAt)), nose);
    } else {
      const t = (u - maxAt) / (1 - maxAt);
      r = peduncle + (1 - peduncle) * Math.pow(Math.cos((Math.PI / 2) * t), 1.2);
    }
    // Round off the very end so the body closes behind the tail root.
    const capStart = 0.95;
    if (u > capStart) r *= Math.sqrt(Math.max(0, 1 - ((u - capStart) / (1 - capStart)) ** 2));
    return r;
  }

  const zAt = (u) => 0.5 - u * bodyLength;
  const topAt = (u) => thickness(u) * (height / 2) * (1 + arch);
  const bottomAt = (u) => -thickness(u) * (height / 2) * (1 - arch * 0.5);
  const sideAt = (u) => thickness(u) * (width / 2);

  // --- Body: elliptical rings, denser near nose and tail ---------------------
  const body = grid(shape.stations, shape.radialSegments, (a, b, out) => {
    const u = 0.5 - 0.5 * Math.cos(Math.PI * a);
    const theta = b * Math.PI * 2;
    const s = Math.sin(theta);
    out[0] = sideAt(u) * Math.cos(theta);
    out[1] = s >= 0 ? topAt(u) * s : -bottomAt(u) * s;
    out[2] = zAt(u);
    return PART.body;
  });
  // Weld the ring seam and the nose tip so normals come out smooth.
  const weldedBody = mergeVertices(body);
  body.dispose();

  // --- Tail fin: forked (fork > 0), straight (0) or rounded (fork < 0) -------
  const tailRoot = 0.93;
  const tailBaseZ = zAt(tailRoot);
  const tailBaseHalf = topAt(tailRoot) * 0.9;
  const tailLength = tailBaseZ + 0.5;
  const tailCenterY = (topAt(tailRoot) + bottomAt(tailRoot)) / 2;
  const tail = grid(5, 8, (a, b, out) => {
    const v = b * 2 - 1;
    const spread = MathUtils.lerp(tailBaseHalf, shape.tail.spread, Math.pow(a, 0.75));
    const reach = 1 - shape.tail.fork * (1 - Math.pow(Math.abs(v), 1.6));
    out[0] = 0;
    out[1] = tailCenterY + v * spread;
    out[2] = tailBaseZ - a * tailLength * reach;
    return PART.tail + EDGE_SCALE * a;
  });

  // --- Dorsal and anal fins: swept sails along the back and belly ------------
  function sail(spec, part, sign) {
    return grid(6, 3, (a, b, out) => {
      const u = MathUtils.lerp(spec.start, spec.end, a);
      const rise = a < spec.peak ? Math.sin((Math.PI / 2) * (a / spec.peak)) : Math.cos((Math.PI / 2) * ((a - spec.peak) / (1 - spec.peak))) ** 0.8;
      const h = spec.height * rise;
      const base = sign > 0 ? topAt(u) : bottomAt(u);
      out[0] = 0;
      out[1] = base * 0.92 + sign * b * h;
      out[2] = zAt(u) - b * spec.sweep * rise;
      return part + EDGE_SCALE * b;
    });
  }
  const dorsal = sail(shape.dorsal, PART.dorsal, 1);
  const anal = sail(shape.anal, PART.anal, -1);

  // --- Pectoral fins: small paddles behind the gills ---------------------------
  const pec = shape.pectoral;
  const pecY = MathUtils.lerp(bottomAt(pec.at), topAt(pec.at), 0.35);
  const pectorals = [-1, 1].map((side) =>
    grid(2, 2, (a, b, out) => {
      const v = b * 2 - 1;
      out[0] = side * (sideAt(pec.at) * 0.85 + a * pec.size * 0.45);
      out[1] = pecY + v * pec.size * 0.3 * (1 - 0.6 * a);
      out[2] = zAt(pec.at) - a * pec.size;
      return PART.pectoral + EDGE_SCALE * a;
    }),
  );

  const parts = [weldedBody, tail, dorsal, anal, ...pectorals];
  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return {
    geometry,
    eye: {
      z: zAt(shape.eye.at),
      y: MathUtils.lerp((topAt(shape.eye.at) + bottomAt(shape.eye.at)) / 2, topAt(shape.eye.at), shape.eye.y),
      radius: shape.eye.size,
    },
    halfHeight: topAt(maxAt),
  };
}
