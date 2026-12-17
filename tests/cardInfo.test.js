import { describe, it, expect } from 'vitest';
import { cardStats, skillStats, patternOf, describe as text, tagsOf } from '../src/ui/cardInfo.js';
import { COMBOS, SPECIALS, SKILLS, SKILL_LEVELS as L } from '../src/config.js';

describe('cardStats: real before → after numbers', () => {
  it('Lv1 → Lv2 raises damage only', () => {
    const rows = cardStats('wave', 1, 'guitar');
    expect(rows).toEqual([{ key: 'damage', label: 'Damage', from: '20', to: String(Math.round(20 * L.damageMult * 10) / 10) }]);
  });

  it('Lv2 → Lv3 cuts the cooldown', () => {
    const rows = cardStats('wave', 2, 'guitar');
    expect(rows.map((r) => r.key)).toEqual(['cooldown']);
    expect(rows[0].from).toBe('4s');
    expect(rows[0].to).toBe(`${4 * L.cooldownMult}s`);
  });

  it('Lv3 → Lv4 grows the size, Lv4 → Lv5 casts twice', () => {
    expect(cardStats('echo', 3, 'guitar').map((r) => r.key)).toEqual(['size']);
    expect(cardStats('echo', 4, 'guitar')).toEqual([{ key: 'casts', label: 'Casts', from: 'x1', to: 'x2' }]);
  });

  it('a special uses its own instrument whatever is held', () => {
    expect(skillStats('trill', 1, 'guitar')[0].value).toBe(SPECIALS.trill.flute.damage);
  });

  it('no damage row for a skill that does no damage', () => {
    expect(skillStats('encore', 1, 'guitar').some((r) => r.key === 'damage')).toBe(false);
  });
});

describe('every skill can be read', () => {
  for (const id of Object.keys(SKILLS)) {
    for (const inst of COMBOS[id] ? ['guitar', 'drum', 'flute'] : [SPECIALS[id].instrument]) {
      it(`${id} (${inst}) has a sentence and a pattern`, () => {
        expect(text(id, inst).length).toBeGreaterThan(10);
        expect(patternOf(id, inst)).toBeTruthy();
      });
    }
  }

  it('tags name the side effects', () => {
    expect(tagsOf('wave', 'drum')).toEqual(['Stun 1.5s', 'Push']);
    expect(tagsOf('trill', 'flute')).toEqual(['Pierce', 'Through dome']);
    expect(tagsOf('finale', 'drum')).toContain('Pull');
  });
});
