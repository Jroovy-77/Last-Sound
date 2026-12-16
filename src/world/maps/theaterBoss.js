// Boss zone: ในโรงละคร (inside the theater). Entered through the open door of stage 3.
// The Sound Swallower (design-doc "บอส: ผู้กลืนเสียง") stands on the stage; the kid fights
// from the orchestra floor in front of it. No boss model yet: the map only reserves the spot
// (map.boss) and lights it, so the boss code can drop in later without touching the map.
//
// Camera looks from +x/+z, so the stage is at the back (-z), the opera boxes on the far-left
// wall (-x, its +x face is the one we see), and the seats near the camera (+z) stay low.
//
//   z -20 ┌──────────── backdrop curtain ────────────┐
//         │ ▓  [        STAGE  (boss spot)        ]  ▓ │  proscenium towers ▓
//   z  -9 │ boxes  ─── footlights / velvet skirt ───   │
//         │ tier                                        │
//         │          ARENA (orchestra floor)   (chandelier)
//   z   8 │  seats seats seats  ║aisle║  seats seats    │
//   z  20 └──────────────── (low wall, camera side) ───┘
import { PAL, chair } from './props.js';

const VELVET = 0x8a1f2e;
const VELVET_DARK = 0x5e1420;
const GOLD = 0xd4a43a;
const GOLD_LIT = 0xffd27a;
const WOOD = 0x6a4a36;
const WALL = 0x5e3e4a;

const STAGE = { minX: -13, maxX: 13, minZ: -19.5, maxZ: -9, h: 1.2 };
const BOSS = { x: 0, z: -14.5 };
const ARENA = { minX: -15, maxX: 15, minZ: -8.5, maxZ: 7.5 };

/** Scale a hex color's brightness (no randomness). */
function shade(hex, f) {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
}

/** Pleated curtain on a face. ax 'z': hangs along x at plane z (faces +z). ax 'x': along z at x. */
function curtain(kit, ax, plane, from, to, y, h, base = VELVET) {
  const dd = { cast: false, grad: false };
  const fold = 0.55;
  let k = 0;
  for (let t = from; t < to - 0.01; t += fold, k++) {
    const len = Math.min(fold, to - t);
    const out = k % 2 ? 0.08 : 0.16; // alternating depth reads as pleats
    const c = shade(base, k % 2 ? 0.78 : 1);
    if (ax === 'z') kit.box(t + len / 2, y, plane + out, len, h, 0.08, c, dd);
    else kit.box(plane + out, y, t + len / 2, 0.08, h, len, c, dd);
  }
}

function stage(kit) {
  const { minX, maxX, minZ, maxZ, h } = STAGE;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const dd = { cast: false, grad: false };
  kit.box(cx, 0, cz, w, h, d, WOOD, { solid: true });
  kit.box(cx, h, cz, w - 0.1, 0.012, d - 0.1, 0x5a3e2e, dd); // worn deck
  // Front face (z = maxZ): velvet skirt with gold nosing, prompter's hood in the middle.
  curtain(kit, 'z', maxZ, minX + 0.2, maxX - 0.2, 0.05, h - 0.15, VELVET_DARK);
  kit.box(cx, h - 0.1, maxZ + 0.12, w, 0.1, 0.24, GOLD, dd); // nosing (front 0.24)
  kit.box(cx, h, maxZ - 0.4, 1.6, 0.5, 0.8, WOOD); // prompter's hood
  kit.box(cx, h + 0.12, maxZ + 0.015, 1.2, 0.3, 0.03, 0x15100d, dd); // its dark slot (front 0.03)
  // Footlights along the stage edge: shells, nearly all dead, a few still burning.
  const { deco } = kit;
  for (let t = minX + 1; t <= maxX - 1; t += 1.2) {
    if (Math.abs(t - cx) < 1.2) continue;
    const on = deco.chance(0.25);
    kit.box(t, h, maxZ - 0.25, 0.5, 0.16, 0.22, 0x2a2b2e, dd);
    kit.box(t, h + 0.08, maxZ - 0.135, 0.36, 0.06, 0.01, on ? GOLD_LIT : 0x6a6458, { ...dd, glow: on });
    if (on) kit.pool(t, maxZ + 1.4, 2, 0xffc27a, 0.4, deco.chance(0.5) ? 1 : 0);
  }
  // Abandoned set: a chair alone at the back, sheet music, a toppled music stand.
  chair(kit, cx + 5, minZ + 3, 0.4, false, VELVET);
  for (let i = 0; i < 10; i++) {
    kit.box(cx + deco.range(-11, 11), h + 0.013 + (i % 5) * 0.002, cz + deco.range(-4, 4), 0.22, 0.004, 0.3, 0xe6e0d2,
      { ...dd, ry: deco.range(0, 3) });
  }
  kit.cyl(cx - 4, h + 0.06, maxZ - 3, 0.03, 1.4, PAL.metalDark, { ...dd, rz: -Math.PI / 2, seg: 4 });
  // Boss mark: a gold ring of tape segments on the deck + the one spotlight still working.
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    kit.box(BOSS.x + Math.sin(a) * 3.2, h + 0.016, BOSS.z + Math.cos(a) * 3.2, 0.12, 0.004, 0.8, GOLD, { ...dd, ry: a + Math.PI / 2 });
  }
  kit.pool(BOSS.x, BOSS.z, 6, 0xfff0d8, 0.55, 0);
}

