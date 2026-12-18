// Stage 3: ลานหน้าโรงละคร (theater plaza), room-and-corridor layout. The biggest crowds.
// The theater stands in the middle-north with a room on three sides: the forecourt (front
// door), the side court (side door) and the back alley (back door), each reached by a
// different route. Courtyards (fountain square, café, concert lawn, market, garden,
// parking, ruined lot) are linked by 6 m lanes between shop rows.
// Exits: the 3 theater doors; only one is open each attempt.
//
//   NW lot ──── BA back alley ──────────── PK parking
//     │         [ THEATER ]── SC side court ─┤
//   CO concert ─ F forecourt ─────── CA café ┘
//     │  ╲(T)      │ boulevard         │
//   GA garden ── S fountain sq ──── MK market
//                  │
//                 DE (dead end)
import {
  PAL, bench, deadTree, chair, cafeTable, posterColumn, classicLamp, barricade, crates, dumpster,
  car, trashBin, building, rubble, truck, crack, stain, weeds, litter, puddle,
} from './props.js';
import { carveLayout, scatter } from './layout.js';

const STONE = 0xb9a789;
const STONE_DARK = 0x8f8068;
const PAVE_LINE = 0x7a746b;
const VELVET = 0x7a2230; // theater red (accent color 1)
const GOLD = 0xc9a24a; // marquee / brass (accent color 2)
const GOLD_LIT = 0xffd27a;

const TH = { x: -4, z: -30, w: 22, d: 18, h: 12 };
const L = 6; // lane width

/** Door on a theater face. face: 'front' (+z), 'side' (+x), 'back' (-z). Returns trigger. */
function theaterDoor(kit, face) {
  const hw = TH.w / 2;
  const hd = TH.d / 2;
  const frame = 0x4a3528;
  const panel = 0x2a1f1a;
  if (face === 'front') {
    const z = TH.z + hd;
    // frame front 0.34, in front of the plinth face (0.3): equal faces z-fought at the bottom
    kit.box(TH.x, 0, z + 0.17, 3.6, 4.2, 0.34, frame, { cast: false });
    kit.box(TH.x, 0, z + 0.32, 2.8, 3.6, 0.06, panel, { cast: false, grad: false });
    return { x: TH.x, z: z + 2.6 };
  }
  if (face === 'side') {
    const x = TH.x + hw;
    kit.box(x + 0.17, 0, TH.z, 0.34, 4.2, 3.6, frame, { cast: false }); // front 0.34, past the plinth (0.3)
    kit.box(x + 0.32, 0, TH.z, 0.06, 3.6, 2.8, panel, { cast: false, grad: false });
    kit.box(x + 1.1, 4.2, TH.z, 2.2, 0.2, 4, STONE_DARK, { rz: -0.15 });
    return { x: x + 1.8, z: TH.z };
  }
  // back door faces away from the camera: mark it with a canopy + lamp seen from above
  const z = TH.z - hd;
  kit.box(TH.x, 0, z - 0.15, 3.6, 4.2, 0.3, frame, { cast: false });
  kit.box(TH.x, 4.2, z - 1.2, 4, 0.2, 2.4, STONE_DARK, { rx: 0.15 });
  kit.box(TH.x, 4.0, z - 0.45, 0.5, 0.3, 0.3, PAL.lampGlow, { glow: true, cast: false });
  return { x: TH.x, z: z - 1.8 };
}

