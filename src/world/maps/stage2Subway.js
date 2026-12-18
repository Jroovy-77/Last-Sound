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
import { PAL, bench, trashBin, cone, crates, stain, litter, crack, puddle, weeds } from './props.js';
import { carveLayout, scatter } from './layout.js';

const TILE = 0x7d7b76;
const TILE_DARK = 0x5e5d59;
const BED = 0x2d2c2a;
const SAFETY = 0xc9a83a;
const WALL_TILE = 0xb5b0a4;
const CUT = 0x2a2a2d; // top face of the solid walls (the "cut" of the cutaway)
const SODIUM = 0xffb06a; // the lamps that still work: warm sodium against the cold teal world
const EMERGENCY = 0xff3b2e;
const GRIME = 0x3a3c38;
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

// Floors are the tiled ground texture (env.groundTex). The old flat floor color is still
// drawn from the layout random stream so the rest of the layout stays exactly the same.
function floorTiles(kit) {
  kit.vary(TILE, 0.03);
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
  // Platform edge lip + tactile strip, ballast stones and damp patches in the track bed.
  const { deco } = kit;
  for (const e of [z0, z1]) kit.box(room.x, 0, e, room.w, 0.08, 0.25, 0x8f8b82, { cast: false, grad: false });
  for (const e of [z0 - 0.75, z1 + 0.75]) kit.flat(room.x, e, room.w, 0.3, 0xa49a72, { layer: 4 });
  for (let i = 0; i < room.w * 3; i++) {
    const bx = deco.range(x0 + 0.3, x1 - 0.3);
    const bz = room.z + deco.range(-2.6, 2.6);
    const s = deco.range(0.08, 0.18);
    kit.box(bx, 0, bz, s, s * 0.6, s, deco.vary(0x6b6760, 0.15), { ry: deco.range(0, 3), cast: false, grad: false });
  }
  for (let i = 0; i < 3; i++) puddle(kit, deco.range(x0 + 3, x1 - 3), room.z + deco.range(-1.8, 1.8), deco.range(0.6, 1.2));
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
  kit.beginGroup(); // the train fades when it hides the kid
  carriageParts(kit, cx, cz, len, stripe);
  kit.endGroup();
}

function carriageParts(kit, cx, cz, len, stripe) {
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
  // Detail (no layout randomness): door seams + handles, window pillars, roof cable duct,
  // end lamps, grime line along the skirt; some carriages still lit dim green inside.
  const d = { cast: false, grad: false };
  for (const lz of [-len / 3, 0, len / 3]) {
    f.box(-1.56, 0.35, lz, 0.03, 2.31, 0.04, 0x2c2d31, d); // 1 cm above the door top
    f.box(-1.57, 1.4, lz - 0.2, 0.03, 0.3, 0.05, PAL.metal, d);
    f.box(-1.57, 1.4, lz + 0.2, 0.03, 0.3, 0.05, PAL.metal, d);
  }
  // Pillars 1 cm taller than the glass band: equal tops would z-fight.
  for (let lz = -len / 2 + 1.4; lz < len / 2 - 1; lz += 1.6) f.box(0, 1.495, lz, 3.08, 0.865, 0.12, 0xaeb2b8, d);
  f.box(0.9, 3.42, 0, 0.3, 0.18, len - 1, 0x3a3c40, d);
  f.box(0, 0.3, 0, 3.05, 0.12, len + 0.01, GRIME, d);
  for (const ez of [-len / 2 - 0.01, len / 2 + 0.01]) for (const lx of [-0.9, 0.9]) f.box(lx, 0.8, ez, 0.3, 0.2, 0.03, 0x9aa0a6, d);
  const { deco } = kit;
  // Lit interior: a thin panel just outside the glass (x -1.53, glass face at -1.52) and behind the
  // window pillars (-1.54). A box inside the opaque glass would never be seen.
  if (deco.chance(0.4)) f.box(-1.53, 1.55, 0, 0.01, 0.7, len - 1.4, 0x9ad6a8, { ...d, glow: true });
  // Dust sits ON the roof (roof top = 3.42); at 3.21 it was buried inside the roof box.
  f.box(0, 3.425, deco.range(-len / 3, len / 3), 2.4, 0.04, deco.range(2, 4), 0x9a958b, d);
}

