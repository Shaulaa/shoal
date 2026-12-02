import { Color, DoubleSide, MeshStandardMaterial, Vector3, Vector4 } from 'three';

import patternGlsl from '../shaders/fish-pattern.glsl?raw';
import swimGlsl from '../shaders/fish-swim.glsl?raw';
import { PATTERN_IDS } from './species.js';

/**
 * Lit fish material: MeshStandardMaterial + swim deformation (vertex) +
 * procedural pattern (fragment), hooked into the tank's water fog.
 * Every species shares one compiled program; only uniform values differ.
 *
 * @param {{
 *   species: import('./species.js').Species,
 *   model: ReturnType<typeof import('./geometry.js').createFishGeometry>,
 *   water: ReturnType<typeof import('../tank/water.js').createWater>,
 * }} deps
 */
export function createFishMaterial({ species, model, water }) {
  const uniforms = {
    uWagAmplitude: { value: 0 },
    uWaveNumber: { value: 0 },
    uStiffness: { value: 0 },
    uPectoralFlap: { value: 0 },

    uFishBack: { value: new Color() },
    uFishBelly: { value: new Color() },
    uFishAccent: { value: new Color() },
    uFishAccent2: { value: new Color() },
    uFishFin: { value: new Color() },
    uFishFinTip: { value: new Color() },
    uFishIris: { value: new Color() },
    uFishPattern: { value: 0 },
    uFishPatternParams: { value: new Vector4() },
    uFishEye: { value: new Vector3(model.eye.z, model.eye.y, model.eye.radius) },
    uFishHalfHeight: { value: model.halfHeight },
    uFishTailSpread: { value: species.shape.tail.spread },
    uFishGlow: { value: 0 },
    uFishFinGlow: { value: 0 },
  };

  const material = water.extend(
    new MeshStandardMaterial({ name: `fish-${species.id}`, side: DoubleSide, metalness: 0 }),
    'fish', // same key for all species → one shared program
    (shader) => {
      Object.assign(shader.uniforms, uniforms);

      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${swimGlsl}\nvoid main() {`)
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          float fishS = fishAlong( position );
          objectNormal = fishBendNormal( objectNormal, fishS );`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed = fishSwimPosition( transformed, fishS );
          vFishLocal = position;
          vFishPart = aPart;
          vFishVariant = aVariant;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${patternGlsl}\nvoid main() {`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 fishAlbedo;
          vec3 fishEmissive;
          float fishEye;
          fishSurface( fishAlbedo, fishEmissive, fishEye );
          diffuseColor.rgb = fishAlbedo;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.08, fishEye );',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += fishEmissive;
          // The followed fish gets a soft rim light so it stands out in its school.
          if ( vFishVariant.w > 0.5 ) {
            float fishRim = 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
            totalEmissiveRadiance += vec3( 0.55, 0.9, 1.0 ) * pow( fishRim, 2.5 );
          }`,
        );
    },
  );

  /** Re-reads species.look / species.swim (debug panel edits them live). */
  function applySettings() {
    const { look, swim } = species;
    material.roughness = look.roughness;

    uniforms.uWagAmplitude.value = swim.amplitude;
    uniforms.uWaveNumber.value = swim.waveNumber;
    uniforms.uStiffness.value = swim.stiffness;
    uniforms.uPectoralFlap.value = swim.pectoralFlap;

    uniforms.uFishBack.value.set(look.back);
    uniforms.uFishBelly.value.set(look.belly);
    uniforms.uFishAccent.value.set(look.accent);
    uniforms.uFishAccent2.value.set(look.accent2);
    uniforms.uFishFin.value.set(look.fin);
    uniforms.uFishFinTip.value.set(look.finTip);
    uniforms.uFishIris.value.set(look.iris);
    uniforms.uFishPattern.value = PATTERN_IDS[look.pattern];
    uniforms.uFishPatternParams.value.fromArray(look.patternParams);
    uniforms.uFishGlow.value = look.glow;
    uniforms.uFishFinGlow.value = look.finGlow;
  }

  applySettings();
  return {
    material,
    applySettings,
    /**
     * Some species glow at night: their emissive pattern brightens as night
     * falls. Fins only look translucent because the lamp shines through them,
     * so that fades with the light.
     */
    setNight(night) {
      uniforms.uFishGlow.value = species.look.glow + night * (species.look.nightGlow ?? 0);
      uniforms.uFishFinGlow.value = species.look.finGlow * (1 - 0.8 * night);
    },
  };
}