function theater(kit) {
  const { x, z, w, d, h } = TH;
  kit.box(x, 0, z, w + 0.6, 1, d + 0.6, STONE_DARK, { grad: false });
  kit.box(x, 1, z, w, h - 1, d, STONE, { solid: true });
  kit.box(x, h, z, w + 0.8, 0.5, d + 0.8, STONE_DARK, { grad: false });
  kit.box(x, h - 3, z, w + 0.4, 0.3, d + 0.4, STONE_DARK, { grad: false, cast: false });
  // fly tower + low dome on the roof
  kit.box(x - 2, h + 0.5, z - 4, 14, 6, 10, kit.vary(STONE, 0.05));
  kit.box(x - 2, h + 6.5, z - 4, 14.4, 0.4, 10.4, STONE_DARK, { grad: false });
  kit.cyl(x + 4, h + 0.5, z + 5, 4, 3, 0x8a9a96, { seg: 12, rt: 0.35 });
  // engaged columns on the visible +x face
  for (let pz = z - d / 2 + 2; pz <= z + d / 2 - 2; pz += 3) {
    if (Math.abs(pz - z) < 2.5) continue; // side door
    kit.box(x + w / 2 + 0.2, 1, pz, 0.4, h - 4, 0.9, kit.vary(STONE, 0.04));
  }
  // tall windows on +x face
  for (let pz = z - d / 2 + 3.5; pz <= z + d / 2 - 3.5; pz += 3) {
    if (Math.abs(pz - z) < 3) continue;
    kit.box(x + w / 2 + 0.05, 5.5, pz, 0.1, 3, 1.2, PAL.glassDark, { cast: false, grad: false });
  }

  // Portico on the front (+z): steps, columns, pediment.
  const fz = z + d / 2;
  kit.box(x, 0, fz + 1.6, 17, 0.15, 3.2, STONE_DARK, { cast: false, grad: false });
  kit.box(x, 0, fz + 1.0, 16, 0.3, 2, kit.vary(STONE, 0.03), { cast: false, grad: false });
  for (const lx of [-7.4, -5, -2.6, 2.6, 5, 7.4]) {
    kit.cyl(x + lx, 0.3, fz + 2.6, 0.45, 8.5, kit.vary(STONE, 0.03), { seg: 8 });
    kit.box(x + lx, 8.8, fz + 2.6, 1.1, 0.3, 1.1, STONE_DARK, { grad: false });
    kit.collide(x + lx, fz + 2.6, 0.9, 0.9);
  }
  kit.box(x, 9.1, fz + 1.8, 17, 1, 3.8, STONE_DARK);
  kit.box(x - 4.3, 10.6, fz + 1.8, 9.2, 0.6, 3.9, kit.vary(STONE, 0.04), { rz: 0.3, center: true });
  kit.box(x + 4.3, 10.6, fz + 1.8, 9.2, 0.6, 3.9, kit.vary(STONE, 0.04), { rz: -0.3, center: true });
  // dead marquee: dark board ringed with unlit bulbs
  kit.box(x, 5, fz + 0.3, 8, 1.6, 0.5, 0x2f2a28, { cast: false });
  for (let bx = -3.7; bx <= 3.7; bx += 0.5) {
    kit.box(x + bx, 6.55, fz + 0.58, 0.14, 0.14, 0.06, 0xd8cfb8, { cast: false, grad: false });
    kit.box(x + bx, 5.0, fz + 0.58, 0.14, 0.14, 0.06, 0xd8cfb8, { cast: false, grad: false });
  }
  for (let i = 0; i < 6; i++) kit.box(x - 2.8 + i * 1.1, 5.45, fz + 0.58, 0.7, 0.7, 0.05, 0x5b6670, { cast: false, grad: false });
  // poster frames either side of the door
  for (const lx of [-5.8, 5.8]) {
    kit.box(x + lx, 1.4, fz + 0.08, 2, 2.8, 0.12, 0x3a2e26, { cast: false });
    kit.box(x + lx, 1.6, fz + 0.16, 1.6, 2.4, 0.03, kit.pick([0x9a6b5a, 0x6c7f95, 0xb59a62]), { cast: false, grad: false });
  }
  theaterDetail(kit, fz);
}

/**
 * Theater dressing (deco stream + constants only, nothing solid).
 * Front face depth slots (z - fz): wall 0, banners 0.06, poster frame 0.14, poster 0.175,
 * plinth 0.3, door frame 0.34, door panel 0.35, transom 0.365, door seam/handles 0.37, marquee 0.55, bulbs 0.61.
 */
