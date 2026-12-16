import { describe, it, expect } from 'vitest';
import { createSkillState } from '../src/combat/skills.js';
import { COMBOS, COMBO_ORDER, NORMAL_ATTACKS } from '../src/config.js';

const defs = { a: { cooldown: 1.5 }, b: { cooldown: 3 } };

describe('combo skill state', () => {
  it('defaults to every combo locked (cards unlock them)', () => {
    const s = createSkillState();
    expect(s.ids).toEqual(COMBO_ORDER);
    for (const id of COMBO_ORDER) expect(s.level(id)).toBe(0);
    expect(s.tryCast('wave')).toEqual({ ok: false, reason: 'locked' });
  });

  it('casting starts the cooldown and blocks recasts until it ends', () => {
    const s = createSkillState({ defs, unlocked: ['a'] });
    expect(s.tryCast('a').ok).toBe(true);
    expect(s.tryCast('a')).toEqual({ ok: false, reason: 'cooldown' });
    s.tick(1.4);
    expect(s.tryCast('a').ok).toBe(false);
    s.tick(0.11);
    expect(s.tryCast('a').ok).toBe(true);
  });

  it('cooldowns tick independently', () => {
    const s = createSkillState({ defs, unlocked: ['a', 'b'] });
    s.tryCast('a');
    expect(s.tryCast('b').ok).toBe(true);
    expect(s.cooldownFraction('a')).toBeCloseTo(1);
    s.tick(0.75);
    expect(s.cooldownFraction('a')).toBeCloseTo(0.5);
  });

  it('unlock and upgrade up to Lv5; locked cannot upgrade', () => {
    const s = createSkillState({ defs });
    expect(s.upgrade('a')).toBe(false);
    expect(s.unlock('a')).toBe(true);
    expect(s.unlock('a')).toBe(false);
    for (let i = 0; i < 10; i++) s.upgrade('a');
    expect(s.level('a')).toBe(5);
    expect(s.lockedIds()).toEqual(['b']);
  });

  it('Lv3 shortens cooldown and Lv5 reports two casts', () => {
    const s = createSkillState({ defs, unlocked: ['a'] });
    s.upgrade('a');
    s.upgrade('a');
    s.tryCast('a');
    s.tick(1.13);
    expect(s.tryCast('a').ok).toBe(true); // 1.5 * 0.75 = 1.125
    s.upgrade('a');
    s.upgrade('a');
    s.tick(10);
    expect(s.tryCast('a').casts).toBe(2);
  });

  it('snapshot/restore round-trips (used by stage save)', () => {
    const s = createSkillState({ defs, unlocked: ['a'] });
    s.upgrade('a');
    const t = createSkillState({ defs });
    t.restore(s.snapshot());
    expect(t.level('a')).toBe(2);
    expect(t.level('b')).toBe(0);
  });

  it('every configured combo has 3 beats and a version for each instrument', () => {
    for (const id of COMBO_ORDER) {
      const c = COMBOS[id];
      expect(c.keys).toHaveLength(3);
      for (const inst of ['guitar', 'drum', 'flute']) expect(c[inst]?.shape).toBeTruthy();
    }
  });

  it('every configured shape is one combat.js knows how to fire', () => {
    const known = ['line', 'cone', 'ring', 'projectile', 'ringAt', 'shield', 'quake', 'quakeLine', 'quakeRain', 'pulse', 'beam'];
    const rows = [...Object.values(COMBOS), ...Object.values(NORMAL_ATTACKS)];
    for (const row of rows) {
      for (const inst of ['guitar', 'drum', 'flute']) expect(known).toContain(row[inst].shape);
    }
  });
});