/** Proscenium: two tall gilt towers framing the stage, with tied-back main curtains. */
function proscenium(kit) {
  const dd = { cast: false, grad: false };
  for (const side of [-1, 1]) {
    const x = side * 14.5;
    kit.box(x, 0, -14.5, 2.6, 12, 11, WALL, { solid: true });
    kit.box(x, 0, -9.15, 2.8, 12.2, 0.4, shade(WALL, 1.15)); // front pilaster (front -8.95, past the tower face -9)
    kit.box(x, 1, -8.93, 0.3, 10, 0.04, GOLD, dd); // gilt fluting on the pilaster face
    for (const ox of [-0.8, 0.8]) kit.box(x + ox, 1, -8.935, 0.12, 10, 0.03, shade(GOLD, 0.8), dd);
    kit.box(x, 11, -9.0, 3, 0.5, 0.5, GOLD, dd); // capital
    // main curtain gathered against the tower (stage side), tie-back sash
    const cx = x - side * 2.1;
    curtain(kit, 'z', -9.6, cx - 0.8, cx + 0.8, STAGE.h, 9.5);
    kit.box(cx, 3.6, -9.32, 1.8, 0.25, 0.06, GOLD, dd);
  }
  // +x face of the left tower faces the arena: velvet panel + a lit sconce.
  kit.box(-13.18, 3, -14.5, 0.04, 6, 6, VELVET_DARK, dd);
  kit.box(-13.1, 6.2, -12.2, 0.2, 0.35, 0.25, GOLD_LIT, { ...dd, glow: true });
  kit.pool(-12.2, -12.2, 2.6, 0xffc27a, 0.45, 0);
}

/** Opera boxes on the far-left wall (x = -20, seen from +x): two tiers of balconies. */
function operaBoxes(kit) {
  const dd = { cast: false, grad: false };
  const { deco } = kit;
  const wx = -19.5;
  kit.box(wx - 0.5, 0, 0, 1, 13, 40, WALL, { solid: true }); // inner wall face at x = -19.5
  for (let z = -6; z <= 14; z += 5) {
    for (const [y, tier] of [[3.2, 0], [6.6, 1]]) {
      // balcony sticking out 1.2 m: velvet front, gold rail, dark box opening behind
      kit.box(wx + 0.02, y + 0.3, z, 0.04, 2.6, 4, 0x1c1418, dd); // opening
      kit.box(wx + 0.6, y - 0.4, z, 1.2, 0.4, 4.4, shade(WALL, 0.9)); // floor slab
      kit.box(wx + 1.18, y, z, 0.08, 1, 4.4, VELVET, dd); // parapet front (front x +1.22)
      kit.box(wx + 1.2, y + 1.0, z, 0.16, 0.08, 4.5, GOLD, dd); // rail (front +1.28)
      for (let t = -1.8; t <= 1.8; t += 0.9) kit.box(wx + 1.235, y + 0.15, z + t, 0.01, 0.7, 0.06, shade(GOLD, 0.8), dd);
      // a few empty seats peeking over the parapet
      for (let t = -1.4; t <= 1.4; t += 0.7) {
        if (deco.chance(0.4)) kit.box(wx + 0.6, y, z + t, 0.45, 1.15, 0.45, shade(VELVET, 0.85), dd);
      }
      // sconce between boxes, a few still lit
      if (tier === 0) {
        const on = deco.chance(0.5);
        kit.box(wx + 0.1, y + 2.4, z + 2.5, 0.2, 0.4, 0.3, on ? GOLD_LIT : 0x8a7f6a, { ...dd, glow: on });
        if (on) kit.pool(wx + 1.6, z + 2.5, 2.6, 0xffc27a, 0.4, deco.chance(0.4) ? 1 : 0);
      }
    }
  }
}

