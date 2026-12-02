import { Vector3 } from 'three';

import { createSounds } from '../audio/sounds.js';
import { createFishCard } from '../ui/fish-card.js';
import { createPicker } from './picker.js';
import { listenForTaps } from './tap.js';

const UP = new Vector3(0, 1, 0);

/**
 * The three things a visitor can do, identically with mouse and touch:
 *  - tap the water surface → drop food
 *  - tap the glass → knock: ripple, "tok", nearby fish bolt and calm down
 *  - tap a fish → follow it with the camera and show its card;
 *    tapping anything else (or the card's ×, or Esc) goes back to the tank
 *
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   cameraRig: ReturnType<typeof import('../core/camera.js').createCameraRig>,
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   tank: ReturnType<typeof import('../tank/index.js').createTank>,
 *   fish: ReturnType<typeof import('../fish/index.js').createFish>,
 *   config: typeof import('../config.js').config,
 * }} deps
 */
export function createInteractions({ canvas, cameraRig, bounds, tank, fish, config }) {
  const settings = config.interact;
  const picker = createPicker({ camera: cameraRig.camera, canvas, bounds, fish, settings });
  const sounds = createSounds(config.audio);
  const card = createFishCard({ onClose: () => stopFollowing() });
  let followed = -1;
  /** @type {Set<(action: 'feed' | 'knock' | 'follow') => void>} */
  const actionListeners = new Set();
  const report = (action) => actionListeners.forEach((listener) => listener(action));

  function startFollowing(index) {
    if (followed >= 0) fish.highlight(followed, false);
    followed = index;
    fish.highlight(index, true);
    const info = fish.describe(index);
    card.show(info);
    const distance = Math.max(settings.followMinDistance, info.size * settings.followDistance);
    cameraRig.follow((out) => fish.positionOf(index, out), distance, {
      duration: settings.transition,
      smoothing: settings.followSmoothing,
    });
  }

  function stopFollowing() {
    if (followed < 0) return;
    fish.highlight(followed, false);
    followed = -1;
    card.hide();
    cameraRig.unfollow(settings.transition);
  }

  function feed(point) {
    fish.food.drop(point.x, point.z);
    tank.ripples.surface.add(point, UP);
    sounds.plop();
  }

  function knock(point, normal) {
    tank.ripples.glass.add(point, normal);
    fish.startle(point);
    sounds.knock();
  }

  /** New fish splashing in through the surface (from the species panel). */
  function splashIn(points) {
    if (points.length === 0) return;
    // Ripples keep only the last few; the most recent entries are the ones visible anyway.
    for (const point of points.slice(-4)) tank.ripples.surface.add(point, UP);
    sounds.plop();
  }

  /** Fish taken out of the tank: stop following one of them. */
  function forget(indices) {
    if (indices.includes(followed)) stopFollowing();
  }

  const stopTaps = listenForTaps(canvas, settings, ({ x, y, pointerType }) => {
    const hit = picker.pick(x, y, pointerType, { exact: followed >= 0 });

    if (followed >= 0) {
      // While following: another fish switches, anything else goes back to the tank.
      if (hit.type === 'fish') {
        if (hit.index !== followed) startFollowing(hit.index);
      } else {
        stopFollowing();
      }
      return;
    }

    if (hit.type === 'fish') {
      startFollowing(hit.index);
      report('follow');
    } else if (hit.type === 'surface') {
      feed(hit.point);
      report('feed');
    } else if (hit.type === 'glass') {
      knock(hit.point, hit.normal);
      report('knock');
    }
  });

  // Desktop affordance: a pointer cursor over anything tappable.
  let hoverQueued = false;
  let hoverX = 0;
  let hoverY = 0;
  const onPointerMove = (event) => {
    if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
    const rect = canvas.getBoundingClientRect();
    hoverX = event.clientX - rect.left;
    hoverY = event.clientY - rect.top;
    if (hoverQueued) return;
    hoverQueued = true;
    requestAnimationFrame(() => {
      hoverQueued = false;
      const hit = picker.pick(hoverX, hoverY, 'mouse', { exact: followed >= 0 });
      canvas.style.cursor = hit.type === 'none' ? '' : 'pointer';
    });
  };
  canvas.addEventListener('pointermove', onPointerMove);

  const onKey = (event) => {
    if (event.key === 'Escape') stopFollowing();
  };
  window.addEventListener('keydown', onKey);

  // The card's mood line (hungry, stalking…) follows the fish as it changes.
  let moodClock = 0;

  return {
    /** What a tap at canvas pixel (x, y) would hit (also handy from the debug console). */
    pick: picker.pick,
    feed,
    knock,
    splashIn,
    forget,
    follow: startFollowing,
    unfollow: stopFollowing,

    /** Whether the camera is following a fish. */
    get following() {
      return followed >= 0;
    },

    /**
     * Calls `listener(action)` when the visitor feeds, knocks or starts following
     * a fish by tapping (not for the programmatic calls above).
     *
     * @returns {() => void} unsubscribe
     */
    onAction(listener) {
      actionListeners.add(listener);
      return () => actionListeners.delete(listener);
    },

    /** @param {number} dt seconds */
    update(dt) {
      if (followed < 0) return;
      moodClock += dt;
      if (moodClock < 0.4) return;
      moodClock = 0;
      card.setMood(fish.describe(followed).mood);
    },

    dispose() {
      stopTaps();
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKey);
    },
  };
}
