// Vehicle physics: velocity is split into forward and lateral parts each
// tick. Braking loads the front axle (more turn-in), drifting bleeds lateral
// grip into skidmarks, clipping an inside kerb after braking triggers the
// Apex Exit Surge, and walls/runoff/slipstream resolve here too.
import { clamp, angleDelta } from './config.js';
import { nearestOnTrack, cornerSpeedLimit } from './tracks.js';

export function makeCar(profile, isPlayer, name) {
  return {
    profile,
    isPlayer,
    name,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0,
    steerVis: 0, slip: 0, drifting: false,
    trackIndex: 0, lateral: 0, offTrack: false,
    progress: 0, lap: 1, sector: 0, finished: false, finishTime: 0,
    bestLap: 0, lapStart: 0,
    surgeT: 0, surgeCd: 0, apexCount: 0, wasBraking: false, brakeHeat: 0,
    draft: false, scrapeT: 0, launchBoost: 0, kerbT: 0,
    ai: null,
  };
}

export function stepCar(car, input, track, dt, fx) {
  const p = car.profile;
  const fxv = Math.cos(car.angle);
  const fyv = Math.sin(car.angle);
  let fwd = car.vx * fxv + car.vy * fyv;
  let lat = -car.vx * fyv + car.vy * fxv;

  const braking = input.brake > 0;
  const topSpeed = p.topSpeed * (car.surgeT > 0 ? 1.14 : 1) * (car.draft ? 1.09 : 1);

  if (input.throttle > 0) {
    const falloff = clamp(1 - fwd / (topSpeed * 1.15), 0, 1);
    const launch = car.launchBoost > 0 ? 1.5 : (car.launchBoost < 0 ? 0.45 : 1);
    fwd += p.accel * input.throttle * (0.35 + 0.65 * falloff) * launch * dt;
  }
  if (braking) {
    fwd -= p.brake * input.brake * dt;
    if (fwd < -40) fwd = -40;
    car.brakeHeat = Math.min(1, car.brakeHeat + dt * 2.2);
  } else {
    car.brakeHeat = Math.max(0, car.brakeHeat - dt * 1.6);
  }
  fwd -= fwd * 0.14 * dt;

  const speedAbs = Math.abs(fwd);
  const authority = clamp(speedAbs / 90, 0, 1) * (1 - clamp(speedAbs / 900, 0, 0.35));
  const turnRate = p.turn * authority * (braking ? 1.12 : 1);
  car.angle += input.steer * turnRate * dt * (fwd < 0 ? -1 : 1);
  car.steerVis = input.steer;

  const gripNow = p.grip * (braking ? 1.25 : 1);
  lat -= lat * Math.min(1, gripNow * dt);
  if (Math.abs(input.steer) > 0.6 && speedAbs > 190 && !braking) {
    lat += input.steer * speedAbs * 0.48 * dt;
  }

  car.vx = fxv * fwd - fyv * lat;
  car.vy = fyv * fwd + fxv * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;
  car.slip = Math.atan2(lat, Math.max(20, speedAbs));
  car.drifting = Math.abs(car.slip) > 0.21 && speedAbs > 120;

  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  const halfW = track.width / 2;
  const wasOff = car.offTrack;
  car.offTrack = Math.abs(near.lateral) > halfW - 6;

  if (car.offTrack) {
    if (track.runoff === 'wall') {
      const excess = Math.abs(near.lateral) - (halfW - 6);
      if (excess > 0) {
        const push = Math.sign(near.lateral) * Math.min(excess, 14);
        car.x -= near.sample.nx * push;
        car.y -= near.sample.ny * push;
        if (speedAbs > 60 && car.scrapeT <= 0) {
          car.vx *= 0.75;
          car.vy *= 0.75;
          car.angle += Math.sign(near.lateral) * 0.05;
          car.scrapeT = 0.22;
          fx.scrape(car, near);
        }
      }
    } else {
      car.vx *= 1 - 1.5 * dt;
      car.vy *= 1 - 1.5 * dt;
      if (speedAbs > 40) fx.dust(car, false);
    }
  }
  car.scrapeT = Math.max(0, car.scrapeT - dt);

  const curve = Math.abs(near.sample.curve);
  const onKerb = Math.abs(near.lateral) > halfW - 26 && Math.abs(near.lateral) <= halfW;
  // Kerb-scrape cue: inside wheels riding the kerb band in a corner at
  // speed spray sparks. Throttled so it reads as a spray, not a flood.
  car.kerbT = Math.max(0, car.kerbT - dt);
  if (onKerb && speedAbs > 90 && curve > 0.0025 && car.kerbT <= 0) {
    car.kerbT = 0.12;
    fx.kerb(car, near);
  }
  if (
    car.wasBraking && !braking && curve > 0.0045 && onKerb &&
    speedAbs > 90 && speedAbs < cornerSpeedLimit(curve) * 1.05 && car.surgeCd <= 0
  ) {
    car.surgeT = 0.9;
    car.surgeCd = 2.4;
    car.apexCount += 1;
    fx.apex(car);
  }
  car.wasBraking = braking;
  car.surgeT = Math.max(0, car.surgeT - dt);
  car.surgeCd = Math.max(0, car.surgeCd - dt);
  car.launchBoost = car.launchBoost > 0
    ? Math.max(0, car.launchBoost - dt)
    : Math.min(0, car.launchBoost + dt);

  if (car.drifting) fx.drift(car);
  if (car.offTrack && !wasOff && track.runoff === 'dust') fx.dust(car, true);
  return near;
}

export function collideCars(cars, fx) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 34;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = -rel * 0.55;
          a.vx -= nx * imp;
          a.vy -= ny * imp;
          b.vx += nx * imp;
          b.vy += ny * imp;
          fx.bump(a, b);
        }
      }
    }
  }
}

export function updateDraft(cars) {
  for (const car of cars) {
    car.draft = false;
    const fxv = Math.cos(car.angle);
    const fyv = Math.sin(car.angle);
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const ahead = dx * fxv + dy * fyv;
      const side = Math.abs(-dx * fyv + dy * fxv);
      if (ahead > 30 && ahead < 150 && side < 26 && car.speed > 150) {
        car.draft = true;
        break;
      }
    }
  }
}

export function headingTo(car, tx, ty) {
  return angleDelta(Math.atan2(ty - car.y, tx - car.x), car.angle);
}
