// Golden Boot input: keyboard movement, mouse aim, curl keys for bent shots,
// a through-ball key, and touch stick plus buttons. The game reads a single
// control state each frame; edge-triggered presses are queued.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const state = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    press: false,    // hold F: the whole team presses the carrier
    curve: 0,        // -1 curl left .. 1 curl right, read while charging
    aimX: null,      // canvas-space mouse aim, null when the mouse has not moved
    aimY: null,
    mouseDown: false,
    stickX: 0,
    stickY: 0,
    stickActive: false,
  };
  const touchHeld = { pass: false, shoot: false, sprint: false, tackle: false, through: false };
  const touchPressed = new Set();

  function press(code) {
    if (!keys.has(code)) pressed.add(code);
    keys.add(code);
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    press(code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    state.mouseDown = false;
  });

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event);
    state.aimX = p.x;
    state.aimY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPoint(event);
    state.aimX = p.x;
    state.aimY = p.y;
    if (event.button === 0) {
      state.mouseDown = true;
      pressed.add('MouseShoot');
    }
    if (event.button === 2) pressed.add('MousePass');
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) state.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Touch stick.
  const stick = document.getElementById('stick');
  const knob = document.getElementById('stick-knob');
  let stickId = null;
  function stickMove(event) {
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (event.clientX - cx) / (rect.width / 2);
    let dy = (event.clientY - cy) / (rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    state.stickX = dx;
    state.stickY = dy;
    knob.style.transform = 'translate(' + dx * 34 + 'px,' + dy * 34 + 'px)';
  }
  if (stick) {
    stick.addEventListener('pointerdown', (event) => {
      stickId = event.pointerId;
      state.stickActive = true;
      stick.setPointerCapture(stickId);
      stickMove(event);
      event.preventDefault();
    });
    stick.addEventListener('pointermove', (event) => {
      if (event.pointerId === stickId) stickMove(event);
    });
    const endStick = (event) => {
      if (event.pointerId !== stickId) return;
      stickId = null;
      state.stickActive = false;
      state.stickX = 0;
      state.stickY = 0;
      knob.style.transform = '';
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);
  }

  const buttonMap = [
    ['btn-pass', 'pass', 'TouchPass'],
    ['btn-shoot', 'shoot', 'TouchShoot'],
    ['btn-through', 'through', 'TouchThrough'],
    ['btn-sprint', 'sprint', null],
    ['btn-tackle', 'tackle', 'TouchTackle'],
  ];
  for (const [id, key, pressName] of buttonMap) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener('pointerdown', (event) => {
      touchHeld[key] = true;
      if (pressName) touchPressed.add(pressName);
      event.preventDefault();
    });
    const release = () => {
      touchHeld[key] = false;
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  }

  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    document.body.classList.add('touch');
  }

  function held(...codes) {
    return codes.some((c) => keys.has(c));
  }

  return {
    state,
    held,
    wasPressed(code) {
      return pressed.has(code);
    },
    anyPressed(...codes) {
      return codes.some((c) => pressed.has(c));
    },
    touchWasPressed(name) {
      return touchPressed.has(name);
    },
    touchHeld,
    poll() {
      let x = 0;
      let y = 0;
      if (held('ArrowLeft', 'KeyA')) x -= 1;
      if (held('ArrowRight', 'KeyD')) x += 1;
      if (held('ArrowUp', 'KeyW')) y -= 1;
      if (held('ArrowDown', 'KeyS')) y += 1;
      if (state.stickActive) {
        x = state.stickX;
        y = state.stickY;
      }
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      state.moveX = x;
      state.moveY = y;
      state.sprint = held('ShiftLeft', 'ShiftRight', 'KeyK') || touchHeld.sprint;
      state.press = held('KeyF');
      // Curl: J / comma bends left, L / period bends right. On touch, the
      // stick's sideways lean while SHOOT is held dials the curl in.
      let curve = 0;
      if (held('KeyJ', 'Comma')) curve -= 1;
      if (held('KeyL', 'Period')) curve += 1;
      if (touchHeld.shoot && state.stickActive) curve = state.stickX;
      state.curve = Math.max(-1, Math.min(1, curve));
      return state;
    },
    endFrame() {
      pressed.clear();
      touchPressed.clear();
    },
    // Scripted input for the selftest autopilot.
    inject(codes) {
      for (const code of codes) press(code);
    },
    releaseAll() {
      keys.clear();
    },
  };
}
