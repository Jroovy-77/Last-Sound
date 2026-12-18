// The buttons shown on screen. Every one is marked with what it does, not what it is, so when the player
// rebinds it or picks up another device, refreshGlyphs() redraws it where it stands.
//   cap('dash')     a key cap / button, for menus and hints      navCap('ok')  a fixed menu button
//   mark('atkUp')   the bare symbol, for the HUD's combo rows    moveCaps()    W A S D / the left stick
//   fmt('Press {dash} to dash')  text with caps in it (escapes the rest)

import { CHORD_ACTION } from '../config.js';

const KEY_TEXT = {
  ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓', ArrowLeft: '←', Escape: 'Esc', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`', Backspace: 'Back', Delete: 'Del', Insert: 'Ins',
  PageUp: 'PgUp', PageDown: 'PgDn', NumpadAdd: 'Num+', NumpadSubtract: 'Num-', NumpadMultiply: 'Num*', NumpadDivide: 'Num/', NumpadDecimal: 'Num.',
};
const KEY_SIGN = { Space: '␣', Shift: '⇧', Enter: '↵', Tab: '⇥', Backspace: '⌫' }; // one-letter room in the HUD rows
const PAD_TEXT = {
  xbox: { B0: 'A', B1: 'B', B2: 'X', B3: 'Y', B4: 'LB', B5: 'RB', B6: 'LT', B7: 'RT', B8: 'View', B9: 'Menu', B10: 'LS', B11: 'RS', B17: 'Share' },
  ps: { B0: '✕', B1: '○', B2: '□', B3: '△', B4: 'L1', B5: 'R1', B6: 'L2', B7: 'R2', B8: 'Create', B9: 'Options', B10: 'L3', B11: 'R3', B17: 'Touch' },
};
const TURN = { ArrowUp: 0, ArrowRight: 90, ArrowDown: 180, ArrowLeft: 270, B12: 0, B15: 90, B13: 180, B14: 270 };
const DIR_NAME = { B12: 'D-pad up', B13: 'D-pad down', B14: 'D-pad left', B15: 'D-pad right' };

