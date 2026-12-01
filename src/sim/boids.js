import { createSpatialGrid } from './grid.js';

const DEG = Math.PI / 180;

/** Neighbor grid cell size. Small cells keep short-sighted fish in dense schools cheap. */
const GRID_CELL = 0.5;

/** How far behind the body center the mouth sits, as a share of body length. */
const MOUTH = 0.45;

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
 * surface and rocks, speed and turn limits, banking into turns, plus the
 * reactions visitors trigger: chasing food and fleeing a knock on the glass.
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
 *   settings: typeof import('../config.js').config.sim,
 * }} deps
 */
export function createBoids({ state, schools, space, food, settings }) {
  const { capacity, position, velocity, forward, size, speed, bank, cruise, wander, fear, fleeFrom } = state;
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
  // Fear after contagion, written during steering and committed after integration
  // so every fish reacts to the same snapshot.
  const fearNext = new Float32Array(capacity);
  const fleeNext = new Float32Array(capacity * 3);
  let activeCount = 0;
  let frameDt = 0;

  // Cheap per-frame randomness for wander (determinism isn't needed at runtime).
  let rng = 0x9e3779b9;
  const random = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return (rng >>> 0) / 4294967296;
  };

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
    const push = (gap) => {
      if (gap >= range) return 0;
      const t = Math.min((range - gap) / range, 3);
      return t * t;
    };

    let ax = push(qx - (space.minX + clearance)) - push(space.maxX - clearance - qx);
    let az = push(qz - (space.minZ + clearance)) - push(space.maxZ - clearance - qz);
    let ay = push(qy - (space.floorAt(qx, qz) + clearance)) - push(space.maxY - clearance - qy) * (1 - ceilingSlack);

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

  /** Nearest live pellet to (x, y, z) within `range`, or -1. */
  function nearestPellet(x, y, z, range) {
    let best = -1;
    let bestD2 = range * range;
    const pos = food.position;
    for (let k = 0; k < food.max; k++) {
      if (!food.isAlive(k)) continue;
      const dx = pos[k * 3] - x;
      const dy = pos[k * 3 + 1] - y;
      const dz = pos[k * 3 + 2] - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = k;
      }
    }
    return best;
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

    // --- Fear: own scare, or a share of the most frightened mate's ----------
    let panic = fear[i];
    let fleeSource = i;
    const caught = scaredMateFear * settings.fearContagion;
    if (caught > panic) {
      panic = caught;
      fleeSource = scaredMate;
    }
    fearNext[i] = panic;
    fleeNext[p] = fleeFrom[fleeSource * 3];
    fleeNext[p + 1] = fleeFrom[fleeSource * 3 + 1];
    fleeNext[p + 2] = fleeFrom[fleeSource * 3 + 2];
    const scared = Math.min(panic, 1);
    const calm = 1 - scared * 0.75; // frightened fish stop caring about the school

    // --- Food: head for the nearest pellet the fish can sense ---------------
    let hunting = 0;
    let wantX = 0, wantY = 0, wantZ = 0; // prettier-ignore
    let huntSpeed = 0;
    if (food.count > 0 && scared < 0.3) {
      const mx = px + fx * size[i] * MOUTH;
      const my = py + fy * size[i] * MOUTH;
      const mz = pz + fz * size[i] * MOUTH;
      const k = nearestPellet(mx, my, mz, b.foodSense);
      if (k >= 0) {
        const dx = food.position[k * 3] - mx;
        const dy = food.position[k * 3 + 1] - my;
        const dz = food.position[k * 3 + 2] - mz;
        const d = Math.hypot(dx, dy, dz) || 1e-4;
        hunting = 1;
        // Dart in, easing off over the last stretch so it doesn't overshoot.
        huntSpeed = b.maxSpeed * Math.min(1, 0.45 + d / 1.2);
        wantX = (dx / d) * huntSpeed;
        wantY = (dy / d) * huntSpeed;
        wantZ = (dz / d) * huntSpeed;
      }
    }

    const social = calm * (1 - hunting * 0.6);
    const baseCruise = b.cruiseSpeed * cruise[i];
    const cruiseSpeed = Math.max(baseCruise * (1 + scared * settings.panicSpeed), huntSpeed);

    // Separation scales with the calm cruise speed, not the hunting dash: otherwise
    // a crowd converging on a pellet pushes itself apart and nobody gets to eat.
    // Feeding fish jostle closer than usual.
    const spacing = b.separationWeight * baseCruise * (1 - hunting * 0.5);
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
      const pull = ((b.cohesionWeight * social) / perception) * cruiseSpeed;
      ax += (cohX / mates) * pull;
      ay += (cohY / mates) * pull;
      az += (cohZ / mates) * pull;
    }

    // Hold the target speed (cruise, hunting dash or panic burst).
    const v = Math.hypot(vx, vy, vz);
    const speedError = (cruiseSpeed - v) * 1.5;
    ax += fx * speedError;
    ay += fy * speedError;
    az += fz * speedError;

    // Wander: a slowly drifting sideways/vertical bias gives each fish its own line.
    const w = i * 2;
    wander[w] = Math.max(-1, Math.min(1, wander[w] + (random() - 0.5) * 3 * frameDt));
    wander[w + 1] = Math.max(-1, Math.min(1, wander[w + 1] + (random() - 0.5) * 2 * frameDt));
    const wanderForce = b.wanderWeight * cruiseSpeed * calm;
    // Right vector = up × forward (flattened).
    const rLen = Math.hypot(fz, fx) || 1;
    ax += (fz / rLen) * wander[w] * wanderForce;
    az += (-fx / rLen) * wander[w] * wanderForce;
    ay += wander[w + 1] * wanderForce * 0.4;

    // Fish like to swim level, within their species' depth band (not while chasing food).
    const settle = 1 - hunting;
    ay -= vy * settings.levelOut * settle;
    if (settle > 0) {
      const floor = space.floorAt(px, pz);
      const column = space.maxY - floor;
      const low = floor + column * b.depth[0];
      const high = floor + column * b.depth[1];
      if (py < low) ay += (low - py) * settings.depthPull * settle;
      else if (py > high) ay -= (py - high) * settings.depthPull * settle;
    }

    // Food: steer the velocity towards the pellet.
    if (hunting) {
      ax += (wantX - vx) * b.foodWeight;
      ay += (wantY - vy) * b.foodWeight;
      az += (wantZ - vz) * b.foodWeight;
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

  /** Applies acceleration, limits, banking and hard constraints to fish i. */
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
    const loY = space.floorAt(px, pz) + clearance * 0.5;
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

    // Commit fear (with contagion) and let it fade: fish calm down slowly.
    fear[i] = fearNext[i] * Math.exp(-dt / b.calmTime);
    fleeFrom[p] = fleeNext[p];
    fleeFrom[p + 1] = fleeNext[p + 1];
    fleeFrom[p + 2] = fleeNext[p + 2];
  }

  /** Pellets within reach of a fish's mouth get eaten. */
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
        const q = j * 3;
        const s = size[j];
        const dx = position[q] + forward[q] * s * MOUTH - x;
        const dy = position[q + 1] + forward[q + 1] * s * MOUTH - y;
        const dz = position[q + 2] + forward[q + 2] * s * MOUTH - z;
        const reach = s * 0.3 + settings.biteReach;
        if (dx * dx + dy * dy + dz * dz < reach * reach) {
          food.eat(k);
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
      for (const school of schools) {
        for (let i = school.offset; i < school.offset + school.count; i++) active[activeCount++] = i;
      }
      grid.rebuild(position, active, activeCount);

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
