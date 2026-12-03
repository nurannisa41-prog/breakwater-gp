// Car rendering: three oversized silhouettes drawn as vector shapes —
// the needle-nosed Dart open-wheeler, the boxy Bruiser hatch and the
// longtail Needle prototype — extruded into stacked pseudo-3D layers
// (underbody, lower chassis, body, raised cockpit) along one consistent
// sun vector, with drop shadows, turning front wheels, brake lights,
// drift heat arcs, draft ribbons and surge exhaust flare.
import { PALETTE as P } from './config.js';

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

// The bare body silhouette per chassis, reused by every extrusion layer.
function bodyPath(ctx, p) {
  const L = p.len;
  const W = p.wid;
  ctx.beginPath();
  if (p.id === 'dart') {
    ctx.moveTo(L * 0.58, 0);
    ctx.lineTo(L * 0.1, -W * 0.3);
    ctx.lineTo(-L * 0.42, -W * 0.34);
    ctx.lineTo(-L * 0.42, W * 0.34);
    ctx.lineTo(L * 0.1, W * 0.3);
    ctx.closePath();
  } else if (p.id === 'bruiser') {
    ctx.roundRect(-L * 0.5, -W / 2, L, W, 7);
  } else {
    ctx.moveTo(L * 0.6, 0);
    ctx.quadraticCurveTo(L * 0.2, -W * 0.42, -L * 0.3, -W * 0.4);
    ctx.lineTo(-L * 0.52, -W * 0.2);
    ctx.lineTo(-L * 0.52, W * 0.2);
    ctx.lineTo(-L * 0.3, W * 0.4);
    ctx.quadraticCurveTo(L * 0.2, W * 0.42, L * 0.6, 0);
    ctx.closePath();
  }
}

