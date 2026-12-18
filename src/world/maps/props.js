// Low-poly prop recipes shared by the three stages. Every prop is a handful of boxes and
// low-segment cylinders; colors are the "true" colors that the world shader desaturates
// to the washed-out gray look (and that the color-return effect brings back later).

export const PAL = {
  asphalt: 0x5d5e63,
  asphaltDark: 0x4a4b50,
  sidewalk: 0x99948b,
  curb: 0xb3aea5,
  paintWhite: 0xe6e2d6,
  paintYellow: 0xd9b443,
  glass: 0x353c47,
  glassDark: 0x272c34,
  tire: 0x202022,
  metal: 0x8e9196,
  metalDark: 0x55585e,
  concrete: 0xa19d96,
  rubble: 0x8a857e,
  wood: 0x8a6a4c,
  lampGlow: 0xf3e6c4,
  buildings: [0xa98469, 0x8f9aa6, 0xb8ab92, 0x9b6f5e, 0x808c7a, 0xc4b9a6, 0x9c8f86, 0x7f8794],
  cars: [0xb5473f, 0x3f6fa8, 0xd8d3c8, 0x2f3236, 0x5f8a6a, 0x9aa0a6, 0x8a5a8c, 0xd8d3c8],
  taxi: 0xd2a634,
};

// ---------- street ----------

/**
 * Tall street props fade like buildings when they hide the kid (each one its own fade group).
 * Wrapping keeps the recipes unchanged: same calls, same rng order.
 */
const grouped = (fn) => (kit, ...args) => {
  kit.beginGroup();
  try {
    return fn(kit, ...args);
  } finally {
    kit.endGroup();
  }
};
export const bus = grouped(busParts);
export const truck = grouped(truckParts);
export const streetLamp = grouped(streetLampParts);
export const trafficLight = grouped(trafficLightParts);
export const deadTree = grouped(deadTreeParts);
export const posterColumn = grouped(posterColumnParts);
export const classicLamp = grouped(classicLampParts);
export const cafeTable = grouped(cafeTableParts); // umbrella

/**
 * Sedan, length along local z (front = +z). kind: 'car' | 'taxi' | 'van'.
 * Detail parts (wheels with hubcaps, bumpers, lights, grille, mirrors, seams, sloped glass)
 * use no layout randomness, so they never move anything; only kit.vary picks the paint.
 */
export function car(kit, x, z, ry, color, kind = 'car') {
  const f = kit.frame(x, z, ry);
  const L = kind === 'van' ? 4.8 : 4.2;
  const W = 1.8;
  const c = kit.vary(color, 0.06);
  const trim = 0x2c2d31;
  const detail = { cast: false, grad: false };
  // Wheels: tire + hubcap, axis along local x.
  for (const sx of [-0.8, 0.8]) for (const sz of [-L * 0.31, L * 0.31]) {
    f.cyl(sx, 0.34, sz, 0.34, 0.26, PAL.tire, { rz: -Math.PI / 2, seg: 8, center: true, cast: false });
    f.box(sx * 1.02, 0.2, sz, 0.27, 0.28, 0.28, PAL.metal, { cast: false, grad: false }); // hubcap
  }
  // Lower body + dark rocker strip + bumpers.
  f.box(0, 0.24, 0, W, 0.5, L, c);
  f.box(0, 0.2, 0, W + 0.02, 0.12, L - 1.6, trim, detail);
  f.box(0, 0.22, L / 2 + 0.03, W - 0.08, 0.2, 0.14, trim, detail);
  f.box(0, 0.22, -L / 2 - 0.03, W - 0.08, 0.2, 0.14, trim, detail);
  // Face: headlights, grille / tail: lamps, plate.
  for (const sx of [-0.6, 0.6]) {
    f.box(sx, 0.52, L / 2 + 0.005, 0.38, 0.13, 0.04, 0xe8e4d6, detail);
    f.box(sx, 0.52, -L / 2 - 0.005, 0.34, 0.13, 0.04, 0x8a2a22, detail);
  }
  f.box(0, 0.44, L / 2 + 0.005, 0.66, 0.14, 0.03, trim, detail);
  f.box(0, 0.36, -L / 2 - 0.04, 0.46, 0.12, 0.02, 0xd8d3c8, detail);
  // Door seams + mirrors.
  for (const sx of [-1, 1]) {
    for (const sz of [0.75, -0.25, -1.2]) f.box(sx * (W / 2 + 0.004), 0.3, sz, 0.01, 0.42, 0.025, trim, detail);
    f.box(sx * 0.98, 0.84, 0.72, 0.16, 0.1, 0.09, c, detail);
  }
  let roofTop;
  if (kind === 'van') {
    f.box(0, 0.74, -0.35, W - 0.06, 1.0, L - 1.1, c);
    f.box(0, 1.0, L / 2 - 0.92, 1.6, 0.6, 0.06, PAL.glass, { ...detail, rx: -0.3 });
    for (const sx of [-1, 1]) f.box(sx * (W / 2 - 0.02), 1.08, -0.15, 0.04, 0.42, L - 2, PAL.glass, detail);
    f.box(0, 1.74, -0.35, 1.4, 0.06, 2.4, PAL.metalDark, detail);
    roofTop = 1.74;
  } else {
    f.box(0, 0.74, -0.2, 1.56, 0.48, 2.1, PAL.glass);
    for (const sx of [-1, 1]) f.box(sx * 0.785, 0.735, -0.15, 0.04, 0.49, 0.14, c, detail); // B-pillars, 5 mm proud of the glass top
    f.box(0, 1.22, -0.25, 1.5, 0.08, 1.7, c, { grad: false });
    f.box(0, 0.98, 0.98, 1.48, 0.04, 0.66, PAL.glass, { ...detail, rx: 0.62 }); // windshield
    f.box(0, 0.98, -1.4, 1.48, 0.04, 0.56, PAL.glass, { ...detail, rx: -0.68 }); // rear window
    f.box(0, 0.74, 1.48, W - 0.2, 0.03, 1.1, c, detail); // hood panel
    roofTop = 1.3;
  }
  if (kind === 'taxi') {
    f.box(0, roofTop, -0.2, 0.7, 0.2, 0.3, 0xe9e2cc, { cast: false });
    for (const sx of [-1, 1]) f.box(sx * (W / 2 + 0.006), 0.56, 0, 0.01, 0.09, L - 0.9, trim, detail); // side stripe
  }
  f.collide(0, 0, W, L, 0.12);
  carLook(kit, f, L, W, roofTop, c);
}

