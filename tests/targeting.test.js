import { describe, it, expect } from 'vitest';
import { nearest, farthest, densest, pickTarget } from '../src/combat/targeting.js';

const e = (x, z, extra = {}) => ({ position: { x, z }, radius: 0.4, alive: true, ...extra });
const origin = { x: 0, z: 0 };

describe('targeting', () => {
  it('nearest picks the closest living enemy in range', () => {
    const list = [e(5, 0), e(2, 0), e(1, 0, { alive: false }), e(0, 9)];
    expect(nearest(list, origin, 8)).toBe(list[1]);
  });

  it('nearest returns null when nothing is in range', () => {
    expect(nearest([e(20, 0)], origin, 8)).toBeNull();
    expect(nearest([], origin, 8)).toBeNull();
  });

  it('range counts the enemy radius (edge touching counts)', () => {
    const list = [e(8.3, 0)];
    expect(nearest(list, origin, 8)).toBe(list[0]);
  });

  it('farthest picks the farthest enemy still within range', () => {
    const list = [e(3, 0), e(9, 0), e(16, 0)];
    expect(farthest(list, origin, 10)).toBe(list[1]);
  });

  it('densest picks the enemy with the most neighbours', () => {
    const lone = e(2, 0);
    const pack = [e(6, 6), e(6.5, 6), e(6, 6.8), e(7, 6.2)];
    const res = densest([lone, ...pack], origin, 10, 2.5);
    expect(pack).toContain(res);
  });

  it('densest breaks ties by distance', () => {
    const a = e(2, 0);
    const b = e(5, 0);
    expect(densest([a, b], origin, 10, 1)).toBe(a);
  });

  it('pickTarget routes modes; self returns null', () => {
    const list = [e(3, 0), e(9, 0)];
    expect(pickTarget('nearest', list, origin, 10)).toBe(list[0]);
    expect(pickTarget('farthest', list, origin, 10)).toBe(list[1]);
    expect(pickTarget('self', list, origin, 10)).toBeNull();
  });
});
