import grainGlsl from '../shaders/grain.glsl?raw';

/**
 * Adds fine albedo grain (sand, stone) to a water-extended standard material.
 * Use it as water.extend's `customize` step: it relies on snoise and
 * vWaterWorldPos, which that step has already declared above main().
 *
 * @param {import('three').WebGLProgramParametersWithUniforms} shader
 * @param {{ uGrainAmount: { value: number }, uGrainFrequency: { value: number } }} grainUniforms
 */
export function addGrain(shader, grainUniforms) {
  Object.assign(shader.uniforms, grainUniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${grainGlsl}\nvoid main() {`)
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 + surfaceGrain( vWaterWorldPos );',
    );
}
