import * as THREE from 'three';
import { FX_LAYER } from './outline.js';
import { MINIBOSS } from '../config.js';

// Miniboss moves in white air (monster colour, docs: last-sound-vfx-style): AIR + white cores over
// ink/grey dust for contrast. No red in the moves (boss only), no instrument colours, no RUST. The one
// exception is the idle aura: deep red ember smoke at its feet (user, 18 Dec), soft and low, never a
// sharp ring or line, so it never reads as a red warning.
//   The Hush  - sweep: a wide sector on the floor with a bright line wiping toward `side`, then a
//               thick air sweep that wipes the same way and leaves a fading arc mark.
//   Iron Bellow - storm: a faint ring round the kid, a wind spiral on its body while it rolls, and a
//               trail band that covers exactly the rolled arc, then a dash lane, dash and daze.
// Floor pieces copy bossTell.js: lifted to Y, no depth write, negative polygonOffset, FX_LAYER.
// Each floor piece is a pair: an ink silhouette (normal blend) under an additive air layer, so the
// white reads on light and dark floors. Pools are warmed at creation; nothing is made per move.
// Animation runs on the sim clock (kit.glow.time, advanced by vfx.update), so a paused game holds still.

const AIR = 0xf4f2ee;
const WHITE = 0xffffff;
const INK = 0x0b0910;
const SMOKE = 0x1a1620;
const GREY = 0x3a3028;
const EMBER_SMOKE = 0x8a2116; // idle aura: deep red smoke (normal blend; darker read as black on the street)
const EMBER = 0xff5a2e; // idle aura: sparks rising out of it (additive, white core)
const Y = 0.1; // same lift as bossTell: above the arena floor decals
const DOT = 1;
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

const VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Shared tail: the same shape gives the ink silhouette (uInk = 1) or the additive air (uInk = 0).
const OUT = /* glsl */ `
  if (uInk > 0.5) {
    if (inkA <= 0.002) discard;
    gl_FragColor = vec4(vec3(0.043, 0.035, 0.063), inkA);
  } else {
    if (airA <= 0.002) discard;
    gl_FragColor = vec4(mix(uAir, vec3(1.0), clamp(hot, 0.0, 1.0)), airA);
  }
`;

// Sector: local +Z = dir, angle 0 forward, + toward local +X (= -side). The wipe runs +half -> -half.
// uMode 0 = tell (fill, rim, wipe line, flash), 1 = the arc mark left after the sweep.
const SECTOR_FRAG = /* glsl */ `
  uniform vec3 uAir;
  uniform float uInk, uTime, uT0, uLife, uFlash, uHalf, uRange, uMode;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float ang = atan(vP.x, vP.y);
    float ea = abs(ang);
    float t = uTime - uT0;
    float p = clamp(t / uLife, 0.0, 1.0);
    // waveform outer edge (sound, not a clean geometric rim)
    float edge = 1.0 + (0.008 * sin(ang * 23.0 + uTime * 9.0) + 0.005 * sin(ang * 51.0 - uTime * 14.0)) * (1.0 - uMode * 0.5);
    float dr = (edge - r) * uRange;            // metres inside the outer rim
    float ds = (uHalf - ea) * max(r, 0.05) * uRange; // metres inside a side edge
    if (dr < -0.14 || ds < -0.12) discard;
    float inside = step(0.0, dr) * step(0.0, ds);
    float rim = inside * (1.0 - smoothstep(0.16, 0.26, dr));
    float sideL = inside * (1.0 - smoothstep(0.05, 0.1, ds)) * smoothstep(0.04, 0.2, r);
    float airA;
    float inkA;
    float hot;
    if (uMode < 0.5) {
      float fin = smoothstep(0.0, 0.08, t);
      float w = mix(uHalf, -uHalf, p);
      float dl = (ang - w) * max(r, 0.05) * uRange; // > 0 = already wiped
      float line = (1.0 - smoothstep(0.06, 0.16, abs(dl))) * smoothstep(0.06, 0.3, r) * inside;
      float wash = step(0.0, dl) * exp(-dl / 1.4) * 0.3 * inside;
      float ph = fract(r * uRange / 1.3 - uTime * 1.6); // faint arcs riding outward
      float arcs = (1.0 - smoothstep(0.0, 0.12, ph)) * 0.14 * smoothstep(0.15, 0.4, r) * inside;
      float fk = clamp((t - (uLife - uFlash)) / max(uFlash, 0.001), 0.0, 1.0);
      float pulse = 0.65 + 0.35 * sin(uTime * 38.0);
      float fill = inside * (0.04 + 0.05 * p + fk * 0.2 * pulse); // light wash, not a sheet
      airA = max(fill + arcs * 0.7 + wash * 0.7, max(rim * (0.85 + 0.15 * fk), max(sideL * 0.85, line))) * fin;
      // ink outline round the whole sector (both straight edges + the arc), only a whisper inside
      float edgeInk = max(rim, sideL);
      inkA = (1.0 - inside) * 0.85 + inside * (edgeInk * 0.55 + 0.05);
      inkA *= fin;
      hot = max(rim, line) * 0.8 + fk * pulse * 0.6;
    } else {
      // the mark: a dry brush crescent along the rim that breaks up as it fades
      float band = inside * smoothstep(0.62, 0.8, r);
      // bristles: thin lanes along the arc, each broken into long strokes that dry out as it fades
      float lane = floor(r * uRange * 11.0);
      float along = ang * r * uRange / 1.6 + fract(sin(lane * 7.3) * 91.1) * 4.0;
      float n = fract(sin(lane * 91.7 + floor(along) * 13.1) * 43758.5);
      float dry = step(p * 0.9, n * (0.6 + 0.4 * fract(along)));
      airA = (band * 0.42 + rim * 0.5) * (1.0 - p) * dry;
      inkA = band * 0.35 * (1.0 - p);
      hot = rim * 0.5;
    }
    ${OUT}
  }
`;

