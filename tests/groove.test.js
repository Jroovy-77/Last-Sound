import { describe, it, expect } from 'vitest';
import { createGroove } from '../src/combat/groove.js';

const cfg = { idleTime: 10, tiers: [0, 2, 4], damage: [1, 1.5, 2] };

describe('groove (Hits from skill casts)', () => {
  it('each cast adds a hit; tier and damage follow', () => {
    const g = createGroove(cfg);
    for (let i = 0; i < 4; i++) g.cast(i);
    expect(g.hits).toBe(4);
    expect(g.tier).toBe(2);
    expect(g.mult).toBe(2);
  });

  it('getting hurt halves the streak', () => {
    const g = createGroove(cfg);
    for (let i = 0; i < 5; i++) g.cast(i);
    g.hurt();
    expect(g.hits).toBe(2);
    expect(g.best).toBe(5);
  });

  it('no cast for idleTime drops the streak', () => {
    const g = createGroove(cfg);
    g.cast(1);
    expect(g.update(10)).toBe(false);
    expect(g.left(6)).toBeCloseTo(5);
    expect(g.update(11.5)).toBe(true);
    expect(g.hits).toBe(0);
  });
});
