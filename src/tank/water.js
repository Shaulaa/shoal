import { BackSide, BoxGeometry, Color, Mesh, PlaneGeometry, ShaderChunk, ShaderMaterial, Vector3 } from 'three';

import { CAUSTIC_CELLS_PER_TILE, createCausticsMap } from '../fx/caustics.js';
import { createRipples } from '../fx/ripples.js';
import causticsGlsl from '../shaders/caustics.glsl?raw';
import noiseGlsl from '../shaders/noise.glsl?raw';
import rippleGlsl from '../shaders/ripple.glsl?raw';
import roomGlsl from '../shaders/room.glsl?raw';
import volumeFrag from '../shaders/water-volume.frag?raw';
import surfaceFrag from '../shaders/water-surface.frag?raw';
import waterGlsl from '../shaders/water.glsl?raw';
import worldVert from '../shaders/world.vert?raw';

/** Draw order for see-through layers, far to near (opaque objects draw first anyway). */
export const RENDER_ORDER = {
  glassBack: 1,
  waterVolume: 2,
  waterSurface: 3,
  glassFront: 4,
};

// The lamp is the scene's only directional light. Caustics multiply its light
// right after three computes it, so shadows and N·L apply to them for free.
const LAMP_HOOK = 'getDirectionalLightInfo( directionalLight, directLight );';
if (!ShaderChunk.lights_fragment_begin.includes(LAMP_HOOK)) {
  throw new Error('Shoal: three.js lights chunk changed; update the caustics hook in tank/water.js.');
}
const LIGHTS_WITH_CAUSTICS = ShaderChunk.lights_fragment_begin.replace(
  LAMP_HOOK,
  `${LAMP_HOOK}\n\t\tdirectLight.color *= waterCaustics;`,
);

// World position after skinning/instancing, for the fragment-side water fog.
const WORLD_POSITION_VERTEX = /* glsl */ `
	vec4 waterWorldPosition = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		waterWorldPosition = instanceMatrix * waterWorldPosition;
	#endif
	vWaterWorldPos = ( modelMatrix * waterWorldPosition ).xyz;
`;

/**
 * Water fog, the water body and its surface.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   settings: typeof import('../config.js').config.water,
 *   room: ReturnType<typeof import('./room.js').createRoom>,
 * }} deps
 */
export function createWater({ bounds, settings, room }) {
  const caustics = createCausticsMap({ size: settings.causticResolution });

  // Shared by reference with every material that sits in (or is seen through) the water.
  const uniforms = {
    uTime: { value: 0 },
    uWaterMin: { value: bounds.inner.min.clone() },
    uWaterMax: { value: bounds.inner.max.clone() },
    uWaterColor: { value: new Color() },
    uWaterDensity: { value: 0 },
    uSurfaceY: { value: bounds.surfaceY },
    uDepthDarkening: { value: 0 },
    uCausticMap: { value: caustics.texture },
    uCausticStrength: { value: 0 },
    uCausticTile: { value: 1 },
    uLightDir: { value: new Vector3(0, 1, 0) },
  };

  /**
   * Hooks a built-in lit material (MeshStandardMaterial etc.) into the water
   * fog. `customize` may make further edits to the same shader.
   *
   * @template {import('three').Material} M
   * @param {M} material
   * @param {string} key unique per variant: three caches compiled programs by this key
   * @param {(shader: import('three').WebGLProgramParametersWithUniforms) => void} [customize]
   * @returns {M}
   */
  function extend(material, key, customize) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorldPos;')
        .replace('#include <fog_vertex>', `#include <fog_vertex>\n${WORLD_POSITION_VERTEX}`);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vWaterWorldPos;\n${noiseGlsl}\n${waterGlsl}\n${causticsGlsl}`,
        )
        .replace(
          '#include <lights_fragment_begin>',
          `float waterCaustics = causticLight( vWaterWorldPos );\n${LIGHTS_WITH_CAUSTICS}`,
        )
        // Before tone mapping, so haze and lighting share one color space.
        .replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\ngl_FragColor.rgb = applyWater( gl_FragColor.rgb, vWaterWorldPos );',
        );
      customize?.(shader);
    };
    material.customProgramCacheKey = () => `shoal-water-${key}`;
    return material;
  }

  const { innerSize, inner, surfaceY } = bounds;
  const innerCenter = inner.getCenter(bounds.center.clone());

  const volume = new Mesh(
    new BoxGeometry(innerSize.x, innerSize.y, innerSize.z),
    new ShaderMaterial({
      name: 'water-volume',
      uniforms,
      vertexShader: worldVert,
      fragmentShader: `${noiseGlsl}\n${waterGlsl}\n${volumeFrag}`,
      side: BackSide,
      transparent: true,
      depthWrite: false,
    }),
  );
  volume.name = 'water-volume';
  volume.position.copy(innerCenter);
  volume.renderOrder = RENDER_ORDER.waterVolume;

  // Rings where food lands on the water.
  const surfaceRipples = createRipples(uniforms.uTime);
  const surfaceUniforms = {
    ...uniforms,
    ...room.uniforms,
    ...surfaceRipples.uniforms,
    uRippleStrength: { value: 0 },
  };
  const surface = new Mesh(
    new PlaneGeometry(innerSize.x, innerSize.z).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      name: 'water-surface',
      uniforms: surfaceUniforms,
      vertexShader: worldVert,
      fragmentShader: `${noiseGlsl}\n${waterGlsl}\n${roomGlsl}\n${rippleGlsl}\n${surfaceFrag}`,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    }),
  );
  surface.name = 'water-surface';
  surface.position.set(innerCenter.x, surfaceY, innerCenter.z);
  surface.renderOrder = RENDER_ORDER.waterSurface;

  function applySettings() {
    uniforms.uWaterColor.value.set(settings.color);
    uniforms.uWaterDensity.value = settings.density;
    uniforms.uDepthDarkening.value = settings.depthDarkening;
    uniforms.uCausticStrength.value = settings.causticStrength;
    uniforms.uCausticTile.value = CAUSTIC_CELLS_PER_TILE / settings.causticScale;
    surfaceUniforms.uRippleStrength.value = settings.rippleStrength;
  }

  applySettings();

  return {
    uniforms,
    extend,
    surfaceRipples,
    meshes: [volume, surface],
    applySettings,
    /** @param {number} elapsed seconds */
    update(elapsed) {
      uniforms.uTime.value = elapsed;
    },

    /** Redraws this frame's caustic pattern. Call before rendering the scene. */
    renderCaustics(renderer) {
      caustics.render(renderer, uniforms.uTime.value * settings.causticSpeed);
    },
  };
}