/** Stage look extras on a parked car (deco stream only: never moves the layout). */
function carLook(kit, f, L, W, roofTop, c) {
  const { look, deco } = kit;
  // Abandoned for weeks: a door left open, a flat tire.
  if (look.openDoors && deco.chance(look.openDoors)) {
    const side = deco.chance(0.5) ? 1 : -1;
    f.box(side * (W / 2 + 0.42), 0.26, 0.35, 0.06, 0.78, 1.0, c, { ry: side * 0.85, cast: false });
  }
  if (look.ash && deco.chance(0.25)) {
    const sx = deco.chance(0.5) ? -0.8 : 0.8;
    f.box(sx, 0, deco.chance(0.5) ? L * 0.31 : -L * 0.31, 0.34, 0.12, 0.7, PAL.tire, { cast: false, grad: false });
  }
  // Tail lights still glowing faintly: rear is local -z.
  if (look.tailLights && deco.chance(look.tailLights)) {
    for (const sx of [-0.6, 0.6]) f.box(sx, 0.51, -L / 2 - 0.04, 0.36, 0.15, 0.04, 0xff5a3c, { glow: true, cast: false });
    const [px, pz] = f.to(0, -L / 2 - 1.1);
    kit.pool(px, pz, 1.5, 0xff4a2a, 0.35, 0);
  }
  // Oil stain under the car, ash on the roof and hood, ash piled against the wheels.
  if (look.ash) {
    const ash = 0xbdb7ab;
    f.box(deco.range(-0.1, 0.1), roofTop + 0.005, -0.25, deco.range(0.9, 1.3), 0.035, deco.range(1, 1.5), ash, { cast: false, grad: false });
    if (deco.chance(0.7)) f.box(0, 0.76, 1.45, deco.range(1, 1.5), 0.03, deco.range(0.5, 0.9), ash, { cast: false, grad: false, rx: 0.04 });
    if (deco.chance(0.5)) {
      f.cyl(deco.range(-0.4, 0.4), kit.decalY(), deco.range(-1, 1), deco.range(0.5, 0.9), 0.02, 0x2a2826, { seg: 9, cast: false, grad: false });
    }
    for (const sx of [-1.05, 1.05]) {
      if (!deco.chance(look.ash)) continue;
      ashDrift(kit, ...f.to(sx, deco.range(-L * 0.4, L * 0.4)), deco.range(1.2, 2.4), f.yaw);
    }
  }
}

function busParts(kit, x, z, ry, color = 0xcf7f31) {
  const f = kit.frame(x, z, ry);
  const detail = { cast: false, grad: false };
  const cream = 0xd8d3c8;
  for (const sz of [-3.4, 3.2]) for (const sx of [-1.12, 1.12]) {
    f.cyl(sx, 0.5, sz, 0.5, 0.32, PAL.tire, { rz: -Math.PI / 2, seg: 8, center: true, cast: false });
    f.box(sx * 1.03, 0.3, sz, 0.33, 0.4, 0.4, PAL.metal, { cast: false, grad: false });
  }
  f.box(0, 0.3, 0, 2.5, 1.3, 10, color);
  f.box(0, 1.6, 0, 2.42, 0.9, 9.8, PAL.glass);
  f.box(0, 2.5, 0, 2.5, 0.5, 10, kit.vary(cream, 0.04));
  f.box(0, 3.0, -1.5, 1.4, 0.3, 2.2, PAL.metal);
  // Window pillars, side stripe, door, faces.
  for (const sx of [-1, 1]) {
    for (let pz = -4.6; pz <= 4.7; pz += 1.3) f.box(sx * 1.22, 1.6, pz, 0.06, 0.9, 0.14, cream, detail);
    f.box(sx * 1.255, 1.05, 0, 0.02, 0.16, 9.7, 0x2c2d31, detail);
  }
  f.box(1.255, 0.35, 3.6, 0.03, 2.1, 1.1, PAL.glassDark, detail); // front door (right side)
  f.box(1.27, 1.35, 3.6, 0.02, 0.05, 1.1, PAL.metalDark, detail);
  f.box(0, 0.6, 5.01, 2.3, 1.6, 0.05, PAL.glass, detail); // windshield
  f.box(0, 2.6, 5.02, 1.7, 0.3, 0.04, 0x232427, detail); // route sign
  f.box(0, 2.66, 5.05, 1.2, 0.14, 0.02, 0xd9a64a, detail);
  for (const sz of [5.04, -5.04]) f.box(0, 0.25, sz, 2.44, 0.28, 0.12, 0x2c2d31, detail);
  for (const sx of [-0.9, 0.9]) {
    f.box(sx, 0.45, 5.04, 0.36, 0.18, 0.04, 0xe8e4d6, detail);
    f.box(sx, 0.55, -5.03, 0.3, 0.3, 0.04, 0x8a2a22, detail);
  }
  f.box(0, 1.2, -5.02, 1.8, 0.9, 0.04, PAL.glassDark, detail); // rear window
  f.collide(0, 0, 2.5, 10, 0.1);
  if (kit.look.ash) f.box(0, 3.0, 2, 2.2, 0.04, kit.deco.range(3, 5), 0xbdb7ab, detail);
}

function truckParts(kit, x, z, ry, color) {
  const f = kit.frame(x, z, ry);
  const detail = { cast: false, grad: false };
  for (const sz of [-2.4, 0.4, 2.6]) for (const sx of [-1.0, 1.0]) {
    f.cyl(sx, 0.48, sz, 0.48, 0.32, PAL.tire, { rz: -Math.PI / 2, seg: 8, center: true, cast: false });
    f.box(sx * 1.04, 0.3, sz, 0.33, 0.36, 0.36, PAL.metal, { cast: false, grad: false });
  }
  f.box(0, 0.35, 2.4, 2.2, 1.9, 1.9, color);
  f.box(0, 1.5, 3.36, 2.0, 0.6, 0.04, PAL.glass, { cast: false });
  const box = kit.vary(0xc9c4b8, 0.06);
  f.box(0, 0.4, -0.9, 2.4, 2.8, 4.8, box);
  // Cab: side windows, grille, bumper, lights, mirrors.
  for (const sx of [-1, 1]) {
    f.box(sx * 1.105, 1.45, 2.6, 0.02, 0.5, 0.9, PAL.glass, detail);
    f.box(sx * 1.25, 1.4, 3.2, 0.08, 0.4, 0.1, PAL.metalDark, detail);
  }
  f.box(0, 0.6, 3.36, 1.3, 0.6, 0.04, 0x2c2d31, detail);
  f.box(0, 0.3, 3.42, 2.2, 0.26, 0.14, PAL.metal, detail);
  for (const sx of [-0.8, 0.8]) f.box(sx, 0.7, 3.37, 0.3, 0.2, 0.04, 0xe8e4d6, detail);
  // Cargo box ribs, rear door seam and handles.
  for (let pz = -3.1; pz <= 1.3; pz += 0.8) for (const sx of [-1, 1]) f.box(sx * 1.21, 0.4, pz, 0.03, 2.8, 0.08, 0xa9a49a, detail);
  f.box(0, 0.45, -3.31, 0.04, 2.7, 0.02, 0x55524c, detail);
  for (const sx of [-0.25, 0.25]) f.box(sx, 1.4, -3.33, 0.06, 0.7, 0.04, PAL.metalDark, detail);
  f.box(0, 0.2, -3.36, 2.3, 0.18, 0.12, 0x2c2d31, detail);
  f.collide(0, 0, 2.4, 7.2, 0.1);
  if (kit.look.ash) f.box(0, 3.205, -0.9, 2.1, 0.04, 4.2, 0xbdb7ab, detail);
}

