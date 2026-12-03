// render.js — everything you see. One job: draw the world (grass, asphalt,
// kerbs, start line, decor, skid marks), the cars, and the interface
// (lap counter, timer, speedometer, minimap, menus, results) — with the
// HUD kept off the road, at the screen edges.

import { SAMPLES, TRACK_NAME, TRACK_HALF_WIDTH, DECOR, CHECKPOINTS, TRACK_LENGTH } from './track.js';
import { kmh } from './cars.js';

const GRASS_A = '#3f8f3a', GRASS_B = '#377f33';
const ASPHALT = '#3a3d46', ASPHALT_EDGE = '#f5f5f5';

function fmtTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const mil = Math.floor(ms % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(mil).padStart(3, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw the track ribbon (asphalt + edges + centre dashes + kerbs + start line). */
function drawTrack(ctx) {
  const n = SAMPLES.length;
  // Asphalt: stroke the centreline thick, twice — dark border, then road.
  for (const [width, color] of [
    [TRACK_HALF_WIDTH * 2 + 14, '#20242c'],
    [TRACK_HALF_WIDTH * 2, ASPHALT],
  ]) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i <= n; i++) {
      const s = SAMPLES[i % n];
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.stroke();
  }
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.strokeStyle = ASPHALT_EDGE;
    ctx.lineWidth = 4;
    for (let i = 0; i <= n; i++) {
      const s = SAMPLES[i % n];
      const px = s.x + Math.cos(s.angle + Math.PI / 2) * TRACK_HALF_WIDTH * side;
      const py = s.y + Math.sin(s.angle + Math.PI / 2) * TRACK_HALF_WIDTH * side;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // Centre dashes.
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  for (let i = 0; i <= n; i++) {
    const s = SAMPLES[i % n];
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Red/white kerbs on the hairpin and the S-curves (samples 150-260, 300-420).
  for (const [a, b] of [[150, 260], [300, 420]]) {
    for (let i = a; i < b; i += 2) {
      const s = SAMPLES[i % n];
      const red = (Math.floor(i / 8) % 2) === 0;
      ctx.strokeStyle = red ? '#e33' : '#fff';
      ctx.lineWidth = 8;
      ctx.beginPath();
      const px = s.x + Math.cos(s.angle + Math.PI / 2) * (TRACK_HALF_WIDTH + 4);
      const py = s.y + Math.sin(s.angle + Math.PI / 2) * (TRACK_HALF_WIDTH + 4);
      const qx = s.x + Math.cos(s.angle + Math.PI / 2) * (TRACK_HALF_WIDTH + 4);
      const qy = s.y + Math.sin(s.angle + Math.PI / 2) * (TRACK_HALF_WIDTH + 4);
      const nx = SAMPLES[(i + 2) % n];
      ctx.moveTo(px, py);
      ctx.lineTo(
        nx.x + Math.cos(nx.angle + Math.PI / 2) * (TRACK_HALF_WIDTH + 4),
        nx.y + Math.sin(nx.angle + Math.PI / 2) * (TRACK_HALF_WIDTH + 4),
      );
      ctx.stroke();
      void qx; void qy;
    }
  }

  // Start / finish line: checkered band across the road at sample 0.
  const s0 = SAMPLES[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  const rows = 2, cols = 8, cell = (TRACK_HALF_WIDTH * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-7 + r * 7, -TRACK_HALF_WIDTH + c * cell, 7, cell);
    }
  }
  ctx.restore();
}

/** Grass checker + trees and rocks, drawn in world space. */
function drawGround(ctx, cam) {
  ctx.fillStyle = GRASS_A;
  ctx.fillRect(cam.x - 100, cam.y - 100, cam.w + 200, cam.h + 200);
  // Mown stripes.
  ctx.fillStyle = GRASS_B;
  const stripe = 180;
  const x0 = Math.floor((cam.x - 100) / stripe) * stripe;
  for (let x = x0; x < cam.x + cam.w + 100; x += stripe * 2) {
    ctx.fillRect(x, cam.y - 100, stripe, cam.h + 200);
  }
  for (const d of DECOR) {
    if (d.x < cam.x - 60 || d.x > cam.x + cam.w + 60 || d.y < cam.y - 60 || d.y > cam.y + cam.h + 60) continue;
    if (d.kind === 'pine') {
      ctx.fillStyle = '#1d5c26';
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - d.size);
      ctx.lineTo(d.x - d.size * 0.7, d.y + d.size * 0.6);
      ctx.lineTo(d.x + d.size * 0.7, d.y + d.size * 0.6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2c7a35';
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - d.size * 0.7);
      ctx.lineTo(d.x - d.size * 0.45, d.y + d.size * 0.3);
      ctx.lineTo(d.x + d.size * 0.45, d.y + d.size * 0.3);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** One car, drawn top-down: body silhouette, nose, spoiler, glass, number. */
export function drawCar(ctx, car, isPlayer, label) {
  const d = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  // Wheels.
  ctx.fillStyle = '#141414';
  const wl = d.length * 0.32, ww = 5;
  for (const [wx, wy] of [[-wl, -d.width / 2 - 2], [wl, -d.width / 2 - 2], [-wl, d.width / 2 - 2], [wl, d.width / 2 - 2]]) {
    ctx.fillRect(wx - 7, wy, 14, ww + 2);
  }
  // Body — silhouette differs per car (long/narrow, standard, short/wide).
  ctx.fillStyle = d.color;
  roundRect(ctx, -d.length / 2, -d.width / 2, d.length, d.width, 7);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // Nose + spoiler.
  ctx.fillStyle = d.dark;
  ctx.fillRect(d.length / 2 - 8, -d.width / 2, 8, d.width);
  ctx.fillRect(-d.length / 2 - 4, -d.width / 2 - 2, 6, d.width + 4);
  // Windshield + roof.
  ctx.fillStyle = '#20262e';
  roundRect(ctx, -d.length * 0.08, -d.width / 2 + 4, d.length * 0.22, d.width - 8, 4);
  ctx.fill();
  ctx.fillStyle = d.accent;
  roundRect(ctx, -d.length * 0.3, -d.width / 2 + 5, d.length * 0.16, d.width - 10, 3);
  ctx.fill();
  // Number / name.
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${Math.max(11, d.width - 8)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);
  ctx.restore();
  // Player marker ring so the eye finds your car in the pack.
  if (isPlayer) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(car.x, car.y, d.length * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/** Skid marks left by drifting cars (fading dark arcs). */
export function drawSkids(ctx, skids) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of skids) {
    ctx.strokeStyle = `rgba(15,15,20,${(s.life * 0.55).toFixed(2)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Speed streaks at the screen edge when the car is flat-out. */
function drawSpeedLines(ctx, w, h, speed01, shake) {
  if (speed01 < 0.55) return;
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${((speed01 - 0.55) * 0.9).toFixed(2)})`;
  ctx.lineWidth = 2;
  const n = Math.floor(speed01 * 14);
  for (let i = 0; i < n; i++) {
    const edge = i % 4;
    const t = (i * 97 + Math.floor(performance.now() / 16)) % 100 / 100;
    let x1, y1, x2, y2;
    const len = 40 + speed01 * 90;
    if (edge === 0) { x1 = t * w; y1 = 0; x2 = x1; y2 = len; }
    else if (edge === 1) { x1 = t * w; y1 = h; x2 = x1; y2 = h - len; }
    else if (edge === 2) { x1 = 0; y1 = t * h; x2 = len; y2 = y1; }
    else { x1 = w; y1 = t * h; x2 = w - len; y2 = y1; }
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.restore();
  void shake;
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(12,14,20,0.78)';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color, weight = 'bold', align = 'left') {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

/** Minimap: the whole circuit outline with a dot per car, top-right. */
function drawMinimap(ctx, x, y, w, h, cars, player) {
  panel(ctx, x, y, w, h);
  const minX = 260, maxX = 2160, minY = 260, maxY = 1300;
  const sx = (v) => x + 12 + ((v - minX) / (maxX - minX)) * (w - 24);
  const sy = (v) => y + 12 + ((v - minY) / (maxY - minY)) * (h - 24);
  ctx.save();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  SAMPLES.forEach((s, i) => { if (i === 0) ctx.moveTo(sx(s.x), sy(s.y)); else ctx.lineTo(sx(s.x), sy(s.y)); });
  ctx.closePath(); ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car === player ? '#fff' : car.def.color;
    ctx.beginPath();
    ctx.arc(sx(car.x), sy(car.y), car === player ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) { ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  ctx.restore();
  text(ctx, TRACK_NAME.toUpperCase(), x + w / 2, y + h - 10, 10, 'rgba(255,255,255,0.75)', 'bold', 'center');
}

/**
 * The race HUD: lap counter, race timer, best lap, position, speedometer.
 * All of it sits at the screen edges, off the road.
 */
function drawHUD(ctx, w, h, state) {
  const { player, cars, raceTimeMs, posMap, wrongWay } = state;
  const pos = posMap.get(player) ?? 4;
  // Top-left: lap + position.
  panel(ctx, 14, 14, 250, 92);
  text(ctx, `LAP ${Math.min(player.lap, 3)}/3`, 28, 40, 26, '#fff');
  text(ctx, `POS ${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} / ${cars.length}`, 28, 72, 20, pos === 1 ? '#ffd23f' : '#fff');
  text(ctx, 'CINDER CIRCUIT', 28, 94, 11, 'rgba(255,255,255,0.6)');
  // Top-centre: race time + best lap.
  panel(ctx, w / 2 - 130, 14, 260, 64);
  text(ctx, fmtTime(raceTimeMs), w / 2, 38, 24, '#fff', 'bold', 'center');
  text(ctx, `BEST ${fmtTime(player.bestLapMs)}`, w / 2, 62, 13, 'rgba(255,255,255,0.75)', 'bold', 'center');
  // Top-right: minimap.
  drawMinimap(ctx, w - 214, 14, 200, 132, cars, player);
  // Bottom-right: speedometer.
  panel(ctx, w - 184, h - 104, 170, 90);
  text(ctx, String(kmh(player)), w - 99, h - 66, 44, '#fff', 'bold', 'center');
  text(ctx, 'km/h', w - 99, h - 34, 13, 'rgba(255,255,255,0.7)', 'bold', 'center');
  const ratio = Math.min(1, Math.abs(player.speed) / player.def.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(w - 170, h - 20, 142, 6);
  ctx.fillStyle = player.drifting ? '#ff9a3c' : '#37d67a';
  ctx.fillRect(w - 170, h - 20, 142 * ratio, 6);
  // Bottom-left: controls + warnings.
  text(ctx, 'WASD / Arrows drive · SPACE brake · R reset · P pause', 16, h - 18, 13, 'rgba(255,255,255,0.85)');
  if (player.offTrack) text(ctx, 'OFF TRACK — SLOW!', 16, h - 44, 16, '#ffb02e');
  if (wrongWay) text(ctx, 'WRONG WAY!', w / 2, h - 120, 26, '#ff4d4d', 'bold', 'center');
  if (player.drifting) text(ctx, 'DRIFT!', w - 99, h - 118, 18, '#ff9a3c', 'bold', 'center');
}

/** Start lights: 3 red lamps, then green. Drawn centre-screen. */
function drawLights(ctx, w, h, lit, go) {
  panel(ctx, w / 2 - 110, h / 2 - 150, 220, 74);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(w / 2 - 70 + i * 70, h / 2 - 113, 24, 0, Math.PI * 2);
    ctx.fillStyle = go ? '#2fd45a' : (i < lit ? '#ff2d2d' : '#3a0d0d');
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  text(ctx, go ? 'GO!' : 'GET READY…', w / 2, h / 2 - 56, 30, go ? '#2fd45a' : '#fff', 'bold', 'center');
}

/** Title / car-select menu. Returns the clickable card rects for mouse input. */
export function drawMenu(ctx, w, h, selected, bestMs) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,18,0.55)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, 'EMBER GRAND PRIX', w / 2, h / 2 - 190, 52, '#ffd23f', 'bold', 'center');
  text(ctx, 'CINDER CIRCUIT · 3 LAPS · 4 CARS', w / 2, h / 2 - 148, 18, '#fff', 'bold', 'center');
  text(ctx, 'Pick your machine — click a card or press 1 / 2 / 3, then START.', w / 2, h / 2 - 112, 15, 'rgba(255,255,255,0.85)', 'bold', 'center');
  const cards = [];
  const cw = 250, ch = 170, gap = 24;
  const x0 = w / 2 - (cw * 3 + gap * 2) / 2;
  const y0 = h / 2 - 84;
  // Import lazily via the module passed in as `selected`'s defs list.
  const defs = selected.defs;
  defs.forEach((d, i) => {
    const x = x0 + i * (cw + gap), y = y0;
    const active = i === selected.index;
    ctx.save();
    ctx.fillStyle = active ? 'rgba(255,210,63,0.16)' : 'rgba(12,14,20,0.8)';
    ctx.strokeStyle = active ? '#ffd23f' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = active ? 3 : 1;
    roundRect(ctx, x, y, cw, ch, 12);
    ctx.fill(); ctx.stroke();
    // Car silhouette preview.
    ctx.translate(x + cw / 2, y + 62);
    ctx.fillStyle = '#141414';
    for (const [wx, wy] of [[-14, -d.width / 2 - 2], [14, -d.width / 2 - 2], [-14, d.width / 2 - 2], [14, d.width / 2 - 2]]) ctx.fillRect(wx - 6, wy, 12, 6);
    ctx.fillStyle = d.color;
    roundRect(ctx, -d.length / 2, -d.width / 2, d.length, d.width, 6);
    ctx.fill();
    ctx.fillStyle = '#20262e';
    roundRect(ctx, -6, -d.width / 2 + 4, 12, d.width - 8, 3);
    ctx.fill();
    ctx.restore();
    text(ctx, `${i + 1}. ${d.name}`, x + cw / 2, y + 112, 19, '#fff', 'bold', 'center');
    text(ctx, d.tag, x + cw / 2, y + 134, 13, d.color, 'bold', 'center');
    text(ctx, d.blurb, x + cw / 2, y + 154, 11, 'rgba(255,255,255,0.75)', 'normal', 'center');
    cards.push({ x, y, w: cw, h: ch, index: i });
  });
  const bw = 260, bh = 58;
  const bx = w / 2 - bw / 2, by = h / 2 + 118;
  ctx.save();
  ctx.fillStyle = '#ff5a2a';
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  text(ctx, '▶  START RACE', w / 2, by + bh / 2, 22, '#fff', 'bold', 'center');
  ctx.restore();
  if (bestMs) text(ctx, `Your best lap on this circuit: ${fmtTime(bestMs)}`, w / 2, by + bh + 28, 14, '#ffd23f', 'bold', 'center');
  text(ctx, 'Arrows / WASD to drive · SPACE to brake · R to reset · P to pause', w / 2, h - 26, 13, 'rgba(255,255,255,0.7)', 'normal', 'center');
  ctx.restore();
  return { cards, startButton: { x: bx, y: by, w: bw, h: bh } };
}

/** Results screen after the finish line. */
function drawResults(ctx, w, h, state) {
  const { results, player } = state;
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,16,0.72)';
  ctx.fillRect(0, 0, w, h);
  const myPos = results.findIndex((r) => r.isPlayer) + 1;
  text(ctx, myPos === 1 ? '🏆 YOU WIN!' : `FINISHED P${myPos}`, w / 2, 96, 44, myPos === 1 ? '#ffd23f' : '#fff', 'bold', 'center');
  text(ctx, 'CINDER CIRCUIT — FINAL RESULTS', w / 2, 136, 16, 'rgba(255,255,255,0.8)', 'bold', 'center');
  panel(ctx, w / 2 - 260, 168, 520, 44 + results.length * 44);
  results.forEach((r, i) => {
    const y = 196 + i * 44;
    text(ctx, `P${i + 1}`, w / 2 - 238, y, 18, r.isPlayer ? '#ffd23f' : '#fff');
    text(ctx, r.name, w / 2 - 190, y, 18, r.isPlayer ? '#ffd23f' : '#fff');
    text(ctx, r.bestLapMs ? fmtTime(r.bestLapMs) : '—', w / 2 + 60, y, 16, 'rgba(255,255,255,0.8)', 'bold', 'center');
    text(ctx, fmtTime(r.totalMs), w / 2 + 200, y, 18, '#fff', 'bold', 'center');
    if (i === 0) text(ctx, 'BEST LAP', w / 2 + 60, 176, 11, 'rgba(255,255,255,0.6)', 'bold', 'center');
  });
  const y0 = 168 + 44 + results.length * 44;
  text(ctx, `Your best lap: ${fmtTime(player.bestLapMs)}`, w / 2, y0 + 34, 18, '#ffd23f', 'bold', 'center');
  text(ctx, 'ENTER — race again   ·   M — change car', w / 2, y0 + 66, 15, 'rgba(255,255,255,0.85)', 'bold', 'center');
  ctx.restore();
}

/** Full frame: world in camera space, then screen-space HUD / menus. */
export function render(ctx, w, h, state) {
  const { player, cars, skids, mode, camera, shake } = state;
  if (!player) {
    // Menu backdrop (no race running yet): the whole circuit fitted on
    // screen, so the track's shape is visible behind the car select.
    ctx.clearRect(0, 0, w, h);
    const zoom = Math.min(w / 2500, h / 1600);
    ctx.save();
    ctx.translate(w / 2 - 1200 * zoom, h / 2 - 750 * zoom);
    ctx.scale(zoom, zoom);
    drawGround(ctx, { x: -100, y: -100, w: 2600, h: 1700 });
    drawTrack(ctx);
    ctx.restore();
    return drawMenu(ctx, w, h, state.menu, state.bestStoredMs);
  }
  const zoom = camera.zoom;
  const cx = player.x - w / 2 / zoom + (shake ? (Math.random() - 0.5) * shake : 0);
  const cy = player.y - h / 2 / zoom + (shake ? (Math.random() - 0.5) * shake : 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);
  const view = { x: cx - 60, y: cy - 60, w: w / zoom + 120, h: h / zoom + 120 };
  drawGround(ctx, view);
  drawTrack(ctx);
  drawSkids(ctx, skids);
  // Cars, slowest first so the leader draws on top.
  const order = [...cars].sort((a, b) => a.progress - b.progress);
  const names = state.names;
  for (const car of order) {
    drawCar(ctx, car, car === player, names.get(car) ?? '?');
  }
  ctx.restore();

  const speed01 = Math.min(1, Math.abs(player.speed) / player.def.topSpeed);
  drawSpeedLines(ctx, w, h, speed01);

  if (mode === 'menu') {
    return drawMenu(ctx, w, h, state.menu, state.bestStoredMs);
  }
  if (mode === 'countdown' || mode === 'racing' || mode === 'paused') {
    drawHUD(ctx, w, h, state);
    if (mode === 'countdown') drawLights(ctx, w, h, state.lightsLit, state.lightsGo);
    if (mode === 'paused') {
      ctx.fillStyle = 'rgba(8,10,16,0.6)';
      ctx.fillRect(0, 0, w, h);
      text(ctx, 'PAUSED', w / 2, h / 2 - 10, 44, '#fff', 'bold', 'center');
      text(ctx, 'P to resume · R to restart', w / 2, h / 2 + 34, 16, 'rgba(255,255,255,0.85)', 'bold', 'center');
    }
    // Lap flash messages ("LAP 2", "FINAL LAP", "FINISH!").
    if (state.flash && state.flashUntil > performance.now()) {
      text(ctx, state.flash, w / 2, h / 2 - 200, 40, '#ffd23f', 'bold', 'center');
    }
    return null;
  }
  if (mode === 'results') {
    drawHUD(ctx, w, h, state);
    drawResults(ctx, w, h, state);
    return null;
  }
  return null;
}

export { fmtTime, CHECKPOINTS, TRACK_LENGTH };
