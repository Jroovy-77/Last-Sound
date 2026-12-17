import { PROTO_SPAWNER, SPAWN_TABLE } from '../config.js';
import { pointBlocked } from '../world/level.js';

// Stage spawner (design: spawn table by stage time). Stalkers trickle in as the base swarm, with
// packs of 5 later on; each stage adds its own special kinds (SPAWN_TABLE). Spawns land 14-18 m
// from the kid (off screen); stragglers past 30 m are moved back into that ring.

/**
 * Value of a [[time, value], ...] table at time t, eased linearly between points (flat past the
 * last one). A segment that starts at 0 means "off until the next point", so it steps instead.
 */
export function bandAt(bands, t) {
  if (t <= bands[0][0]) return bands[0][1];
  for (let i = 1; i < bands.length; i++) {
    const [t0, v0] = bands[i - 1];
    const [t1, v1] = bands[i];
    if (t >= t1) continue;
    if (v0 === 0) return 0;
    return v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
  }
  return bands[bands.length - 1][1];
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
      const cap = stage.cap ? Math.min(cfg.maxOnScreen, Math.floor(bandAt(stage.cap, t))) : cfg.maxOnScreen;
      const room = () => enemies.aliveCount() - pinned() < cap;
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
