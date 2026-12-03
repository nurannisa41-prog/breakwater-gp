// Effects: a small pooled particle system (smoke, sparks, dust, confetti),
// a persistent offscreen decal canvas for skidmarks and barrier scuffs,
// floating text, and the follow camera with look-ahead, zoom and shake.
import { clamp, lerp } from './config.js';

export function makeEffects(worldW, worldH) {
  const decal = document.createElement('canvas');
  decal.width = worldW;
  decal.height = worldH;
  return {
    particles: [],
    floaters: [],
    decal,
    decalCtx: decal.getContext('2d'),
    cam: { x: 0, y: 0, zoom: 1, shake: 0 },
  };
}

function spawn(fx, p) {
  if (fx.particles.length > 700) fx.particles.shift();
  fx.particles.push({ t: 0, ...p });
}

export function burstSmoke(fx, x, y, n = 3) {
  for (let i = 0; i < n; i++) {
    spawn(fx, {
      kind: 'smoke',
      x: x + (Math.random() - 0.5) * 16,
      y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 30,
      vy: -18 - Math.random() * 24,
      life: 0.7 + Math.random() * 0.5,
      r: 7 + Math.random() * 8,
    });
  }
}

export function burstSparks(fx, x, y, nx, ny, n = 12) {
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(ny, nx) + (Math.random() - 0.5) * 1.6;
    const sp = 120 + Math.random() * 240;
    spawn(fx, { kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.28 + Math.random() * 0.25, r: 2.2 });
  }
}

// A sand rooster tail: a tall plume of grit thrown up and back off the
// rear wheels of a car sliding wide on loose surface, pre-scattered
// along its arc so one frozen frame shows the full plume.
export function burstRoosterTail(fx, car, n = 26) {
  const dirX = Math.cos(car.angle);
  const dirY = Math.sin(car.angle);
  const sideX = -dirY;
  const sideY = dirX;
  const L = car.profile.len;
  const W = car.profile.wid;
  for (let i = 0; i < n; i++) {
    const wheelSide = i % 2 ? 1 : -1;
    const age = Math.random() * 0.55;
    const back = L * 0.4 + age * 190 + Math.random() * 22;
    const lift = age * 120 - age * age * 150;
    spawn(fx, {
      kind: 'rooster',
      x: car.x - dirX * back + sideX * (wheelSide * W * 0.34 + (Math.random() - 0.5) * 14),
      y: car.y - dirY * back + sideY * (wheelSide * W * 0.34 + (Math.random() - 0.5) * 14) - lift,
      vx: -dirX * (150 + Math.random() * 90) + sideX * wheelSide * 24,
      vy: -dirY * (150 + Math.random() * 90) - 60 + Math.random() * 40,
      t: age,
      life: 0.85 + Math.random() * 0.5,
      r: 9 + Math.random() * 10 + age * 16,
      rot: car.angle,
    });
  }
}

export function burstDust(fx, x, y, n = 4) {
  for (let i = 0; i < n; i++) {
    spawn(fx, {
      kind: 'dust',
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 12,
      vx: (Math.random() - 0.5) * 46,
      vy: -10 - Math.random() * 20,
      life: 0.9 + Math.random() * 0.6,
      r: 10 + Math.random() * 12,
    });
  }
}

export function burstStreaks(fx, car, n = 7) {
  const dirX = Math.cos(car.angle);
  const dirY = Math.sin(car.angle);
  const sideX = -dirY;
  const sideY = dirX;
  const L = car.profile.len;
  const W = car.profile.wid;
  for (let i = 0; i < n; i++) {
    const back = L * 0.55 + Math.random() * 34;
    const side = (Math.random() - 0.5) * W * 1.9;
    spawn(fx, {
      kind: 'streak',
      x: car.x - dirX * back + sideX * side,
      y: car.y - dirY * back + sideY * side,
      vx: -dirX * 240,
      vy: -dirY * 240,
      angle: car.angle,
      len: 46 + Math.random() * 72,
      life: 0.34 + Math.random() * 0.14,
      gold: Math.random() < 0.3,
    });
  }
}

