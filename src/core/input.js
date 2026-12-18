// Keyboard and controller, read as actions (core/bindings.js). Two ways out:
//   the sim:  isDown / wasPressed / moveAxis, presses latched until the next step (endStep)
//   the UI:   onPress(fn) gets every press { device: 'key' | 'pad', code, action, nav, repeat }. nav is the
//             fixed menu meaning (up down left right ok back), which a rebind never changes.
//             fn returns true = used; nobody after it sees the press.
// Controllers are polled: poll() once per frame, before anything reads them.

import { canon } from './bindings.js';

const NAV_KEY = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'ok', Space: 'ok', Escape: 'back',
};
const NAV_PAD = { B0: 'ok', B1: 'back', B12: 'up', B13: 'down', B14: 'left', B15: 'right' };
const DPAD = { B12: [0, 1], B13: [0, -1], B14: [-1, 0], B15: [1, 0] };
const DEAD = 0.22; // stick: ignored below this
const TRIGGER_ON = 0.45; // an analog trigger counts as pressed above this...
const TRIGGER_OFF = 0.3; // ...and let go below this
const NAV_ON = 0.6; // stick tilt that moves a menu...
const NAV_OFF = 0.4; // ...and the tilt that ends it
const REPEAT_DELAY = 420; // ms a direction is held before a menu keeps moving
const REPEAT_EVERY = 120;

/** Radial dead zone, rescaled so the move starts at 0. y up. */
export function stickAxis(x, y, dead = DEAD) {
  const m = Math.hypot(x, y);
  if (!(m > dead)) return { x: 0, y: 0 };
  const k = Math.min(1, (m - dead) / (1 - dead)) / m;
  return { x: x * k, y: y * k };
}

/** Which button pictures fit a controller's id. "Xbox Wireless Controller" also says "Wireless Controller". */
export function padStyle(id = '') {
  if (/xbox|xinput|045e/i.test(id)) return 'xbox';
  return /054c|dualsense|dualshock|playstation|wireless controller/i.test(id) ? 'ps' : 'xbox';
}

