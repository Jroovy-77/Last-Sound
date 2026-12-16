// The 4 attack shapes (line / cone / ring / projectile) and skill level scaling.
// Pure: every attack and skill is a config row run through these functions.
import { SKILL_LEVELS } from '../config.js';

const DEG = Math.PI / 180;

/** Enemies inside a strip from origin along dir, sorted nearest-first. */
export function hitsLine(enemies, origin, dir, range, width, maxHits = Infinity) {
  const hits = [];
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.position.x - origin.x;
    const dz = e.position.z - origin.z;
    const t = dx * dir.x + dz * dir.z; // along the line
    if (t < -e.radius || t > range + e.radius) continue;
    const perp = Math.abs(dx * dir.z - dz * dir.x);
    if (perp <= width / 2 + e.radius) hits.push({ e, t });
  }
  hits.sort((a, b) => a.t - b.t);
  return hits.slice(0, maxHits).map((h) => h.e);
}

export function hitsCone(enemies, origin, dir, range, angleDeg) {
  const half = (angleDeg / 2) * DEG;
  const out = [];
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.position.x - origin.x;
    const dz = e.position.z - origin.z;
    const d = Math.hypot(dx, dz);
    if (d > range + e.radius) continue;
    if (d <= e.radius) {
      out.push(e);
      continue;
    }
    const cos = (dx * dir.x + dz * dir.z) / d;
    // Allow the enemy's radius to poke into the cone edge.
    const ang = Math.acos(Math.max(-1, Math.min(1, cos))) - Math.asin(Math.min(1, e.radius / d));
    if (ang <= half) out.push(e);
  }
  return out;
}

export function hitsRing(enemies, origin, radius) {
  return enemies.filter(
    (e) => e.alive && Math.hypot(e.position.x - origin.x, e.position.z - origin.z) <= radius + e.radius,
  );
}

/** count directions fanned evenly across spreadDeg (total), centered on dir. */
export function spreadDirs(dir, count = 1, spreadDeg = 0) {
  if (count <= 1) return [{ x: dir.x, z: dir.z }];
  const base = Math.atan2(dir.x, dir.z);
  // A full circle has no ends: 360 / count apart, starting on dir (else first and last overlap).
  const full = spreadDeg >= 360;
  const step = full ? (2 * Math.PI) / count : (spreadDeg * DEG) / (count - 1);
  const start = full ? base : base - (spreadDeg * DEG) / 2;
  return Array.from({ length: count }, (_, i) => {
    const a = start + step * i;
    return { x: Math.sin(a), z: Math.cos(a) };
  });
}

/** Instant shapes only (line/cone/ring). Projectiles are simulated by the combat system. */
export function resolveShape(spec, enemies, origin, dir) {
  switch (spec.shape) {
    case 'line': {
      const max = spec.pierce ? Infinity : (spec.maxHits ?? Infinity);
      // Fans can cross the same enemy more than once (e.g. right at the kid): hit it once.
      return [...new Set(spreadDirs(dir, spec.count, spec.spread).flatMap((d) =>
        hitsLine(enemies, origin, d, spec.range, spec.width, max),
      ))];
    }
    case 'cone':
      return hitsCone(enemies, origin, dir, spec.range, spec.angle);
    case 'ring':
      return hitsRing(enemies, origin, spec.radius);
    default:
      return [];
  }
}

/** Apply skill level bonuses to a config row (returns a copy). */
export function scaleSpec(spec, level, L = SKILL_LEVELS) {
  const s = { ...spec };
  if (level >= 2) s.damage = spec.damage * L.damageMult;
  if (level >= 4) {
    for (const k of ['range', 'radius', 'width']) if (k in s) s[k] = spec[k] * L.sizeMult;
  }
  return s;
}

export function skillCooldown(base, level, L = SKILL_LEVELS) {
  return level >= 3 ? base * L.cooldownMult : base;
}

export function castCount(level) {
  return level >= 5 ? 2 : 1;
}

/** Reach used for target search: line/projectile range, cone range, ring radius. */
export function specReach(spec) {
  return spec.range ?? spec.radius ?? 0;
}
