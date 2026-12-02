import { createSpatialGrid } from './grid.js';

const DEG = Math.PI / 180;

/** Neighbor grid cell size. Small cells keep short-sighted fish in dense schools cheap. */
const GRID_CELL = 0.5;

/** How far ahead of the body center the mouth sits, as a share of body length. */
const MOUTH = 0.45;

/**
 * Behavior episodes (state.activity). IDLE is normal swimming; EPISODE is the
 * species' special behavior (rooting in the sand, hovering, stalking); LUNGE
 * is the predator's short burst at the end of a stalk.
 */
export const ACTIVITY = { IDLE: 0, EPISODE: 1, LUNGE: 2 };

/** Clamp the length of (x, y, z) to `max`, writing into out[o..o+2]. */
function writeClamped(out, o, x, y, z, max) {
  const len = Math.hypot(x, y, z);
  const k = len > max ? max / len : 1;
  out[o] = x * k;
  out[o + 1] = y * k;
  out[o + 2] = z * k;
}

/**
 * Boids for every fish in the tank: separation, alignment and cohesion with
 * neighbors found through a spatial grid, steering away from glass, sand,
 * surface and rocks, speed and turn limits, banking into turns; plus the
 * ecosystem on top: hunger, food, fear (of knocks and of the predator), and
 * each species' own recurring behavior.
 *
 * Each frame runs in two passes: all fish choose a steering acceleration from
 * the same snapshot, then all integrate. Avoidance gets its own force budget
 * on top of everything else, so neither a tight school nor a panic can push a
 * fish into a rock. Hard clamps after integration guarantee no fish ever
 * leaves the water.
 *
 * @param {{
 *   state: ReturnType<typeof import('../fish/state.js').createFishState>,
 *   schools: { species: import('../fish/species.js').Species, offset: number, count: number }[],
 *   space: ReturnType<typeof import('./space.js').createSwimSpace>,
 *   food: ReturnType<typeof import('./food.js').createFood>,
 *   environment: { night: number },
 *   settings: typeof import('../config.js').config.sim,
 * }} deps
 */
