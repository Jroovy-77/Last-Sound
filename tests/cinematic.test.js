import { describe, it, expect } from 'vitest';
import { cinePose, cineLength, clearView } from '../src/world/cinematic.js';
import { CINEMATIC as C, CAMERA } from '../src/config.js';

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

describe('clearView', () => {
  const opts = { tilts: [34, 42], yaws: [0, -30, 30, 180], zoom: 0.8, lift: 1.2 };
  const at = { x: 0, z: 0 };
  // the play camera sits toward +x +z (yaw 45): a tall block there hides the subject
  const wall = { minX: 2, maxX: 6, minZ: 2, maxZ: 6, top: 12 };

  it('keeps the play yaw and the lowest tilt when nothing is in the way', () => {
    expect(clearView(at, [], opts)).toEqual({ tilt: 34, yaw: CAMERA.yawDeg, clear: true });
  });

  it('turns away from a building between the subject and the camera', () => {
    const v = clearView(at, [wall], opts);
    expect(v.clear).toBe(true);
    expect(v.yaw).not.toBe(CAMERA.yawDeg);
  });

  it('falls back to the play angle when every view is blocked', () => {
    const box = { minX: -20, maxX: 20, minZ: -20, maxZ: 20, top: 30 }; // standing inside a hall
    expect(clearView(at, [box], opts)).toEqual({ tilt: CAMERA.pitchDeg, yaw: CAMERA.yawDeg, clear: false });
  });

  it('a shot can carry yaw and orbit: the hold turns the camera', () => {
    const s = [{ at: { x: 5, z: 0 }, yaw: 60, orbit: 10, hold: 2 }];
    const start = cinePose(C.lead + C.pan + 0.01, s, home).yaw;
    const end = cinePose(C.lead + C.pan + 1.99, s, home).yaw;
    expect(start).toBeCloseTo(60, 0);
    expect(end).toBeCloseTo(70, 0);
  });
});