function pillar(kit, x, z, s = 1) {
  kit.beginGroup(); // fades when it hides the kid
  try {
    return pillarParts(kit, x, z, s);
  } finally {
    kit.endGroup();
  }
}

function pillarParts(kit, x, z, s = 1) {
  kit.box(x, 0, z, s + 0.3, 0.5, s + 0.3, TILE_DARK);
  kit.box(x, 0.5, z, s, 3.4, s, kit.vary(WALL_TILE, 0.04));
  kit.box(x, 3.9, z, s + 0.4, 0.35, s + 0.4, TILE_DARK, { grad: false });
  const { deco } = kit;
  const lit = deco.chance(0.65);
  const lamp = lit ? SODIUM : 0x4a4740;
  kit.box(x + s / 2 + 0.03, 2.5, z, 0.06, 0.35, s * 0.7, lamp, { glow: lit, cast: false });
  kit.box(x, 2.5, z + s / 2 + 0.03, s * 0.7, 0.35, 0.06, lamp, { glow: lit, cast: false });
  if (lit) kit.pool(x + 0.8, z + 0.8, 3.2, SODIUM, 0.45, deco.chance(0.3) ? 1 : 0);
  // grime at the foot of the pillar, chipped tiles
  kit.box(x, 0.5, z, s + 0.02, 0.4, s + 0.02, GRIME, { cast: false, grad: false });
  kit.collide(x, z, s + 0.3, s + 0.3);
}

function vending(kit, x, z) {
  kit.box(x, 0, z, 1.1, 1.9, 0.8, kit.pick([0xb5473f, 0x3f6fa8, 0xd8d3c8]), { solid: true });
  const { deco } = kit;
  const lit = deco.chance(0.7); // some machines still hum, the rest are dead
  const d = { cast: false, grad: false };
  kit.box(x, 0, z + 0.41, 1.12, 0.12, 0.04, 0x2c2d31, d); // kick plate
  kit.box(x - 0.12, 0.75, z + 0.41, 0.82, 1.0, 0.04, 0x2c2d31, d); // window frame
  kit.box(x - 0.12, 0.8, z + 0.43, 0.72, 0.9, 0.03, lit ? 0x9fd0e8 : 0x3a4148, { ...d, glow: lit });
  for (let k = 0; k < 4; k++) kit.box(x - 0.12, 0.95 + k * 0.2, z + 0.45, 0.68, 0.03, 0.04, 0x6d7177, d); // shelves
  kit.box(x + 0.4, 1.0, z + 0.42, 0.18, 0.6, 0.03, 0x55585e, d); // button column
  for (let k = 0; k < 4; k++) kit.box(x + 0.4, 1.08 + k * 0.13, z + 0.44, 0.1, 0.06, 0.02, lit ? 0xe8e4d6 : 0x8e9196, d);
  kit.box(x - 0.12, 0.25, z + 0.42, 0.6, 0.25, 0.03, 0x111214, d); // dispenser slot
  kit.box(x, 1.75, z + 0.42, 1.0, 0.12, 0.03, lit ? 0xe8e4d6 : 0x6d7177, { ...d, glow: lit }); // logo strip
  if (lit) kit.pool(x, z + 1.4, 2, 0x9fd0e8, 0.35, deco.chance(0.2) ? 1 : 0);
}

function signPost(kit, x, z) {
  kit.box(x - 1, 0, z, 0.12, 2.6, 0.12, PAL.metalDark);
  kit.box(x + 1, 0, z, 0.12, 2.6, 0.12, PAL.metalDark);
  kit.box(x, 2.3, z, 2.4, 0.6, 0.15, 0x2d4f7a);
  kit.box(x, 2.45, z + 0.09, 2.0, 0.12, 0.02, PAL.lampGlow, { glow: true, cast: false });
  // Arrow + line dots sit 2 cm in front of the glow strip: same depth would z-fight (flicker).
  // arrow + line color dots, base plates
  const d = { cast: false, grad: false };
  kit.box(x - 0.7, 2.32, z + 0.11, 0.4, 0.06, 0.02, 0xe6e2d6, d);
  kit.box(x - 0.88, 2.29, z + 0.11, 0.08, 0.12, 0.02, 0xe6e2d6, d);
  for (const [k, c] of [[0, 0xb5473f], [1, BAND], [2, 0xd9a64a]]) kit.box(x + 0.3 + k * 0.28, 2.3, z + 0.11, 0.18, 0.18, 0.02, c, d);
  for (const sx of [-1, 1]) kit.box(x + sx, 0, z, 0.3, 0.06, 0.3, PAL.metal, d);
  kit.pool(x, z + 1.2, 1.8, 0xf3e6c4, 0.25, 0);
  kit.collide(x, z, 2.2, 0.3);
}

