// Stage 2: สถานีรถไฟใต้ดิน (subway station), room-and-corridor layout. Dark and tight.
// Drawn as a roofless cutaway. Rooms are halls and platforms; corridors are 5 m tunnels
// cut through solid tiled walls. The two platforms have a track down the middle with a
// parked train: only a couple of gaps let you cross to the far side.
// Exit: 1 of 3 staircases up toward the theater plaza.
//
//   Wr storage ── P1 platform (track) ──── M maintenance
//     │             │                       │
//   T tickets ─(X)─ S hall ─────────── K concourse
//     │             │                       │
//   D depot ───── P2 platform (track) ──── E escalators
import { PAL, bench, trashBin, cone, crates } from './props.js';
import { carveLayout, scatter } from './layout.js';

const TILE = 0x7d7b76;
const TILE_DARK = 0x5e5d59;
const BED = 0x2d2c2a;
const SAFETY = 0xc9a83a;
const WALL_TILE = 0xb5b0a4;
const CUT = 0x2a2a2d; // top face of the solid walls (the "cut" of the cutaway)
const T = 5; // tunnel width

export const LAYOUT = {
  rooms: [
    { id: 'S', x: 0, z: 0, w: 24, d: 20 },
    { id: 'P1', x: -10, z: -40, w: 44, d: 16, track: true },
    { id: 'P2', x: 10, z: 40, w: 44, d: 16, track: true },
    { id: 'T', x: -42, z: 0, w: 18, d: 26 },
    { id: 'K', x: 40, z: -6, w: 20, d: 22 },
    { id: 'M', x: 44, z: -44, w: 16, d: 14 },
    { id: 'Wr', x: -46, z: -42, w: 14, d: 14 },
    { id: 'E', x: 46, z: 42, w: 16, d: 16 },
    { id: 'D', x: -42, z: 42, w: 18, d: 16 },
    { id: 'X', x: -22, z: -22, w: 8, d: 6 },
  ],
  corridors: [
    [-4, -10, -4, -32, T], // S - P1
    [-33, 2, -12, 2, T], // S - T
    [12, -4, 30, -4, T], // S - K
    [6, 10, 6, 32, T], // S - P2
    [-44, -13, -44, -35, T], // T - Wr
    [-39, -42, -32, -42, T], // Wr - P1 (enters on the track)
    [12, -38, 36, -38, T], // P1 - M
    [46, -17, 46, -37, T], // K - M
    [42, 5, 42, 34, T], // K - E
    [32, 44, 38, 44, T], // P2 - E
    [-33, 38, -12, 38, T], // D - P2
    [-40, 13, -40, 34, T], // T - D
    [-22, 2, -22, -19, 4], // T-junction to the dead-end closet X
  ],
};

function floorTiles(kit, room) {
  kit.flat(room.x, room.z, room.w, room.d, kit.vary(TILE, 0.03), { layer: 1 });
  for (let x = room.x - room.w / 2 + 2; x < room.x + room.w / 2; x += 2) kit.flat(x, room.z, 0.05, room.d, TILE_DARK, { layer: 2 });
}

/** Track through a platform room along x, with a parked train that leaves 2 crossings. */
function trackRoom(kit, room) {
  const z0 = room.z - 3;
  const z1 = room.z + 3;
  const x0 = room.x - room.w / 2;
  const x1 = room.x + room.w / 2;
  kit.flat(room.x, room.z, room.w, 6, BED, { layer: 3 });
  for (const r of [-0.75, 0.75]) kit.box(room.x, 0, room.z + r, room.w, 0.12, 0.1, PAL.metal, { cast: false, grad: false });
  for (let x = x0 + 0.6; x < x1; x += 1.5) kit.box(x, 0, room.z, 0.28, 0.06, 2.4, 0x4a3f36, { cast: false, grad: false });
  for (const e of [z0 - 0.3, z1 + 0.3]) kit.flat(room.x, e, room.w, 0.35, SAFETY, { layer: 4 });
  const g1 = kit.range(x0 + 6, room.x - 4);
  const g2 = kit.range(room.x + 4, x1 - 6);
  kit.reserve(g1, room.z, 4, 6);
  kit.reserve(g2, room.z, 4, 6);
  const stripe = kit.pick([0x3f6fa8, 0xb5473f, 0x5f8a6a]);
  let x = x0 + 0.5;
  while (x + 9 < x1) {
    const len = Math.min(13, x1 - 0.5 - x);
    if (kit.isFree(x + len / 2, room.z, len, 3)) {
      carriage(kit, x + len / 2, room.z, len, stripe);
      x += len + (kit.chance(0.3) ? 1.3 : 0.5);
    } else {
      x += 1;
    }
  }
}

