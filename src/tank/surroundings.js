import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial } from 'three';

import backdropFrag from '../shaders/backdrop.frag?raw';
import noiseGlsl from '../shaders/noise.glsl?raw';
import worldVert from '../shaders/world.vert?raw';

/**
 * What the tank sits in: a dark cabinet below and a backlit gradient film on
 * the back glass, which gives the water its depth when seen from the front.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   settings: typeof import('../config.js').config.surroundings,
 * }} deps
 */
export function createSurroundings({ bounds, settings }) {
  const { size } = bounds;

  const backdropUniforms = {
    uBackdropTop: { value: new Color() },
    uBackdropBottom: { value: new Color() },
  };
  const backdrop = new Mesh(
    new PlaneGeometry(size.x, size.y),
    new ShaderMaterial({
      name: 'backdrop',
      uniforms: backdropUniforms,
      vertexShader: worldVert,
      fragmentShader: `${noiseGlsl}\n${backdropFrag}`,
    }),
  );
  backdrop.name = 'backdrop';
  // Just behind the back glass, facing into the tank.
  backdrop.position.set(0, size.y / 2, -size.z / 2 - 0.02);

  const cabinetHeight = 9;
  const overhang = 0.25;
  const cabinet = new Mesh(
    new BoxGeometry(size.x + overhang * 2, cabinetHeight, size.z + overhang * 2),
    new MeshStandardMaterial({ name: 'cabinet', roughness: 0.6, metalness: 0 }),
  );
  cabinet.name = 'cabinet';
  cabinet.position.set(0, -cabinetHeight / 2 - 0.001, 0);
  cabinet.receiveShadow = true;

  const group = new Group();
  group.name = 'surroundings';
  group.add(backdrop, cabinet);

  function applySettings() {
    backdropUniforms.uBackdropTop.value.set(settings.backdropTop);
    backdropUniforms.uBackdropBottom.value.set(settings.backdropBottom);
    cabinet.material.color.set(settings.cabinetColor);
  }

  applySettings();
  return { group, backdropUniforms, applySettings };
}