function kiosk(kit, x, z) {
  kit.box(x, 0, z, 3, 2.4, 2.2, 0x6f7f72, { solid: true });
  kit.box(x, 2.4, z + 0.3, 3.4, 0.15, 2.8, 0x9b4a3f, { rx: 0.1 });
  kit.box(x, 0.9, z + 1.12, 2.4, 0.9, 0.04, PAL.glass, { cast: false });
  // News kiosk: counter shelf, magazines, roof sign, rolled shutter on the side.
  const { deco } = kit;
  const d = { cast: false, grad: false };
  kit.box(x, 0.85, z + 1.3, 2.8, 0.06, 0.4, PAL.wood, d);
  for (let k = 0; k < 7; k++) {
    kit.box(x - 1.2 + k * 0.4, 0.91, z + 1.3, 0.28, 0.04, 0.34, deco.pick([0xb5473f, 0x3f6fa8, 0xd9a64a, 0xe6e2d6, 0x5f8a6a]), d);
  }
  for (let k = 0; k < 3; k++) kit.box(x - 0.8 + k * 0.8, 1.1 + deco.range(0, 0.3), z + 1.15, 0.5, 0.65, 0.03, deco.pick([0x9a6b5a, 0x6c7f95, 0xb59a62]), d);
  kit.box(x, 2.55, z + 1.45, 2.4, 0.45, 0.1, 0x2c2e31, d);
  kit.box(x, 2.62, z + 1.51, 2.0, 0.28, 0.02, 0xe9c77e, { ...d, glow: true });
  for (let k = 0; k < 8; k++) kit.box(x + 1.52, 0.2 + k * 0.27, z, 0.03, 0.04, 2.0, 0x8e9196, d);
  kit.pool(x, z + 2.2, 2.6, 0xe9c77e, 0.35, 0);
}

/** Wheeled cleaning cart with a bucket and a mop leaning on it. */
function cleaningCart(kit, x, z) {
  kit.box(x, 0, z, 1.2, 1.1, 0.8, 0xc9a23a, { solid: true });
  const d = { cast: false, grad: false };
  for (const sx of [-0.5, 0.5]) for (const sz of [-0.3, 0.3]) kit.cyl(x + sx, 0, z + sz, 0.08, 0.12, PAL.tire, { seg: 6, cast: false });
  kit.cyl(x + 0.25, 1.1, z, 0.22, 0.35, 0x3f6fa8, { seg: 8, rt: 1.15 });
  kit.box(x - 0.3, 1.1, z, 0.4, 0.5, 0.55, 0x2c2d31, d); // trash sack
  kit.cyl(x + 0.25, 1.1, z + 0.1, 0.025, 1.6, PAL.wood, { seg: 4, rx: 0.25, cast: false });
  kit.box(x, 0.5, z + 0.41, 0.9, 0.12, 0.02, 0x2c2d31, d);
}

/** Ticket office front (faces +z): window frame, counter, lit sign, lamp inside. */
function ticketOffice(kit, x, z) {
  const d = { cast: false, grad: false };
  kit.box(x, 0.95, z + 0.06, 4.8, 0.08, 0.1, PAL.metalDark, d);
  kit.box(x, 2.22, z + 0.06, 4.8, 0.08, 0.1, PAL.metalDark, d);
  for (const t of [-2.35, -0.8, 0.8, 2.35]) kit.box(x + t, 0.95, z + 0.06, 0.08, 1.35, 0.1, PAL.metalDark, d);
  kit.box(x, 0.88, z + 0.25, 4.6, 0.06, 0.4, 0x8a867d, d); // counter
  for (const t of [-1.6, 0, 1.6]) kit.box(x + t, 1.0, z + 0.115, 0.5, 0.12, 0.02, 0x1f2023, d); // speaking holes, 5 mm in front of the frame bar
  kit.box(x, 2.4, z + 0.08, 3.6, 0.35, 0.06, 0x2d4f7a, d);
  kit.box(x, 2.46, z + 0.12, 2.4, 0.18, 0.02, 0xe6e2d6, { ...d, glow: true });
  // Lamp glow behind the window frame. It must sit in front of the booth's front face:
  // at z - 0.4 it was inside the opaque box and never visible.
  kit.box(x, 1.4, z + 0.08, 4.2, 0.6, 0.01, 0xe9c77e, { ...d, glow: true });
  kit.pool(x, z + 1.8, 3, 0xe9c77e, 0.4, 1);
}

