import { Vector3 } from 'three';

const _ndc = new Vector3();
const _position = new Vector3();

/** Seconds between searches for a new fish to point at while there's none. */
const SEARCH_INTERVAL = 0.3;

/**
 * Where the first-visit tips point: a spot on the water surface (feed), a
 * spot on the front glass (knock) and a fish that's comfortably on screen
 * (follow). Each target writes a world position into `out` and returns a
 * world-space radius to ring (0 = just a point), or -1 when there's nothing
 * to point at.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   tank: ReturnType<typeof import('../tank/index.js').createTank>,
 *   fish: ReturnType<typeof import('../fish/index.js').createFish>,
 *   camera: import('three').PerspectiveCamera,
 * }} deps
 */
export function createHintTargets({ bounds, tank, fish, camera }) {
  const { inner, outer, innerSize, center, surfaceY } = bounds;

  // Feed: on the surface, a little behind the front glass and right of center
  // (inside the narrower portrait framing too).
  const surfacePoint = new Vector3(center.x + innerSize.x * 0.08, surfaceY, inner.max.z - innerSize.z * 0.3);

  // Knock: low on the front glass, left of center, where few fish swim.
  const glassX = center.x - innerSize.x * 0.22;
  const sandFront = tank.heightAt(glassX, inner.max.z);
  const glassPoint = new Vector3(glassX, sandFront + (surfaceY - sandFront) * 0.3, outer.max.z);

  let fishIndex = -1;
  let searchClock = 0;

  /** Fish on screen away from the edges (and the UI along them), in front of the camera. */
  function comfortablyVisible(index) {
    _ndc.fromArray(fish.state.position, index * 3).project(camera);
    return _ndc.z < 1 && Math.abs(_ndc.x) < 0.7 && _ndc.y > -0.5 && _ndc.y < 0.45;
  }

  /** The visible fish that looks biggest from the camera. */
  function findFish() {
    let best = -1;
    let bestScore = 0;
    for (const school of fish.schools) {
      for (let i = school.offset; i < school.offset + school.count; i++) {
        if (!comfortablyVisible(i)) continue;
        const distance = _position.fromArray(fish.state.position, i * 3).distanceTo(camera.position);
        const score = fish.state.size[i] / distance;
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
    }
    return best;
  }

  return {
    feed(out) {
      out.copy(surfacePoint);
      return 0;
    },

    knock(out) {
      out.copy(glassPoint);
      return 0;
    },

    /** @param {Vector3} out @param {number} dt seconds */
    follow(out, dt) {
      if (fishIndex >= 0 && !(fish.isActive(fishIndex) && comfortablyVisible(fishIndex))) fishIndex = -1;
      if (fishIndex < 0) {
        searchClock -= dt;
        if (searchClock > 0) return -1;
        searchClock = SEARCH_INTERVAL;
        fishIndex = findFish();
        if (fishIndex < 0) return -1;
      }
      fish.positionOf(fishIndex, out);
      return fish.state.size[fishIndex] * 0.5;
    },
  };
}
