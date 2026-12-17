// Instrument elements: what a combo hit leaves on an enemy besides damage (Hades-boon style).
// Pure: no three.js, time passed in. combat.js calls proc() from hit() when spec.combo is set.
// Plan: docs/superpowers/plans/keepdetail-4-8/03-instrument-traits.md
import { ELEMENTS } from '../config.js';

/** Which element each instrument's combos carry. */
export const ELEMENT_OF = { guitar: 'feedback', drum: 'ripple', flute: 'chill' };

/**
 * Time of the next music beat after t. `untilBeat`: seconds to the next beat from the music clock
 * (null when there is no audio yet: then the beat grid is counted from t = 0). A beat closer than
 * `minGap` is skipped, so a crack is seen before it first pulses.
 */
export function nextBeatTime(t, untilBeat, beatLen, minGap = 0) {
  let dt = untilBeat ?? beatLen - (t % beatLen);
  if (dt < minGap) dt += beatLen;
  return t + dt;
}

/**
 * Drum Beat Ripple: cracks on the ground that pulse on the music beat `beats` times.
 * A crack within `mergeRadius` of a live one refreshes it instead of stacking; at most `max` live.
 */
export function createRipples(cfg = ELEMENTS.ripple) {
  const list = [];
  return {
    list,
    /** Crack at `at` {x, z} first pulsing at `firstAt`. Returns { crack, isNew }. */
    add(at, firstAt, beatLen, data = {}) {
      const near = list.find((c) => Math.hypot(c.x - at.x, c.z - at.z) < cfg.mergeRadius);
      if (near) {
        near.left = cfg.beats;
        return { crack: near, isNew: false };
      }
      if (list.length >= cfg.max) list.shift().removed = true; // the oldest gives way
      const crack = { x: at.x, z: at.z, next: firstAt, left: cfg.beats, beatLen, step: 0, ...data };
      list.push(crack);
      return { crack, isNew: true };
    },
    /** Pulses due by time t, in order: [{ crack, step, last }]. Finished cracks leave the list. */
    due(t) {
      const out = [];
      for (let i = list.length - 1; i >= 0; i--) {
        const c = list[i];
        while (c.left > 0 && t >= c.next) {
          c.left--;
          out.push({ crack: c, step: c.step++, last: c.left === 0 });
          c.next += c.beatLen;
        }
        if (c.left <= 0) list.splice(i, 1);
      }
      return out;
    },
    clear() { list.length = 0; },
  };
}

/**
 * Feedback chain: starting at `from`, jump to the nearest living enemy not yet in the chain,
 * within `range` of the last link, `jumps` times. Returns the enemies in jump order.
 */
export function chainTargets(from, list, { jumps, range }, skip = null) {
  const out = [];
  const used = new Set(skip ?? []);
  used.add(from);
  let at = from;
  for (let j = 0; j < jumps; j++) {
    let best = null;
    let bestD = Infinity;
    for (const e of list) {
      if (!e.alive || used.has(e)) continue;
      const d = Math.hypot(e.position.x - at.position.x, e.position.z - at.position.z) - (e.radius ?? 0);
      if (d <= range && d < bestD) {
        best = e;
        bestD = d;
      }
    }
    if (!best) break;
    out.push(best);
    used.add(best);
    at = best;
  }
  return out;
}

/** Damage of one chain jump from the combo hit's base damage. */
export const feedbackDamage = (base, cfg = ELEMENTS.feedback) => Math.max(cfg.minDamage, base * cfg.ratio);

export function createElements(cfg = ELEMENTS) {
  const last = new WeakMap(); // enemy -> { [element]: time of its last proc }
  const casts = new Map(); // `${attackId}:${element}` -> per-cast state (chain count, enemies already struck)

  return {
    /** Shared state of one combo cast for one element (kept for the last 64 casts). */
    cast(attackId, kind) {
      const key = `${attackId}:${kind}`;
      let c = casts.get(key);
      if (!c) {
        if (casts.size >= 64) casts.delete(casts.keys().next().value);
        casts.set(key, (c = { chains: 0, struck: new Set() }));
      }
      return c;
    },

    /** True (and starts the cooldown) when this enemy may proc `kind` at time t. */
    ready(enemy, t, kind = 'any') {
      let seen = last.get(enemy);
      if (!seen) last.set(enemy, (seen = {}));
      const prev = seen[kind];
      if (prev !== undefined && t - prev < cfg.cooldown) return false;
      seen[kind] = t;
      return true;
    },
  };
}

/**
 * Flute Frostbite state per enemy. apply() returns what this combo hit does:
 * { kind: 'chill', stacks } | { kind: 'freeze' } | { kind: 'shatter' }.
 */
export function createChill(cfg = ELEMENTS.chill) {
  const state = new WeakMap(); // enemy -> { stacks, t, frozenUntil }
  const get = (e) => {
    let s = state.get(e);
    if (!s) state.set(e, (s = { stacks: 0, t: -Infinity, frozenUntil: 0 }));
    return s;
  };
  return {
    apply(enemy, now, canFreeze = true) {
      const s = get(enemy);
      if (now < s.frozenUntil) {
        s.frozenUntil = 0;
        s.stacks = 0;
        return { kind: 'shatter' };
      }
      if (now - s.t > cfg.decay) s.stacks = 0;
      s.t = now;
      s.stacks++;
      if (s.stacks < cfg.stacks) return { kind: 'chill', stacks: s.stacks };
      s.stacks = 0;
      if (!canFreeze) return { kind: 'shatter' };
      s.frozenUntil = now + cfg.freeze;
      return { kind: 'freeze' };
    },
    /** Freeze straight away (ice shield block). Returns false for enemies that cannot freeze. */
    freeze(enemy, now, canFreeze = true) {
      if (!canFreeze) return false;
      const s = get(enemy);
      s.stacks = 0;
      s.t = now;
      s.frozenUntil = now + cfg.freeze;
      return true;
    },
    frozen(enemy, now) {
      return now < (state.get(enemy)?.frozenUntil ?? 0);
    },
  };
}
