// Race state machine: grid placement, the 5-light countdown with launch
// RPM, lap/sector progress tracking, live positions and gaps, finish order,
// and deterministic screenshot staging for the ?shot= renders.
import { CARS, FIELD_SIZE, LAPS, mulberry32 } from './config.js';
import { buildTrack, TRACK_DEFS, pointAt, nearestOnTrack } from './tracks.js';
import { makeCar, stepCar, collideCars, updateDraft } from './physics.js';
import { makeDriver, aiInput } from './ai.js';
import * as FX from './effects.js';

const AI_NAMES = ['VEX', 'MIRA', 'OTTO', 'SABLE', 'JUNO'];

export function makeRace(trackIdx = 0, carIdx = 0, seed = 7) {
  const track = buildTrack(TRACK_DEFS[trackIdx]);
  const rng = mulberry32(seed);
  const cars = [];
  const player = makeCar(CARS[carIdx], true, 'YOU');
  cars.push(player);
  for (let i = 0; i < FIELD_SIZE - 1; i++) {
    const car = makeCar(CARS[(carIdx + i + 1) % CARS.length], false, AI_NAMES[i]);
    car.ai = makeDriver(rng, 0.55 + i * 0.09);
    cars.push(car);
  }
  const race = {
    track,
    trackIdx,
    carIdx,
    cars,
    player,
    mode: 'title',
    raceT: 0,
    laps: LAPS,
    countT: 0,
    lights: 0,
    goT: 0,
    launchRpm: 0,
    order: [...cars],
    finishOrder: [],
    playerPos: 1,
    playerGap: 0,
    fx: FX.makeEffects(track.world.w, track.world.h),
    message: '',
    messageT: 0,
  };
  placeGrid(race);
  return race;
}

export function placeGrid(race) {
  const { track } = race;
  const start = track.samples[track.startIndex];
  race.cars.forEach((car, i) => {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const back = 70 + row * 76;
    const pos = pointAt(track, start.s - back, side * (track.width / 4));
    car.x = pos.x;
    car.y = pos.y;
    car.angle = pos.angle;
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
    car.trackIndex = pos.index;
    car.lap = 1;
    car.sector = 0;
    car.finished = false;
    car.finishTime = 0;
    car.progress = -back;
    car.apexCount = 0;
    car.surgeT = 0;
    car.surgeCd = 0;
    car.bestLap = 0;
    car.lapStart = 0;
    car.launchBoost = 0;
  });
}

export function startCountdown(race) {
  placeGrid(race);
  race.mode = 'countdown';
  race.countT = 0;
  race.lights = 0;
  race.raceT = 0;
  race.goT = 0;
  race.launchRpm = 0;
  race.finishOrder = [];
  race.fx.decalCtx.clearRect(0, 0, race.track.world.w, race.track.world.h);
  FX.updateCamera(race.fx, race.player, 0, true);
}