// Pseudo-3D extrusion: the same silhouette stacked along the sun vector
// (sun upper-left, so lower layers step down-right and darken). A warm
// rim copy peeks out on the sun side; cockpit details are drawn raised
// by the caller so the car reads as a sculpted miniature, not a decal.
function drawExtrudedBody(ctx, p) {
  // One slim shade step plus a hairline sun rim: enough depth to sit
  // the car on the road, small enough that the silhouette stays
  // razor-sharp at thumbnail size.
  ctx.save();
  ctx.translate(-0.9, -1.0);
  ctx.fillStyle = 'rgba(255,186,92,0.55)';
  bodyPath(ctx, p);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(1.7, 2.1);
  ctx.fillStyle = shade(p.color, 0.5);
  bodyPath(ctx, p);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = p.color;
  bodyPath(ctx, p);
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function wheel(ctx, x, y, w, h, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#14181d';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 3);
  ctx.fill();
  ctx.fillStyle = '#5a6772';
  ctx.beginPath();
  ctx.roundRect(-w / 4, -h / 4, w / 2, h / 2, 2);
  ctx.fill();
  ctx.restore();
}

export function drawCar(ctx, car, t, winner = false) {
  const p = car.profile;
  const L = p.len;
  const W = p.wid;
  // Chassis identity accents: the player's helmet and wing trim run
  // bright white/gold so the hero car is trackable across every frame;
  // rivals carry dimmer chassis-tinted versions of the same marks.
  const helmetCol = car.isPlayer ? '#fff6d8' : shade(p.color, 1.4);
  const wingCol = car.isPlayer ? '#ffd166' : p.accent;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);

  if (winner) {
    // Finish-screen winner highlight: a soft gold pool of light under the
    // car plus a bright rim so the victor reads at a glance.
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, L * 0.95);
    glow.addColorStop(0, 'rgba(255,209,102,0.5)');
    glow.addColorStop(0.55, 'rgba(255,209,102,0.22)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.95, W * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.58, W * 0.66, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Two-layer contact shadow: a soft cast pool offset down-right plus a
  // tight dark patch directly under the chassis so the car sits on the
  // road instead of floating over it.
  ctx.fillStyle = 'rgba(8,18,26,0.44)';
  ctx.beginPath();
  ctx.ellipse(7, 9, L * 0.62, W * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(4,8,13,0.64)';
  ctx.beginPath();
  ctx.ellipse(2, 4, L * 0.52, W * 0.57, 0, 0, Math.PI * 2);
  ctx.fill();

  if (car.draft) {
    ctx.strokeStyle = 'rgba(191,227,255,0.92)';
    ctx.lineWidth = 3;
    for (const off of [-W * 0.34, 0, W * 0.34]) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.5, off);
      ctx.quadraticCurveTo(-L * 1.05, off * 1.7, -L * 1.75, off * 0.55);
      ctx.stroke();
    }
  }

  const speedRatio = Math.abs(car.speed) / p.topSpeed;
  if (speedRatio > 0.75) {
    ctx.strokeStyle = 'rgba(247,247,242,0.42)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * W * 0.3;
      const len = (34 + speedRatio * 74) * (0.72 + 0.28 * Math.sin(t * 23 + i * 1.7));
      const x0 = -L * 0.58 - (i % 2) * 9;
      ctx.beginPath();
      ctx.moveTo(x0, off);
      ctx.lineTo(x0 - len, off + Math.sin(t * 17 + i * 2.3) * 2.4);
      ctx.stroke();
    }
  }

  if (car.surgeT > 0) {
    const fl = 22 + Math.sin(t * 40) * 7;
    // The BRUISER vents through twin stacks: two narrower flames either
    // side of the tail; the other chassis keep the single centre flare.
    const vents = p.id === 'bruiser' ? [-W * 0.22, W * 0.22] : [0];
    for (const vy of vents) {
      const fw = p.id === 'bruiser' ? 4.6 : 6.5;
      ctx.fillStyle = 'rgba(255,180,60,0.32)';
      ctx.beginPath();
      ctx.ellipse(-L * 0.52 - fl * 0.42, vy, fl * 0.62, fw + 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,159,28,0.95)';
      ctx.beginPath();
      ctx.moveTo(-L * 0.52, vy - fw);
      ctx.lineTo(-L * 0.52 - fl, vy);
      ctx.lineTo(-L * 0.52, vy + fw);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,120,40,0.85)';
      ctx.beginPath();
      ctx.moveTo(-L * 0.52, vy - fw * 0.45);
      ctx.lineTo(-L * 0.52 - fl * 1.18, vy + 2.2);
      ctx.lineTo(-L * 0.52, vy + fw * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,243,196,0.98)';
      ctx.beginPath();
      ctx.moveTo(-L * 0.52, vy - fw * 0.5);
      ctx.lineTo(-L * 0.52 - fl * 0.6, vy);
      ctx.lineTo(-L * 0.52, vy + fw * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // BRUISER power-oversteer: heavy rear tire smoke boiling off both rear
  // wheels while it drifts, so its bullying style reads in a still frame.
  if (p.id === 'bruiser' && car.drifting) {
    for (let i = 0; i < 6; i++) {
      const back = L * 0.42 + i * 9;
      const sway = Math.sin(t * 19 + i * 2.1) * 5;
      ctx.fillStyle = `rgba(240,238,230,${0.34 - i * 0.04})`;
      ctx.beginPath();
      ctx.ellipse(-back, -W * 0.3 + sway, 10 + i * 2.4, 7 + i * 1.6, 0, 0, Math.PI * 2);
      ctx.ellipse(-back - 4, W * 0.3 - sway, 9 + i * 2.2, 6.5 + i * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const steerA = car.steerVis * 0.52;
  if (p.id === 'dart') {
    wheel(ctx, L * 0.3, -W * 0.52, 14, 8, steerA);
    wheel(ctx, L * 0.3, W * 0.52, 14, 8, steerA);
    wheel(ctx, -L * 0.34, -W * 0.56, 16, 9);
    wheel(ctx, -L * 0.34, W * 0.56, 16, 9);
    drawExtrudedBody(ctx, p);
    // Raised layer: rear wing and cockpit sit above the body plane.
    ctx.save();
    ctx.translate(-1.2, -1.4);
    ctx.fillStyle = '#8f97a0';
    ctx.fillRect(-L * 0.5 + 2.4, -W * 0.62 + 2.8, 8, W * 1.24);
    ctx.fillStyle = '#f7f7f2';
    ctx.fillRect(-L * 0.5, -W * 0.62, 8, W * 1.24);
    ctx.fillStyle = wingCol;
    ctx.fillRect(-L * 0.5, -2.4, 8, 4.8);
    ctx.fillStyle = '#14181d';
    ctx.beginPath();
    ctx.ellipse(-L * 0.02, 0, L * 0.14, W * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = helmetCol;
    ctx.beginPath();
    ctx.arc(-L * 0.02, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,214,140,0.5)';
    ctx.beginPath();
    ctx.ellipse(-L * 0.05, -W * 0.07, L * 0.07, W * 0.08, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.42, -W * 0.34, L * 0.14, W * 0.68);
    ctx.restore();
  } else if (p.id === 'bruiser') {
    wheel(ctx, L * 0.3, -W * 0.5, 15, 9, steerA);
    wheel(ctx, L * 0.3, W * 0.5, 15, 9, steerA);
    wheel(ctx, -L * 0.32, -W * 0.5, 14, 8);
    wheel(ctx, -L * 0.32, W * 0.5, 14, 8);
    drawExtrudedBody(ctx, p);
    // Raised layer: the glasshouse block sits proud of the slab sides.
    ctx.save();
    ctx.translate(-1.2, -1.4);
    ctx.fillStyle = '#11161c';
    ctx.beginPath();
    ctx.roundRect(-L * 0.28 + 2.4, -W * 0.36 + 2.8, L * 0.5, W * 0.72, 5);
    ctx.fill();
    ctx.fillStyle = '#262b31';
    ctx.beginPath();
    ctx.roundRect(-L * 0.28, -W * 0.36, L * 0.5, W * 0.72, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,214,140,0.35)';
    ctx.fillRect(-L * 0.28, -W * 0.36, L * 0.5, 3.4);
    ctx.fillStyle = helmetCol;
    ctx.beginPath();
    ctx.arc(-L * 0.03, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = wingCol;
    ctx.fillRect(-L * 0.5, -W * 0.3, 4.4, W * 0.6);
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.06, -W * 0.16, L * 0.16, W * 0.32);
    ctx.fillStyle = '#14181d';
    ctx.fillRect(-L * 0.56, -W * 0.34, 6, 7);
    ctx.fillRect(-L * 0.56, W * 0.34 - 7, 6, 7);
    ctx.fillStyle = '#f7f7f2';
    ctx.fillRect(L * 0.34, -W * 0.4, L * 0.12, W * 0.8);
    ctx.restore();
  } else {
    wheel(ctx, L * 0.3, -W * 0.48, 14, 8, steerA);
    wheel(ctx, L * 0.3, W * 0.48, 14, 8, steerA);
    wheel(ctx, -L * 0.34, -W * 0.48, 14, 7);
    wheel(ctx, -L * 0.34, W * 0.48, 14, 7);
    drawExtrudedBody(ctx, p);
    // Raised layer: canopy and tail fins above the longtail deck.
    ctx.save();
    ctx.translate(-1.2, -1.4);
    ctx.fillStyle = '#7fb6e8';
    ctx.beginPath();
    ctx.ellipse(L * 0.02 + 2.2, 2.6, L * 0.17, W * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bfe3ff';
    ctx.beginPath();
    ctx.ellipse(L * 0.02, 0, L * 0.17, W * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,214,140,0.45)';
    ctx.beginPath();
    ctx.ellipse(-L * 0.02, -W * 0.08, L * 0.08, W * 0.09, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7f7f2';
    ctx.fillRect(-L * 0.54, -W * 0.55, 6, 9);
    ctx.fillRect(-L * 0.54, W * 0.55 - 9, 6, 9);
    ctx.fillStyle = wingCol;
    ctx.fillRect(-L * 0.54, -W * 0.55, 6, 3);
    ctx.fillRect(-L * 0.54, W * 0.55 - 3, 6, 3);
    ctx.fillStyle = helmetCol;
    ctx.beginPath();
    ctx.arc(L * 0.02, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.3, -2.5, L * 0.22, 5);
    ctx.fillStyle = '#0d2c52';
    ctx.beginPath();
    ctx.moveTo(-L * 0.52, 0);
    ctx.lineTo(-L * 0.3, -3.2);
    ctx.lineTo(-L * 0.3, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = wingCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-L * 0.52, 0);
    ctx.lineTo(-L * 0.3, -3.2);
    ctx.stroke();
    ctx.restore();
  }

  // Specular roof highlight: a small sun streak on the upper-left of the
  // bodywork so the cars catch the same light as the asphalt sheen.
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.beginPath();
  ctx.ellipse(L * 0.1, -W * 0.15, L * 0.17, W * 0.1, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.ellipse(L * 0.3, -W * 0.1, L * 0.08, W * 0.06, -0.25, 0, Math.PI * 2);
  ctx.fill();

  if (car.brakeHeat > 0.12) {
    // Brake lights: a wide soft halo, a saturated ring and a hot core,
    // all scaling with heat so a car braking for the boards reads at
    // thumbnail size without smearing over the bodywork.
    const heat = car.brakeHeat;
    ctx.fillStyle = `rgba(255,64,48,${0.34 * heat})`;
    ctx.beginPath();
    ctx.arc(-L * 0.5, -W * 0.3, 13.5, 0, Math.PI * 2);
    ctx.arc(-L * 0.5, W * 0.3, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,80,52,${0.42 * heat})`;
    ctx.beginPath();
    ctx.arc(-L * 0.5, -W * 0.3, 8.2, 0, Math.PI * 2);
    ctx.arc(-L * 0.5, W * 0.3, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,42,32,${0.6 + heat * 0.4})`;
    ctx.beginPath();
    ctx.arc(-L * 0.5, -W * 0.3, 4.6, 0, Math.PI * 2);
    ctx.arc(-L * 0.5, W * 0.3, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,226,210,${0.55 + heat * 0.45})`;
    ctx.beginPath();
    ctx.arc(-L * 0.5, -W * 0.3, 2.0, 0, Math.PI * 2);
    ctx.arc(-L * 0.5, W * 0.3, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (car.drifting) {
    ctx.strokeStyle = 'rgba(255,177,71,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-L * 0.36, 0, W * 0.72, Math.PI * 0.7, Math.PI * 1.3);
    ctx.stroke();
  }
  ctx.restore();

  if (car.isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 34);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-7, -4);
    ctx.lineTo(7, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
}