export function burstKerbSparks(fx, car, side, n = 10) {
  // Kerb-scrape cue: orange-white sparks plus pale dust puffs at the wheels
  // riding the kerb band, sprayed backward and outward so the scrape reads
  // in a still frame. side = sign of the car's lateral offset (kerb side).
  const dirX = Math.cos(car.angle);
  const dirY = Math.sin(car.angle);
  const sideX = -dirY * side;
  const sideY = dirX * side;
  const halfL = car.profile.len * 0.3;
  const halfW = car.profile.wid * 0.52;
  for (let i = 0; i < n; i++) {
    const front = i % 2 === 0;
    const along = front ? halfL : -halfL;
    const wx = car.x + dirX * along + sideX * halfW;
    const wy = car.y + dirY * along + sideY * halfW;
    const sp = 140 + Math.random() * 300;
    spawn(fx, {
      kind: 'kerbspark',
      x: wx + (Math.random() - 0.5) * 6,
      y: wy + (Math.random() - 0.5) * 6,
      vx: -dirX * sp + sideX * (40 + Math.random() * 90),
      vy: -dirY * sp + sideY * (40 + Math.random() * 90),
      life: 0.4 + Math.random() * 0.4,
      r: 3.4 + Math.random() * 2.0,
      white: Math.random() < 0.3,
    });
  }
  for (let i = 0; i < 3; i++) {
    const along = (Math.random() - 0.5) * car.profile.len * 0.7;
    spawn(fx, {
      kind: 'kerbpuff',
      x: car.x + dirX * along + sideX * (halfW + 4),
      y: car.y + dirY * along + sideY * (halfW + 4),
      vx: -dirX * 40 + sideX * 26,
      vy: -dirY * 40 + sideY * 26 - 8,
      life: 0.7 + Math.random() * 0.5,
      r: 6 + Math.random() * 7,
    });
  }
}

const CONFETTI_COLORS = ['#e84a27', '#f4ecd8', '#ffd166', '#2a9d8f'];

// Exhaust idle ticks for staged grid cars: a short pre-scattered trail
// of tiny pale puffs behind the tailpipe, so a frozen countdown frame
// shows engines idling without any smoke cloud over the car.
export function burstIdleTicks(fx, car) {
  const dirX = Math.cos(car.angle);
  const dirY = Math.sin(car.angle);
  const sideX = -dirY;
  const sideY = dirX;
  const vents = car.profile.id === 'bruiser' ? [-car.profile.wid * 0.22, car.profile.wid * 0.22] : [0];
  for (const vy of vents) {
    for (let i = 0; i < 4; i++) {
      const back = car.profile.len * 0.56 + i * 7.5;
      spawn(fx, {
        kind: 'idlepuff',
        x: car.x - dirX * back + sideX * vy + (Math.random() - 0.5) * 2.5,
        y: car.y - dirY * back + sideY * vy + (Math.random() - 0.5) * 2.5,
        vx: -dirX * 26,
        vy: -dirY * 26 - 6,
        t: i * 0.09,
        life: 0.55,
        r: 2.2 + i * 0.8,
      });
    }
  }
}

export function burstConfetti(fx, x, y, n = 60) {
  for (let i = 0; i < n; i++) {
    spawn(fx, {
      kind: 'confetti', x, y,
      vx: (Math.random() - 0.5) * 260,
      vy: -140 - Math.random() * 180,
      life: 1.4 + Math.random(),
      r: 3 + Math.random() * 3,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      rot: Math.random() * 6,
    });
  }
}

// A celebration shower already mid-flight: each piece is pre-aged along its
// own trajectory (gravity included) and scattered across `spread` px, so a
// single frozen frame reads as a developed confetti fall, not a spawn clump.
export function burstConfettiShower(fx, x, y, n = 90, spread = 320) {
  for (let i = 0; i < n; i++) {
    const life = 1.8 + Math.random() * 1.4;
    const age = Math.random() * life * 0.62;
    const vx = (Math.random() - 0.5) * 150;
    const vy0 = -60 - Math.random() * 150;
    spawn(fx, {
      kind: 'confetti',
      x: x + (Math.random() - 0.5) * spread + vx * age,
      y: y + (Math.random() - 0.5) * 60 + vy0 * age + 160 * age * age,
      vx,
      vy: vy0 + 320 * age,
      t: age,
      life,
      r: 3.4 + Math.random() * 3.2,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      rot: Math.random() * 6 + age * 7,
    });
  }
}

export function addFloater(fx, x, y, text, color = '#ffd166', size = 22) {
  fx.floaters.push({ x, y, text, color, size, t: 0, life: 1.2 });
}

export function stampSkid(fx, x, y, angle) {
  const c = fx.decalCtx;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = 'rgba(18,20,24,0.5)';
  c.fillRect(-7, -2.2, 14, 4.4);
  c.restore();
}

export function stampScuff(fx, x, y) {
  const c = fx.decalCtx;
  c.fillStyle = 'rgba(10,12,16,0.55)';
  c.beginPath();
  c.arc(x, y, 9, 0, Math.PI * 2);
  c.fill();
}

export function stepEffects(fx, dt) {
  for (const p of fx.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'confetti') {
      p.vy += 320 * dt;
      p.rot += dt * 7;
    }
    if (p.kind === 'spark' || p.kind === 'kerbspark') {
      p.vx *= 0.94;
      p.vy *= 0.94;
    }
    if (p.kind === 'smoke' || p.kind === 'dust' || p.kind === 'kerbpuff') p.r += dt * 12;
    if (p.kind === 'idlepuff') p.r += dt * 5;
    if (p.kind === 'rooster') { p.r += dt * 22; p.vy += dt * 160; }
  }
  fx.particles = fx.particles.filter((p) => p.t < p.life);
  for (const f of fx.floaters) {
    f.t += dt;
    f.y -= 30 * dt;
  }
  fx.floaters = fx.floaters.filter((f) => f.t < f.life);
  fx.cam.shake = Math.max(0, fx.cam.shake - dt * 2.4);
}

