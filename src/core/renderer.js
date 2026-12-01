import { NeutralToneMapping, PCFShadowMap, WebGLRenderer } from 'three';

/**
 * Creates the WebGL renderer. Throws if WebGL isn't available; the caller
 * shows a fallback message in that case.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {{ exposure: number, shadows: boolean }} options
 */
export function createRenderer(canvas, { exposure, shadows }) {
  const deviceRatio = window.devicePixelRatio || 1;

  const renderer = new WebGLRenderer({
    canvas,
    // MSAA on dense (>= 2x) screens costs a lot of fill rate for little visible gain.
    antialias: deviceRatio < 2,
    powerPreference: 'high-performance',
  });

  // Neutral keeps authored colors (the water tint especially) close to what config says.
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = exposure;

  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = PCFShadowMap;
  // Only static objects cast shadows, so the map is rendered on demand
  // (renderer.shadowMap.needsUpdate = true) instead of every frame.
  renderer.shadowMap.autoUpdate = false;

  return renderer;
}

/**
 * Matches the drawing buffer to the canvas' CSS size, capped by maxPixelRatio.
 *
 * @param {WebGLRenderer} renderer
 * @param {{ width: number, height: number, maxPixelRatio: number }} viewport
 */
export function applyViewportSize(renderer, { width, height, maxPixelRatio }) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  // false: CSS owns the canvas size, we only resize the drawing buffer.
  renderer.setSize(width, height, false);
}