/** Text name of a button. */
export function label(dev, code, style = 'xbox') {
  if (!code) return '';
  if (dev === 'pad') return PAD_TEXT[style][code] ?? DIR_NAME[code] ?? code;
  return KEY_TEXT[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num');
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const svg = (name, body, turn = 0, cls = '') =>
  `<svg class="arrow${cls}" viewBox="0 0 24 24" role="img" aria-label="${esc(name)}"${turn ? ` style="transform:rotate(${turn}deg)"` : ''}>${body}</svg>`;
const ring = (r, w) => { // a circle line as a filled shape: the HUD colours these with fill only
  const c = (q) => `M${12 - q} 12a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0z`;
  return `<path fill-rule="evenodd" d="${c(r)}${c(r - w)}"/>`;
};
const PS_SHAPE = {
  B0: '<path d="M6.2 4.2L12 10l5.8-5.8 2 2L14 12l5.8 5.8-2 2L12 14l-5.8 5.8-2-2L10 12 4.2 6.2z"/>',
  B1: ring(9, 2.5),
  B2: '<path fill-rule="evenodd" d="M4 4h16v16H4zM6.5 6.5v11h11v-11z"/>',
  B3: '<path fill-rule="evenodd" d="M12 2.5L22 20H2zM12 7.5L6.3 17.5h11.4z"/>',
};

/** The symbol of a button, drawn with fill only (inherits the colour around it). */
export function symbol(dev, code, style = 'xbox') {
  const name = label(dev, code, style);
  if (dev === 'key' && code in TURN) return svg(name, '<path d="M12 4l7 8h-4.5v8h-5v-8H5z"/>', TURN[code]);
  if (dev === 'pad' && code in TURN) { // a D-pad with one arm lit
    return svg(name, '<path d="M12 0l6.5 7H15v3H9V7H5.5z"/><path opacity="0.28" d="M2 9h7v6H2zM15 9h7v6h-7zM9 15h6v7H9zM9 9h6v6H9z"/>', TURN[code]);
  }
  if (dev === 'pad' && style === 'ps' && PS_SHAPE[code]) return svg(name, PS_SHAPE[code]);
  const text = dev === 'key' ? KEY_SIGN[code] ?? name : name;
  const round = dev === 'pad' && /^B[0-3]$/.test(code);
  const size = round ? 13 : [0, 20, 14, 10.5][text.length] ?? 8;
  return svg(name, `${round ? ring(11, 1.5) : ''}<text x="12" y="${12 + size * 0.355}" text-anchor="middle" font-size="${size}" font-weight="700" font-family="system-ui, 'Segoe UI', sans-serif">${esc(text)}</text>`, 0, ' big'); // text needs more room than an arrow
}

// ---- live state, from the bindings and the input (main.js calls connectGlyphs once) ----
let state = { of: () => null, device: () => 'key', style: () => 'xbox' };
const listeners = [];

export function connectGlyphs(bindings, input) {
  state = {
    of: bindings.of,
    device: () => input.device,
    style: () => (bindings.icons === 'auto' ? input.pad?.style ?? 'xbox' : bindings.icons),
  };
  bindings.onChange(refreshGlyphs);
  input.onDevice(refreshGlyphs);
  refreshGlyphs();
}
export const padLook = () => state.style();
/** fn() after the buttons on screen were redrawn. */
export const onGlyphs = (fn) => listeners.push(fn);

const NAV = {
  key: { ok: 'Enter', back: 'Escape', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', skip: 'Escape' },
  pad: { ok: 'B0', back: 'B1', up: 'B12', down: 'B13', left: 'B14', right: 'B15', skip: 'B0' },
};

/** Inside and shape of a cap: text on a key, or the bare round button. */
function face(dev, code) {
  const look = state.style();
  if (dev === 'pad' && (/^B[0-3]$/.test(code) || code in TURN)) return { html: symbol(dev, code, look), shape: 'pad' };
  const text = label(dev, code, look);
  return { html: esc(text), shape: text.length > 1 ? 'wide' : '' };
}
const codeFor = (d) => {
  const dev = d.dev || state.device();
  return [dev, d.nav ? NAV[dev][d.nav] : state.of(dev, d.act) ?? state.of('key', d.act)];
};
function kbd(d, attrs) {
  const f = face(...codeFor(d));
  return `<kbd class="${f.shape}" ${attrs}>${f.html}</kbd>`;
}

/** dev: always this device (the controls pages); left out = the one in use. */
export const cap = (act, dev = '') => kbd({ act, dev }, `data-act="${act}"${dev ? ` data-dev="${dev}"` : ''}`);
export const navCap = (nav) => kbd({ nav }, `data-nav="${nav}"`);
const markOf = (act) => {
  const [dev, code] = codeFor({ act });
  return symbol(dev, code, state.style());
};
export const mark = (act) => `<span class="mk" data-mark="${act}">${markOf(act)}</span>`;
export const chordMark = (chord) => mark(CHORD_ACTION[chord]);
export const chordCap = (chord) => cap(CHORD_ACTION[chord]);

const STICK = '<kbd class="pad"><svg class="arrow" viewBox="0 0 24 24" role="img" aria-label="Left stick">' +
  `${ring(11, 1.5)}<circle cx="12" cy="12" r="5.5"/></svg></kbd>`;
const moveInner = () => (state.device() === 'pad' ? STICK : ['moveUp', 'moveLeft', 'moveDown', 'moveRight'].map((a) => cap(a, 'key')).join(''));
export const moveCaps = () => `<span class="caps" data-move>${moveInner()}</span>`;

/** Text with {action} and {nav:ok} turned into caps. */
export const fmt = (text) => esc(text).replace(/\{(nav:)?(\w+)\}/g, (_, nav, id) => (nav ? navCap(id) : cap(id)));

export function refreshGlyphs() {
  if (!globalThis.document) return;
  document.querySelectorAll('[data-move]').forEach((el) => { el.innerHTML = moveInner(); });
  document.querySelectorAll('kbd[data-act], kbd[data-nav]').forEach((el) => {
    const f = face(...codeFor(el.dataset));
    el.innerHTML = f.html;
    el.classList.toggle('wide', f.shape === 'wide'); // other classes (lit, played) stay
    el.classList.toggle('pad', f.shape === 'pad');
  });
  document.querySelectorAll('[data-mark]').forEach((el) => { el.innerHTML = markOf(el.dataset.mark); });
  listeners.forEach((fn) => fn());
}