function streetLampParts(kit, x, z, ry, fallen = false) {
  const f = kit.frame(x, z, ry);
  if (fallen) {
    // Lying along local z, base at the pivot.
    f.cyl(0, 0.12, 2.6, 0.1, 5.2, PAL.metalDark, { rx: Math.PI / 2, seg: 6, center: true, cast: true });
    f.box(0, 0, 5.3, 0.4, 0.22, 0.7, PAL.metalDark);
    f.box(0, 0, 0, 0.4, 0.3, 0.4, PAL.metalDark);
    f.collide(0, 2.7, 0.5, 5.6);
    return;
  }
  f.box(0, 0, 0, 0.36, 0.4, 0.36, PAL.metalDark);
  f.box(0, 0.4, 0, 0.26, 0.12, 0.26, PAL.metal, { cast: false, grad: false });
  f.cyl(0, 0.4, 0, 0.09, 4.8, PAL.metalDark, { seg: 6 });
  f.cyl(0, 2.6, 0, 0.12, 0.5, 0x5c5f66, { seg: 6, cast: false }); // banner clamp
  f.box(0, 5.0, 0.7, 0.1, 0.1, 1.5, PAL.metalDark);
  f.box(0, 4.85, 1.35, 0.32, 0.18, 0.6, PAL.metal);
  f.collide(0, 0, 0.36, 0.36);
  const { look, deco } = kit;
  if (look.lampsOn && deco.chance(look.lampsOn)) {
    f.box(0, 4.82, 1.35, 0.26, 0.04, 0.5, PAL.lampGlow, { glow: true, cast: false });
    const [px, pz] = f.to(0, 1.35);
    kit.pool(px, pz, 3.4, 0xffc27a, 0.5, deco.chance(look.lampFlicker ?? 0) ? 1 : 0);
  }
}

function trafficLightParts(kit, x, z, ry) {
  const f = kit.frame(x, z, ry);
  f.cyl(0, 0, 0, 0.1, 4.2, PAL.metalDark, { seg: 6 });
  f.box(0, 4.0, 1.6, 0.1, 0.1, 3.2, PAL.metalDark);
  f.box(0, 3.3, 3.0, 0.36, 1.0, 0.3, 0x2b2d30);
  // Dead lenses (red / amber / green) with visors, facing the camera side (+z of the head).
  [0x5a2420, 0x5a4a20, 0x24402c].forEach((lc, i) => {
    const y = 4.05 - i * 0.3;
    f.box(0, y, 3.16, 0.22, 0.2, 0.03, lc, { cast: false, grad: false });
    f.box(0, y + 0.12, 3.22, 0.26, 0.03, 0.12, 0x1e1f22, { cast: false, grad: false });
  });
  f.box(0, 0, 0, 0.3, 0.25, 0.3, PAL.metalDark, { cast: false });
  f.collide(0, 0, 0.3, 0.3);
  const [bx, bz] = f.to(0, 3.2);
  kit.blink?.(bx, 3.75, bz, 0xffb02e); // the amber still blinks, slowly, in a city with no one left
}

export function rubble(kit, x, z, size = 1.6) {
  const n = 4 + Math.floor(kit.rand() * 4);
  for (let i = 0; i < n; i++) {
    const s = size * kit.range(0.3, 0.6);
    kit.box(x + kit.range(-0.5, 0.5) * size, 0, z + kit.range(-0.5, 0.5) * size, s, s * kit.range(0.4, 0.8), s * kit.range(0.6, 1.1),
      kit.vary(PAL.rubble, 0.12), { ry: kit.range(0, 3), rx: kit.range(-0.25, 0.25), rz: kit.range(-0.25, 0.25) });
  }
  // Bent rebar sticking out of the broken concrete (deco stream).
  const { deco } = kit;
  for (let i = 0, m = deco.chance(0.6) ? 1 + Math.floor(deco.rand() * 3) : 0; i < m; i++) {
    kit.cyl(x + deco.range(-0.3, 0.3) * size, 0.2, z + deco.range(-0.3, 0.3) * size, 0.025, deco.range(0.6, 1.3), 0x6b4a36,
      { seg: 4, rx: deco.range(-0.7, 0.7), rz: deco.range(-0.7, 0.7), cast: false, grad: false });
  }
  kit.collide(x, z, size * 1.2, size * 1.2);
}

/** Jersey barrier segment along local z. */
export function barrier(kit, x, z, ry, len) {
  const f = kit.frame(x, z, ry);
  f.box(0, 0, 0, 0.7, 0.32, len, PAL.concrete);
  f.box(0, 0.32, 0, 0.32, 0.5, len, PAL.concrete);
  for (let t = -len / 2 + 0.6; t < len / 2; t += 1.2) f.box(0.17, 0.55, t, 0.02, 0.12, 0.5, 0xd2652e, { cast: false, grad: false });
  f.box(0, 0.82, 0, 0.34, 0.04, len, 0x8a867f, { cast: false, grad: false });
  f.collide(0, 0, 0.7, len);
}

export function trashBin(kit, x, z, tipped = false) {
  if (tipped) {
    kit.cyl(x, 0.33, z, 0.32, 0.9, 0x4d5a4f, { rz: -Math.PI / 2, ry: kit.range(0, 3), center: true });
    kit.collide(x, z, 0.9, 0.9);
    return;
  }
  kit.cyl(x, 0, z, 0.32, 0.9, 0x4d5a4f, { seg: 7 });
  kit.cyl(x, 0.9, z, 0.35, 0.08, 0x3b463d, { seg: 7, cast: false, grad: false });
  kit.cyl(x, 0.3, z, 0.33, 0.06, 0x3b463d, { seg: 7, cast: false, grad: false });
  kit.collide(x, z, 0.64, 0.64);
}

