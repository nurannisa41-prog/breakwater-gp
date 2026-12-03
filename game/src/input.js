// Input: keyboard driving state (WASD/arrows/space), one-shot key presses
// for menus, and canvas pointer clicks mapped into canvas coordinates.
export function makeInput(canvas) {
  const keys = new Set();
  const state = { steer: 0, throttle: 0, brake: 0, clicked: null, pressed: new Set() };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys.add(e.key.toLowerCase());
    state.pressed.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    state.clicked = {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  });

  return {
    poll() {
      const left = keys.has('a') || keys.has('arrowleft');
      const right = keys.has('d') || keys.has('arrowright');
      state.steer = (right ? 1 : 0) - (left ? 1 : 0);
      state.throttle = keys.has('w') || keys.has('arrowup') ? 1 : 0;
      state.brake = keys.has('s') || keys.has('arrowdown') || keys.has(' ') ? 1 : 0;
      return state;
    },
    takeClick() {
      const c = state.clicked;
      state.clicked = null;
      return c;
    },
    takePressed() {
      const p = new Set(state.pressed);
      state.pressed.clear();
      return p;
    },
  };
}