/** Top of a fare gate: card reader + red/green arrow panel, flap. */
function fareGateTop(kit, x, z) {
  const d = { cast: false, grad: false };
  const { deco } = kit;
  kit.box(x, 1.0, z, 1.32, 0.06, 0.34, 0x8e9196, d);
  kit.box(x + 0.45, 1.06, z, 0.3, 0.05, 0.2, 0x2c2d31, d);
  const ok = deco.chance(0.5);
  kit.box(x + 0.66, 0.65, z, 0.02, 0.18, 0.16, ok ? 0x5fd08a : 0xe0413a, { ...d, glow: deco.chance(0.6) });
  kit.box(x - 0.2, 0.45, z + 0.3, 0.6, 0.45, 0.03, 0xb5473f, { ...d, ry: deco.chance(0.3) ? 0.8 : 0 }); // flap
}

/** Ticket machine face (faces +x): screen frame, keypad, coin slot, light on the floor. */
function ticketMachineFace(kit, x, z) {
  const d = { cast: false, grad: false };
  kit.box(x + 0.01, 0.95, z, 0.03, 0.6, 0.9, 0x2c2d31, d);
  kit.box(x + 0.03, 1.0, z, 0.02, 0.5, 0.8, 0x9fb7c9, { ...d, glow: true });
  for (let k = 0; k < 3; k++) kit.box(x + 0.03, 0.6 + k * 0.08, z - 0.15, 0.02, 0.05, 0.35, 0x8e9196, d);
  kit.box(x + 0.03, 0.4, z + 0.25, 0.02, 0.15, 0.2, 0x111214, d);
  kit.pool(x + 1.2, z, 1.6, 0x9fb7c9, 0.3, 0);
}

/** Escalator ribbing + handrails + comb light on a ramp (along z). */
function escalatorDetail(kit, x, z) {
  const d = { cast: false, grad: false };
  // Ribs sit on top of the ramp (top = 1.11); flush tops would z-fight with the ramp.
  for (let t = -3.5; t <= 3.5; t += 0.4) kit.box(x, 1.11, z + t, 2.3, 0.03, 0.06, 0x3a3c40, d);
  for (const sx of [-1.35, 1.35]) {
    kit.box(x + sx, 1.1, z, 0.12, 0.9, 7.6, 0x9aa0a6, d); // glass balustrade edge
    kit.box(x + sx, 2.0, z, 0.16, 0.08, 7.6, 0x1f2023, d); // handrail
  }
  kit.box(x, 1.1, z + 3.75, 2.3, 0.04, 0.1, 0xffd27a, { ...d, glow: true });
  kit.pool(x, z + 4.5, 2, 0xffd27a, 0.3, 1);
}

/** Stairs rising away from local +z up to street light. Returns the trigger point. */
function stairsUp(kit, x, z, ry) {
  kit.beginGroup(); // fades when it hides the kid
  try {
    return stairsUpParts(kit, x, z, ry);
  } finally {
    kit.endGroup();
  }
}

