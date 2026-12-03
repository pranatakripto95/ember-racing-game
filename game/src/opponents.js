// opponents.js — the rival drivers and the race standings. One job: decide
// what each AI car does every frame, and turn raw track progress into a
// position (1st..4th) that stays honest for a whole race.

import { SAMPLES, TRACK_LENGTH, lateralOffset, nearestSample, sampleDistance } from './track.js';
import { stepCar } from './cars.js';

/**
 * AI drive command for one rival. The driver aims at a point ahead on the
 * centreline, brakes for corners by looking at how sharply the road bends
 * ahead, and gets a rubber-band nudge: a little faster when behind the
 * player, a little slower when far ahead — so the field stays close.
 */
export function aiDrive(car, rival, playerProgress, dt) {
  const d = car.def;
  const speed = Math.abs(car.speed);
  const lookAhead = 60 + speed * 0.55;
  const targetIdx = (car.sampleIndex + Math.round(lookAhead / 9)) % SAMPLES.length;
  const target = SAMPLES[targetIdx];
  // Each rival holds its own line through the corner (a personal offset).
  const lane = rival.lane ?? 0;
  const tx = target.x + Math.cos(target.angle + Math.PI / 2) * lane;
  const ty = target.y + Math.sin(target.angle + Math.PI / 2) * lane;

  const desired = Math.atan2(ty - car.y, tx - car.x);
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner ahead? Measure the bend between here and 1.2s up the road.
  const farIdx = (car.sampleIndex + Math.round((lookAhead + 160) / 9)) % SAMPLES.length;
  let bend = SAMPLES[farIdx].angle - SAMPLES[car.sampleIndex].angle;
  while (bend > Math.PI) bend -= Math.PI * 2;
  while (bend < -Math.PI) bend += Math.PI * 2;
  const cornerSpeed = 430 - Math.min(240, Math.abs(bend) * 380);

  // Rubber-banding: the pack never strings out.
  const gap = playerProgress - car.progress;
  const band = Math.max(-0.07, Math.min(0.13, gap / TRACK_LENGTH * 1.6));
  const targetSpeed = Math.min(
    d.topSpeed * rival.pace * (1 + band),
    Math.max(150, cornerSpeed * rival.pace),
  );

  // Gentle wobble so rivals do not drive like trains.
  rival.wobble = (rival.wobble ?? 0) + dt;
  const wobble = Math.sin(rival.wobble * 0.9 + rival.phase) * 0.08;

  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 25 ? 1 : 0;
  return { throttle, brake, steer: Math.max(-1, Math.min(1, steer + wobble)) };
}

/** Advance one AI car one frame (drive + physics + track test). */
export function stepRival(car, rival, playerProgress, dt, onTrackAt) {
  const drive = aiDrive(car, rival, playerProgress, dt);
  const near = onTrackAt(car.x, car.y, car.sampleIndex);
  stepCar(car, drive, near.dist < 58, dt);
  return car;
}

/**
 * Total race progress in "track lengths": laps completed plus distance along
 * the current lap. The single number positions are sorted by.
 */
export function raceProgress(car) {
  const done = Math.max(0, car.lap - 1);
  const along = sampleDistance(car.sampleIndex);
  // A car that just crossed the line on lap 2 sits at ~1.0, not 2.0.
  return done + along / TRACK_LENGTH + (car.finished ? 10 : 0);
}

/** Positions 1..N for the given cars, keyed by car object. */
export function positions(cars) {
  const sorted = [...cars].sort((a, b) => raceProgress(b) - raceProgress(a));
  const map = new Map();
  sorted.forEach((car, i) => map.set(car, i + 1));
  return map;
}

/** Keep a car's nearest-sample hint fresh and return its on-track distance. */
export function trackCar(car) {
  const near = nearestSample(car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.progress = raceProgress(car);
  return near;
}

/** Wrong-way check: is the car pointing against the track direction? */
export function isWrongWay(car) {
  const s = SAMPLES[car.sampleIndex];
  let diff = car.angle - s.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) > Math.PI * 0.62 && Math.abs(car.speed) > 60;
}

export { lateralOffset };