function theaterDetail(kit, fz) {
  const { x, z, w, d, h } = TH;
  const { deco } = kit;
  const dd = { cast: false, grad: false };
  // Marquee: about half the bulbs still burn gold (the one bright thing on the plaza: it must
  // read "theater" at a glance), the letter panels glow cream like a show is still on.
  let n = 0;
  for (let bx = -3.7; bx <= 3.7; bx += 0.5) {
    for (const by of [6.55, 5.0]) {
      if (!deco.chance(0.55)) continue;
      // 1 cm wider than the dead bulb it covers (same size would z-fight)
      kit.box(x + bx, by - 0.03, fz + 0.6, 0.2, 0.2, 0.04, GOLD_LIT, { ...dd, glow: true }); // bigger than the dead bulb so it reads from the camera
      if (n++ % 4 === 0) kit.pool(x + bx, fz + 2.4, 2.6, 0xffc27a, 0.45, deco.chance(0.3) ? 1 : 0);
    }
  }
  for (let i = 0; i < 6; i++) {
    if (deco.chance(0.25)) continue; // a couple of letters missing
    kit.box(x - 2.8 + i * 1.1, 5.47, fz + 0.6, 0.6, 0.6, 0.02, 0xf3e2c0, { ...dd, glow: true });
    kit.box(x - 2.8 + i * 1.1, 5.62, fz + 0.62, 0.36, 0.3, 0.01, VELVET, dd); // the letter itself
  }
  kit.pool(x, fz + 3.5, 5, 0xffc890, 0.5, 0);
  // Vertical blade sign at the front-right corner, sticking out toward the plaza; its +x face
  // carries gold letter tiles ringed with bulbs. Seen from the whole forecourt.
  const bx0 = x + w / 2 - 1.2;
  const bz0 = fz + 1.1;
  kit.box(bx0, 3.6, bz0, 0.5, 7.2, 1.8, VELVET);
  kit.box(bx0, 10.8, bz0, 0.7, 0.4, 2.0, GOLD, dd); // crown
  kit.box(bx0, 3.4, bz0, 0.7, 0.2, 2.0, GOLD, dd);
  for (let i = 0; i < 6; i++) kit.box(bx0 + 0.27, 4.0 + i * 1.1, bz0, 0.03, 0.8, 1.1, GOLD, { ...dd, glow: deco.chance(0.7) });
  for (let t = 3.8; t < 10.7; t += 0.45) {
    for (const oz of [-0.82, 0.82]) {
      const on = deco.chance(0.5);
      kit.box(bx0 + 0.27, t, bz0 + oz, 0.04, 0.12, 0.12, on ? GOLD_LIT : 0xd8cfb8, { ...dd, glow: on });
    }
  }
  kit.box(bx0 - 0.5, 9.5, bz0, 0.6, 0.15, 0.15, PAL.metalDark, dd); // bracket to the wall
  kit.pool(bx0 + 1.5, bz0 + 1, 3.5, 0xffb878, 0.45, 1);
  // Name board on the entablature face (front fz + 3.7): gold letters on velvet.
  kit.box(x, 9.25, fz + 3.71, 9, 0.7, 0.02, VELVET, dd);
  for (let i = 0; i < 9; i++) kit.box(x - 3.6 + i * 0.9, 9.35, fz + 3.725, 0.5, 0.5, 0.01, GOLD, dd);
  // Lit poster boxes either side of the door (frame front 0.14, poster 0.175): a lamp strip on top.
  for (const lx of [-5.8, 5.8]) kit.box(x + lx, 4.25, fz + 0.2, 2.1, 0.08, 0.2, GOLD_LIT, { ...dd, glow: true });
  kit.box(x, 6.75, fz + 0.3, 8.3, 0.12, 0.56, GOLD, dd); // brass trim on the marquee
  kit.box(x, 4.88, fz + 0.3, 8.3, 0.12, 0.56, GOLD, dd);
  // Velvet banners hanging on the front wall, outside the portico.
  for (const lx of [-8.6, 8.6]) { // clear of the blade sign at lx 9.8
    kit.box(x + lx, 2.2, fz + 0.04, 1.2, 6, 0.04, VELVET, dd);
    kit.box(x + lx, 8.2, fz + 0.04, 1.4, 0.2, 0.08, GOLD, dd);
    kit.box(x + lx, 2.0, fz + 0.045, 1.2, 0.2, 0.03, GOLD, dd); // fringe
  }
  // Front door: transom window, center seam, brass handles.
  kit.box(x, 3.62, fz + 0.355, 2.8, 0.5, 0.02, 0x3a3540, dd); // transom, in front of the frame (0.34)
  kit.box(x, 0, fz + 0.37, 0.04, 3.6, 0.02, 0x15100d, dd);
  for (const hx of [-0.2, 0.2]) kit.box(x + hx, 1.3, fz + 0.38, 0.05, 0.4, 0.04, GOLD, dd);
  // Column bases on the portico step (top 0.3) and a mask emblem on the entablature face.
  for (const lx of [-7.4, -5, -2.6, 2.6, 5, 7.4]) kit.box(x + lx, 0.15, fz + 2.6, 1.05, 0.33, 1.05, STONE_DARK, dd); // on the lower step (top 0.15)
  kit.cyl(x, 10.4, fz + 1.8, 0.5, 0.06, GOLD, { ...dd, seg: 12 }); // gilt boss on the roof ridge
  kit.box(x, 10.13, fz + 1.8, 17.1, 0.06, 3.9, GOLD, dd); // gilt line under the roof slopes
  // Red carpet: up the steps (step tops 0.15 / 0.3) and a worn runner onto the forecourt.
  kit.box(x, 0.3, fz + 1.0, 2.2, 0.012, 2, VELVET, dd);
  kit.box(x, 0.15, fz + 2.6, 2.2, 0.012, 1.2, VELVET, dd);
  kit.flat(x, fz + 5.5, 2.2, 4.4, shade(VELVET, 0.9), { layer: 2 });
  for (let i = 0; i < 3; i++) kit.flat(x + deco.range(-0.8, 0.8), fz + deco.range(4, 7.5), deco.range(0.3, 0.7), deco.range(0.2, 0.5), 0x9a8f80, { layer: 3 });
  // Velvet rope queue: two rows of brass posts (base disc, pole, ball top) joined by sagging
  // velvet ropes. All posts stand: knocked-over posts read as stray sticks from the iso camera.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const px = x + side * 3.2;
      const pz = fz + 4 + k * 1.6;
      kit.cyl(px, 0, pz, 0.17, 0.05, GOLD, { ...dd, seg: 10 });
      kit.cyl(px, 0.05, pz, 0.035, 0.85, GOLD, { ...dd, seg: 6 });
      kit.cyl(px, 0.9, pz, 0.07, 0.1, GOLD, { ...dd, seg: 8 });
      if (k < 3) { // rope: two halves dipping to the middle of the span
        for (const s of [-1, 1]) {
          kit.box(px, 0.78 - 0.04, pz + 0.8 + s * 0.4, 0.05, 0.06, 0.82, VELVET, { ...dd, rx: -s * 0.12 }); // +rx tips the +z end down
        }
      }
    }
  }
  // Side (+x) face: velvet banners between the columns, lamp over the side door canopy.
  const sx = x + w / 2;
  // banners in the gaps between engaged columns, below the tall windows (y 5.5+)
  for (const pz of [z - 5.5, z + 3.2]) {
    kit.box(sx + 0.04, 1.2, pz, 0.04, 3.6, 1.1, VELVET, dd);
    kit.box(sx + 0.06, 4.8, pz, 0.08, 0.16, 1.3, GOLD, dd);
  }
  kit.box(sx + 0.5, 3.9, z, 0.25, 0.2, 0.5, GOLD_LIT, { ...dd, glow: true });
  // Roof: dark skylight frames, seen from above.
  for (const ox of [-7, -3]) kit.box(x + ox, h + 0.5, z + 6, 3, 0.06, 2, PAL.glassDark, dd); // clear of fly tower and dome
  // Lit high windows on +x (warm, theater still "awake" inside): a couple only.
  for (let pz = z - d / 2 + 3.5; pz <= z + d / 2 - 3.5; pz += 3) {
    if (Math.abs(pz - z) < 3 || !deco.chance(0.35)) continue;
    kit.box(sx + 0.11, 5.7, pz, 0.01, 2.6, 1.0, 0xe9a86e, { ...dd, glow: true });
  }
}