/** One carriage, length along world x. */
function carriage(kit, cx, cz, len, stripe) {
  const f = kit.frame(cx, cz, Math.PI / 2); // local z -> world +x, local -x -> world +z
  f.box(0, 0, 0, 2.5, 0.3, len - 0.6, 0x2b2b2d, { cast: false });
  f.box(0, 0.3, 0, 3, 2.9, len, kit.vary(0xc3c7cc, 0.04));
  f.box(0, 0.95, 0, 3.04, 0.28, len + 0.02, stripe, { grad: false });
  f.box(0, 1.5, 0, 3.04, 0.85, len - 1.2, PAL.glass, { grad: false });
  for (const lz of [-len / 3, 0, len / 3]) f.box(-1.53, 0.35, lz, 0.05, 2.3, 1.3, 0x6d7177, { cast: false, grad: false });
  f.box(0, 3.2, 0, 2.7, 0.22, len - 0.4, PAL.metal, { grad: false });
  f.box(0, 3.42, -len / 4, 1.6, 0.35, 2.4, PAL.metalDark);
  f.box(0, 3.42, len / 4, 1.6, 0.35, 2.4, PAL.metalDark);
  f.collide(0, 0, 3, len);
}

function pillar(kit, x, z, s = 1) {
  kit.box(x, 0, z, s + 0.3, 0.5, s + 0.3, TILE_DARK);
  kit.box(x, 0.5, z, s, 3.4, s, kit.vary(WALL_TILE, 0.04));
  kit.box(x, 3.9, z, s + 0.4, 0.35, s + 0.4, TILE_DARK, { grad: false });
  kit.box(x + s / 2 + 0.03, 2.5, z, 0.06, 0.35, s * 0.7, PAL.lampGlow, { glow: true, cast: false });
  kit.box(x, 2.5, z + s / 2 + 0.03, s * 0.7, 0.35, 0.06, PAL.lampGlow, { glow: true, cast: false });
  kit.collide(x, z, s + 0.3, s + 0.3);
}

function vending(kit, x, z) {
  kit.box(x, 0, z, 1.1, 1.9, 0.8, kit.pick([0xb5473f, 0x3f6fa8, 0xd8d3c8]), { solid: true });
  kit.box(x, 0.9, z + 0.42, 0.8, 0.8, 0.04, 0x9fb7c9, { glow: true, cast: false });
}

function signPost(kit, x, z) {
  kit.box(x - 1, 0, z, 0.12, 2.6, 0.12, PAL.metalDark);
  kit.box(x + 1, 0, z, 0.12, 2.6, 0.12, PAL.metalDark);
  kit.box(x, 2.3, z, 2.4, 0.6, 0.15, 0x2d4f7a);
  kit.box(x, 2.45, z + 0.09, 2.0, 0.12, 0.02, PAL.lampGlow, { glow: true, cast: false });
  kit.collide(x, z, 2.2, 0.3);
}

function kiosk(kit, x, z) {
  kit.box(x, 0, z, 3, 2.4, 2.2, 0x6f7f72, { solid: true });
  kit.box(x, 2.4, z + 0.3, 3.4, 0.15, 2.8, 0x9b4a3f, { rx: 0.1 });
  kit.box(x, 0.9, z + 1.12, 2.4, 0.9, 0.04, PAL.glass, { cast: false });
}

/** Stairs rising away from local +z up to street light. Returns the trigger point. */
function stairsUp(kit, x, z, ry) {
  const f = kit.frame(x, z, ry);
  const wall = 0x8d8a84;
  f.box(-1.95, 0, -0.5, 0.3, 3.2, 6, wall, { solid: true });
  f.box(1.95, 0, -0.5, 0.3, 3.2, 6, wall, { solid: true });
  f.box(0, 0, -3.4, 4.2, 3.4, 0.3, wall, { solid: true });
  const steps = [0x6b6a66, 0x7d7b75, 0x8f8c85, 0xa29e96, 0xb5b0a7, 0xc8c3b8, 0xdad5ca, 0xebe7dc];
  steps.forEach((c, i) => f.box(0, 0, 1.9 - i * 0.6, 3.6, 0.2 + i * 0.3, 0.6, c, { cast: false }));
  f.collide(0, -0.6, 3.6, 5.2);
  f.box(0, 2.4, -3.2, 3.4, 1.2, 0.1, 0xf6efd9, { glow: true, cast: false });
  f.box(-1.95, 3.2, -0.5, 0.12, 0.1, 6, PAL.metal, { cast: false });
  f.box(1.95, 3.2, -0.5, 0.12, 0.1, 6, PAL.metal, { cast: false });
  const [tx, tz] = f.to(0, 3);
  return { x: tx, z: tz };
}

