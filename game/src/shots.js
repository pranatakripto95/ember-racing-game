// shots.js — screenshot presets. One job: given ?shot=start|race|finish,
// put the running game into that exact moment (grid + lights, mid-race
// cornering, or the results screen) so a screenshot is a real render of
// the game's own code, not a mock-up. The presets only set race state
// through the same functions the player triggers.

import { SAMPLES, TRACK_LENGTH, sampleDistance } from './track.js';

export function applyShot(game, shot) {
  const params = new URLSearchParams(location.search);
  if (shot === 'start') {
    game.startRace(0);
    game.mode = 'countdown';
    game.lightsLit = 3;
    game.countdownMs = 900;
    return true;
  }
  if (shot === 'race') {
    game.startRace(0);
    // Fast-forward: place the field mid-race on lap 2, spread through the
    // S-curves, player chasing the leader, speed high.
    game.mode = 'racing';
    game.raceTimeMs = 47250;
    const spread = [0.42, 0.46, 0.38, 0.50]; // fraction of lap ahead
    game.cars.forEach((car, i) => {
      car.lap = 2;
      car.nextCheckpoint = 9;
      const frac = spread[i];
      const idx = Math.floor(frac * SAMPLES.length);
      const s = SAMPLES[idx];
      const lat = (i % 2 === 0 ? -22 : 24) + i * 3;
      car.x = s.x + Math.cos(s.angle + Math.PI / 2) * lat;
      car.y = s.y + Math.sin(s.angle + Math.PI / 2) * lat;
      car.angle = s.angle + (i === 0 ? 0.12 : -0.06);
      car.sampleIndex = idx;
      car.vx = Math.cos(car.angle) * 330;
      car.vy = Math.sin(car.angle) * 330;
      car.speed = 330;
      car.lapStart = 24000;
      car.bestLapMs = 23500 + i * 900;
      car.progress = 1 + sampleDistance(idx) / TRACK_LENGTH;
    });
    game.player.drifting = true;
    game.player.lateral = 80;
    game.flash = 'LAP 2/3';
    game.flashUntil = performance.now() + 60000;
    // A few skid marks through the corner, as if the drift just happened.
    const p = game.player;
    for (let i = 0; i < 10; i++) {
      const bx = p.x - Math.cos(p.angle) * (30 + i * 12);
      const by = p.y - Math.sin(p.angle) * (30 + i * 12);
      game.skids.push({ x1: bx, y1: by - 10, x2: bx - 10, y2: by - 10, life: 0.9 - i * 0.05 });
    }
    return true;
  }
  if (shot === 'finish') {
    game.startRace(0);
    game.mode = 'racing';
    game.raceTimeMs = 75400;
    // Player crosses the line to win: everyone on lap 3, player just past it.
    game.cars.forEach((car, i) => {
      car.lap = 3;
      car.nextCheckpoint = 16;
      const idx = (SAMPLES.length - 40 + i * 55) % SAMPLES.length;
      const s = SAMPLES[idx];
      car.x = s.x; car.y = s.y;
      car.angle = s.angle;
      car.sampleIndex = idx;
      car.vx = Math.cos(car.angle) * 300;
      car.vy = Math.sin(car.angle) * 300;
      car.speed = 300;
      car.bestLapMs = 23100 + i * 700;
      car.lapTimes = [23800, 23400];
    });
    game.player.lap = 4; // crossed the line
    game.player.finished = true;
    game.player.finishMs = 75400;
    game.finishRace();
    return true;
  }
  return false;
}

export function shotFromQuery() {
  return new URLSearchParams(location.search).get('shot');
}
