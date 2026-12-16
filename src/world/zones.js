// Prototype zone data. Every zone is gray-box data so the real map can replace it later
// without touching game code: keep the same fields (size, spawn, exits, obstacles, theme).
//
// Obstacle = [centerX, centerZ, width, depth, height].
// exits = candidate exit points; the stage system opens 1 at random (design: 1 of 3).

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const near = (x, z, pts, r) => pts.some(([px, pz]) => Math.hypot(x - px, z - pz) < r);

// Stage 1: abandoned traffic street. City blocks on a 24 m grid, cars and rubble in the streets.
function cityGrid({ size, spawn, exits }) {
  const rand = seeded(7);
  const half = size / 2;
  const clear = [spawn, ...exits];
  const out = [];
  for (let gx = -half + 12; gx < half; gx += 24) {
    for (let gz = -half + 12; gz < half; gz += 24) {
      if (Math.abs(gx - spawn[0]) < 13 && Math.abs(gz - spawn[1]) < 13) continue;
      out.push([gx, gz, 8 + rand() * 6, 8 + rand() * 6, 6 + rand() * 10]);
    }
  }
  for (let i = 0; i < 45; i++) {
    const x = (rand() * 2 - 1) * (half - 4);
    const z = (rand() * 2 - 1) * (half - 4);
    if (near(x, z, clear, 6)) continue;
    if (rand() < 0.6) {
      const along = rand() < 0.5;
      out.push([x, z, along ? 1.8 : 4, along ? 4 : 1.8, 1.4]); // car
    } else {
      const s = 1.2 + rand() * 0.8;
      out.push([x, z, s, s, 0.8]); // rubble
    }
  }
  return out;
}

// Stage 2: subway station. Long platforms/track pits along X with crossings, train cars, pillars.
function subway({ size, spawn, exits }) {
  const rand = seeded(23);
  const half = size / 2;
  const clear = [spawn, ...exits];
  const out = [];
  for (let z = -45; z <= 45; z += 18) {
    // Platform edge wall broken by crossings every ~26 m.
    for (let x = -half + 6; x < half - 6; x += 26) {
      const len = 18 + rand() * 4;
      const cx = x + len / 2;
      if (near(cx, z, clear, len / 2 + 3)) continue;
      out.push([cx, z, len, 1.2, 1.1]);
    }
    // A parked train car next to some walls (narrow corridors).
    if (rand() < 0.7) {
      const cx = (rand() * 2 - 1) * (half - 20);
      const cz = z + 4.5;
      if (!near(cx, cz, clear, 10)) out.push([cx, cz, 14, 3, 3.2]);
    }
  }
  // Pillars.
  for (let x = -half + 10; x < half; x += 16) {
    for (let z = -half + 13; z < half; z += 18) {
      if (!near(x, z, clear, 4)) out.push([x, z, 0.9, 0.9, 6]);
    }
  }
  return out;
}

// Stage 3: theater plaza. Mostly open (most monsters), fallen seats, dead lamps, theater block north.
function plaza({ size, spawn, exits }) {
  const rand = seeded(41);
  const half = size / 2;
  const clear = [spawn, ...exits];
  const out = [[0, -46, 30, 20, 14]]; // theater building; doors are the exits
  for (let i = 0; i < 40; i++) {
    const x = (rand() * 2 - 1) * (half - 4);
    const z = (rand() * 2 - 1) * (half - 4);
    if (near(x, z, clear, 6) || (Math.abs(x) < 18 && z < -33)) continue;
    const r = rand();
    if (r < 0.45) out.push([x, z, 3, 0.8, 0.9]); // seat row
    else if (r < 0.75) out.push([x, z, 0.35, 0.35, 4.5]); // lamp post
    else out.push([x, z, 1.6, 1.6, 0.9]); // rubble
  }
  return out;
}

export const ZONES = {
  tutorial: {
    name: 'ห้องซ้อมดนตรี',
    size: [22, 16],
    timed: false,
    spawn: [0, 4],
    exits: [[0, -7.5]], // practice-room door
    obstacles: () => [
      [-8, -5, 2, 1.4, 1.6], // amp
      [7.5, -5.5, 3, 1.2, 1], // drum riser
      [8, 5, 1, 1, 1.8], // music stand
    ],
    theme: { background: 0x6f6f72, fogNear: 14, fogFar: 40 },
  },
  stage1: {
    name: 'ถนนรถติดร้าง',
    size: [120, 120],
    timed: true,
    spawn: [0, 0],
    exits: [[12, -57], [57, -12], [-36, 44]], // subway stairs down
    obstacles: cityGrid,
    theme: { background: 0x8a8a8c, fogNear: 12, fogFar: 38 },
  },
  stage2: {
    name: 'สถานีรถไฟใต้ดิน',
    size: [120, 120],
    timed: true,
    spawn: [0, 0],
    exits: [[-56, -20], [56, 22], [10, 56]], // stairs up to the plaza
    obstacles: subway,
    theme: { background: 0x2e2e33, fogNear: 6, fogFar: 26 },
  },
  stage3: {
    name: 'ลานหน้าโรงละคร',
    size: [120, 120],
    timed: true,
    spawn: [0, 10],
    exits: [[0, -35], [-16, -46], [0, -57]], // theater doors: front, side, back
    obstacles: plaza,
    theme: { background: 0x7c7a80, fogNear: 12, fogFar: 40 },
  },
  theater: {
    name: 'ในโรงละคร',
    size: [36, 30],
    timed: false,
    spawn: [0, 10],
    exits: [],
    obstacles: () => [
      [0, -12.5, 30, 4, 1.2], // stage platform (boss stands behind it)
      [-10, 6, 6, 0.8, 0.9], // seat rows
      [10, 6, 6, 0.8, 0.9],
      [-10, 10, 6, 0.8, 0.9],
      [10, 10, 6, 0.8, 0.9],
    ],
    theme: { background: 0x3a3438, fogNear: 14, fogFar: 40 },
  },
};

export const ZONE_ORDER = ['tutorial', 'stage1', 'stage2', 'stage3', 'theater'];

/** Resolve a zone's obstacle list (generator or static). */
export function zoneObstacles(zone) {
  return zone.obstacles({ size: zone.size[0], spawn: zone.spawn, exits: zone.exits });
}
