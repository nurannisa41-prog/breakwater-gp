// HUD and screens: off-road telemetry pills (lap/position/gap, speed
// readout, minimap), the countdown light stack with launch-RPM gauge,
// speed streaks, and the title/finish panels with car and track selectors.
import { VIEW_W, VIEW_H, CARS, PALETTE as P, clamp } from './config.js';

function pill(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = P.hudBg;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = P.hudBorder;
  ctx.stroke();
}

export function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function drawHud(ctx, race) {
  const player = race.player;
  ctx.textBaseline = 'middle';

  pill(ctx, 14, 14, 252, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = P.gold;
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillText(race.track.name, 28, 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px ui-monospace, monospace';
  ctx.fillText(`LAP ${Math.min(player.lap, race.laps)}/${race.laps}`, 28, 60);
  ctx.fillStyle = P.hudText;
  ctx.font = 'bold 19px ui-monospace, monospace';
  const pos = race.playerPos || 1;
  const gapTxt = race.mode === 'racing'
    ? (pos === 1 ? `${(race.playerGap || 0).toFixed(2)}s` : `+${(race.playerGap || 0).toFixed(2)}s`)
    : '';
  ctx.fillText(`POS ${pos}/${race.cars.length}  ${gapTxt}`, 28, 88);

  pill(ctx, VIEW_W - 230, 14, 216, 92);
  const kmh = Math.round(Math.abs(player.speed) * 0.62);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px ui-monospace, monospace';
  ctx.fillText(String(kmh), VIEW_W - 84, 48);
  ctx.fillStyle = P.hudDim;
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText('KM/H', VIEW_W - 28, 52);
  const ratio = clamp(Math.abs(player.speed) / player.profile.topSpeed, 0, 1);
  ctx.fillStyle = '#16222b';
  ctx.fillRect(VIEW_W - 214, 72, 186, 9);
  ctx.fillStyle = player.surgeT > 0 ? '#ff9f1c' : P.gold;
  ctx.fillRect(VIEW_W - 213, 73, 184 * ratio, 7);
  if (player.surgeT > 0) {
    // Chassis badge rides the surge state so the car's identity and its
    // reward read together: "BRUISER · APEX SURGE". Each chassis keeps
    // its own tag tint so the hero car is identifiable per frame.
    const tagTint = { bruiser: '#ffb84d', needle: '#ffe9a3', dart: '#ff8a70' };
    ctx.fillStyle = tagTint[player.profile.id] || '#ff9f1c';
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.fillText(`${player.profile.name} · APEX SURGE`, VIEW_W - 28, 94);
  } else if (player.draft) {
    ctx.fillStyle = '#7be3ff';
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.fillText('SLIPSTREAM', VIEW_W - 28, 94);
  }

  drawMinimap(ctx, race);

  if (race.mode !== 'finished' && race.mode !== 'title') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px ui-monospace, monospace';
    const hint = 'W/↑ throttle · S/↓/SPACE brake · A D steer · R restart · M mute';
    const hintW = ctx.measureText(hint).width;
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - hintW / 2 - 14, VIEW_H - 30, hintW + 28, 24, 8);
    ctx.fillStyle = 'rgba(7,26,36,0.72)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,32,42,0.85)';
    ctx.strokeText(hint, VIEW_W / 2, VIEW_H - 16);
    ctx.fillStyle = 'rgba(232,244,248,0.95)';
    ctx.fillText(hint, VIEW_W / 2, VIEW_H - 16);
  }

  if (race.mode === 'countdown') drawCountdown(ctx, race);
  if (race.goT > 0) {
    ctx.fillStyle = '#37e08b';
    ctx.font = 'bold 64px ui-monospace, monospace';
    ctx.lineWidth = 8;
    ctx.strokeStyle = P.ink;
    const goY = race.messageT > 0 ? 238 : 190;
    ctx.strokeText('GO!', VIEW_W / 2, goY);
    ctx.fillText('GO!', VIEW_W / 2, goY);
  }
  if (race.messageT > 0) {
    ctx.fillStyle = P.gold;
    ctx.font = 'bold 30px ui-monospace, monospace';
    ctx.lineWidth = 6;
    ctx.strokeStyle = P.ink;
    ctx.strokeText(race.message, VIEW_W / 2, 150);
    ctx.fillText(race.message, VIEW_W / 2, 150);
  }
  drawSpeedStreaks(ctx, race);
}