export function trashBags(kit, x, z) {
  for (let i = 0; i < 3; i++) {
    kit.cyl(x + kit.range(-0.4, 0.4), 0, z + kit.range(-0.4, 0.4), kit.range(0.25, 0.35), kit.range(0.35, 0.5), 0x2a2b2e, { seg: 6, rt: 0.6 });
  }
  kit.collide(x, z, 1.1, 1.1);
}

export function cone(kit, x, z, fallen = false) {
  if (fallen) {
    kit.cyl(x, 0.16, z, 0.18, 0.6, 0xd2652e, { seg: 6, rt: 0.2, rz: -Math.PI / 2, ry: kit.range(0, 3), center: true, cast: false });
    return;
  }
  kit.box(x, 0, z, 0.42, 0.05, 0.42, 0xd2652e, { cast: false });
  kit.cyl(x, 0.05, z, 0.18, 0.6, 0xd2652e, { seg: 6, rt: 0.2 });
  kit.cyl(x, 0.3, z, 0.13, 0.12, 0xe6e2d6, { seg: 6, rt: 0.78, cast: false, grad: false }); // 1 cm outside the cone surface
}

export function bench(kit, x, z, ry) {
  const f = kit.frame(x, z, ry);
  f.box(-0.85, 0, 0, 0.12, 0.42, 0.5, PAL.metalDark);
  f.box(0.85, 0, 0, 0.12, 0.42, 0.5, PAL.metalDark);
  for (const sz of [-0.16, 0, 0.16]) f.box(0, 0.42, sz, 2, 0.07, 0.13, PAL.wood);
  for (const y of [0.56, 0.74]) f.box(0, y, -0.22, 2, 0.12, 0.05, PAL.wood);
  for (const sx of [-0.85, 0.85]) f.box(sx, 0.42, -0.24, 0.08, 0.5, 0.06, PAL.metalDark, { cast: false });
  f.collide(0, 0, 2, 0.55);
}

export function billboard(kit, x, y, z, ry, w = 6, h = 3) {
  const f = kit.frame(x, z, ry);
  f.box(-w / 3, y, 0, 0.2, 2.2, 0.2, PAL.metalDark);
  f.box(w / 3, y, 0, 0.2, 2.2, 0.2, PAL.metalDark);
  f.box(0, y + 2.2, 0, w, h, 0.2, 0x3c3f45);
  f.box(0, y + 2.35, 0.11, w - 0.3, h - 0.3, 0.02, kit.pick([0x9a6b5a, 0x6c7f95, 0xb59a62]), { cast: false });
}

/**
 * City building with window grids, storefront and rooftop clutter.
 * Detail only on +x / +z faces (the only ones the fixed camera sees).
 */
export function building(kit, x, z, w, d, h, color, o = {}) {
  kit.beginGroup(); // the whole building (walls, windows, signs, roof clutter) fades as one
  buildingParts(kit, x, z, w, d, h, color, o);
  kit.endGroup();
}

function buildingParts(kit, x, z, w, d, h, color, o) {
  const c = kit.vary(color, 0.05);
  kit.box(x, 0, z, w, h, d, c, { solid: true });
  // Storefront band
  const shop = kit.vary(0x6b625a, 0.1);
  kit.box(x, 0, z + d / 2 + 0.05, w - 0.6, 2.6, 0.1, shop, { cast: false });
  kit.box(x + w / 2 + 0.05, 0, z, 0.1, 2.6, d - 0.6, shop, { cast: false });
  kit.box(x, 0.3, z + d / 2 + 0.11, w - 1.6, 1.9, 0.04, PAL.glassDark, { cast: false });
  kit.box(x + w / 2 + 0.11, 0.3, z, 0.04, 1.9, d - 1.6, PAL.glassDark, { cast: false });
  if (o.awning ?? kit.chance(0.4)) {
    const ac = kit.pick([0x9b4a3f, 0x3f6a8a, 0x5f7f5a, 0xb08a3a]);
    if (kit.chance(0.5)) kit.box(x, 2.6, z + d / 2 + 0.6, w - 1.2, 0.18, 1.2, ac, { rx: 0.18 });
    else kit.box(x + w / 2 + 0.6, 2.6, z, 1.2, 0.18, d - 1.2, ac, { rz: -0.18 });
  }
  // Windows: rows of panes per floor on both visible faces, each with a sill.
  const glassBroken = 0x4a515c;
  const sill = shade(c, 0.86);
  for (let y = 3.6; y + 1.4 < h - 0.6; y += 3) {
    const nz = Math.max(1, Math.floor((w - 1.2) / 2.6));
    const sz = (w - 1.2) / nz;
    for (let i = 0; i < nz; i++) {
      const px = x - (w - 1.2) / 2 + sz * (i + 0.5);
      const g = kit.chance(0.12) ? glassBroken : PAL.glass;
      if (litWindow(kit)) kit.box(px, y, z + d / 2 + 0.04, sz - 0.7, 1.4, 0.08, kit.look.windowColor, { cast: false, grad: false, glow: true });
      else kit.box(px, y, z + d / 2 + 0.04, sz - 0.7, 1.4, 0.08, g, { cast: false, grad: false });
      kit.box(px, y - 0.12, z + d / 2 + 0.09, sz - 0.5, 0.1, 0.18, sill, { cast: false, grad: false });
      wallUnit(kit, px, y, z + d / 2, 'z');
    }
    const nx = Math.max(1, Math.floor((d - 1.2) / 2.6));
    const sx = (d - 1.2) / nx;
    for (let i = 0; i < nx; i++) {
      const pz = z - (d - 1.2) / 2 + sx * (i + 0.5);
      const g = kit.chance(0.12) ? glassBroken : PAL.glass;
      if (litWindow(kit)) kit.box(x + w / 2 + 0.04, y, pz, 0.08, 1.4, sx - 0.7, kit.look.windowColor, { cast: false, grad: false, glow: true });
      else kit.box(x + w / 2 + 0.04, y, pz, 0.08, 1.4, sx - 0.7, g, { cast: false, grad: false });
      kit.box(x + w / 2 + 0.09, y - 0.12, pz, 0.18, 0.1, sx - 0.5, sill, { cast: false, grad: false });
      wallUnit(kit, x + w / 2, y, pz, 'x');
    }
  }
  storefront(kit, x, z, w, d, h, c);
  // Cornice + rooftop clutter (seen from above by the iso camera).
  const oh = corniceOverhang(h);
  kit.box(x, h, z, w + oh * 2, 0.35, d + oh * 2, kit.vary(c, 0.1), { grad: false });
  const roofY = h + 0.35;
  const ac = 1 + Math.floor(kit.rand() * 3);
  for (let i = 0; i < ac; i++) {
    kit.box(x + kit.range(-w / 3, w / 3), roofY, z + kit.range(-d / 3, d / 3), kit.range(0.9, 1.6), 0.8, kit.range(0.9, 1.6), PAL.metal);
  }
  if (kit.chance(0.4)) {
    const tx = x + kit.range(-w / 4, w / 4);
    const tz = z + kit.range(-d / 4, d / 4);
    kit.box(tx, roofY, tz, 1.6, 0.82, 1.6, PAL.metalDark); // 2 cm above the 0.8 AC units: equal tops z-fight
    kit.cyl(tx, roofY + 0.8, tz, 0.9, 1.6, PAL.wood, { seg: 8 });
    kit.cyl(tx, roofY + 2.4, tz, 0.95, 0.4, PAL.metalDark, { seg: 8, rt: 0.1 });
  }
  if (o.billboard ?? kit.chance(0.15)) billboard(kit, x, roofY, z, kit.chance(0.5) ? 0 : Math.PI / 2, Math.min(w, 7), 2.6);
}

