// Stage 1: ถนนรถติดร้าง (abandoned traffic jam), room-and-corridor layout.
// Rooms are open city spaces (crossroads, parking lot, gas station, market...), corridors
// are jammed streets between solid city blocks. Several loops, one T-junction and a dead
// end, so the player has to explore. Exit: 1 of 3 subway entrances in the far rooms.
//
//   R1 parking ──── R2 gas ──── R3 market ── R9 (dead end)
//     │      ╲(T)     │            │
//   R4 overpass ── S spawn ── R5 bus depot
//     │               │            │
//   R6 park ────── R7 crash ──── R8 alley
import {
  PAL, car, bus, truck, streetLamp, trafficLight, rubble, barrier, trashBin, trashBags, cone,
  barricade, bench, deadTree, building, crates, dumpster, ashDrift, crack, stain, weeds, litter,
} from './props.js';
import { carveLayout, scatter, alongCorridor } from './layout.js';

const W = 7; // street width

export const LAYOUT = {
  rooms: [
    { id: 'S', x: 0, z: 4, w: 22, d: 20 },
    { id: 'R1', x: -38, z: -38, w: 26, d: 22 },
    { id: 'R2', x: 8, z: -42, w: 18, d: 16 },
    { id: 'R3', x: 42, z: -30, w: 20, d: 22 },
    { id: 'R4', x: -40, z: 10, w: 20, d: 24 },
    { id: 'R5', x: 38, z: 14, w: 24, d: 18 },
    { id: 'R6', x: -36, z: 44, w: 22, d: 18 },
    { id: 'R7', x: 6, z: 44, w: 22, d: 18 },
    { id: 'R8', x: 48, z: 48, w: 14, d: 14 },
    { id: 'R9', x: 36, z: -53, w: 10, d: 8 },
  ],
  corridors: [
    [4, -6, 4, -34, W], // S - R2
    [17, -38, 32, -38, W], // R2 - R3
    [-25, -40, -1, -40, W], // R1 - R2
    [-30, 6, -11, 6, W], // S - R4
    [-42, -27, -42, -2, W], // R4 - R1
    [11, 10, 26, 10, W], // S - R5
    [44, -19, 44, 5, W], // R5 - R3
    [-38, 22, -38, 35, W], // R4 - R6
    [2, 14, 2, 35, W], // S - R7
    [-25, 46, -5, 46, W], // R6 - R7
    [17, 50, 41, 50, W], // R7 - R8
    [48, 23, 48, 41, W], // R5 - R8
    [36, -41, 36, -49, 5], // R3 - R9 dead end
    [-18, -40, -18, 6, 6], // T-junction street between R1-R2 and S-R4
  ],
};

/** Stairs going down into the dark, opening toward local +z. Returns the trigger point. */
function subwayEntrance(kit, x, z, ry) {
  kit.beginGroup(); // the canopy fades when it hides the kid
  try {
    return subwayEntranceParts(kit, x, z, ry);
  } finally {
    kit.endGroup();
  }
}

function subwayEntranceParts(kit, x, z, ry) {
  const f = kit.frame(x, z, ry);
  const wall = 0x8d8a84;
  f.box(-1.9, 0, 0, 0.3, 1.1, 6, wall, { solid: true });
  f.box(1.9, 0, 0, 0.3, 1.1, 6, wall, { solid: true });
  f.box(0, 0, -3, 4.1, 1.1, 0.3, wall, { solid: true });
  f.box(-1.9, 1.1, 0, 0.12, 0.1, 6, PAL.metal, { cast: false });
  f.box(1.9, 1.1, 0, 0.12, 0.1, 6, PAL.metal, { cast: false });
  // Steps fade to black: reads as going down below the street.
  const shades = [0x77766f, 0x5d5c57, 0x45443f, 0x2f2e2b, 0x1c1b1a, 0x0f0f0e];
  shades.forEach((c, i) => f.box(0, 0.002 * i, 2.4 - i * 0.95, 3.5, 0.03, 0.95, c, { cast: false, grad: false }));
  f.cyl(2.5, 0, 2.6, 0.1, 3.2, PAL.metalDark, { seg: 6 });
  f.box(2.5, 3.2, 2.6, 0.9, 0.9, 0.25, 0x2d4f7a);
  f.box(2.5, 3.3, 2.74, 0.6, 0.6, 0.02, PAL.lampGlow, { glow: true });
  f.collide(2.5, 2.6, 0.3, 0.3);
  const [tx, tz] = f.to(0, 1.2);
  return { x: tx, z: tz };
}

