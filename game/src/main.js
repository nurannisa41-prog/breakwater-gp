// BREAKWATER GP entry point: wires input, audio, the race simulation and
// rendering together in a fixed-timestep loop, handles menu clicks and
// keyboard shortcuts, and renders deterministic ?shot= staging frames.
import { VIEW_W, VIEW_H, TICK } from './config.js';
import { makeRace, startCountdown, stepRace, stageShot } from './race.js';
import { bakeTrack, drawGantry, drawApexZones, drawGridBoxes } from './render_world.js';
import { drawCar } from './render_cars.js';
import * as FX from './effects.js';
import { drawHud, drawTitle, drawFinish, BUTTONS } from './hud.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = makeInput(canvas);
const audio = makeAudio();

const params = new URLSearchParams(location.search);
const shotKind = params.get('shot');
const seed = parseInt(params.get('seed') || '7', 10);

let race = makeRace(shotKind === 'apex' ? 1 : 0, shotKind === 'apex' ? 1 : 0, seed);
let baked = bakeTrack(race.track);

function rebuild(trackIdx, carIdx) {
  race = makeRace(trackIdx, carIdx, seed);
  baked = bakeTrack(race.track);
}

function handleButtons(buttons) {
  const click = input.takeClick();
  if (!click) return;
  for (const b of buttons) {
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      audio.unlock();
      if (b.id.startsWith('car')) rebuild(race.trackIdx, parseInt(b.id.slice(3), 10));
      else if (b.id.startsWith('track')) rebuild(parseInt(b.id.slice(5), 10), race.carIdx);
      else if (b.id === 'start' || b.id === 'again') startCountdown(race);
      return;
    }
  }
}

function render() {
  const cam = race.fx.cam;
  ctx.fillStyle = race.track.theme.ground;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  const shakeX = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 10 : 0;
  const shakeY = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 10 : 0;
  ctx.translate(VIEW_W / 2 + shakeX, VIEW_H / 2 + shakeY);
  ctx.rotate(cam.tilt || 0);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(baked, 0, 0);
  ctx.drawImage(race.fx.decal, 0, 0);
  if (race.mode === 'title' || race.mode === 'countdown' || race.raceT < 2.5) drawGridBoxes(ctx, race.track);
  drawApexZones(ctx, race.track, race.player);
  FX.drawParticles(ctx, race.fx);
  const sorted = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) {
    const isWinner = race.mode === 'finished' && race.finishOrder[0] === car;
    drawCar(ctx, car, race.raceT, isWinner);
  }
  // The gantry is an overhead bridge: drawn after the cars so they
  // pass under it and its sign plate stays legible at the line.
  const lights = race.mode === 'countdown' ? race.lights : 'go';
  drawGantry(ctx, race.track, lights);
  FX.drawFloaters(ctx, race.fx);
  ctx.restore();

  FX.drawSpeedLines(ctx, race);
  drawHud(ctx, race);
  if (race.mode === 'title') drawTitle(ctx, race);
  else if (race.mode === 'finished') drawFinish(ctx, race);
}

if (shotKind) {
  stageShot(race, shotKind);
  render();
} else {
  let acc = 0;
  let last = performance.now();
  function frame(now) {
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    const state = input.poll();
    const pressed = input.takePressed();
    if (pressed.has('m')) audio.toggleMute();
    if (pressed.has('r') && race.mode !== 'title') startCountdown(race);
    if (race.mode === 'title') handleButtons(BUTTONS.title);
    if (race.mode === 'finished') handleButtons(BUTTONS.finish);
    if (pressed.has('enter') && race.mode === 'title') {
      audio.unlock();
      startCountdown(race);
    }
    if (pressed.has('enter') && race.mode === 'finished') startCountdown(race);
    while (acc >= TICK) {
      stepRace(race, state, TICK, audio);
      acc -= TICK;
    }
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
