import gsap from 'gsap';
import { MathUtils, Vector3 } from 'three';

const STORAGE_KEY = 'shoal:tips-seen';
const _target = new Vector3();
const _ndc = new Vector3();

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 24×24 line icons, one per tip. */
const ICONS = {
  feed:
    '<path d="M3 7.5c1.5 0 1.5-1.2 3-1.2s1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
    '<circle cx="8.5" cy="12" r="1.4" fill="currentColor"/><circle cx="16.5" cy="11.5" r="1.4" fill="currentColor"/>' +
    '<circle cx="13" cy="15.5" r="1.4" fill="currentColor"/><circle cx="10" cy="19.5" r="1.4" fill="currentColor"/>',
  knock:
    '<circle cx="12" cy="12" r="2.6" fill="currentColor"/>' +
    '<circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".7"/>' +
    '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".35"/>',
  follow:
    '<path d="M2.5 12c2.6-3.8 6.4-5.5 10-5.5 2.3 0 4.2 1.1 5.6 2.6L21.5 7v10l-3.4-2.1c-1.4 1.5-3.3 2.6-5.6 2.6-3.6 0-7.4-1.7-10-5.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' +
    '<circle cx="7" cy="11.2" r="1.1" fill="currentColor"/>',
};

/** localStorage can throw (privacy modes, blocked storage): tips then just show every visit. */
function remember(seen) {
  try {
    if (seen) localStorage.setItem(STORAGE_KEY, '1');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to do
  }
}
function seenBefore() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * @typedef {object} TipStep
 * @property {'feed' | 'knock' | 'follow'} id also the icon
 * @property {(verb: 'Tap' | 'Click') => string} text
 * @property {(out: Vector3, dt: number) => number} target writes the world point to
 *   ring into `out`; returns a world radius around it (0 = a point), or -1 for none
 */

/**
 * First-visit tips: a small card at the bottom shows one tip at a time and a
 * pulsing ring marks where in the tank to tap. A tip moves on as soon as the
 * visitor does what it says (in any order), or by itself after a while.
 * Skippable; shown once per browser.
 *
 * @param {{
 *   camera: import('three').PerspectiveCamera,
 *   canvas: HTMLCanvasElement,
 *   steps: TipStep[],
 *   settings: typeof import('../config.js').config.onboarding,
 * }} options
 */
