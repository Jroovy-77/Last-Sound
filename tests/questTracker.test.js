import { describe, it, expect } from 'vitest';
import { eventView } from '../src/ui/questTracker.js';

describe('quest tracker: chest ring countdown', () => {
  it('shows m:ss rounded up and a bar that empties', () => {
    const v = eventView({ time: 52.2, total: 60, left: 5 });
    expect(v.clock).toBe('0:53');
    expect(v.fill).toBeCloseTo(52.2 / 60);
    expect(v.left).toBe('Monsters left: 5');
    expect(v.warn).toBe(false);
  });
  it('warns in the last 10 s and never goes below 0:00', () => {
    expect(eventView({ time: 9.5, total: 60, left: 1 }).warn).toBe(true);
    const v = eventView({ time: -1, total: 60, left: 1 });
    expect(v.clock).toBe('0:00');
    expect(v.fill).toBe(0);
  });
  it('a full minute reads 1:00', () => {
    expect(eventView({ time: 60, total: 60, left: 9 }).clock).toBe('1:00');
  });
});