/** Fallen chandelier: smashed ring of brass + crystal shards across the floor. Solid cover. */
function chandelier(kit, x, z) {
  const { deco } = kit;
  const dd = { cast: false, grad: false };
  kit.cyl(x, 0, z, 1.9, 0.35, 0x8a6e3a, { seg: 12, rt: 0.9 });
  kit.cyl(x, 0.35, z, 1.2, 0.5, 0xa88a4a, { seg: 10, rt: 0.4 });
  kit.cyl(x + 0.3, 0.85, z - 0.2, 0.12, 1.4, 0x6a5a3a, { seg: 5, rx: 0.6, center: true });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + deco.range(-0.1, 0.1);
    kit.box(x + Math.sin(a) * 1.75, 0.35, z + Math.cos(a) * 1.75, 0.12, deco.range(0.3, 0.6), 0.12, 0xdad6ea, { ...dd, ry: a, rz: deco.range(-0.4, 0.4) });
  }
  for (let i = 0; i < 40; i++) {
    const a = deco.range(0, Math.PI * 2);
    const r = deco.range(2, 5);
    kit.flat(x + Math.sin(a) * r, z + Math.cos(a) * r, deco.range(0.06, 0.14), deco.range(0.1, 0.2), deco.pick([0xdad6ea, 0xbfc4d6, 0xe8e4f0]),
      { layer: 5, ry: deco.range(0, 3) });
  }
  // chain fallen from the ceiling, lying in a line
  for (let k = 0; k < 9; k++) kit.box(x - 2.2 - k * 0.32, 0, z + 1.4 + k * 0.18, 0.28, 0.06, 0.1, 0x5a4a32, { ...dd, ry: 0.5 + (k % 2) * 0.6 });
  kit.collide(x, z, 3.6, 3.6);
}

/** Two banks of velvet seats near the camera, centre aisle; some seats torn out. */
function seating(kit) {
  const { deco } = kit;
  const dd = { cast: false, grad: false };
  for (let row = 0; row < 4; row++) {
    const z = 9.5 + row * 2.4;
    for (const [a, b] of [[-15, -2], [2, 15]]) {
      const cx = (a + b) / 2;
      const len = b - a;
      kit.box(cx, 0, z + 0.4, len, 0.95, 0.12, WOOD, { solid: true }); // row back panel
      kit.collide(cx, z, len, 0.9);
      for (let t = a + 0.3; t < b - 0.2; t += 0.6) {
        const r = deco.rand();
        if (r < 0.12) {
          kit.box(t, 0, z - 0.3 + deco.range(-0.2, 0.2), 0.5, 0.15, 0.5, VELVET, { ...dd, ry: deco.range(-0.6, 0.6) }); // torn-out cushion
          continue;
        }
        kit.box(t, 0, z, 0.06, 0.45, 0.6, shade(WOOD, 0.8), dd); // arm
        kit.box(t + 0.3, 0.38, z - 0.05, 0.5, 0.1, 0.5, shade(VELVET, 0.9), dd); // seat
        kit.box(t + 0.3, 0.45, z + 0.27, 0.5, 0.6, 0.08, VELVET, dd); // back (front z +0.31)
      }
    }
  }
  // Red carpet down the aisle to the arena.
  kit.flat(0, 13, 2.6, 13, VELVET_DARK, { layer: 1 });
  kit.flat(0, 13, 0.08, 12.9, GOLD, { layer: 2 }); // shorter than the carpet: no flush ends
}

const WALL_H = 9;
const PANEL = 0x6e2a36; // damask wallpaper (velvet-red)
const WAINSCOT = 0x4e3628;

/**
 * Dress a wall face the camera sees: wainscot (below the fade line, so the wall base is
 * always readable), gold chair rail, wallpaper panels between pilasters, cornice, sconces.
 * ax 'z': face along x at z = plane (faces +z). ax 'x': along z at x = plane (faces +x).
 * Depth slots (front = out + th/2): wallpaper 0.02, wainscot 0.06, rail 0.09, pilaster 0.2,
 * pilaster gilt 0.215, cornice 0.25, sconce 0.3.
 */
