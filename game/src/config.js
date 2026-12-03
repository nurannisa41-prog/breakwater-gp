// BREAKWATER GP configuration: view size, car stat blocks, shared palette,
// and small math helpers used across the simulation.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TICK = 1 / 60;
export const LAPS = 3;
export const FIELD_SIZE = 6;

export const CARS = [
  { id: 'dart', name: 'DART', color: '#d7263d', accent: '#f7f7f2', topSpeed: 342, accel: 212, grip: 9.4, turn: 3.15, brake: 335, len: 52, wid: 26 },
  { id: 'bruiser', name: 'BRUISER', color: '#e8a51c', accent: '#262b31', topSpeed: 356, accel: 198, grip: 7.5, turn: 2.72, brake: 302, len: 50, wid: 30 },
  { id: 'needle', name: 'NEEDLE', color: '#1c6dd9', accent: '#bfe3ff', topSpeed: 380, accel: 226, grip: 8.1, turn: 2.88, brake: 264, len: 58, wid: 24 },
];

export const PALETTE = {
  ink: '#14202a',
  cream: '#f7f7f2',
  vermilion: '#e84a27',
  gold: '#ffd166',
  hudBg: 'rgba(7,26,36,0.88)',
  hudBorder: '#d4a359',
  hudText: '#e8f4f8',
  hudDim: '#9fb6c4',
};

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function mulberry32(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
