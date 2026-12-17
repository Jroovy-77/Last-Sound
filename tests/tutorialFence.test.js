import { describe, it, expect } from 'vitest';
import { clampToRing } from '../src/fx/tutorialFence.js';

describe('tutorial fence clamp', () => {
  const O = { x: 0, z: 0 };

  it('leaves a point inside alone', () => {
    const p = { x: 3, z: 0 };
    expect(clampToRing(p, O, 7)).toBe(false);
    expect(p).toEqual({ x: 3, z: 0 });
  });

  it('pulls a point outside back onto the ring', () => {
    const p = { x: 10, z: 0 };
    expect(clampToRing(p, O, 7)).toBe(true);
    expect(p.x).toBeCloseTo(7);
    expect(p.z).toBe(0);
    const q = { x: 6, z: 6 };
    clampToRing(q, O, 7);
    expect(Math.hypot(q.x, q.z)).toBeCloseTo(7);
  });

  it('works off-centre', () => {
    const p = { x: 20, z: 5 };
    clampToRing(p, { x: 5, z: 5 }, 7);
    expect(p.x).toBeCloseTo(12);
    expect(p.z).toBeCloseTo(5);
  });
});
