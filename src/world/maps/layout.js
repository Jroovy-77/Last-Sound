// Room-and-corridor layouts (rooms linked by corridors, with loops, T-junctions and
// dead ends). Everything that is not a room or corridor becomes solid "filler" that each
// stage dresses in its own theme (buildings, tiled walls, shop rows).
//
// layout = {
//   rooms:     [{ id, x, z, w, d }]          center + size, meters
//   corridors: [[x0, z0, x1, z1, width]]     axis-aligned segments; L-shapes = 2 segments
// }

const CELL = 1; // m

function corridorRect([x0, z0, x1, z1, w]) {
  const h = w / 2;
  // extend both ends by half the width so segments join cleanly at corners
  return {
    minX: Math.min(x0, x1) - h,
    maxX: Math.max(x0, x1) + h,
    minZ: Math.min(z0, z1) - h,
    maxZ: Math.max(z0, z1) + h,
  };
}

export function roomRect(r) {
  return { minX: r.x - r.w / 2, maxX: r.x + r.w / 2, minZ: r.z - r.d / 2, maxZ: r.z + r.d / 2 };
}

/**
 * Carve the layout, then cover the rest of the map with filler rectangles.
 * filler(rect) is called per piece: rect = { minX, maxX, minZ, maxZ, depth, edge }
 *   depth: how far (m) the piece sits from open floor (0 = touches a room/corridor)
 *   edge:  which sides face open floor { px, nx, pz, nz } (for facades / signs)
 * Corridors are reserved so random props never block a doorway.
 */
export function carveLayout(kit, layout, filler, { maxPiece = 14 } = {}) {
  const size = kit.size;
  const half = size / 2;
  const n = Math.round(size / CELL);
  const open = new Uint8Array(n * n);
  const toCell = (v) => Math.round((v + half) / CELL);

  const markRect = (r) => {
    const x0 = Math.max(0, toCell(r.minX));
    const x1 = Math.min(n, toCell(r.maxX));
    const z0 = Math.max(0, toCell(r.minZ));
    const z1 = Math.min(n, toCell(r.maxZ));
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) open[z * n + x] = 1;
  };
  for (const r of layout.rooms) markRect(roomRect(r));
  for (const c of layout.corridors) {
    const r = corridorRect(c);
    markRect(r);
    // doorways: keep props out of the corridor and 3 m into the rooms it joins
    const horiz = c[1] === c[3];
    kit.reserve((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2, r.maxX - r.minX + (horiz ? 6 : 0), r.maxZ - r.minZ + (horiz ? 0 : 6));
  }

  // Distance (in cells) from each blocked cell to the nearest open cell (BFS).
  const dist = new Int16Array(n * n).fill(-1);
  const queue = [];
  for (let i = 0; i < n * n; i++) if (open[i]) { dist[i] = 0; queue.push(i); }
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi];
    const x = i % n;
    const z = (i - x) / n;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
      const j = nz * n + nx;
      if (dist[j] !== -1) continue;
      dist[j] = dist[i] + 1;
      queue.push(j);
    }
  }
  // Height bands: pieces never mix "next to the floor" and "deep inside the block".
  const band = (i) => (dist[i] <= 1 ? 0 : dist[i] <= 5 ? 1 : 2);

  // Greedy rectangle cover of the blocked cells (few, large pieces = few colliders).
  const used = new Uint8Array(n * n);
  const isOpenAt = (x, z) => x >= 0 && z >= 0 && x < n && z < n && open[z * n + x] === 1;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const i = z * n + x;
      if (open[i] || used[i]) continue;
      const b = band(i);
      let w = 1;
      while (x + w < n && w < maxPiece && !open[i + w] && !used[i + w] && band(i + w) === b) w++;
      let d = 1;
      grow: while (z + d < n && d < maxPiece) {
        for (let k = 0; k < w; k++) {
          const j = (z + d) * n + x + k;
          if (open[j] || used[j] || band(j) !== b) break grow;
        }
        d++;
      }
      let minDepth = Infinity;
      for (let dz = 0; dz < d; dz++) for (let k = 0; k < w; k++) {
        const j = (z + dz) * n + x + k;
        used[j] = 1;
        minDepth = Math.min(minDepth, dist[j]);
      }
      const edge = { px: false, nx: false, pz: false, nz: false };
      for (let k = 0; k < d; k++) {
        if (isOpenAt(x + w, z + k)) edge.px = true;
        if (isOpenAt(x - 1, z + k)) edge.nx = true;
      }
      for (let k = 0; k < w; k++) {
        if (isOpenAt(x + k, z + d)) edge.pz = true;
        if (isOpenAt(x + k, z - 1)) edge.nz = true;
      }
      filler({
        minX: -half + x * CELL,
        maxX: -half + (x + w) * CELL,
        minZ: -half + z * CELL,
        maxZ: -half + (z + d) * CELL,
        depth: (minDepth - 1) * CELL,
        edge,
      });
    }
  }
}

/** Random point inside a room, inset from its walls. */
export function roomPoint(kit, room, inset = 2) {
  return {
    x: room.x + kit.range(-room.w / 2 + inset, room.w / 2 - inset),
    z: room.z + kit.range(-room.d / 2 + inset, room.d / 2 - inset),
  };
}

/** Try to place a prop up to `tries` times inside a room; returns how many were placed. */
export function scatter(kit, room, count, size, place, { inset = 2, pad = 0.8, tries = 60 } = {}) {
  let placed = 0;
  for (let t = 0; t < tries && placed < count; t++) {
    const p = roomPoint(kit, room, inset);
    if (!kit.isFree(p.x, p.z, size, size, { pad })) continue;
    place(p.x, p.z);
    placed++;
  }
  return placed;
}

/** Corridor helper: centerline points every `step` m, skipping `margin` m at both ends. */
export function alongCorridor([x0, z0, x1, z1], step, margin, fn) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const dx = (x1 - x0) / len;
  const dz = (z1 - z0) / len;
  for (let t = margin; t <= len - margin; t += step) fn(x0 + dx * t, z0 + dz * t, dx, dz, t);
}