function wallDress(kit, ax, plane, from, to, o = {}) {
  const { deco } = kit;
  const dd = { cast: false, grad: false };
  const put = (t, out, y, l, hgt, th, col, opt = {}) => (ax === 'z'
    ? kit.box(t, y, plane + out, l, hgt, th, col, { ...dd, ...opt })
    : kit.box(plane + out, y, t, th, hgt, l, col, { ...dd, ...opt }));
  const len = to - from;
  const mid = (from + to) / 2;
  const top = o.top ?? WALL_H;
  put(mid, 0.01, 1.3, len - 0.02, top - 2.12, 0.02, PANEL); // top 2 cm under the pilasters
  put(mid, 0.04, 0, len - 0.04, 1.2, 0.04, WAINSCOT);
  for (let t = from + 1; t < to - 0.6; t += 1) put(t, 0.065, 0.15, 0.04, 0.9, 0.01, shade(WAINSCOT, 0.75)); // panel seams
  put(mid, 0.075, 1.2, len - 0.06, 0.1, 0.03, GOLD); // chair rail
  put(mid, 0.2, top - 0.8, len - 0.08, 0.4, 0.1, shade(WALL, 1.2)); // cornice
  for (let t = from + (o.pilasterStart ?? 2); t < to - 1; t += o.pilasterStep ?? 4) {
    if (o.skip?.(t)) continue;
    put(t, 0.1, 0, 0.5, top - 0.8, 0.2, shade(WALL, 1.1));
    put(t, 0.21, 1.4, 0.12, top - 2.6, 0.01, shade(GOLD, 0.85)); // gilt flute
    put(t, 0.15, top - 1.2, 0.7, 0.45, 0.3, GOLD); // capital, 5 cm above the pilaster top
    if (o.sconces !== false) {
      const on = deco.chance(0.5);
      put(t, 0.3, 3.2, 0.22, 0.4, 0.2, on ? GOLD_LIT : 0x8a7f6a, { glow: on });
      if (on) {
        const [px, pz] = ax === 'z' ? [t, plane + 1.6] : [plane + 1.6, t];
        kit.pool(px, pz, 2.4, 0xffc27a, 0.4, deco.chance(0.35) ? 1 : 0);
      }
    }
  }
}

/** Exit door on a dressed wall (doors stay shut in the boss fight): frame, panels, sign. */
function wallDoor(kit, ax, plane, t, signOn) {
  const dd = { cast: false, grad: false };
  const put = (u, out, y, l, hgt, th, col, opt = {}) => (ax === 'z'
    ? kit.box(t + u, y, plane + out, l, hgt, th, col, { ...dd, ...opt })
    : kit.box(plane + out, y, t + u, th, hgt, l, col, { ...dd, ...opt }));
  put(0, 0.12, 0, 2.6, 3.2, 0.14, GOLD); // frame (front 0.19)
  put(0, 0.2, 0, 2.2, 2.9, 0.04, 0x3a2420); // leaves (front 0.22)
  put(0, 0.23, 0, 0.04, 2.9, 0.02, 0x15100d); // centre seam (front 0.24)
  for (const u of [-0.2, 0.2]) put(u, 0.24, 1.2, 0.06, 0.4, 0.04, GOLD); // handles (front 0.26)
  put(0, 0.2, 3.4, 1.2, 0.35, 0.1, signOn ? 0x6ad08a : 0x3a4a40, { glow: signOn }); // EXIT sign
}

/**
 * Tall walls on the camera side (+x, +z). They close the room like the far walls, split into
 * 8 m fade groups so only the piece between the camera and the kid ghosts out; below the
 * fade line (0.6 m) the wainscot always stays, so the room never looks open at the bottom.
 */
function cameraSideWalls(kit) {
  const { deco } = kit;
  const seg = 8;
  for (let x0 = -19.5; x0 < 19.5 - 0.01; x0 += seg) {
    const x1 = Math.min(x0 + seg, 19.5);
    kit.beginGroup();
    kit.box((x0 + x1) / 2, 0, 19.75, x1 - x0, WALL_H, 0.5, WALL, { solid: true });
    wallDress(kit, 'z', 20, x0, x1, { pilasterStart: 4, pilasterStep: 8 });
    kit.endGroup();
  }
  for (let z0 = -19.5; z0 < 20 - 0.01; z0 += seg) {
    const z1 = Math.min(z0 + seg, 20);
    kit.beginGroup();
    kit.box(19.75, 0, (z0 + z1) / 2, 0.5, WALL_H, z1 - z0, WALL, { solid: true });
    wallDress(kit, 'x', 20, z0, z1, { pilasterStart: 4, pilasterStep: 8 });
    if (z0 <= 2 && z1 > 2) wallDoor(kit, 'x', 20, 2, deco.chance(0.7));
    kit.endGroup();
  }
}

