// cars.js — the cars and how they move. One job: car definitions (three
// machines that genuinely play differently) plus the arcade physics step
// shared by the player and the AI: acceleration, steering, drift, grip,
// off-track drag, and car-to-car bumps.

// Speeds are px/s in world space; HUD converts to km/h (x0.55, so a 430 px/s
// top speed reads ~236 km/h).
export const CAR_DEFS = [
  {
    id: 'ember', name: 'Ember GT', tag: 'Balanced',
    color: '#ff5a2a', dark: '#a82e08', accent: '#ffd23f',
    topSpeed: 415, accel: 300, grip: 5.2, turn: 2.55, length: 46, width: 24,
    blurb: 'Balanced. Forgiving in the S-curves.',
  },
  {
    id: 'comet', name: 'Comet Dart', tag: 'Top speed',
    color: '#2fb7ff', dark: '#0b5e8f', accent: '#e8f7ff',
    topSpeed: 455, accel: 255, grip: 3.9, turn: 2.25, length: 52, width: 21,
    blurb: 'Fastest flat-out. Slides wide — brake early.',
  },
  {
    id: 'gecko', name: 'Gecko Grip', tag: 'Grip',
    color: '#37d67a', dark: '#0f7a3c', accent: '#123f22',
    topSpeed: 385, accel: 330, grip: 7.0, turn: 2.9, length: 40, width: 27,
    blurb: 'Sticky in corners. Slow on the straight.',
  },
];

// AI rivals, each with a pace and a driving style so the field feels alive.
export const RIVALS = [
  { name: 'BLAZE', color: '#f2c200', dark: '#8a6d00', pace: 0.985, aggression: 0.9, car: 0 },
  { name: 'CINDER', color: '#b678ff', dark: '#5e2ea6', pace: 0.955, aggression: 0.7, car: 2 },
  { name: 'ASH', color: '#ff7ab8', dark: '#9c2f62', pace: 0.925, aggression: 0.55, car: 1 },
];

export function makeCar(def, x, y, angle, sampleIndex) {
  return {
    def, x, y, angle, sampleIndex,
    vx: 0, vy: 0,           // velocity vector (drift lives here)
    steer: 0,               // smoothed steering input -1..1
    speed: 0,               // forward speed along heading
    lateral: 0,             // sideways slide, for skid marks + smoke
    offTrack: false,
    drifting: false,
    lap: 1, nextCheckpoint: 1, progress: 0,
    lapStart: 0, lastLapMs: 0, bestLapMs: 0, lapTimes: [],
    finished: false, finishMs: 0,
    skidTimer: 0,
  };
}

/**
 * One physics step. `drive` is {throttle 0..1, brake 0..1, steer -1..1}.
 * `onTrack` comes from the track test. dt is seconds.
 */
export function stepCar(car, drive, onTrack, dt) {
  const d = car.def;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const rx = -fy, ry = fx; // right vector
  // Decompose velocity into forward / lateral parts.
  let vF = car.vx * fx + car.vy * fy;
  let vL = car.vx * rx + car.vy * ry;

  const hardTurn = Math.abs(drive.steer) > 0.72 && Math.abs(vF) > 170;
  // Steering: sharper at low speed, lazier flat-out — corners reward braking.
  const speedFactor = Math.max(0.35, 1 - Math.abs(vF) / (d.topSpeed * 1.35));
  const turnRate = d.turn * speedFactor * Math.sign(vF || 1);
  car.steer += (drive.steer - car.steer) * Math.min(1, dt * 9);
  car.angle += car.steer * turnRate * dt * (hardTurn ? 1.18 : 1);

  // Recompute axes after the turn.
  const fx2 = Math.cos(car.angle), fy2 = Math.sin(car.angle);
  const rx2 = -fy2, ry2 = fx2;

  // Engine + brakes.
  const top = onTrack ? d.topSpeed : d.topSpeed * 0.52;
  if (drive.throttle > 0 && vF < top) {
    vF += d.accel * drive.throttle * (onTrack ? 1 : 0.55) * dt * (1 - Math.max(0, vF) / (top * 1.15));
  }
  if (drive.brake > 0) {
    vF -= (vF > 5 ? 620 : 260) * drive.brake * dt; // brake, or reverse from a stop
    if (vF < -110) vF = -110;
  }
  // Rolling drag + grass drag.
  vF -= vF * (onTrack ? 0.22 : 0.85) * dt;
  if (Math.abs(vF) < 4 && drive.throttle === 0 && drive.brake === 0) vF = 0;

  // Lateral grip: the road holds the car, the grass and a hard turn do not.
  // Low grip = the tail steps out = a drift you can see in the skid marks.
  let grip = d.grip * (onTrack ? 1 : 0.45);
  if (hardTurn) grip *= 0.42;
  vL -= vL * Math.min(1, grip * dt);
  car.drifting = Math.abs(vL) > 55 && Math.abs(vF) > 140;
  car.lateral = vL;

  car.vx = fx2 * vF + rx2 * vL;
  car.vy = fy2 * vF + ry2 * vL;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = vF;
  car.offTrack = !onTrack;

  // Skid-mark emitter timing.
  car.skidTimer -= dt;
  return car;
}

/** Push two overlapping cars apart and swap a little speed between them. */
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 30;
  if (dist === 0 || dist >= min) return;
  const push = (min - dist) / 2;
  const nx = dx / dist, ny = dy / dist;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const swap = 0.35;
  const avx = a.vx, avy = a.vy;
  a.vx = a.vx * (1 - swap) + b.vx * swap;
  a.vy = a.vy * (1 - swap) + b.vy * swap;
  b.vx = b.vx * (1 - swap) + avx * swap;
  b.vy = b.vy * (1 - swap) + avy * swap;
}

/** km/h shown on the speedometer. */
export function kmh(car) {
  return Math.max(0, Math.round(Math.abs(car.speed) * 0.55));
}
