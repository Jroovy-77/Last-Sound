import { describe, it, expect } from 'vitest';
import { introPose, createBossIntro } from '../src/entities/bossIntro.js';
import { BOSS } from '../src/config.js';

const C = BOSS.intro;
const stage = { x: 0, y: 1.2, z: -14.5 };
const land = { x: 0, z: C.landZ };
const pose = (t) => introPose(t, { stage, land });
const TOTAL = C.panTo + C.crouch + C.jump + C.hold + C.panBack;

describe('introPose', () => {
  it('starts on the stage', () => {
    const p = pose(0);
    expect(p.step).toBe('panTo');
    expect(p.boss).toEqual({ x: stage.x, y: stage.y, z: stage.z });
    expect(p.cam).toBe(0);
  });

  it('pans to the boss before jumping', () => {
    expect(pose(C.panTo).cam).toBe(1);
    expect(pose(C.panTo).boss.y).toBe(stage.y);
  });

  it('jump peaks above the stage', () => {
    const p = pose(C.panTo + C.crouch + C.jump / 2);
    expect(p.step).toBe('jump');
    expect(Math.abs(p.boss.y - (stage.y + C.jumpPeak))).toBeLessThan(0.3);
  });

  it('lands at the land spot', () => {
    const p = pose(C.panTo + C.crouch + C.jump);
    expect(p.boss.x).toBeCloseTo(land.x, 5);
    expect(p.boss.z).toBeCloseTo(land.z, 5);
    expect(p.boss.y).toBeCloseTo(0, 5);
  });

  it('crouch squashes', () => {
    expect(pose(C.panTo + C.crouch * 0.5).squash).toBeLessThan(1);
    expect(pose(C.panTo + C.crouch * 0.95).squash).toBeLessThan(1);
  });

  it('done after panBack', () => {
    expect(TOTAL).toBeCloseTo(C.panTo + C.crouch + C.jump + C.hold + C.panBack, 5);
    const p = pose(C.panTo + C.crouch + C.jump + C.hold + C.panBack);
    expect(p.step).toBe('done');
    expect(p.cam).toBe(0);
  });
});

describe('createBossIntro', () => {
  const noKeys = { wasPressed: () => false };
  const space = { wasPressed: (k) => k === 'Space' };

  it('calls onLand once when it lands', () => {
    let lands = 0;
    const intro = createBossIntro({ stage, land, onLand: () => { lands += 1; } });
    let done = false;
    for (let i = 0; i < 600 && !done; i++) done = intro.update(1 / 60, noKeys);
    expect(done).toBe(true);
    expect(lands).toBe(1);
    expect(intro.pose.step).toBe('done');
  });

  it('skip calls onLand once and finishes', () => {
    let lands = 0;
    const intro = createBossIntro({ stage, land, onLand: () => { lands += 1; } });
    intro.update(0.1, noKeys);
    expect(intro.update(1 / 60, space)).toBe(true);
    intro.skip();
    expect(intro.update(1 / 60, noKeys)).toBe(true);
    expect(lands).toBe(1);
    expect(intro.pose.boss.y).toBe(0);
  });
});