function stairsUpParts(kit, x, z, ry) {
  const f = kit.frame(x, z, ry);
  const wall = 0x8d8a84;
  f.box(-1.95, 0, -0.5, 0.3, 3.2, 6, wall, { solid: true });
  f.box(1.95, 0, -0.5, 0.3, 3.2, 6, wall, { solid: true });
  f.box(0, 0, -3.4, 4.2, 3.4, 0.3, wall, { solid: true });
  const steps = [0x6b6a66, 0x7d7b75, 0x8f8c85, 0xa29e96, 0xb5b0a7, 0xc8c3b8, 0xdad5ca, 0xebe7dc];
  steps.forEach((c, i) => f.box(0, 0, 1.9 - i * 0.6, 3.6, 0.2 + i * 0.3, 0.6, c, { cast: false }));
  f.collide(0, -0.6, 3.6, 5.2);
  f.box(0, 2.4, -3.2, 3.4, 1.18, 0.1, 0xf3d2c2, { glow: true, cast: false }); // dusk light from the plaza above
  f.box(-1.75, 2.7, 2.2, 0.1, 0.25, 0.5, EMERGENCY, { glow: true, cast: false }); // emergency lamp
  const [ex, ez] = f.to(-0.6, 2.6);
  kit.pool(ex, ez, 2.2, EMERGENCY, 0.35, 1);
  f.box(-1.95, 3.2, -0.5, 0.12, 0.1, 6, PAL.metal, { cast: false });
  f.box(1.95, 3.2, -0.5, 0.12, 0.1, 6, PAL.metal, { cast: false });
  const [tx, tz] = f.to(0, 3);
  return { x: tx, z: tz };
}

/** Solid tiled wall block with a dark cut top; lamps + posters on faces the camera sees. */
function wallFiller(kit, r) {
  kit.beginGroup(); // wall blocks between the camera and the kid fade like buildings
  wallParts(kit, r);
  kit.endGroup();
}

function wallParts(kit, r) {
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const x = (r.minX + r.maxX) / 2;
  const z = (r.minZ + r.maxZ) / 2;
  const h = 3.6;
  kit.box(x, 0, z, w, h, d, r.depth <= 0 ? kit.vary(WALL_TILE, 0.03) : TILE_DARK, { solid: true, grad: r.depth <= 0 });
  kit.box(x, h, z, w, 0.1, d, CUT, { grad: false, cast: false });
  if (r.depth > 0) return;
  const { deco } = kit;
  const d0 = { cast: false, grad: false };
  if (r.edge.pz) kit.box(x, 0, r.maxZ + 0.02, w, 0.55, 0.04, GRIME, d0); // dirt band at the foot
  if (r.edge.px) kit.box(r.maxX + 0.02, 0, z, 0.04, 0.55, d, GRIME, d0);
  if (r.edge.pz && w >= 4) {
    const lit = deco.chance(0.7);
    kit.box(x, 2.9, r.maxZ + 0.03, w - 1, 0.18, 0.06, lit ? SODIUM : 0x4a4740, { glow: lit, cast: false });
    if (lit) for (let t = -w / 2 + 3; t < w / 2 - 1; t += 7) kit.pool(x + t, r.maxZ + 1.6, 3, SODIUM, 0.4, deco.chance(0.25) ? 1 : 0);
    if (w >= 8 && deco.chance(0.35)) {
      kit.box(x + deco.range(-w / 4, w / 4), 1.9, r.maxZ + 0.05, 3.2, 0.5, 0.05, 0x2d4f7a, d0); // station name board
    }
    if (kit.chance(0.4)) kit.box(x + kit.range(-w / 4, w / 4), 0.9, r.maxZ + 0.04, 1.6, 1.4, 0.06, kit.pick([0x9a6b5a, 0x6c7f95, 0xb59a62, 0x7f8c7a]), { cast: false, grad: false });
  }
  if (r.edge.px && d >= 4) {
    const lit = deco.chance(0.7);
    kit.box(r.maxX + 0.03, 2.9, z, 0.06, 0.18, d - 1, lit ? SODIUM : 0x4a4740, { glow: lit, cast: false });
    if (lit) for (let t = -d / 2 + 3; t < d / 2 - 1; t += 7) kit.pool(r.maxX + 1.6, z + t, 3, SODIUM, 0.4, deco.chance(0.25) ? 1 : 0);
    if (kit.chance(0.4)) kit.box(r.maxX + 0.04, 0.9, z + kit.range(-d / 4, d / 4), 0.06, 1.4, 1.6, kit.pick([0x9a6b5a, 0x6c7f95, 0xb59a62, 0x7f8c7a]), { cast: false, grad: false });
  }
  if (r.edge.pz) wallFace(kit, { ax: 'z', cx: x, cz: r.maxZ, len: w });
  if (r.edge.px) wallFace(kit, { ax: 'x', cx: r.maxX, cz: z, len: d });
  // Cable tray hung OUT from the visible faces, just under the wall top. It used to sit inside
  // the wall top with its face flush with the wall face, which both hid it and z-fought.
  if (r.edge.pz) kit.box(x, h - 0.15, r.maxZ + 0.19, w, 0.1, 0.3, 0x4a4c50, d0);
  if (r.edge.px) kit.box(r.maxX + 0.19, h - 0.15, z, 0.3, 0.1, d, 0x4a4c50, d0);
}

