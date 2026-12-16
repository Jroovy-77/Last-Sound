// Boss zone map (inside the theater): the kid must be able to walk from the spawn to the
// open fight floor in front of the stage, and the boss spot must stay on the stage.
import { describe, it, expect } from 'vitest';
import { BOSS_MAP } from '../src/world/maps/index.js';
import { generateMap } from '../src/world/mapGen.js';
import { PLAYER } from '../src/config.js';

const STEP = 0.5;

describe('boss map', () => {
  const map = generateMap(BOSS_MAP);
  const half = map.size / 2;
  const n = Math.round(map.size / STEP);
  const r = PLAYER.radius + 0.02;
  const cell = (v) => Math.floor((v + half) / STEP);
  const blocked = new Uint8Array(n * n);
  for (const c of map.colliders) {
    for (let j = Math.max(0, cell(c.minZ - r)); j <= Math.min(n - 1, cell(c.maxZ + r)); j++) {
      for (let i = Math.max(0, cell(c.minX - r)); i <= Math.min(n - 1, cell(c.maxX + r)); i++) blocked[j * n + i] = 1;
    }
  }
  const seen = new Uint8Array(n * n);
  const q = [cell(map.spawn.z) * n + cell(map.spawn.x)];
  seen[q[0]] = 1;
  while (q.length) {
    const k = q.pop();
    const i = k % n;
    const j = (k - i) / n;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const kk = b * n + a;
      if (seen[kk] || blocked[kk]) continue;
      seen[kk] = 1;
      q.push(kk);
    }
  }
  const reach = (x, z) => seen[cell(z) * n + cell(x)] === 1;

  it('has a boss placeholder on the stage and no exits', () => {
    expect(map.exits).toEqual([]);
    const { boss } = map;
    expect(boss).toBeTruthy();
    expect(boss.x).toBeGreaterThan(boss.stage.minX);
    expect(boss.x).toBeLessThan(boss.stage.maxX);
    expect(boss.z).toBeGreaterThan(boss.stage.minZ);
    expect(boss.z).toBeLessThan(boss.stage.maxZ);
  });

  it('spawn reaches the fight floor right in front of the stage', () => {
    const { arena, stage } = map.boss;
    expect(reach(map.spawn.x, map.spawn.z)).toBe(true);
    expect(reach(0, stage.maxZ + 1.5)).toBe(true);
    // most of the arena is open floor
    let free = 0;
    let all = 0;
    for (let x = arena.minX; x <= arena.maxX; x += 1) {
      for (let z = arena.minZ; z <= arena.maxZ; z += 1) {
        all++;
        if (reach(x, z)) free++;
      }
    }
    expect(free / all).toBeGreaterThan(0.85);
  });

  it('stays within the part budget', () => {
    expect(map.parts.length).toBeLessThan(6000);
  });
});