function cityFiller(kit, r) {
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const x = (r.minX + r.maxX) / 2;
  const z = (r.minZ + r.maxZ) / 2;
  if (w < 3 || d < 3) {
    kit.beginGroup();
    kit.box(x, 0, z, w, 3, d, kit.vary(PAL.concrete, 0.06), { solid: true });
    kit.endGroup();
    return;
  }
  // Low next to the streets (so the iso camera sees into them), taller deeper in the block.
  const h = r.depth <= 0 ? kit.range(4, 8) : r.depth < 5 ? kit.range(8, 13) : kit.range(11, 17);
  building(kit, x, z, w, d, h, kit.pick(PAL.buildings), { awning: r.depth <= 0 && kit.chance(0.5), billboard: r.depth > 3 && kit.chance(0.2) });
}

export default {
  id: 1,
  name: 'Gridlock',
  seed: 1601,
  layout: LAYOUT,
  // Look: a city frozen at dusk under an ash sky (docs/visual-plan.md, stage 1).
  // Warm gray-yellow haze, low amber sun with long shadows, ash in the air and on the ground.
  env: {
    background: 0x9a9284,
    fogNear: 14,
    fogFar: 42,
    hemiSky: 0xd9cfbd,
    hemiGround: 0x4e4740,
    hemiIntensity: 1.75,
    sunColor: 0xffc890,
    sunIntensity: 1.9,
    sunOffset: [-13, 15, 8], // low sun: long shadows across the streets toward the camera
    playerLight: 0,
    ground: PAL.asphalt,
    groundTex: { kind: 'asphalt', tile: 12 },
    edgeColor: 0x5a5a5d,
    tint: [1.06, 0.99, 0.88], // warm ash grade
    grain: 0.22,
    glowSaturation: 0.75,
    heightFog: { density: 0.5, height: 1.6, scale: 0.07, start: 8 },
    clouds: { scale: 0.07, speed: 1.4, strength: 0.55 }, // soft cloud shadows drifting over the street
    paper: { count: 6 }, // scraps a gust tumbles toward the Theater (world/windPaper.js)
    mist: { count: 12, color: 0xd8cfbf, opacity: 0.42, minSize: 10, maxSize: 20, minY: 0.15, maxY: 0.6, speed: 0.35, clear: 4 },
    dust: { count: 1400, color: 0xcfc6b4, size: 0.07, top: 7, drift: 0.25 },
    exitPool: { color: 0xfff1c8, radius: 5, intensity: 0.6 },
    vignette: { strength: 0.45, color: '24,18,12' },
  },

  build(kit) {
    const { rand, range, chance, pick } = kit;
    Object.assign(kit.look, {
      tailLights: 0.12, // parked cars whose tail lights still glow
      openDoors: 0.1, // doors left open when people ran
      ash: 0.6, // ash piled against wheels
      litWindows: 0.05,
      windowColor: 0xe9c77e,
      lampsOn: 0.7,
      lampFlicker: 0.35,
    });
    const R = Object.fromEntries(LAYOUT.rooms.map((r) => [r.id, r]));

    // ---- exits first (their footprints must stay clear) ----
    kit.reserve(-45, -44, 10, 8);
    kit.reserve(46, -36, 10, 8);
    kit.reserve(50, 49, 8, 10);
    kit.reserve(R.S.x, R.S.z, 12, 12); // spawn clearing
    const exits = [
      subwayEntrance(kit, -48, -44, Math.PI / 2), // R1 parking lot, opens east
      subwayEntrance(kit, 49, -36, -Math.PI / 2), // R3 market, opens west
      subwayEntrance(kit, 50, 52, Math.PI), // R8 alley yard, opens north
    ];

    carveLayout(kit, LAYOUT, (r) => cityFiller(kit, r));

    // ---- streets: two jammed lanes per corridor, with center line ----
    for (const c of LAYOUT.corridors) {
      if (c[4] < 7) continue; // narrow back streets stay mostly empty
      const horiz = c[1] === c[3];
      alongCorridor(c, 6, 1, (x, z) => kit.flat(x, z, horiz ? 3 : 0.14, horiz ? 0.14 : 3, PAL.paintYellow, { layer: 2 }));
      for (const lane of [-1.75, 1.75]) {
        let t = range(4, 7);
        const len = Math.hypot(c[2] - c[0], c[3] - c[1]);
        const dirSign = Math.sign(horiz ? c[2] - c[0] : c[3] - c[1]);
        while (t < len - 4) {
          const px = horiz ? c[0] + dirSign * t : c[0] + lane;
          const pz = horiz ? c[1] + lane : c[1] + dirSign * t;
          const ry = (horiz ? Math.PI / 2 : 0) + (lane > 0 ? 0 : Math.PI) + range(-0.05, 0.05);
          const r = rand();
          const L = r < 0.08 ? 10 : 4.4;
          const cx = horiz ? px + dirSign * L / 2 : px;
          const cz = horiz ? pz : pz + dirSign * L / 2;
          if (chance(0.75) && kit.isFree(cx, cz, horiz ? L + 0.4 : 2.2, horiz ? 2.2 : L + 0.4, { reserves: false })) {
            if (L === 10) bus(kit, cx, cz, ry);
            else if (r < 0.2) car(kit, cx, cz, ry, PAL.taxi, 'taxi');
            else if (r < 0.3) car(kit, cx, cz, ry, pick(PAL.cars), 'van');
            else car(kit, cx, cz, ry, pick(PAL.cars));
          }
          t += L + (chance(0.25) ? range(3, 6) : range(1, 1.6));
        }
      }
    }

    // ---- S: crossroads (spawn) ----
    const S = R.S;
    for (let x = -6.6; x <= 6.6; x += 1.2) for (const dz of [-8.2, 8.2]) kit.flat(S.x + x, S.z + dz, 0.6, 2.4, PAL.paintWhite, { layer: 2 });
    for (let z = -6.6; z <= 6.6; z += 1.2) for (const dx of [-9.2, 9.2]) kit.flat(S.x + dx, S.z + z, 2.4, 0.6, PAL.paintWhite, { layer: 2 });
    trafficLight(kit, S.x + 9.6, S.z + 8.6, Math.PI);
    trafficLight(kit, S.x - 9.6, S.z - 8.6, 0);
    car(kit, S.x + 7.5, S.z - 6.5, 0.9, pick(PAL.cars));
    car(kit, S.x - 7.8, S.z + 6.8, -2.3, PAL.taxi, 'taxi');
    cone(kit, S.x + 6.5, S.z + 7);
    cone(kit, S.x - 6.8, S.z - 7, true);
    barricade(kit, S.x - 7, S.z - 4, 1.2);

    // ---- R1: parking lot (exit candidate) ----
    const R1 = R.R1;
    for (const rz of [R1.z - 5.5, R1.z + 4.5]) {
      for (let x = R1.x - R1.w / 2 + 3; x <= R1.x + R1.w / 2 - 3; x += 2.8) {
        kit.flat(x - 1.4, rz, 0.1, 5, PAL.paintWhite, { layer: 2 });
        if (chance(0.7) && kit.isFree(x, rz, 2.2, 4.6)) car(kit, x, rz, (chance(0.5) ? 0 : Math.PI) + range(-0.08, 0.08), pick(PAL.cars), chance(0.15) ? 'van' : 'car');
      }
    }
    streetLamp(kit, R1.x + 4, R1.z - 0.5, 0);
    streetLamp(kit, R1.x - 8, R1.z - 0.5, Math.PI, true);

    // ---- R2: gas station ----
    const R2 = R.R2;
    kit.beginGroup(); // canopy fades when the kid walks under / behind it
    for (const [dx, dz] of [[-4.5, -2.5], [4.5, -2.5], [-4.5, 2.5], [4.5, 2.5]]) kit.box(R2.x + dx, 0, R2.z + dz, 0.5, 4.2, 0.5, 0xd8d3c8, { solid: true });
    kit.box(R2.x, 4.2, R2.z, 11, 0.45, 7, 0xb5473f, { grad: false });
    kit.box(R2.x, 4.65, R2.z, 11.2, 0.08, 7.2, 0xd8d3c8, { grad: false, cast: false });
    kit.endGroup();
    for (const dx of [-2.2, 2.2]) {
      kit.box(R2.x + dx, 0, R2.z, 1.2, 0.25, 2.8, PAL.concrete, { grad: false });
      kit.box(R2.x + dx, 0.25, R2.z, 0.6, 1.5, 0.9, 0xd8d3c8, { solid: true });
    }
    car(kit, R2.x - 7.3, R2.z + 0.2, 0.05, pick(PAL.cars));
    kit.beginGroup();
    kit.box(R2.x + 6, 0, R2.z - 6, 5, 3, 3.5, 0xc4b9a6, { solid: true });
    kit.endGroup();

    // ---- R3: market square (exit candidate) ----
    const R3 = R.R3;
    scatter(kit, R3, 7, 3.4, (x, z) => {
      kit.beginGroup(); // stall awning fades when it hides the kid
      const c = pick([0x9b4a3f, 0x3f6a8a, 0x5f7f5a, 0xb08a3a]);
      kit.box(x, 0, z, 2.6, 0.9, 1.4, PAL.wood, { solid: true });
      for (const [dx, dz] of [[-1.2, -0.6], [1.2, -0.6], [-1.2, 0.6], [1.2, 0.6]]) kit.box(x + dx, 0.9, z + dz, 0.08, 1.4, 0.08, PAL.metalDark, { cast: false });
      kit.box(x, 2.3, z, 3, 0.12, 1.9, c, { rx: chance(0.3) ? 0.4 : 0.08 });
      kit.endGroup();
    });
    scatter(kit, R3, 4, 2.2, (x, z) => crates(kit, x, z));

    // ---- R4: under the overpass ----
    const R4 = R.R4;
    for (const dz of [-7, 0, 7]) for (const dx of [-5, 5]) if (kit.isFree(R4.x + dx, R4.z + dz, 2.4, 2.4)) {
      kit.beginGroup(); // 8 m pillar: fades when it hides the kid
      kit.box(R4.x + dx, 0, R4.z + dz, 2, 8, 2, PAL.concrete, { solid: true });
      kit.endGroup();
    }
    barrier(kit, R4.x, R4.z - 3.5, Math.PI / 2 + 0.3, 5);
    bus(kit, R4.x + 1, R4.z + 4, 0.25);
    scatter(kit, R4, 3, 2.4, (x, z) => rubble(kit, x, z, range(1.2, 2)));

    // ---- R5: bus depot ----
    const R5 = R.R5;
    for (const dx of [-7.5, 0, 7.5]) if (chance(0.85)) bus(kit, R5.x + dx, R5.z - 2, range(-0.05, 0.05), pick([0xcf7f31, 0x3f6fa8, 0xd8d3c8]));
    kit.beginGroup(); // bus stop shelter
    kit.box(R5.x - 6, 0, R5.z + 6.8, 5, 0.1, 1.6, PAL.metalDark, { grad: false });
    kit.box(R5.x - 6, 2.4, R5.z + 6.8, 5.4, 0.12, 1.8, 0x3f6a8a);
    for (const dx of [-8.3, -3.7]) kit.box(R5.x + dx, 0, R5.z + 7.4, 0.1, 2.4, 0.1, PAL.metalDark);
    kit.endGroup();
    bench(kit, R5.x - 6, R5.z + 7.2, 0);

    // ---- R6: dead park ----
    const R6 = R.R6;
    kit.flat(R6.x, R6.z, R6.w - 1, R6.d - 1, 0x6f7a5e, { layer: 1 });
    kit.flat(R6.x, R6.z, R6.w - 1, 2.4, PAL.sidewalk, { layer: 2 });
    kit.flat(R6.x, R6.z, 2.4, R6.d - 1, PAL.sidewalk, { layer: 2 });
    scatter(kit, R6, 6, 2.4, (x, z) => deadTree(kit, x, z), { pad: 1.2 });
    scatter(kit, R6, 3, 2.6, (x, z) => bench(kit, x, z, chance(0.5) ? 0 : Math.PI / 2));

    // ---- R7: the pile-up ----
    const R7 = R.R7;
    for (let i = 0; i < 6; i++) {
      const x = R7.x + range(-7, 7);
      const z = R7.z + range(-5, 5);
      if (kit.isFree(x, z, 5, 5)) car(kit, x, z, range(0, Math.PI * 2), pick(PAL.cars));
    }
    if (kit.isFree(R7.x, R7.z, 6, 10)) truck(kit, R7.x, R7.z, 0.6, 0x9b4a3f);
    scatter(kit, R7, 4, 2.4, (x, z) => rubble(kit, x, z, range(1.2, 2)));
    scatter(kit, R7, 4, 1.4, (x, z) => cone(kit, x, z, chance(0.6)));
    streetLamp(kit, R7.x - 9, R7.z - 6, 0.4, true);

    // ---- R8: back-alley yard (exit candidate) / R9: dead-end nook ----
    dumpster(kit, R.R8.x - 4, R.R8.z - 3, 0.2);
    scatter(kit, R.R8, 2, 2, (x, z) => crates(kit, x, z));
    scatter(kit, R.R9, 2, 1.6, (x, z) => trashBags(kit, x, z), { inset: 1.5 });
    crates(kit, R.R9.x + 2, R.R9.z - 1.5);

    // ---- clutter everywhere: bins, bags, rubble ----
    for (const room of LAYOUT.rooms) {
      scatter(kit, room, 2, 1.4, (x, z) => (chance(0.5) ? trashBags(kit, x, z) : trashBin(kit, x, z, chance(0.5))));
    }
    for (let i = 0; i < 60; i++) {
      kit.flat(range(-58, 58), range(-58, 58), range(0.8, 3.5), range(0.06, 0.6), kit.vary(PAL.asphaltDark, 0.1), { layer: 3, ry: range(0, Math.PI) });
    }

    decorate(kit, LAYOUT, exits);

    return { spawn: { x: R.S.x, z: R.S.z }, exits };
  },
};

