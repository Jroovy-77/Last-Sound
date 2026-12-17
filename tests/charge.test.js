import { describe, it, expect } from 'vitest';
import { chargeLevel, isPerfect, chargeDamage, heavySpec, createCharge } from '../src/combat/charge.js';
import { CHARGE as C } from '../src/config.js';

const STEP = 1 / 60;
function hold(ch, s) {
  let out = null;
  for (let t = 0; t < s; t += STEP) out = ch.update(STEP, true) ?? out;
  return out;
}

describe('charge math', () => {
  it('level fills over CHARGE.time and clamps', () => {
    expect(chargeLevel(0)).toBe(0);
    expect(chargeLevel(C.time / 2)).toBeCloseTo(0.5);
    expect(chargeLevel(C.time * 3)).toBe(1);
  });

  it('perfect only inside the flash window after full', () => {
    expect(isPerfect(C.time * 0.9)).toBe(false);
    expect(isPerfect(C.time + C.flash / 2)).toBe(true);
    expect(isPerfect(C.time + C.flash + 0.01)).toBe(false);
  });

  it('30% and 100% hit really different', () => {
    const low = chargeDamage(0.3, false);
    const full = chargeDamage(1, false);
    const perfect = chargeDamage(1, true);
    expect(full).toBeGreaterThan(low * 2);
    expect(perfect).toBeCloseTo(full * C.perfectMult);
  });

  it('heavySpec grows range/radius with the charge, per instrument', () => {
    const g0 = heavySpec('guitar', 0, false);
    const g1 = heavySpec('guitar', 1, false);
    expect(g1.range).toBeGreaterThan(g0.range);
    expect(g1.damage).toBeGreaterThan(g0.damage);
    expect(heavySpec('drum', 1, false).shape).toBe('ring');
    expect(heavySpec('drum', 1, false).radius).toBe(C.drum.grow.radius[1]);
    expect(heavySpec('flute', 0.5, false).slow).toBeCloseTo((C.flute.grow.slow[0] + C.flute.grow.slow[1]) / 2);
  });
});

describe('createCharge', () => {
  it('releases with the level reached, then cools down', () => {
    const ch = createCharge();
    hold(ch, C.time * 0.3);
    expect(ch.active).toBe(true);
    const r = ch.update(STEP, false);
    expect(r.p).toBeGreaterThan(0.25);
    expect(r.p).toBeLessThan(0.4);
    expect(r.perfect).toBe(false);
    expect(ch.active).toBe(false);
    ch.update(STEP, true);
    expect(ch.active).toBe(false); // cooling down
  });

  it('signals full once, and a release while flashing is perfect', () => {
    const ch = createCharge();
    expect(hold(ch, C.time + 0.05)).toBe('full');
    expect(ch.flashing).toBe(true);
    const r = ch.update(STEP, false);
    expect(r).toEqual({ p: 1, perfect: true });
  });

  it('holding past the flash still fires full, not perfect', () => {
    const ch = createCharge();
    hold(ch, C.time + C.flash + 0.2);
    expect(ch.flashing).toBe(false);
    expect(ch.update(STEP, false)).toEqual({ p: 1, perfect: false });
  });

  it('does not start while blocked', () => {
    const ch = createCharge();
    ch.update(STEP, true, true);
    expect(ch.active).toBe(false);
  });

  it('a press during the cooldown starts the charge when the cooldown ends, if still held', () => {
    const ch = createCharge();
    hold(ch, 0.2);
    ch.update(STEP, false); // release → cooldown
    ch.update(STEP, true, false, true); // pressed while cooling
    expect(ch.active).toBe(false);
    for (let t = 0; t < C.cooldown + 0.05; t += STEP) ch.update(STEP, true, false, false);
    expect(ch.active).toBe(true);
  });

  it('holding Space from before (no fresh press) never starts one', () => {
    const ch = createCharge();
    for (let t = 0; t < 1; t += STEP) ch.update(STEP, true, false, false);
    expect(ch.active).toBe(false);
  });
});
