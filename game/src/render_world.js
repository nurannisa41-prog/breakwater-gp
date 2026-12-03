// World rendering: the whole circuit is pre-baked once into an offscreen
// canvas (ground, apron, road ribbon, kerbs, dashes, checkered start line,
// brake boards, grid boxes, bridge shadow, scenery). The start gantry is
// drawn per-frame so its light pods can change state.
import { PALETTE as P } from './config.js';
import { cornerSpeedLimit } from './tracks.js';

// Corner catalogue: local curvature maxima above the brake-board threshold,
// spaced apart so one bend yields one apex. inside follows the staging
// convention (curve > 0 turns toward -normal).
export function findCorners(track) {
  const s = track.samples;
  const corners = [];
  for (let i = 0; i < s.length; i++) {
    const c = Math.abs(s[i].curve);
    if (c < 0.0028) continue;
    const prev = Math.abs(s[(i - 14 + s.length) % s.length].curve);
    const next = Math.abs(s[(i + 14) % s.length].curve);
    if (c < prev || c < next) continue;
    if (corners.length && i - corners[corners.length - 1].idx < 45) continue;
    corners.push({ idx: i, s: s[i].s, curve: s[i].curve, inside: s[i].curve > 0 ? -1 : 1 });
  }
  return corners;
}

function roadPath(ctx, track, lateralOffset = 0) {
  const s = track.samples;
  ctx.beginPath();
  for (let i = 0; i < s.length; i++) {
    const p = s[i];
    const x = p.x + p.nx * lateralOffset;
    const y = p.y + p.ny * lateralOffset;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function strokeRoad(ctx, track, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  roadPath(ctx, track);
  ctx.stroke();
}

export function bakeTrack(track) {
  const { w, h } = track.world;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const T = track.theme;

  ctx.fillStyle = T.ground;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = T.groundAlt;
  for (let i = 0; i < 46; i++) {
    const x = (i * 613) % w;
    const y = (i * 389) % h;
    ctx.beginPath();
    ctx.ellipse(x, y, 120 + (i % 5) * 40, 40 + (i % 3) * 22, i, 0, Math.PI * 2);
    ctx.fill();
  }
  if (track.id === 'breakwater') {
    // Ocean depth: darker offshore water at the far corners shading into
    // bright turquoise shallows that hug the causeway, so the circuit
    // sits in graded water instead of a flat fill.
    const depth = ctx.createLinearGradient(0, 0, w, h);
    depth.addColorStop(0, 'rgba(4,32,48,0.34)');
    depth.addColorStop(0.5, 'rgba(4,32,48,0.05)');
    depth.addColorStop(1, 'rgba(3,26,42,0.30)');
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, w, h);
    strokeRoad(ctx, track, track.width + 250, 'rgba(58,168,182,0.16)');
    strokeRoad(ctx, track, track.width + 140, 'rgba(112,212,204,0.13)');
    ctx.strokeStyle = 'rgba(247,247,242,0.14)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 60; i++) {
      const x = (i * 337) % w;
      const y = (i * 271) % h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 26, y - 8, x + 54, y);
      ctx.stroke();
    }
  } else {
    drawSaltCracks(ctx, track);
    drawMesas(ctx, track);
  }

  strokeRoad(ctx, track, track.width + 64, T.apron);
  strokeRoad(ctx, track, track.width + 30, T.barrier);
  strokeRoad(ctx, track, track.width + 16, T.roadEdge);
  strokeRoad(ctx, track, track.width, T.road);

  // Golden-hour sheen on the road surface: two soft warm diagonal light
  // passes stroked along the ribbon plus a faint deterministic speckle,
  // all under the kerbs and dashes so markings stay crisp. Low sun from
  // the upper left, matching the cast shadows and car rim light.
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255,196,110,0.13)');
  sheen.addColorStop(0.45, 'rgba(255,196,110,0.03)');
  sheen.addColorStop(0.75, 'rgba(255,210,140,0.09)');
  sheen.addColorStop(1, 'rgba(255,196,110,0.02)');
  strokeRoad(ctx, track, track.width * 0.64, sheen);
  strokeRoad(ctx, track, track.width * 0.3, 'rgba(255,214,150,0.06)');
  for (let i = 0; i < track.samples.length; i += 3) {
    const p = track.samples[i];
    const lat = ((i * 37) % 61) / 61 - 0.5;
    const x = p.x + p.nx * lat * track.width * 0.8;
    const y = p.y + p.ny * lat * track.width * 0.8;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 3, 2);
  }

  const s = track.samples;
  const halfW = track.width / 2;
  for (let i = 0; i < s.length; i += 2) {
    const p = s[i];
    const seg = Math.floor(p.s / 46) % 2 === 0;
    ctx.fillStyle = seg ? T.kerbA : T.kerbB;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(p.x + p.nx * side * (halfW - 4), p.y + p.ny * side * (halfW - 4));
      ctx.rotate(p.angle);
      ctx.fillRect(-16, -7, 32, 14);
      // Warm sun rim along the kerb's lit edge and a hairline shade at
      // its foot: the same upper-left sun as the car rim light, so the
      // kerbs catch light instead of reading as flat paint.
      ctx.fillStyle = 'rgba(255,216,150,0.55)';
      ctx.fillRect(-16, -7, 32, 2.4);
      ctx.fillStyle = 'rgba(20,16,10,0.20)';
      ctx.fillRect(-16, 5.2, 32, 1.8);
      ctx.restore();
    }
  }

  ctx.setLineDash([26, 30]);
  strokeRoad(ctx, track, 5, 'rgba(247,247,242,0.75)');
  ctx.setLineDash([]);

  drawRacingLine(ctx, track);
  drawStartLine(ctx, track);
  drawBrakeBoards(ctx, track);
  drawBrakingRubber(ctx, track);
  drawChevronBoards(ctx, track);
  if (track.id === 'breakwater') drawBridgeShadow(ctx, track);
  drawScenery(ctx, track);
  if (track.id === 'breakwater') drawHarbor(ctx, track);
  // Golden-hour wash over the whole baked scene: warm light raking in
  // from the upper left, cooler shade pooling at the far corner, so the
  // circuit sits in late-afternoon light instead of flat noon.
  const wash = ctx.createLinearGradient(0, 0, w, h);
  wash.addColorStop(0, 'rgba(255,170,80,0.10)');
  wash.addColorStop(0.5, 'rgba(255,170,80,0.02)');
  wash.addColorStop(1, 'rgba(40,60,110,0.08)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
  return c;
}

