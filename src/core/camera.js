import gsap from 'gsap';
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const { degToRad, clamp, lerp } = MathUtils;

const AXES = /** @type {const} */ (['x', 'y', 'z']);

const WORLD_UP = new Vector3(0, 1, 0);

/** Closest zoom while following a fish; the glass constraint still applies on top. */
const FOLLOW_MIN_DISTANCE = 0.5;

const _offset = new Vector3();
const _direction = new Vector3();
const _corner = new Vector3();
const _forward = new Vector3();
const _right = new Vector3();
const _up = new Vector3();
const _spherical = new Spherical();
const _unit = new Spherical();
const _fishPosition = new Vector3();
const _previousTarget = new Vector3();
const _flyFrom = new Vector3();
const _flyStart = new Spherical();
const _flyEnd = new Spherical();
const _flyNow = new Spherical();

/**
 * Smallest distance from `target`, along unit `viewDir` (target → camera), at
 * which every corner of `box` lands inside the frustum shrunk by `padding`.
 *
 * For a corner p relative to the target, its depth in front of the camera is
 * d - p·viewDir, and it fits when |p·right| <= depth·tanH / padding and
 * |p·up| <= depth·tanV / padding. Solving each for d gives the bound.
 * `widthScale` < 1 lets the sides crop (used on portrait screens).
 */
function distanceToFit(box, target, viewDir, tanH, tanV, padding, widthScale) {
  _forward.copy(viewDir).negate();
  _right.crossVectors(_forward, WORLD_UP);
  if (_right.lengthSq() < 1e-8) _right.set(1, 0, 0); // looking straight down
  _right.normalize();
  _up.crossVectors(_right, _forward);

  let distance = 0;
  for (let i = 0; i < 8; i++) {
    _corner
      .set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
      .sub(target);
    const x = Math.abs(_corner.dot(_right)) * widthScale;
    const y = Math.abs(_corner.dot(_up));
    const needed = Math.max((x * padding) / tanH, (y * padding) / tanV) + _corner.dot(viewDir);
    distance = Math.max(distance, needed);
  }
  return distance;
}

/**
 * Distance from `origin` (inside `box`) along the unit vector `dir` to the
 * point where that ray leaves the box.
 */
function exitDistance(box, origin, dir) {
  let t = Infinity;
  for (const axis of AXES) {
    const d = dir[axis];
    if (d > 1e-6) t = Math.min(t, (box.max[axis] - origin[axis]) / d);
    else if (d < -1e-6) t = Math.min(t, (box.min[axis] - origin[axis]) / d);
  }
  return t;
}

/** Shortest distance from `point` (inside `box`) to any face of the box. */
function nearestFaceDistance(box, point) {
  let d = Infinity;
  for (const axis of AXES) {
    d = Math.min(d, box.max[axis] - point[axis], point[axis] - box.min[axis]);
  }
  return d;
}

/** Distance from `point` to the farthest corner of `box`. */
function farthestCornerDistance(box, point) {
  let sumSq = 0;
  for (const axis of AXES) {
    const d = Math.max(Math.abs(box.max[axis] - point[axis]), Math.abs(point[axis] - box.min[axis]));
    sumSq += d * d;
  }
  return Math.sqrt(sumSq);
}

/** 0 on landscape screens, ramping up to 1 as the screen reaches 1:2 portrait. */
function portraitAmount(aspect) {
  return clamp((1 - aspect) / 0.5, 0, 1);
}

/**
 * Perspective camera + OrbitControls, constrained so the lens never passes
 * through the glass or drops below sand level, and framed so the whole tank
 * fits on any screen shape.
 *
 * @param {{
 *   domElement: HTMLElement,
 *   bounds: ReturnType<typeof import('../tank/bounds.js').createTankBounds>,
 *   settings: typeof import('../config.js').config.camera,
 * }} deps
 */
