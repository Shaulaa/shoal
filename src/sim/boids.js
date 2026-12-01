import { createSpatialGrid } from './grid.js';

const DEG = Math.PI / 180;

/** Neighbor grid cell size. Small cells keep short-sighted fish in dense schools cheap. */
const GRID_CELL = 0.5;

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
 * neighbors found through a spatial grid, plus steering away from glass,
 * sand, surface and rocks, speed and turn limits, and banking into turns.
 *
 * Each frame runs in two passes: all fish choose a steering acceleration from
 * the same snapshot, then all integrate. Avoidance gets its own force budget
 * on top of flocking, so a tight school can't push a fish into a rock.
 * Hard clamps after integration guarantee no fish ever leaves the water.
 *
 * @param {{
 *   state: ReturnType<typeof import('../fish/state.js').createFishState>,
 *   schools: { species: import('../fish/species.js').Species, offset: number, count: number }[],
 *   space: ReturnType<typeof import('./space.js').createSwimSpace>,
 *   settings: typeof import('../config.js').config.sim,
 * }} deps
 */
export function createBoids({ state, schools, space, settings }) {
  const { capacity, position, velocity, forward, size, speed, bank, cruise, wander, species: speciesOf } = state;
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
   * position) and slides around obstacles. Result is added into a[o..o+2].
   */
  function avoidance(i, b, a, o) {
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
    let ay = push(qy - (space.floorAt(qx, qz) + clearance)) - push(space.maxY - clearance - qy);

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
      }
    }

    const cruiseSpeed = b.cruiseSpeed * cruise[i];
    let ax = sepX * b.separationWeight * cruiseSpeed;
    let ay = sepY * b.separationWeight * cruiseSpeed;
    let az = sepZ * b.separationWeight * cruiseSpeed;

    if (mates > 0) {
      // Alignment: match the neighbors' average velocity.
      ax += (aliX / mates - vx) * b.alignmentWeight;
      ay += (aliY / mates - vy) * b.alignmentWeight;
      az += (aliZ / mates - vz) * b.alignmentWeight;
      // Cohesion: drift towards their center (offsets are relative to this fish).
      const pull = b.cohesionWeight / perception;
      ax += (cohX / mates) * pull * cruiseSpeed;
      ay += (cohY / mates) * pull * cruiseSpeed;
      az += (cohZ / mates) * pull * cruiseSpeed;
    }

    // Hold a personal cruising speed.
    const v = Math.hypot(vx, vy, vz);
    const speedError = (cruiseSpeed - v) * 1.5;
    ax += fx * speedError;
    ay += fy * speedError;
    az += fz * speedError;

    // Wander: a slowly drifting sideways/vertical bias gives each fish its own line.
    const w = i * 2;
    wander[w] = Math.max(-1, Math.min(1, wander[w] + (random() - 0.5) * 3 * frameDt));
    wander[w + 1] = Math.max(-1, Math.min(1, wander[w + 1] + (random() - 0.5) * 2 * frameDt));
    const wanderForce = b.wanderWeight * cruiseSpeed;
    // Right vector = up × forward (flattened).
    const rLen = Math.hypot(fz, fx) || 1;
    ax += (fz / rLen) * wander[w] * wanderForce;
    az += (-fx / rLen) * wander[w] * wanderForce;
    ay += wander[w + 1] * wanderForce * 0.4;

    // Fish like to swim level, within their species' depth band.
    ay -= vy * settings.levelOut;
    const floor = space.floorAt(px, pz);
    const column = space.maxY - floor;
    const low = floor + column * b.depth[0];
    const high = floor + column * b.depth[1];
    if (py < low) ay += (low - py) * settings.depthPull;
    else if (py > high) ay -= (py - high) * settings.depthPull;

    const o = p;
    writeClamped(accel, o, ax, ay, az, b.maxForce);
    // Avoidance on top, with its own budget.
    avoidance(i, b, avoidBuffer, 0);
    accel[o] += avoidBuffer[0];
    accel[o + 1] += avoidBuffer[1];
    accel[o + 2] += avoidBuffer[2];
  }

  /** Applies acceleration, limits, banking and hard constraints to fish i. */
  function integrate(i, b, dt) {
    const p = i * 3;
    let vx = velocity[p] + accel[p] * dt;
    let vy = velocity[p + 1] + accel[p + 1] * dt;
    let vz = velocity[p + 2] + accel[p + 2] * dt;

    let v = Math.hypot(vx, vy, vz);
    const targetSpeed = Math.min(Math.max(v, b.minSpeed), b.maxSpeed);

    const fx = forward[p];
    const fy = forward[p + 1];
    const fz = forward[p + 2];
    // Desired direction; a near-stopped fish keeps its facing.
    let dx = v > 1e-5 ? vx / v : fx;
    let dy = v > 1e-5 ? vy / v : fy;
    let dz = v > 1e-5 ? vz / v : fz;

    // Turn limit: rotate the facing towards the desired direction by at most maxTurn.
    const maxTurn = b.turnRate * DEG * dt;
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
    },
  };
}