/** Scale a hex color's brightness (no randomness). */
function shade(hex, f) {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
}

function fountain(kit, x, z) {
  kit.cyl(x, 0, z, 4.6, 0.7, 0xa8a196, { seg: 16 });
  kit.cyl(x, 0.02, z, 4.1, 0.72, 0x3d4650, { seg: 16, grad: false, cast: false }); // still, silent water
  kit.cyl(x, 0, z, 0.8, 1.7, 0xa8a196, { seg: 8 });
  kit.cyl(x, 1.7, z, 1.7, 0.35, 0xa8a196, { seg: 12, rt: 1.25 });
  // statue of a street musician holding up a guitar
  kit.cyl(x, 2.05, z, 0.35, 1.3, 0x7b8a86, { seg: 6, rt: 0.8 });
  kit.box(x, 3.35, z, 0.45, 0.45, 0.45, 0x7b8a86);
  kit.box(x + 0.35, 2.6, z + 0.25, 0.25, 1.1, 0.12, 0x7b8a86, { rz: -0.6, ry: 0.5 });
  kit.flat(x, z, 18, 18, 0x9d978c, { layer: 1 });
  kit.collide(x, z, 9.2, 5.6);
  kit.collide(x, z, 5.6, 9.2);
  // Detail (deco stream): darker paving ring, damp ring, coins + petals on the
  // still water (water top 0.74), statue plinth plaque.
  const { deco } = kit;
  const dd = { cast: false, grad: false };
  kit.cyl(x, kit.decalY(), z, 6, 0.02, STONE_DARK, { ...dd, seg: 16 }); // stone ring around the basin
  kit.cyl(x, kit.decalY(), z, 5.2, 0.02, 0x6f6a63, { ...dd, seg: 16 }); // damp splash ring
  kit.cyl(x - 1.2, 0.745, z + 1.4, 1.4, 0.01, 0x56626c, { ...dd, seg: 10 }); // pale sheen
  for (let i = 0; i < 14; i++) {
    const a = deco.range(0, Math.PI * 2);
    const r = deco.range(1.2, 3.8);
    const coin = i < 6;
    kit.box(x + Math.sin(a) * r, 0.741 + i * 0.0015, z + Math.cos(a) * r, coin ? 0.07 : 0.1, 0.005, coin ? 0.07 : 0.06,
      coin ? GOLD : deco.pick([0xd9a0a6, 0xb85a6a, 0xe6d2c8]), { ...dd, ry: deco.range(0, 3) });
  }
  kit.box(x, 1.0, z + 0.83, 0.5, 0.3, 0.02, GOLD, dd); // plaque on the plinth (+z), above the water line
}

/** Small outdoor concert stage facing +x, with rows of chairs. */
function concertArea(kit, sx, sz) {
  kit.box(sx, 0, sz, 7, 1, 12, 0x6b5848, { solid: true });
  kit.box(sx - 3.3, 1, sz, 0.4, 4, 12, 0x5a4a3e, { solid: true });
  for (const pz of [-5.8, 5.8]) kit.box(sx + 3.2, 1, sz + pz, 0.25, 3.8, 0.25, PAL.metalDark);
  kit.box(sx, 4.8, sz, 7.6, 0.3, 12.6, 0x5a4a3e, { rz: -0.08 });
  // a speaker stack that will never play again
  kit.box(sx + 2.4, 1, sz - 4.8, 1, 1.6, 1, 0x2a2b2e);
  kit.box(sx + 2.4, 1, sz + 4.8, 1, 1.6, 1, 0x2a2b2e);
  concertDetail(kit, sx, sz);
  // rows: chairs face -x toward the stage; an aisle down the middle
  const colors = [0x8a3f3a, 0x3f5f8a];
  for (let row = 0; row < 7; row++) {
    const rx = sx + 7 + row * 2;
    for (let cz = sz - 7.5; cz <= sz + 7.5; cz += 0.75) {
      if (Math.abs(cz - sz) < 1.1) continue;
      const fallen = kit.chance(0.35);
      if (!kit.isFree(rx, cz, 0.6, 0.6, { colliders: false })) continue;
      chair(kit, rx + (fallen ? kit.range(-0.4, 0.4) : 0), cz, -Math.PI / 2 + (fallen ? kit.range(-1.5, 1.5) : 0), fallen, colors[row % 2]);
    }
  }
}

