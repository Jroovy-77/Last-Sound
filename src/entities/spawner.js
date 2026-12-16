import { PROTO_SPAWNER } from '../config.js';
import { pointBlocked } from '../world/level.js';

// PROTOTYPE spawner: keeps a steady population around the kid so combat can be tested.
// Phase 5 replaces the rate logic with the design's spawn table (by stage time).
// Spawn ring and despawn/relocate rules already follow the design (14-18 m, >30 m relocates).
export function createProtoSpawner(enemies, cfg = PROTO_SPAWNER) {
  let timer = 0;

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

  return {
    update(dt, center, colliders, bounds, { mufflerChance = 0 } = {}) {
      // Relocate stragglers that fell too far behind.
      for (const e of enemies.list) {
        if (!e.alive) continue;
        if (Math.hypot(e.position.x - center.x, e.position.z - center.z) > cfg.despawnDist) {
          const p = randomSpot(center, colliders, bounds, e.radius);
          if (p) e.position.set(p.x, 0, p.z);
        }
      }

      timer -= dt;
      if (timer > 0) return;
      timer = 0.5;
      const alive = enemies.aliveCount();
      if (alive >= cfg.keepAlive || alive >= cfg.maxOnScreen) return;
      const kind = Math.random() < mufflerChance ? 'muffler' : 'stalker';
      const p = randomSpot(center, colliders, bounds, 1);
      if (p) enemies.spawn(kind, p.x, p.z);
    },
  };
}