/** Solid tiled wall block with a dark cut top; lamps + posters on faces the camera sees. */
function wallFiller(kit, r) {
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const x = (r.minX + r.maxX) / 2;
  const z = (r.minZ + r.maxZ) / 2;
  const h = 3.6;
  kit.box(x, 0, z, w, h, d, r.depth <= 0 ? kit.vary(WALL_TILE, 0.03) : TILE_DARK, { solid: true, grad: r.depth <= 0 });
  kit.box(x, h, z, w, 0.1, d, CUT, { grad: false, cast: false });
  if (r.depth > 0) return;
  if (r.edge.pz && w >= 4) {
    kit.box(x, 2.9, r.maxZ + 0.03, w - 1, 0.18, 0.06, PAL.lampGlow, { glow: true, cast: false });
    if (kit.chance(0.4)) kit.box(x + kit.range(-w / 4, w / 4), 0.9, r.maxZ + 0.04, 1.6, 1.4, 0.06, kit.pick([0x9a6b5a, 0x6c7f95, 0xb59a62, 0x7f8c7a]), { cast: false, grad: false });
  }
  if (r.edge.px && d >= 4) {
    kit.box(r.maxX + 0.03, 2.9, z, 0.06, 0.18, d - 1, PAL.lampGlow, { glow: true, cast: false });
    if (kit.chance(0.4)) kit.box(r.maxX + 0.04, 0.9, z + kit.range(-d / 4, d / 4), 0.06, 1.4, 1.6, kit.pick([0x9a6b5a, 0x6c7f95, 0xb59a62, 0x7f8c7a]), { cast: false, grad: false });
  }
}

