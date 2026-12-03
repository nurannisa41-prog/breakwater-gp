// Track geometry: closed Catmull-Rom splines sampled into centerline points
// carrying tangent, normal, curvature and arc length, plus nearest-point and
// point-at-distance queries used by physics, AI and rendering.
import { clamp } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function buildTrack(def) {
  const pts = def.control;
  const n = pts.length;
  const samples = [];
  const perSegment = 26;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) samples.push(catmullRom(p0, p1, p2, p3, j / perSegment));
  }
  const m = samples.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % m];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < m; i++) {
    const prev = samples[(i - 1 + m) % m];
    const cur = samples[i];
    const next = samples[(i + 1) % m];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    cur.tx = tx;
    cur.ty = ty;
    cur.nx = -ty;
    cur.ny = tx;
    cur.angle = Math.atan2(ty, tx);
  }
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 6 + m) % m];
    const b = samples[i];
    const c = samples[(i + 6) % m];
    let d = c.angle - a.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    b.curve = d / Math.max(1, Math.hypot(c.x - a.x, c.y - a.y));
  }
  return { ...def, samples, length, count: m };
}

export function nearestOnTrack(track, x, y, hint = 0) {
  const m = track.count;
  const window = 90;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % m) + m) % m;
    const p = track.samples[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = track.samples[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, dist: Math.sqrt(bestD), lateral, sample: p };
}

export function pointAt(track, s, lateral = 0) {
  const m = track.count;
  const wrapped = (((s % track.length) + track.length) % track.length);
  let lo = 0;
  let hi = m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const p = track.samples[lo];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: p.angle, index: lo, curve: p.curve };
}

export function maxCurveAhead(track, index, ahead) {
  let worst = 0;
  const m = track.count;
  for (let k = 0; k < ahead; k++) {
    const c = Math.abs(track.samples[(index + k) % m].curve);
    if (c > worst) worst = c;
  }
  return worst;
}

export function cornerSpeedLimit(curve) {
  return clamp(420 - Math.abs(curve) * 5200, 118, 420);
}

export const TRACK_DEFS = [
  {
    id: 'breakwater',
    name: 'BREAKWATER LOOP',
    width: 148,
    runoff: 'wall',
    world: { w: 2500, h: 1700 },
    theme: { ground: '#0e4d64', groundAlt: '#0b4257', apron: '#e6e1d6', road: '#1c2025', roadEdge: '#f7f7f2', kerbA: '#e84a27', kerbB: '#f7f7f2', barrier: '#3d4a55' },
    startIndex: 30,
    control: [
      { x: 700, y: 1280 }, { x: 1050, y: 1320 }, { x: 1420, y: 1280 }, { x: 1750, y: 1150 },
      { x: 2050, y: 980 }, { x: 2150, y: 720 }, { x: 2050, y: 480 }, { x: 1780, y: 350 },
      { x: 1500, y: 420 }, { x: 1280, y: 560 }, { x: 1080, y: 480 }, { x: 880, y: 330 },
      { x: 620, y: 300 }, { x: 420, y: 430 }, { x: 360, y: 680 }, { x: 470, y: 900 },
      { x: 430, y: 1120 }, { x: 540, y: 1240 },
    ],
  },
  {
    id: 'saltflat',
    name: 'SALTFLAT SWITCHBACK',
    width: 168,
    runoff: 'dust',
    world: { w: 2500, h: 1700 },
    theme: { ground: '#efe6d5', groundAlt: '#e7dbc4', apron: '#c97a42', road: '#774c28', roadEdge: '#f7f7f2', kerbA: '#e84a27', kerbB: '#f7f7f2', barrier: '#a06a3c' },
    startIndex: 16,
    control: [
      { x: 650, y: 1300 }, { x: 1000, y: 1240 }, { x: 1250, y: 1080 }, { x: 1180, y: 860 },
      { x: 1420, y: 700 }, { x: 1750, y: 760 }, { x: 2050, y: 620 }, { x: 2120, y: 380 },
      { x: 1900, y: 240 }, { x: 1550, y: 300 }, { x: 1300, y: 200 }, { x: 980, y: 260 },
      { x: 760, y: 430 }, { x: 520, y: 380 }, { x: 380, y: 560 }, { x: 480, y: 800 },
      { x: 380, y: 1020 }, { x: 470, y: 1220 },
    ],
  },
];
