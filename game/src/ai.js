// AI drivers: each follows the spline with a look-ahead point and a personal
// lateral lane, brakes for upcoming curvature with per-driver jitter, moves
// aside to overtake, and uses a gentle elastic pace trim that keeps the
// field close until the final sector of the last lap.
import { clamp } from './config.js';
import { pointAt, maxCurveAhead, cornerSpeedLimit } from './tracks.js';
import { headingTo } from './physics.js';

export function makeDriver(rng, skill) {
  return {
    skill,
    lane: (rng() - 0.5) * 60,
    laneTarget: 0,
    brakeJitter: 0.9 + rng() * 0.22,
    aggression: 0.4 + rng() * 0.6,
    laneT: rng() * 4,
  };
}

export function aiInput(car, track, race, dt) {
  const d = car.ai;
  const p = car.profile;
  const lookAhead = 90 + Math.abs(car.speed) * 0.55;

  d.laneT -= dt;
  if (d.laneT <= 0) {
    d.laneT = 2.5 + Math.random() * 3;
    d.laneTarget = (Math.random() - 0.5) * (track.width - 70);
  }
  const fxv = Math.cos(car.angle);
  const fyv = Math.sin(car.angle);
  for (const other of race.cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * fxv + dy * fyv;
    const side = -dx * fyv + dy * fxv;
    if (ahead > 0 && ahead < 110 && Math.abs(side) < 30) {
      d.laneTarget = clamp(side > 0 ? -track.width / 3 : track.width / 3, -track.width / 2 + 24, track.width / 2 - 24);
    }
  }
  d.lane += (d.laneTarget - d.lane) * Math.min(1, dt * 1.4);

  const target = pointAt(track, track.samples[car.trackIndex].s + lookAhead, d.lane);
  const steer = clamp(headingTo(car, target.x, target.y) * 2.4, -1, 1);

  const curve = maxCurveAhead(track, car.trackIndex, 46);
  let targetSpeed = cornerSpeedLimit(curve) * d.brakeJitter * (0.82 + d.skill * 0.2);
  const finalSector = car.lap === race.laps && car.sector >= 3;
  if (!finalSector && race.player) {
    const gap = race.player.progress - car.progress;
    targetSpeed *= 1 + clamp(gap / 9000, -0.06, 0.06);
  }
  targetSpeed = Math.min(targetSpeed, p.topSpeed * (0.9 + d.skill * 0.12));
  const brake = car.speed > targetSpeed + 12 ? clamp((car.speed - targetSpeed) / 90, 0.25, 1) : 0;
  return { steer, throttle: brake > 0 ? 0 : 1, brake };
}