/** Concert stage dressing (deco stream, nothing solid). Stage front face is x = sx + 3.5. */
function concertDetail(kit, sx, sz) {
  const { deco } = kit;
  const dd = { cast: false, grad: false };
  // pleated velvet skirt: alternating depth (3.52 / 3.54) reads as folds
  for (let t = -5.7; t < 5.8; t += 0.6) kit.box(sx + 3.52 + (Math.round(t / 0.6) % 2 ? 0.02 : 0), 0.05, sz + t + 0.3, 0.02, 0.9, 0.6, shade(VELVET, Math.round(t / 0.6) % 2 ? 0.8 : 1), dd);
  kit.box(sx, 1, sz, 6.8, 0.012, 11.8, 0x4a3a30, dd); // worn stage deck
  for (const pz of [-4.8, 4.8]) {
    kit.box(sx + 2.91, 1.15, sz + pz, 0.02, 1.3, 0.8, 0x3a3b3e, dd); // speaker grille
    kit.cyl(sx + 2.93, 1.55, sz + pz, 0.26, 0.02, 0x1a1b1d, { ...dd, rz: -Math.PI / 2, seg: 8, center: true });
  }
  // truss under the roof, lamps hanging from it; one still on, aimed at an empty mic stand
  kit.box(sx + 2.6, 4.4, sz, 0.2, 0.2, 12, PAL.metalDark, dd);
  for (let t = -4.5; t <= 4.5; t += 1.8) kit.cyl(sx + 2.6, 4.05, sz + t, 0.14, 0.35, 0x2a2b2e, { ...dd, seg: 6, rt: 1.3 });
  const on = Math.floor(deco.rand() * 6);
  kit.cyl(sx + 2.6, 4.0, sz - 4.5 + on * 1.8, 0.16, 0.04, GOLD_LIT, { ...dd, seg: 6, glow: true });
  kit.pool(sx + 1.5, sz - 4.5 + on * 1.8, 2.4, 0xffd8a0, 0.5, 1);
  kit.cyl(sx + 1.5, 1.01, sz - 4.5 + on * 1.8, 0.02, 1.5, PAL.metalDark, { ...dd, seg: 4 });
  kit.cyl(sx + 1.5, 1.01, sz - 4.5 + on * 1.8, 0.18, 0.03, PAL.metalDark, { ...dd, seg: 6 });
  // set list and sheet music blown off the stage
  for (let i = 0; i < 6; i++) kit.flat(sx + deco.range(4, 12), sz + deco.range(-6, 6), 0.22, 0.3, 0xe6e0d2, { layer: 5, ry: deco.range(0, 3) });
}

function neonSign(kit, x, y, z, face) {
  // dark frame with mostly dead tubes; face +z or +x (visible faces). A tube may still glow
  // (deco stream), pink or gold, with a faint pool on the lane below.
  const tube = 0x5b6670;
  const { deco } = kit;
  const glowC = deco.pick([0xe86a9a, GOLD_LIT, 0xd86ad8]);
  const litTube = deco.chance(0.45) ? Math.floor(deco.rand() * 4) : -1;
  const o = (i) => (i === litTube ? [glowC, { cast: false, grad: false, glow: true }] : [tube, { cast: false, grad: false }]);
  if (face === 'z') {
    kit.box(x, y, z + 0.1, 5, 1.6, 0.2, 0x26282c, { cast: false });
    for (let i = 0; i < 4; i++) kit.box(x - 1.8 + i * 1.2, y + 0.3, z + 0.24, 0.8, 1, 0.06, ...o(i));
    if (litTube >= 0) kit.pool(x - 1.8 + litTube * 1.2, z + 2.2, 2.6, glowC, 0.35, deco.chance(0.5) ? 1 : 0);
  } else {
    kit.box(x + 0.1, y, z, 0.2, 1.6, 5, 0x26282c, { cast: false });
    for (let i = 0; i < 4; i++) kit.box(x + 0.24, y + 0.3, z - 1.8 + i * 1.2, 0.06, 1, 0.8, ...o(i));
    if (litTube >= 0) kit.pool(x + 2.2, z - 1.8 + litTube * 1.2, 2.6, glowC, 0.35, deco.chance(0.5) ? 1 : 0);
  }
}


export const LAYOUT = {
  rooms: [
    { id: 'S', x: 2, z: 32, w: 26, d: 22 },
    { id: 'TH', x: TH.x, z: TH.z, w: TH.w, d: TH.d, building: true },
    { id: 'F', x: -4, z: -13, w: 30, d: 16 },
    { id: 'SC', x: 17, z: -30, w: 20, d: 18 },
    { id: 'BA', x: -4, z: -45, w: 34, d: 12 },
    { id: 'CA', x: 36, z: 4, w: 22, d: 20 },
    { id: 'CO', x: -38, z: 6, w: 24, d: 26 },
    { id: 'MK', x: 40, z: 40, w: 18, d: 16 },
    { id: 'GA', x: -40, z: 42, w: 20, d: 16 },
    { id: 'PK', x: 40, z: -40, w: 16, d: 18 },
    { id: 'NW', x: -42, z: -36, w: 16, d: 18 },
    { id: 'DE', x: 8, z: 54, w: 10, d: 8 },
  ],
  corridors: [
    [-2, 21, -2, -5, L], // boulevard S - F
    [-26, -6, -19, -6, L], // F - CO
    [11, -4, 25, -4, L], // F - CA
    [15, 26, 36, 26, L], // S - CA (L-shape, part 1)
    [36, 26, 36, 14, L], // S - CA (part 2)
    [-30, 40, -11, 40, L], // S - GA
    [-40, 19, -40, 34, L], // CO - GA
    [15, 38, 31, 38, L], // S - MK
    [42, 14, 42, 32, L], // CA - MK
    [40, -31, 40, -6, L], // CA - PK
    [27, -34, 32, -34, L], // SC - PK
    [26, -21, 26, -6, L], // SC - CA
    [-34, -45, -21, -45, L], // BA - NW
    [-42, -27, -42, -7, L], // NW - CO
    [13, -46, 32, -46, L], // BA - PK
    [8, 43, 8, 50, 5], // S - DE dead end
    [-26, 10, -5, 10, 5], // T-junction off the boulevard into the concert lawn
  ],
};

