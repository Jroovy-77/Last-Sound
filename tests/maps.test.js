// Level-design checks for the 3 stage maps (level-design skill: "check reachability").
// Flood-fill a 0.5 m grid from the spawn with the kid's real radius; every exit must be
// reachable and almost no open floor may be sealed off.
import { describe, it, expect } from 'vitest';
import { STAGES } from '../src/world/maps/index.js';
import { generateMap } from '../src/world/mapGen.js';
import { PLAYER } from '../src/config.js';

const STEP = 0.5;

function flood(map) {
  const half = map.size / 2;
  const n = Math.round(map.size / STEP);
  const r = PLAYER.radius + 0.02;
  const blocked = new Uint8Array(n * n);
  const toCell = (v) => Math.floor((v + half) / STEP);
  for (const c of map.colliders) {
    const x0 = Math.max(0, toCell(c.minX - r));
    const x1 = Math.min(n - 1, toCell(c.maxX + r));
    const z0 = Math.max(0, toCell(c.minZ - r));
    const z1 = Math.min(n - 1, toCell(c.maxZ + r));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const px = -half + (x + 0.5) * STEP;
      const pz = -half + (z + 0.5) * STEP;
      const cx = Math.max(c.minX, Math.min(px, c.maxX));
      const cz = Math.max(c.minZ, Math.min(pz, c.maxZ));
      if ((px - cx) ** 2 + (pz - cz) ** 2 < r * r) blocked[z * n + x] = 1;
    }
  }
  const seen = new Uint8Array(n * n);
  const start = toCell(map.spawn.z) * n + toCell(map.spawn.x);
  const queue = [start];
  seen[start] = 1;
  while (queue.length) {
    const i = queue.pop();
    const x = i % n;
    const z = (i - x) / n;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
      const j = nz * n + nx;
      if (seen[j] || blocked[j]) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  let free = 0;
  let reached = 0;
  for (let i = 0; i < n * n; i++) {
    if (!blocked[i]) free++;
    if (seen[i]) reached++;
  }
  return { reachable: (x, z) => seen[toCell(z) * n + toCell(x)] === 1, blocked: (x, z) => blocked[toCell(z) * n + toCell(x)] === 1, free, reached };
}

describe.each(STAGES.map((s) => [s.name, s]))('stage map %s', (_name, def) => {
  const map = generateMap(def);
  const f = flood(map);

  it('is deterministic (same seed, same map)', () => {
    const again = generateMap(def);
    expect(again.parts.length).toBe(map.parts.length);
    expect(again.colliders.length).toBe(map.colliders.length);
  });

  it('has 3 exit candidates 40-75 m from the spawn', () => {
    expect(map.exits).toHaveLength(3);
    for (const e of map.exits) {
      const d = Math.hypot(e.x - map.spawn.x, e.z - map.spawn.z);
      expect(d).toBeGreaterThan(40);
      expect(d).toBeLessThan(75);
    }
  });

  it('spawn has a clear 5 m radius', () => {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      for (const r of [1, 3, 5]) {
        expect(f.blocked(map.spawn.x + Math.cos(a) * r, map.spawn.z + Math.sin(a) * r)).toBe(false);
      }
    }
  });

  it('every exit is reachable from the spawn', () => {
    for (const e of map.exits) expect(f.reachable(e.x, e.z)).toBe(true);
  });

  it('almost no open floor is sealed off', () => {
    // Small dead pockets (between parked cars, inside U-shaped props) are fine; big ones are not.
    expect(f.reached / f.free).toBeGreaterThan(0.9);
  });

  it('stays inside a web-friendly geometry budget', () => {
    // Parts are merged into 30 m chunk meshes (draw calls don't grow with part count), so
    // this caps vertex memory. Stage 1 carries the most detail (visual-plan.md): ~9.5k.
    expect(map.parts.length).toBeLessThan(12000);
    expect(map.colliders.length).toBeLessThan(2000);
  });
});