// Storm ring tell: a thin waveform rim at uR (m) with a dashed echo turning just outside it.
const RING_FRAG = /* glsl */ `
  uniform vec3 uAir;
  uniform float uInk, uTime, uT0, uLife, uR, uOuter;
  varying vec2 vP;
  void main() {
    float rr = length(vP) * uOuter;
    float ang = atan(vP.y, vP.x);
    float t = uTime - uT0;
    float fin = smoothstep(0.0, 0.25, t);
    float d = rr - uR - 0.05 * sin(ang * floor(uR * 2.6) + uTime * 6.0);
    float rim = 1.0 - smoothstep(0.05, 0.11, abs(d));
    float dash = step(0.45, fract(ang * 36.0 / 6.28318 + uTime * 0.4)) * (1.0 - smoothstep(0.02, 0.05, abs(d - 0.34)));
    float fk = clamp((t - (uLife - 0.25)) / 0.25, 0.0, 1.0) * step(t, uLife + 0.15);
    float pulse = 0.75 + 0.25 * sin(uTime * 7.0);
    float airA = (rim * (0.5 + 0.2 * pulse + fk * 0.35) + dash * 0.4) * fin;
    float inkA = (1.0 - smoothstep(0.14, 0.2, abs(d))) * 0.5 * fin;
    float hot = rim * (0.4 + fk * 0.6);
    ${OUT}
  }
`;

// Storm trail: the band (centre line uR, width uThick) over the arc rolled from uA0 in uSign,
// angle = atan2(z, x) like minibossSkills.js. Ragged waveform edges, wind dashes running in uSign.
const TRAIL_FRAG = /* glsl */ `
  uniform vec3 uAir;
  uniform float uInk, uTime, uR, uOuter, uThick, uA0, uSign, uSwept;
  varying vec2 vP;
  void main() {
    float rr = length(vP) * uOuter;
    float ang = atan(vP.y, vP.x);
    float dd = mod(uSign * (ang - uA0), 6.28318);
    float full = step(6.2831, uSwept);
    if (full < 0.5 && dd > uSwept) discard;
    float hd = full > 0.5 ? 99.0 : (uSwept - dd) * uR; // metres behind the head
    // whole numbers of waves / dashes round the ring, so nothing tears where atan wraps at +-pi
    float hw = uThick * 0.5 + 0.07 * sin(ang * floor(uR * 3.1) + uTime * 11.0) + 0.04 * sin(ang * floor(uR * 7.3) - uTime * 17.0);
    float off = rr - uR;
    float d = abs(off);
    float inside = step(d, hw);
    float edgeL = inside * (1.0 - smoothstep(0.05, 0.12, hw - d));
    float lane = floor(off / 0.2);
    float dashes = max(1.0, floor(6.28318 * uR / 1.7));
    float dashLen = 6.28318 * uR / dashes;
    float ph = fract(uSign * ang / 6.28318 * dashes - uTime * 7.0 / dashLen + fract(sin(lane * 12.9) * 437.5));
    float streak = inside * step(ph, 0.55) * (ph / 0.55) * sin(fract(off / 0.2) * 3.14159) * (1.0 - smoothstep(0.3, 0.9, d / max(hw, 0.01)) * 0.5);
    float head = 1.0 - smoothstep(0.0, 2.5, hd);
    float shimmer = 0.85 + 0.15 * sin(uTime * 16.0 + ang * floor(uR));
    float airA = max(inside * (0.26 + head * 0.3) + streak * 0.75, edgeL * 0.95) * shimmer;
    float inkA = (1.0 - smoothstep(hw + 0.08, hw + 0.16, d)) * (0.62 - inside * 0.3);
    float hot = edgeL * 0.7 + streak * 0.6 + head * 0.4;
    ${OUT}
  }
`;