function drawSpeedStreaks(ctx, race) {
  const ratio = Math.abs(race.player.speed) / race.player.profile.topSpeed;
  if (ratio < 0.75 || race.mode !== 'racing') return;
  ctx.strokeStyle = `rgba(247,247,242,${0.4 * ratio})`;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const t = race.raceT * 900;
  for (let i = 0; i < 14; i++) {
    const y = (i * 173 + t) % VIEW_H;
    const len = 62 + (i % 3) * 36;
    ctx.beginPath();
    ctx.moveTo(i % 2 ? 8 : VIEW_W - 8 - len, y);
    ctx.lineTo(i % 2 ? 8 + len : VIEW_W - 8, y);
    ctx.stroke();
  }
}

function drawCountdown(ctx, race) {
  // Backing plate keeps the light stack and launch meter readable
  // over any scenery passing underneath.
  ctx.beginPath();
  ctx.roundRect(VIEW_W / 2 - 196, 86, 392, 118, 10);
  ctx.fillStyle = 'rgba(7,26,36,0.80)';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = P.hudBorder;
  ctx.stroke();
  ctx.textAlign = 'center';
  for (let i = 0; i < 5; i++) {
    const x = VIEW_W / 2 - 88 + i * 44;
    ctx.beginPath();
    ctx.arc(x, 120, 17, 0, Math.PI * 2);
    ctx.fillStyle = i < race.lights ? '#e84a27' : 'rgba(20,32,42,0.8)';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = P.hudBorder;
    ctx.stroke();
  }
  ctx.fillStyle = P.hudText;
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.fillText('HOLD W — RELEASE IN THE GREEN ZONE ON GO!', VIEW_W / 2, 162);
  const bx = VIEW_W / 2 - 130;
  const by = 178;
  ctx.fillStyle = '#16222b';
  ctx.fillRect(bx, by, 260, 14);
  // Green-zone glow: a soft halo behind the target window plus a
  // brighter core, so the launch sweet spot pops at thumbnail size.
  ctx.fillStyle = 'rgba(55,224,139,0.30)';
  ctx.fillRect(bx + 260 * 0.55 - 5, by - 5, 260 * 0.3 + 10, 24);
  ctx.fillStyle = '#37e08b';
  ctx.fillRect(bx + 260 * 0.55, by, 260 * 0.3, 14);
  ctx.fillStyle = 'rgba(190,255,220,0.75)';
  ctx.fillRect(bx + 260 * 0.55, by + 2, 260 * 0.3, 4);
  ctx.fillStyle = '#e84a27';
  ctx.fillRect(bx + 260 * 0.85, by, 260 * 0.15, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + 260 * race.launchRpm - 2, by - 3, 4, 20);
}

function drawMinimap(ctx, race) {
  const w = 196;
  const h = 132;
  const x = VIEW_W - w - 14;
  const y = VIEW_H - h - 40;
  pill(ctx, x, y, w, h);
  const track = race.track;
  const sc = Math.min((w - 24) / track.world.w, (h - 24) / track.world.h);
  const ox = x + (w - track.world.w * sc) / 2;
  const oy = y + (h - track.world.h * sc) / 2;
  ctx.strokeStyle = 'rgba(247,247,242,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const px = ox + p.x * sc;
    const py = oy + p.y * sc;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.beginPath();
    ctx.arc(ox + car.x * sc, oy + car.y * sc, car.isPlayer ? 4.6 : 3.4, 0, Math.PI * 2);
    ctx.fillStyle = car.isPlayer ? '#ffd166' : car.profile.color;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = P.ink;
    ctx.stroke();
  }
  ctx.fillStyle = P.hudDim;
  ctx.font = 'bold 10px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(track.name, x + 10, y + 13);
}