function shopFiller(kit, r) {
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const x = (r.minX + r.maxX) / 2;
  const z = (r.minZ + r.maxZ) / 2;
  if (w < 3 || d < 3) {
    kit.box(x, 0, z, w, 1.3, d, kit.vary(0x5f6b52, 0.08), { solid: true }); // hedge
    return;
  }
  const h = r.depth <= 0 ? kit.range(4, 7) : r.depth < 5 ? kit.range(7, 11) : kit.range(9, 14);
  building(kit, x, z, w, d, h, kit.pick(PAL.buildings), { awning: r.depth <= 0 && kit.chance(0.6), billboard: false });
  if (r.depth <= 0 && h > 5) {
    if (r.edge.pz && w >= 6) neonSign(kit, x, h - 2.2, r.maxZ, 'z');
    else if (r.edge.px && d >= 6) neonSign(kit, r.maxX, h - 2.2, z, 'x');
  }
}

export default {
  id: 3,
  name: 'Plaza',
  seed: 3303,
  layout: LAYOUT,
  // Look: back under the sky at an eerie, beautiful dusk just before the boss
  // (docs/visual-plan.md, stage 3). Muted purple-pink, sun almost on the horizon (longest
  // shadows in the game), accents: theater velvet red + marquee gold.
  env: {
    background: 0x7a6a7e,
    fogNear: 12,
    fogFar: 44,
    hemiSky: 0xe6d2e6,
    hemiGround: 0x4a3f4e,
    hemiIntensity: 2.1,
    sunColor: 0xff9f86,
    sunIntensity: 2.1,
    sunOffset: [-16, 11, 10], // low sun from the -x/-z side: long shadows toward the camera
    playerLight: 0,
    ground: 0x8c867c,
    groundTex: { kind: 'paving', tile: 8 },
    edgeColor: 0x6a5f68,
    saturation: 0.5, // more color than stages 1-2: near the boss, the world starts to come back
    tint: [1.04, 0.93, 1.05], // purple-pink grade
    grain: 0.2,
    glowSaturation: 0.85,
    heightFog: { density: 0.45, height: 1.4, scale: 0.08, start: 8 },
    clouds: { scale: 0.065, speed: 1.2, strength: 0.5 }, // cloud shadows over the open plaza
    paper: { count: 5, color: 0xe6d6d2 }, // torn programmes and petals
    mist: { count: 10, color: 0xd8bcd0, opacity: 0.38, minSize: 9, maxSize: 18, minY: 0.15, maxY: 0.55, speed: 0.3, clear: 4 },
    dust: { count: 900, color: 0xe8cfc8, size: 0.08, top: 6, drift: 0.45 }, // petals / paper bits
    exitPool: { color: 0xff3a2a, radius: 4.5, intensity: 0.55 }, // warm red light out of the open door
    vignette: { strength: 0.55, color: '30,14,32' },
  },

  build(kit) {
    const { range, chance, pick } = kit;
    Object.assign(kit.look, {
      tailLights: 0.06,
      openDoors: 0.12,
      litWindows: 0.07,
      windowColor: 0xe9a86e,
      lampsOn: 0.55,
      lampFlicker: 0.4,
      lampColor: GOLD_LIT,
      lampPool: 0xffb878,
    });
    const R = Object.fromEntries(LAYOUT.rooms.map((r) => [r.id, r]));
    const spawn = { x: -2, z: 31 };

    kit.reserve(spawn.x, spawn.z, 12, 12);
    // door approaches stay clear
    kit.reserve(TH.x, TH.z + TH.d / 2 + 4, 5, 6);
    kit.reserve(TH.x + TH.w / 2 + 3, TH.z, 6, 6);
    kit.reserve(TH.x, TH.z - TH.d / 2 - 3, 6, 5);

    carveLayout(kit, LAYOUT, (r) => shopFiller(kit, r));

    // ---- paving: the herringbone is in the ground texture; each court gets a border of
    // darker kerb stones so the rooms read as squares (flats use no layout rng) ----
    for (const room of LAYOUT.rooms) {
      if (room.building) continue;
      const hw = room.w / 2 - 0.4;
      const hd = room.d / 2 - 0.4;
      kit.flat(room.x, room.z + hd, room.w - 0.8, 0.5, STONE_DARK, { layer: 0 });
      kit.flat(room.x, room.z - hd, room.w - 0.8, 0.5, STONE_DARK, { layer: 0 });
      kit.flat(room.x + hw, room.z, 0.5, room.d - 1.8, STONE_DARK, { layer: 0 });
      kit.flat(room.x - hw, room.z, 0.5, room.d - 1.8, STONE_DARK, { layer: 0 });
      kit.flat(room.x, room.z + hd - 0.4, room.w - 1.6, 0.06, PAVE_LINE, { layer: 1 });
    }

    // The whole theater (doors and dressing included) fades as one when it hides the kid,
    // e.g. walking the back alley behind it.
    kit.beginGroup();
    theater(kit);
    const exits = [theaterDoor(kit, 'front'), theaterDoor(kit, 'side'), theaterDoor(kit, 'back')];
    kit.endGroup();

    // ---- S: fountain square (spawn) ----
    fountain(kit, R.S.x + 7.5, R.S.z + 2);
    for (const [dx, dz] of [[-10, -8], [-10, 8], [11, -8]]) classicLamp(kit, R.S.x + dx, R.S.z + dz, chance(0.2));
    bench(kit, R.S.x - 11, R.S.z, Math.PI / 2);
    scatter(kit, R.S, 2, 2.2, (x, z) => posterColumn(kit, x, z));

    // ---- F: forecourt (front door) ----
    const F = R.F;
    kit.beginGroup(); // ticket booth
    kit.box(F.x + 10, 0, F.z + 2, 2.4, 2.6, 2.4, 0x6c7f95, { solid: true });
    kit.box(F.x + 10, 2.6, F.z + 2, 3, 0.3, 3, 0x9b4a3f, { grad: false });
    kit.box(F.x + 10, 1.1, F.z + 3.22, 1.6, 0.9, 0.04, PAL.glass, { cast: false });
    kit.endGroup();
    for (let i = 0; i < 5; i++) {
      const x = F.x - 12 + i * 2.3;
      if (kit.isFree(x, F.z + 1, 2.2, 0.6)) barricade(kit, x, F.z + 1, 0, chance(0.4));
    }
    scatter(kit, F, 2, 2.2, (x, z) => posterColumn(kit, x, z));

    // ---- SC: side court (side door) ----
    dumpster(kit, R.SC.x + 7, R.SC.z - 6, 0);
    scatter(kit, R.SC, 2, 2.2, (x, z) => crates(kit, x, z));
    car(kit, R.SC.x + 5, R.SC.z + 4, 0.2, pick(PAL.cars), 'van');

    // ---- BA: back alley (back door) ----
    for (const dx of [-14, 9]) dumpster(kit, R.BA.x + dx, R.BA.z - 3.5, Math.PI / 2);
    scatter(kit, R.BA, 3, 2.2, (x, z) => crates(kit, x, z), { inset: 1.5 });
    trashBin(kit, R.BA.x - 9, R.BA.z - 4, true);

    // ---- CA: café terrace ----
    const CA = R.CA;
    for (let gx = 0; gx < 4; gx++) {
      for (let gz = 0; gz < 3; gz++) {
        const x = CA.x - 7.5 + gx * 5 + range(-0.5, 0.5);
        const z = CA.z - 5 + gz * 5 + range(-0.5, 0.5);
        if (!kit.isFree(x, z, 3, 3)) continue;
        cafeTable(kit, x, z, chance(0.4) ? 'up' : chance(0.5) ? 'fallen' : 'none');
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + range(-0.3, 0.3);
          const fallen = chance(0.5);
          chair(kit, x + Math.sin(a) * 1.1, z + Math.cos(a) * 1.1, a + Math.PI + (fallen ? range(-1, 1) : 0), fallen, 0x6b6f5a);
        }
      }
    }

    // ---- CO: concert lawn (stage + rows of chairs) ----
    kit.beginGroup(); // stage roof + speaker stacks
    concertArea(kit, R.CO.x - 8, R.CO.z);
    kit.endGroup();

    // ---- MK: market ----
    scatter(kit, R.MK, 5, 3.4, (x, z) => {
      kit.beginGroup(); // stall awning
      const c = pick([0x9b4a3f, 0x3f6a8a, 0x5f7f5a, 0xb08a3a]);
      kit.box(x, 0, z, 2.6, 0.9, 1.4, PAL.wood, { solid: true });
      for (const [dx, dz] of [[-1.2, -0.6], [1.2, -0.6], [-1.2, 0.6], [1.2, 0.6]]) kit.box(x + dx, 0.9, z + dz, 0.08, 1.4, 0.08, PAL.metalDark, { cast: false });
      kit.box(x, 2.3, z, 3, 0.12, 1.9, c, { rx: chance(0.3) ? 0.4 : 0.08 });
      kit.endGroup();
    });
    truck(kit, R.MK.x + 4, R.MK.z + 3, Math.PI / 2 + 0.2, 0xd2a634); // food truck

    // ---- GA: dead garden ----
    kit.flat(R.GA.x, R.GA.z, R.GA.w - 1, R.GA.d - 1, 0x6f7a5e, { layer: 1 });
    scatter(kit, R.GA, 6, 2.4, (x, z) => deadTree(kit, x, z), { pad: 1.2 });
    scatter(kit, R.GA, 2, 2.6, (x, z) => bench(kit, x, z, chance(0.5) ? 0 : Math.PI / 2));

    // ---- PK: parking ----
    for (let x = R.PK.x - 5.6; x <= R.PK.x + 5.6; x += 2.8) {
      for (const z of [R.PK.z - 4.5, R.PK.z + 4.5]) {
        kit.flat(x - 1.4, z, 0.1, 5, PAL.paintWhite, { layer: 2 });
        if (chance(0.6) && kit.isFree(x, z, 2.2, 4.6)) car(kit, x, z, chance(0.5) ? 0 : Math.PI, pick(PAL.cars));
      }
    }

    // ---- NW: ruined lot / DE: dead-end nook ----
    scatter(kit, R.NW, 4, 2.4, (x, z) => rubble(kit, x, z, range(1.2, 2.2)));
    classicLamp(kit, R.NW.x + 3, R.NW.z + 2, true);
    scatter(kit, R.DE, 2, 2, (x, z) => crates(kit, x, z), { inset: 1.2 });

    // ---- lanes: lamps + toppled barricades ----
    for (const c of LAYOUT.corridors) {
      const mx = (c[0] + c[2]) / 2;
      const mz = (c[1] + c[3]) / 2;
      if (chance(0.5) && kit.isFree(mx, mz, 2.2, 2.2, { reserves: false })) barricade(kit, mx, mz, c[1] === c[3] ? Math.PI / 2 : 0, true);
    }
    for (const room of LAYOUT.rooms) {
      if (room.building) continue;
      if (chance(0.6)) scatter(kit, room, 1, 1.2, (x, z) => trashBin(kit, x, z, chance(0.5)));
    }

    decorate(kit, exits);
    return { spawn, exits };
  },
};