/**
 * Cornice/parapet overhang, 15-18 cm picked from the building height (no rng). Neighbors with
 * flush walls would otherwise get cornice faces in the same plane and z-fight.
 */
const corniceOverhang = (h) => 0.15 + ((h * 37) % 1) * 0.03;

/** Scale a hex color's brightness (no randomness: safe inside layout code). */
const shade = (hex, f) => {
  const ch = (v) => Math.min(255, Math.round(v * f));
  return (ch((hex >> 16) & 255) << 16) | (ch((hex >> 8) & 255) << 8) | ch(hex & 255);
};

/** Street-level detail on the two visible faces (deco stream: never moves the layout). */
function storefront(kit, x, z, w, d, h, c) {
  const { deco } = kit;
  const detail = { cast: false, grad: false };
  const faces = [
    // [center along face, face plane, half length, axis]
    { cx: x, cz: z + d / 2, len: w, ax: 'z' },
    { cx: x + w / 2, cz: z, len: d, ax: 'x' },
  ];
  const signColors = [0x9b4a3f, 0x3f6a8a, 0x5f7f5a, 0xb08a3a, 0x6b4a6a, 0x2f3a40];
  for (const fc of faces) {
    const along = (t, out, y, len, hgt, th, col, o = {}) => (fc.ax === 'z'
      ? kit.box(fc.cx + t, y, fc.cz + out, len, hgt, th, col, { ...detail, ...o })
      : kit.box(fc.cx + out, y, fc.cz + t, th, hgt, len, col, { ...detail, ...o }));
    // Shop sign over the window band.
    if (deco.chance(0.75)) {
      const sl = Math.min(fc.len - 1.4, deco.range(2.5, 6));
      const st = deco.range(-(fc.len - sl) / 2 + 0.7, (fc.len - sl) / 2 - 0.7);
      along(st, 0.16, 2.62, sl, 0.55, 0.1, deco.pick(signColors));
      along(st, 0.22, 2.74, sl * 0.7, 0.18, 0.02, 0xd8d3c8);
    }
    // Door: dark recess with a frame.
    const dt = deco.range(-fc.len / 2 + 1.4, fc.len / 2 - 1.4);
    along(dt, 0.14, 0, 1.1, 2.15, 0.04, 0x1f2124);
    along(dt, 0.15, 2.15, 1.3, 0.1, 0.06, PAL.metalDark);
    // Roll-down shutter half closed over part of the glass.
    if (deco.chance(0.45)) {
      const sl = Math.min(fc.len - 2, deco.range(2, 4));
      const st = deco.range(-(fc.len - sl) / 2 + 1, (fc.len - sl) / 2 - 1);
      const sh = deco.range(0.9, 2);
      // Top at 2.22 (not 2.2) so it never shares the window glass top face; ribs 2 cm shorter
      // so their ends are not flush with the shutter's ends (both would z-fight).
      along(st, 0.15, 2.22 - sh, sl, sh, 0.05, 0x8e9196);
      for (let k = 2.2 - sh + 0.15; k < 2.2; k += 0.22) along(st, 0.18, k, sl - 0.02, 0.03, 0.02, 0x6c6f74);
    }
    // Drainpipe at the corner of the visible faces.
    if (fc.ax === 'z') kit.cyl(x + w / 2 - 0.25, 0, z + d / 2 + 0.15, 0.07, h, PAL.metalDark, { seg: 6, cast: false, grad: false });
  }
  // Parapet lip on the visible roof edges.
  // Outer edge follows the cornice overhang (oh), so neighbors' lips never share a plane.
  const lip = corniceOverhang(h) - 0.1;
  const oh = lip + 0.1;
  kit.box(x, h + 0.35, z + d / 2 + lip, w + oh * 2, 0.3, 0.2, shade(c, 0.92), detail);
  kit.box(x + w / 2 + lip, h + 0.35, z, 0.2, 0.3, d + oh * 2, shade(c, 0.92), detail);
}

/** Occasional AC unit / flower box under a window (deco stream). */
function wallUnit(kit, px, y, face, ax) {
  const { deco } = kit;
  if (!deco.chance(0.12)) return;
  const ac = deco.chance(0.6);
  const [w, hgt, dep, col] = ac ? [0.8, 0.55, 0.45, 0xb9b6ae] : [1.1, 0.25, 0.3, 0x6a4f3c];
  const yy = ac ? y - 0.75 : y - 0.35;
  // ax 'z': px = position along x, face = wall plane z. ax 'x': px = wall plane x, face =
  // position along z (that is how buildingParts calls it). The 'x' branch once swapped the two
  // and dropped units 20+ m away from their building, stretching its fade bounds over the map.
  if (ax === 'z') kit.box(px + (ac ? deco.range(-0.3, 0.3) : 0), yy, face + dep / 2 + 0.05, w, hgt, dep, col, { cast: true, grad: false });
  else kit.box(px + dep / 2 + 0.05, yy, face + (ac ? deco.range(-0.3, 0.3) : 0), dep, hgt, w, col, { cast: true, grad: false });
}

const litWindow = (kit) => !!kit.look.litWindows && kit.deco.chance(kit.look.litWindows);

