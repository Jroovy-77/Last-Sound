// Combo skill state: unlock (by level-up card), level Lv1-5, cooldown. Pure, no rendering.
// Levels belong to the combo, not the instrument (switching keeps them).
import { COMBOS, SKILL_LEVELS } from '../config.js';
import { skillCooldown, castCount } from './attacks.js';

/** defs: { id: { cooldown } }; unlocked: ids that start at Lv1. */
export function createSkillState({ defs = COMBOS, unlocked = [] } = {}) {
  const ids = Object.keys(defs);
  const state = {};
  for (const id of ids) state[id] = { level: unlocked.includes(id) ? 1 : 0, cooldown: 0 };

  const maxCooldown = (id) => skillCooldown(defs[id].cooldown, state[id].level);

  return {
    ids,
    level: (id) => state[id].level,
    isUnlocked: (id) => state[id].level > 0,
    unlockedIds: () => ids.filter((id) => state[id].level > 0),
    lockedIds: () => ids.filter((id) => state[id].level === 0),

    tick(dt) {
      for (const id of ids) state[id].cooldown = Math.max(0, state[id].cooldown - dt);
    },

    unlock(id) {
      if (state[id].level > 0) return false;
      state[id].level = 1;
      return true;
    },

    upgrade(id) {
      const s = state[id];
      if (s.level === 0 || s.level >= SKILL_LEVELS.max) return false;
      s.level += 1;
      return true;
    },

    /** Returns { ok:true, id, level, casts } or { ok:false, reason:'locked'|'cooldown' }. */
    tryCast(id) {
      const s = state[id];
      if (s.level === 0) return { ok: false, reason: 'locked' };
      if (s.cooldown > 1e-6) return { ok: false, reason: 'cooldown' };
      s.cooldown = maxCooldown(id);
      return { ok: true, id, level: s.level, casts: castCount(s.level) };
    },

    /** 1 = just cast, 0 = ready. */
    cooldownFraction(id) {
      const s = state[id];
      return s.level === 0 ? 0 : s.cooldown / maxCooldown(id);
    },

    /** Seconds until ready (0 when ready or locked). */
    cooldownLeft: (id) => state[id].cooldown,

    snapshot: () => Object.fromEntries(ids.map((id) => [id, state[id].level])),
    restore(snap) {
      for (const id of ids) {
        state[id].level = snap[id] ?? 0;
        state[id].cooldown = 0;
      }
    },
  };
}
