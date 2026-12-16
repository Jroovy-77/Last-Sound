import { describe, it, expect } from 'vitest';
import {
  hitsLine, hitsCone, hitsRing, spreadDirs, resolveShape, scaleSpec, skillCooldown, castCount,
} from '../src/combat/attacks.js';

const e = (x, z) => ({ position: { x, z }, radius: 0.4, alive: true });
const O = { x: 0, z: 0 };
const fwd = { x: 0, z: 1 };

describe('hit shapes', () => {
  it('line hits enemies inside the strip, sorted by distance', () => {
    const near = e(0, 2);
    const far = e(0.3, 4);
    const side = e(2, 3);
    const behind = e(0, -2);
    const tooFar = e(0, 7);
    expect(hitsLine([far, side, near, behind, tooFar], O, fwd, 5, 1)).toEqual([near, far]);
  });

  it('line maxHits keeps only the first hits', () => {
    const a = e(0, 2);
    const b = e(0, 4);
    expect(hitsLine([b, a], O, fwd, 5, 1, 1)).toEqual([a]);
  });

  it('cone hits inside angle and range only', () => {
    const inFront = e(0, 3);
    const at40 = e(Math.sin(0.7) * 3, Math.cos(0.7) * 3); // ~40°
    const at60 = e(Math.sin(1.05) * 3, Math.cos(1.05) * 3); // ~60°
    const res = hitsCone([inFront, at40, at60], O, fwd, 4, 90);
    expect(res).toContain(inFront);
    expect(res).toContain(at40);
    expect(res).not.toContain(at60);
  });

  it('ring hits everything around regardless of direction', () => {
    const a = e(1.5, 0);
    const b = e(-1, -1);
    const c = e(3, 0);
    expect(hitsRing([a, b, c], O, 2)).toEqual([a, b]);
  });

  it('dead enemies are never hit', () => {
    const d = { ...e(0, 1), alive: false };
    expect(hitsRing([d], O, 3)).toEqual([]);
    expect(hitsLine([d], O, fwd, 5, 1)).toEqual([]);
  });

  it('spreadDirs fans directions symmetrically around dir', () => {
    const dirs = spreadDirs(fwd, 3, 30);
    expect(dirs).toHaveLength(3);
    expect(dirs[1].x).toBeCloseTo(0);
    expect(dirs[1].z).toBeCloseTo(1);
    expect(dirs[0].x).toBeCloseTo(-dirs[2].x);
  });

  it('resolveShape with count fires one line per beam (hits can repeat)', () => {
    const target = e(0, 3);
    const hits = resolveShape({ shape: 'line', range: 8, width: 3, count: 3, spread: 10 }, [target], O, fwd);
    expect(hits.length).toBe(3);
  });
});

describe('skill level scaling', () => {
  const base = { shape: 'ring', radius: 2, damage: 1.5, knockback: 3 };

  it('Lv1 is unchanged', () => {
    expect(scaleSpec(base, 1)).toEqual(base);
  });

  it('Lv2 adds +30% damage only', () => {
    const s = scaleSpec(base, 2);
    expect(s.damage).toBeCloseTo(1.95);
    expect(s.radius).toBe(2);
  });

  it('Lv4 adds +30% size', () => {
    const s = scaleSpec({ shape: 'line', range: 5, width: 1, damage: 3 }, 4);
    expect(s.range).toBeCloseTo(6.5);
    expect(s.width).toBeCloseTo(1.3);
  });

  it('cooldown -25% from Lv3', () => {
    expect(skillCooldown(4, 2)).toBe(4);
    expect(skillCooldown(4, 3)).toBe(3);
  });

  it('Lv5 casts twice', () => {
    expect(castCount(4)).toBe(1);
    expect(castCount(5)).toBe(2);
  });

  it('scaleSpec does not mutate the config row', () => {
    scaleSpec(base, 5);
    expect(base.damage).toBe(1.5);
  });
});