function updateProgress(race, car) {
  const near = nearestOnTrack(race.track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  const s = race.track.samples[near.index].s;
  const sector = Math.floor((s / race.track.length) * 4) % 4;
  if (race.mode === 'racing' && !car.finished) {
    if (car.sector === 3 && sector === 0) {
      const lapTime = race.raceT - car.lapStart;
      if (lapTime > 5) car.bestLap = car.bestLap === 0 ? lapTime : Math.min(car.bestLap, lapTime);
      car.lap += 1;
      car.lapStart = race.raceT;
      if (car.lap > race.laps) {
        car.finished = true;
        car.finishTime = race.raceT;
        race.finishOrder.push(car);
        if (car.isPlayer) {
          race.mode = 'finished';
          FX.burstConfetti(race.fx, car.x, car.y, 80);
          FX.burstConfettiShower(race.fx, car.x, car.y - 20, 70, 340);
        }
      }
    }
    if (sector === (car.sector + 1) % 4 || (car.sector === 3 && sector === 0)) car.sector = sector;
  }
  car.progress = (car.lap - 1) * race.track.length + s;
}

export function stepRace(race, input, dt, audio) {
  const fxApi = {
    scrape(car, near) {
      FX.burstSparks(race.fx, car.x, car.y, -near.sample.nx * Math.sign(near.lateral), -near.sample.ny * Math.sign(near.lateral), 13);
      FX.stampScuff(race.fx, car.x, car.y);
      if (car.isPlayer) race.fx.cam.shake = Math.min(1, race.fx.cam.shake + 0.55);
    },
    kerb(car, near) {
      FX.burstKerbSparks(race.fx, car, Math.sign(near.lateral) || 1, 9);
    },
    dust(car, big) {
      FX.burstDust(race.fx, car.x, car.y, big ? 8 : 2);
    },
    drift(car) {
      FX.stampSkid(race.fx, car.x - Math.cos(car.angle) * 16, car.y - Math.sin(car.angle) * 16, car.angle);
      if (Math.random() < 0.5) FX.burstSmoke(race.fx, car.x, car.y, 1);
    },
    apex(car) {
      FX.addFloater(race.fx, car.x, car.y - 30, '+APEX SURGE', '#ffd166', 20);
      if (car.isPlayer) {
        audio.surge();
        race.message = 'APEX SURGE!';
        race.messageT = 1.1;
      }
    },
    bump(a, b) {
      FX.burstSparks(race.fx, (a.x + b.x) / 2, (a.y + b.y) / 2, 0, -1, 6);
      if (a.isPlayer || b.isPlayer) {
        audio.bump();
        race.fx.cam.shake = Math.min(1, race.fx.cam.shake + 0.4);
      }
    },
  };

  if (race.mode === 'countdown') {
    race.countT += dt;
    const prevLights = race.lights;
    race.lights = Math.min(5, Math.floor(race.countT / 0.55));
    if (race.lights !== prevLights && race.lights > 0) audio.countBeep(false);
    if (input.throttle > 0) race.launchRpm = Math.min(1, race.launchRpm + dt * 1.7);
    else race.launchRpm = Math.max(0, race.launchRpm - dt * 2.2);
    if (race.countT > 3.2) {
      race.mode = 'racing';
      race.goT = 0.9;
      audio.countBeep(true);
      if (race.launchRpm > 0.55 && race.launchRpm < 0.85) {
        race.player.launchBoost = 1.1;
        race.message = 'PERFECT LAUNCH!';
        race.messageT = 1.4;
        FX.burstSmoke(race.fx, race.player.x, race.player.y, 10);
      } else if (race.launchRpm >= 0.85) {
        race.player.launchBoost = -0.4;
        race.message = 'WHEELSPIN!';
        race.messageT = 1.2;
      }
      for (const car of race.cars) car.lapStart = 0;
    }
    FX.stepEffects(race.fx, dt);
    FX.updateCamera(race.fx, race.player, dt);
    return;
  }

  if (race.mode === 'racing' || race.mode === 'finished') {
    race.raceT += dt;
    race.goT = Math.max(0, race.goT - dt);
    updateDraft(race.cars);
    for (const car of race.cars) {
      const inp = car.isPlayer ? input : aiInput(car, race.track, race, dt);
      if (car.finished) inp.throttle = 0.4;
      stepCar(car, inp, race.track, dt, fxApi);
      updateProgress(race, car);
      if (Math.abs(car.speed) / car.profile.topSpeed > 0.75 && Math.random() < 0.45) {
        FX.burstStreaks(race.fx, car, 2);
      }
    }
    collideCars(race.cars, fxApi);
    race.order = [...race.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    race.playerPos = race.order.indexOf(race.player) + 1;
    const leader = race.order[0];
    race.playerGap = leader === race.player
      ? (race.order[1] ? -(leader.progress - race.order[1].progress) / Math.max(60, Math.abs(race.order[1].speed)) : 0)
      : (leader.progress - race.player.progress) / Math.max(60, Math.abs(race.player.speed));
    FX.stepEffects(race.fx, dt);
    FX.updateCamera(race.fx, race.player, dt);
    race.messageT = Math.max(0, race.messageT - dt);
    audio.engine(Math.abs(race.player.speed) / race.player.profile.topSpeed, race.player.drifting, race.player.scrapeT > 0);
  }
}

export function stageShot(race, kind) {
  const { track } = race;
  const start = track.samples[track.startIndex];

  if (kind === 'cover') {
    race.mode = 'racing';
    race.raceT = 96.4;
    // Photo-finish under the gantry, framed tight and level: the
    // player's BRUISER bullies an inside pass across the checkered
    // line half a car length ahead of the NEEDLE (-0.06s) at full
    // surge, the DART and the pack streaming out of the final corner
    // behind them. Big cars, clean horizontal sweep, marina pier and
    // grandstand sitting inside the frame edges.
    const sLine = start.s;
    const spots = [
      { s: sLine + 58, lat: -20, car: 0, speed: 335, drift: 0.1 },
      { s: sLine - 14, lat: 30, car: 2, speed: 326, drift: -0.04 },
      { s: sLine - 104, lat: -32, car: 1, speed: 314, drift: -0.1 },
      { s: sLine - 188, lat: 26, car: 3, speed: 302, drift: 0.07 },
      { s: sLine - 276, lat: -16, car: 4, speed: 292, drift: -0.08 },
      { s: sLine - 368, lat: 30, car: 5, speed: 282, drift: 0.05 },
    ];
    // Chassis story on the contact sheet: BRUISER (player) vs NEEDLE at
    // the line, DART close behind — all three silhouettes in one frame.
    race.player.profile = CARS[1];
    race.cars[2].profile = CARS[2];
    race.cars[1].profile = CARS[0];
    for (const sp of spots) {
      const car = race.cars[sp.car];
      const pos = pointAt(track, sp.s, sp.lat);
      car.x = pos.x;
      car.y = pos.y;
      car.angle = pos.angle + sp.drift;
      car.vx = Math.cos(pos.angle) * sp.speed;
      car.vy = Math.sin(pos.angle) * sp.speed;
      car.speed = sp.speed;
      car.trackIndex = pos.index;
      car.lap = 3;
      car.sector = 3;
      car.progress = 2 * track.length + sp.s;
      car.bestLap = 31.42;
      car.apexCount = 7;
      car.drifting = Math.abs(sp.drift) > 0.08;
      car.steerVis = sp.drift > 0 ? -0.9 : 0.5;
    }
    race.player.surgeT = 0.85;
    race.player.draft = true;
    race.cars[2].surgeT = 0.6;
    race.cars[2].brakeHeat = 0.7;
    race.cars[1].scrapeT = 0.2;
    // Twin skid arcs unwinding out of the final corner and straightening
    // across the checkered line under the leaders.
    for (let i = 0; i < 64; i++) {
      const t = i / 63;
      const sPos = sLine - 460 + t * 500;
      const lat = 46 - Math.sin(t * Math.PI * 1.05) * 34 - t * 18;
      const a = pointAt(track, sPos, lat);
      FX.stampSkid(race.fx, a.x, a.y, a.angle);
      FX.stampSkid(race.fx, a.x, a.y, a.angle);
      const b = pointAt(track, sPos, lat - 50 + t * 30);
      FX.stampSkid(race.fx, b.x, b.y, b.angle);
    }
    FX.burstStreaks(race.fx, race.player, 7);
    FX.burstStreaks(race.fx, race.cars[2], 5);
    FX.burstStreaks(race.fx, race.cars[1], 4);
    // A light wisp off the BRUISER's rear wheels only — enough to sell
    // the power slide without hiding any car behind a smoke blob.
    FX.burstSmoke(race.fx, race.player.x - Math.cos(race.player.angle) * 36, race.player.y - Math.sin(race.player.angle) * 36, 4);
    FX.burstSparks(race.fx, race.cars[1].x + 20, race.cars[1].y, -0.4, -1, 14);
    // Kerb sparks where both leaders clipped the final apex on the way
    // out, frozen at the wheels as they cross the line.
    FX.burstKerbSparks(race.fx, race.player, 1, 26);
    FX.burstKerbSparks(race.fx, race.cars[2], -1, 18);
    for (let i = 0; i < 9; i++) {
      const kp = pointAt(track, sLine - 170 + i * 11, 66 + Math.sin(i * 0.9) * 4);
      FX.stampScuff(race.fx, kp.x, kp.y);
    }
    FX.addFloater(race.fx, race.player.x - 8, race.player.y - 64, '+APEX SURGE', '#ffd166', 22);
    race.order = [...race.cars].sort((a, b) => b.progress - a.progress);
    race.playerPos = 1;
    race.playerGap = -0.06;
    FX.updateCamera(race.fx, race.player, 0, true);
    // Level camera, tight framing: the gantry sits at screen (785, 425)
    // with the pack sweeping in from the final corner at left, cars
    // large enough to read at thumbnail size and both landmarks — the
    // grandstand upper-left and the marina pier upper-right — sitting
    // unclipped inside the frame. No tilt — the road's own diagonal
    // carries the composition.
    const zoom = 1.19;
    race.fx.cam.x = start.x - (785 - 640) / zoom;
    race.fx.cam.y = start.y - (425 - 360) / zoom;
    race.fx.cam.zoom = zoom;
    race.fx.cam.tilt = 0;
  } else if (kind === 'start') {
    // The countdown beat: four red lights lit, the launch-RPM needle
    // sitting in the green zone, six cars staged on the grid boxes
    // under the gantry. The frame sells the launch-timing mechanic at
    // a glance — hold W, release in the green on GO!
    race.mode = 'countdown';
    race.countT = 2.3;
    race.lights = 4;
    race.launchRpm = 0.7;
    placeGrid(race);
    for (const car of race.cars) FX.burstSmoke(race.fx, car.x - 20, car.y, 2);
    for (const car of race.cars) FX.burstIdleTicks(race.fx, car);
    FX.updateCamera(race.fx, race.player, 0, true);
    race.fx.cam.zoom = 1.02;
    // Frame grid and turn 1 together: the staged launch in the lower
    // left, the amber apex target strip on turn 1's inside kerb upper
    // right, marina pier and grandstand inside the edges.
    race.fx.cam.x += Math.cos(race.player.angle) * 372;
    race.fx.cam.y += Math.sin(race.player.angle) * 372 - 40;
  } else if (kind === 'apex') {
    race.mode = 'racing';
    race.raceT = 41.2;
    let apexIdx = 0;
    let worst = 0;
    track.samples.forEach((p, i) => {
      if (Math.abs(p.curve) > worst) {
        worst = Math.abs(p.curve);
        apexIdx = i;
      }
    });
    const apex = track.samples[apexIdx];
    const inside = apex.curve > 0 ? -1 : 1;
    const pPos = pointAt(track, apex.s - 10, inside * (track.width / 2 - 22));
    race.player.x = pPos.x;
    race.player.y = pPos.y;
    race.player.angle = pPos.angle + inside * 0.22;
    race.player.speed = 168;
    race.player.vx = Math.cos(race.player.angle) * 168;
    race.player.vy = Math.sin(race.player.angle) * 168;
    race.player.trackIndex = pPos.index;
    race.player.lap = 2;
    race.player.sector = 1;
    race.player.surgeT = 0.8;
    race.player.apexCount = 3;
    race.player.drifting = true;
    race.player.slip = 0.3;
    race.player.steerVis = inside;
    race.player.profile = CARS[2]; // NEEDLE longtail: showcase car variety on saltflat
    race.player.brakeHeat = 0.95; // trail-braking into the hairpin, brake lights lit
    race.player.progress = track.length + apex.s;

    const aiPos = pointAt(track, apex.s + 205, -inside * (track.width / 2 + 72));
    const ai = race.cars[1];
    ai.x = aiPos.x;
    ai.y = aiPos.y;
    ai.angle = aiPos.angle - inside * 0.3;
    ai.speed = 140;
    ai.vx = Math.cos(ai.angle) * 140;
    ai.vy = Math.sin(ai.angle) * 140;
    ai.trackIndex = aiPos.index;
    ai.lap = 2;
    ai.offTrack = true;
    ai.drifting = true;
    ai.slip = -0.34;
    ai.profile = CARS[1]; // BRUISER in the sand keeps the NEEDLE silhouette unique to the player
    ai.brakeHeat = 0.55;
    ai.steerVis = -inside * 0.85; // counter-steering through the slide
    ai.progress = track.length + apex.s + 205;

    const third = pointAt(track, apex.s - 130, 10);
    race.cars[2].x = third.x;
    race.cars[2].y = third.y;
    race.cars[2].angle = third.angle;
    race.cars[2].speed = 205;
    race.cars[2].trackIndex = third.index;
    race.cars[2].lap = 2;
    race.cars[2].brakeHeat = 0.85; // braking for the hairpin
    race.cars[2].steerVis = inside * 0.7; // turning in
    race.cars[2].profile = CARS[0]; // DART approaching: third chassis on show
    race.cars[2].progress = track.length + apex.s - 130;

    for (let i = 0; i < 34; i++) {
      const p = pointAt(track, apex.s - 118 + i * 4.2, inside * (track.width / 2 - 26) + Math.sin(i * 0.8) * 6);
      FX.stampSkid(race.fx, p.x, p.y, p.angle);
      const q = pointAt(track, apex.s - 118 + i * 4.2, inside * (track.width / 2 - 40) + Math.sin(i * 0.8) * 6);
      FX.stampSkid(race.fx, q.x, q.y, q.angle);
    }
    FX.burstDust(race.fx, ai.x, ai.y, 30);
    FX.burstDust(race.fx, ai.x - Math.cos(ai.angle) * 34, ai.y - Math.sin(ai.angle) * 34, 16);
    FX.burstDust(race.fx, ai.x - Math.cos(ai.angle) * 68, ai.y - Math.sin(ai.angle) * 68, 10);
    // Round dust puffs trail the wide-sliding BRUISER while the NEEDLE
    // carves the tight inside line: chassis behaviour contrast that
    // stays crisp instead of smearing across the frame.
    FX.burstSmoke(race.fx, race.player.x, race.player.y, 6);
    // Kerb-scrape cue at the +APEX clip: the NEEDLE's inside wheels ride
    // the kerb band, spraying sparks backward off the vermilion kerb.
    FX.burstKerbSparks(race.fx, race.player, inside, 38);
    for (let i = 0; i < 8; i++) {
      const kp = pointAt(track, apex.s - 52 + i * 9, inside * (track.width / 2 - 12) + Math.sin(i * 0.9) * 3);
      FX.stampScuff(race.fx, kp.x, kp.y);
    }
    FX.addFloater(race.fx, race.player.x, race.player.y - 42, '+APEX', '#ffd166', 24);
    race.order = [...race.cars].sort((a, b) => b.progress - a.progress);
    race.playerPos = 2;
    race.playerGap = 0.62;
    FX.updateCamera(race.fx, race.player, 0, true);
    // Frame the whole story: NEEDLE on the inside apex, the BRUISER's
    // dust trail up-left, the chasing DART below — nothing clipped.
    race.fx.cam.zoom = 1.22;
    race.fx.cam.x += 98;
    race.fx.cam.y -= 88;
  } else if (kind === 'finish') {
    // Finish on the Breakwater straight: the field has crossed the
    // line under the gantry, confetti mid-flight, and the centered
    // standings card sits over the dark harbor contrast — a balanced,
    // symmetrical payoff frame.
    race.mode = 'finished';
    race.raceT = 98.7;
    const gaps = [0, 0.18, 0.41, 0.77, 1.24, 2.03];
    race.finishOrder = [...race.cars];
    race.cars.forEach((car, i) => {
      const pos = pointAt(track, start.s + 40 + i * 56, (i % 2 ? 1 : -1) * 26);
      car.x = pos.x;
      car.y = pos.y;
      car.angle = pos.angle;
      car.speed = 150;
      car.vx = Math.cos(pos.angle) * car.speed;
      car.vy = Math.sin(pos.angle) * car.speed;
      car.trackIndex = pos.index;
      car.finished = true;
      car.finishTime = 98.7 + gaps[i];
      car.lap = 4;
      car.bestLap = 31.42 + i * 0.37;
      car.apexCount = 8 - i;
      car.progress = 3 * track.length + 40 + i * 56;
    });
    race.order = [...race.cars];
    race.playerPos = 1;
    // Celebration shower already mid-flight, spread along the gantry so
    // the frozen frame shows confetti falling around the winner, clear
    // of the standings card's centre.
    const gantry = pointAt(track, start.s + 6, 0);
    FX.burstConfettiShower(race.fx, gantry.x, gantry.y - 40, 110, 460);
    FX.burstConfettiShower(race.fx, race.player.x, race.player.y - 30, 50, 220);
    for (let i = 0; i < 20; i++) {
      const p = pointAt(track, start.s - 60 + i * 8, Math.sin(i * 0.8) * 30);
      FX.stampSkid(race.fx, p.x, p.y, p.angle);
    }
    FX.updateCamera(race.fx, race.player, 0, true);
    // Place the winner at screen (1010, 465): right of the centered
    // standings card and clear of the buttons, gold glow and gantry
    // confetti in frame, grandstand balancing the left side.
    race.fx.cam.zoom = 1.14;
    race.fx.cam.x = race.player.x - (1010 - 640) / 1.14;
    race.fx.cam.y = race.player.y - (465 - 360) / 1.14;
  }
}
