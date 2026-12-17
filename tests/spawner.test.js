import { describe, it, expect } from 'vitest';
import { bandAt, createSpawner } from '../src/entities/spawner.js';
import { SPAWN_TABLE, ENEMIES, STAGE_ROSTER } from '../src/config.js';

function fakeEnemies() {
  const list = [];
  return {
    list,
    spawn(kind, x, z) {
      const e = { kind, alive: true, radius: 0.4, position: { x, z, set(a, _b, c) { this.x = a; this.z = c; } } };
      list.push(e);
      return e;
    },
    aliveCount: () => list.filter((e) => e.alive).length,
  };
}
const bounds = { minX: -60, maxX: 60, minZ: -60, maxZ: 60 };
const run = (sp, seconds) => { for (let t = 0; t < seconds; t += 0.1) sp.update(0.1, { x: 0, z: 0 }, [], bounds); };

describe('spawn table', () => {
  it('bandAt eases between points, flat past the last, and steps out of a 0 (off) segment', () => {
    const b = [[0, 1.5], [60, 1], [120, 0.6]];
    expect(bandAt(b, 0)).toBe(1.5);
    expect(bandAt(b, 30)).toBeCloseTo(1.25);
    expect(bandAt(b, 60)).toBe(1);
    expect(bandAt(b, 200)).toBe(0.6);
    const pack = [[0, 0], [90, 45], [180, 36]];
    expect(bandAt(pack, 89)).toBe(0);
    expect(bandAt(pack, 90)).toBe(45);
    expect(bandAt(pack, 135)).toBeCloseTo(40.5);
  });

  it('stage caps grow over time, stay under maxOnScreen, harder stages allow more', () => {
    const last = (b) => b[b.length - 1][1];
    for (const st of Object.values(SPAWN_TABLE)) {
      expect(st.cap[0][1]).toBeLessThan(last(st.cap));
      expect(last(st.cap)).toBeLessThanOrEqual(32);
    }
    expect(last(SPAWN_TABLE.stage1.cap)).toBeLessThan(last(SPAWN_TABLE.stage2.cap));
    expect(last(SPAWN_TABLE.stage2.cap)).toBeLessThan(last(SPAWN_TABLE.stage3.cap));
    const en = fakeEnemies();
    const sp = createSpawner(en);
    sp.reset('stage1');
    run(sp, 30);
    expect(en.aliveCount()).toBeLessThanOrEqual(11);
  });

  it('every special kind in the table exists in ENEMIES', () => {
    for (const st of Object.values(SPAWN_TABLE)) for (const s of st.special) expect(ENEMIES[s.kind]).toBeTruthy();
  });

  it('stage 2 brings sludge and rammer, never muffler; stage 1 never rammer', () => {
    const e2 = fakeEnemies();
    const s2 = createSpawner(e2);
    s2.reset('stage2');
    run(s2, 90);
    const kinds2 = new Set(e2.list.map((e) => e.kind));
    expect(kinds2.has('sludge')).toBe(true);
    expect(kinds2.has('rammer')).toBe(true);
    expect(kinds2.has('muffler')).toBe(false);

    const e1 = fakeEnemies();
    const s1 = createSpawner(e1);
    s1.reset('stage1');
    run(s1, 90);
    expect(new Set(e1.list.map((e) => e.kind)).has('rammer')).toBe(false);
  });

  it('respects the max alive of a special kind', () => {
    const en = fakeEnemies();
    const sp = createSpawner(en);
    sp.reset('stage2');
    run(sp, 170);
    expect(en.list.filter((e) => e.kind === 'rammer').length).toBeLessThanOrEqual(SPAWN_TABLE.stage2.special[0].max);
    expect(en.list.some((e) => e.kind === 'stalker')).toBe(false); // subway: no Stalkers
  });

  it('no table = no spawns (tutorial, boss room)', () => {
    const en = fakeEnemies();
    const sp = createSpawner(en);
    sp.reset('theater');
    run(sp, 30);
    expect(en.list).toHaveLength(0);
  });
});


describe('stage roster', () => {
  it('each stage spawns only its own monsters', () => {
    for (const [zone, st] of Object.entries(SPAWN_TABLE)) {
      const kinds = [st.swarm ?? 'stalker', ...st.special.map((s) => s.kind)];
      for (const k of kinds) expect(STAGE_ROSTER[zone]).toContain(k);
    }
  });
});
