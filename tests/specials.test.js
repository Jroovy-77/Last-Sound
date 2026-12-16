import { describe, it, expect } from 'vitest';
import { COMBOS, SPECIALS, SKILLS, CAGES, INSTRUMENTS, ENEMIES } from '../src/config.js';
import { createComboTracker } from '../src/combat/comboTracker.js';
import { applyHit } from '../src/combat/damage.js';
import { createSpawner } from '../src/entities/spawner.js';
import { segDist, SPECIAL_CASTS } from '../src/combat/specials.js';
import { spreadSpots } from '../src/world/spots.js';

describe('instrument specials', () => {
  it('has 7 per instrument, each with a behaviour and a sound to borrow', () => {
    for (const inst of INSTRUMENTS) {
      const mine = Object.values(SPECIALS).filter((s) => s.instrument === inst);
      expect(mine).toHaveLength(7);
      for (const s of mine) {
        expect(s[inst].shape).toBe('special');
        expect(Number.isFinite(s[inst].damage)).toBe(true);
        expect(Object.keys(COMBOS)).toContain(s.sound);
      }
    }
    expect(Object.keys(SPECIAL_CASTS).sort()).toEqual(Object.keys(SPECIALS).sort());
  });

  it('every one of the 25 key sequences is unique and reaches its own skill', () => {
    const keys = Object.values(SKILLS).map((s) => s.keys.join('-'));
    expect(keys).toHaveLength(25);
    expect(new Set(keys).size).toBe(25);
    for (const [id, s] of Object.entries(SKILLS)) {
      const t = createComboTracker({ combos: SKILLS });
      const out = s.keys.map((k, i) => t.push(k, 'guitar', i * 0.3));
      expect(out[2]?.id).toBe(id);
    }
  });

  it('segDist measures to the segment, not the endless line', () => {
    expect(segDist({ x: 1, z: 1 }, { x: 0, z: 0 }, { x: 2, z: 0 })).toBeCloseTo(1);
    expect(segDist({ x: 5, z: 0 }, { x: 0, z: 0 }, { x: 2, z: 0 })).toBeCloseTo(3);
  });
});

describe('stage goals', () => {
  it('the mini-boss shrugs off most stun and knockback', () => {
    const e = { alive: true, hp: 40, ccResist: 0.35, position: { x: 1, z: 0 } };
    applyHit(e, { damage: 1, stun: 2, knockback: 2 }, { x: 0, z: 0 });
    expect(e.stun).toBeCloseTo(0.7);
    expect(e.knockVel.x).toBeCloseTo(3.5);
  });

  it('pinned enemies (guards, mini-boss) are not teleported after the kid', () => {
    const at = (x) => ({ x, z: 0, set(nx, _y, nz) { this.x = nx; this.z = nz; } });
    const pinned = { alive: true, pinned: true, radius: 0.4, position: at(80) };
    const loose = { alive: true, radius: 0.4, position: at(80) };
    const list = [pinned, loose];
    const sp = createSpawner({ list, aliveCount: () => list.length, spawn: () => {} });
    sp.reset('stage1');
    sp.update(0.016, { x: 0, z: 0 }, [], { minX: -100, maxX: 100, minZ: -100, maxZ: 100 });
    expect(pinned.position.x).toBe(80);
    expect(loose.position.x).not.toBe(80);
    expect(ENEMIES.stalker.hp).toBeGreaterThan(0);
  });

  it('cages spread out, away from the spawn and each other', () => {
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const level = { bounds: { minX: -60, maxX: 60, minZ: -60, maxZ: 60 }, spawn: { x: 0, z: 0 }, exits: [], colliders: [] };
    const spots = spreadSpots(level, CAGES.count, { ...CAGES, rng });
    expect(spots).toHaveLength(3);
    for (const [i, a] of spots.entries()) {
      expect(Math.hypot(a.x, a.z)).toBeGreaterThanOrEqual(CAGES.minSpawnDist);
      for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(CAGES.minGap);
    }
  });
});