export function createCameraRig({ domElement, bounds, settings }) {
  const camera = new PerspectiveCamera(settings.fov, 1, settings.near, settings.far);

  const controls = new OrbitControls(camera, domElement);
  controls.enablePan = false; // keeps the orbit target inside the tank
  controls.enableDamping = true;

  const home = bounds.center.clone();
  // Volume the lens must stay outside of: the glass box plus a margin.
  const keepOut = bounds.outer.clone();
  let floorY = 0;

  let aspect = 1;
  let fitDistance = 1;
  // Until the user touches the camera, resizes (e.g. rotating a phone) re-frame the shot.
  let userHasMoved = false;
  controls.addEventListener('start', () => {
    userHasMoved = true;
  });

  /**
   * Pushes the camera back into the allowed region. Runs right after
   * controls.update() so it also catches damping and zoom momentum.
   */
  function constrain() {
    const target = controls.target;
    _offset.subVectors(camera.position, target);
    _spherical.setFromVector3(_offset);

    const { radius, phi } = _spherical;

    // Raising the camera (smaller phi) only shortens the glass exit distance
    // and pushing out (larger radius) only lowers the sand limit, so this
    // settles in a couple of passes.
    for (let pass = 0; pass < 3; pass++) {
      // Sand: target.y + radius * cos(phi) >= floorY
      const maxPhi = Math.acos(clamp((floorY - target.y) / _spherical.radius, -1, 1));
      if (_spherical.phi > maxPhi) _spherical.phi = maxPhi;

      // Glass: the camera must sit beyond where its view ray leaves the keep-out box.
      _direction.setFromSpherical(_unit.set(1, _spherical.phi, _spherical.theta));
      const minRadius = exitDistance(keepOut, target, _direction);
      if (_spherical.radius < minRadius) _spherical.radius = minRadius;
    }

    if (_spherical.radius === radius && _spherical.phi === phi) return;

    camera.position.setFromSpherical(_spherical).add(target);
    camera.lookAt(target);
  }

  // --- Following a fish, and flying back home --------------------------------
  /** @type {{ get: (out: Vector3) => Vector3, smoothing: number } | null} */
  let follow = null;
  let desiredRadius = 0; // camera distance the follow mode aims for (user zoom included)
  let flying = false; // the home flight tween drives the camera, not the controls
  /** @type {gsap.core.Tween | null} */
  let tween = null;

  controls.addEventListener('start', () => {
    // The user takes over: stop the zoom-in animation of the follow mode.
    if (follow) tween?.kill();
  });

  /** Lets the pending drag momentum play out instantly so it can't nudge an animation. */
  function dropMomentum() {
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
  }

  /**
   * Keeps the orbit target on a moving point (a fish), easing the camera in
   * to `distance`. The user can still orbit and zoom while following.
   */
  function startFollowing(getPosition, distance, { duration, smoothing }) {
    tween?.kill();
    if (flying) {
      flying = false;
      controls.enabled = true;
    }
    follow = { get: getPosition, smoothing };
    userHasMoved = true;
    controls.minDistance = FOLLOW_MIN_DISTANCE;
    desiredRadius = camera.position.distanceTo(controls.target);
    const proxy = { radius: desiredRadius };
    tween = gsap.to(proxy, {
      radius: distance,
      duration,
      ease: 'power2.inOut',
      onUpdate: () => {
        desiredRadius = proxy.radius;
      },
    });
  }

  /** Back to the default shot, arcing around the tank rather than cutting through it. */
  function flyHome(duration) {
    tween?.kill();
    dropMomentum();
    _flyFrom.copy(controls.target);
    _flyStart.setFromVector3(_offset.subVectors(camera.position, controls.target));
    _flyEnd.set(fitDistance, degToRad(settings.homePolar), degToRad(settings.homeAzimuth));
    // Shortest way around.
    let turn = _flyEnd.theta - _flyStart.theta;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));

    flying = true;
    controls.enabled = false;
    const proxy = { t: 0 };
    tween = gsap.to(proxy, {
      t: 1,
      duration,
      ease: 'power2.inOut',
      onUpdate: () => {
        const t = proxy.t;
        controls.target.lerpVectors(_flyFrom, home, t);
        _flyNow.set(
          lerp(_flyStart.radius, _flyEnd.radius, t),
          lerp(_flyStart.phi, _flyEnd.phi, t),
          _flyStart.theta + turn * t,
        );
        camera.position.setFromSpherical(_flyNow).add(controls.target);
        camera.lookAt(controls.target);
        constrain();
      },
      onComplete: () => {
        flying = false;
        controls.enabled = true;
        userHasMoved = false;
        updateFraming(); // restores the home zoom limits and lands exactly on the home shot
      },
    });
  }

  function stopFollowing(duration) {
    if (!follow) return;
    follow = null;
    flyHome(duration);
  }

  /** Default shot: the whole tank, seen slightly from above through the front glass. */
  function goHome() {
    controls.target.copy(home);
    _spherical.set(fitDistance, degToRad(settings.homePolar), degToRad(settings.homeAzimuth));
    camera.position.setFromSpherical(_spherical).add(home);
    camera.lookAt(home);
    constrain();
  }

  /** Re-derives FOV, framing distance and zoom limits for the current aspect. */
  function updateFraming() {
    const portrait = portraitAmount(aspect);
    camera.aspect = aspect;
    camera.fov = lerp(settings.fov, settings.portraitFov, portrait);
    camera.updateProjectionMatrix();

    const tanV = Math.tan(degToRad(camera.fov) / 2);
    const tanH = tanV * aspect;
    _direction.setFromSpherical(_unit.set(1, degToRad(settings.homePolar), degToRad(settings.homeAzimuth)));
    fitDistance = distanceToFit(
      bounds.outer,
      home,
      _direction,
      tanH,
      tanV,
      settings.fitPadding,
      lerp(1, settings.portraitWidthFit, portrait),
    );

    // Per-direction zoom-in limits come from constrain(); this is the closest any
    // direction allows. Following a fish may bring the camera right up to the glass.
    controls.minDistance = follow ? FOLLOW_MIN_DISTANCE : nearestFaceDistance(keepOut, controls.target);
    // The zoom-out cap must still clear the keep-out box from every angle.
    controls.maxDistance = Math.max(
      fitDistance * settings.maxDistanceFactor,
      farthestCornerDistance(keepOut, controls.target) * 1.05,
    );

    if (!userHasMoved) goHome();
  }

  /** Applies `settings` (edited live from the debug panel) to camera and controls. */
  function applySettings() {
    camera.near = settings.near;
    camera.far = settings.far;

    controls.dampingFactor = settings.damping;
    controls.rotateSpeed = settings.rotateSpeed;
    controls.zoomSpeed = settings.zoomSpeed;
    controls.minAzimuthAngle = degToRad(settings.minAzimuth);
    controls.maxAzimuthAngle = degToRad(settings.maxAzimuth);
    controls.minPolarAngle = degToRad(settings.minPolar);
    controls.maxPolarAngle = degToRad(settings.maxPolar);

    keepOut.copy(bounds.outer).expandByScalar(settings.glassMargin);
    floorY = bounds.sandTopY + settings.floorMargin;

    updateFraming();
    constrain();
  }

  applySettings();

  return {
    camera,
    controls,

    /** @param {number} dt seconds */
    update(dt) {
      if (flying) return; // the home flight tween is in charge

      if (follow) {
        follow.get(_fishPosition);
        _previousTarget.copy(controls.target);
        // Frame-rate independent easing towards the fish.
        controls.target.lerp(_fishPosition, 1 - Math.exp(-follow.smoothing * dt));
        // Keep the viewing direction, at the distance we want (the glass constraint
        // below may push the camera further out; desiredRadius remembers the intent).
        _offset.subVectors(camera.position, _previousTarget).normalize();
        camera.position.copy(controls.target).addScaledVector(_offset, desiredRadius);
        controls.update(dt);
        desiredRadius = camera.position.distanceTo(controls.target); // picks up user zoom
      } else {
        controls.update(dt);
      }
      constrain();
    },

    follow: startFollowing,
    unfollow: stopFollowing,
    get isFollowing() {
      return follow !== null;
    },

    /** @param {number} value width / height */
    setAspect(value) {
      aspect = value;
      updateFraming();
    },

    applySettings,

    /** Back to the default shot instantly, dropping any follow, flight or drag momentum. */
    reset() {
      tween?.kill();
      follow = null;
      flying = false;
      controls.enabled = true;
      dropMomentum(); // goHome() overwrites wherever the momentum lands
      userHasMoved = false;
      updateFraming();
    },

    dispose() {
      controls.dispose();
    },
  };
}
