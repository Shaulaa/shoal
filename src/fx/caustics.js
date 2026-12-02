import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
} from 'three';

import fragmentShader from '../shaders/caustics-map.frag?raw';

/** Voronoi cells across one tile of the pattern (layer A; must match caustics-map.frag). */
export const CAUSTIC_CELLS_PER_TILE = 6;

const VERTEX = /* glsl */ `
	varying vec2 vUv;
	void main() {
		vUv = uv;
		gl_Position = vec4( position.xy, 0.0, 1.0 );
	}
`;

/**
 * The caustic pattern as a small, tileable, mipmapped texture, redrawn every
 * frame. Computing it per pixel of every lit surface (fish included, overlaps
 * and all) cost ~7 ms of GPU at 1080p; drawing one 512² tile costs a
 * fraction of that, and the mips give soft, shimmer-free caustics at depth.
 *
 * @param {{ size: number }} options
 */
export function createCausticsMap({ size }) {
  const target = new WebGLRenderTarget(size, size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
  });
  target.texture.name = 'caustics';

  const uniforms = { uTime: { value: 0 } };
  const quad = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({ name: 'caustics-map', uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false }),
  );
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    texture: target.texture,

    /**
     * @param {import('three').WebGLRenderer} renderer
     * @param {number} time pattern time (seconds × speed)
     */
    render(renderer, time) {
      uniforms.uTime.value = time;
      const previous = renderer.getRenderTarget();
      // The tank's shadow map is static and redrawn only when flagged; this pass
      // must not consume that flag, or the main scene would never get its shadows.
      const shadowsPending = renderer.shadowMap.needsUpdate;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
      renderer.shadowMap.needsUpdate = shadowsPending;
    },
  };
}