// Dash lane: local z 0..1 along dir, x -0.5..0.5 across. Tapered, chevrons running forward, flash at the end.
const LANE_FRAG = /* glsl */ `
  uniform vec3 uAir;
  uniform float uInk, uTime, uT0, uLife, uLen, uW;
  varying vec2 vP;
  void main() {
    float z = vP.y;
    float x = abs(vP.x) * uW;              // metres off the centre line
    float halfW = uW * 0.5 * (1.0 - 0.45 * z * z);
    float t = uTime - uT0;
    float p = clamp(t / uLife, 0.0, 1.0);
    float inside = step(x, halfW) * step(0.0, z) * step(z, 1.0);
    float edge = inside * (1.0 - smoothstep(0.05, 0.11, halfW - x));
    float grown = 1.0 - smoothstep(p * 1.6, p * 1.6 + 0.05, z); // the lane draws out along dir
    float ph = fract((z * uLen + x * 0.9) / 1.4 - uTime * 2.6);
    float chev = inside * (1.0 - smoothstep(0.0, 0.14, ph)) * 0.75;
    float fk = clamp((t - (uLife - 0.2)) / 0.2, 0.0, 1.0);
    float pulse = 0.65 + 0.35 * sin(uTime * 38.0);
    float fin = smoothstep(0.0, 0.06, t);
    float airA = max(inside * (0.12 + fk * 0.35 * pulse) + chev, edge * 0.9) * grown * fin;
    float inkA = (1.0 - smoothstep(halfW + 0.06, halfW + 0.14, x)) * step(0.0, z) * step(z, 1.02) * (0.6 - inside * 0.35) * grown * fin;
    float hot = edge * 0.7 + chev * 0.8 + fk * pulse * 0.5;
    ${OUT}
  }
`;

