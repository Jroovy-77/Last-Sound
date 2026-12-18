// Pure map data (no three.js), so the layouts can be unit tested.
// A map is a flat list of primitive parts plus axis-aligned box colliders.
// The renderer later merges parts into a few chunk meshes (see level.js).
//
// Coordinates: x/z in meters, map spans [-size/2, size/2], y up, y of a part = its BOTTOM.
// The camera is fixed at +x/+z looking toward -x/-z, so only the +x and +z faces of
// buildings are ever seen: detail (windows, signs) goes on those faces only.

/**
 * @typedef {{k:'box'|'cyl', x:number,y:number,z:number, w:number,h:number,d:number,
 *   rx:number, ry:number, rz:number, c:number, cast:boolean, glow:boolean, grad:boolean,
 *   seg?:number, rt?:number}} Part
 * @typedef {{minX:number,maxX:number,minZ:number,maxZ:number}} Collider
 */

function varyWith(rand, hex, amt) {
  const f = 1 + (rand() * 2 - 1) * amt;
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
}

export function createKit(seed = 1, size = 120) {
  /** @type {Part[]} */
  const parts = [];
  /** @type {Collider[]} */
  const colliders = [];
  const reserved = [];
  /** Additive light pools on the floor: {x, z, r, c, i (intensity), flicker}. One draw call. */
  const pools = [];
  // Fade groups: every part added between beginGroup()/endGroup() gets the same gid (1-based),
  // so the renderer can ghost a whole building at once when it hides the kid.
  let gid = 0;
  let groupCount = 0;
  let s = seed % 2147483647 || 1;

  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const range = (a, b) => a + rand() * (b - a);
  const chance = (p) => rand() < p;
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  // Separate random stream for decoration (decals, lit windows, tail lights). Using it never
  // shifts the layout stream above, so adding detail can't move cars, walls or colliders.
  let ds = (seed * 7 + 7777) % 2147483647 || 1;
  const drand = () => (ds = (ds * 16807) % 2147483647) / 2147483647;
  const deco = {
    rand: drand,
    range: (a, b) => a + drand() * (b - a),
    chance: (p) => drand() < p,
    pick: (arr) => arr[Math.floor(drand() * arr.length)],
    vary: (hex, amt = 0.08) => varyWith(drand, hex, amt),
  };

  /** Brightness jitter so repeated props don't look stamped. */
  const vary = (hex, amt = 0.08) => varyWith(rand, hex, amt);

  /** AABB of a w x d rectangle rotated by ry around its center, optionally shrunk. */
  function collide(x, z, w, d, ry = 0, shrink = 0) {
    const c = Math.abs(Math.cos(ry));
    const sn = Math.abs(Math.sin(ry));
    const hw = Math.max(0.05, (w * c + d * sn) / 2 - shrink);
    const hd = Math.max(0.05, (w * sn + d * c) / 2 - shrink);
    const col = { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
    colliders.push(col);
    return col;
  }

  function add(k, x, y, z, w, h, d, c, o = {}) {
    const part = {
      k, x, y: o.center ? y - h / 2 : y, z, w, h, d,
      rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0,
      c, cast: o.cast ?? h > 0.45, glow: !!o.glow, grad: o.grad ?? h > 0.45, gid,
    };
    if (k === 'cyl') {
      part.seg = o.seg || 8;
      part.rt = o.rt ?? 1;
    }
    parts.push(part);
    if (o.solid) collide(x, z, w, d, o.ry || 0, o.shrink || 0);
    return part;
  }

  const box = (x, y, z, w, h, d, c, o) => add('box', x, y, z, w, h, d, c, o);
  /** Cylinder of radius r (w = d = 2r). o.rt = top radius ratio (0 = cone). */
  const cyl = (x, y, z, r, h, c, o) => add('cyl', x, y, z, r * 2, h, r * 2, c, o);
  // Decals on the same layer overlap at random. If two tops sat at exactly the same height
  // they would z-fight (flicker). Each decal gets its own tiny lift (cycles through 8 slots of
  // 1.5 mm, always below the next layer's 12 mm), so any two overlapping decals differ.
  let decalSeq = 0;
  const decalLift = () => (decalSeq++ % 8) * 0.0015;
  /** Base height for a raised floor decal (stains, puddles): 16 mm + its own lift slot. */
  const decalY = () => 0.016 + (decalSeq++ % 12) * 0.0025;

  /** Flat ground decal. layer orders stacked decals; decalLift keeps equal layers apart. */
  const flat = (x, z, w, d, c, o = {}) =>
    add('box', x, (o.layer || 0) * 0.012 + decalLift(), z, w, 0.02, d, c, { ry: o.ry, cast: false, grad: false });

  /**
   * Local frame for props built around a pivot with a yaw.
   * Local +z is the prop's "forward" (length axis).
   */
  function frame(px, pz, ry = 0) {
    const cs = Math.cos(ry);
    const sn = Math.sin(ry);
    const to = (lx, lz) => [px + lx * cs + lz * sn, pz - lx * sn + lz * cs];
    return {
      to,
      yaw: ry,
      box(lx, y, lz, w, h, d, c, o = {}) {
        const [x, z] = to(lx, lz);
        return box(x, y, z, w, h, d, c, { ...o, ry: ry + (o.ry || 0) });
      },
      cyl(lx, y, lz, r, h, c, o = {}) {
        const [x, z] = to(lx, lz);
        return cyl(x, y, z, r, h, c, { ...o, ry: ry + (o.ry || 0) });
      },
      collide(lx, lz, w, d, shrink = 0) {
        const [x, z] = to(lx, lz);
        return collide(x, z, w, d, ry, shrink);
      },
    };
  }

  /** Mark an area that random props must keep clear (spawn, exits, paths). */
  function reserve(x, z, w, d) {
    reserved.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

  /** True if a w x d rect at x,z hits no reserved zone and (optionally) no collider. */
  function isFree(x, z, w, d, { colliders: checkColliders = true, reserves = true, pad = 0 } = {}) {
    const r = { minX: x - w / 2 - pad, maxX: x + w / 2 + pad, minZ: z - d / 2 - pad, maxZ: z + d / 2 + pad };
    const half = size / 2;
    if (r.minX < -half || r.maxX > half || r.minZ < -half || r.maxZ > half) return false;
    if (reserves) for (const q of reserved) if (overlap(r, q)) return false;
    if (checkColliders) for (const q of colliders) if (overlap(r, q)) return false;
    return true;
  }

  /** Soft glowing disc on the floor (lamp light, exit light). Not part of any chunk mesh. */
  const pool = (x, z, r, c, i = 1, flicker = 0) => pools.push({ x, z, r, c, i, flicker });
  /** A small light that blinks slowly (the amber of a dead traffic light): {x, y, z, c}. */
  const blinkers = [];
  const blink = (x, y, z, c) => blinkers.push({ x, y, z, c });

  // Groups nest: a prop grouped on its own inside a building's group restores the building's
  // gid when it ends, so the rest of the building stays in its group.
  const groupStack = [];
  const beginGroup = () => {
    groupStack.push(gid);
    gid = ++groupCount;
  };
  const endGroup = () => (gid = groupStack.pop() ?? 0);

  // Per-stage look switches read by the prop recipes (e.g. look.tailLights = 0.15).
  // Empty by default, so stages that don't set them build exactly as before.
  const look = {};

  return {
    parts, colliders, pools, size, rand, range, chance, pick, vary, box, cyl, flat, frame, collide, reserve, isFree,
    deco, pool, blink, blinkers, look, beginGroup, endGroup, decalY,
  };
}

/**
 * Turn a stage definition into renderable + collidable data.
 * def.build(kit) returns { spawn:{x,z}, exits:[{x,z}] }.
 */
export function generateMap(def) {
  const size = def.size ?? 120;
  const kit = createKit(def.seed ?? 1, size);
  const layout = def.build(kit);

  // Perimeter walls just outside the play area (the kid can't walk into the fog forever).
  // Split into 30 m pieces so each lands in its own render chunk and culls on its own.
  // The far walls (-x, -z) are behind everything from the camera, so they may be taller.
  const half = size / 2;
  const T = 1;
  const H = def.env.edgeHeight ?? 2.5;
  const HF = def.env.edgeHeightFar ?? H;
  const ec = def.env.edgeColor ?? 0x5a5a5d;
  const seg = 30;
  for (let t = -half; t < half; t += seg) {
    const c = t + seg / 2;
    kit.box(-half - T / 2, 0, c, T, HF, seg, ec, { solid: true });
    kit.box(half + T / 2, 0, c, T, H, seg, ec, { solid: true });
    kit.box(c, 0, -half - T / 2, seg, HF, T, ec, { solid: true });
    kit.box(c, 0, half + T / 2, seg, H, T, ec, { solid: true });
  }

  return {
    id: def.id,
    groups: groupBounds(kit.parts),
    name: def.name,
    size,
    env: def.env,
    parts: kit.parts,
    colliders: kit.colliders,
    pools: kit.pools,
    blinkers: kit.blinkers,
    spawn: layout.spawn,
    exits: layout.exits,
    boss: layout.boss ?? null, // boss zone only: {x, z, y, stage, arena}
  };
}

/**
 * World AABB per fade group (index gid - 1): {minX, maxX, minZ, maxZ, top}.
 * Uses each part's yaw-rotated footprint (tilts ignored), good enough for occlusion tests.
 */
export function groupBounds(parts) {
  const out = [];
  for (const p of parts) {
    if (!p.gid) continue;
    let g = out[p.gid - 1];
    if (!g) g = out[p.gid - 1] = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, top: 0 };
    // Footprint of the box rotated by ry (exact for yaw; rx/rz tilt ignored). A plain
    // max(w, d) radius inflated thin wall signs into big squares around the kid.
    const c = Math.abs(Math.cos(p.ry));
    const s = Math.abs(Math.sin(p.ry));
    const hx = (p.w * c + p.d * s) / 2;
    const hz = (p.w * s + p.d * c) / 2;
    g.minX = Math.min(g.minX, p.x - hx);
    g.maxX = Math.max(g.maxX, p.x + hx);
    g.minZ = Math.min(g.minZ, p.z - hz);
    g.maxZ = Math.max(g.maxZ, p.z + hz);
    g.top = Math.max(g.top, p.y + p.h);
  }
  return out;
}
