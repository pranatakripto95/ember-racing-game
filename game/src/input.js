// input.js — keyboard and mouse, in one place. One job: turn raw DOM
// events into the game's plain input state (steer / throttle / brake /
// clicks / menu keys) so the game logic never touches the DOM.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    keys,
    mouseX: 0, mouseY: 0, clicked: false, clickX: 0, clickY: 0,
    pressed: new Set(), // keys pressed since last consume
  };

  function keyName(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    return k;
  }
  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) state.pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - r.left;
    state.mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    state.clickX = e.clientX - r.left;
    state.clickY = e.clientY - r.top;
    state.clicked = true;
  });

  return state;
}

/** Keys pressed since the last call (clears the set). */
export function consumePressed(input) {
  const out = input.pressed;
  input.pressed = new Set();
  return out;
}

/** Drive command from the current keys: arrows or WASD, space to brake. */
export function driveFromKeys(input) {
  const k = input.keys;
  const up = k.has('arrowup') || k.has('w');
  const down = k.has('arrowdown') || k.has('s');
  const left = k.has('arrowleft') || k.has('a');
  const right = k.has('arrowright') || k.has('d');
  const brake = k.has(' ') || down;
  return {
    throttle: up ? 1 : 0,
    brake: brake ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    reverse: down && !up,
  };
}

/** Did the last click land inside this rect? Consumes the click. */
export function clickedIn(input, rect) {
  if (!input.clicked || !rect) return false;
  const hit = input.clickX >= rect.x && input.clickX <= rect.x + rect.w
    && input.clickY >= rect.y && input.clickY <= rect.y + rect.h;
  if (hit) input.clicked = false;
  return hit;
}

export function consumeClick(input) {
  const c = input.clicked;
  input.clicked = false;
  return c;
}
