// Shared target finders for auto-attacks and skills (design: nearest / farthest in range / densest).
// Pure functions on plain objects: enemy = { position: {x, z}, radius, alive }.

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function inRange(e, from, range) {
  return e.alive && dist(e.position, from) <= range + e.radius;
}

export function nearest(enemies, from, range) {
  let best = null;
  let bestD = Infinity;
  for (const e of enemies) {
    if (!inRange(e, from, range)) continue;
    const d = dist(e.position, from);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function farthest(enemies, from, range) {
  let best = null;
  let bestD = -1;
  for (const e of enemies) {
    if (!inRange(e, from, range)) continue;
    const d = dist(e.position, from);
    if (d > bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/** Enemy with the most living neighbours within clusterRadius; ties go to the nearer one. */
export function densest(enemies, from, range, clusterRadius) {
  const candidates = enemies.filter((e) => inRange(e, from, range));
  let best = null;
  let bestCount = -1;
  let bestD = Infinity;
  for (const c of candidates) {
    let count = 0;
    for (const o of enemies) {
      if (o !== c && o.alive && dist(o.position, c.position) <= clusterRadius) count++;
    }
    const d = dist(c.position, from);
    if (count > bestCount || (count === bestCount && d < bestD)) {
      best = c;
      bestCount = count;
      bestD = d;
    }
  }
  return best;
}

/** mode: 'nearest' | 'farthest' | 'densest' | 'self' (self = centered on the kid, no target). */
export function pickTarget(mode, enemies, from, range, clusterRadius = 2.5) {
  switch (mode) {
    case 'nearest':
      return nearest(enemies, from, range);
    case 'farthest':
      return farthest(enemies, from, range);
    case 'densest':
      return densest(enemies, from, range, clusterRadius);
    default:
      return null;
  }
}
