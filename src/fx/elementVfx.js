import * as THREE from 'three';
import { INSTRUMENT_INFO } from '../config.js';
import { layered } from './props.js';
import { SHAPE } from './particles.js';
import { FX_LAYER } from './outline.js';

// Instrument element VFX (docs/superpowers/plans/keepdetail-4-8/03-instrument-traits.md).
// Rule from the user: the effect of a thing must look like that thing (lightning = real forked
// lightning), drawn in our style: ragged brush edge, white-hot core, black ink rim, ink debris,
// white flash at birth. Built on the prototype kit (vfx.kit); no locked code is touched.

const ORANGE = INSTRUMENT_INFO.guitar.color;
const RED = INSTRUMENT_INFO.drum.color;
const CRACK_Y = 0.05; // cracks lie on the floor
const BLUE = INSTRUMENT_INFO.flute.color;
const FROST = 0xcfefff; // pale ice: sparkle and ice dust only
const UP = new THREE.Vector3(0, 1, 0);
const WHITE = 0xffffff;
const INK = 0x0b0910;
const BODY_Y = 1.05; // bolts run chest-high between enemies
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- lightning ribbon
// A zigzag polyline drawn as a camera-facing ribbon: each point becomes two vertices pushed apart
// sideways in view space, so the bolt keeps its width from any camera angle.
const BOLT_VERT = /* glsl */ `
  attribute vec3 prev;
  attribute vec3 next;
  attribute float side;
  attribute float u;
  uniform float uWidth;
  varying float vSide;
  varying float vU;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vec4 a = modelViewMatrix * vec4(prev, 1.0);
    vec4 b = modelViewMatrix * vec4(next, 1.0);
    vec2 t = b.xy - a.xy;
    float l = length(t);
    t = l > 1e-5 ? t / l : vec2(1.0, 0.0);
    float taper = 0.4 + 0.6 * sin(3.14159 * clamp(u, 0.0, 1.0)); // thin at both tips
    p.xy += vec2(-t.y, t.x) * side * uWidth * taper;
    vSide = side;
    vU = u;
    gl_Position = projectionMatrix * p;
  }
`;
const BOLT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uSeed;
  uniform float uSoft;
  varying float vSide;
  varying float vU;
  float hash(float x) { return fract(sin(x * 127.1 + uSeed) * 43758.5453); }
  void main() {
    // brush edge: the ribbon's half-width is ragged along its length, like a dry brush stroke
    float rag = 0.72 + 0.28 * hash(floor(vU * 36.0));
    float a = 1.0 - smoothstep(rag - uSoft, rag, abs(vSide));
    if (a < 0.02) discard;
    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`;

// layers of one bolt, back to front: ink rim (normal blend), wide halo, orange body, white core
const LAYERS = [
  { color: INK, width: 2.6, opacity: 0.9, soft: 0.05, additive: false }, // wide ink: the thin bolt stays apart from flares
  { color: ORANGE, width: 3.2, opacity: 0.12, soft: 0.6, additive: true },
  { color: ORANGE, width: 1.45, opacity: 0.95, soft: 0.12, additive: true },
  { color: WHITE, width: 0.42, opacity: 1, soft: 0.2, additive: true }, // thin core: the body stays orange
];

// drum cracks: a dark ink fissure in the floor with a red glow inside (wide ink, thin red body, hot core)
const CRACK_LAYERS = [
  { color: INK, width: 4.6, opacity: 1, soft: 0.05, additive: false }, // the fissure: wide, dark, solid
  { color: RED, width: 4, opacity: 0.1, soft: 0.6, additive: true },
  { color: RED, width: 0.75, opacity: 0.9, soft: 0.12, additive: true }, // glow deep inside the fissure
  { color: 0xffd9c8, width: 0.35, opacity: 1, soft: 0.2, additive: true }, // hot core: only on the beat
];

// flute rime: thin frost lines on the floor around a frozen enemy
const RIME_LAYERS = [
  { color: INK, width: 2.6, opacity: 0.85, soft: 0.05, additive: false },
  { color: BLUE, width: 3.6, opacity: 0.1, soft: 0.6, additive: true },
  { color: BLUE, width: 1.1, opacity: 0.9, soft: 0.12, additive: true },
  { color: WHITE, width: 0.4, opacity: 1, soft: 0.2, additive: true },
];

function makeBolt(scene, points, layers = LAYERS) {
  const n = points * 2;
  const geo = new THREE.BufferGeometry();
  const attr = (size) => new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr(3));
  geo.setAttribute('prev', attr(3));
  geo.setAttribute('next', attr(3));
  const side = new Float32Array(n);
  const u = new Float32Array(n);
  for (let i = 0; i < points; i++) {
    side[i * 2] = -1;
    side[i * 2 + 1] = 1;
    u[i * 2] = u[i * 2 + 1] = i / (points - 1);
  }
  geo.setAttribute('side', new THREE.BufferAttribute(side, 1));
  geo.setAttribute('u', new THREE.BufferAttribute(u, 1));
  const index = [];
  for (let i = 0; i < points - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(index);

  const meshes = layers.map((L, i) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: BOLT_VERT,
      fragmentShader: BOLT_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color(L.color) },
        uOpacity: { value: 0 },
        uWidth: { value: 0.1 },
        uSeed: { value: 0 },
        uSoft: { value: L.soft },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: L.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; // points move every strike
    m.renderOrder = 20 + i;
    m.visible = false;
    scene.add(m);
    return m;
  });
  return { geo, meshes, layers, points, pts: Array.from({ length: points }, () => new THREE.Vector3()), life: 0, max: 1, width: 0.1, a: null, b: null, amp: 0 };
}

/** Lay a jagged path from a to b into bolt.pts (ends fixed, middle kicked sideways and up/down). */
function zigzag(bolt, a, b, amp, yJitter = 0.6) {
  const { pts, points } = bolt;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz) || 1;
  const px = -dz / d;
  const pz = dx / d;
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    const env = i === 0 || i === points - 1 ? 0 : Math.sin(Math.PI * t) * 0.6 + 0.4;
    const s = rnd(-1, 1) * amp * env;
    pts[i].set(a.x + dx * t + px * s, a.y + (b.y - a.y) * t + rnd(-yJitter, yJitter) * amp * env, a.z + dz * t + pz * s);
  }
  writeBolt(bolt);
}

function writeBolt(bolt) {
  const { pts, points, geo } = bolt;
  const P = geo.attributes.position.array;
  const A = geo.attributes.prev.array;
  const B = geo.attributes.next.array;
  for (let i = 0; i < points; i++) {
    const p = pts[i];
    const pr = pts[Math.max(0, i - 1)];
    const nx = pts[Math.min(points - 1, i + 1)];
    for (let k = 0; k < 2; k++) {
      const o = (i * 2 + k) * 3;
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z;
      A[o] = pr.x; A[o + 1] = pr.y; A[o + 2] = pr.z;
      B[o] = nx.x; B[o + 1] = nx.y; B[o + 2] = nx.z;
    }
  }
  geo.attributes.position.needsUpdate = true;
  geo.attributes.prev.needsUpdate = true;
  geo.attributes.next.needsUpdate = true;
}

/**
 * Brightness over a bolt's life t (0..1): white flash, hold, two flickers (re-strike), cut.
 * Returns { o: opacity, w: width multiplier, restrike: true on the frames it re-lights }.
 */
export function boltEnvelope(t) {
  if (t < 0.1) return { o: 1, w: 1.3, flash: true };
  if (t < 0.62) return { o: 1, w: 1 }; // full width + white core held >= 0.3 s (life 0.5 s)
  if (t < 0.68) return { o: 0.12, w: 0.8 };
  if (t < 0.8) return { o: 0.95, w: 1, restrike: true };
  if (t < 0.85) return { o: 0.1, w: 0.8 };
  if (t < 1) return { o: 0.8 * (1 - (t - 0.85) / 0.15), w: 0.9, restrike: true };
  return { o: 0, w: 0 };
}

export function createElementVfx(kit, scene) {
  const { embers, debris, scars } = kit;
  const big = Array.from({ length: 24 }, () => makeBolt(scene, 10)); // enemy-to-enemy jumps, shield arcs
  const small = Array.from({ length: 96 }, () => makeBolt(scene, 4)); // forks and crackle
  const crackPool = Array.from({ length: 72 }, () => makeBolt(scene, 4, CRACK_LAYERS)); // drum fissures
  const rimePool = Array.from({ length: 40 }, () => makeBolt(scene, 4, RIME_LAYERS)); // flute floor frost
  // flute ice: faceted crystals (ink shell, blue body, white core) that grow on a chilled enemy
  const crystalGeo = new THREE.OctahedronGeometry(1, 0);
  const inkMat = new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.BackSide });
  const crystals = Array.from({ length: 160 }, () => {
    const g = layered(crystalGeo, 1, BLUE);
    const rim = new THREE.Mesh(crystalGeo, inkMat); // a thick ink rim of our own (props.js stays as is)
    rim.scale.set(1.7, 1.15, 1.7);
    rim.renderOrder = -1;
    rim.layers.set(FX_LAYER);
    g.add(rim);
    g.visible = false;
    scene.add(g);
    return { g, busy: false, off: new THREE.Vector3(), size: new THREE.Vector3(), vel: new THREE.Vector3(), spin: new THREE.Vector3() };
  });
  const iced = new Map(); // enemy -> { list, rime, t, max, frozen }
  const flying = []; // shattered crystals tumbling away
  const box = new THREE.Box3();
  const live = [];
  const cracks = []; // { c, bolts, pulse, fade }: drum Beat Ripple cracks on the floor
  const jolted = []; // { enemy, t, next }: crackle running over a struck enemy
  let seed = 1;

  function take(pool) {
    let b = pool.find((x) => x.life <= 0);
    if (!b) {
      b = pool.reduce((o, x) => (x.life < o.life ? x : o)); // steal the one closest to its end
      const i = live.indexOf(b);
      if (i >= 0) live.splice(i, 1);
    }
    return b;
  }

  function strike(pool, a, b, { width, life, amp, delay = 0 }) {
    const bolt = take(pool);
    bolt.a = a.clone ? a.clone() : new THREE.Vector3(a.x, a.y, a.z);
    bolt.b = b.clone ? b.clone() : new THREE.Vector3(b.x, b.y, b.z);
    bolt.amp = amp;
    bolt.width = width;
    bolt.life = life + delay;
    bolt.max = life;
    bolt.lit = false;
    zigzag(bolt, bolt.a, bolt.b, amp);
    for (const m of bolt.meshes) m.material.uniforms.uSeed.value = (seed = (seed * 9301 + 49297) % 233280) / 2333;
    live.push(bolt);
    return bolt;
  }

  /** Short forks off a main bolt's middle points. */
  function forks(bolt, count) {
    for (let f = 0; f < count; f++) {
      const i = 2 + Math.floor(Math.random() * (bolt.points - 4));
      const from = bolt.pts[i];
      const dx = bolt.b.x - bolt.a.x;
      const dz = bolt.b.z - bolt.a.z;
      const base = Math.atan2(dz, dx) + (Math.random() < 0.5 ? -1 : 1) * rnd(0.5, 1.1);
      const len = rnd(0.5, 1.1);
      const to = new THREE.Vector3(from.x + Math.cos(base) * len, from.y + rnd(-0.45, 0.25), from.z + Math.sin(base) * len);
      strike(small, from, to, { width: bolt.width * 0.6, life: bolt.max * rnd(0.55, 0.8), amp: 0.12 });
    }
  }

  const at = (p, y = BODY_Y) => new THREE.Vector3(p.x, y, p.z);

  /** One jagged fissure on the floor (a crack bolt that lives until its crack is done). */
  function fissure(a, b, width, pool = crackPool) {
    const bolt = pool.find((x) => !x.busy) ?? pool[0];
    bolt.busy = true;
    bolt.a = a.clone();
    bolt.b = b.clone();
    bolt.width = width;
    zigzag(bolt, bolt.a, bolt.b, 0.12, 0);
    for (const m of bolt.meshes) {
      m.material.uniforms.uSeed.value = (seed = (seed * 9301 + 49297) % 233280) / 2333;
      m.visible = true;
    }
    return bolt;
  }

  // ---------------- flute ice helpers ----------------
  function iceOf(enemy, dur) {
    let st = iced.get(enemy);
    if (!st) {
      // body height once, so the ice covers the whole monster (stalker is short, muffler is tall)
      // and its real half-width (a muffler's body is much wider than its collision radius)
      let h = 1.2;
      let half = enemy.radius ?? 0.4;
      if (enemy.mesh) {
        box.setFromObject(enemy.mesh);
        h = box.max.y - box.min.y;
        half = Math.max(half * 0.8, Math.min(box.max.x - box.min.x, box.max.z - box.min.z) * 0.42);
      }
      h = Math.min(4.5, Math.max(0.5, h));
      // crystals sized to the monster: small on a stalker, chunky on a muffler
      // mini-bosses (ccResist < 1) never freeze and the ice never climbs past half their height
      const top = (enemy.ccResist ?? 1) < 1 ? 0.5 : 1;
      iced.set(enemy, (st = { list: [], rime: [], t: dur, max: dur, frozen: false, level: 0, h, R: half, top, k: Math.min(1.6, Math.max(0.55, h / 1.3)) }));
    }
    st.at = enemy.position;
    st.t = Math.max(st.t, dur);
    st.max = Math.max(st.max, st.t);
    return st;
  }
  /** One crystal stuck on the enemy: `ang` around it, `tilt` from upright, grows in over 0.12 s. */
  function grow(st, { ang, r, y, h, w, tilt }) {
    const c = crystals.find((x) => !x.busy);
    if (!c) return;
    c.busy = true;
    c.g.visible = true;
    c.g.quaternion.setFromUnitVectors(UP, new THREE.Vector3(Math.cos(ang) * Math.sin(tilt), Math.cos(tilt), Math.sin(ang) * Math.sin(tilt)));
    c.off.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    c.size.set(w * st.k, h * st.k, w * st.k);
    c.grow = 0;
    // placed now, at zero size: during hitstop the update doesn't run but the frame still renders
    c.g.scale.setScalar(0.0001);
    c.g.position.set(st.at.x + c.off.x, st.at.y + c.off.y, st.at.z + c.off.z);
    st.list.push(c);
  }
  function free(c) {
    c.busy = false;
    c.g.visible = false;
  }
  function freeRime(st) {
    for (const b of st.rime) {
      b.busy = false;
      for (const m of b.meshes) m.visible = false;
    }
    st.rime.length = 0;
  }
  /** The ice bursts: every crystal flies off as a tumbling chunk, plus ice dust and a small flash. */
  function burst(enemy, st) {
    const p = enemy.position;
    for (const c of st.list) {
      const d = Math.hypot(c.off.x, c.off.z) || 1;
      const s = rnd(1.5, 2.8);
      c.vel.set((c.off.x / d) * s, rnd(2, 3.5), (c.off.z / d) * s);
      c.spin.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12));
      c.life = rnd(0.5, 0.65);
      c.max = c.life;
      c.grow = 1;
      flying.push(c);
    }
    st.list.length = 0;
    freeRime(st);
    const at = { x: p.x, y: 0.6, z: p.z };
    kit.glow.emit({ p: at, life: 0.3, w: 0.85, shape: SHAPE.DOT, color: WHITE, alpha: 0.9 });
    kit.glow.emit({ p: at, life: 0.38, w: 1.25, shape: SHAPE.DOT, color: BLUE, alpha: 0.55 });
    const n = kit.calm() ? 5 : 9;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      const v = rnd(4, 8);
      kit.shard(BLUE, at, { x: Math.cos(a) * v, y: rnd(0.5, 3), z: Math.sin(a) * v },
        { life: rnd(0.2, 0.3), drag: 8, w: rnd(0.06, 0.09), len: rnd(0.14, 0.24), stretch: 0.03 });
    }
    embers(at, FROST, kit.calm() ? 3 : 6, 0.7);
    debris({ x: p.x, y: 0.4, z: p.z }, null, kit.calm() ? 3 : 5, 0.6);
  }

  return {
    /** Guitar Feedback: one jump of real forked lightning from `from` to `to` (i = jump index). */
    bolt(from, to, i = 0) {
      const a = at(from);
      const b = at(to);
      const d = a.distanceTo(b);
      const s = Math.pow(0.85, i);
      const main = strike(big, a, b, { width: Math.min(0.085, 0.05 + 0.012 * d) * s, life: 0.4, amp: 0.16 + 0.07 * d });
      forks(main, kit.calm() ? 1 : 2);
      // the struck end: a few embers, ink chips, a small burn (kept small on purpose: the user wants the
      // element as thin lightning lines that just show it is there, not a second big hit)
      embers({ x: b.x, y: BODY_Y, z: b.z }, ORANGE, kit.calm() ? 2 : 4, 0.8);
      debris({ x: b.x, y: 0.5, z: b.z }, null, 2, 0.5);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dl = Math.hypot(dx, dz) || 1;
      scars.stroke(b, { x: dx / dl, z: dz / dl }, ORANGE, 0.45);
    },

    // ---------------- flute Frostbite ----------------
    /** A chill stack: small ice spikes creep up from the feet (stack 1 at the feet, stack 2 higher). */
    frost(enemy, stacks, dur) {
      if (!enemy.frostU) return; // cages / boss heart: no body to frost
      const st = iceOf(enemy, dur);
      if (st.frozen) return;
      st.t = dur;
      st.level = stacks;
      const R = st.R;
      const H = st.h;
      const n = kit.calm() ? 2 : 3;
      const base = rnd(0, Math.PI * 2);
      for (let i = 0; i < n; i++) {
        const ang = base + (i / n) * Math.PI * 2 + rnd(-0.4, 0.4);
        if (stacks <= 1) grow(st, { ang, r: R * 0.8, y: rnd(0, 0.06), h: rnd(0.22, 0.34), w: rnd(0.065, 0.09), tilt: rnd(0.25, 0.6) });
        else grow(st, { ang, r: R * 0.9, y: H * rnd(0.3, 0.5), h: rnd(0.2, 0.3), w: rnd(0.06, 0.085), tilt: rnd(0.8, 1.25) });
      }
      // ice crust over the body: flat crystals hugging it, climbing higher with each stack
      const crust = (kit.calm() ? 0 : 1) + stacks; // a few: the frost coat on the skin does the rest
      for (let i = 0; i < crust; i++) {
        const ang = rnd(0, Math.PI * 2);
        const y = (stacks <= 1 ? H * rnd(0.15, 0.55) : H * rnd(0.35, 0.95)) * st.top;
        grow(st, { ang, r: R * 0.9, y, h: rnd(0.16, 0.26), w: rnd(0.07, 0.1), tilt: rnd(1.15, 1.55) });
      }
      embers({ x: enemy.position.x, y: 0.3, z: enemy.position.z }, FROST, 3, 0.4);
    },
    /** Frozen solid: a cluster of bigger crystals over the body, spikes and rime lines on the floor. */
    freeze(enemy, dur) {
      if (!enemy.frostU) return;
      const st = iceOf(enemy, dur);
      st.frozen = true;
      st.level = 3;
      st.t = dur;
      st.max = dur;
      const R = st.R;
      const H = st.h;
      const p = enemy.position;
      const n = kit.calm() ? 4 : 6;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + rnd(-0.35, 0.35);
        grow(st, { ang, r: R * 0.85, y: H * rnd(0.2, 0.95), h: rnd(0.38, 0.62), w: rnd(0.1, 0.15), tilt: rnd(0.45, 1.05) });
      }
      for (let i = 0; i < 3; i++) {
        grow(st, { ang: rnd(0, Math.PI * 2), r: R * 1.1, y: 0, h: rnd(0.38, 0.55), w: rnd(0.09, 0.12), tilt: rnd(0.15, 0.45) });
      }
      const arms = kit.calm() ? 3 : 5;
      for (let k = 0; k < arms; k++) {
        const ang = (k / arms) * Math.PI * 2 + rnd(-0.4, 0.4);
        const a = new THREE.Vector3(p.x + Math.cos(ang) * R * 0.6, CRACK_Y, p.z + Math.sin(ang) * R * 0.6);
        const len = rnd(0.5, 0.85);
        const b = new THREE.Vector3(a.x + Math.cos(ang) * len, CRACK_Y, a.z + Math.sin(ang) * len);
        st.rime.push(fissure(a, b, 0.045, rimePool));
      }
      const at = { x: p.x, y: 0.7, z: p.z };
      for (let i = 0; i < 5; i++) {
        const a = rnd(0, Math.PI * 2);
        kit.shard(BLUE, at, { x: Math.cos(a) * rnd(2, 4), y: rnd(1, 3), z: Math.sin(a) * rnd(2, 4) },
          { life: rnd(0.2, 0.28), drag: 8, w: 0.06, len: rnd(0.12, 0.2), stretch: 0.03 });
      }
      embers(at, FROST, kit.calm() ? 3 : 5, 0.5);
    },
    /** A hit on the ice (or a frozen enemy killed): the ice bursts into tumbling chunks. */
    shatter(enemy) {
      const st = iced.get(enemy);
      if (!st) return;
      iced.delete(enemy);
      enemy.frost = 0;
      burst(enemy, st);
    },

    // ---------------- drum Beat Ripple ----------------
    /** A crack opens in the floor under a drum-combo-hit enemy: a few jagged fissures from one point. */
    crackOpen(c) {
      const center = new THREE.Vector3(c.x, CRACK_Y, c.z);
      const st = { c, bolts: [], pulse: 0.7, fade: -1 };
      const arms = kit.calm() ? 3 : 3 + Math.floor(Math.random() * 2); // 3-4 uneven arms, not a star
      let ang = rnd(0, Math.PI * 2);
      for (let k = 0; k < arms; k++) {
        ang += (Math.PI * 2 / arms) * rnd(0.55, 1.4);
        const len = k === 0 ? rnd(0.9, 1.2) : rnd(0.35, 0.85);
        const end = new THREE.Vector3(c.x + Math.cos(ang) * len, CRACK_Y, c.z + Math.sin(ang) * len);
        st.bolts.push(fissure(center, end, k === 0 ? 0.06 : 0.045));
        if (k === 0 || Math.random() < 0.3) { // a split off the arm's end
          const a2 = ang + (Math.random() < 0.5 ? -1 : 1) * rnd(0.4, 0.8);
          const l2 = rnd(0.25, 0.45);
          st.bolts.push(fissure(end, new THREE.Vector3(end.x + Math.cos(a2) * l2, CRACK_Y, end.z + Math.sin(a2) * l2), 0.035));
        }
      }
      cracks.push(st);
      c.fx = st;
      kit.dust({ x: c.x, y: 0.1, z: c.z }, 3, 0.5);
      debris({ x: c.x, y: 0.2, z: c.z }, null, 2, 0.4);
    },
    /** Another drum hit on a live crack: it glows up (it also got its beats back). */
    crackRefresh(c) {
      if (c.fx) c.fx.pulse = Math.max(c.fx.pulse, 0.6);
    },
    /** One beat: the fissures flare, red chips and ink grit jump out of them; the last beat is bigger. */
    crackPulse(c, step, last) {
      const st = c.fx;
      if (!st) return;
      st.pulse = 1;
      const n = (last ? 13 : 8) * (kit.calm() ? 0.5 : 1);
      for (let i = 0; i < n; i++) {
        const b = st.bolts[Math.floor(Math.random() * st.bolts.length)];
        const p = b.pts[1 + Math.floor(Math.random() * (b.points - 1))];
        const a = rnd(0, Math.PI * 2);
        kit.shard(RED, { x: p.x, y: 0.12, z: p.z }, { x: Math.cos(a) * rnd(0.5, 1.6), y: rnd(4, 7), z: Math.sin(a) * rnd(0.5, 1.6) },
          { life: rnd(0.22, 0.36), drag: 3, w: rnd(0.05, 0.08), len: rnd(0.18, 0.32), stretch: 0.04 });
      }
      debris({ x: c.x, y: 0.2, z: c.z }, null, last ? 4 : 2, 0.55);
      kit.dust({ x: c.x, y: 0.1, z: c.z }, last ? 6 : 3, 0.8);
      if (last) {
        st.fade = 0.35;
        const a = rnd(0, Math.PI * 2);
        scars.stroke({ x: c.x, z: c.z }, { x: Math.cos(a), z: Math.sin(a) }, RED, 0.5);
      }
    },

    /**
     * Ice shield cold wave: a frost-blue wavy ring rolls out to `radius`, a bank of cold mist and ice chips
     * rides its front, and snow glints sparkle behind it.
     */
    coldWave(at, radius) {
      const o = { x: at.x, y: 0.35, z: at.z };
      const calm = kit.calm();
      kit.soundWaves(o, BLUE, radius, 1, { life: 0.55, opacity: 0.6, start: 0.25 });
      const life = 0.55;
      const n = calm ? 10 : 18;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.15, 0.15);
        const c = Math.cos(a);
        const sn = Math.sin(a);
        const sp = (radius - 0.7) / life;
        // the cold front: pale mist rolling out low over the floor
        kit.glow.emit({
          p: { x: at.x + c * 0.7, y: rnd(0.15, 0.4), z: at.z + sn * 0.7 }, v: { x: c * sp, y: 0.1, z: sn * sp },
          life: rnd(0.5, 0.6), drag: 0.6, w: rnd(0.5, 0.75), shape: SHAPE.DOT, color: FROST, alpha: 0.2,
        });
        // ice chips skidding out ahead of it (ink-rimmed shards)
        if (i % 2 === 0) {
          kit.shard(BLUE, { x: at.x + c * 0.8, y: rnd(0.15, 0.45), z: at.z + sn * 0.8 },
            { x: c * sp * rnd(0.9, 1.15), y: rnd(0.2, 1), z: sn * sp * rnd(0.9, 1.15) },
            { life: rnd(0.3, 0.42), drag: 2, w: 0.05, len: rnd(0.14, 0.24), stretch: 0.03 });
        }
        // snow glints left glittering behind the front
        if (!calm && i % 3 === 0) {
          const r = rnd(1, radius * 0.9);
          kit.glow.emit({
            p: { x: at.x + c * r, y: rnd(0.1, 0.5), z: at.z + sn * r }, v: { x: 0, y: rnd(-0.2, 0.1), z: 0 },
            life: rnd(0.3, 0.5), w: rnd(0.08, 0.13), shape: SHAPE.DOT, color: WHITE, alpha: 0.95,
          });
        }
      }
    },

    /** One free-standing arc of lightning a -> b ({x,y,z}); used by the guitar lightning shield. */
    arc(a, b, { width = 0.04, life = 0.26, amp = 0.12, forks: nf = 0 } = {}) {
      const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const bolt = strike(d > 1.1 ? big : small, a, b, { width, life, amp: amp * Math.max(1, d) });
      if (nf && bolt.points > 4) forks(bolt, nf);
    },

    /** Electricity crackling over an enemy's body for a moment after it is struck. */
    jolt(enemy) {
      const j = jolted.find((x) => x.enemy === enemy);
      if (j) j.t = 0.55;
      else jolted.push({ enemy, t: 0.55, next: 0 });
    },

    update(dt) {
      for (const [enemy, st] of iced) {
        st.t -= dt;
        if (!enemy.alive) { // killed while iced: the ice bursts with it
          enemy.frost = 0;
          iced.delete(enemy);
          burst(enemy, st);
          continue;
        }
        if (st.t <= 0) { // thawed
          enemy.frost = 0;
          for (const c of st.list) free(c);
          freeRime(st);
          iced.delete(enemy);
          continue;
        }
        const melt = Math.min(1, st.t / 0.25); // shrinks away over its last 0.25 s
        // frost coat creeps up the skin: a third per stack, to the head when frozen; recedes as it melts
        // (the coat's ragged edge reaches ~0.2 above uFrost * 1.1, so a mini-boss stays at 0.3 = under half)
        const target = st.top < 1 ? Math.min(0.3, 0.15 * st.level) : st.frozen ? 1 : Math.min(0.75, 0.3 * st.level + 0.08);
        st.cover = (st.cover ?? 0) + (target - (st.cover ?? 0)) * Math.min(1, dt * 5);
        enemy.frost = st.cover * melt;
        enemy.frostH = st.h;
        const p = enemy.position;
        // glints: tiny white sparkles flick on the crystals, more ice = more glints
        st.glint = (st.glint ?? 0) - dt;
        if (st.glint <= 0 && st.list.length) {
          st.glint = rnd(0.5, 1) / (1 + st.list.length * 0.12);
          const c = st.list[Math.floor(Math.random() * st.list.length)];
          kit.glow.emit({ p: { x: p.x + c.off.x, y: p.y + c.off.y + c.size.y * 0.5, z: p.z + c.off.z }, life: 0.18, w: rnd(0.14, 0.22), shape: SHAPE.DOT, color: WHITE, alpha: 0.95 });
        }
        // frozen: cold mist pours down off the ice and spreads on the floor
        if (!kit.calm()) {
          st.mist = (st.mist ?? 0) - dt;
          if (st.mist <= 0) {
            st.mist = st.frozen ? 0.08 : 0.3 - 0.07 * st.level;
            const a = rnd(0, Math.PI * 2);
            const r = st.R * rnd(0.6, 1);
            kit.glow.emit({
              p: { x: p.x + Math.cos(a) * r, y: st.h * rnd(0.35, 0.8), z: p.z + Math.sin(a) * r },
              v: { x: Math.cos(a) * 0.35, y: -0.9, z: Math.sin(a) * 0.35 }, life: rnd(0.7, 1), drag: 1.2,
              w: rnd(0.35, 0.55) * st.k, shape: SHAPE.DOT, color: FROST, alpha: 0.16,
            });
          }
        }
        for (const c of st.list) {
          c.grow = Math.min(1, c.grow + dt / 0.12);
          const g = c.grow;
          const k = (1 + 2.2 * (g - 1) ** 3 + 1.2 * (g - 1) ** 2) * melt; // ease-out-back
          c.g.scale.set(c.size.x * k, c.size.y * k, c.size.z * k);
          c.g.position.set(p.x + c.off.x, p.y + c.off.y, p.z + c.off.z);
        }
        for (const b of st.rime) {
          b.meshes.forEach((m, i) => {
            m.material.uniforms.uOpacity.value = b.layers[i].opacity * melt;
            m.material.uniforms.uWidth.value = b.width * b.layers[i].width;
          });
        }
      }
      for (let k = flying.length - 1; k >= 0; k--) {
        const c = flying[k];
        c.life -= dt;
        if (c.life <= 0) {
          free(c);
          flying.splice(k, 1);
          continue;
        }
        c.vel.y -= 14 * dt;
        c.g.position.addScaledVector(c.vel, dt);
        if (c.g.position.y < 0.05) {
          c.g.position.y = 0.05;
          c.vel.y *= -0.3;
          c.vel.x *= 0.5;
          c.vel.z *= 0.5;
        }
        c.g.rotation.x += c.spin.x * dt;
        c.g.rotation.y += c.spin.y * dt;
        c.g.rotation.z += c.spin.z * dt;
        const k2 = Math.min(1, c.life / 0.15) * 0.8; // chunks are a bit smaller than the crystal
        c.g.scale.set(c.size.x * k2 * 1.4, c.size.y * k2 * 0.5, c.size.z * k2 * 1.4);
      }

      for (let k = jolted.length - 1; k >= 0; k--) {
        const j = jolted[k];
        j.t -= dt;
        j.next -= dt;
        if (j.t <= 0 || !j.enemy.alive) {
          jolted.splice(k, 1);
          continue;
        }
        if (j.next <= 0) {
          j.next = 0.09;
          const p = j.enemy.position;
          const r = (j.enemy.radius ?? 0.4) * 1.5;
          const ang = rnd(0, Math.PI * 2);
          const y = rnd(0.35, 1.35);
          const a = new THREE.Vector3(p.x + Math.cos(ang) * r, y, p.z + Math.sin(ang) * r);
          const ang2 = ang + rnd(0.8, 1.8);
          const b = new THREE.Vector3(p.x + Math.cos(ang2) * r, y + rnd(-0.35, 0.35), p.z + Math.sin(ang2) * r);
          strike(small, a, b, { width: 0.04, life: 0.22, amp: 0.1 });
        }
      }

      for (let k = cracks.length - 1; k >= 0; k--) {
        const st = cracks[k];
        if (st.c.removed && st.fade < 0) st.fade = 0.35;
        st.pulse = Math.max(0, st.pulse - dt / 0.2);
        const o = 0.3 + 0.7 * st.pulse; // a dim red glow between beats, a flare on the beat
        if (st.fade >= 0) st.fade -= dt;
        const done = st.fade !== -1 && st.fade <= 0;
        for (const bolt of st.bolts) {
          const fade = st.fade >= 0 ? Math.max(0, st.fade / 0.35) : 1;
          const k = st.pulse;
          bolt.meshes.forEach((m, i) => {
            const L = bolt.layers[i];
            m.visible = !done;
            // the ink fissure stays dark and solid and gapes a little on the beat; the glow inside
            // flares with the beat; the white-hot core is only there on the beat itself
            const op = [1, 0.4 + 2.6 * k, o, k][i];
            const wide = [1 + 0.35 * k, 1 + 1.2 * k, 1 + 0.9 * k, 1 + 0.5 * k][i];
            m.material.uniforms.uOpacity.value = L.opacity * op * fade;
            m.material.uniforms.uWidth.value = bolt.width * L.width * wide;
          });
          if (done) bolt.busy = false;
        }
        if (done) cracks.splice(k, 1);
      }

      for (let k = live.length - 1; k >= 0; k--) {
        const bolt = live[k];
        bolt.life -= dt;
        if (bolt.life > bolt.max) continue; // delayed: not lit yet
        if (bolt.life <= 0) {
          bolt.life = 0;
          for (const m of bolt.meshes) m.visible = false;
          live.splice(k, 1);
          continue;
        }
        const e = boltEnvelope(1 - bolt.life / bolt.max);
        if (e.restrike && !bolt.lit) zigzag(bolt, bolt.a, bolt.b, bolt.amp * 0.8); // re-strikes on a new path
        bolt.lit = !!e.restrike;
        bolt.meshes.forEach((m, i) => {
          const L = bolt.layers[i];
          m.visible = e.o > 0;
          m.material.uniforms.uOpacity.value = L.opacity * e.o;
          m.material.uniforms.uWidth.value = bolt.width * L.width * e.w * (e.flash && i === 3 ? 1.5 : 1);
        });
      }
    },

    clear() {
      for (const bolt of live) {
        bolt.life = 0;
        for (const m of bolt.meshes) m.visible = false;
      }
      live.length = 0;
      jolted.length = 0;
      for (const st of cracks) for (const bolt of st.bolts) {
        bolt.busy = false;
        for (const m of bolt.meshes) m.visible = false;
      }
      cracks.length = 0;
      for (const [enemy, st] of iced) {
        enemy.frost = 0;
        for (const c of st.list) free(c);
        freeRime(st);
      }
      iced.clear();
      for (const c of flying) free(c);
      flying.length = 0;
    },
  };
}
