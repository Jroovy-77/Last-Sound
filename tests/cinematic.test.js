import { describe, it, expect } from 'vitest';
import { cinePose, cineLength } from '../src/world/cinematic.js';
import { CINEMATIC as C } from '../src/config.js';

const home = { x: 0, z: 0 };
const shots = [{ at: { x: 10, z: 0 } }, { at: { x: 0, z: 20 }, hold: 1 }];
const pose = (t) => cinePose(t, shots, home);

describe('cinePose', () => {
  it('waits on the kid first', () => {
    const p = pose(0);
    expect(p.phase).toBe('lead');
    expect(p.target).toEqual({ x: 0, y: 0, z: 0 });
    expect(p.zoom).toBe(1);
  });

  it('pans to the first shot and holds there, zoomed in', () => {
    expect(pose(C.lead + C.pan / 2).phase).toBe('pan');
    const p = pose(C.lead + C.pan + 0.1);
    expect(p.phase).toBe('hold');
    expect(p.shot).toBe(0);
    expect(p.target).toEqual({ x: 10, y: 0, z: 0 });
    expect(p.zoom).toBe(C.zoom);
  });

  it('pans on to the next shot, which keeps its own hold', () => {
    const t = C.lead + C.pan + C.hold + C.pan + 0.5;
    const p = pose(t);
    expect(p.phase).toBe('hold');
    expect(p.shot).toBe(1);
    expect(p.target).toEqual({ x: 0, y: 0, z: 20 });
  });

  it('comes back to the kid and ends', () => {
    const total = cineLength(shots);
    expect(total).toBeCloseTo(C.lead + 2 * C.pan + C.hold + 1 + C.back);
    expect(pose(total - C.back / 2).phase).toBe('back');
    const end = pose(total + 0.01);
    expect(end.phase).toBe('done');
    expect(end.target).toEqual({ x: 0, y: 0, z: 0 });
    expect(end.zoom).toBe(1);
  });

  it('moves smoothly: mid-pan is halfway', () => {
    const p = pose(C.lead + C.pan / 2);
    expect(p.target.x).toBeCloseTo(5);
    expect(p.zoom).toBeCloseTo((1 + C.zoom) / 2);
  });
});

describe('per-shot timing', () => {
  it('uses the shot pan and the last shot back time', () => {
    const s = [{ at: { x: 10, z: 0 }, pan: 1.5, back: 1.2 }];
    expect(cineLength(s)).toBeCloseTo(C.lead + 1.5 + C.hold + 1.2);
    expect(cinePose(C.lead + 1.4, s, home).phase).toBe('pan');
    expect(cinePose(C.lead + 1.5 + C.hold + 1.1, s, home).phase).toBe('back');
  });

  it('panTime grows with distance, clamped', async () => {
    const { panTime } = await import('../src/world/cinematic.js');
    expect(panTime(1)).toBe(C.pan);
    expect(panTime(1000)).toBe(C.panMax);
    expect(panTime(50)).toBeCloseTo(50 / C.panSpeed);
  });
});
