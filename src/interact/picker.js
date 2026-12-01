import { MathUtils, Ray, Vector3 } from 'three';

/** How far inside the glass food lands when the strip above the waterline is tapped. */
const FEED_INSET = 0.35;

const _fish = new Vector3();
const _point = new Vector3();
const _ndc = new Vector3();
const _ray = new Ray();

/**
 * @typedef {{ type: 'fish', index: number }
 *   | { type: 'surface', point: Vector3 }
 *   | { type: 'glass', point: Vector3, normal: Vector3 }
 *   | { type: 'none' }} Pick
 */

/**
 * Works out what a tap at canvas pixel (x, y) is aimed at.
 *
 * Fish are picked in screen space with some slack (more for fingers than for
 * a mouse), because small fish are hard targets. Otherwise the view ray's
 * entry into the tank decides: through the open top (or the strip of glass
 * above the waterline) it's the water surface, through a wall below the
 * waterline it's a knock on the glass.
 *
 * @param {{
 *   camera: import('three').PerspectiveCamera,
 *   canvas: HTMLCanvasElement,
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   fish: ReturnType<typeof import('../fish/index.js').createFish>,
 *   settings: typeof import('../config.js').config.interact,
 * }} deps
 */
export function createPicker({ camera, canvas, bounds, fish, settings }) {
  const { outer, inner, surfaceY } = bounds;

  /**
   * Best fish under the tap: `index` -1 if none within the slack radius;
   * `score` is 0 for a direct hit, else the pixel distance outside the body.
   */
  function pickFish(x, y, pointerType) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const tanHalf = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const slack = pointerType === 'mouse' ? settings.fishPickRadius.mouse : settings.fishPickRadius.touch;
    const { position, size } = fish.state;

    let best = -1;
    let bestScore = Infinity;
    let bestDepth = Infinity;
    for (const school of fish.schools) {
      for (let i = school.offset; i < school.offset + school.mesh.count; i++) {
        _fish.fromArray(position, i * 3);
        const depth = _fish.distanceTo(camera.position);
        _ndc.copy(_fish).project(camera);
        if (_ndc.z > 1 || _ndc.z < -1) continue; // behind the camera or clipped
        const sx = (_ndc.x + 1) * 0.5 * width;
        const sy = (1 - _ndc.y) * 0.5 * height;
        // Projected half-length of the fish, in pixels.
        const radius = (size[i] * 0.5) / (depth * tanHalf) * (height / 2);
        const score = Math.max(0, Math.hypot(sx - x, sy - y) - radius * 0.8);
        if (score > slack) continue;
        // Direct hits beat near misses; among equals, the fish in front wins.
        if (score < bestScore - 1e-6 || (score - bestScore < 1e-6 && depth < bestDepth)) {
          best = i;
          bestScore = score;
          bestDepth = depth;
        }
      }
    }
    return { index: best, score: bestScore };
  }

  /**
   * Priority: a direct hit on a fish, then the water surface, then a near
   * miss on a fish (slack helps with small fish behind the glass), then glass.
   * So near misses never steal a feeding tap from fish swimming under it.
   *
   * @param {number} x
   * @param {number} y
   * @param {string} pointerType
   * @param {{ exact?: boolean }} [options] exact: only direct hits count as fish
   *   (while following, fish are large on screen and slack would make it hard
   *   to tap the water and go back)
   * @returns {Pick}
   */
  function pick(x, y, pointerType, { exact = false } = {}) {
    const fishHit = pickFish(x, y, pointerType);
    if (fishHit.index >= 0 && fishHit.score === 0) return { type: 'fish', index: fishHit.index };

    const tank = pickTank(x, y);
    if (tank.type === 'surface') return tank;
    if (fishHit.index >= 0 && !exact) return { type: 'fish', index: fishHit.index };
    return tank;
  }

  /** What the view ray hits on the tank itself: surface, glass or nothing. @returns {Pick} */
  function pickTank(x, y) {
    _ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1, 0.5);
    _ray.origin.copy(camera.position);
    _ray.direction.copy(_ndc.unproject(camera)).sub(camera.position).normalize();

    if (!_ray.intersectBox(outer, _point)) return { type: 'none' };

    const eps = 1e-3;
    if (_point.y > outer.max.y - eps) {
      // In through the open top: carry on down to the water surface.
      if (_ray.direction.y >= 0) return { type: 'none' };
      const t = (surfaceY - _ray.origin.y) / _ray.direction.y;
      const point = _ray.at(t, new Vector3());
      point.x = MathUtils.clamp(point.x, inner.min.x, inner.max.x);
      point.z = MathUtils.clamp(point.z, inner.min.z, inner.max.z);
      return { type: 'surface', point };
    }

    const normal = new Vector3();
    if (_point.x > outer.max.x - eps) normal.set(1, 0, 0);
    else if (_point.x < outer.min.x + eps) normal.set(-1, 0, 0);
    else if (_point.z > outer.max.z - eps) normal.set(0, 0, 1);
    else if (_point.z < outer.min.z + eps) normal.set(0, 0, -1);
    else return { type: 'none' }; // bottom: not reachable from the allowed camera positions

    // The strip of glass above the waterline reads as "the top of the tank":
    // tapping it drops food just behind it, which keeps feeding easy on small screens.
    if (_point.y > surfaceY) {
      const point = new Vector3(
        MathUtils.clamp(_point.x - normal.x * FEED_INSET, inner.min.x, inner.max.x),
        surfaceY,
        MathUtils.clamp(_point.z - normal.z * FEED_INSET, inner.min.z, inner.max.z),
      );
      return { type: 'surface', point };
    }
    return { type: 'glass', point: _point.clone(), normal };
  }

  return { pick };
}
