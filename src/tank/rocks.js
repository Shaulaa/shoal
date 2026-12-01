import {
  Color,
  Euler,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { createNoise3D, fbm } from '../utils/noise.js';
import { addGrain } from './grain.js';

const _v = new Vector3();
const _n = new Vector3();
const _color = new Color();
const _matrix = new Matrix4();
const _quat = new Quaternion();
const _euler = new Euler();
const _scale = new Vector3();
const _pos = new Vector3();

/** Unit icosphere with shared vertices, so displaced shapes get smooth normals. */
function icosphere(detail) {
  const geometry = new IcosahedronGeometry(1, detail);
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  return mergeVertices(geometry);
}

/**
 * Builds one displaced icosphere. `shape(dir, out)` receives the unit
 * direction of each vertex and writes the displaced local position into `out`;
 * it may return a scalar that `paint` gets back after normals are known.
 */
function sculpt(detail, shape, paint) {
  const geometry = icosphere(detail);
  const pos = geometry.attributes.position;
  const extra = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i).normalize();
    extra[i] = shape(_v, _pos) ?? 0;
    pos.setXYZ(i, _pos.x, _pos.y, _pos.z);
  }
  geometry.computeVertexNormals();

  const normal = geometry.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    _n.fromBufferAttribute(normal, i);
    paint(_v, _n, extra[i], _color).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Rocks, corals and pebbles, seated on the sand.
 *
 * @param {{
 *   layout: typeof import('./layout.js').layout,
 *   settings: typeof import('../config.js').config.hardscape,
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   random: ReturnType<typeof import('../utils/random.js').createRandom>,
 *   sand: ReturnType<typeof import('./sand.js').createSand>,
 *   water: ReturnType<typeof import('./water.js').createWater>,
 * }} deps
 */