export function createOnboarding({ camera, canvas, steps, settings }) {
  const el = (tag, className) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  };

  const card = el('section', 'hint');
  card.hidden = true;
  card.setAttribute('aria-label', 'Tip');
  const icon = el('span', 'hint__icon');
  icon.setAttribute('aria-hidden', 'true');
  const body = el('div', 'hint__body');
  const text = el('p', 'hint__text');
  const dots = el('span', 'hint__dots');
  dots.setAttribute('aria-hidden', 'true');
  const dotEls = steps.map(() => dots.appendChild(el('i')));
  body.append(text, dots);
  const skip = el('button', 'hint__skip');
  skip.type = 'button';
  skip.textContent = 'Skip';
  skip.setAttribute('aria-label', 'Skip tips');
  card.append(icon, body, skip);

  const live = el('p', 'visually-hidden');
  live.setAttribute('aria-live', 'polite');

  const beacon = el('div', 'hint-beacon');
  beacon.hidden = true;
  beacon.setAttribute('aria-hidden', 'true');
  const ring = el('div', 'hint-beacon__ring');
  beacon.append(ring, el('div', 'hint-beacon__dot'));

  document.body.append(beacon, card, live);

  // "Click" for mice, "Tap" for touch; switches to whatever the visitor actually uses.
  let verb = window.matchMedia('(hover: none)').matches ? 'Tap' : 'Click';

  /** @type {Set<string>} */
  const done = new Set();
  let current = -1;
  /** @type {'off' | 'waiting' | 'showing' | 'finished'} */
  let phase = 'off';
  let clock = 0;
  let paused = false;
  let ringSize = 0;

  function render() {
    const step = steps[current];
    icon.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22">${ICONS[step.id]}</svg>`;
    text.textContent = step.text(verb);
    dotEls.forEach((dot, i) => {
      dot.className = i === current ? 'is-current' : done.has(steps[i].id) ? 'is-done' : '';
    });
  }

  function reveal() {
    gsap.killTweensOf(card);
    card.hidden = false;
    gsap.fromTo(card, { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: reducedMotion() ? 0 : 0.35, ease: 'power3.out' });
  }

  function conceal() {
    beacon.hidden = true;
    if (card.hidden) return;
    gsap.killTweensOf(card);
    gsap.to(card, {
      y: 8,
      autoAlpha: 0,
      duration: reducedMotion() ? 0 : 0.25,
      ease: 'power2.in',
      onComplete: () => {
        card.hidden = true;
      },
    });
  }

  function finish() {
    phase = 'finished';
    remember(true);
    conceal();
  }

  function showNext() {
    const next = steps.findIndex((step, i) => i > current && !done.has(step.id));
    if (next < 0) {
      finish();
      return;
    }
    current = next;
    phase = 'showing';
    clock = settings.stepSeconds;
    render();
    live.textContent = `Tip ${current + 1} of ${steps.length}: ${text.textContent}`;
    reveal();
  }

  /** The current tip was done or timed out: pause, then the next one. */
  function moveOn() {
    phase = 'waiting';
    clock = settings.gap;
    conceal();
  }

  function placeBeacon(dt) {
    const radius = steps[current].target(_target, dt);
    _ndc.copy(_target).project(camera);
    if (radius < 0 || _ndc.z > 1 || Math.abs(_ndc.x) > 1 || Math.abs(_ndc.y) > 1) {
      beacon.hidden = true;
      return;
    }
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    // Ring a fish snugly (its body, not its neighbors); a point gets the plain 44 px beacon.
    const pixelsPerUnit = height / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2) * _target.distanceTo(camera.position));
    const size = Math.round(Math.max(44, radius * 2.2 * pixelsPerUnit));
    if (Math.abs(size - ringSize) >= 2) {
      ringSize = size;
      ring.style.setProperty('--size', `${size}px`);
    }
    beacon.classList.toggle('hint-beacon--ring', radius > 0);
    beacon.style.transform = `translate3d(${((_ndc.x + 1) / 2) * width}px, ${((1 - _ndc.y) / 2) * height}px, 0)`;
    beacon.hidden = false;
  }

  skip.addEventListener('click', finish);
  window.addEventListener(
    'pointerdown',
    (event) => {
      const next = event.pointerType === 'mouse' ? 'Click' : 'Tap';
      if (next === verb) return;
      verb = next;
      if (phase === 'showing') text.textContent = steps[current].text(verb);
    },
    { passive: true, capture: true },
  );

  return {
    /** Begins the tips (after the loading screen), unless this browser has seen them. */
    start() {
      if (!settings.enabled || seenBefore()) {
        phase = 'finished';
        return;
      }
      phase = 'waiting';
      clock = settings.delay;
    },

    /** The visitor did `id` (feed, knock, follow): that tip is done, whichever is showing. */
    complete(id) {
      if (done.has(id)) return;
      done.add(id);
      if (phase === 'finished') return;
      if (steps.every((step) => done.has(step.id))) {
        if (phase === 'showing') dotEls[current].className = 'is-done';
        finish();
        return;
      }
      if (phase === 'showing' && steps[current].id === id) {
        dotEls[current].className = 'is-done';
        moveOn();
      }
    },

    /**
     * @param {number} dt seconds
     * @param {boolean} hold true while something else has the stage (a followed
     *   fish's card, the open species panel): tips hide and their clock stops
     */
    update(dt, hold) {
      if (phase === 'off' || phase === 'finished') return;
      if (hold !== paused) {
        paused = hold;
        if (phase === 'showing') {
          if (paused) conceal();
          else reveal();
        }
      }
      if (paused) return;

      clock -= dt;
      if (phase === 'waiting') {
        if (clock <= 0) showNext();
        return;
      }
      placeBeacon(dt);
      if (clock <= 0) moveOn();
    },

    /** Shows the tips again from the start (debug). */
    restart() {
      remember(false);
      done.clear();
      current = -1;
      paused = false;
      conceal();
      phase = 'waiting';
      clock = 0.5;
    },

    get active() {
      return phase === 'waiting' || phase === 'showing';
    },
  };
}