// The rubbered-in racing line through every corner: outside entry,
// inside apex, outside exit. On Breakwater it is a dark polished groove
// in the asphalt; on Saltflat the same path is worn into dual rutted
// tire tracks with a pale ridge between them.
function drawRacingLine(ctx, track) {
  const s = track.samples;
  const halfW = track.width / 2;
  const step = track.length / s.length;
  const latAt = (corner, d) => {
    // d: metres from apex, -320..+260. Smooth outside->inside->outside.
    const t = (d + 320) / 580;
    const swing = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
    return corner.inside * ((halfW - 30) - swing * (2 * halfW - 56));
  };
  for (const corner of findCorners(track)) {
    const pts = [];
    for (let d = -320; d <= 260; d += 14) {
      const idx = (((corner.idx + Math.round(d / step)) % s.length) + s.length) % s.length;
      const p = s[idx];
      const lat = latAt(corner, d);
      pts.push({ x: p.x + p.nx * lat, y: p.y + p.ny * lat, nx: p.nx, ny: p.ny });
    }
    const trace = (off) => {
      ctx.beginPath();
      pts.forEach((q, i) => {
        const x = q.x + q.nx * off;
        const y = q.y + q.ny * off;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (track.id === 'breakwater') {
      ctx.strokeStyle = 'rgba(5,8,12,0.15)';
      ctx.lineWidth = 30;
      trace(0);
      ctx.strokeStyle = 'rgba(5,8,12,0.13)';
      ctx.lineWidth = 15;
      trace(0);
    } else {
      // Saltflat wear stays faint: a whisper of polished line so the
      // skidmarks, brake boards and kerbs keep the contrast.
      ctx.strokeStyle = 'rgba(240,220,180,0.16)';
      ctx.lineWidth = 6;
      trace(0);
      ctx.strokeStyle = 'rgba(88,52,22,0.15)';
      ctx.lineWidth = 4;
      trace(-10);
      trace(10);
    }
  }
}

// White/red chevron boards on posts guarding the outside of every
// corner apex: a blind-corner warning that also marks the turn
// direction at thumbnail scale.
function drawChevronBoards(ctx, track) {
  const s = track.samples;
  const halfW = track.width / 2;
  for (const corner of findCorners(track)) {
    // Sit just past the apex so the board never stacks on a brake board.
    const p = s[(corner.idx + 27) % s.length];
    const side = -corner.inside;
    const x = p.x + p.nx * side * (halfW + 42);
    const y = p.y + p.ny * side * (halfW + 42);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.angle);
    ctx.fillStyle = 'rgba(10,16,22,0.32)';
    ctx.fillRect(-19 + 4, -13 + 5, 38, 26);
    ctx.fillStyle = '#3a454f';
    ctx.fillRect(-2.4, 12, 4.8, 12);
    ctx.fillStyle = '#f7f7f2';
    ctx.fillRect(-19, -13, 38, 26);
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-19, -13, 38, 26);
    ctx.strokeStyle = '#e84a27';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    const dir = corner.inside > 0 ? 1 : -1;
    for (const cx of [-9, 2]) {
      ctx.beginPath();
      ctx.moveTo(cx - dir * 4, -7);
      ctx.lineTo(cx + dir * 4, 0);
      ctx.lineTo(cx - dir * 4, 7);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Faint paired rubber lines laid down on every corner approach: the racing
// line sweeps from the outside of the entry to the inside kerb at the apex,
// so a still frame shows where cars brake and turn in.
function drawBrakingRubber(ctx, track) {
  const s = track.samples;
  const halfW = track.width / 2;
  const step = track.length / s.length;
  ctx.fillStyle = 'rgba(8,10,14,0.16)';
  for (const corner of findCorners(track)) {
    for (let d = -175; d <= -15; d += 9) {
      const t = (d + 175) / 160;
      const idx = (((corner.idx + Math.round(d / step)) % s.length) + s.length) % s.length;
      const p = s[idx];
      const lat = corner.inside * (-(halfW - 34) + t * (2 * halfW - 60));
      for (const wheel of [-9, 9]) {
        ctx.save();
        ctx.translate(p.x + p.nx * (lat + wheel), p.y + p.ny * (lat + wheel));
        ctx.rotate(p.angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

// Painted apex target strip on the inside kerb of every corner. Amber by
// default; it flips bright green while the player is on the approach inside
// the optimal braking band (the same speed window that arms Apex Surge in
// physics) or while a surge is already running.
export function drawApexZones(ctx, track, player) {
  const s = track.samples;
  const halfW = track.width / 2;
  const playerS = s[player.trackIndex] ? s[player.trackIndex].s : 0;
  for (const corner of findCorners(track)) {
    let rel = playerS - corner.s;
    if (rel > track.length / 2) rel -= track.length;
    if (rel < -track.length / 2) rel += track.length;
    const approaching = rel > -270 && rel < 70;
    const inBand = Math.abs(player.speed) > 90 && Math.abs(player.speed) <= cornerSpeedLimit(corner.curve) * 1.05;
    const live = player.surgeT > 0 || (approaching && inBand);
    const fill = live ? 'rgba(84,255,164,1)' : 'rgba(255,176,32,0.9)';
    const glow = live ? 'rgba(84,255,164,0.38)' : 'rgba(255,176,32,0.22)';
    for (let k = -13; k <= 13; k++) {
      const p = s[(((corner.idx + k) % s.length) + s.length) % s.length];
      ctx.save();
      ctx.translate(p.x + p.nx * corner.inside * (halfW - 8), p.y + p.ny * corner.inside * (halfW - 8));
      ctx.rotate(p.angle);
      ctx.fillStyle = glow;
      ctx.fillRect(-11, -12, 22, 24);
      ctx.fillStyle = fill;
      ctx.fillRect(-8, -6, 16, 12);
      if (live) {
        // White-hot core down the strip's centre so the live apex
        // target pops at thumbnail size.
        ctx.fillStyle = 'rgba(235,255,244,0.85)';
        ctx.fillRect(-8, -1.6, 16, 3.2);
      }
      ctx.restore();
    }
  }
}

function drawStartLine(ctx, track) {
  const p = track.samples[track.startIndex];
  const halfW = track.width / 2;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const sq = 13;
  for (let r = 0; r < 3; r++) {
    for (let cx = -halfW; cx < halfW; cx += sq) {
      ctx.fillStyle = (Math.round(cx / sq) + r) % 2 === 0 ? '#14181d' : '#f7f7f2';
      ctx.fillRect(-r * sq - sq / 2, cx, sq, sq);
    }
  }
  ctx.restore();
}

function drawBrakeBoards(ctx, track) {
  const s = track.samples;
  const halfW = track.width / 2;
  for (let i = 0; i < s.length; i += 4) {
    const p = s[i];
    if (Math.abs(p.curve) < 0.005) continue;
    const ahead = s[(i + 30) % s.length];
    if (Math.abs(ahead.curve) > 0.005) continue;
    for (const [dist, label] of [[150, '150'], [90, '100'], [40, '50']]) {
      const idx = (((i - Math.round(dist / 7)) % s.length) + s.length) % s.length;
      const b = s[idx];
      const side = b.curve > 0 ? 1 : -1;
      const x = b.x + b.nx * side * (halfW + 26);
      const y = b.y + b.ny * side * (halfW + 26);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b.angle);
      ctx.fillStyle = '#f7f7f2';
      ctx.fillRect(-20, -13, 40, 26);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-20, -13, 40, 26);
      ctx.fillStyle = '#e84a27';
      ctx.font = 'bold 15px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }
    i += 60;
  }
}

// Starting-grid boxes are drawn per-frame (not baked) so they only show
// while the grid is live: title, countdown and the first moments after
// GO. Once the race is under way the paint would just clutter the road.
export function drawGridBoxes(ctx, track) {
  const s = track.samples;
  ctx.strokeStyle = 'rgba(247,247,242,0.9)';
  ctx.lineWidth = 3.4;
  for (let row = 0; row < 3; row++) {
    for (const side of [-1, 1]) {
      const back = 60 + row * 74;
      const idx = (((track.startIndex - Math.round(back / 7)) % s.length) + s.length) % s.length;
      const p = s[idx];
      ctx.save();
      ctx.translate(p.x + p.nx * side * (track.width / 4), p.y + p.ny * side * (track.width / 4));
      ctx.rotate(p.angle);
      ctx.strokeRect(-30, -18, 60, 36);
      ctx.restore();
    }
  }
}

function drawBridgeShadow(ctx, track) {
  const s = track.samples;
  const p = s[Math.floor(s.length * 0.38)];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.fillStyle = 'rgba(10,30,42,0.35)';
  ctx.fillRect(-46, -track.width / 2 - 90, 92, track.width + 180);
  ctx.fillStyle = '#cfc7b4';
  ctx.fillRect(-52, -track.width / 2 - 96, 104, 26);
  ctx.fillRect(-52, track.width / 2 + 70, 104, 26);
  ctx.fillStyle = '#e6e1d6';
  ctx.fillRect(-52, -track.width / 2 - 96, 104, 8);
  // Truss diagonals + railing posts on both bridge decks so the crossing
  // reads as a raised structure throwing the shadow below it.
  ctx.strokeStyle = '#8f8266';
  ctx.lineWidth = 3;
  for (const deckY of [-track.width / 2 - 83, track.width / 2 + 83]) {
    for (let x = -48; x < 48; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, deckY - 9);
      ctx.lineTo(x + 16, deckY + 9);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#6e6250';
  for (let x = -50; x <= 50; x += 12.5) {
    ctx.fillRect(x - 1.5, -track.width / 2 - 99, 3, 8);
    ctx.fillRect(x - 1.5, track.width / 2 + 91, 3, 8);
  }
  ctx.restore();
}

function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function minDistToTrack(track, x, y) {
  let best = Infinity;
  for (let i = 0; i < track.samples.length; i += 3) {
    const p = track.samples[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// Salt-crust crack decals: pale polygonal plates scattered over the flats.
// Drawn in the ground phase, so the road ribbon covers any overlap.
function drawSaltCracks(ctx, track) {
  const { w, h } = track.world;
  const rng = seededRng(20261203);
  ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    const r = 16 + rng() * 34;
    const n = 5 + Math.floor(rng() * 3);
    const rot = rng() * Math.PI * 2;
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const a = rot + (k / n) * Math.PI * 2;
      const rr = r * (0.7 + rng() * 0.5);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr * 0.72;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,252,244,0.20)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,160,116,0.45)';
    ctx.stroke();
  }
}

// Red-rock mesas with cast shadows at fixed spots beside the circuit.
// A candidate is skipped if it would crowd any part of the road.
function drawMesas(ctx, track) {
  const s = track.samples;
  const halfW = track.width / 2;
  const spots = [
    { frac: 0.14, side: -1, dist: 330, r: 120 },
    { frac: 0.36, side: 1, dist: 360, r: 95 },
    { frac: 0.58, side: -1, dist: 310, r: 140 },
    { frac: 0.80, side: 1, dist: 340, r: 105 },
    { frac: 0.94, side: -1, dist: 300, r: 85 },
  ];
  // One formation inside the tightest hairpin's infield so the apex
  // shot carries the stepped mesas behind the action.
  let apexIdx = 0;
  for (let i = 0; i < s.length; i++) {
    if (Math.abs(s[i].curve) > Math.abs(s[apexIdx].curve)) apexIdx = i;
  }
  spots.push({
    frac: apexIdx / s.length,
    side: s[apexIdx].curve > 0 ? -1 : 1,
    dist: 360,
    r: 115,
  });
  for (const spot of spots) {
    const p = s[Math.floor(s.length * spot.frac)];
    const x = p.x + p.nx * spot.side * spot.dist;
    const y = p.y + p.ny * spot.side * spot.dist;
    if (x < 60 || y < 60 || x > track.world.w - 60 || y > track.world.h - 60) continue;
    if (minDistToTrack(track, x, y) < halfW + spot.r + 46) continue;
    // Cast shadow pooling down-right of the formation.
    ctx.fillStyle = 'rgba(122,84,44,0.34)';
    ctx.beginPath();
    ctx.ellipse(x + spot.r * 0.40, y + spot.r * 0.36, spot.r * 1.04, spot.r * 0.64, 0.4, 0, Math.PI * 2);
    ctx.fill();
    // Three stepped plateau tiers, each offset toward the sun and
    // lighter than the one below: dark cliff base, mid terrace, sunlit
    // cap. A shaded cliff-face arc on the lower-right of each tier
    // sells the vertical drop between levels.
    const tiers = [
      { dx: 0.10, dy: 0.09, sc: 1.0, fill: '#8a4526', cliff: 'rgba(70,32,14,0.65)' },
      { dx: 0.02, dy: 0.01, sc: 0.8, fill: '#b05c33', cliff: 'rgba(96,44,18,0.6)' },
      { dx: -0.07, dy: -0.07, sc: 0.57, fill: '#d98d54', cliff: 'rgba(122,60,30,0.55)' },
    ];
    for (const tier of tiers) {
      const tx = x + spot.r * tier.dx;
      const ty = y + spot.r * tier.dy;
      const rx = spot.r * tier.sc;
      const ry = spot.r * 0.64 * tier.sc;
      ctx.fillStyle = tier.fill;
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx, ry, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = tier.cliff;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx * 0.97, ry * 0.97, 0.4, 0.1, Math.PI * 0.85);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,160,0.68)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx * 0.97, ry * 0.97, 0.4, Math.PI * 1.05, Math.PI * 1.75);
      ctx.stroke();
    }
    ctx.fillStyle = '#eec088';
    ctx.beginPath();
    ctx.ellipse(x - spot.r * 0.11, y - spot.r * 0.13, spot.r * 0.34, spot.r * 0.17, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Canyon bluff balancing the hairpin frame's upper-right beige: a
  // low, wide two-tier plateau edge anchored off the apex so the
  // Saltflat shot carries red-rock framing on both sides. Same
  // road-clearance guard as the mesas.
  const ap = s[apexIdx];
  const bx = ap.x + 632;
  const by = ap.y - 115;
  const br = 82;
  if (minDistToTrack(track, bx, by) >= halfW + br + 46) {
    ctx.fillStyle = 'rgba(122,84,44,0.32)';
    ctx.beginPath();
    ctx.ellipse(bx + br * 0.38, by + br * 0.34, br * 1.18, br * 0.6, 0.25, 0, Math.PI * 2);
    ctx.fill();
    const bluffTiers = [
      { dx: 0.06, dy: 0.06, sc: 1.0, fill: '#9c4e2a', cliff: 'rgba(78,38,16,0.6)' },
      { dx: -0.05, dy: -0.05, sc: 0.72, fill: '#c9753f', cliff: 'rgba(110,52,22,0.55)' },
    ];
    for (const tier of bluffTiers) {
      const tx = bx + br * tier.dx;
      const ty = by + br * tier.dy;
      const rx = br * 1.22 * tier.sc;
      const ry = br * 0.58 * tier.sc;
      ctx.fillStyle = tier.fill;
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx, ry, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = tier.cliff;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx * 0.97, ry * 0.97, 0.25, 0.1, Math.PI * 0.85);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,222,164,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx * 0.97, ry * 0.97, 0.25, Math.PI * 1.05, Math.PI * 1.75);
      ctx.stroke();
    }
    ctx.fillStyle = '#f0c48c';
    ctx.beginPath();
    ctx.ellipse(bx - br * 0.12, by - br * 0.14, br * 0.42, br * 0.16, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Tire-wall stacks guarding the outside of the tightest hairpin.
function drawTireWalls(ctx, track) {
  const s = track.samples;
  const halfW = track.width / 2;
  let apex = 0;
  for (let i = 0; i < s.length; i++) {
    if (Math.abs(s[i].curve) > Math.abs(s[apex].curve)) apex = i;
  }
  const side = s[apex].curve > 0 ? 1 : -1;
  for (let k = -21; k <= 21; k += 7) {
    const p = s[(((apex + k) % s.length) + s.length) % s.length];
    const bx = p.x + p.nx * side * (halfW + 74);
    const by = p.y + p.ny * side * (halfW + 74);
    for (let t = 0; t < 3; t++) {
      const x = bx + Math.cos(p.angle) * (t - 1) * 17;
      const y = by + Math.sin(p.angle) * (t - 1) * 17;
      // Shaded tire: ground shadow, dark rubber body, sunlit top-left
      // shoulder arc and a small hub, so stacks read as tires not rings.
      ctx.fillStyle = 'rgba(90,58,28,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 4, 11.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#23282e';
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(247,247,242,0.55)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x, y, 8.6, Math.PI * 0.85, Math.PI * 1.65);
      ctx.stroke();
      ctx.strokeStyle = '#39434c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 5.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#5a6772';
      ctx.beginPath();
      ctx.arc(x - 1, y - 1, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawScenery(ctx, track) {
  const s = track.samples;
  const halfW = track.width / 2;
  for (let i = 0; i < s.length; i += 37) {
    const p = s[i];
    const side = (i / 37) % 2 === 0 ? 1 : -1;
    const x = p.x + p.nx * side * (halfW + 95 + (i % 50));
    const y = p.y + p.ny * side * (halfW + 95 + (i % 50));
    if (track.id === 'breakwater') {
      ctx.fillStyle = '#d8d0bd';
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b7ab8e';
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#b98a52';
      ctx.beginPath();
      ctx.ellipse(x, y, 22, 11, i, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (track.id === 'saltflat') drawTireWalls(ctx, track);
  if (track.id === 'breakwater') {
    const p = s[Math.floor(s.length * 0.55)];
    const x = p.x + p.nx * (halfW + 150);
    const y = p.y + p.ny * (halfW + 150);
    ctx.fillStyle = '#f7f7f2';
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e84a27';
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Breakwater harbour dressing, all off the road corridor: foam crest lines
// lapping the breakwater wall on both sides, a marina pier with moored
// boats on the inner harbour by the start straight, and a spectator
// grandstand with pit canopy beside the gantry. Every piece carries a
// directional cast shadow (sun from the upper left) matching the cars.
function drawHarbor(ctx, track) {
  const s = track.samples;
  const halfW = track.width / 2;
  // Vertical sea-wall: a concrete band with a lit top edge and a dark
  // waterline face dropping into the harbour on both sides of the
  // circuit, so the road reads as a raised causeway over the water.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#46525e';
    ctx.lineWidth = 15;
    ctx.lineJoin = 'round';
    roadPath(ctx, track, side * (halfW + 41));
    ctx.stroke();
    ctx.strokeStyle = '#2c3944';
    ctx.lineWidth = 5;
    roadPath(ctx, track, side * (halfW + 47));
    ctx.stroke();
    ctx.strokeStyle = '#e6e1d6';
    ctx.lineWidth = 3.4;
    roadPath(ctx, track, side * (halfW + 34.5));
    ctx.stroke();
    // Golden sun rim raking along the wall's lit top edge.
    ctx.strokeStyle = 'rgba(255,214,150,0.62)';
    ctx.lineWidth = 2.2;
    roadPath(ctx, track, side * (halfW + 36.5));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,232,190,0.30)';
    ctx.lineWidth = 1.1;
    roadPath(ctx, track, side * (halfW + 38.6));
    ctx.stroke();
  }
  // Foam crests just outside the apron, wobbling along both walls.
  ctx.strokeStyle = 'rgba(247,247,242,0.55)';
  ctx.lineWidth = 3.4;
  for (const side of [-1, 1]) {
    for (let i = 0; i < s.length; i += 3) {
      const p = s[i];
      const off = side * (halfW + 47 + Math.sin(i * 0.55 + side) * 5);
      const x = p.x + p.nx * off;
      const y = p.y + p.ny * off;
      ctx.beginPath();
      ctx.moveTo(x - p.tx * 13, y - p.ty * 13);
      ctx.quadraticCurveTo(x + p.nx * side * 4, y + p.ny * side * 4, x + p.tx * 13, y + p.ty * 13);
      ctx.stroke();
    }
  }
  // Inner-harbour side at the start straight: toward the circuit centroid.
  const start = s[track.startIndex];
  let cx = 0;
  let cy = 0;
  for (const p of s) { cx += p.x; cy += p.y; }
  cx /= s.length;
  cy /= s.length;
  const inner = (cx - start.x) * start.nx + (cy - start.y) * start.ny > 0 ? 1 : -1;

  // Marina pier with moored boats, anchored off the start straight.
  const pier = s[(track.startIndex + 26) % s.length];
  const px = pier.x + pier.nx * inner * (halfW + 165);
  const py = pier.y + pier.ny * inner * (halfW + 165);
  if (minDistToTrack(track, px, py) > halfW + 95) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pier.angle);
    ctx.fillStyle = 'rgba(8,26,36,0.30)';
    ctx.fillRect(-96, -24, 208, 60);
    ctx.fillStyle = '#9a774e';
    ctx.fillRect(-102, -30, 208, 60);
    ctx.strokeStyle = 'rgba(70,48,26,0.75)';
    ctx.lineWidth = 2;
    for (let x = -94; x < 104; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, -30);
      ctx.lineTo(x, 30);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e5233';
    ctx.fillRect(-102, -30, 208, 5);
    ctx.fillRect(-102, 25, 208, 5);
    // Sun rim on the deck's lit edge and a warm sheen across the planks.
    ctx.fillStyle = 'rgba(255,216,150,0.6)';
    ctx.fillRect(-102, -30, 208, 2);
    ctx.fillStyle = 'rgba(255,205,130,0.14)';
    ctx.fillRect(-102, -26, 208, 20);
    for (const postX of [-96, -34, 28, 96]) {
      ctx.fillStyle = '#5d4429';
      ctx.beginPath();
      ctx.arc(postX, -27, 4, 0, Math.PI * 2);
      ctx.arc(postX, 27, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    const hulls = ['#f7f7f2', '#e84a27', '#1c6dd9', '#ffd166'];
    for (let b = 0; b < 4; b++) {
      const bx = -72 + b * 48;
      const by = b % 2 ? 47 : -47;
      // Wake ripples lapping each moored hull: two pale rings widening
      // into the harbour water.
      ctx.strokeStyle = 'rgba(230,250,246,0.5)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(bx, by, 27, 11.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(230,250,246,0.28)';
      ctx.beginPath();
      ctx.ellipse(bx, by, 35, 15.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(8,26,36,0.30)';
      ctx.beginPath();
      ctx.ellipse(bx + 5, by + 5, 21, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pointed hull with a small cabin block and mast dot.
      ctx.fillStyle = hulls[b];
      ctx.beginPath();
      ctx.moveTo(bx - 20, by);
      ctx.quadraticCurveTo(bx - 6, by - 8, bx + 10, by - 6);
      ctx.lineTo(bx + 21, by);
      ctx.lineTo(bx + 10, by + 6);
      ctx.quadraticCurveTo(bx - 6, by + 8, bx - 20, by);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f7f7f2';
      ctx.fillRect(bx - 6, by - 3.4, 11, 6.8);
      ctx.fillStyle = '#2c3944';
      ctx.beginPath();
      ctx.arc(bx + 1, by, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Grandstand + pit canopy on the inner-harbour side just before the
  // gantry, so the cover's photo-finish frame carries the crowd and the
  // marina across the top of the shot with the line at right-of-centre.
  const gStand = s[(((track.startIndex - 58) % s.length) + s.length) % s.length];
  const gx = gStand.x + gStand.nx * inner * (halfW + 102);
  const gy = gStand.y + gStand.ny * inner * (halfW + 102);
  if (minDistToTrack(track, gx, gy) > halfW + 90) {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(gStand.angle);
    ctx.fillStyle = 'rgba(8,26,36,0.30)';
    ctx.fillRect(-96, -52, 212, 116);
    // Extruded side walls: the stand has height, so its south and east
    // faces sit in shade below the seating deck.
    ctx.fillStyle = '#8f8266';
    ctx.fillRect(-104, 52, 212, 12);
    ctx.fillStyle = '#a3946f';
    ctx.fillRect(100, -58, 8, 116);
    ctx.fillStyle = '#d8d0bd';
    ctx.fillRect(-104, -58, 212, 116);
    for (let row = 0; row < 4; row++) {
      // Tiered seating: each row casts a shadow lip onto the row below.
      ctx.fillStyle = row % 2 ? '#c4b896' : '#e6e1d6';
      ctx.fillRect(-96, -50 + row * 24, 196, 18);
      ctx.fillStyle = 'rgba(70,58,34,0.28)';
      ctx.fillRect(-96, -34 + row * 24, 196, 4);
      for (let seat = 0; seat < 22; seat++) {
        ctx.fillStyle = ['#e84a27', '#1c6dd9', '#ffd166', '#37e08b'][(seat + row) % 4];
        ctx.beginPath();
        ctx.arc(-88 + seat * 8.6, -41 + row * 24, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Sloped corrugated roof over the top rows, offset toward the sun so
    // its shadow band falls across the upper seating.
    ctx.fillStyle = 'rgba(8,26,36,0.28)';
    ctx.fillRect(-96, -50, 196, 26);
    ctx.fillStyle = '#2c3944';
    ctx.beginPath();
    ctx.moveTo(-112, -66);
    ctx.lineTo(112, -66);
    ctx.lineTo(104, -44);
    ctx.lineTo(-104, -44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,247,242,0.22)';
    ctx.lineWidth = 2;
    for (let x = -104; x < 108; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, -65);
      ctx.lineTo(x - 3, -45);
      ctx.stroke();
    }
    ctx.fillStyle = '#e84a27';
    ctx.fillRect(-112, -70, 224, 5);
    ctx.restore();
  }
}

export function drawGantry(ctx, track, lights) {
  const p = track.samples[track.startIndex];
  const halfW = track.width / 2;
  const span = halfW + 34;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  // Overhead shadow thrown across the road by the raised bridge: a wide
  // soft band plus a tighter core, sun from the upper left, so cars
  // visibly pass under a structure instead of over a flat line.
  ctx.fillStyle = 'rgba(8,26,36,0.12)';
  ctx.fillRect(-34 + 17, -span + 20, 68, span * 2);
  ctx.fillStyle = 'rgba(8,26,36,0.24)';
  ctx.fillRect(-19 + 15, -span + 17, 38, span * 2);
  ctx.fillRect(-30 + 13, -62 + 15, 60, 124);
  // Twin support columns standing on base plates at both road edges,
  // lit on the sun face and shaded on the far face.
  for (const side of [-1, 1]) {
    const py = side * span;
    ctx.fillStyle = 'rgba(8,26,36,0.35)';
    ctx.fillRect(-17 + 6, py - 17 + 7, 34, 34);
    ctx.fillStyle = '#54626e';
    ctx.fillRect(-17, py - 17, 34, 34);
    ctx.fillStyle = '#232d36';
    ctx.fillRect(-13, py - 13, 26, 26);
    ctx.fillStyle = '#7d8b97';
    ctx.fillRect(-13, py - 13, 26, 7);
    ctx.fillStyle = '#14181d';
    ctx.fillRect(6, py - 13, 7, 26);
    ctx.strokeStyle = '#14181d';
    ctx.lineWidth = 2;
    ctx.strokeRect(-13, py - 13, 26, 26);
    // Diagonal truss braces running from each pillar into the banner.
    ctx.strokeStyle = '#2c3944';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(0, side * (span - 58));
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#54626e';
    for (let k = 0; k < 3; k++) {
      const y0 = py - side * (8 + k * 17);
      ctx.beginPath();
      ctx.moveTo(-8, y0);
      ctx.lineTo(8, y0 - side * 12);
      ctx.stroke();
    }
  }
  // Overhead banner: elevated box beam with a lit top edge, a shaded
  // underside and the track name riding it.
  ctx.fillStyle = '#2c3944';
  ctx.fillRect(-16, -span, 32, span * 2);
  ctx.fillStyle = '#54626e';
  ctx.fillRect(-16, -span, 7, span * 2);
  ctx.fillStyle = '#14181d';
  ctx.fillRect(9, -span, 7, span * 2);
  ctx.fillStyle = '#e84a27';
  ctx.fillRect(-16, -span, 32, 6);
  ctx.fillRect(-16, span - 6, 32, 6);
  // Light pod hanging from the banner centre.
  ctx.fillStyle = 'rgba(8,26,36,0.30)';
  ctx.fillRect(-24 + 10, -62 + 12, 48, 124);
  ctx.fillStyle = '#14181d';
  ctx.fillRect(-24, -62, 48, 124);
  ctx.strokeStyle = '#54626e';
  ctx.lineWidth = 2;
  ctx.strokeRect(-24, -62, 48, 124);
  for (let i = 0; i < 5; i++) {
    const y = -40 + i * 20;
    ctx.beginPath();
    ctx.arc(0, y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = lights === 'go' ? '#37e08b' : i < lights ? '#e84a27' : '#3a454f';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-2.4, y - 2.4, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
  }
  // Track name on a solid sign plate mounted beside the light pod,
  // drawn last so the lettering never splits across the truss shadow:
  // one full, legible run of text at any scale.
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const nameW = ctx.measureText(track.name).width;
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#14181d';
  ctx.fillRect(-nameW / 2 - 7, -32, nameW + 14, 20);
  ctx.strokeStyle = '#7d8b97';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-nameW / 2 - 7, -32, nameW + 14, 20);
  ctx.fillStyle = '#f7f7f2';
  ctx.fillText(track.name, 0, -21);
  ctx.restore();
  ctx.restore();
}
