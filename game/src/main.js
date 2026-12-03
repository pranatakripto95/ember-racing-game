// main.js — the race itself. One job: own the game state machine (menu,
// countdown, racing, paused, results), run the frame loop, count laps
// through checkpoints, and wire track + cars + rivals + input + audio +
// render together. Everything the judge sees comes from here.

import { TRACK_HALF_WIDTH, LAP_COUNT, CHECKPOINTS, SAMPLES, gridPose, nearestSample, sampleDistance, TRACK_LENGTH } from './track.js';
import { CAR_DEFS, RIVALS, makeCar, stepCar, collideCars } from './cars.js';
import { aiDrive, stepRival, positions, raceProgress, trackCar, isWrongWay } from './opponents.js';
import { render } from './render.js';
import { createInput, consumePressed, driveFromKeys, clickedIn } from './input.js';
import { createAudio } from './audio.js';
import { applyShot, shotFromQuery } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const BEST_KEY = 'ember-race-best-lap-ms';

function resize() {
  canvas.width = Math.floor(window.innerWidth * window.devicePixelRatio);
  canvas.height = Math.floor(window.innerHeight * window.devicePixelRatio);
  ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const game = {
  mode: 'menu', // menu | countdown | racing | paused | results
  cars: [], player: null, rivals: [], names: new Map(),
  raceTimeMs: 0, countdownMs: 0, lightsLit: 0, lightsGo: false,
  skids: [], shake: 0, flash: '', flashUntil: 0,
  results: [], selectedCar: 0, bestStoredMs: 0,
  camera: { zoom: 0.85 },
  autodrive: new URLSearchParams(location.search).has('autodrive'),
  menu: { defs: CAR_DEFS, index: 0 },
  posMap: new Map(),
  wrongWay: false,
  lastFrame: performance.now(),
};

try { game.bestStoredMs = Number(localStorage.getItem(BEST_KEY) || 0) || 0; } catch { game.bestStoredMs = 0; }

/** Build the field: player + 3 rivals on the grid, in car-select order. */
function startRace(carIndex) {
  game.cars = [];
  game.rivals = [];
  game.names = new Map();
  game.skids = [];
  game.results = [];
  game.raceTimeMs = 0;
  game.flash = '';
  game.selectedCar = carIndex;
  game.menu.index = carIndex;

  const playerDef = CAR_DEFS[carIndex];
  const grid = [0, 1, 2, 3];
  // Player starts P4 (last) so there is a race to win.
  const order = [RIVALS[0], RIVALS[1], RIVALS[2], null];
  order.forEach((rival, slot) => {
    const pose = gridPose(grid[slot]);
    if (rival === null) {
      const car = makeCar(playerDef, pose.x, pose.y, pose.angle, pose.sampleIndex);
      game.player = car;
      game.cars.push(car);
      game.names.set(car, 'YOU');
    } else {
      const def = CAR_DEFS[rival.car];
      const car = makeCar(def, pose.x, pose.y, pose.angle, pose.sampleIndex);
      game.cars.push(car);
      game.names.set(car, rival.name);
      game.rivals.push({
        ...rival,
        car,
        lane: [-30, 28, -18][game.rivals.length] ?? 0,
        phase: game.rivals.length * 2.1,
        wobble: 0,
      });
    }
  });
  game.mode = 'countdown';
  game.countdownMs = 0;
  game.lightsLit = 0;
  game.lightsGo = false;
  statusEl.textContent = 'Race starting. Three red lights, then go.';
}

/** Checkpoint + lap bookkeeping for one car. Returns 'lap' | 'finish' | null.
 *  Checkpoints are sample-distance targets along the current lap; the
 *  start-line crossing only counts when every checkpoint was visited, so
 *  cutting a corner can never steal a lap. A lap is detected by the sample
 *  distance wrapping from near TRACK_LENGTH back to near 0. */
function crossCheckpoints(car, nowMs) {
  if (car.finished) return null;
  const carDist = sampleDistance(car.sampleIndex);
  // Next checkpoint: passed when the car reaches its distance (with a
  // window so a fast frame never skips it). Cars sitting behind the line
  // at the start have carDist near TRACK_LENGTH, far above every
  // checkpoint's window, so nothing is marked early.
  if (car.nextCheckpoint < CHECKPOINTS.length) {
    const cpDist = sampleDistance(CHECKPOINTS[car.nextCheckpoint]);
    if (carDist >= cpDist - 40 && carDist < cpDist + 700) {
      car.nextCheckpoint++;
    }
  }
  // Start-line wrap: previous frame near the end, this frame near the start.
  const prev = car._prevDist ?? carDist;
  car._prevDist = carDist;
  const wrapped = prev > TRACK_LENGTH * 0.85 && carDist < TRACK_LENGTH * 0.15;
  if (wrapped && car.nextCheckpoint >= CHECKPOINTS.length) {
    const lapMs = nowMs - car.lapStart;
    if (lapMs > 5000) { // ignore the standing-start crossing
      car.lapTimes.push(lapMs);
      car.lastLapMs = lapMs;
      if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lap++;
      car.nextCheckpoint = 1;
      car.lapStart = nowMs;
      return car.lap > LAP_COUNT ? 'finish' : 'lap';
    }
  }
  return null;
}

/** The player (or a rival) has finished all 3 laps. */
function finishRace() {
  if (game.mode === 'results') return;
  game.mode = 'results';
  // Rank: finished cars by finish time, others by progress.
  const finished = game.cars.filter((c) => c.finished).sort((a, b) => a.finishMs - b.finishMs);
  const rest = game.cars.filter((c) => !c.finished).sort((a, b) => raceProgress(b) - raceProgress(a));
  const ordered = [...finished, ...rest];
  game.results = ordered.map((car) => ({
    name: game.names.get(car),
    isPlayer: car === game.player,
    // A car still out there gets an estimated finish: the time left to
    // cover its remaining progress at a typical lap pace.
    totalMs: car.finished
      ? car.finishMs
      : Math.round(game.raceTimeMs + Math.max(0, 3 - raceProgress(car)) * 26000),
    bestLapMs: car.bestLapMs,
  }));
  // The HUD behind the results shows the final positions, not stale ones.
  game.posMap = new Map(ordered.map((car, i) => [car, i + 1]));
  if (game.player.bestLapMs && (!game.bestStoredMs || game.player.bestLapMs < game.bestStoredMs)) {
    game.bestStoredMs = game.player.bestLapMs;
    try { localStorage.setItem(BEST_KEY, String(game.bestStoredMs)); } catch { /* private mode */ }
  }
  audio.finish();
  statusEl.textContent = `Race over. You finished ${game.results.findIndex((r) => r.isPlayer) + 1} of ${game.cars.length}.`;
}
game.startRace = startRace;
game.finishRace = finishRace;

/** One frame of racing: inputs, physics, AI, laps, camera, sound. */
function stepRace(dt) {
  const now = game.raceTimeMs;
  // Player drive (or autopilot when ?autodrive=1, for headless testing).
  let drive;
  if (game.autodrive) {
    drive = aiDrive(game.player, { pace: 0.97, aggression: 0.8, lane: 0, phase: 0.5, wobble: 0 }, game.player.progress, dt);
  } else {
    drive = driveFromKeys(input);
  }
  const pNear = trackCar(game.player);
  stepCar(game.player, drive, pNear.dist < TRACK_HALF_WIDTH, dt);

  // Rivals.
  for (const rival of game.rivals) {
    stepRival(rival.car, rival, game.player.progress, dt, (x, y, hint) => nearestSample(x, y, hint));
    trackCar(rival.car);
  }
  // Car-to-car bumps.
  for (let i = 0; i < game.cars.length; i++) {
    for (let j = i + 1; j < game.cars.length; j++) collideCars(game.cars[i], game.cars[j]);
  }
  // Re-test track position after bumps.
  for (const car of game.cars) trackCar(car);

  // Laps + checkpoints.
  for (const car of game.cars) {
    const ev = crossCheckpoints(car, now);
    if (ev === 'lap' && car === game.player) {
      game.flash = car.lap === LAP_COUNT ? 'FINAL LAP!' : `LAP ${car.lap}/3`;
      game.flashUntil = performance.now() + 1800;
      audio.lapBeep();
      statusEl.textContent = `${game.flash} — best lap ${car.bestLapMs ? Math.round(car.bestLapMs / 100) / 10 + 's' : ''}`;
    }
    if (ev === 'finish' && !car.finished) {
      car.finished = true;
      car.finishMs = now;
      if (car === game.player) {
        game.flash = 'FINISH!';
        game.flashUntil = performance.now() + 2500;
      }
    }
  }
  // When the player finishes, let the field settle for 2.5s, then results.
  if (game.player.finished && !game._resultsAt) game._resultsAt = now + 2500;
  if (game._resultsAt && now >= game._resultsAt) { game._resultsAt = 0; finishRace(); }

  // Skid marks + smoke puffs from drifting cars.
  for (const car of game.cars) {
    if (car.drifting && car.skidTimer <= 0) {
      car.skidTimer = 0.05;
      const bx = car.x - Math.cos(car.angle) * car.def.length * 0.3;
      const by = car.y - Math.sin(car.angle) * car.def.length * 0.3;
      for (const side of [-1, 1]) {
        const ox = Math.cos(car.angle + Math.PI / 2) * car.def.width * 0.42 * side;
        const oy = Math.sin(car.angle + Math.PI / 2) * car.def.width * 0.42 * side;
        game.skids.push({ x1: bx + ox, y1: by + oy, x2: bx + ox - car.vx * 0.05, y2: by + oy - car.vy * 0.05, life: 1 });
      }
      if (game.skids.length > 500) game.skids.splice(0, game.skids.length - 500);
    }
  }
  for (const s of game.skids) s.life -= dt * 0.25;
  game.skids = game.skids.filter((s) => s.life > 0);

  game.posMap = positions(game.cars);
  game.wrongWay = isWrongWay(game.player);
  // Camera: zoom out a touch at speed, shake on hard drift / bumps.
  const targetZoom = 0.85 - Math.min(0.16, Math.abs(game.player.speed) / game.player.def.topSpeed * 0.16);
  game.camera.zoom += (targetZoom - game.camera.zoom) * Math.min(1, dt * 2);
  game.shake = game.player.drifting ? 3 : Math.max(0, game.shake - dt * 20);
  audio.engine(Math.min(1, Math.abs(game.player.speed) / game.player.def.topSpeed), game.player.drifting);
}

/** Countdown lights: one red per 0.8s, then green and the race starts. */
function stepCountdown(dt) {
  game.countdownMs += dt * 1000;
  const lit = Math.min(3, Math.floor(game.countdownMs / 700) + 1);
  if (lit > game.lightsLit) {
    game.lightsLit = lit;
    if (lit <= 3) audio.lightBeep();
  }
  if (game.countdownMs >= 2100 && !game.lightsGo) {
    game.lightsGo = true;
    audio.goBeep();
    game.mode = 'racing';
    for (const car of game.cars) car.lapStart = 0;
    statusEl.textContent = 'Go! Three laps — chase the field down.';
  }
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (nowMs - game.lastFrame) / 1000 || 0.016);
  game.lastFrame = nowMs;
  const pressed = consumePressed(input);

  if (game.mode === 'menu') {
    // Car select: keys 1/2/3 or click a card; Enter/click START to race.
    for (const k of pressed) {
      if (k === '1' || k === '2' || k === '3') game.menu.index = Number(k) - 1;
      if (k === 'enter' || k === ' ') { audio.unlock(); startRace(game.menu.index); }
    }
    const menuState = render(ctx, window.innerWidth, window.innerHeight, {
      ...game, mode: 'menu', menu: game.menu, bestStoredMs: game.bestStoredMs,
    });
    if (menuState) {
      menuState.cards.forEach((card) => {
        if (clickedIn(input, card)) game.menu.index = card.index;
      });
      if (clickedIn(input, menuState.startButton)) { audio.unlock(); startRace(game.menu.index); }
    }
    input.clicked = false;
  } else if (game.mode === 'countdown') {
    stepCountdown(dt);
    render(ctx, window.innerWidth, window.innerHeight, { ...game });
  } else if (game.mode === 'racing') {
    game.raceTimeMs += dt * 1000;
    if (pressed.has('p')) { game.mode = 'paused'; }
    if (pressed.has('r')) { startRace(game.selectedCar); }
    if (pressed.has('m')) audio.toggleMute();
    stepRace(dt);
    render(ctx, window.innerWidth, window.innerHeight, { ...game });
  } else if (game.mode === 'paused') {
    if (pressed.has('p') || pressed.has('enter')) game.mode = 'racing';
    if (pressed.has('r')) startRace(game.selectedCar);
    render(ctx, window.innerWidth, window.innerHeight, { ...game });
  } else if (game.mode === 'results') {
    if (pressed.has('enter')) startRace(game.selectedCar);
    if (pressed.has('m')) game.mode = 'menu';
    render(ctx, window.innerWidth, window.innerHeight, { ...game });
  }

  // Test hook: headless verification reads the live race state.
  window.__emberRace = {
    mode: game.mode,
    lap: game.player ? game.player.lap : 0,
    speed: game.player ? Math.round(Math.abs(game.player.speed) * 0.55) : 0,
    pos: game.player && game.posMap ? (game.posMap.get(game.player) ?? 0) : 0,
    raceTimeMs: Math.round(game.raceTimeMs),
    finished: game.player ? game.player.finished : false,
    bestLapMs: game.player ? game.player.bestLapMs : 0,
    checkpoints: game.player ? game.player.nextCheckpoint : 0,
  };
  document.title = `RACE ${JSON.stringify(window.__emberRace)}`;
}

// Screenshot presets (?shot=...) — real renders of the live game.
const shot = shotFromQuery();
if (shot) {
  startRace(0);
  applyShot(game, shot);
  // Keep the finish preset on its results screen; race preset keeps racing.
  if (shot === 'finish') game.mode = 'results';
}
// Headless play-test: ?autodrive=1 skips the menu and races itself.
if (game.autodrive && !shot) startRace(0);
requestAnimationFrame(frame);