const BAND = 0x3d7a74; // station line color on the wall tiles

/**
 * Detail on one visible tiled wall face (deco stream only): grout lines, a colored line band,
 * a conduit pipe, plus things bolted to the wall every few meters.
 * ax 'z': face lies along x at z = cz (faces +z). ax 'x': along z at x = cx (faces +x).
 */
function wallFace(kit, { ax, cx, cz, len }) {
  const { deco } = kit;
  const d0 = { cast: false, grad: false };
  const put = (t, out, y, l, hgt, th, col, o = {}) => (ax === 'z'
    ? kit.box(cx + t, y, cz + out, l, hgt, th, col, { ...d0, ...o })
    : kit.box(cx + out, y, cz + t, th, hgt, l, col, { ...d0, ...o }));
  // Depth slots (front face = out + th/2), all distinct so nothing flickers:
  // grout 0.035, missing tiles 0.040-0.046, band 0.045, stain 0.047, band edges 0.050, graffiti 0.060.
  // Tile grout: horizontal every 0.6 m, vertical every 1.2 m (above the grime band).
  for (const y of [1.2, 1.8, 2.4, 3.0]) put(0, 0.025, y, len, 0.025, 0.02, 0x8b877d);
  for (let t = -len / 2 + 1.2; t < len / 2 - 0.2; t += 1.2) put(t, 0.025, 0.55, 0.025, 3.0, 0.02, 0x8b877d);
  // Line band + thin dark edge lines.
  put(0, 0.03, 1.45, len, 0.3, 0.03, BAND);
  put(0, 0.035, 1.42, len, 0.03, 0.03, 0x24403d);
  put(0, 0.035, 1.75, len, 0.03, 0.03, 0x24403d);
  // Conduit pipe with brackets.
  put(0, 0.1, 3.3, len, 0.1, 0.1, 0x55585e);
  for (let t = -len / 2 + 1; t < len / 2; t += 3) put(t, 0.06, 3.22, 0.06, 0.25, 0.12, PAL.metalDark);
  // Things on the wall.
  for (let t = -len / 2 + 2; t < len / 2 - 2; t += deco.range(4, 7)) {
    const r = deco.rand();
    if (r < 0.15) { // fire extinguisher cabinet
      put(t, 0.08, 0.9, 0.5, 0.8, 0.14, 0xb5473f);
      put(t, 0.16, 1.05, 0.34, 0.5, 0.02, 0x6e2a24);
    } else if (r < 0.27) { // route map board, lit from inside
      put(t, 0.06, 1.0, 2, 1.2, 0.08, 0x2c2e31);
      put(t, 0.11, 1.1, 1.8, 1.0, 0.02, 0xd9dccf, { glow: deco.chance(0.5) });
      for (const ly of [1.3, 1.55, 1.8]) put(t + deco.range(-0.3, 0.3), 0.125, ly, deco.range(0.8, 1.5), 0.04, 0.01, deco.pick([0xb5473f, 0x3f6fa8, BAND, 0xd9a64a]));
    } else if (r < 0.37) { // vent grille
      put(t, 0.05, 2.3, 1.1, 0.6, 0.06, 0x3a3c40);
      for (let k = 0; k < 4; k++) put(t, 0.085, 2.36 + k * 0.13, 1.0, 0.04, 0.02, 0x1f2023);
    } else if (r < 0.45) { // wall clock (stopped)
      const [px, pz] = ax === 'z' ? [cx + t, cz + 0.08] : [cx + 0.08, cz + t];
      kit.cyl(px, 2.4, pz, 0.28, 0.06, 0xe6e2d6, { rx: ax === 'z' ? Math.PI / 2 : 0, rz: ax === 'x' ? -Math.PI / 2 : 0, seg: 12, center: true, cast: false, grad: false });
      put(t, 0.13, 2.38, 0.03, 0.2, 0.01, 0x1f2023);
      put(t + 0.06, 0.13, 2.4, 0.15, 0.03, 0.01, 0x1f2023);
    } else if (r < 0.6) { // missing / broken tiles
      // Each tile gets its own depth (front 0.040/0.043/0.046): overlapping tiles, grout (0.035)
      // and the band (0.045) must never share a front face.
      for (let k = 0; k < 3; k++) put(t + deco.range(-0.8, 0.8), 0.025 + k * 0.003, deco.range(0.7, 2.3), 0.55, 0.55, 0.03, deco.pick([0x6a665e, 0x8a857b, 0x4b4943]));
    } else if (r < 0.7) { // graffiti tag smear
      put(t, 0.055, deco.range(0.7, 1.2), deco.range(1, 2), deco.range(0.3, 0.6), 0.01, deco.pick([0x8a3f6a, 0x3f6a8a, 0x5a8a3f, 0x2a2a2a])); // front 0.06, above band edges
    } else if (r < 0.78) { // water stain streak running down from the pipe
      put(t, 0.042, 0.6, deco.range(0.4, 0.9), 2.6, 0.01, 0x6f6b62); // front 0.047: between band and its edges
    }
  }
}

