import { pointBlocked } from './level.js';

/**
 * A random walkable point of the level at least `r` from any wall that `ok` accepts, or null.
 * "Walkable" includes reachable from where the flow field was last aimed (the spawn at load).
 */
export function randomSpot(level, r, ok = () => true, tries = 400, rng = Math.random) {
  const { minX, maxX, minZ, maxZ } = level.bounds;
  for (let i = 0; i < tries; i++) {
    const x = minX + 4 + rng() * (maxX - minX - 8);
    const z = minZ + 4 + rng() * (maxZ - minZ - 8);
    if (ok(x, z) && !pointBlocked(x, z, r, level.colliders)) return { x, z };
  }
  return null;
}

/** `count` points away from the spawn and the exits and apart from each other (gap relaxes if tight). */
export function spreadSpots(level, count, { minSpawnDist, minGap, radius = 1.5, rng = Math.random }) {
  const out = [];
  const far = (p, x, z, d) => Math.hypot(p.x - x, p.z - z) >= d;
  for (let relax = 1; out.length < count && relax > 0.3; relax -= 0.15) {
    while (out.length < count) {
      const p = randomSpot(level, radius, (x, z) => far(level.spawn, x, z, minSpawnDist * relax)
        && level.exits.every((e) => far(e, x, z, 12 * relax))
        && out.every((o) => far(o, x, z, minGap * relax)), 400, rng);
      if (!p) break;
      out.push(p);
    }
  }
  return out;
}
