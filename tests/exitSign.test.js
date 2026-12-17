import { describe, it, expect } from 'vitest';
import { exitInfo } from '../src/ui/exitSign.js';

const ZONES = { stage2: { name: 'Subway' }, stage3: { name: 'Plaza' }, theater: { name: 'Theater' } };
const KINDS = { stage2: ['rammer'], stage3: ['muffler', 'rammer'] };
const NAMES = { muffler: 'The Hush', rammer: 'Iron Bellow' };

describe('exitInfo', () => {
  it('names the next stage and who waits there', () => {
    expect(exitInfo('stage2', ZONES, KINDS, NAMES)).toEqual({ name: 'Subway', sub: 'Iron Bellow waits', theater: false });
    expect(exitInfo('stage3', ZONES, KINDS, NAMES).sub).toBe('The Hush & Iron Bellow wait');
  });
  it('the last door leads to the Theater', () => {
    expect(exitInfo('theater', ZONES, KINDS, NAMES)).toMatchObject({ name: 'The Theater', theater: true });
  });
  it('no next zone: nothing', () => {
    expect(exitInfo(undefined, ZONES, KINDS, NAMES)).toBe(null);
  });
});
