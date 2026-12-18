// The drawings on the controls pages (ui/screens.js): the player's own keyboard or controller, rubbed out
// of the dust in charcoal (hazeArt.js charcoal). Buttons that play something carry their name; the one for
// the selected row lights up like an ember. Everything else stays cold ash.

import { charcoal } from './hazeArt.js';
import { symbol } from './glyphs.js';

const GLOW = '<defs><radialGradient id="ctl-ember"><stop offset="0" stop-color="#ffe2aa" stop-opacity="0.95"/>' +
  '<stop offset="0.35" stop-color="#d9a35b" stop-opacity="0.6"/><stop offset="1" stop-color="#d9a35b" stop-opacity="0"/></radialGradient></defs>';

/** One button: ember behind, its body, its symbol. at = centre, r = reach of the light. */
const part = (code, at, r, body, glyph = '', size = 22) =>
  `<g class="ctl-b" data-code="${code}"><circle class="em" cx="${at[0]}" cy="${at[1]}" r="${r}" fill="url(#ctl-ember)"/>${body}` +
  (glyph ? `<g class="gl" transform="translate(${at[0] - size / 2} ${at[1] - size / 2}) scale(${size / 24})">${glyph}</g>` : '') + '</g>';
const inner = (svg) => svg.replace(/^<svg[^>]*?(style="[^"]*")?>/, (_, st) => (st ? `<g ${st.replace('transform:', 'transform-origin:12px 12px;transform:')}>` : '<g>')).replace('</svg>', '</g>');
const glyph = (dev, code, style) => inner(symbol(dev, code, style));

// ---- controller, 520 x 340 ----
const PADS = {
  xbox: {
    body: 'M150 64C118 60 96 80 84 114C62 178 38 248 44 294C48 326 84 330 108 304C132 276 150 248 186 242L334 242C370 248 388 276 412 304C436 330 472 326 476 294C482 248 458 178 436 114C424 80 402 60 370 64C350 66 338 78 318 79L202 79C182 78 170 66 150 64Z',
    ls: [158, 128], rs: [314, 198], dpad: [208, 198], face: [364, 128], gap: 27,
    mid: { B8: [232, 126], B9: [288, 126], B17: [260, 152] },
  },
  ps: {
    body: 'M142 62C110 58 86 74 76 108C54 178 30 244 36 292C40 328 80 334 104 302C122 276 136 254 166 247C200 241 230 250 260 250C290 250 320 241 354 247C384 254 398 276 416 302C440 334 480 328 484 292C490 244 466 178 444 108C434 74 410 58 378 62C340 68 180 68 142 62Z',
    ls: [200, 198], rs: [320, 198], dpad: [138, 130], face: [382, 130], gap: 28,
    mid: { B8: [184, 92], B9: [336, 92], B17: [260, 112] },
  },
};

export function padArt(style) {
  const p = PADS[style];
  const g = (code) => glyph('pad', code, style);
  const [fx, fy] = p.face;
  const [dx, dy] = p.dpad;
  const round = (code, x, y) => part(code, [x, y], 34, `<circle class="bd" cx="${x}" cy="${y}" r="13.5"/>`, g(code), style === 'ps' ? 14 : 25);
  const arm = (code, x, y) => part(code, [x, y], 30, `<rect class="bd" x="${x - 8.5}" y="${y - 8.5}" width="17" height="17" rx="4"/>`, '');
  const shoulder = (code, x, y, w, h) =>
    part(code, [x, y], 42, `<rect class="bd" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${h / 2.2}"/>`, g(code), 25);
  const stickAt = (code, [x, y], walk) =>
    part(code, [x, y], 46, `<circle class="bd" cx="${x}" cy="${y}" r="29"/><circle class="bd in" cx="${x}" cy="${y}" r="20"/>`, '') +
    (walk ? `<text class="ctl-walk" x="${x}" y="${y + 4.5}">Walk</text>` : '');
  const mid = Object.entries(p.mid).map(([code, [x, y]]) => {
    const touch = style === 'ps' && code === 'B17';
    return part(code, [x, y], touch ? 60 : 26, touch
      ? `<rect class="bd" x="${x - 58}" y="${y - 30}" width="116" height="62" rx="9"/>`
      : `<rect class="bd" x="${x - 10}" y="${y - 6}" width="20" height="12" rx="6"/>`);
  }).join('');
  return `<div class="ctl-art pad" style="--art:${charcoal(`pad-${style}`, p.body, 520, 340)}"><svg viewBox="0 0 520 340" aria-hidden="true">${GLOW}` +
    shoulder('B6', 136, 19, 62, 25) + shoulder('B7', 384, 19, 62, 25) +
    shoulder('B4', 136, 48, 84, 22) + shoulder('B5', 384, 48, 84, 22) + mid +
    stickAt('B10', p.ls, true) + stickAt('B11', p.rs, false) +
    arm('B12', dx, dy - 18) + arm('B13', dx, dy + 18) + arm('B14', dx - 18, dy) + arm('B15', dx + 18, dy) +
    round('B3', fx, fy - p.gap) + round('B1', fx + p.gap, fy) + round('B0', fx, fy + p.gap) + round('B2', fx - p.gap, fy) +
    '</svg></div>';
}

// ---- keyboard, 18.5 units of 32 wide ----
const U = 32;
const ROWS = [
  [['Backquote'], ...[...'1234567890'].map((d) => [`Digit${d}`]), ['Minus'], ['Equal'], ['Backspace', 2]],
  [['Tab', 1.5], ...[...'QWERTYUIOP'].map((k) => [`Key${k}`]), ['BracketLeft'], ['BracketRight'], ['Backslash', 1.5]],
  [['', 1.75], ...[...'ASDFGHJKL'].map((k) => [`Key${k}`]), ['Semicolon'], ['Quote'], ['Enter', 2.25]],
  [['Shift', 2.25], ...[...'ZXCVBNM'].map((k) => [`Key${k}`]), ['Comma'], ['Period'], ['Slash'], ['Shift', 2.75]],
  [['', 1.25], ['', 1.25], ['', 1.25], ['Space', 6.25], ['', 1.25], ['', 1.25], ['', 2.5]],
];
const ARROWS = [['ArrowUp', 16.5, 4], ['ArrowLeft', 15.5, 5], ['ArrowDown', 16.5, 5], ['ArrowRight', 17.5, 5]];

export function keyboardArt() {
  const W = 18.5 * U + 24;
  const H = 6 * U + 34;
  let n = 0;
  const key = (code, ux, uy, w = 1) => {
    n++;
    const x = 12 + ux * U + 2;
    const y = 12 + uy * U + (uy > 0 ? 8 : 0) + 2; // Esc sits a little apart
    const kw = w * U - 4;
    const tilt = ((n * 37) % 7 - 3) * 0.22; // hand-drawn: no two keys quite straight
    const at = [x + kw / 2, y + 14];
    const body = `<rect class="bd" x="${x}" y="${y}" width="${kw}" height="28" rx="${5 + (n % 3)}" transform="rotate(${tilt} ${at[0]} ${at[1]})"/>`;
    return part(code, at, Math.max(34, kw * 0.6), body, code ? glyph('key', code) : '', 22);
  };
  let out = key('Escape', 0, 0);
  for (const x of [2, 3, 4, 5, 6.5, 7.5, 8.5, 9.5, 11, 12, 13, 14]) out += key('', x, 0); // F1-F12: not for the game
  ROWS.forEach((row, r) => {
    let x = 0;
    for (const [code, w = 1] of row) { out += key(code, x, r + 1, w); x += w; }
  });
  out += ARROWS.map(([code, x, y]) => key(code, x, y)).join('');
  const body = `M14 5L${W - 13} 4Q${W - 4} 4 ${W - 4} 13L${W - 3} ${H - 13}Q${W - 3} ${H - 4} ${W - 12} ${H - 4}L13 ${H - 3}Q4 ${H - 3} 4 ${H - 12}L5 14Q5 5 14 5Z`;
  return `<div class="ctl-art keys" style="--art:${charcoal('keyboard', body, W, H)}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${GLOW}${out}</svg></div>`;
}