export function updateCamera(fx, car, dt, snap = false) {
  // Rev 9: tighter follow zoom (was 1.0 -> 0.84) so cars read ~40% larger
  // on the contact sheet, with a longer forward look-ahead keeping the
  // battle centred instead of trailing at the frame edge.
  const lead = 115 * clamp(Math.abs(car.speed) / 300, 0, 1);
  const tx = car.x + Math.cos(car.angle) * lead;
  const ty = car.y + Math.sin(car.angle) * lead;
  // FOV-style zoom: the frame breathes out as speed climbs so the world
  // rushes past faster at the edges; low-speed framing stays tight.
  const targetZoom = lerp(1.5, 1.07, clamp(Math.abs(car.speed) / car.profile.topSpeed, 0, 1));
  if (snap) {
    fx.cam.x = tx;
    fx.cam.y = ty;
    fx.cam.zoom = targetZoom;
    return;
  }
  const k = Math.min(1, dt * 5);
  fx.cam.x = lerp(fx.cam.x, tx, k);
  fx.cam.y = lerp(fx.cam.y, ty, k);
  fx.cam.zoom = lerp(fx.cam.zoom, targetZoom, Math.min(1, dt * 2));
}

// Screen-space speed streaks: short radial lines hugging the frame edges,
// denser and longer as the player approaches top speed. Drawn under the
// HUD so readouts stay crisp; seeded from race time so staged shots are
// stable frame to frame.
export function drawSpeedLines(ctx, race) {
  if (race.mode !== 'racing') return;
  const ratio = clamp(Math.abs(race.player.speed) / race.player.profile.topSpeed, 0, 1);
  if (ratio < 0.45) return;
  const k = (ratio - 0.45) / 0.55;
  let seed = (Math.floor(race.raceT * 24) * 2654435761) >>> 0;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  ctx.save();
  ctx.lineCap = 'round';
  const n = Math.floor(10 + 24 * k);
  for (let i = 0; i < n; i++) {
    const ang = rnd() * Math.PI * 2;
    const r0 = 320 + rnd() * 280;
    const len = (26 + 95 * k) * (0.45 + rnd());
    const x0 = 640 + Math.cos(ang) * r0 * 1.38;
    const y0 = 360 + Math.sin(ang) * r0 * 0.7;
    ctx.strokeStyle = `rgba(247,247,242,${(0.04 + 0.17 * k * rnd()).toFixed(3)})`;
    ctx.lineWidth = 1.5 + rnd() * 2.4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(ang) * len * 1.38, y0 + Math.sin(ang) * len * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawParticles(ctx, fx) {
  for (const p of fx.particles) {
    const a = 1 - p.t / p.life;
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(247,247,242,${0.34 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(201,122,66,${0.4 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'rooster') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = `rgba(214,164,100,${0.5 * a})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.5, p.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(240,220,180,${0.32 * a})`;
      ctx.beginPath();
      ctx.ellipse(-p.r * 0.3, -p.r * 0.2, p.r * 0.9, p.r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = `rgba(255,214,120,${a})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else if (p.kind === 'kerbspark') {
      // Golden-orange scrape sparks with a pale hot core line, long
      // enough to read as a spray in a frozen frame.
      ctx.strokeStyle = p.white ? `rgba(255,246,230,${a})` : `rgba(255,158,44,${a})`;
      ctx.lineWidth = p.r;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.085, p.y - p.vy * 0.085);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,230,180,${0.7 * a})`;
      ctx.lineWidth = Math.max(1.2, p.r * 0.4);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      ctx.stroke();
    } else if (p.kind === 'idlepuff') {
      ctx.fillStyle = `rgba(226,234,238,${0.5 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'kerbpuff') {
      ctx.fillStyle = `rgba(240,232,216,${0.42 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'streak') {
      ctx.strokeStyle = p.gold ? `rgba(255,209,102,${0.6 * a})` : `rgba(247,247,242,${0.55 * a})`;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - Math.cos(p.angle) * p.len, p.y - Math.sin(p.angle) * p.len);
      ctx.stroke();
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawFloaters(ctx, fx) {
  ctx.textAlign = 'center';
  for (const f of fx.floaters) {
    const a = 1 - f.t / f.life;
    ctx.font = `bold ${f.size}px ui-monospace, monospace`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = `rgba(20,32,42,${a})`;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.globalAlpha = a;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }
}
