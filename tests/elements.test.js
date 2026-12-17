import { describe, it, expect } from 'vitest';
import { chainTargets, feedbackDamage, createElements, nextBeatTime, createRipples } from '../src/combat/elements.js';

describe('drum Beat Ripple', () => {
  const cfg = { beats: 3, mergeRadius: 1.5, max: 2 };

  it('the first pulse lands on the next music beat, skipping one too close', () => {
    expect(nextBeatTime(10, 0.4, 0.6, 0.2)).toBeCloseTo(10.4);
    expect(nextBeatTime(10, 0.1, 0.6, 0.2)).toBeCloseTo(10.7); // too close: the beat after
    expect(nextBeatTime(1.0, null, 0.6, 0)).toBeCloseTo(1.2); // no audio: grid from t = 0
  });

  it('a crack pulses on 3 beats, one beat apart, then is gone', () => {
    const r = createRipples(cfg);
    r.add({ x: 0, z: 0 }, 1, 0.6);
    expect(r.due(0.9)).toEqual([]);
    expect(r.due(1.0).map((p) => p.step)).toEqual([0]);
    expect(r.due(1.6)[0].last).toBe(false);
    const end = r.due(2.2);
    expect(end[0].last).toBe(true);
    expect(r.list.length).toBe(0);
  });

  it('a hit near a live crack refreshes it instead of adding one; the oldest gives way at max', () => {
    const r = createRipples(cfg);
    const a = r.add({ x: 0, z: 0 }, 1, 0.6).crack;
    r.due(1.0); // 2 beats left
    expect(r.add({ x: 1, z: 0 }, 1.6, 0.6).isNew).toBe(false);
    expect(a.left).toBe(3);
    r.add({ x: 5, z: 0 }, 1.6, 0.6);
    r.add({ x: 10, z: 0 }, 1.6, 0.6);
    expect(r.list.length).toBe(2);
    expect(a.removed).toBe(true);
  });
});

const foe = (x, z, alive = true) => ({ alive, radius: 0.4, position: { x, y: 0, z } });

describe('guitar Feedback chain', () => {
  const cfg = { jumps: 2, range: 4.5 };

  it('jumps to the nearest enemy, then on from there, never back', () => {
    const a = foe(0, 0);
    const b = foe(2, 0);
    const c = foe(4, 0);
    const far = foe(30, 0);
    expect(chainTargets(a, [a, b, c, far], cfg)).toEqual([b, c]);
  });

  it('stops when nothing is in range or alive', () => {
    const a = foe(0, 0);
    expect(chainTargets(a, [a, foe(10, 0), foe(1, 0, false)], cfg)).toEqual([]);
  });

  it('measures range from the last link, not the first', () => {
    const a = foe(0, 0);
    const b = foe(4, 0);
    const c = foe(8, 0); // 8 m from a, 4 m from b
    expect(chainTargets(a, [a, b, c], cfg)).toEqual([b, c]);
  });

  it('a jump does at least the minimum damage', () => {
    expect(feedbackDamage(0.5, { ratio: 0.4, minDamage: 0.4 })).toBe(0.4);
    expect(feedbackDamage(5, { ratio: 0.4, minDamage: 0.4 })).toBe(2);
  });
});

describe('element cooldown per enemy', () => {
  it('one enemy procs at most once per cooldown', () => {
    const el = createElements({ cooldown: 0.35 });
    const e = foe(0, 0);
    expect(el.ready(e, 1)).toBe(true);
    expect(el.ready(e, 1.2)).toBe(false);
    expect(el.ready(foe(1, 0), 1.2)).toBe(true); // other enemies are not blocked
    expect(el.ready(e, 1.4)).toBe(true);
  });
});

describe('flute chill', () => {
  const cfg = { stacks: 3, decay: 4, freeze: 2 };
  it('stacks, freezes at 3, then the next hit shatters', async () => {
    const { createChill } = await import('../src/combat/elements.js');
    const c = createChill(cfg);
    const e = {};
    expect(c.apply(e, 0)).toEqual({ kind: 'chill', stacks: 1 });
    expect(c.apply(e, 1)).toEqual({ kind: 'chill', stacks: 2 });
    expect(c.apply(e, 2)).toEqual({ kind: 'freeze' });
    expect(c.frozen(e, 3)).toBe(true);
    expect(c.apply(e, 3)).toEqual({ kind: 'shatter' });
    expect(c.frozen(e, 3.1)).toBe(false);
  });
  it('stacks decay, a thawed enemy starts over, no-freeze enemies shatter at 3', async () => {
    const { createChill } = await import('../src/combat/elements.js');
    const c = createChill(cfg);
    const e = {};
    c.apply(e, 0);
    expect(c.apply(e, 5)).toEqual({ kind: 'chill', stacks: 1 }); // 5 s gap > decay
    const f = {};
    c.apply(f, 0); c.apply(f, 0.5); c.apply(f, 1); // frozen until 3
    expect(c.apply(f, 3.5)).toEqual({ kind: 'chill', stacks: 1 });
    const boss = {};
    c.apply(boss, 0, false); c.apply(boss, 0.5, false);
    expect(c.apply(boss, 1, false)).toEqual({ kind: 'shatter' });
  });
});
