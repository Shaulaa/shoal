import {
  BackSide,
  BoxGeometry,
  Color,
  FrontSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { createRipples } from '../fx/ripples.js';
import glassFrag from '../shaders/glass.frag?raw';
import rippleGlsl from '../shaders/ripple.glsl?raw';
import roomGlsl from '../shaders/room.glsl?raw';
import worldVert from '../shaders/world.vert?raw';
import { RENDER_ORDER } from './water.js';

/**
 * Rimless glass tank: four walls with Fresnel reflections, green-tinted glass
 * edges and black silicone seams in the corners.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   settings: typeof import('../config.js').config.glass,
 *   room: ReturnType<typeof import('./room.js').createRoom>,
 *   water: ReturnType<typeof import('./water.js').createWater>,
 * }} deps
 */
export function createGlass({ bounds, settings, room, water }) {
  const { size, center, floorY } = bounds;
  const thickness = floorY; // walls and floor share one glass thickness
  const halfW = size.x / 2;
  const halfD = size.z / 2;

  // Wall planes on the outer faces, normals pointing out of the tank.
  const walls = mergeGeometries([
    new PlaneGeometry(size.x, size.y).translate(0, 0, halfD), // front
    new PlaneGeometry(size.x, size.y).rotateY(Math.PI).translate(0, 0, -halfD), // back
    new PlaneGeometry(size.z, size.y).rotateY(Math.PI / 2).translate(halfW, 0, 0), // right
    new PlaneGeometry(size.z, size.y).rotateY(-Math.PI / 2).translate(-halfW, 0, 0), // left
  ]);

  // Rings where a visitor knocks.
  const ripples = createRipples(water.uniforms.uTime);
  const uniforms = {
    ...room.uniforms,
    ...ripples.uniforms,
    uTime: water.uniforms.uTime,
    uGlassTint: { value: new Color() },
    uGlassOpacity: { value: 0 },
  };

  // A box is convex: drawing its far walls before its near walls keeps the
  // transparent layers in the right order from any camera angle.
  const makeWalls = (side, renderOrder, name) => {
    const mesh = new Mesh(
      walls,
      new ShaderMaterial({
        name,
        uniforms: { ...uniforms, uRoomReflection: { value: side === FrontSide ? 1 : 0 } },
        vertexShader: worldVert,
        fragmentShader: `${roomGlsl}\n${rippleGlsl}\n${glassFrag}`,
        side,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
      }),
    );
    mesh.name = name;
    mesh.position.copy(center);
    mesh.renderOrder = renderOrder;
    return mesh;
  };

  // Glass seen edge-on: the top edges of the walls and the floor pane's rim.
  // (Built in tank space: the tank is centered on x/z = 0.)
  const edgeHeight = 0.02;
  const topY = size.y - edgeHeight / 2;
  const edges = new Mesh(
    mergeGeometries([
      new BoxGeometry(size.x, edgeHeight, thickness).translate(0, topY, halfD - thickness / 2),
      new BoxGeometry(size.x, edgeHeight, thickness).translate(0, topY, -halfD + thickness / 2),
      new BoxGeometry(thickness, edgeHeight, size.z).translate(halfW - thickness / 2, topY, 0),
      new BoxGeometry(thickness, edgeHeight, size.z).translate(-halfW + thickness / 2, topY, 0),
      new BoxGeometry(size.x, thickness, size.z).translate(0, thickness / 2, 0),
    ]),
    new MeshStandardMaterial({ name: 'glass-edges', roughness: 0.15, metalness: 0, transparent: true }),
  );
  edges.name = 'glass-edges';

  // Silicone beads along the inside of each vertical corner.
  const bead = 0.045;
  const seamHeight = size.y - thickness;
  const seamGeometries = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      seamGeometries.push(
        new BoxGeometry(bead, seamHeight, bead).translate(
          sx * (halfW - thickness - bead / 2),
          thickness + seamHeight / 2,
          sz * (halfD - thickness - bead / 2),
        ),
      );
    }
  }
  const seams = new Mesh(
    mergeGeometries(seamGeometries),
    water.extend(new MeshStandardMaterial({ name: 'silicone', color: '#0b0d0e', roughness: 0.45 }), 'silicone'),
  );
  seams.name = 'silicone';

  const group = new Group();
  group.name = 'glass';
  group.add(
    makeWalls(BackSide, RENDER_ORDER.glassBack, 'glass-back'),
    makeWalls(FrontSide, RENDER_ORDER.glassFront, 'glass-front'),
    edges,
    seams,
  );

  function applySettings() {
    uniforms.uGlassTint.value.set(settings.tint);
    uniforms.uGlassOpacity.value = settings.opacity;
    edges.material.color.set(settings.edgeColor);
    edges.material.opacity = settings.edgeOpacity;
  }

  applySettings();
  return { group, ripples, uniforms, applySettings };
}