/** Far walls the camera sees head-on: west wall between the opera boxes, back-wall corners. */
function farWallDress(kit) {
  const { deco } = kit;
  // West wall (inner face x = -19.5): the boxes cover y 2.8+, so dress the base + pilasters
  // in the gaps between boxes (box spans z ± 2.2 around -6, -1, 4, 9, 14).
  wallDress(kit, 'x', -19.5, -19.5, 19.5, { pilasterStart: 1.5, pilasterStep: 5, sconces: false, top: 2.7,
    skip: (t) => t < -8 });
  wallDoor(kit, 'x', -19.5, -11.5, deco.chance(0.7));
  // Back wall corners beside the proscenium towers (x 15.8 .. 19.5 on each side).
  for (const [a, b] of [[-19.4, -15.8], [15.8, 19.4]]) wallDress(kit, 'z', -20, a, b, { pilasterStart: 1.8, pilasterStep: 10 });
}

export default {
  id: 4,
  name: 'ในโรงละคร',
  seed: 4404,
  size: 40,
  // Look: dark velvet interior, warm gold lamps, one cold-white spotlight on the empty stage.
  // Most color in the game so far: the world's sound is trapped here.
  env: {
    background: 0x24181f,
    fogNear: 16,
    fogFar: 44,
    hemiSky: 0xd8b8c8,
    hemiGround: 0x2a1c22,
    hemiIntensity: 1.5,
    sunColor: 0xffd8c0,
    sunIntensity: 1.3,
    sunOffset: [8, 18, 10], // high stage-rig light from the camera side, short shadows
    playerLight: { color: 0xffc89a, intensity: 6, distance: 12, height: 4 },
    ground: 0x7a6a5e,
    groundTex: { kind: 'boards', tile: 6 },
    groundMargin: 1.2, // indoor: the floor ends under the walls, nothing outside the room
    edgeColor: WALL,
    edgeHeight: 0.04, // camera side: the dressed fade walls close the room; the edge is only a collider
    edgeHeightFar: 13,
    saturation: 0.5,
    tint: [1.05, 0.94, 0.98],
    grain: 0.22,
    glowSaturation: 0.95,
    heightFog: { density: 0.35, height: 1.2, scale: 0.1, start: 10 },
    mist: { count: 6, color: 0xc8a0b8, opacity: 0.3, minSize: 8, maxSize: 14, minY: 0.2, maxY: 0.6, speed: 0.2, clear: 5 },
    dust: { count: 500, color: 0xf0e0d0, size: 0.06, top: 9, drift: 0.2 },
    vignette: { strength: 0.65, color: '26,10,18' },
  },

  build(kit) {
    const spawn = { x: 0, z: 18.2 };
    kit.reserve(spawn.x, spawn.z, 3, 3);
    stage(kit);
    proscenium(kit);
    // back wall (z = -20) hidden behind the backdrop curtain, which faces the camera
    kit.box(0, 0, -20.5, 40, 13, 1, WALL, { solid: true });
    curtain(kit, 'z', -20, -12, 12, STAGE.h, 10.5);
    kit.box(0, 11.8, -19.75, 26, 0.9, 0.3, shade(VELVET, 0.7), { cast: false, grad: false }); // valance
    operaBoxes(kit);
    chandelier(kit, 9, -1);
    seating(kit);
    cameraSideWalls(kit);
    farWallDress(kit);
    // Floor wear: dropped programmes, petals, scuffed patches.
    const { deco } = kit;
    for (let i = 0; i < 60; i++) {
      const x = deco.range(ARENA.minX, ARENA.maxX);
      const z = deco.range(ARENA.minZ, ARENA.maxZ);
      if (!kit.isFree(x, z, 0.6, 0.6, { reserves: false })) continue;
      if (deco.chance(0.4)) kit.flat(x, z, 0.24, 0.34, deco.pick([0xd8cfb8, 0x8a2a33, 0xc9a24a]), { layer: 4, ry: deco.range(0, 3) });
      else kit.flat(x, z, deco.range(0.06, 0.1), 0.06, deco.pick([0xd9a0a6, 0xb85a6a, 0x9a3a4a]), { layer: 5, ry: deco.range(0, 3) });
    }
    for (let i = 0; i < 6; i++) {
      kit.cyl(deco.range(-12, 12), kit.decalY(), deco.range(-7, 6), deco.range(0.4, 0.9), 0.02, 0x6a5a4e, { seg: 9, cast: false, grad: false });
    }
    return {
      spawn,
      exits: [],
      // Boss placeholder for the boss code (no model yet): where it stands, the stage it
      // stands on (kid can't climb it) and the open floor the fight happens on.
      boss: { x: BOSS.x, z: BOSS.z, y: STAGE.h, stage: { ...STAGE }, arena: { ...ARENA } },
    };
  },
};
