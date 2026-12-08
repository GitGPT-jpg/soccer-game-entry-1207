// Keyboard and mouse: WASD/arrows move, J passes (or tackles), hold K to charge a shot,
// Shift sprints, Tab switches player, R restarts. Clicking the pitch sets a run target and
// the on-screen buttons mirror the keys for mouse-only play.

export const BUTTONS = [
  { id: 'pass', label: 'PASS', x: 700, y: 540, w: 74, h: 34 },
  { id: 'shoot', label: 'SHOOT', x: 782, y: 540, w: 74, h: 34 },
  { id: 'sprint', label: 'SPRINT', x: 864, y: 540, w: 82, h: 34 },
  { id: 'restart', label: 'RESTART', x: 14, y: 540, w: 92, h: 34 },
  { id: 'kickoff', label: 'KICK OFF', x: 404, y: 372, w: 152, h: 42 },
];

export function createInput(canvas, toLogical) {
  const keys = new Set();
  const state = {
    mouseTarget: null,
    mouseDown: false,
    pressed: new Set(),
    released: new Set(),
    buttonsDown: new Set(),
    buttonsPressed: new Set(),
  };

  function buttonAt(x, y) {
    return BUTTONS.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null;
  }

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(key)) event.preventDefault();
    if (!keys.has(key)) state.pressed.add(key);
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    keys.delete(key);
    state.released.add(key);
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    const button = buttonAt(point.x, point.y);
    state.mouseDown = true;
    if (button) {
      state.buttonsDown.add(button.id);
      state.buttonsPressed.add(button.id);
    } else {
      state.mouseTarget = point;
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!state.mouseDown || !state.mouseTarget) return;
    state.mouseTarget = toLogical(event.clientX, event.clientY);
  });
  window.addEventListener('pointerup', () => {
    state.mouseDown = false;
    state.buttonsDown.clear();
  });

  function read(state2, controlled) {
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    const up = keys.has('w') || keys.has('arrowup');
    const down = keys.has('s') || keys.has('arrowdown');
    let moveX = (right ? 1 : 0) - (left ? 1 : 0);
    let moveY = (down ? 1 : 0) - (up ? 1 : 0);
    if (moveX === 0 && moveY === 0 && state.mouseTarget && controlled) {
      const dx = state.mouseTarget.x - controlled.x;
      const dy = state.mouseTarget.y - controlled.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) {
        moveX = dx / dist;
        moveY = dy / dist;
      } else {
        state.mouseTarget = null;
      }
    }
    const shootHeld = keys.has('k') || keys.has('x') || state.buttonsDown.has('shoot');
    const input = {
      moveX,
      moveY,
      sprint: keys.has('shift') || state.buttonsDown.has('sprint'),
      pass: state.pressed.has('j') || state.pressed.has('z') || state.buttonsPressed.has('pass'),
      tackle: state.pressed.has('j') || state.pressed.has('z') || state.buttonsPressed.has('pass'),
      shootHeld,
      shootReleased: state.released.has('k') || state.released.has('x') || (state2.charging && !shootHeld && state.released.size > 0),
      switchPlayer: state.pressed.has('tab') || state.pressed.has(' '),
      start: state.pressed.has('enter') || state.buttonsPressed.has('kickoff') || state.buttonsPressed.has('restart'),
      restart: state.pressed.has('r') || state.buttonsPressed.has('restart'),
      autopilot: false,
    };
    state.pressed.clear();
    state.released.clear();
    state.buttonsPressed.clear();
    return input;
  }

  return { read, state };
}