export function createHardscape({ layout, settings, bounds, random, sand, water }) {
  const noise = createNoise3D(random.next);
  const { innerSize } = bounds;
  const toWorld = (u, v) => [u * innerSize.x, v * innerSize.z];

  /** Spheres the fish will steer around (Phase 3). */
  const obstacles = [];

  const rockDark = new Color(settings.rockDark);
  const rockLight = new Color(settings.rockLight);
  const moss = new Color(settings.moss);

  // --- Rocks ---------------------------------------------------------------
  const rockGeometries = layout.rocks.map((spec) => {
    const offset = random.range(0, 100);
    const squash = new Vector3(...spec.squash);
    const floor = -0.35 * squash.y;

    const geometry = sculpt(
      settings.rockDetail,
      (dir, out) => {
        const lumps = fbm(noise, dir.x * 1.1 + offset, dir.y * 1.1, dir.z * 1.1, 3);
        const crag = 1 - Math.abs(noise(dir.x * 3.2 + offset, dir.y * 3.2, dir.z * 3.2));
        out.copy(dir).multiplyScalar(1 + lumps * 0.28 + crag * crag * 0.1).multiply(squash);
        // Settle the underside flat-ish, like a stone resting in sand.
        if (out.y < floor) out.y = floor + (out.y - floor) * 0.3;
        out.multiplyScalar(spec.radius);
        return crag;
      },
      (p, n, crag, out) => {
        const tone = noise(p.x * 1.3 + offset, p.y * 1.3, p.z * 1.3);
        out.lerpColors(rockDark, rockLight, MathUtils.clamp(0.5 + 0.45 * tone, 0, 1));
        out.multiplyScalar(0.75 + 0.35 * crag); // crevices darker
        // Algae settles on surfaces facing the light.
        const growth = MathUtils.smoothstep(n.y, 0.35, 0.85) * (0.55 + 0.45 * noise(p.x * 2, p.y * 2 + 5, p.z * 2));
        return out.lerp(moss, growth * settings.mossAmount);
      },
    );

    const [x, z] = toWorld(spec.u + random.spread(0.015), spec.v + random.spread(0.015));
    const groundY = sand.heightAt(x, z);
    // Sink the bottom ~15% of the radius into the sand.
    const y = groundY + (0.35 * squash.y - 0.15) * spec.radius;
    _euler.set(random.spread(0.12), random.range(0, Math.PI * 2), random.spread(0.12));
    geometry.applyMatrix4(_matrix.compose(_pos.set(x, y, z), _quat.setFromEuler(_euler), _scale.set(1, 1, 1)));

    obstacles.push(new Sphere(new Vector3(x, y, z), spec.radius * Math.max(squash.x, squash.z) * 1.1));
    return geometry;
  });

  // --- Corals --------------------------------------------------------------
  const coralGeometries = layout.corals.map((spec) => {
    const [x, z] = toWorld(spec.u + random.spread(0.015), spec.v + random.spread(0.015));
    const groundY = sand.heightAt(x, z);
    const base = new Color(spec.color);
    const geometry = spec.type === 'brain' ? brainCoral(spec, base) : knobCoral(spec, base);
    geometry.applyMatrix4(
      _matrix.compose(
        _pos.set(x, groundY - 0.06 * spec.radius, z),
        _quat.setFromEuler(_euler.set(0, random.range(0, Math.PI * 2), 0)),
        _scale.set(1, 1, 1),
      ),
    );
    obstacles.push(new Sphere(new Vector3(x, groundY + spec.radius * 0.4, z), spec.radius * 1.1));
    return geometry;
  });

  /** Dome with meandering grooves: contour lines of a noise field. */
  function brainCoral(spec, base) {
    const offset = random.range(0, 100);
    const groove = base.clone().multiplyScalar(0.4);
    return sculpt(
      settings.coralDetail,
      (dir, out) => {
        const field = fbm(noise, dir.x * 1.6 + offset, dir.y * 1.6, dir.z * 1.6, 2);
        const ridge = MathUtils.smoothstep(Math.abs(Math.sin(field * 14)), 0, 0.65);
        const lumps = noise(dir.x * 0.9 + offset, dir.y * 0.9, dir.z * 0.9);
        out.copy(dir).multiplyScalar(1 + 0.05 * ridge + 0.08 * lumps);
        out.y *= 0.62;
        if (out.y < -0.08) out.y = -0.08 + (out.y + 0.08) * 0.2;
        out.multiplyScalar(spec.radius);
        return ridge;
      },
      (_p, _nrm, ridge, out) => out.lerpColors(groove, base, 0.35 + 0.65 * ridge),
    );
  }

  /** Cluster of upright fingers, pale at the tips. */
  function knobCoral(spec, base) {
    const tip = base.clone().lerp(new Color('#fff3dc'), 0.45);
    const root = base.clone().multiplyScalar(0.55);
    const fingers = [];
    const count = 7 + Math.floor(random.next() * 5);

    for (let i = 0; i < count; i++) {
      const offset = random.range(0, 100);
      const height = spec.radius * random.range(0.8, 1.6);
      const thickness = spec.radius * random.range(0.16, 0.24);
      const finger = sculpt(
        5,
        (dir, out) => {
          const bump = noise(dir.x * 2 + offset, dir.y * 2, dir.z * 2) * 0.12;
          out.copy(dir).multiplyScalar(1 + bump);
          out.set(out.x * thickness, (out.y * 0.5 + 0.5) * height, out.z * thickness);
          return out.y / height;
        },
        (_p, _nrm, along, out) => out.lerpColors(root, tip, MathUtils.smoothstep(along, 0.2, 1)),
      );
      // Lean each finger away from the cluster center.
      const angle = random.range(0, Math.PI * 2);
      const distance = spec.radius * Math.sqrt(random.next()) * 0.55;
      const lean = (distance / spec.radius) * 0.6 + random.spread(0.1);
      _euler.set(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean);
      finger.applyMatrix4(
        _matrix.compose(
          _pos.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance),
          _quat.setFromEuler(_euler),
          _scale.set(1, 1, 1),
        ),
      );
      fingers.push(finger);
    }

    const merged = mergeGeometries(fingers);
    fingers.forEach((g) => g.dispose());
    return merged;
  }

  const stoneMaterial = (name, roughness, grain) => {
    const grainUniforms = { uGrainAmount: { value: grain }, uGrainFrequency: { value: 9 } };
    return water.extend(
      new MeshStandardMaterial({ name, vertexColors: true, roughness, metalness: 0 }),
      name,
      (shader) => addGrain(shader, grainUniforms),
    );
  };

  const rocks = new Mesh(mergeGeometries(rockGeometries), stoneMaterial('rocks', 0.92, 0.22));
  rocks.name = 'rocks';
  rocks.castShadow = true;
  rocks.receiveShadow = true;

  const corals = new Mesh(mergeGeometries(coralGeometries), stoneMaterial('corals', 0.75, 0.12));
  corals.name = 'corals';
  corals.castShadow = true;
  corals.receiveShadow = true;

  [...rockGeometries, ...coralGeometries].forEach((g) => g.dispose());

  // --- Pebbles ---------------------------------------------------------------
  const pebbleGeometry = sculpt(
    2,
    (dir, out) => {
      out.copy(dir).multiplyScalar(1 + noise(dir.x * 1.5, dir.y * 1.5, dir.z * 1.5) * 0.2);
    },
    (_p, _nrm, _extra, out) => out.setRGB(1, 1, 1),
  );
  const pebbleColors = settings.pebbleColors.map((hex) => new Color(hex));
  const pebbles = new InstancedMesh(
    pebbleGeometry,
    water.extend(new MeshStandardMaterial({ name: 'pebbles', vertexColors: true, roughness: 0.8 }), 'pebbles'),
    layout.pebbles.count,
  );
  pebbles.name = 'pebbles';
  pebbles.receiveShadow = true;

  const rockSpheres = obstacles.slice(0, layout.rocks.length);
  const margin = 0.25;
  const halfX = innerSize.x / 2 - margin;
  const halfZ = innerSize.z / 2 - margin;
  let placed = 0;
  for (let attempt = 0; placed < layout.pebbles.count && attempt < layout.pebbles.count * 20; attempt++) {
    let x;
    let z;
    if (random.next() < layout.pebbles.nearRocks) {
      // Scatter in a ring around a rock's footprint.
      const rock = random.pick(rockSpheres);
      const angle = random.range(0, Math.PI * 2);
      const distance = rock.radius * random.range(0.85, 1.5);
      x = rock.center.x + Math.cos(angle) * distance;
      z = rock.center.z + Math.sin(angle) * distance;
    } else {
      x = random.spread(halfX);
      z = random.spread(halfZ);
    }
    if (Math.abs(x) > halfX || Math.abs(z) > halfZ) continue;
    if (obstacles.some((o) => Math.hypot(x - o.center.x, z - o.center.z) < o.radius * 0.8)) continue;

    const size = random.range(0.07, 0.18);
    _matrix.compose(
      _pos.set(x, sand.heightAt(x, z) - size * 0.15, z),
      _quat.setFromEuler(_euler.set(random.spread(0.3), random.range(0, Math.PI * 2), random.spread(0.3))),
      _scale.set(size * random.range(0.9, 1.4), size * random.range(0.5, 0.7), size),
    );
    pebbles.setMatrixAt(placed, _matrix);
    pebbles.setColorAt(placed, _color.copy(random.pick(pebbleColors)).multiplyScalar(random.range(0.85, 1.1)));
    placed++;
  }
  pebbles.count = placed;
  pebbles.computeBoundingSphere();

  const group = new Group();
  group.name = 'hardscape';
  group.add(rocks, corals, pebbles);

  return { group, obstacles };
}
