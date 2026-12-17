import { describe, it, expect } from 'vitest';
import { createSlowmo } from '../src/core/slowmo.js';

describe('slowmo', () => {
  it('holds a scale until released, then ramps back in real time', () => {
    const s = createSlowmo();
    s.hold(0.2);
    expect(s.update(1)).toBeCloseTo(0.2);
    s.release(0.2);
    expect(s.update(0.1)).toBeCloseTo(0.6);
    expect(s.update(0.1)).toBeCloseTo(1);
    expect(s.update(5)).toBe(1);
  });
  it('is 1 by default', () => {
    expect(createSlowmo().update(0.016)).toBe(1);
  });
  it('a release with no ramp snaps back', () => {
    const s = createSlowmo();
    s.hold(0.2);
    s.release(0);
    expect(s.update(0.016)).toBe(1);
  });
});
