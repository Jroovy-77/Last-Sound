// Keyboard state keyed by KeyboardEvent.code (layout independent, works with Thai layout).

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft',
  'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE', 'Space', 'Escape',
  'Digit1', 'Digit2', 'Digit3',
]);

export function createInput(target = window) {
  const down = new Set();
  const pressedThisFrame = new Set();
  const firstKeyListeners = [];
  let anyKeySeen = false;

  function onKeyDown(e) {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!anyKeySeen) {
      anyKeySeen = true;
      firstKeyListeners.forEach((fn) => fn());
    }
    if (!e.repeat) pressedThisFrame.add(e.code);
    down.add(e.code);
  }

  function onKeyUp(e) {
    down.delete(e.code);
  }

  function onBlur() {
    down.clear();
  }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  return {
    isDown: (code) => down.has(code),
    wasPressed: (code) => pressedThisFrame.has(code),
    dashPressed: () => pressedThisFrame.has('ShiftLeft') || pressedThisFrame.has('ShiftRight'),
    /** Movement intent in screen space: x = right, y = up. */
    moveAxis() {
      const x = (down.has('KeyD') ? 1 : 0) - (down.has('KeyA') ? 1 : 0);
      const y = (down.has('KeyW') ? 1 : 0) - (down.has('KeyS') ? 1 : 0);
      return { x, y };
    },
    /** Call once per simulation step after game logic consumed presses. */
    endStep() {
      pressedThisFrame.clear();
    },
    /** Run fn on the first key press (used to unlock the AudioContext). */
    onFirstKey(fn) {
      if (anyKeySeen) fn();
      else firstKeyListeners.push(fn);
    },
  };
}
