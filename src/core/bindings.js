// What the player can do, and which key / controller button does it. The game only asks for actions
// ('dash'), never for keys, so a rebind is a change of data here (kept in localStorage).
// Keys are KeyboardEvent.code (layout independent); controller buttons are 'B' + the index in the
// browser's standard layout (https://w3c.github.io/gamepad/#remapping): B0 bottom … B3 top face button.

const STORE = 'lastsound.controls';

export const ACTIONS = [
  { id: 'moveUp', name: 'Walk up', group: 'Walk', key: 'KeyW', about: 'Walk through the silence' },
  { id: 'moveLeft', name: 'Walk left', key: 'KeyA', about: 'Walk through the silence' },
  { id: 'moveDown', name: 'Walk down', key: 'KeyS', about: 'Walk through the silence' },
  { id: 'moveRight', name: 'Walk right', key: 'KeyD', about: 'Walk through the silence' },
  { id: 'atkUp', name: 'Attack up', group: 'Play', key: 'ArrowUp', pad: 'B3', about: 'One of the four chords · three in a row cast a skill' },
  { id: 'atkRight', name: 'Attack right', key: 'ArrowRight', pad: 'B1', about: 'One of the four chords · three in a row cast a skill' },
  { id: 'atkDown', name: 'Attack down', key: 'ArrowDown', pad: 'B0', about: 'One of the four chords · three in a row cast a skill' },
  { id: 'atkLeft', name: 'Attack left', key: 'ArrowLeft', pad: 'B2', about: 'One of the four chords · three in a row cast a skill' },
  { id: 'dash', name: 'Dash', key: 'Shift', pad: 'B7', about: 'Nothing can hit you mid-dash' },
  { id: 'prev', name: 'Previous instrument', group: 'Other', key: 'KeyQ', pad: 'B4', about: 'Switch to the instrument on the left' },
  { id: 'next', name: 'Next instrument', key: 'KeyE', pad: 'B5', about: 'Switch to the instrument on the right' },
  { id: 'pause', name: 'Pause', key: 'Escape', pad: 'B9', about: 'Hold the world still' },
  { id: 'skip', name: 'Skip scene', key: 'Space', pad: 'B8', about: 'Skip a camera shot' },
];
const BY_ID = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
export const actionName = (id) => BY_ID[id]?.name ?? id;
/** The actions a device can rebind: the stick always walks, so a controller has no walk rows. */
export const actionsOf = (dev) => ACTIONS.filter((a) => a[dev]);

/** Left / right Shift and the two Enters count as one key. */
export const canon = (code) => ({ ShiftLeft: 'Shift', ShiftRight: 'Shift', NumpadEnter: 'Enter' })[code] ?? code;

// Left out: keys the browser or the system takes (Ctrl + W closes the tab while walking up).
const BAD_KEY = /^(F\d+|Control.*|Alt.*|Meta.*|OS.*|CapsLock|NumLock|ScrollLock|ContextMenu|PrintScreen|Pause|Fn.*|Unidentified|)$/;
export function bindable(dev, code) {
  if (typeof code !== 'string') return false;
  if (dev === 'key') return !BAD_KEY.test(code) && !/^B\d+$/.test(code);
  return /^B(\d|1[0-57])$/.test(code); // B16 is the Xbox / PS button
}

const defaults = (dev) => Object.fromEntries(actionsOf(dev).map((a) => [a.id, a[dev]]));

/** Saved bindings if every action has its own usable button, else the defaults. */
function clean(dev, saved) {
  const out = { ...defaults(dev) };
  if (!saved || typeof saved !== 'object') return out;
  for (const id of Object.keys(out)) if (bindable(dev, saved[id])) out[id] = saved[id];
  return new Set(Object.values(out)).size === Object.keys(out).length ? out : defaults(dev);
}

export function createBindings(storage = globalThis.localStorage) {
  let raw = null;
  try { raw = JSON.parse(storage.getItem(STORE) || 'null'); } catch { /* broken or no storage: defaults */ }
  const map = { key: clean('key', raw?.key), pad: clean('pad', raw?.pad) };
  let icons = ['xbox', 'ps'].includes(raw?.icons) ? raw.icons : 'auto';
  const listeners = [];
  const changed = () => {
    try { storage.setItem(STORE, JSON.stringify({ ...map, icons })); } catch { /* private mode: this session only */ }
    listeners.forEach((fn) => fn());
  };

  return {
    /** The button of an action on a device ('key' | 'pad'). */
    of: (dev, id) => map[dev][id] ?? null,
    /** The action on a button, or null. */
    actionOf: (dev, code) => Object.keys(map[dev]).find((id) => map[dev][id] === code) ?? null,
    /** Give an action a new button. One already in use trades places. Returns the other action or null; false = refused. */
    bind(dev, id, code) {
      if (!(id in map[dev]) || !bindable(dev, code)) return false;
      const other = this.actionOf(dev, code);
      if (other === id) return null;
      if (other) map[dev][other] = map[dev][id];
      map[dev][id] = code;
      changed();
      return other;
    },
    reset(dev) {
      map[dev] = defaults(dev);
      if (dev === 'pad') icons = 'auto';
      changed();
    },
    /** Button pictures: 'auto' (from the controller) | 'xbox' | 'ps'. */
    get icons() { return icons; },
    set icons(v) { icons = v; changed(); },
    onChange(fn) { listeners.push(fn); },
  };
}