/** Lane string lights + ground decals. Deco stream only, after all layout calls. */
function decorate(kit, exits) {
  const { deco } = kit;
  const dd = { cast: false, grad: false };
  // Festival string lights across the lanes (from the last show night); a few bulbs still on.
  for (const c of LAYOUT.corridors) {
    const horiz = c[1] === c[3];
    const len = Math.hypot(c[2] - c[0], c[3] - c[1]);
    const w = c[4];
    for (let t = 3; t < len - 2; t += deco.range(7, 11)) {
      const px = horiz ? Math.min(c[0], c[2]) + t : c[0];
      const pz = horiz ? c[1] : Math.min(c[1], c[3]) + t;
      const y = deco.range(4.2, 5);
      const sag = 0.25;
      // wire: two halves dipping to the middle
      for (const s of [-1, 1]) {
        const ox = horiz ? 0 : s * w / 4;
        const oz = horiz ? s * w / 4 : 0;
        kit.box(px + ox, y - sag / 2, pz + oz, horiz ? 0.02 : w / 2, 0.02, horiz ? w / 2 : 0.02, 0x2a2b2e,
          { ...dd, rx: horiz ? s * 0.08 : 0, rz: horiz ? 0 : -s * 0.08 });
      }
      let litAny = false;
      for (let k = 1; k < 8; k++) {
        const u = (k / 8 - 0.5) * w;
        const by = y - sag * (1 - Math.abs(u) / (w / 2)) - 0.12;
        const on = deco.chance(0.18);
        litAny ||= on;
        kit.box(px + (horiz ? 0 : u), by, pz + (horiz ? u : 0), 0.09, 0.12, 0.09,
          on ? deco.pick([GOLD_LIT, 0xff9a8a, 0xffe0b0]) : deco.pick([0x8a7f74, 0x6a6f74, 0x7a5f5a]), { ...dd, glow: on });
      }
      if (litAny) kit.pool(px, pz, 2.4, 0xffc89a, 0.3, deco.chance(0.4) ? 1 : 0);
    }
  }

  // Ground: leaflets and torn posters, dried petals, cracks with weeds, damp stains.
  const nearExit = (x, z) => exits.some((e) => Math.hypot(e.x - x, e.z - z) < 4);
  const posters = [0xd8cfb8, 0xc9a24a, 0x8a2a33, 0xe6e0d2, 0x6a3f5a];
  const petals = [0xd9a0a6, 0xb85a6a, 0xe6d2c8, 0x9a3a4a];
  for (let i = 0; i < 1000; i++) {
    const x = deco.range(-58, 58);
    const z = deco.range(-58, 58);
    if (nearExit(x, z) || !kit.isFree(x, z, 0.6, 0.6, { reserves: false })) continue;
    const nearEdge = !kit.isFree(x, z, 2.4, 2.4, { reserves: false });
    const r = deco.rand();
    if (r < 0.22) litter(kit, x, z, deco.pick(posters));
    else if (r < 0.42) {
      for (let k = 0; k < 6; k++) {
        kit.flat(x + deco.range(-0.7, 0.7), z + deco.range(-0.7, 0.7), deco.range(0.06, 0.1), deco.range(0.05, 0.08),
          deco.pick(petals), { layer: 5, ry: deco.range(0, 3) });
      }
    } else if (r < 0.52) crack(kit, x, z, deco.range(1.5, 3.5), 0x4a4440);
    else if (r < 0.66 && nearEdge) weeds(kit, x, z, 0x7a7452);
    else if (r < 0.76) stain(kit, x, z, deco.range(0.4, 0.9), 0x4a4248);
    else if (r < 0.8) puddle(kit, x, z, deco.range(0.5, 1));
  }
}