export function createInput(bindings, target = window, getPads = () => navigator.getGamepads?.() ?? []) {
  const down = new Set(); // keys held
  let padDown = new Set(); // controller buttons held
  let stick = { x: 0, y: 0 };
  let stickNav = null;
  const hold = { nav: null, next: 0 }; // controller direction held in a menu
  const pressed = new Set(); // actions pressed since the last step
  const first = [];
  const handlers = [];
  const deviceListeners = [];
  const lostListeners = [];
  const gestureListeners = [];
  let device = 'key';
  let pad = null; // { id, style, standard } of the controller used last

  function setDevice(d, info = pad) {
    const style = pad?.style;
    const had = !!pad;
    pad = info;
    if (d === device && style === pad?.style && had === !!pad) return;
    device = d;
    deviceListeners.forEach((fn) => fn());
  }

  /** Hand a press round. Returns true when a screen used it. */
  function send(p) {
    for (const fn of first) if (fn(p)) return true;
    if (p.action && !p.repeat) pressed.add(p.action);
    for (const fn of handlers) if (fn(p)) return true;
    return false;
  }

  function onKeyDown(e) {
    const code = canon(e.code);
    // browser shortcuts (Ctrl + R) stay the browser's
    if ((e.ctrlKey || e.metaKey || e.altKey) && !/^(Control|Alt|Meta)/.test(code)) return;
    if (/^F\d+$/.test(code)) return;
    gestureListeners.forEach((fn) => fn());
    setDevice('key');
    const action = bindings.actionOf('key', code);
    const used = send({ device: 'key', code, action, nav: NAV_KEY[code] ?? null, repeat: e.repeat });
    down.add(code);
    if (used || action || (NAV_KEY[code] && code !== 'Enter')) e.preventDefault();
  }
  const onKeyUp = (e) => down.delete(canon(e.code));
  const onBlur = () => down.clear();

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  // No mouse: mouse events never reach the game and the cursor is hidden (style.css .no-mouse).
  // A click still gives the page (itch iframe) keyboard focus. ?mouse turns the mouse back on (dev sound panel).
  if (!new URLSearchParams(globalThis.location?.search).has('mouse') && globalThis.document) {
    document.documentElement.classList.add('no-mouse');
    const block = (e) => {
      if (e.type === 'click' && e.detail === 0) return; // Enter / Space on a focused button, not a mouse
      if (e.type === 'pointerdown' || e.type === 'pointerup') gestureListeners.forEach((fn) => fn()); // a click may still start the sound
      e.stopImmediatePropagation();
      if (e.type === 'contextmenu' || e.type === 'wheel' || e.type === 'auxclick') e.preventDefault();
    };
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointerover', 'mousedown', 'mouseup',
      'mousemove', 'mouseover', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel']) {
      target.addEventListener(type, block, { capture: true, passive: false });
    }
  }

  const isHeld = (id) => down.has(bindings.of('key', id)) || padDown.has(bindings.of('pad', id));

  /** Read every connected controller; new presses go out through send(). */
  function poll(now) {
    const held = new Set();
    let best = { x: 0, y: 0 };
    let bestPad = null;
    const from = {};
    let any = false;
    for (const gp of getPads()) {
      if (!gp || gp.connected === false) continue;
      any = true;
      gp.buttons.forEach((b, i) => {
        const code = `B${i}`;
        const on = i === 6 || i === 7 ? b.value > (padDown.has(code) ? TRIGGER_OFF : TRIGGER_ON) : b.pressed;
        if (on) { held.add(code); from[code] = gp; }
      });
      const s = stickAxis(gp.axes[0] ?? 0, -(gp.axes[1] ?? 0));
      if (Math.hypot(s.x, s.y) > Math.hypot(best.x, best.y)) { best = s; bestPad = gp; }
    }
    const before = padDown;
    padDown = held;
    stick = best;
    const info = (gp) => ({ id: gp.id, style: padStyle(gp.id), standard: gp.mapping === 'standard' });

    if (!any) {
      hold.nav = stickNav = null;
      if (pad) {
        const was = device;
        setDevice('key', null);
        if (was === 'pad') lostListeners.forEach((fn) => fn());
      }
      return;
    }

    for (const code of held) {
      if (before.has(code)) continue;
      setDevice('pad', info(from[code]));
      send({ device: 'pad', code, action: bindings.actionOf('pad', code), nav: NAV_PAD[code] ?? null, repeat: false });
    }

    // the stick walks in play and moves in menus
    const tilt = Math.max(Math.abs(best.x), Math.abs(best.y));
    if (tilt > NAV_ON) {
      const nav = Math.abs(best.x) > Math.abs(best.y) ? (best.x > 0 ? 'right' : 'left') : (best.y > 0 ? 'up' : 'down');
      if (!stickNav) {
        setDevice('pad', info(bestPad));
        stickNav = nav;
        send({ device: 'pad', code: null, action: null, nav, repeat: false });
      }
    } else if (tilt < NAV_OFF) stickNav = null;

    // a direction held: keep moving
    const nav = stickNav ?? NAV_PAD[Object.keys(DPAD).find((c) => held.has(c))] ?? null;
    if (nav !== hold.nav) { hold.nav = nav; hold.next = now + REPEAT_DELAY; }
    else if (nav && now >= hold.next) {
      hold.next = now + REPEAT_EVERY;
      send({ device: 'pad', code: null, action: null, nav, repeat: true });
    }
  }

  return {
    poll,
    isDown: isHeld,
    wasPressed: (id) => pressed.has(id),
    /** Movement intent in screen space: x = right, y = up. The D-pad walks too unless it was given another job. */
    moveAxis() {
      let x = (isHeld('moveRight') ? 1 : 0) - (isHeld('moveLeft') ? 1 : 0);
      let y = (isHeld('moveUp') ? 1 : 0) - (isHeld('moveDown') ? 1 : 0);
      for (const [code, [dx, dy]] of Object.entries(DPAD)) {
        if (padDown.has(code) && !bindings.actionOf('pad', code)) { x += dx; y += dy; }
      }
      return x || y ? { x: Math.sign(x), y: Math.sign(y) } : { ...stick };
    },
    /** Call once per simulation step after game logic consumed presses. */
    endStep() {
      pressed.clear();
    },
    /** fn(press) → true = used. early: before the sim sees the press (the tutorial holds keys back). */
    onPress(fn, { early = false } = {}) {
      const list = early ? first : handlers;
      list.push(fn);
      return () => list.splice(list.indexOf(fn), 1);
    },
    /** The device used last: 'key' | 'pad'; pad = its { id, style, standard } while one is connected. */
    get device() { return device; },
    get pad() { return pad; },
    onDevice(fn) { deviceListeners.push(fn); },
    /** The controller in use was unplugged or ran flat. */
    onPadLost(fn) { lostListeners.push(fn); },
    /** A real key or click: the only presses a browser lets start sound. */
    onGesture(fn) { gestureListeners.push(fn); },
  };
}