export default {
  id: 2,
  name: 'สถานีรถไฟใต้ดิน',
  seed: 2202,
  layout: LAYOUT,
  env: {
    background: 0x1c1d21,
    fogNear: 7,
    fogFar: 34,
    hemiSky: 0x8a93a3,
    hemiGround: 0x2a2a2e,
    hemiIntensity: 1.15,
    sunColor: 0xdfe6f0,
    sunIntensity: 0.7,
    playerLight: { color: 0xffe2b0, intensity: 55, distance: 16, height: 5.5 },
    ground: 0x3e3d3b,
    edgeColor: 0x8a867d,
    dust: { count: 500, color: 0x8c887e, size: 0.07, top: 4 },
  },

  build(kit) {
    const { range, chance, pick } = kit;
    const R = Object.fromEntries(LAYOUT.rooms.map((r) => [r.id, r]));

    kit.reserve(R.S.x, R.S.z, 12, 12);
    kit.reserve(44, -46.5, 6, 9);
    kit.reserve(-46, -44.5, 6, 9);
    kit.reserve(46, 44.5, 6, 9);
    const exits = [
      stairsUp(kit, 44, -48, 0), // M maintenance, rising north
      stairsUp(kit, -46, -46, 0), // Wr storage, rising north
      stairsUp(kit, 46, 46, Math.PI), // E escalator hall, rising south
    ];

    carveLayout(kit, LAYOUT, (r) => wallFiller(kit, r));
    for (const room of LAYOUT.rooms) floorTiles(kit, room);
    for (const c of LAYOUT.corridors) {
      const [x0, z0, x1, z1, w] = c;
      kit.flat((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + w, Math.abs(z1 - z0) + w, kit.vary(TILE_DARK, 0.05), { layer: 0 });
    }

    // ---- platforms: track + train, pillars on both strips ----
    for (const P of [R.P1, R.P2]) {
      trackRoom(kit, P);
      for (const side of [-5.5, 5.5]) {
        for (let x = P.x - P.w / 2 + 4; x < P.x + P.w / 2 - 2; x += 8) {
          if (kit.isFree(x, P.z + side, 2, 2)) pillar(kit, x, P.z + side);
          const bx = x + 4;
          if (chance(0.4) && kit.isFree(bx, P.z + side, 2.4, 1)) bench(kit, bx, P.z + side, 0);
          else if (chance(0.2) && kit.isFree(bx, P.z + side, 1.4, 1.2)) vending(kit, bx, P.z + side);
        }
      }
    }

    // ---- S: main hall (spawn) ----
    const S = R.S;
    for (const dx of [-8, 8]) for (const dz of [-6, 6]) pillar(kit, S.x + dx, S.z + dz, 1.4);
    kiosk(kit, S.x - 8, S.z + 0.5);
    signPost(kit, S.x + 6, S.z - 8);
    bench(kit, S.x + 9, S.z, Math.PI / 2);
    kit.box(S.x + 6.5, 0, S.z + 7, 1.2, 1.1, 0.8, 0xc9a23a, { solid: true }); // cleaning cart
    cone(kit, S.x + 5.2, S.z + 8);
    cone(kit, S.x + 8, S.z + 5.8, true);

    // ---- T: ticket hall, a line of fare gates ----
    const Tk = R.T;
    kit.box(Tk.x - 5, 0, Tk.z + 7, 6, 2.8, 4, 0x8f9aa6, { solid: true }); // ticket office
    kit.box(Tk.x - 5, 1, Tk.z + 9.05, 4.6, 1.2, 0.05, PAL.glass, { cast: false });
    for (let z = Tk.z - Tk.d / 2 + 1; z < Tk.z + Tk.d / 2 - 1; z += 1.5) {
      if (Math.abs(z - 2) < 3.5 || Math.abs(z - Tk.z + 9) < 1.6) continue; // the two gaps in the line
      kit.box(Tk.x + 4, 0, z, 1.3, 1.0, 0.3, PAL.metalDark, { solid: true });
    }
    for (let z = Tk.z - 10; z <= Tk.z + 10; z += 2.4) {
      if (kit.isFree(Tk.x - 7.6, z, 1, 1.6)) {
        kit.box(Tk.x - 7.6, 0, z, 0.9, 1.8, 1.4, 0x6c7f95, { solid: true });
        kit.box(Tk.x - 7.12, 1.0, z, 0.04, 0.5, 0.8, 0x9fb7c9, { glow: true, cast: false });
      }
    }

    // ---- K: concourse ----
    scatter(kit, R.K, 3, 1.6, (x, z) => vending(kit, x, z));
    scatter(kit, R.K, 3, 2.6, (x, z) => bench(kit, x, z, pick([0, Math.PI / 2])));
    scatter(kit, R.K, 2, 2.6, (x, z) => signPost(kit, x, z));

    // ---- M / Wr / D / X: back rooms ----
    for (const id of ['M', 'Wr', 'D', 'X']) {
      const room = R[id];
      scatter(kit, room, id === 'X' ? 1 : 3, 2.2, (x, z) => crates(kit, x, z), { inset: 1.5 });
      scatter(kit, room, 2, 1, (x, z) => cone(kit, x, z, chance(0.5)), { inset: 1.2 });
    }
    scatter(kit, R.M, 2, 1.4, (x, z) => kit.cyl(x, 0, z, 0.6, 1, 0x6b5a46, { seg: 8, solid: true }));
    if (kit.isFree(R.D.x, R.D.z - 2, 14, 3.4)) carriage(kit, R.D.x, R.D.z - 2, 13, 0xb5473f);

    // ---- E: escalator hall ----
    const E = R.E;
    kit.box(E.x - 4, 0, E.z - 3, 3, 1.1, 8, 0x8d8a84, { solid: true });
    kit.box(E.x - 4, 1.05, E.z - 3, 2.4, 0.06, 7.4, 0x1b1b1c, { cast: false, grad: false });

    // ---- luggage dropped everywhere ----
    for (const room of LAYOUT.rooms) {
      scatter(kit, room, 2, 1.2, (x, z) => {
        const s = range(0.4, 0.7);
        kit.box(x, 0, z, s, s * 1.3, s * 0.5, pick([0x3f6fa8, 0x9b4a3f, 0x2f3236, 0x8a5a8c]), { ry: range(0, 3), rx: chance(0.5) ? Math.PI / 2 : 0, solid: true });
      }, { pad: 0.6 });
      if (chance(0.5)) scatter(kit, room, 1, 1, (x, z) => trashBin(kit, x, z, chance(0.4)));
    }

    return { spawn: { x: R.S.x, z: R.S.z }, exits };
  },
};
