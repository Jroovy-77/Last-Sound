import { describe, it, expect } from 'vitest';
import { pickSlots } from '../src/ui/comboSlots.js';

const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const by = (map) => (id) => map[id] ?? null;
const all = (s) => Object.fromEntries(ids.map((id) => [id, s]));

describe('pickSlots', () => {
  it('never shows more than 4', () => {
    expect(pickSlots([], ids, by(all('ready')))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('a cooling skill gives its row to a waiting ready one, others stay put', () => {
    const out = pickSlots(['a', 'b', 'c', 'd'], ids, by({ ...all('ready'), b: 'cooling' }));
    expect(out).toEqual(['a', 'e', 'c', 'd']);
  });

  it('keeps a cooling skill when nothing ready is waiting (a locked one is not better)', () => {
    const s = by({ a: 'cooling', b: 'locked', c: 'locked', d: 'locked', e: 'locked' });
    expect(pickSlots(['a', 'b', 'c', 'd'], ids, s)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('a newly unlocked skill takes a locked row', () => {
    const s = by({ a: 'locked', b: 'locked', c: 'locked', d: 'locked', e: 'ready' });
    expect(pickSlots(['a', 'b', 'c', 'd'], ids, s)).toContain('e');
  });

  it('drops skills that left the list (instrument switch) and fills the row', () => {
    const s = by({ b: 'ready', c: 'ready', d: 'ready', e: 'ready' });
    expect(pickSlots(['a', 'b', 'c', 'd'], ids, s)).toEqual(['e', 'b', 'c', 'd']);
  });
});