/**
 * Detail pass (deco random stream only, runs last so the layout is untouched):
 * street lamps along the wide streets, then ash, cracks, stains, weeds and litter on the
 * open ground. Ash prefers spots next to walls, cars and curbs (piled up over time).
 */
function decorate(kit, layout, exits) {
  const { deco } = kit;
  for (const c of layout.corridors) {
    if (c[4] < 7) continue;
    const horiz = c[1] === c[3];
    const len = Math.hypot(c[2] - c[0], c[3] - c[1]);
    const dir = Math.sign(horiz ? c[2] - c[0] : c[3] - c[1]);
    for (let t = 5; t < len - 3; t += 16) {
      const side = deco.chance(0.5) ? 1 : -1;
      const x = horiz ? c[0] + dir * t : c[0] + side * 3.15;
      const z = horiz ? c[1] + side * 3.15 : c[1] + dir * t;
      const ry = horiz ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      if (kit.isFree(x, z, 1.2, 1.2, { reserves: false })) streetLamp(kit, x, z, ry);
    }
  }

  const nearExit = (x, z) => exits.some((e) => Math.hypot(e.x - x, e.z - z) < 4.5);
  for (let i = 0; i < 900; i++) {
    const x = deco.range(-58, 58);
    const z = deco.range(-58, 58);
    if (nearExit(x, z) || !kit.isFree(x, z, 0.6, 0.6, { reserves: false })) continue;
    const nearEdge = !kit.isFree(x, z, 2.4, 2.4, { reserves: false });
    const r = deco.rand();
    if (nearEdge && r < 0.5) ashDrift(kit, x, z, deco.range(1.2, 3), deco.range(0, Math.PI));
    else if (r < 0.62) weeds(kit, x, z);
    else if (r < 0.7) crack(kit, x, z, deco.range(2, 4.5), 0x3a3a3c);
    else if (r < 0.8) stain(kit, x, z, deco.range(0.4, 1));
    else if (r < 0.9) litter(kit, x, z);
    else ashDrift(kit, x, z, deco.range(0.8, 1.8), deco.range(0, Math.PI));
  }
}