export const BUTTONS = {
  title: [
    { id: 'car0', x: 330, y: 452, w: 190, h: 44, label: 'DART' },
    { id: 'car1', x: 545, y: 452, w: 190, h: 44, label: 'BRUISER' },
    { id: 'car2', x: 760, y: 452, w: 190, h: 44, label: 'NEEDLE' },
    { id: 'track0', x: 430, y: 510, w: 190, h: 44, label: 'BREAKWATER' },
    { id: 'track1', x: 660, y: 510, w: 190, h: 44, label: 'SALTFLAT' },
    { id: 'start', x: 490, y: 578, w: 300, h: 54, label: 'START RACE' },
  ],
  finish: [
    { id: 'again', x: 490, y: 560, w: 300, h: 54, label: 'RACE AGAIN' },
    { id: 'car0', x: 330, y: 628, w: 190, h: 40, label: 'DART' },
    { id: 'car1', x: 545, y: 628, w: 190, h: 40, label: 'BRUISER' },
    { id: 'car2', x: 760, y: 628, w: 190, h: 40, label: 'NEEDLE' },
    { id: 'track0', x: 430, y: 674, w: 190, h: 36, label: 'BREAKWATER' },
    { id: 'track1', x: 660, y: 674, w: 190, h: 36, label: 'SALTFLAT' },
  ],
};

function drawButtons(ctx, buttons, race) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of buttons) {
    const active = b.id === `car${race.carIdx}` || b.id === `track${race.trackIdx}`;
    const primary = b.id === 'start' || b.id === 'again';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = primary ? '#e84a27' : active ? 'rgba(212,163,89,0.92)' : 'rgba(8,22,32,0.92)';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = active ? '#ffd166' : P.hudBorder;
    ctx.stroke();
    ctx.fillStyle = primary ? '#ffffff' : active ? '#14202a' : P.hudText;
    ctx.font = `bold ${primary ? 22 : 16}px ui-monospace, monospace`;
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
  }
}

export function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(4,18,26,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 76px ui-monospace, monospace';
  ctx.lineWidth = 10;
  ctx.strokeStyle = P.ink;
  ctx.strokeText('BREAKWATER GP', VIEW_W / 2, 170);
  ctx.fillStyle = '#f7f7f2';
  ctx.fillText('BREAKWATER GP', VIEW_W / 2, 170);
  ctx.fillStyle = P.gold;
  ctx.font = 'bold 21px ui-monospace, monospace';
  ctx.fillText('BRAKE AT THE BOARDS · CLIP THE KERB · SURGE OUT', VIEW_W / 2, 228);
  ctx.fillStyle = P.hudText;
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.fillText('3 laps · 6 cars · early braking beats wall-riding', VIEW_W / 2, 262);
  const car = CARS[race.carIdx];
  ctx.fillStyle = car.color;
  ctx.font = 'bold 15px ui-monospace, monospace';
  const desc = car.id === 'dart'
    ? 'DART — sharpest turn-in, hairpin king'
    : car.id === 'bruiser'
      ? 'BRUISER — forgiving drift, launches hard'
      : 'NEEDLE — fastest top end, brake earliest';
  ctx.fillText(desc, VIEW_W / 2, 302);
  ctx.fillStyle = P.hudDim;
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.fillText('CHOOSE YOUR CAR', VIEW_W / 2, 428);
  ctx.fillText('CHOOSE YOUR TRACK', VIEW_W / 2, 488);
  drawButtons(ctx, BUTTONS.title, race);
}