export function createMinibossVfx(kit, scene) {
  const { shard, impact, debris, dust, soundWaves, soundArcs, blownDust, ink, glow } = kit;
  const now = () => glow.time ?? 0;
  const n = (base) => Math.max(1, Math.round(base * (kit.calm() ? 0.5 : 1)));
  const uTime = { value: 0 }; // one sim clock shared by every miniboss floor piece

  const geos = {
    disc: new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2),
    ring: new THREE.RingGeometry(0.55, 1, 192, 1).rotateX(-Math.PI / 2),
    lane: new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
  };

  function mat(frag, u, inkPass) {
    return new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: frag,
      uniforms: { ...u, uInk: { value: inkPass ? 1 : 0 } },
      transparent: true,
      depthWrite: false,
      blending: inkPass ? THREE.NormalBlending : THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      fog: false,
      side: THREE.DoubleSide,
    });
  }

  /** A pool of ink+air mesh pairs sharing one uniform set; slots expire on the sim clock (until). */
  function pool(geo, frag, uniforms, size) {
    const slots = [];
    const make = () => {
      const u = { uAir: { value: new THREE.Color(AIR) }, uTime, ...uniforms() };
      const s = { u, on: false, until: Infinity, gen: 0 };
      const add = (inkPass, order) => {
        const m = new THREE.Mesh(geo, mat(frag, u, inkPass));
        m.frustumCulled = false;
        m.layers.set(FX_LAYER);
        m.renderOrder = order; // under the particle layers (5, 6)
        m.visible = false;
        m.onBeforeRender = () => {
          uTime.value = now();
          if (s.on && uTime.value > s.until) release(s);
        };
        scene.add(m);
        return m;
      };
      s.ink = add(true, 3);
      s.air = add(false, 4);
      slots.push(s);
      return s;
    };
    for (let i = 0; i < size; i++) make();
    return {
      acquire(life = Infinity) {
        const t = now();
        let s = slots.find((x) => !x.on || t > x.until);
        if (!s) s = make(); // only if every slot is held by a live move: never steal another miniboss's piece
        s.on = true;
        s.gen++;
        s.until = t + life;
        uTime.value = t;
        return s;
      },
      show(s, v) { s.ink.visible = v; s.air.visible = v; },
    };
  }
  function release(s) {
    s.on = false;
    s.ink.visible = false;
    s.air.visible = false;
  }
  const place = (s, x, z, yaw = 0) => {
    for (const m of [s.ink, s.air]) { m.position.set(x, Y, z); m.rotation.y = yaw; }
  };
  const scale = (s, x, y, z) => { s.ink.scale.set(x, y, z); s.air.scale.set(x, y, z); };

  const timed = () => ({ uT0: { value: 0 }, uLife: { value: 1 } });
  const sectors = pool(geos.disc, SECTOR_FRAG, () => ({
    ...timed(), uFlash: { value: 0.25 }, uHalf: { value: 1 }, uRange: { value: 5 }, uMode: { value: 0 },
  }), 2);
  const marks = pool(geos.disc, SECTOR_FRAG, () => ({
    ...timed(), uFlash: { value: 0 }, uHalf: { value: 1 }, uRange: { value: 5 }, uMode: { value: 1 },
  }), 2);
  const rings = pool(geos.ring, RING_FRAG, () => ({ ...timed(), uR: { value: 6 }, uOuter: { value: 6.5 } }), 2);
  const trails = pool(geos.ring, TRAIL_FRAG, () => ({
    uR: { value: 6 }, uOuter: { value: 6.5 }, uThick: { value: 0.8 }, uA0: { value: 0 }, uSign: { value: 1 }, uSwept: { value: 0 },
  }), 2);
  const lanes = pool(geos.lane, LANE_FRAG, () => ({ ...timed(), uLen: { value: 6 }, uW: { value: 1.8 } }), 2);

  /** Caller handle for a timed piece; end() hides it at once (it also expires on its own). */
  const handleOf = (s) => {
    const gen = s.gen;
    return { mesh: s.air, end() { if (s.on && s.gen === gen) release(s); } }; // a stale handle never hides a reused slot
  };

  /** A bright glowing dot with an ink shell and a white core. */
  const bead = (p, size, a, v = null, life = 0.2) => {
    ink.emit({ p, v, life: life * 1.05, drag: 1, w: size * 1.5, shape: DOT, color: INK, alpha: 0.55 * a });
    glow.emit({ p, v, life, drag: 1, w: size, shape: DOT, color: AIR, alpha: 0.85 * a });
    glow.emit({ p, v, life: life * 0.8, drag: 1, w: size * 0.4, shape: DOT, color: WHITE, alpha: a });
  };
  /** A wind streak: white air shard (ink twin comes with shard()). */
  const wind = (p, v, o = {}) => shard(o.white ? WHITE : AIR, p, v, {
    life: o.life ?? rnd(0.24, 0.34), drag: o.drag ?? 5, w: o.w ?? rnd(0.09, 0.14), len: o.len ?? rnd(0.8, 1.2),
    stretch: o.stretch ?? 0.1, delay: o.delay ?? 0,
  });

  let rollPulse = 0; // stormRoll throttles (one rolling miniboss at a time)
  let rollSpin = 0;
  let rollSpinA = 0;
  let lastDash = -Infinity;

  return {
    // ---------------- The Hush: sweep ----------------
    /** Sector on the floor for `life` s: faint fill, sharp rim, a line wiping toward side, flash at the end. */
    sweepTell(at, dir, cfg, life) {
      const s = sectors.acquire(life + 0.05);
      place(s, at.x, at.z, Math.atan2(dir.x, dir.z));
      scale(s, cfg.range, 1, cfg.range);
      const u = s.u;
      u.uT0.value = now();
      u.uLife.value = Math.max(life, 0.001);
      u.uFlash.value = cfg.flash;
      u.uHalf.value = (cfg.angle * Math.PI) / 360;
      u.uRange.value = cfg.range;
      sectors.show(s, true);
      // the miniboss draws air in: a small ring at its feet and motes pulled toward it
      soundWaves(at, AIR, 1.6, 1, { life: 0.4, opacity: 0.6, start: 0.9 });
      for (let i = 0, c = n(8); i < c; i++) {
        const a = Math.atan2(dir.z, dir.x) + rnd(-1.4, 1.4);
        const r = rnd(1.6, 2.4);
        wind({ x: at.x + Math.cos(a) * r, y: rnd(0.4, 1.1), z: at.z + Math.sin(a) * r },
          { x: -Math.cos(a) * 7, y: 0, z: -Math.sin(a) * 7 }, { w: 0.07, len: 0.6, life: 0.24, delay: rnd(0, 0.3) });
      }
      return handleOf(s);
    },

    /** The sweep itself: thick air arcs, streaks curling the way it wipes, dust off the rim, an arc mark. */
    sweep(at, dir, cfg) {
      const R = cfg.range;
      const half = (cfg.angle * Math.PI) / 360;
      const yaw = Math.atan2(dir.z, dir.x); // world angle of dir; side is yaw + 90 deg, the wipe ends there
      const p = { x: at.x, y: 0.7, z: at.z };
      // everything stays inside the telegraphed sector in front: the flash sits ahead of the body
      const fp = { x: at.x + dir.x * 1.2, y: 0.7, z: at.z + dir.z * 1.2 };
      glow.emit({ p: fp, life: 0.1, w: 1.4, shape: DOT, color: WHITE, alpha: 0.9 });
      ink.emit({ p: { x: fp.x, y: 0.35, z: fp.z }, life: 0.3, w: 1.8, shape: DOT, color: SMOKE, alpha: 0.25, delay: 0.04 });
      soundArcs(at, dir, R, AIR, half, 3, { gap: 0.06, life: 0.42, opacity: 0.95 });
      soundArcs(at, dir, R * 0.55, AIR, half, 2, { gap: 0.03, life: 0.16, opacity: 0.6 }); // inner rings die fast
      // the leading crescent: a bold smear spanning the sector radius, travelling toward side
      const steps = n(12);
      for (let j = 0; j < steps; j++) {
        const k = j / (steps - 1);
        const a = yaw - half + k * 2 * half;
        const tan = { x: -Math.sin(a), z: Math.cos(a) }; // toward side
        for (const f of [0.5, 0.68, 0.84, 1]) {
          const r = R * f * (0.96 + 0.04 * Math.sin(k * Math.PI));
          wind({ x: at.x + Math.cos(a) * r, y: 0.5 + f * 0.3, z: at.z + Math.sin(a) * r },
            { x: tan.x * 6, y: 0, z: tan.z * 6 },
            { white: f >= 0.84, w: 0.2 + f * 0.08, len: 1.3 + f * 0.6, life: 0.16, drag: 3, delay: k * 0.14 });
        }
        if (j % 3 === 0) bead({ x: at.x + Math.cos(a) * R * 0.92, y: 0.6, z: at.z + Math.sin(a) * R * 0.92 }, 0.5, 0.8, null, 0.14);
      }
      // streaks laid across the sector, in the order the wipe passes, flying the way it wipes
      for (let i = 0, c = n(34); i < c; i++) {
        const k = i / c;
        const a = yaw - half + k * 2 * half + rnd(-0.06, 0.06);
        const r = R * rnd(0.3, 1);
        const sp = rnd(9, 14);
        wind({ x: at.x + Math.cos(a) * r, y: rnd(0.3, 1.1), z: at.z + Math.sin(a) * r },
          { x: (-Math.sin(a) + Math.cos(a) * 0.25) * sp, y: rnd(0, 0.8), z: (Math.cos(a) + Math.sin(a) * 0.25) * sp },
          { white: i % 3 === 0, w: rnd(0.11, 0.17), len: rnd(0.9, 1.4), delay: k * 0.12 });
      }
      // dust blown off the rim, outward, and grey ground dust where the rim scraped
      for (const f of [-0.6, 0, 0.6]) {
        const a = yaw + f * half;
        const out = { x: Math.cos(a), z: Math.sin(a) };
        const rp = { x: at.x + out.x * R * 0.92, z: at.z + out.z * R * 0.92 };
        blownDust(rp, 0.9, n(8), AIR, { arcDir: out, arcHalf: Math.min(0.5, half * (1 - Math.abs(f))), swirl: 0.3 });
        dust(rp, n(2), 0.8);
      }
      debris({ x: at.x + dir.x * R * 0.5, y: 0.3, z: at.z + dir.z * R * 0.5 }, null, n(6), 0.8);
      const m = marks.acquire(0.5);
      place(m, at.x, at.z, Math.atan2(dir.x, dir.z));
      scale(m, R, 1, R);
      m.u.uT0.value = now();
      m.u.uLife.value = 0.5;
      m.u.uHalf.value = half;
      m.u.uRange.value = R;
      marks.show(m, true);
    },

    // ---------------- Iron Bellow: storm ----------------
    /** Faint ring on the floor; the handle also owns this storm's trail. Call handle.end() at daze / cancel. */
    stormTell(center, r, life) {
      const ring = rings.acquire();
      const outer = r + 0.6;
      place(ring, center.x, center.z);
      scale(ring, outer, 1, outer);
      ring.u.uT0.value = now();
      ring.u.uLife.value = Math.max(life, 0.001);
      ring.u.uR.value = r;
      ring.u.uOuter.value = outer;
      rings.show(ring, true); // no air ring at the centre: under the kid it read as a second damage zone
      const trail = trails.acquire();
      trails.show(trail, false);
      const h = {
        ring: ring.air,
        trail: trail.air,
        ended: false,
        last: now(),
        streak: 0,
        puff: 0,
        _ring: ring,
        _trail: trail,
        end() {
          if (h.ended) return;
          h.ended = true;
          release(ring);
          release(trail);
        },
      };
      return h;
    },

    /** Spiral wind round the rolling body and grey dust sucked in; call every frame (throttled inside). */
    stormRoll(pos, dt) {
      rollSpinA += dt * 9;
      if ((rollPulse -= dt) <= 0) {
        rollPulse = 0.42;
        soundWaves(pos, AIR, 2.2, 1, { life: 0.4, opacity: 0.7, start: 0.35 });
      }
      if ((rollSpin -= dt) > 0) return;
      rollSpin = kit.calm() ? 0.1 : 0.045;
      for (let i = 0; i < 3; i++) {
        const a = rollSpinA + (i * TAU) / 3 + rnd(-0.3, 0.3);
        const r = rnd(1.2, 1.8);
        const sp = rnd(8, 11);
        // tangent + inward: the wisps spiral round and into the body
        wind({ x: pos.x + Math.cos(a) * r, y: rnd(0.3, 1.4), z: pos.z + Math.sin(a) * r },
          { x: (-Math.sin(a) * 0.85 - Math.cos(a) * 0.45) * sp, y: rnd(0.3, 1.2), z: (Math.cos(a) * 0.85 - Math.sin(a) * 0.45) * sp },
          { white: i === 0, w: i === 0 ? 0.08 : 0.13, len: rnd(0.9, 1.3), life: rnd(0.28, 0.36), drag: 4 });
      }
      const a = rnd(0, TAU);
      const r = rnd(2, 2.6);
      ink.emit({ p: { x: pos.x + Math.cos(a) * r, y: rnd(0.2, 0.5), z: pos.z + Math.sin(a) * r },
        v: { x: -Math.cos(a) * 4, y: rnd(0.3, 0.9), z: -Math.sin(a) * 4 }, life: 0.5, drag: 2,
        w: rnd(0.6, 1), shape: DOT, color: GREY, alpha: 0.3 });
    },

    /** Per frame while the storm lives: the trail band over exactly the rolled arc, wind running along it. */
    stormTrail(h, storm) {
      if (!h || h.ended || !storm) return;
      const s = h._trail;
      const swept = Math.min(storm.swept, TAU);
      const outer = storm.r + MINIBOSS.storm.trailThick / 2 + 0.4;
      const u = s.u;
      u.uR.value = storm.r;
      u.uOuter.value = outer;
      u.uThick.value = MINIBOSS.storm.trailThick;
      u.uA0.value = storm.a0;
      u.uSign.value = storm.sign;
      u.uSwept.value = swept;
      place(s, storm.center.x, storm.center.z);
      scale(s, outer, 1, outer);
      trails.show(s, swept > 0);
      if (swept <= 0) return;
      const t = now();
      const dt = Math.max(0, t - h.last);
      h.last = t;
      if ((h.streak -= dt) <= 0) {
        h.streak = kit.calm() ? 0.12 : 0.06;
        for (let i = 0; i < 2; i++) {
          const a = storm.a0 + storm.sign * rnd(0, swept);
          const r = storm.r + rnd(-0.3, 0.3);
          const tan = { x: -Math.sin(a) * storm.sign, z: Math.cos(a) * storm.sign };
          wind({ x: storm.center.x + Math.cos(a) * r, y: rnd(0.25, 0.9), z: storm.center.z + Math.sin(a) * r },
            { x: tan.x * 9, y: rnd(0, 0.6), z: tan.z * 9 }, { white: i === 0, len: rnd(1, 1.5) });
        }
      }
      if ((h.puff -= dt) <= 0) { // the wall breathes: grey dust and a little air rising off it
        h.puff = 0.4;
        for (let i = 0, c = n(3); i < c; i++) {
          const a = storm.a0 + storm.sign * rnd(0, swept);
          const p = { x: storm.center.x + Math.cos(a) * storm.r, y: 0.25, z: storm.center.z + Math.sin(a) * storm.r };
          ink.emit({ p, v: { x: 0, y: rnd(0.4, 1), z: 0 }, life: 0.7, drag: 2, w: rnd(0.8, 1.2), shape: DOT, color: GREY, alpha: 0.3 });
          glow.emit({ p: { x: p.x, y: 0.4, z: p.z }, v: { x: 0, y: rnd(1.5, 2.5), z: 0 }, life: 0.45, drag: 1,
            w: 0.06, len: 0.35, stretch: 0.06, color: AIR, alpha: 0.8 });
        }
      }
    },

    /** The dash lane: tapered white lane with chevrons running forward for `life` s. */
    stormDashTell(from, dir, length, life) {
      const s = lanes.acquire(life + 0.15);
      place(s, from.x, from.z, Math.atan2(dir.x, dir.z));
      scale(s, 1.8, 1, length);
      s.u.uT0.value = now();
      s.u.uLife.value = Math.max(life, 0.001);
      s.u.uLen.value = length;
      s.u.uW.value = 1.8;
      lanes.show(s, true);
      soundArcs(from, dir, 2.4, AIR, Math.PI / 5, 2, { life: 0.4, opacity: 0.7 });
      bead({ x: from.x, y: 1.4, z: from.z }, 0.9, 0.9, null, 0.3);
      return handleOf(s);
    },

    /** The dash: a shock of air at launch, then (if called again within 0.3 s, e.g. every frame) a wake. */
    stormDash(pos, dir) {
      const back = { x: -dir.x, z: -dir.z };
      const side = { x: dir.z, z: -dir.x };
      const t = now();
      if (t - lastDash > 0.3) {
        const p = { x: pos.x, y: 0.7, z: pos.z };
        glow.emit({ p, life: 0.1, w: 2, shape: DOT, color: WHITE, alpha: 0.95 });
        glow.emit({ p, life: 0.22, w: 2.8, shape: DOT, color: AIR, alpha: 0.5 });
        soundWaves(pos, AIR, 2.2, 2, { gap: 0.06, opacity: 0.85 });
        soundArcs(pos, back, 2.6, AIR, Math.PI / 3, 2, { opacity: 0.7 });
        blownDust(pos, 1.2, n(14), AIR, { arcDir: back, arcHalf: 0.9, swirl: 0.6 });
        dust(pos, n(4), 1.2);
      }
      lastDash = t;
      for (const k of [-0.6, 0.6]) { // two wake lines off the body's sides
        wind({ x: pos.x + side.x * k, y: rnd(0.4, 1), z: pos.z + side.z * k },
          { x: back.x * 10, y: 0, z: back.z * 10 }, { white: k < 0, len: rnd(1.1, 1.5), life: 0.26 });
      }
    },

    /** Dazed after the dash: a white pop, rings, grey dust and stars circling over its head. */
    stormDaze(pos) {
      impact(pos, AIR, 1.2);
      soundWaves(pos, AIR, 2.6, 2, { gap: 0.08, opacity: 0.85 });
      dust(pos, n(8), 1.6);
      debris({ x: pos.x, y: 0.3, z: pos.z }, null, n(8), 1.2);
      for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4;
        bead({ x: pos.x + Math.cos(a) * 0.7, y: 2.6, z: pos.z + Math.sin(a) * 0.7 }, 0.32, 0.9,
          { x: -Math.sin(a) * 1.4, y: 0.1, z: Math.cos(a) * 1.4 }, 1.4);
      }
    },

    // ---------------- shared ----------------
    /** One-shot dust/air at the miniboss's feet; the caller fires it every 0.7 s awake / 1.4 s asleep. */
    aura(pos, awake, domeR, kind) {
      // its own air (user, 18 Dec: the map / its camera shot looked lifeless): deep red ember smoke, soft
      if (kind === 'muffler') { // The Hush: low smouldering mist creeping out round its feet (sound smothered)
        for (let i = 0, c = n(4); i < c; i++) {
          const a = rnd(0, TAU);
          const r = rnd(0.7, 1.5);
          ink.emit({ p: { x: pos.x + Math.cos(a) * r, y: 0.15, z: pos.z + Math.sin(a) * r },
            v: { x: Math.cos(a) * 0.35, y: rnd(0.02, 0.08), z: Math.sin(a) * 0.35 }, life: rnd(2.2, 2.8), drag: 0.4,
            w: rnd(1.5, 2.3), shape: DOT, color: EMBER_SMOKE, alpha: 0.5 });
        }
      } else if (kind === 'rammer') { // Iron Bellow: each breath pushes a ring of red ember dust out
        const c = n(12);
        const a0 = rnd(0, TAU);
        for (let i = 0; i < c; i++) {
          const a = a0 + (i / c) * TAU;
          ink.emit({ p: { x: pos.x + Math.cos(a) * 1.1, y: 0.12, z: pos.z + Math.sin(a) * 1.1 },
            v: { x: Math.cos(a) * 1.6, y: rnd(0.05, 0.2), z: Math.sin(a) * 1.6 }, life: rnd(0.8, 1.1), drag: 2,
            w: rnd(0.6, 0.9), shape: DOT, color: EMBER_SMOKE, alpha: 0.38 });
        }
      }
      if (kind === 'muffler' || kind === 'rammer') { // a few sparks rise out of the smoke, white-hot cores
        for (let i = 0, c = n(3); i < c; i++) {
          const a = rnd(0, TAU);
          const r = rnd(0.5, 1.3);
          const p = { x: pos.x + Math.cos(a) * r, y: rnd(0.15, 0.5), z: pos.z + Math.sin(a) * r };
          const v = { x: rnd(-0.25, 0.25), y: rnd(0.6, 1.2), z: rnd(-0.25, 0.25) };
          const life = rnd(0.9, 1.4);
          glow.emit({ p, v, life, drag: 0.8, w: rnd(0.07, 0.11), shape: DOT, color: EMBER, alpha: 0.9 });
          glow.emit({ p, v, life: life * 0.7, drag: 0.8, w: 0.035, shape: DOT, color: WHITE, alpha: 0.8 });
        }
      }
      soundWaves(pos, AIR, awake ? 2.4 : 1.9, 1, { life: awake ? 0.7 : 1.2, opacity: awake ? 0.55 : 0.32, start: 0.45 });
      for (let i = 0, c = n(awake ? 5 : 3); i < c; i++) {
        const a = rnd(0, TAU);
        const r = rnd(0.6, 1.4);
        ink.emit({ p: { x: pos.x + Math.cos(a) * r, y: 0.2, z: pos.z + Math.sin(a) * r },
          v: { x: Math.cos(a) * 0.8, y: rnd(0.2, 0.6), z: Math.sin(a) * 0.8 }, life: rnd(0.8, 1.2), drag: 1.5,
          w: rnd(0.7, 1.1), shape: DOT, color: GREY, alpha: 0.28 });
      }
      for (let i = 0; i < (awake ? 3 : 1); i++) {
        glow.emit({ p: { x: pos.x + rnd(-0.9, 0.9), y: 0.3, z: pos.z + rnd(-0.9, 0.9) }, v: { x: 0, y: rnd(1.5, 2.5), z: 0 },
          life: 0.5, drag: 1, w: 0.06, len: 0.3, stretch: 0.06, color: AIR, alpha: 0.75 });
      }
      if (awake && domeR) soundWaves(pos, AIR, domeR, 1, { life: 0.7, opacity: 0.22, start: 0.94 });
    },

    /** The roar when it wakes: echoing air rings and dust blown out all round. */
    wake(pos, domeR = 0) {
      const R = domeR || 3;
      glow.emit({ p: { x: pos.x, y: 0.8, z: pos.z }, life: 0.12, w: 2.4, shape: DOT, color: WHITE, alpha: 0.9 });
      soundWaves(pos, AIR, R * 0.7, 2, { gap: 0.1, opacity: 0.85 });
      soundWaves(pos, AIR, R * 1.1, 1, { life: 0.7, opacity: 0.5 });
      blownDust(pos, 2.2, n(26), AIR, { swirl: 1.2 });
      dust(pos, n(8), 2);
    },
  };
}
