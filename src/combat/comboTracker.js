// Tracks the last 3 beats (arrow presses) and detects combos. Pure, time passed in.
// Design rules: beats must be <= window s apart, wrong beats never reset (always the last 3),
// band bonus if the 3 beats were played on 3 different instruments.
import { COMBOS, COMBO_WINDOW } from '../config.js';

export function createComboTracker({ combos = COMBOS, window = COMBO_WINDOW } = {}) {
  const ids = Object.keys(combos);
  let buf = []; // { chord, instrument, t }

  const live = (now) => (buf.length && now - buf[buf.length - 1].t <= window ? buf : []);

  return {
    /** Register a beat. Returns { id, instruments, band } if the last 3 beats form a combo. */
    push(chord, instrument, t) {
      if (buf.length && t - buf[buf.length - 1].t > window) buf = [];
      buf.push({ chord, instrument, t });
      if (buf.length > 3) buf.shift();
      if (buf.length < 3) return null;
      for (const id of ids) {
        const keys = combos[id].keys;
        if (keys.every((k, i) => buf[i].chord === k)) {
          const instruments = buf.map((b) => b.instrument);
          return { id, instruments, band: new Set(instruments).size === 3 };
        }
      }
      return null;
    },

    /** Call after a combo fires so its beats are not reused. */
    consume() {
      buf = [];
    },

    /** For the HUD: how many beats of each combo are already played (0-2). */
    progress(now) {
      const b = live(now);
      const out = {};
      for (const id of ids) {
        const keys = combos[id].keys;
        let best = 0;
        for (let n = Math.min(2, b.length); n > 0; n--) {
          const tail = b.slice(b.length - n);
          if (tail.every((x, i) => x.chord === keys[i])) {
            best = n;
            break;
          }
        }
        out[id] = best;
      }
      return out;
    },

    recent: (now) => live(now).slice(),
    reset() {
      buf = [];
    },
  };
}
