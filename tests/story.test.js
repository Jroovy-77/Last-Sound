import { describe, it, expect } from 'vitest';
import { STAGE_LINES, INSTRUMENT_LINES, MINIBOSS_LINES, BOSS_LINE, THEATER_SHOT, beatLength } from '../src/world/story.js';
import { INSTRUMENTS, MINIBOSS } from '../src/config.js';

describe('story beats', () => {
  it('instrument beats read in 3–6 s, at most 2 lines', () => {
    for (const lines of Object.values(INSTRUMENT_LINES)) {
      const t = beatLength(lines);
      expect(t).toBeGreaterThanOrEqual(3);
      expect(t).toBeLessThanOrEqual(6);
      expect(lines.length).toBeLessThanOrEqual(2);
    }
  });

  it('every instrument, mini-boss and timed stage has its line', () => {
    for (const i of INSTRUMENTS) expect(INSTRUMENT_LINES[i]).toBeTruthy();
    for (const k of Object.keys(MINIBOSS.names)) expect(MINIBOSS_LINES[k]).toMatch(/^The one /);
    for (const z of ['stage1', 'stage2', 'stage3']) expect(STAGE_LINES[z]).toBeTruthy();
    expect(BOSS_LINE).toBeTruthy();
    expect(THEATER_SHOT.say).toMatch(/the one who/);
  });

  it('a short beat still stays up long enough to read', () => {
    expect(beatLength(['Hi.'])).toBe(3.5);
    expect(beatLength(['x'.repeat(400)])).toBe(6);
  });
});