/** Fill a rectangular city block with a sidewalk, curb and 1-2 buildings (alley between). */
export function cityBlock(kit, minX, maxX, minZ, maxZ, o = {}) {
  const w = maxX - minX;
  const d = maxZ - minZ;
  kit.flat((minX + maxX) / 2, (minZ + maxZ) / 2, w, d, kit.vary(PAL.sidewalk, 0.04), { layer: 1 });
  kit.box((minX + maxX) / 2, 0, maxZ - 0.1, w, 0.16, 0.2, PAL.curb, { cast: false, grad: false });
  kit.box(maxX - 0.1, 0, (minZ + maxZ) / 2, 0.2, 0.16, d, PAL.curb, { cast: false, grad: false });
  const inset = o.inset ?? 2;
  const bx0 = minX + inset;
  const bx1 = maxX - inset;
  const bz0 = minZ + inset;
  const bz1 = maxZ - inset;
  const hMin = o.hMin ?? 6;
  const hMax = o.hMax ?? 15;
  const split = o.split ?? kit.chance(0.6);
  const alley = 3;
  if (split && bx1 - bx0 > 12 && bx1 - bx0 >= bz1 - bz0) {
    const cut = kit.range(bx0 + 5, bx1 - 5 - alley);
    building(kit, (bx0 + cut) / 2, (bz0 + bz1) / 2, cut - bx0, bz1 - bz0, kit.range(hMin, hMax), kit.pick(PAL.buildings));
    building(kit, (cut + alley + bx1) / 2, (bz0 + bz1) / 2, bx1 - cut - alley, bz1 - bz0, kit.range(hMin, hMax), kit.pick(PAL.buildings));
  } else if (split && bz1 - bz0 > 12) {
    const cut = kit.range(bz0 + 5, bz1 - 5 - alley);
    building(kit, (bx0 + bx1) / 2, (bz0 + cut) / 2, bx1 - bx0, cut - bz0, kit.range(hMin, hMax), kit.pick(PAL.buildings));
    building(kit, (bx0 + bx1) / 2, (cut + alley + bz1) / 2, bx1 - bx0, bz1 - cut - alley, kit.range(hMin, hMax), kit.pick(PAL.buildings));
  } else {
    building(kit, (bx0 + bx1) / 2, (bz0 + bz1) / 2, bx1 - bx0, bz1 - bz0, kit.range(hMin, hMax), kit.pick(PAL.buildings));
  }
}

// ---------- plaza / park ----------

function deadTreeParts(kit, x, z) {
  kit.box(x, 0, z, 1.6, 0.5, 1.6, PAL.concrete);
  // Soil sits on top of the planter (y 0.5). As a ground decal it was hidden inside the box.
  kit.box(x, 0.5, z, 1.3, 0.02, 1.3, 0x4a4036, { cast: false, grad: false });
  kit.cyl(x, 0.5, z, 0.2, 2.6, 0x5e4c3e, { seg: 6, rt: 0.6 });
  for (let i = 0; i < 3; i++) {
    const a = kit.range(0, Math.PI * 2);
    kit.cyl(x + Math.sin(a) * 0.5, 2.4 + i * 0.3, z + Math.cos(a) * 0.5, 0.07, 1.5, 0x5e4c3e,
      { seg: 5, rt: 0.4, ry: a, rx: 0.8, center: true });
  }
  kit.collide(x, z, 1.6, 1.6);
  // Detail (deco stream): planter rim, thin twigs, dead leaves in the soil and on the ground.
  const { deco } = kit;
  const d = { cast: false, grad: false };
  kit.box(x, 0.5, z + 0.75, 1.62, 0.06, 0.12, shade(PAL.concrete, 1.08), d);
  kit.box(x + 0.75, 0.5, z, 0.12, 0.06, 1.62, shade(PAL.concrete, 1.08), d);
  for (let i = 0; i < 4; i++) {
    const a = deco.range(0, Math.PI * 2);
    kit.cyl(x + Math.sin(a) * 0.9, deco.range(2.9, 3.6), z + Math.cos(a) * 0.9, 0.03, deco.range(0.6, 1), 0x5e4c3e,
      { seg: 4, rt: 0.3, ry: a, rx: deco.range(0.9, 1.3), center: true, cast: false });
  }
  for (let i = 0; i < 5; i++) {
    kit.box(x + deco.range(-0.55, 0.55), 0.52 + i * 0.002, z + deco.range(-0.55, 0.55), 0.12, 0.01, 0.08,
      deco.pick([0x8a6a3e, 0x6e4f34, 0x9a7a4a]), { ...d, ry: deco.range(0, 3) });
  }
  for (let i = 0; i < 6; i++) {
    const a = deco.range(0, Math.PI * 2);
    const r = deco.range(1, 2.2);
    kit.flat(x + Math.sin(a) * r, z + Math.cos(a) * r, 0.14, 0.09, deco.pick([0x8a6a3e, 0x6e4f34, 0x9a7a4a]), { layer: 5, ry: deco.range(0, 3) });
  }
}

export function chair(kit, x, z, ry, fallen = false, color = 0x8a3f3a) {
  if (fallen) {
    const f = kit.frame(x, z, ry);
    f.box(0, 0, 0, 0.45, 0.06, 0.45, color, { cast: false });
    f.box(0, 0, -0.4, 0.45, 0.06, 0.45, color, { cast: false, rx: -0.15 });
    f.box(-0.18, 0.05, 0.25, 0.05, 0.05, 0.45, PAL.metalDark, { cast: false });
    f.box(0.18, 0.05, 0.25, 0.05, 0.05, 0.45, PAL.metalDark, { cast: false });
    return; // fallen chairs are low clutter, walkable
  }
  const f = kit.frame(x, z, ry);
  f.box(-0.18, 0, 0.18, 0.05, 0.45, 0.05, PAL.metalDark, { cast: false });
  f.box(0.18, 0, 0.18, 0.05, 0.45, 0.05, PAL.metalDark, { cast: false });
  f.box(-0.18, 0, -0.18, 0.05, 0.45, 0.05, PAL.metalDark, { cast: false });
  f.box(0.18, 0, -0.18, 0.05, 0.45, 0.05, PAL.metalDark, { cast: false });
  f.box(0, 0.45, 0, 0.46, 0.06, 0.46, color);
  f.box(0, 0.51, -0.21, 0.46, 0.5, 0.05, color);
  f.collide(0, 0, 0.5, 0.5);
}

function cafeTableParts(kit, x, z, umbrella = 'none') {
  kit.cyl(x, 0, z, 0.25, 0.05, PAL.metalDark, { seg: 6, cast: false });
  kit.cyl(x, 0.05, z, 0.04, 0.68, PAL.metalDark, { seg: 5 });
  kit.cyl(x, 0.72, z, 0.45, 0.05, 0xcfc8bb, { seg: 10 });
  const uc = kit.pick([0x9b4a3f, 0x3f6a8a, 0xd8d3c8, 0x5f7f5a]);
  if (umbrella === 'up') {
    kit.cyl(x, 0.77, z, 0.03, 1.6, PAL.metalDark, { seg: 4 });
    kit.cyl(x, 2.0, z, 1.3, 0.5, uc, { seg: 8, rt: 0.02 });
  } else if (umbrella === 'fallen') {
    const a = kit.range(0, Math.PI * 2);
    kit.cyl(x + Math.sin(a) * 1.4, 0.5, z + Math.cos(a) * 1.4, 1.2, 0.5, uc, { seg: 8, rt: 0.02, rx: 1.3, ry: a, center: true });
  }
  kit.collide(x, z, 0.9, 0.9);
}