export function createBoids({ state, schools, space, food, environment, settings }) {
  const { capacity, position, velocity, forward, size, speed, bank, cruise, wander, fear, fleeFrom } = state;
  const { hunger, activity, timer, focus } = state;
  const speciesOf = state.species;
  const obstacles = space.obstacles;

  const grid = createSpatialGrid({
    min: { x: space.minX, y: space.minY, z: space.minZ },
    max: { x: space.maxX, y: space.maxY, z: space.maxZ },
    cellSize: GRID_CELL,
    capacity,
  });

  const accel = new Float32Array(capacity * 3);
  const avoidBuffer = new Float32Array(3);
  const neighbors = new Int32Array(capacity);
  const active = new Int32Array(capacity);
  const isActive = new Uint8Array(capacity);
  // Fear after contagion and threats, written during steering and committed after
  // integration so every fish reacts to the same snapshot.
  const fearNext = new Float32Array(capacity);
  const fleeNext = new Float32Array(capacity * 3);
  /** Indices of predators in the tank, rebuilt each frame. @type {number[]} */
  const predators = [];
  let activeCount = 0;
  let frameDt = 0;

  // Cheap per-frame randomness (determinism isn't needed at runtime).
  let rng = 0x9e3779b9;
  const random = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return (rng >>> 0) / 4294967296;
  };
  const between = ([lo, hi]) => lo + (hi - lo) * random();

  /** Height a fish's center may go down to at (x, z): sand + margin, or its own hover height. */
  const floorFor = (b, x, z) => (b.hugsFloor ? space.sandAt(x, z) + b.hugsFloor : space.floorAt(x, z));

  /**
   * Pushes away from walls, sand, surface (evaluated at the predicted
   * position) and slides around obstacles. Result goes into a[o..o+2].
   * `ceilingSlack` (0…1) softens the surface push so a fish chasing floating
   * food can rise to it; the hard clamp still keeps it in the water.
   */
  function avoidance(i, b, a, o, ceilingSlack) {
    const p = i * 3;
    const px = position[p];
    const py = position[p + 1];
    const pz = position[p + 2];
    const fx = forward[p];
    const fy = forward[p + 1];
    const fz = forward[p + 2];
    const v = Math.hypot(velocity[p], velocity[p + 1], velocity[p + 2]);
    const reach = v * settings.lookAhead + size[i] * 0.5;
    // Look where the fish is heading, so it turns before it arrives.
    const qx = px + fx * reach;
    const qy = py + fy * reach;
    const qz = pz + fz * reach;
    const clearance = size[i] * 0.45;
    const range = settings.avoidDistance;

    // Strength grows quadratically as the predicted point nears a boundary.
    const push = (gap, within = range) => {
      if (gap >= within) return 0;
      const t = Math.min((within - gap) / within, 3);
      return t * t;
    };

    let ax = push(qx - (space.minX + clearance)) - push(space.maxX - clearance - qx);
    let az = push(qz - (space.minZ + clearance)) - push(space.maxZ - clearance - qz);
    // Bottom dwellers only keep a thin gap to the sand.
    const floorPush = b.hugsFloor
      ? push(qy - floorFor(b, qx, qz), 0.2)
      : push(qy - (space.floorAt(qx, qz) + clearance));
    let ay = floorPush - push(space.maxY - clearance - qy) * (1 - ceilingSlack);

    for (let k = 0; k < obstacles.length; k++) {
      const ob = obstacles[k];
      const dx = qx - ob.center.x;
      const dy = qy - ob.center.y;
      const dz = qz - ob.center.z;
      const dist = Math.hypot(dx, dy, dz) || 1e-4;
      const strength = push(dist - ob.radius - clearance);
      if (strength === 0) continue;
      // Mostly sideways (perpendicular to the heading) so fish swim around
      // rocks instead of bouncing off them; a little radial push on top.
      const along = dx * fx + dy * fy + dz * fz;
      let lx = dx - fx * along;
      let ly = dy - fy * along;
      let lz = dz - fz * along;
      let lateral = Math.hypot(lx, ly, lz);
      if (lateral < 1e-3) {
        // Dead-on approach: veer to the fish's right.
        lx = fz;
        ly = 0;
        lz = -fx;
        lateral = Math.hypot(lx, lz) || 1;
      }
      ax += strength * ((lx / lateral) * 0.8 + (dx / dist) * 0.4);
      ay += strength * ((ly / lateral) * 0.8 + (dy / dist) * 0.4);
      az += strength * ((lz / lateral) * 0.8 + (dz / dist) * 0.4);
    }

    const scale = settings.avoidWeight * b.maxForce;
    writeClamped(a, o, ax * scale, ay * scale, az * scale, b.maxForce * 2);
  }

  /** Nearest live pellet to (x, y, z) within `range`, or -1. `bottomOnly`: pellets on/near the sand. */
  function nearestPellet(x, y, z, range, bottomOnly) {
    let best = -1;
    let bestD2 = range * range;
    const pos = food.position;
    for (let k = 0; k < food.max; k++) {
      if (!food.isAlive(k)) continue;
      const px = pos[k * 3];
      const py = pos[k * 3 + 1];
      const pz = pos[k * 3 + 2];
      if (bottomOnly && py > space.sandAt(px, pz) + 0.6) continue;
      const dx = px - x;
      const dy = py - y;
      const dz = pz - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = k;
      }
    }
    return best;
  }

  /** A small, schooling fish for the predator to fix on, or -1. */
  function pickMark() {
    for (let attempt = 0; attempt < 12; attempt++) {
      const j = active[Math.floor(random() * activeCount)];
      if (schools[speciesOf[j]].species.boids.predatorFear >= 0.8) return j;
    }
    return -1;
  }

  /** Advances behavior episodes: when an episode's timer runs out, switch. */
  function updateEpisodes(dt) {
    for (let k = 0; k < activeCount; k++) {
      const i = active[k];
      const behavior = schools[speciesOf[i]].species.boids.behavior;
      if (!behavior) continue;
      // A stalk ends early if its mark has left the tank.
      if (behavior.type === 'stalk' && activity[i] !== ACTIVITY.IDLE && (focus[i] < 0 || !isActive[focus[i]])) {
        timer[i] = 0;
      }
      timer[i] -= dt;
      if (timer[i] > 0) continue;
      if (activity[i] === ACTIVITY.IDLE) {
        activity[i] = ACTIVITY.EPISODE;
        timer[i] = between(behavior.duration);
        if (behavior.type === 'stalk') {
          focus[i] = pickMark();
          if (focus[i] < 0) activity[i] = ACTIVITY.IDLE;
        }
      } else {
        activity[i] = ACTIVITY.IDLE;
        timer[i] = between(behavior.every);
        focus[i] = -1;
      }
    }
  }

  /** Steering acceleration for fish i of species index s, into accel. */
  function steer(i, s, b) {
    const p = i * 3;
    const px = position[p];
    const py = position[p + 1];
    const pz = position[p + 2];
    const vx = velocity[p];
    const vy = velocity[p + 1];
    const vz = velocity[p + 2];
    const fx = forward[p];
    const fy = forward[p + 1];
    const fz = forward[p + 2];
    const behavior = b.behavior;
    const episode = activity[i];

    const perception = b.perception;
    const perceptionSq = perception * perception;
    const blindSpot = Math.cos((settings.fieldOfView / 2) * DEG);

    let sepX = 0, sepY = 0, sepZ = 0; // prettier-ignore
    let aliX = 0, aliY = 0, aliZ = 0; // prettier-ignore
    let cohX = 0, cohY = 0, cohZ = 0; // prettier-ignore
    let mates = 0;
    let scaredMate = -1;
    let scaredMateFear = 0;

    const n = grid.query(px, py, pz, perception, neighbors);
    for (let k = 0; k < n; k++) {
      const j = neighbors[k];
      if (j === i) continue;
      const q = j * 3;
      const dx = position[q] - px;
      const dy = position[q + 1] - py;
      const dz = position[q + 2] - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > perceptionSq || d2 < 1e-10) continue;
      const d = Math.sqrt(d2);
      // Fish can't see straight behind them.
      if (dx * fx + dy * fy + dz * fz < blindSpot * d) continue;

      // Personal space covers both bodies, whatever species the neighbor is.
      const personal = Math.max(b.separation, (size[i] + size[j]) * 0.45);
      if (d < personal) {
        const w = (personal - d) / (personal * d);
        sepX -= dx * w;
        sepY -= dy * w;
        sepZ -= dz * w;
      }
      if (speciesOf[j] === s) {
        aliX += velocity[q];
        aliY += velocity[q + 1];
        aliZ += velocity[q + 2];
        cohX += dx;
        cohY += dy;
        cohZ += dz;
        mates++;
        if (fear[j] > scaredMateFear) {
          scaredMateFear = fear[j];
          scaredMate = j;
        }
      }
    }

    // --- Fear: own scare, a share of the most frightened mate's, or the predator
    let panic = fear[i];
    let fleeSource = -1; // -1: keep fleeFrom[i]; else copy that fish's
    const caught = scaredMateFear * settings.fearContagion;
    if (caught > panic) {
      panic = caught;
      fleeSource = scaredMate;
    }
    let threatFrom = -1;
    if (b.predatorFear > 0) {
      for (const k of predators) {
        const q = k * 3;
        const d = Math.hypot(position[q] - px, position[q + 1] - py, position[q + 2] - pz);
        const pb = schools[speciesOf[k]].species.boids;
        const lunging = activity[k] === ACTIVITY.LUNGE;
        const radius = pb.scareRadius * (lunging ? 1.4 : 1);
        if (d >= radius) continue;
        // A lunging predator is far scarier than a patrolling one.
        const threat = b.predatorFear * pb.menace[activity[k]] * Math.pow(1 - d / radius, 1.2);
        if (threat > panic) {
          panic = threat;
          threatFrom = k;
        }
      }
    }
    fearNext[i] = panic;
    if (threatFrom >= 0) {
      fleeNext[p] = position[threatFrom * 3];
      fleeNext[p + 1] = position[threatFrom * 3 + 1];
      fleeNext[p + 2] = position[threatFrom * 3 + 2];
    } else {
      const src = (fleeSource >= 0 ? fleeSource : i) * 3;
      fleeNext[p] = fleeFrom[src];
      fleeNext[p + 1] = fleeFrom[src + 1];
      fleeNext[p + 2] = fleeFrom[src + 2];
    }
    const scared = Math.min(panic, 1);
    const calm = 1 - scared * 0.75; // frightened fish stop caring about the school

    // --- Food: hungry fish notice pellets from further and go harder ----------
    const appetite = hunger[i];
    let hunting = 0;
    let wantX = 0, wantY = 0, wantZ = 0; // prettier-ignore
    let huntSpeed = 0;
    if (food.count > 0 && b.foodSense > 0 && appetite > settings.fullBelow && scared < 0.3) {
      const mx = px + fx * size[i] * MOUTH;
      const my = py + fy * size[i] * MOUTH;
      const mz = pz + fz * size[i] * MOUTH;
      const k = nearestPellet(mx, my, mz, b.foodSense * (0.55 + 0.9 * appetite), b.foodAt === 'bottom');
      if (k >= 0) {
        const dx = food.position[k * 3] - mx;
        const dy = food.position[k * 3 + 1] - my;
        const dz = food.position[k * 3 + 2] - mz;
        const d = Math.hypot(dx, dy, dz) || 1e-4;
        hunting = 1;
        // Dart in, easing off over the last stretch so it doesn't overshoot.
        huntSpeed = b.maxSpeed * Math.min(1, 0.45 + d / 1.2) * (0.75 + 0.35 * appetite);
        wantX = (dx / d) * huntSpeed;
        wantY = (dy / d) * huntSpeed;
        wantZ = (dz / d) * huntSpeed;
      }
    }

    // --- Behavior episodes -----------------------------------------------------
    let pace = 0.85 + 0.3 * appetite; // full fish dawdle, hungry ones are restless
    let settle = 1 - hunting; // how much depth band and level swimming apply
    let roam = calm; // how much wander applies
    let chaseX = 0, chaseY = 0, chaseZ = 0, chaseWeight = 0; // prettier-ignore
    if (behavior && episode !== ACTIVITY.IDLE && !hunting) {
      if (behavior.type === 'forage') {
        pace = 0.2; // creep along, nose to the sand
        roam = 0;
      } else if (behavior.type === 'hover') {
        pace = 0.08; // hang in the water, fins fanning
        roam = 0;
      } else if (behavior.type === 'stalk' && focus[i] >= 0) {
        const q = focus[i] * 3;
        const dx = position[q] - px;
        const dy = position[q + 1] - py;
        const dz = position[q + 2] - pz;
        const d = Math.hypot(dx, dy, dz) || 1e-4;
        if (episode === ACTIVITY.EPISODE && d < behavior.lungeRange) {
          activity[i] = ACTIVITY.LUNGE;
          timer[i] = behavior.lungeTime;
        }
        const goal = activity[i] === ACTIVITY.LUNGE ? b.maxSpeed : b.cruiseSpeed * behavior.stalkSpeed;
        pace = goal / b.cruiseSpeed;
        chaseX = (dx / d) * goal;
        chaseY = (dy / d) * goal;
        chaseZ = (dz / d) * goal;
        chaseWeight = 1.5;
        settle = 0.3;
        roam = 0;
      }
    }

    // At night schools huddle closer and everyone slows down.
    const night = environment.night;
    const social = calm * (1 - hunting * 0.6) * (1 + settings.nightTightness * night);
    const baseCruise = b.cruiseSpeed * cruise[i] * (1 - settings.nightCalm * night);
    const cruiseSpeed = Math.max(baseCruise * pace * (1 + scared * settings.panicSpeed), huntSpeed);

    // Separation scales with the calm cruise speed, not the hunting dash: otherwise
    // a crowd converging on a pellet pushes itself apart and nobody gets to eat.
    // Feeding fish jostle closer than usual, and so do schools at night.
    const spacing = b.separationWeight * baseCruise * (1 - hunting * 0.5) * (1 - 0.3 * night);
    let ax = sepX * spacing;
    let ay = sepY * spacing;
    let az = sepZ * spacing;

    if (mates > 0) {
      // Alignment: match the neighbors' average velocity.
      const align = b.alignmentWeight * social;
      ax += (aliX / mates - vx) * align;
      ay += (aliY / mates - vy) * align;
      az += (aliZ / mates - vz) * align;
      // Cohesion: drift towards their center (offsets are relative to this fish).
      const pull = ((b.cohesionWeight * social) / perception) * baseCruise;
      ax += (cohX / mates) * pull;
      ay += (cohY / mates) * pull;
      az += (cohZ / mates) * pull;
    }

    // Hold the target speed (cruise, hunting dash, panic burst, hover…).
    const v = Math.hypot(vx, vy, vz);
    const speedError = (cruiseSpeed - v) * 1.5;
    ax += fx * speedError;
    ay += fy * speedError;
    az += fz * speedError;

    // Wander: a slowly drifting sideways/vertical bias gives each fish its own line.
    const w = i * 2;
    wander[w] = Math.max(-1, Math.min(1, wander[w] + (random() - 0.5) * 3 * frameDt));
    wander[w + 1] = Math.max(-1, Math.min(1, wander[w + 1] + (random() - 0.5) * 2 * frameDt));
    const wanderForce = b.wanderWeight * baseCruise * roam * (1 - 0.4 * night);
    // Right vector = up × forward (flattened).
    const rLen = Math.hypot(fz, fx) || 1;
    ax += (fz / rLen) * wander[w] * wanderForce;
    az += (-fx / rLen) * wander[w] * wanderForce;
    ay += wander[w + 1] * wanderForce * 0.4;

    // Fish like to swim level, within their species' depth band. Hungry fish
    // that beg drift up towards the surface, where food usually lands.
    ay -= vy * settings.levelOut * settle;
    if (settle > 0) {
      const floor = floorFor(b, px, pz);
      const column = space.maxY - floor;
      const lift = b.begs ? appetite * appetite * settings.begLift : 0;
      const low = floor + column * Math.min(b.depth[0] + lift, 0.9);
      const high = floor + column * Math.min(b.depth[1] + lift, 1);
      if (py < low) ay += (low - py) * settings.depthPull * settle;
      else if (py > high) ay -= (py - high) * settings.depthPull * settle;
    }
    // Rooting in the sand: nose right down to it.
    if (behavior?.type === 'forage' && episode !== ACTIVITY.IDLE && !hunting) {
      ay += (space.sandAt(px, pz) + b.hugsFloor * 0.5 - py) * 3;
    }

    // Food: steer the velocity towards the pellet.
    if (hunting) {
      const want = b.foodWeight * (0.5 + appetite);
      ax += (wantX - vx) * want;
      ay += (wantY - vy) * want;
      az += (wantZ - vz) * want;
    }
    // Predator: steer towards its mark.
    if (chaseWeight > 0) {
      ax += (chaseX - vx) * chaseWeight;
      ay += (chaseY - vy) * chaseWeight;
      az += (chaseZ - vz) * chaseWeight;
    }

    // Fear: dart away from where the scare came from.
    if (scared > 0.01) {
      const ex = px - fleeNext[p];
      const ey = (py - fleeNext[p + 1]) * 0.5; // mostly sideways, fish don't bolt vertically
      const ez = pz - fleeNext[p + 2];
      const len = Math.hypot(ex, ey, ez) || 1;
      const flee = scared * settings.fleeWeight * b.maxForce;
      ax += (ex / len) * flee;
      ay += (ey / len) * flee;
      az += (ez / len) * flee;
    }

    // A frightened fish accelerates harder than a calm one.
    writeClamped(accel, p, ax, ay, az, b.maxForce * (1 + scared));
    // Avoidance on top, with its own budget.
    avoidance(i, b, avoidBuffer, 0, hunting * 0.6);
    accel[p] += avoidBuffer[0];
    accel[p + 1] += avoidBuffer[1];
    accel[p + 2] += avoidBuffer[2];
  }

  /** Applies acceleration, limits, banking, hard constraints and hunger to fish i. */
  function integrate(i, b, dt) {
    const p = i * 3;
    let vx = velocity[p] + accel[p] * dt;
    let vy = velocity[p + 1] + accel[p + 1] * dt;
    let vz = velocity[p + 2] + accel[p + 2] * dt;

    // Panic lets a fish exceed its usual top speed and turn faster (a startle dart).
    const scared = Math.min(fearNext[i], 1);
    let v = Math.hypot(vx, vy, vz);
    const targetSpeed = Math.min(Math.max(v, b.minSpeed), b.maxSpeed * (1 + 0.4 * scared));

    const fx = forward[p];
    const fy = forward[p + 1];
    const fz = forward[p + 2];
    // Desired direction; a near-stopped fish keeps its facing.
    let dx = v > 1e-5 ? vx / v : fx;
    let dy = v > 1e-5 ? vy / v : fy;
    let dz = v > 1e-5 ? vz / v : fz;

    // Turn limit: rotate the facing towards the desired direction by at most maxTurn.
    const maxTurn = b.turnRate * (1 + 1.5 * scared) * DEG * dt;
    const cos = Math.max(-1, Math.min(1, fx * dx + fy * dy + fz * dz));
    const angle = Math.acos(cos);
    if (angle > maxTurn) {
      let ox = dx - fx * cos;
      let oy = dy - fy * cos;
      let oz = dz - fz * cos;
      let oLen = Math.hypot(ox, oy, oz);
      if (oLen < 1e-5) {
        // Reversing: turn about the vertical axis.
        ox = fz;
        oy = 0;
        oz = -fx;
        oLen = Math.hypot(ox, oz) || 1;
      }
      const c = Math.cos(maxTurn);
      const sn = Math.sin(maxTurn);
      dx = fx * c + (ox / oLen) * sn;
      dy = fy * c + (oy / oLen) * sn;
      dz = fz * c + (oz / oLen) * sn;
    }

    // Pitch limit: fish don't swim straight up or down.
    const maxSinPitch = Math.sin(b.maxPitch * DEG);
    if (Math.abs(dy) > maxSinPitch) {
      const flat = Math.hypot(dx, dz) || 1;
      const k = Math.sqrt(1 - maxSinPitch * maxSinPitch) / flat;
      dx *= k;
      dz *= k;
      dy = Math.sign(dy) * maxSinPitch;
    }

    // Bank into turns, from the signed yaw rate (positive = turning right).
    const yawRate = (fz * dx - fx * dz) / Math.max(dt, 1e-4);
    const maxBank = b.maxBank * DEG;
    const targetBank = Math.max(-maxBank, Math.min(maxBank, yawRate * b.bankFactor));
    bank[i] += (targetBank - bank[i]) * Math.min(1, dt * 5);

    forward[p] = dx;
    forward[p + 1] = dy;
    forward[p + 2] = dz;
    vx = dx * targetSpeed;
    vy = dy * targetSpeed;
    vz = dz * targetSpeed;

    let px = position[p] + vx * dt;
    let py = position[p + 1] + vy * dt;
    let pz = position[p + 2] + vz * dt;

    // Hard constraints: whatever the steering did, stay in the water and out of rocks.
    const clearance = size[i] * 0.45;
    const loX = space.minX + clearance;
    const hiX = space.maxX - clearance;
    const loZ = space.minZ + clearance;
    const hiZ = space.maxZ - clearance;
    if (px < loX) { px = loX; if (vx < 0) vx = 0; } // prettier-ignore
    if (px > hiX) { px = hiX; if (vx > 0) vx = 0; } // prettier-ignore
    if (pz < loZ) { pz = loZ; if (vz < 0) vz = 0; } // prettier-ignore
    if (pz > hiZ) { pz = hiZ; if (vz > 0) vz = 0; } // prettier-ignore
    const loY = b.hugsFloor ? floorFor(b, px, pz) : space.floorAt(px, pz) + clearance * 0.5;
    const hiY = space.maxY - clearance * 0.5;
    if (py < loY) { py = loY; if (vy < 0) vy = 0; } // prettier-ignore
    if (py > hiY) { py = hiY; if (vy > 0) vy = 0; } // prettier-ignore
    for (let k = 0; k < obstacles.length; k++) {
      const ob = obstacles[k];
      const ox = px - ob.center.x;
      const oy = py - ob.center.y;
      const oz = pz - ob.center.z;
      const dist = Math.hypot(ox, oy, oz) || 1e-4;
      const minDist = ob.radius + clearance * 0.5;
      if (dist < minDist) {
        // Project onto the sphere and drop the inward velocity.
        const nx = ox / dist;
        const ny = oy / dist;
        const nz = oz / dist;
        px = ob.center.x + nx * minDist;
        py = ob.center.y + ny * minDist;
        pz = ob.center.z + nz * minDist;
        const inward = vx * nx + vy * ny + vz * nz;
        if (inward < 0) {
          vx -= nx * inward;
          vy -= ny * inward;
          vz -= nz * inward;
        }
      }
    }

    position[p] = px;
    position[p + 1] = py;
    position[p + 2] = pz;
    velocity[p] = vx;
    velocity[p + 1] = vy;
    velocity[p + 2] = vz;
    v = Math.hypot(vx, vy, vz);
    speed[i] = v / b.maxSpeed;

    // Rooting in the sand: the tail works hard even though the fish barely moves,
    // and grazing takes the edge off its hunger.
    const rooting = b.behavior?.type === 'forage' && activity[i] !== ACTIVITY.IDLE;
    if (rooting) speed[i] = Math.max(speed[i], 0.7);

    // Commit fear (with contagion and threats) and let it fade: fish calm down slowly.
    fear[i] = fearNext[i] * Math.exp(-dt / b.calmTime);
    fleeFrom[p] = fleeNext[p];
    fleeFrom[p + 1] = fleeNext[p + 1];
    fleeFrom[p + 2] = fleeNext[p + 2];

    // Hunger creeps up; grazing works some of it off.
    let h = hunger[i] + b.hungerRate * settings.hungerScale * dt;
    if (rooting) h -= (b.graze ?? 0) * dt;
    hunger[i] = Math.max(0, Math.min(1, h));
  }

  /** Pellets within reach of a fish's mouth get eaten, and feed that fish. */
  function eatFood() {
    const pos = food.position;
    for (let k = 0; k < food.max; k++) {
      if (!food.isAlive(k)) continue;
      const x = pos[k * 3];
      const y = pos[k * 3 + 1];
      const z = pos[k * 3 + 2];
      const n = grid.query(x, y, z, 1, neighbors);
      for (let c = 0; c < n; c++) {
        const j = neighbors[c];
        if (schools[speciesOf[j]].species.boids.foodSense <= 0) continue; // the predator doesn't eat pellets
        if (hunger[j] <= settings.fullBelow) continue; // a full fish lets food drift past its nose
        const q = j * 3;
        const s = size[j];
        const dx = position[q] + forward[q] * s * MOUTH - x;
        const dy = position[q + 1] + forward[q + 1] * s * MOUTH - y;
        const dz = position[q + 2] + forward[q + 2] * s * MOUTH - z;
        const reach = s * 0.3 + settings.biteReach;
        if (dx * dx + dy * dy + dz * dz < reach * reach) {
          food.eat(k);
          hunger[j] = Math.max(0, hunger[j] - settings.nutrition);
          break;
        }
      }
    }
  }

  return {
    grid,

    /** @param {number} dt seconds (already scaled by the sim time scale) */
    update(dt) {
      if (dt <= 0) return;
      frameDt = dt;

      activeCount = 0;
      predators.length = 0;
      isActive.fill(0);
      for (const school of schools) {
        const isPredator = school.species.role === 'predator';
        for (let i = school.offset; i < school.offset + school.count; i++) {
          active[activeCount++] = i;
          isActive[i] = 1;
          if (isPredator) predators.push(i);
        }
      }
      grid.rebuild(position, active, activeCount);
      updateEpisodes(dt);

      schools.forEach((school, s) => {
        const b = school.species.boids;
        for (let i = school.offset; i < school.offset + school.count; i++) steer(i, s, b);
      });
      for (const school of schools) {
        const b = school.species.boids;
        for (let i = school.offset; i < school.offset + school.count; i++) integrate(i, b, dt);
      }
      if (food.count > 0) eatFood();
    },

    /**
     * Scares fish near (x, y, z), more the closer they are, scaled by how
     * skittish their species is. Fear then spreads through schools and fades.
     *
     * @returns {number} how many fish were scared directly
     */
    startle(x, y, z, strength = 1) {
      const radius = settings.startleRadius;
      let scared = 0;
      schools.forEach((school) => {
        const skittish = school.species.boids.skittish;
        for (let i = school.offset; i < school.offset + school.count; i++) {
          const d = Math.hypot(position[i * 3] - x, position[i * 3 + 1] - y, position[i * 3 + 2] - z);
          if (d >= radius) continue;
          const f = strength * skittish * Math.pow(1 - d / radius, 0.6);
          if (f > fear[i]) {
            fear[i] = f;
            fleeFrom.set([x, y, z], i * 3);
            scared++;
          }
        }
      });
      return scared;
    },
  };
}
