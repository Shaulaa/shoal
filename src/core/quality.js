/** Frames this far apart are a hitch (tab switch, alert), not a frame rate. */
const MAX_FRAME_MS = 1000;

/**
 * Adaptive quality. Averages the real frame rate over short windows and,
 * when it stays under `settings.minFps`, steps down through
 * `settings.levels` (index 0 = full detail), one level at a time. After a
 * long stretch at `climbFps` it tries the level above again; a level that
 * failed once is not tried again.
 *
 * A step down that doesn't raise the frame rate means the tank's workload
 * isn't what's limiting it: battery savers cap browsers at 30 fps whatever
 * they draw. After two such steps in a row both are undone and adapting stops.
 *
 * @param {{
 *   settings: typeof import('../config.js').config.quality,
 *   onChange: (level: typeof import('../config.js').config.quality.levels[number], index: number) => void,
 * }} options
 */
export function createQuality({ settings, onChange }) {
  const { levels } = settings;
  const lowest = levels.length - 1;

  let level = 0;
  let best = 0; // the highest-detail level still worth trying
  let locked = false;

  let quietUntil = 0; // ms: frames before this are ignored (start-up, a change, back from another tab)
  let lastFrame = 0;
  let windowStart = 0;
  let windowFrames = 0;
  let fps = 0;

  let lowWindows = 0;
  let goodSeconds = 0;
  let climbedAt = -Infinity;
  let stepFps = 0; // frame rate just before the last step down
  let judgeStep = false; // the next window decides whether that step helped
  let futileSteps = 0;

  function restartWindow(now) {
    windowStart = now;
    windowFrames = 0;
  }

  function settle(now) {
    quietUntil = now + settings.settleSeconds * 1000;
    restartWindow(now);
  }

  function setLevel(index, now) {
    level = index;
    settle(now);
    onChange(levels[level], level);
  }

  function evaluate(now) {
    if (judgeStep) {
      judgeStep = false;
      futileSteps = fps < stepFps + settings.minGain ? futileSteps + 1 : 0;
      if (futileSteps >= 2) {
        locked = true;
        setLevel(level - 2, now);
        return;
      }
    }

    if (fps < settings.minFps) {
      goodSeconds = 0;
      lowWindows++;
      // Badly slow: act on the first window instead of waiting for a second.
      const urgent = fps < settings.minFps * 0.66;
      if (level < lowest && (urgent || lowWindows >= 2)) {
        // Dropping right after a climb: the level above can't hold, don't retry it.
        if (now - climbedAt < settings.climbAfter * 1000) best = level + 1;
        lowWindows = 0;
        stepFps = fps;
        judgeStep = true;
        setLevel(level + 1, now);
      }
      return;
    }

    lowWindows = 0;
    goodSeconds = fps >= settings.climbFps ? goodSeconds + settings.sampleSeconds : 0;
    if (level > best && goodSeconds >= settings.climbAfter) {
      goodSeconds = 0;
      futileSteps = 0;
      climbedAt = now;
      setLevel(level - 1, now);
    }
  }

  const onVisibility = () => {
    if (!document.hidden) settle(performance.now());
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    get level() {
      return level;
    },
    /** Average frame rate of the last full window. */
    get fps() {
      return fps;
    },
    get locked() {
      return locked;
    },

    /** Call once per rendered frame. */
    sample(now = performance.now()) {
      const delta = now - lastFrame;
      lastFrame = now;
      if (!settings.adaptive || locked || document.hidden) {
        restartWindow(now); // so turning adapting back on doesn't count the time it was off
        return;
      }
      if (delta > MAX_FRAME_MS) settle(now);
      if (now < quietUntil) {
        restartWindow(now); // the window starts at the last ignored frame
        return;
      }

      windowFrames++;
      const elapsed = now - windowStart;
      if (elapsed < settings.sampleSeconds * 1000) return;
      fps = (windowFrames * 1000) / elapsed;
      restartWindow(now);
      evaluate(now);
    },

    /** Starts measuring after a quiet period (call when the first frame is drawn). */
    start(now = performance.now()) {
      lastFrame = now;
      settle(now);
    },

    /** Pins a level by hand (debug); turns adapting off. */
    force(index) {
      settings.adaptive = false;
      setLevel(Math.min(Math.max(0, index), lowest), performance.now());
    },

    dispose() {
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
