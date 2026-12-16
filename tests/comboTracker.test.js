import { describe, it, expect } from 'vitest';
import { createComboTracker } from '../src/combat/comboTracker.js';

const combos = {
  wave: { keys: ['C', 'G', 'C'] },
  finale: { keys: ['F', 'G', 'C'] },
  shield: { keys: ['Am', 'F', 'Am'] },
};
const make = () => createComboTracker({ combos, window: 1.5 });

describe('combo tracker', () => {
  it('matches 3 beats in order within the window', () => {
    const t = make();
    expect(t.push('C', 'guitar', 0)).toBeNull();
    expect(t.push('G', 'guitar', 0.5)).toBeNull();
    expect(t.push('C', 'guitar', 1.0)).toMatchObject({ id: 'wave', band: false });
  });

  it('a gap longer than the window restarts the combo', () => {
    const t = make();
    t.push('C', 'guitar', 0);
    t.push('G', 'guitar', 0.5);
    expect(t.push('C', 'guitar', 2.1)).toBeNull();
  });

  it('wrong beats do not reset: it always looks at the last 3', () => {
    const t = make();
    t.push('Am', 'guitar', 0);
    t.push('F', 'guitar', 0.3); // mistake
    t.push('F', 'guitar', 0.6);
    t.push('G', 'guitar', 0.9);
    expect(t.push('C', 'guitar', 1.2)?.id).toBe('finale');
  });

  it('band bonus when all 3 beats use different instruments', () => {
    const t = make();
    t.push('F', 'guitar', 0);
    t.push('G', 'drum', 0.4);
    expect(t.push('C', 'flute', 0.8)).toMatchObject({ id: 'finale', band: true });
  });

  it('consume clears the buffer so beats are not reused', () => {
    const t = make();
    t.push('C', 'guitar', 0);
    t.push('G', 'guitar', 0.2);
    t.push('C', 'guitar', 0.4);
    t.consume();
    t.push('G', 'guitar', 0.6);
    expect(t.push('C', 'guitar', 0.8)).toBeNull();
  });

  it('progress shows how far into each combo the recent beats are', () => {
    const t = make();
    t.push('F', 'guitar', 0);
    expect(t.progress(0.1)).toMatchObject({ finale: 1, wave: 0, shield: 0 });
    t.push('G', 'guitar', 0.2);
    expect(t.progress(0.3)).toMatchObject({ finale: 2, wave: 0 });
    expect(t.progress(5)).toMatchObject({ finale: 0 }); // stale
  });

  it('progress counts a combo that starts with the last beat', () => {
    const t = make();
    t.push('Am', 'guitar', 0);
    t.push('C', 'guitar', 0.2);
    expect(t.progress(0.3).wave).toBe(1);
  });

  it('recent returns the live beats (max 3) for the HUD', () => {
    const t = make();
    ['C', 'G', 'Am', 'F'].forEach((c, i) => t.push(c, 'drum', i * 0.2));
    expect(t.recent(0.7).map((b) => b.chord)).toEqual(['G', 'Am', 'F']);
    expect(t.recent(10)).toEqual([]);
  });
});
