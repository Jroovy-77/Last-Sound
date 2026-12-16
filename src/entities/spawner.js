import { PROTO_SPAWNER, SPAWN_TABLE } from '../config.js';
import { pointBlocked } from '../world/level.js';

// Stage spawner (design: spawn table by stage time). Stalkers trickle in as the base swarm, with
// packs of 5 later on; each stage adds its own special kinds (SPAWN_TABLE). Spawns land 14-18 m
// from the kid (off screen); stragglers past 30 m are moved back into that ring.

/** Value of a [[fromTime, value], ...] band table at time t. */
export function bandAt(bands, t) {
  let v = bands[0][1];
  for (const [from, val] of bands) if (t >= from) v = val;
  return v;
}

export function createSpawner(enemies, cfg = PROTO_SPAWNER, table = SPAWN_TABLE) {
  let t = 0;
  let trickle = 0;
  let pack = 0;
  let special = [];
  let stage = null;

  function randomSpot(center, colliders, bounds, minR) {
    for (let tries = 0; tries < 10; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = cfg.minDist + Math.random() * (cfg.maxDist - cfg.minDist);
      const x = center.x + Math.sin(a) * r;
      const z = center.z + Math.cos(a) * r;
      if (x < bounds.minX + 1 || x > bounds.maxX - 1 || z < bounds.minZ + 1 || z > bounds.maxZ - 1) continue;
      if (pointBlocked(x, z, minR, colliders)) continue;
      return { x, z };
    }
    return null;
  }

  const alive = (kind) => enemies.list.reduce((n, e) => n + (e.alive && e.kind === kind && !e.boss ? 1 : 0), 0);

  return {
    get time() { return t; },
    /** Start a stage's table (null = no spawning, e.g. the tutorial or the boss room). */
    reset(zoneId) {
      stage = table[zoneId] ?? null;
      t = 0;
      trickle = 0;
      pack = stage ? bandAt(stage.pack, 0) : 0;
      special = stage ? stage.special.map((s) => ({ ...s, timer: 0 })) : []; // first one right at `after`
    },
    update(dt, center, colliders, bounds) {
      if (!stage) return;
      t += dt;
      for (const e of enemies.list) {
        if (!e.alive || e.pinned || e.static) continue;
        if (Math.hypot(e.position.x - center.x, e.position.z - center.z) > cfg.despawnDist) {
          const p = randomSpot(center, colliders, bounds, e.radius);
          if (p) e.position.set(p.x, 0, p.z);
        }
      }
      const pinned = () => enemies.list.reduce((n, e) => n + (e.alive && e.pinned ? 1 : 0), 0);
      const room = () => enemies.aliveCount() - pinned() < cfg.maxOnScreen;
      const put = (kind) => {
        const p = randomSpot(center, colliders, bounds, 1);
        if (p) enemies.spawn(kind, p.x, p.z);
      };

      if ((trickle -= dt) <= 0) {
        trickle = bandAt(stage.trickle, t);
        if (room()) put(stage.swarm ?? 'stalker');
      }
      const packEvery = bandAt(stage.pack, t);
      if (packEvery > 0 && (pack -= dt) <= 0) {
        pack = packEvery;
        for (let i = 0; i < 5 && room(); i++) put(stage.swarm ?? 'stalker');
      }
      for (const s of special) {
        if (t < s.after || (s.timer -= dt) > 0) continue;
        s.timer = s.every;
        if (alive(s.kind) < s.max && room()) put(s.kind);
      }
    },
  };
}
