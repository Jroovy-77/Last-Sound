import { describe, it, expect } from 'vitest';
import { tierOf, shownDamage } from '../src/ui/damageNumbers.js';

describe('damage number tiers (keepDetail 3.3)', () => {
  it('a combo hit is a crit, a plain press is plain', () => {
    expect(tierOf({ combo: true })).toBe('crit');
    expect(tierOf({ combo: false })).toBe('plain');
    expect(tierOf({})).toBe('plain');
  });
  it('shows whole numbers, never under 1', () => {
    expect(shownDamage(5.75)).toBe(6);
    expect(shownDamage(12.4)).toBe(12);
    expect(shownDamage(0.3)).toBe(1);
  });
});
