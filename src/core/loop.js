import { Timer } from 'three';

/**
 * Longest step handed to updaters, in seconds. A long hitch (GC pause, slow
 * frame on a phone) must not teleport fish through walls once boids exist.
 */
const MAX_DELTA = 1 / 20;

/**
 * Animation loop with three hook phases per frame:
 *   frameStart → update(dt, elapsed) → render → frameEnd
 *
 * frameStart/frameEnd exist so profiling (stats.js) can bracket the whole
 * frame's CPU time without caring about the order other updaters were added.
 *
 * @param {{ renderer: import('three').WebGLRenderer, scene: import('three').Scene, camera: import('three').Camera }} deps
 */
export function createLoop({ renderer, scene, camera }) {
  const timer = new Timer();
  // Page Visibility API: no giant delta after coming back to the tab.
  timer.connect(document);

  /** @type {Record<'frameStart' | 'update' | 'frameEnd', Set<Function>>} */
  const hooks = {
    frameStart: new Set(),
    update: new Set(),
    frameEnd: new Set(),
  };

  function frame(timestamp) {
    timer.update(timestamp);
    const dt = Math.min(timer.getDelta(), MAX_DELTA);
    const elapsed = timer.getElapsed();

    for (const fn of hooks.frameStart) fn();
    for (const fn of hooks.update) fn(dt, elapsed);
    renderer.render(scene, camera);
    for (const fn of hooks.frameEnd) fn();
  }

  return {
    /**
     * @param {'frameStart' | 'update' | 'frameEnd'} phase
     * @param {Function} fn
     * @returns {() => void} unsubscribe
     */
    on(phase, fn) {
      const set = hooks[phase];
      if (!set) throw new Error(`Unknown loop phase "${phase}"`);
      set.add(fn);
      return () => set.delete(fn);
    },
    start() {
      renderer.setAnimationLoop(frame);
    },
    stop() {
      renderer.setAnimationLoop(null);
    },
  };
}
