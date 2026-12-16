// Hits: every combo skill cast (bottom-right list) adds a hit. Pure, time passed in (seconds).
// More hits = higher tier = more music layers (audio/music.js) + more damage.
// No cast for idleTime s and the streak drops; getting hurt halves it.
import { GROOVE } from '../config.js';

export function createGroove(cfg = GROOVE) {
  let hits = 0;
  let best = 0;
  let lastT = 0;

  const tierOf = (h) => {
    let t = 0;
    cfg.tiers.forEach((min, i) => { if (h >= min) t = i; });
    return t;
  };

  return {
    get hits() { return hits; },
    get best() { return best; },
    get tier() { return tierOf(hits); },
    get mult() { return cfg.damage[tierOf(hits)]; },
    /** Seconds left before an idle streak drops (0 when there is none). */
    left(t) { return hits ? Math.max(0, cfg.idleTime - (t - lastT)) : 0; },

    cast(t) {
      hits++;
      lastT = t;
      best = Math.max(best, hits);
    },

    /** Per step: drop an idle streak. Returns true when it dropped. */
    update(t) {
      if (hits > 0 && t - lastT > cfg.idleTime) {
        hits = 0;
        return true;
      }
      return false;
    },

    hurt() { hits = Math.floor(hits / 2); },
    reset() { hits = 0; },
  };
}