/** Round advertising column. */
function posterColumnParts(kit, x, z) {
  kit.cyl(x, 0, z, 0.75, 0.3, PAL.metalDark, { seg: 10 });
  kit.cyl(x, 0.3, z, 0.65, 2.8, kit.pick([0xb8a27a, 0x9a6b5a, 0x7f8794]), { seg: 10 });
  kit.cyl(x, 3.1, z, 0.8, 0.4, PAL.metalDark, { seg: 10, rt: 0.5 });
  kit.collide(x, z, 1.4, 1.4);
  // Detail (deco stream). Posters are flat sheets just outside the column (r 0.65) on the
  // two faces the camera sees (+x, +z); depth slots 0.69 / 0.71 so stacked sheets differ.
  const { deco } = kit;
  const d = { cast: false, grad: false };
  const posters = [0x8a2a33, 0xc9a24a, 0x3f4f6a, 0xd8cfb8, 0x6a3f5a];
  for (const [ax, az] of [[1, 0], [0, 1]]) {
    for (let k = 0; k < 2; k++) {
      const out = 0.69 + k * 0.02;
      const y = deco.range(0.7, 1.6);
      const hgt = deco.range(0.7, 1.1);
      const c = deco.pick(posters);
      if (ax) kit.box(x + out, y, z + deco.range(-0.15, 0.15), 0.01, hgt, 0.5, c, d);
      else kit.box(x + deco.range(-0.15, 0.15), y, z + out, 0.5, hgt, 0.01, c, d);
    }
  }
  kit.cyl(x, 2.85, z, 0.68, 0.1, 0xb08a3a, { ...d, seg: 10 }); // brass band
  kit.cyl(x, 3.5, z, 0.08, 0.35, PAL.metalDark, { ...d, seg: 6, rt: 0.2 }); // finial
  for (let i = 0; i < 3; i++) {
    const a = deco.range(0, Math.PI * 2);
    kit.flat(x + Math.sin(a) * deco.range(1, 1.8), z + Math.cos(a) * deco.range(1, 1.8), 0.3, 0.42, deco.pick(posters),
      { layer: 5, ry: deco.range(0, 3) });
  }
}

/** Old-style double lamp post. */
function classicLampParts(kit, x, z, fallen = false) {
  if (fallen) {
    const a = kit.range(0, Math.PI * 2);
    kit.cyl(x + Math.sin(a) * 2, 0.14, z + Math.cos(a) * 2, 0.1, 4, 0x3a3d42, { seg: 6, rx: Math.PI / 2, ry: a, center: true });
    kit.collide(x + Math.sin(a) * 2, z + Math.cos(a) * 2, Math.abs(Math.sin(a)) * 4 + 0.4, Math.abs(Math.cos(a)) * 4 + 0.4);
    return;
  }
  kit.cyl(x, 0, z, 0.22, 0.6, 0x3a3d42, { seg: 6 });
  kit.cyl(x, 0.6, z, 0.08, 3.4, 0x3a3d42, { seg: 6 });
  kit.box(x, 3.8, z, 1.4, 0.08, 0.08, 0x3a3d42);
  for (const s of [-0.65, 0.65]) kit.cyl(x + s, 3.5, z, 0.16, 0.4, 0x6a6d72, { seg: 6, rt: 0.6 });
  kit.collide(x, z, 0.44, 0.44);
  // Detail (deco stream): collars, scroll brackets, globes hanging under the caps, finial.
  const { deco, look } = kit;
  const d = { cast: false, grad: false };
  const iron = 0x3a3d42;
  kit.cyl(x, 0.6, z, 0.13, 0.14, iron, { ...d, seg: 6 });
  kit.cyl(x, 2.3, z, 0.11, 0.12, iron, { ...d, seg: 6 });
  kit.cyl(x, 3.88, z, 0.05, 0.32, iron, { ...d, seg: 5, rt: 0.2 });
  for (const s of [-0.35, 0.35]) kit.box(x + s, 3.55, z, 0.05, 0.3, 0.05, iron, { ...d, rz: s > 0 ? -0.6 : 0.6 });
  const lit = look.lampsOn && deco.chance(look.lampsOn);
  for (const s of [-0.65, 0.65]) {
    const on = lit && deco.chance(0.8);
    kit.box(x + s, 3.16, z, 0.22, 0.32, 0.22, on ? (look.lampColor ?? PAL.lampGlow) : 0xcfc6b2, { ...d, glow: on });
  }
  if (lit) kit.pool(x, z, 3.4, look.lampPool ?? 0xffc27a, 0.5, deco.chance(look.lampFlicker ?? 0) ? 1 : 0);
}

/**
 * Police-style sawhorse barricade, 2 m wide: two posts on foot bars, two red/white striped rails.
 * fallen = the same barricade tipped flat on the ground (rails side by side, posts lying across),
 * not solid. Stripes are separate segments so they read from the iso camera.
 */
export function barricade(kit, x, z, ry, fallen = false) {
  const f = kit.frame(x, z, ry);
  const RED = 0xc4473a;
  const WHITE = 0xe2ddd2;
  const d = { cast: false, grad: false };
  const SEG = 5;
  const segW = 1.9 / SEG;
  // a striped rail along local x, centered on (lz), bottom at y, h tall, t thick
  const rail = (y, lz, h, t, o = {}) => {
    for (let i = 0; i < SEG; i++) {
      const sx = -0.95 + segW * (i + 0.5);
      f.box(sx, y, lz, segW + 0.002, h, t, i % 2 ? WHITE : RED, { ...d, ...o });
    }
  };
  if (fallen) {
    rail(0, -0.16, 0.06, 0.22);
    rail(0, 0.16, 0.06, 0.18);
    for (const sx of [-0.85, 0.85]) {
      f.box(sx, 0, 0.1, 0.07, 0.07, 0.95, PAL.metalDark, d); // posts lying across the rails
      f.box(sx, 0, 0.62, 0.5, 0.05, 0.08, 0x2a2b2e, d); // foot bar, now upright edge-on
    }
    return;
  }
  for (const sx of [-0.85, 0.85]) {
    f.box(sx, 0, 0, 0.07, 0.95, 0.07, PAL.metalDark);
    f.box(sx, 0, 0, 0.1, 0.05, 0.6, 0x2a2b2e, d); // foot bar
  }
  rail(0.68, 0, 0.2, 0.05, { cast: true });
  rail(0.38, 0, 0.16, 0.05);
  f.collide(0, 0, 2, 0.5);
}