export function drawFinish(ctx, race) {
  const order = race.finishOrder.length
    ? [...race.finishOrder, ...race.cars.filter((c) => !c.finished)]
    : race.order;
  // Celebration layer: a gold glow behind the banner and a seeded scatter of
  // confetti around it and down the card's flanks. Drawn first so the card
  // and text stay clean on top; seeded so every frame matches.
  const glow = ctx.createRadialGradient(VIEW_W / 2, 118, 8, VIEW_W / 2, 118, 300);
  glow.addColorStop(0, 'rgba(255,209,102,0.34)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(VIEW_W / 2 - 320, 0, 640, 260);
  const confettiColors = ['#e84a27', '#f4ecd8', '#ffd166', '#2a9d8f'];
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 64; i++) {
    const flank = i >= 44;
    const x = flank
      ? VIEW_W / 2 + (i % 2 ? 1 : -1) * (285 + rnd() * 90)
      : VIEW_W / 2 + (rnd() - 0.5) * 660;
    const y = flank ? 170 + rnd() * 330 : 34 + rnd() * 150;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * Math.PI);
    ctx.globalAlpha = 0.75 + rnd() * 0.25;
    ctx.fillStyle = confettiColors[i % confettiColors.length];
    const r = 3.4 + rnd() * 3;
    ctx.fillRect(-r, -r / 2, r * 2, r);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px ui-monospace, monospace';
  ctx.lineWidth = 8;
  ctx.strokeStyle = P.ink;
  const title = race.playerPos === 1
    ? 'VICTORY!'
    : `FINISHED ${race.playerPos}${['ST', 'ND', 'RD'][race.playerPos - 1] || 'TH'}`;
  ctx.strokeText(title, VIEW_W / 2, 120);
  ctx.fillStyle = P.gold;
  ctx.fillText(title, VIEW_W / 2, 120);

  // Centered standings card: a balanced, symmetrical payoff layout
  // that reads cleanly at thumbnail size over the harbor straight.
  const px = VIEW_W / 2 - 260;
  const py = 156;
  const pw = 520;
  const ph = 330;
  pill(ctx, px, py, pw, ph);
  ctx.textAlign = 'left';
  ctx.fillStyle = P.hudDim;
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText('FINAL STANDINGS', px + 26, py + 28);
  const winner = order[0];
  order.forEach((car, i) => {
    const y = py + 62 + i * 38;
    ctx.fillStyle = car.isPlayer ? P.gold : P.hudText;
    ctx.font = 'bold 19px ui-monospace, monospace';
    const gap = i === 0
      ? fmtTime(car.finishTime || race.raceT)
      : `+${((car.finishTime || race.raceT) - (winner.finishTime || race.raceT)).toFixed(2)}s`;
    if (i === 0) {
      // Gold P1 laurel badge: two laurel arcs cradling a star, drawn left
      // of the winner's name so the payoff row reads at thumbnail size.
      const bx = px + 40;
      ctx.save();
      ctx.strokeStyle = P.gold;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(bx, y, 11, Math.PI * 0.55, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, y, 11, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.fillStyle = P.gold;
      ctx.beginPath();
      for (let s = 0; s < 10; s++) {
        const r = s % 2 ? 3.2 : 7.4;
        const a = -Math.PI / 2 + (s * Math.PI) / 5;
        const sx = bx + Math.cos(a) * r;
        const sy = y + Math.sin(a) * r;
        if (s === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = car.isPlayer ? P.gold : P.hudText;
    }
    ctx.fillText(`${i + 1}. ${car.name}`, px + (i === 0 ? 62 : 26), y);
    ctx.textAlign = 'right';
    ctx.fillText(gap, px + pw - 26, y);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = P.hudText;
  ctx.font = 'bold 15px ui-monospace, monospace';
  const bestLine = `BEST LAP ${race.player.bestLap ? fmtTime(race.player.bestLap) : '--:--'}   APEXES HIT ${race.player.apexCount}`;
  ctx.fillText(bestLine, px + 26, py + ph - 24);
  if (race.player.bestLap && race.player.bestLap < 32) {
    // NEW RECORD tag riding the best-lap line when the lap beats par.
    const tx = px + 26 + ctx.measureText(bestLine).width + 14;
    const ty = py + ph - 24;
    ctx.save();
    ctx.font = 'bold 11px ui-monospace, monospace';
    const tw = ctx.measureText('NEW RECORD').width + 14;
    ctx.fillStyle = P.gold;
    ctx.beginPath();
    ctx.roundRect(tx, ty - 9, tw, 18, 9);
    ctx.fill();
    ctx.fillStyle = P.ink;
    ctx.textAlign = 'center';
    ctx.fillText('NEW RECORD', tx + tw / 2, ty + 1);
    ctx.restore();
    ctx.textAlign = 'left';
  }
  drawButtons(ctx, BUTTONS.finish, race);
}