export default {
  id: 2,
  name: 'Subway',
  seed: 2202,
  layout: LAYOUT,
  // Look: cold damp teal underground, warm sodium lamps here and there, the thickest mist
  // in the game pooling on the floor and in the track beds (docs/visual-plan.md, stage 2).
  env: {
    background: 0x141a20,
    fogNear: 7,
    fogFar: 30,
    hemiSky: 0x7f9aa0,
    hemiGround: 0x1e2426,
    hemiIntensity: 1.05,
    sunColor: 0xb8d4dc,
    sunIntensity: 0.55,
    sunOffset: [-6, 22, 5], // high "ceiling" light: short shadows
    playerLight: { color: 0xffd8a8, intensity: 55, distance: 16, height: 5.5 },
    ground: 0x5f625e,
    groundTex: { kind: 'tile', tile: 8 },
    edgeColor: 0x8a867d,
    tint: [0.86, 1.0, 1.04], // cold teal grade
    grain: 0.25,
    glowSaturation: 0.8,
    heightFog: { density: 0.7, height: 1.2, scale: 0.09, start: 6 },
    mist: { count: 16, color: 0x6f8a92, opacity: 0.38, minSize: 8, maxSize: 16, minY: 0.1, maxY: 0.5, speed: 0.2, clear: 3.5 },
    dust: { count: 500, color: 0x8fa0a4, size: 0.06, top: 4, drift: 0.15 },
    paper: { count: 4, color: 0xbfc4c0, every: [6, 11] }, // a draught down the tunnel, now and then
    exitPool: { color: 0xffd2b8, radius: 4.5, intensity: 0.7 },
    vignette: { strength: 0.7, color: '4,8,12' },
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
    for (let i = 0; i < LAYOUT.rooms.length; i++) floorTiles(kit);
    for (let i = 0; i < LAYOUT.corridors.length; i++) kit.vary(TILE_DARK, 0.05); // keeps the random stream aligned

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
    cleaningCart(kit, S.x + 6.5, S.z + 7);
    cone(kit, S.x + 5.2, S.z + 8);
    cone(kit, S.x + 8, S.z + 5.8, true);

    // ---- T: ticket hall, a line of fare gates ----
    const Tk = R.T;
    kit.box(Tk.x - 5, 0, Tk.z + 7, 6, 2.8, 4, 0x8f9aa6, { solid: true }); // ticket office
    kit.box(Tk.x - 5, 1, Tk.z + 9.05, 4.6, 1.2, 0.05, PAL.glass, { cast: false });
    ticketOffice(kit, Tk.x - 5, Tk.z + 9);
    for (let z = Tk.z - Tk.d / 2 + 1; z < Tk.z + Tk.d / 2 - 1; z += 1.5) {
      if (Math.abs(z - 2) < 3.5 || Math.abs(z - Tk.z + 9) < 1.6) continue; // the two gaps in the line
      kit.box(Tk.x + 4, 0, z, 1.3, 1.0, 0.3, PAL.metalDark, { solid: true });
      fareGateTop(kit, Tk.x + 4, z);
    }
    for (let z = Tk.z - 10; z <= Tk.z + 10; z += 2.4) {
      if (kit.isFree(Tk.x - 7.6, z, 1, 1.6)) {
        kit.box(Tk.x - 7.6, 0, z, 0.9, 1.8, 1.4, 0x6c7f95, { solid: true });
        kit.box(Tk.x - 7.12, 1.0, z, 0.04, 0.5, 0.8, 0x9fb7c9, { glow: true, cast: false });
        ticketMachineFace(kit, Tk.x - 7.12, z);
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
    scatter(kit, R.M, 2, 1.4, (x, z) => {
      kit.cyl(x, 0, z, 0.6, 1, 0x6b5a46, { seg: 8, solid: true });
      for (const y of [0.15, 0.8]) kit.cyl(x, y, z, 0.62, 0.06, 0x4e4234, { seg: 8, cast: false, grad: false });
      kit.cyl(x, 1, z, 0.5, 0.02, 0x3b322a, { seg: 8, cast: false, grad: false });
    });
    if (kit.isFree(R.D.x, R.D.z - 2, 14, 3.4)) carriage(kit, R.D.x, R.D.z - 2, 13, 0xb5473f);

    // ---- E: escalator hall ----
    const E = R.E;
    kit.box(E.x - 4, 0, E.z - 3, 3, 1.1, 8, 0x8d8a84, { solid: true });
    kit.box(E.x - 4, 1.05, E.z - 3, 2.4, 0.06, 7.4, 0x1b1b1c, { cast: false, grad: false });
    escalatorDetail(kit, E.x - 4, E.z - 3);

    // ---- luggage dropped everywhere ----
    for (const room of LAYOUT.rooms) {
      scatter(kit, room, 2, 1.2, (x, z) => {
        const s = range(0.4, 0.7);
        const c = pick([0x3f6fa8, 0x9b4a3f, 0x2f3236, 0x8a5a8c]);
        const ry = range(0, 3);
        const lying = chance(0.5);
        kit.box(x, 0, z, s, s * 1.3, s * 0.5, c, { ry, rx: lying ? Math.PI / 2 : 0, solid: true });
        if (!lying) { // suitcase: handle on top, corner wheels
          const f = kit.frame(x, z, ry);
          f.box(0, s * 1.3, 0, s * 0.4, 0.06, 0.05, 0x1f2023, { cast: false, grad: false });
          f.box(0, s * 1.3 + 0.06, 0, s * 0.5, 0.04, 0.06, 0x1f2023, { cast: false, grad: false });
          f.box(0, s * 0.6, s * 0.26, s * 0.9, 0.03, 0.01, 0x1f2023, { cast: false, grad: false }); // zip line
        }
      }, { pad: 0.6 });
      if (chance(0.5)) scatter(kit, room, 1, 1, (x, z) => trashBin(kit, x, z, chance(0.4)));
    }

    decorate(kit, exits);

    return { spawn: { x: R.S.x, z: R.S.z }, exits };
  },
};

/** Detail pass (deco stream only): puddles, grime, cracked tiles, litter, moss in damp corners. */
function decorate(kit, exits) {
  const { deco } = kit;
  const nearExit = (x, z) => exits.some((e) => Math.hypot(e.x - x, e.z - z) < 4.5);
  for (let i = 0; i < 700; i++) {
    const x = deco.range(-58, 58);
    const z = deco.range(-58, 58);
    if (nearExit(x, z) || !kit.isFree(x, z, 0.6, 0.6, { reserves: false })) continue;
    const nearWall = !kit.isFree(x, z, 2.2, 2.2, { reserves: false });
    const r = deco.rand();
    if (nearWall && r < 0.35) stain(kit, x, z, deco.range(0.5, 1.1), GRIME);
    else if (nearWall && r < 0.45) weeds(kit, x, z, 0x55634a); // moss / damp growth
    else if (r < 0.55) puddle(kit, x, z, deco.range(0.5, 1.4));
    else if (r < 0.7) crack(kit, x, z, deco.range(1.5, 3.5), 0x2a2c2c);
    else if (r < 0.85) litter(kit, x, z, 0xc9c4b6);
    else stain(kit, x, z, deco.range(0.3, 0.7), 0x30332f);
  }
}