export function crates(kit, x, z) {
  const n = 2 + Math.floor(kit.rand() * 3);
  for (let i = 0; i < n; i++) {
    const s = kit.range(0.7, 1.1);
    kit.box(x + kit.range(-0.6, 0.6), i === n - 1 && n > 2 ? 1 : 0, z + kit.range(-0.6, 0.6), s, s, s, kit.vary(PAL.wood, 0.12), { ry: kit.range(0, 1.5) });
  }
  kit.collide(x, z, 1.9, 1.9);
}

export function dumpster(kit, x, z, ry) {
  const f = kit.frame(x, z, ry);
  f.box(0, 0.1, 0, 1.4, 1.2, 2.2, 0x4e6650);
  f.box(0, 1.3, 0, 1.5, 0.1, 2.3, 0x3c4e3e, { rx: 0.12 });
  for (const sz of [-0.8, 0, 0.8]) f.box(0.72, 0.15, sz, 0.05, 1.1, 0.12, 0x3c4e3e, { cast: false, grad: false });
  for (const sz of [-0.9, 0.9]) f.cyl(0.55, 0, sz, 0.1, 0.12, PAL.tire, { seg: 6, cast: false });
  f.box(0.74, 0.9, 0, 0.04, 0.06, 1.6, PAL.metalDark, { cast: false, grad: false });
  f.collide(0, 0, 1.4, 2.2);
}

// ---------- ground decals (deco stream only, never solid) ----------
// Flat or very low parts merged into the chunk meshes: free in draw calls, they break the
// flat ground into hand-painted layers (cracks, stains, ash, weeds, litter).

/** Low mound of ash piled against something, long axis along yaw. */
export function ashDrift(kit, x, z, len = 2, yaw = 0, color = 0xb9b3a8) {
  const { deco } = kit;
  const n = 2 + Math.floor(deco.rand() * 2);
  for (let i = 0; i < n; i++) {
    const s = 1 - i * 0.3;
    kit.box(x + deco.range(-0.2, 0.2), 0, z + deco.range(-0.2, 0.2), len * s * deco.range(0.35, 0.55), (0.05 + 0.05 * s) * deco.range(0.8, 1.2), len * s,
      deco.vary(color, 0.05), { ry: yaw + deco.range(-0.3, 0.3), cast: false, grad: false });
  }
}

/** Zigzag crack decal (a few thin dark strips). */
export function crack(kit, x, z, len = 3, color = 0x2c2c2e) {
  const { deco } = kit;
  let a = deco.range(0, Math.PI * 2);
  let px = x;
  let pz = z;
  const seg = 4 + Math.floor(deco.rand() * 4);
  for (let i = 0; i < seg; i++) {
    const l = (len / seg) * deco.range(0.7, 1.3);
    a += deco.range(-0.7, 0.7);
    const nx = px + Math.sin(a) * l;
    const nz = pz + Math.cos(a) * l;
    kit.flat((px + nx) / 2, (pz + nz) / 2, deco.range(0.04, 0.08), l + 0.05, color, { layer: 4, ry: a });
    if (deco.chance(0.25)) {
      const b = a + (deco.chance(0.5) ? 1 : -1) * deco.range(0.6, 1.2);
      const bl = l * 0.6;
      kit.flat(nx + Math.sin(b) * bl / 2, nz + Math.cos(b) * bl / 2, 0.05, bl, color, { layer: 4, ry: b });
    }
    px = nx;
    pz = nz;
  }
}

/** Dark irregular stain (oil, burn mark, water). */
export function stain(kit, x, z, r = 0.8, color = 0x2f2d2b) {
  const { deco } = kit;
  const y = kit.decalY();
  for (let i = 0; i < 3; i++) {
    kit.cyl(x + deco.range(-r, r) * 0.4, y + i * 0.0008, z + deco.range(-r, r) * 0.4, r * deco.range(0.5, 1), 0.02,
      deco.vary(color, 0.08), { seg: 7, ry: deco.range(0, 3), cast: false, grad: false });
  }
}

/** Tuft of dry weeds pushing out of a crack. */
export function weeds(kit, x, z, color = 0x7d7a52) {
  const { deco } = kit;
  const n = 3 + Math.floor(deco.rand() * 4);
  for (let i = 0; i < n; i++) {
    const h = deco.range(0.18, 0.42);
    kit.box(x + deco.range(-0.18, 0.18), 0, z + deco.range(-0.18, 0.18), 0.04, h, 0.04, deco.vary(color, 0.15),
      { rx: deco.range(-0.5, 0.5), rz: deco.range(-0.5, 0.5), ry: deco.range(0, 3), cast: false, grad: true });
  }
}

/**
 * A dropped leaflet. One sheet a spot (user, 18 Dec: too much paper on the ground; the loose
 * scraps that blow are world/windPaper.js). The random draws of the old 2-4 sheets are kept so
 * the rest of the deco layout does not move.
 */
export function litter(kit, x, z, color = 0xd9d3c4) {
  const { deco } = kit;
  const n = 2 + Math.floor(deco.rand() * 3);
  for (let i = 0; i < n; i++) {
    const a = [x + deco.range(-0.8, 0.8), z + deco.range(-0.8, 0.8), deco.range(0.22, 0.36), deco.range(0.28, 0.42),
      deco.vary(color, 0.1), { layer: 5, ry: deco.range(0, Math.PI) }];
    if (i === 0) kit.flat(...a);
  }
}

/** Shallow puddle: dark wet patch with a lighter sheen where it catches the light. */
export function puddle(kit, x, z, r = 1) {
  const { deco } = kit;
  const y = kit.decalY();
  kit.cyl(x, y, z, r, 0.02, deco.vary(0x2c3438, 0.06), { seg: 9, ry: deco.range(0, 3), cast: false, grad: false });
  kit.cyl(x + deco.range(-0.3, 0.3) * r, y + 0.0008, z + deco.range(-0.3, 0.3) * r, r * deco.range(0.6, 0.85), 0.02, 0x3e4b52,
    { seg: 8, ry: deco.range(0, 3), cast: false, grad: false });
  kit.cyl(x + r * 0.35, y + 0.0016, z - r * 0.2, r * 0.25, 0.02, 0x7d8e96, { seg: 6, cast: false, grad: false });
}
