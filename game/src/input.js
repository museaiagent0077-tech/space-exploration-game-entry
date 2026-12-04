// input.js — keyboard and mouse, with edge detection so a key press or a
// click fires once instead of once per frame.

/** Keys that scroll the page if we do not swallow them. */
const HANDLED_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
  'w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'e', 'E',
]);

/** Wire a canvas up for keyboard + mouse play. Returns the live input state. */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(), // keys pressed since the last consumePresses()
    mouseX: 0,
    mouseY: 0,
    mouseWorldX: 0,
    mouseWorldY: 0,
    clicked: false, // a click waiting to be consumed
    clickX: 0,
    clickY: 0,
  };

  window.addEventListener('keydown', (event) => {
    if (HANDLED_KEYS.has(event.key)) event.preventDefault();
    if (!event.repeat) {
      input.keys.add(event.key);
      input.pressed.add(event.key);
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.pressed.clear();
  });

  const trackMouse = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  };
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('click', (event) => {
    trackMouse(event);
    input.clicked = true;
    input.clickX = input.mouseX;
    input.clickY = input.mouseY;
  });

  return input;
}

/** Whether a key is held down right now. */
export function keyDown(input, key) {
  return input.keys.has(key);
}

/** Whether a key was pressed since the last consumePresses() call. */
export function keyPressed(input, ...keys) {
  return keys.some((k) => input.pressed.has(k));
}

/** Clear the edge-triggered state after a frame has read it. */
export function consumePresses(input) {
  input.pressed.clear();
  input.clicked = false;
}

/** Thrust/turn/brake controls from the keys: W/Up thrusts, A/D turn, S brakes. */
export function readFlightControls(input) {
  const thrust = keyDown(input, 'w') || keyDown(input, 'W') || keyDown(input, 'ArrowUp') ? 1 : 0;
  const turnLeft = keyDown(input, 'a') || keyDown(input, 'A') || keyDown(input, 'ArrowLeft') ? 1 : 0;
  const turnRight = keyDown(input, 'd') || keyDown(input, 'D') || keyDown(input, 'ArrowRight') ? 1 : 0;
  const brake = keyDown(input, 's') || keyDown(input, 'S') || keyDown(input, 'ArrowDown');
  return { thrust, turn: turnRight - turnLeft, brake };
}
