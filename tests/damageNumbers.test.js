import { describe, it, expect } from 'vitest';
import { tierOf, shownDamage } from '../src/ui/damageNumbers.js';

describe('damage number tiers (keepDetail 3.3)', () => {
  it('a combo hit is a crit, a plain press is plain', () => {
    expect(tierOf({ combo: true })).toBe('crit');
    expect(tierOf({ combo: false })).toBe('plain');
    expect(tierOf({})).toBe('plain');
  });
  it('shows one decimal under 10, whole numbers above', () => {
    expect(shownDamage(1.34)).toBe(1.3);
    expect(shownDamage(12.6)).toBe(13);
  });
});
