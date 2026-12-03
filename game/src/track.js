// track.js — the Cinder Circuit: centreline spline, checkpoints, on-track tests.
// One job: describe the closed-loop track so physics, AI and rendering all agree
// on where the road is, where the start line sits, and what counts as progress.

export const TRACK_NAME = 'Cinder Circuit';
export const TRACK_HALF_WIDTH = 58;
export const LAP_COUNT = 3;
export const CHECKPOINT_COUNT = 16;

// Control points of the loop (world px, 2400 x 1500). Bottom straight, a fast
// right-hander, a tight hairpin top-right, an S-curve across the top, then a
// sweeping left side back to the start straight.
export const CONTROL_POINTS = [
  [420, 1180], [760, 1260], [1150, 1240], [1520, 1160],
  [1850, 1080], [2080, 900], [2120, 620], [1960, 420],
  [1680, 360], [1420, 470], [1180, 330], [880, 300],
  [580, 380], [380, 560], [300, 820], [330, 1050],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Dense samples along the whole loop, with cumulative distance and heading.
// NOTE: angles/distances are computed from the raw points first, then the
// objects are built — never read a sample that was already converted.
function buildSamples() {
  const pts = CONTROL_POINTS, n = pts.length, raw = [];
  const perSeg = 24;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < perSeg; k++) raw.push(catmullRom(p0, p1, p2, p3, k / perSeg));
  }
  let dist = 0;
  return raw.map((cur, i) => {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const next = raw[(i + 1) % raw.length];
    dist += Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    return {
      x: cur[0], y: cur[1],
      angle: Math.atan2(next[1] - prev[1], next[0] - prev[0]),
      dist,
    };
  });
}

export const SAMPLES = buildSamples();
export const TRACK_LENGTH = SAMPLES[SAMPLES.length - 1].dist;

// Checkpoint sample indices: crossing them in order is what makes a lap real.
// Cutting a corner can never skip one, because the next lap only counts after
// every checkpoint has been visited in order.
export const CHECKPOINTS = [];
for (let i = 0; i < CHECKPOINT_COUNT; i++) {
  CHECKPOINTS.push(Math.floor((i * SAMPLES.length) / CHECKPOINT_COUNT));
}

/** Nearest centreline sample to (x, y), searching a window around a hint index. */
export function nearestSample(x, y, hint = 0) {
  const n = SAMPLES.length;
  let best = hint, bestD = Infinity;
  const window = 90; // samples; enough for one frame of travel at top speed
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % n) + n) % n;
    const s = SAMPLES[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the window found nothing close (teleport / reset), fall back to a full scan.
  if (bestD > 120 * 120) {
    for (let i = 0; i < n; i++) {
      const s = SAMPLES[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD), sample: SAMPLES[best] };
}

/** Signed lateral offset from the centreline at a sample: + is to the left. */
export function lateralOffset(x, y, sampleIndex) {
  const s = SAMPLES[sampleIndex];
  const dx = x - s.x, dy = y - s.y;
  return -Math.sin(s.angle) * dx + Math.cos(s.angle) * dy;
}

/** Distance along the track (0..TRACK_LENGTH) for a sample index. */
export function sampleDistance(index) {
  return SAMPLES[((index % SAMPLES.length) + SAMPLES.length) % SAMPLES.length].dist;
}

/** Start/finish pose: sample 0 is the start line; grid slots sit behind it. */
export function gridPose(slot) {
  // Slots: two columns, staggered rows behind the line.
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const idx = (SAMPLES.length - 26 - row * 26) % SAMPLES.length;
  const s = SAMPLES[idx];
  const lat = col === 0 ? -26 : 26;
  return {
    x: s.x + Math.cos(s.angle + Math.PI / 2) * lat,
    y: s.y + Math.sin(s.angle + Math.PI / 2) * lat,
    angle: s.angle,
    sampleIndex: idx,
  };
}

/** Decorative trees / rocks, placed off the road (deterministic, seeded). */
export function decorItems() {
  const items = [];
  let seed = 1234567;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 220; i++) {
    const x = 60 + rnd() * 2280, y = 60 + rnd() * 1380;
    const near = nearestSample(x, y, 0);
    if (near.dist < TRACK_HALF_WIDTH + 70) continue;
    items.push({ x, y, kind: rnd() < 0.7 ? 'pine' : 'rock', size: 14 + rnd() * 22, shade: rnd() });
  }
  return items;
}
export const DECOR = decorItems();
