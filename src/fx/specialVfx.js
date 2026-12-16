import * as THREE from 'three';
import { createParticleLayer, SHAPE } from './particles.js';
import { FX_LAYER } from './outline.js';
import { INSTRUMENT_INFO } from '../config.js';

// VFX for the instrument specials, the cages and the mini-boss: dust and light in fog, muted
// tints, no neon. Pooled mesh kinds (tapered segment, ring, noisy soft disc; light = additive with
// a white core, ink = normal blending for dark marks) + two particle layers.
// `k` (0.5..1, from the skill level) scales particle counts and opacity: Lv1 is subtle.

export const levelK = (level = 1) => [0.5, 0.72, 0.82, 0.92, 1][Math.max(1, Math.min(5, level)) - 1];

export const DUST = 0x8a8478;
export const ASH = 0x6d6a66;
export const RUST = 0xa8432f;

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// Soft profiles read thinner than a hard strip: widths passed to seg() are multiplied by these.
const GAIN_LIGHT = 2.4;
const GAIN_INK = 1.7;

const segGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(Math.PI / 2); // uv.y runs 0..1 along +Z
const discGeo = new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2);

// Budgets (docs/vfx-plan.md 6), loosened 2026-12-17 at the user's call: keep the original vivid look,
// so no opacity cap below 1; the live particles of this module thin out only near PARTICLE_CAP
// (vfx.js keeps its own budget). Ground marks: MARK_MAX at a time.
const MAX_OPACITY = 1;
const PARTICLE_CAP = 900;
const HEAT_OPACITY = 0.7; // Hits heat: lit marks get opacity * (1 + this * heat)
const HEAT_WHITE = 0.55; // Hits heat: white cores shrink by this * heat
const FAR_FOCUS = 20;
const MARK_MAX = 40;
const MARK_Y0 = 0.015; // below every other effect (rings 0.08, discs 0.05)
const MARK_SLOTS = 8;

// ---------- shaders ----------

const VERT_UV = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vP;
  void main() {
    vUv = uv;
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HEAD = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uWhite; // white-core strength (Hits heat lowers it: purer color)
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;
  varying vec2 vP;
`;

// Brush stroke: pointed ends, soft edges, white core, optional lateral string vibration.
const SEG_FRAG = /* glsl */ `${HEAD}
  uniform float uCore;
  uniform float uSpan;   // quad width, m
  uniform float uHalf;   // half width of the stroke, m
  uniform float uWave;   // vibration amplitude, m
  uniform float uTaper;
  uniform float uInk;
  void main() {
    float v = vUv.y;
    float xm = (vUv.x - 0.5) * uSpan;
    float env = sin(3.14159 * v);
    float off = uWave * env * (0.7 * sin(uTime * 55.0 + uSeed) + 0.3 * sin(v * 9.4 + uTime * 83.0 + uSeed));
    float w = uTaper > 0.5 ? pow(max(sin(3.14159 * pow(v, 0.7)), 0.0), 0.8) : min(1.0, min(v, 1.0 - v) * 14.0);
    float hw = max(uHalf * w, 1e-4);
    float d = abs(xm - off);
    float a = 1.0 - smoothstep(hw * 0.5, hw, d);
    float core = (1.0 - smoothstep(0.0, hw * 0.3, d)) * uCore * (1.0 - uInk);
    vec3 col = mix(uColor, vec3(1.0), core * uWhite);
    gl_FragColor = vec4(col, a * uOpacity);
  }
`;

// Thin soft rim of constant world thickness, white core, faint wash inside, optional wobble.
const RING_FRAG = /* glsl */ `${HEAD}
  uniform float uThick;  // fraction of the radius
  uniform float uWobble; // fraction of the radius
  uniform float uInk;
  void main() {
    float r = length(vP);
    float ang = atan(vP.x, vP.y);
    float wob = uWobble * (0.7 * sin(ang * 11.0 + uSeed + uTime * 6.0) + 0.3 * sin(ang * 25.0 - uSeed - uTime * 4.0));
    float c = 1.0 - uThick - abs(uWobble);
    float d = abs(r - c - wob);
    float rim = 1.0 - smoothstep(uThick * 0.3, uThick, d);
    float core = (1.0 - smoothstep(0.0, uThick * 0.3, d)) * (1.0 - uInk);
    float wash = step(r, c) * smoothstep(c - 0.4, c, r) * 0.16;
    gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.75 * uWhite), max(rim, wash) * uOpacity);
  }
`;

// Ground patch with a slowly drifting, noisy edge (fog, frost mist, scorch, footprints).
const DISC_FRAG = /* glsl */ `${HEAD}
  void main() {
    float r = length(vP);
    float ang = atan(vP.x, vP.y);
    float n = 0.5 * sin(ang * 3.0 + uTime * 0.5 + uSeed) + 0.3 * sin(ang * 7.0 - uTime * 0.7 + uSeed * 2.0) + 0.2 * sin(ang * 13.0 + uTime * 0.9);
    float edge = 0.84 + 0.1 * n;
    float a = 1.0 - smoothstep(edge * 0.25, edge, r);
    float blotch = 0.85 + 0.15 * sin(vP.x * 3.1 + uTime * 0.35 + uSeed) * sin(vP.y * 2.7 - uTime * 0.3);
    gl_FragColor = vec4(uColor, a * blotch * uOpacity);
  }
`;

// See-through prop: fresnel rim bright, faint body.
const GHOST_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const GHOST_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float f = abs(dot(normalize(vN), normalize(vV)));
    float rim = pow(1.0 - f, 2.0);
    vec3 col = mix(uColor, vec3(1.0), rim * 0.65);
    gl_FragColor = vec4(col, (0.14 + rim * 0.9) * uOpacity);
  }
`;

const KINDS = {
  seg: { geo: segGeo, frag: SEG_FRAG, ink: false },
  segInk: { geo: segGeo, frag: SEG_FRAG, ink: true },
  ring: { geo: discGeo, frag: RING_FRAG, ink: false },
  ringInk: { geo: discGeo, frag: RING_FRAG, ink: true },
  disc: { geo: discGeo, frag: DISC_FRAG, ink: true }, // normal blending
};

const tmpC = new THREE.Color();
/** Very dark colors are drawn as ink (normal blending, no white core). */
function isDark(color) {
  const hex = tmpC.set(color).getHex();
  const lum = (0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255)) / 255;
  return lum < 0.15;
}

function markMaterial(kind) {
  const { frag, ink } = KINDS[kind];
  const uniforms = {
    uColor: { value: new THREE.Color() }, uOpacity: { value: 1 }, uWhite: { value: 1 }, uTime: { value: 0 }, uSeed: { value: 0 },
  };
  if (kind.startsWith('seg')) Object.assign(uniforms, {
    uCore: { value: 0.7 }, uSpan: { value: 0.1 }, uHalf: { value: 0.05 }, uWave: { value: 0 }, uTaper: { value: 1 }, uInk: { value: ink ? 1 : 0 },
  });
  if (kind.startsWith('ring')) Object.assign(uniforms, { uThick: { value: 0.1 }, uWobble: { value: 0 }, uInk: { value: ink ? 1 : 0 } });
  return new THREE.ShaderMaterial({
    vertexShader: VERT_UV,
    fragmentShader: frag,
    uniforms,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: ink ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

// Hits heat (vfx.setHeat): pushes a color toward its pure hue (more saturated, a touch deeper).
// Grays and whites (white flashes, smoke, dust) are left as they are. Cached per color and step.
const hotCache = new Map();
const hotC = new THREE.Color();
const hotHsl = { h: 0, s: 0, l: 0 };
export function hotColor(color, k) {
  const q = Math.round(k * 8);
  if (q <= 0 || typeof color !== 'number') return color;
  const key = color * 16 + q;
  let out = hotCache.get(key);
  if (out === undefined) {
    const t = q / 8;
    hotC.set(color).getHSL(hotHsl);
    if (hotHsl.s < 0.25 || hotHsl.l < 0.15) out = color;
    else {
      hotC.setHSL(hotHsl.h, hotHsl.s + (1 - hotHsl.s) * t, hotHsl.l + (0.5 - hotHsl.l) * 0.6 * t);
      out = hotC.getHex();
    }
    hotCache.set(key, out);
  }
  return out;
}

/** See-through prop material: fresnel rim (color -> white at the silhouette), faint body, additive. */
export function ghostMaterial(color, opacity = 0.6) {
  return new THREE.ShaderMaterial({
    vertexShader: GHOST_VERT,
    fragmentShader: GHOST_FRAG,
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: Math.min(opacity, MAX_OPACITY) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// scratch for 3D segments
const vA = new THREE.Vector3();
const vD = new THREE.Vector3();
const vX = new THREE.Vector3();
const vY = new THREE.Vector3();
const vUp = new THREE.Vector3(0, 1, 0);
const mB = new THREE.Matrix4();

export function createSpecialVfx(scene) {
  let calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let heat = 0; // Hits heat 0..1 (vfx.setHeat)
  const glow = createParticleLayer(scene, { max: 2000, ink: false, renderOrder: 6 });
  const ink = createParticleLayer(scene, { max: 2000, ink: true, renderOrder: 5 });
  const free = { seg: [], segInk: [], ring: [], ringInk: [], disc: [] };
  const live = new Set();
  let fogSave = null; // Clear Air: the scene fog before it was pushed back
  let fogTime = 0;
  let time = 0;
  let focus = null; // {x, z}: effects farther than FAR_FOCUS keep only their main layer
  const marks = []; // ground marks, oldest first
  let markSlot = 0;
  let expiry = []; // death times of the particles emitted here (live count = entries after update)

  const far = (p) => !!focus && Math.hypot(p.x - focus.x, p.z - focus.z) > FAR_FOCUS;

  /** Every particle goes through here: budget, far-from-focus cut, opacity cap. o.main = never dropped. */
  function emit(layer, o) {
    if (!o.main) {
      if (expiry.length >= PARTICLE_CAP || far(o.p)) return;
    }
    if (o.alpha !== undefined && o.alpha > MAX_OPACITY) o.alpha = MAX_OPACITY;
    if (heat > 0 && layer === glow) o.color = hotColor(o.color, heat);
    layer.emit(o);
    expiry.push(time + (o.delay ?? 0) + o.life);
  }

  /** Particle count multiplier: thins out as the module's own particle budget fills. */
  const budget = () => (expiry.length > PARTICLE_CAP * 0.85 ? 0.3 : expiry.length > PARTICLE_CAP * 0.6 ? 0.65 : 1);

  function acquire(kind, color, opacity) {
    let m = free[kind].pop();
    if (!m) {
      m = new THREE.Mesh(KINDS[kind].geo, markMaterial(kind));
      m.frustumCulled = false;
      m.layers.set(FX_LAYER);
    }
    const u = m.material.uniforms;
    const lit = kind !== 'segInk' && kind !== 'ringInk' && !isDark(color); // ink and dark marks stay as they are
    m.userData.boost = lit ? 1 + HEAT_OPACITY * heat : 1; // track() fades from the boosted opacity
    u.uColor.value.set(lit ? hotColor(color, heat) : color);
    u.uWhite.value = lit ? 1 - HEAT_WHITE * heat : 1;
    u.uOpacity.value = Math.min(opacity * m.userData.boost, MAX_OPACITY);
    u.uSeed.value = rnd(0, 100);
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    scene.add(m);
    return m;
  }

  /** Track a pooled mesh: fades over `life`, `tick(mesh, t01, dt)` may animate it. */
  function track(kind, mesh, life, opacity, tick = null) {
    const item = { kind, mesh, age: 0, life, opacity: Math.min(opacity * (mesh.userData.boost ?? 1), MAX_OPACITY), tick, mark: false, evict: -1 };
    live.add(item);
    return {
      mesh,
      item,
      remove() { release(item); },
    };
  }

  function release(item) {
    if (!live.delete(item)) return;
    if (item.mark) { const i = marks.indexOf(item); if (i >= 0) marks.splice(i, 1); }
    scene.remove(item.mesh);
    free[item.kind].push(item.mesh);
  }

  /**
   * Tapered brush stroke from a to b. Flat on the ground ({x,z} at height y) or, when a.y / b.y are
   * given (or vertical: true), two crossed vertical planes along the 3D axis.
   * opts: width (m, before the soft-profile gain), life, opacity, taper, core 0..1, wave (m), ink.
   */
  function seg(a, b, {
    color, width = 0.06, life = 0.2, opacity = 0.7, y = 0.7, tick = null,
    taper = true, core = 0.7, wave = 0, ink: forceInk = false, vertical = false, mark = false,
  } = {}) {
    if (mark && far(a)) return { mesh: null, remove() {} };
    const dark = forceInk || isDark(color);
    const kind = dark ? 'segInk' : 'seg';
    const w = width * (dark ? GAIN_INK : GAIN_LIGHT);
    const amp = calm ? 0 : wave;
    const span = w + amp * 2.2;
    const three = vertical || a.y !== undefined || b.y !== undefined;
    const setU = (m, len) => {
      const u = m.material.uniforms;
      u.uSpan.value = span;
      u.uHalf.value = w / 2;
      u.uWave.value = amp;
      u.uTaper.value = taper ? 1 : 0;
      u.uCore.value = core;
      m.scale.set(span, 1, len);
    };
    if (!three) {
      const m = acquire(kind, color, opacity);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      m.position.set(a.x, mark ? MARK_Y0 + (markSlot++ % MARK_SLOTS) * 0.0015 : y, a.z);
      m.rotation.y = Math.atan2(dx, dz);
      setU(m, Math.hypot(dx, dz) || 0.001);
      const h = track(kind, m, life, opacity, tick);
      if (mark) addMark(h.item);
      return h;
    }
    const ay = a.y ?? y;
    const by = b.y ?? y;
    vD.set(b.x - a.x, by - ay, b.z - a.z);
    const len = vD.length() || 0.001;
    vD.divideScalar(len);
    vX.crossVectors(vUp, vD);
    if (vX.lengthSq() < 1e-4) vX.set(1, 0, 0); else vX.normalize();
    vY.crossVectors(vD, vX);
    const handles = [0, 1].map((i) => {
      const m = acquire(kind, color, opacity);
      m.position.set(a.x, ay, a.z);
      if (i) mB.makeBasis(vY, vX.clone().negate(), vD); else mB.makeBasis(vX, vY, vD);
      m.quaternion.setFromRotationMatrix(mB);
      setU(m, len);
      return track(kind, m, life, opacity, tick);
    });
    return { mesh: handles[0].mesh, remove() { handles.forEach((h) => h.remove()); } };
  }

  /** A ground mark: at most MARK_MAX at once, the oldest fades out first. */
  function addMark(item) {
    item.mark = true;
    marks.push(item);
    while (marks.length > MARK_MAX) marks.shift().evict = 0.2;
  }

  /** Jagged chain of tapered strokes (lightning, cracks, strings). 3D when a.y / b.y / vertical. */
  function bolt(a, b, { color, width, life, opacity, y, jitter = 0.25, parts = 5, vertical = false, ...rest } = {}) {
    const three = vertical || a.y !== undefined || b.y !== undefined;
    const ay = a.y ?? y ?? 0.7;
    const by = b.y ?? y ?? 0.7;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    let prev = three ? { x: a.x, y: ay, z: a.z } : a;
    const out = [];
    for (let i = 1; i <= parts; i++) {
      const f = i / parts;
      let next;
      if (three) {
        const j = i === parts ? 0 : rnd(0.3, 1) * jitter;
        const ang = rnd(0, TAU);
        next = { x: a.x + dx * f + Math.cos(ang) * j, y: ay + (by - ay) * f, z: a.z + dz * f + Math.sin(ang) * j };
      } else {
        const off = i === parts ? 0 : (i % 2 ? 1 : -1) * rnd(0.3, 1) * jitter;
        next = { x: a.x + dx * f - (dz / d) * off, z: a.z + dz * f + (dx / d) * off };
      }
      out.push(seg(prev, next, { color, width, life, opacity, y, ...rest }));
      prev = next;
    }
    return out;
  }

  /**
   * Thin soft circle going from radius r0 to r1 over `life`. thick: rim thickness in metres (constant
   * while the radius animates); wobble: sound-wave edge amplitude in metres (0 in calm mode).
   */
  function ring(at, r1, {
    color, r0 = r1 * 0.3, life = 0.35, opacity = 0.6, y = 0.08, thick = 0.2, wobble = 0,
  } = {}) {
    const kind = isDark(color) ? 'ringInk' : 'ring';
    const m = acquire(kind, color, opacity);
    const u = m.material.uniforms;
    const wob = calm ? 0 : wobble;
    m.position.set(at.x, y, at.z);
    m.scale.set(r0, 1, r0);
    const fit = (r) => {
      u.uThick.value = Math.min(0.45, thick / Math.max(r, 0.05));
      u.uWobble.value = Math.min(0.2, wob / Math.max(r, 0.05));
    };
    fit(r0);
    return track(kind, m, life, opacity, (mesh, t) => {
      const r = r0 + (r1 - r0) * (1 - (1 - t) * (1 - t));
      mesh.scale.set(r, 1, r);
      fit(r);
    });
  }

  /** Soft patch on the ground (scorch, frost, fog) with a drifting edge. follow: () => {x,z}. */
  function disc(at, radius, { color, life = 1, opacity = 0.35, y = 0.05, follow = null } = {}) {
    const m = acquire('disc', color, opacity);
    m.position.set(at.x, y, at.z);
    m.scale.set(radius, 1, radius);
    return track('disc', m, life, opacity, follow && ((mesh) => {
      const p = follow();
      mesh.position.set(p.x, y, p.z);
    }));
  }

  const count = (n, k) => Math.max(1, Math.round(n * k * (calm ? 0.6 : 1) * budget()));

  /** Dust thrown out (or pulled in) on the ground. */
  function puff(at, { n = 10, k = 1, color = DUST, radius = 1, alpha = 0.3, inward = false, y = 0.2 } = {}) {
    for (let i = 0; i < count(n, k); i++) {
      const a = rnd(0, TAU);
      const r = inward ? radius : radius * 0.3;
      const s = (inward ? -1 : 1) * rnd(1, 2.2) * radius;
      emit(ink, {
        p: { x: at.x + Math.cos(a) * r, y, z: at.z + Math.sin(a) * r },
        v: { x: Math.cos(a) * s, y: rnd(0.2, 0.9), z: Math.sin(a) * s },
        life: inward ? rnd(0.25, 0.4) : rnd(0.5, 0.85), drag: inward ? 1 : 3, w: rnd(0.3, 0.65), shape: SHAPE.DOT,
        color, alpha, rot: rnd(0, TAU), spin: rnd(-1, 1),
      });
    }
  }

  /** Small motes of tinted light drifting up. */
  function motes(at, { n = 6, k = 1, color, radius = 0.5, y = 0.6, rise = 1, size = 0.09 } = {}) {
    for (let i = 0; i < count(n, k); i++) {
      emit(glow, {
        p: { x: at.x + rnd(-radius, radius), y: y + rnd(-0.2, 0.3), z: at.z + rnd(-radius, radius) },
        v: { x: rnd(-0.5, 0.5), y: rnd(0.3, 1.2) * rise, z: rnd(-0.5, 0.5) },
        life: rnd(0.35, 0.8), drag: 2, w: rnd(0.6, 1.2) * size, shape: SHAPE.DOT, color, alpha: 0.45 + 0.4 * k,
      });
    }
  }

  /** Falling / lifted chips of ground. */
  function debris(at, { n = 8, k = 1, radius = 0.6 } = {}) {
    for (let i = 0; i < count(n, k); i++) {
      emit(ink, {
        p: { x: at.x + rnd(-radius, radius), y: 0.15, z: at.z + rnd(-radius, radius) },
        v: { x: rnd(-1.5, 1.5), y: rnd(2.5, 6), z: rnd(-1.5, 1.5) },
        life: rnd(0.5, 1), drag: 1, grav: 18, w: rnd(0.06, 0.13), shape: SHAPE.CHUNK,
        color: 0x38322c, alpha: 0.95, rot: rnd(0, TAU), spin: rnd(-12, 12),
      });
    }
  }

  /** Light streaks bursting out of a point. */
  function shards(at, color, { n = 10, k = 1, speed = 5, up = 1.5, y = 0.6, size = 1, life = 1, main = false } = {}) {
    for (let i = 0; i < count(n, k); i++) {
      const a = rnd(0, TAU);
      const s = speed * rnd(0.5, 1.2);
      emit(glow, {
        p: { x: at.x, y, z: at.z },
        v: { x: Math.cos(a) * s, y: rnd(0, up) * (s / speed), z: Math.sin(a) * s },
        life: rnd(0.2, 0.4) * life, drag: 7, w: rnd(0.06, 0.11) * size, len: 0.2 * size, stretch: 0.035 * size, color, alpha: 0.5 + 0.4 * k, main,
      });
    }
  }

  const BAND = ['guitar', 'drum', 'flute'].map((i) => INSTRUMENT_INFO[i].color);
  const CREAM = 0xf3d58a;

  /** Finale: 5-6 tapered cream rays (white core) fan out of the kid, 6-8 m, ~0.35 s. */
  function rays(pos, color = CREAM) {
    const n = calm ? 5 : 6;
    const a0 = rnd(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + rnd(-0.12, 0.12);
      const len = rnd(6, 8);
      const from = { x: pos.x + Math.cos(a) * 0.5, z: pos.z + Math.sin(a) * 0.5 };
      const to = { x: pos.x + Math.cos(a) * len, z: pos.z + Math.sin(a) * len };
      seg(from, to, {
        color, width: rnd(0.12, 0.17), life: calm ? 0.5 : 0.35, opacity: calm ? 0.4 : 0.8, y: 0.9 + (i % 2) * 0.12, core: 1,
      });
    }
    ring(pos, 2.6, { color, r0: 0.4, life: 0.3, opacity: calm ? 0.3 : 0.55, y: 0.9, thick: 0.18 });
  }

  /** Band bonus: three arms (guitar, drum, flute colors) wind around the target and tighten. ~0.7 s. */
  function bandSpiral(pos, radius = 2.5) {
    const per = calm ? 6 : 9;
    const life = 0.7;
    const spin = calm ? 2.2 : 6.5;
    for (let arm = 0; arm < 3; arm++) {
      const phase = (arm / 3) * TAU;
      const turns = 1.15 + arm * 0.12; // different twist per arm
      const at = (i, t) => {
        const f = i / per;
        const grow = 0.55 + 0.45 * (1 - (1 - t) * (1 - t)); // opens up while it spins
        const ang = phase + f * turns * TAU + t * spin * (arm === 1 ? -0.6 : 0.8 + arm * 0.1);
        const r = radius * (0.25 + 0.75 * f) * grow;
        return { x: pos.x + Math.cos(ang) * r, z: pos.z + Math.sin(ang) * r };
      };
      for (let i = 0; i < per; i++) {
        seg(at(i, 0), at(i + 1, 0), {
          color: BAND[arm], width: 0.12 + 0.05 * (i / per), life, opacity: 0.8, y: 0.2 + arm * 0.04, core: 0.8,
          tick: (m, t) => {
            const p = at(i, t);
            const q = at(i + 1, t);
            m.position.x = p.x;
            m.position.z = p.z;
            m.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
            m.scale.z = Math.hypot(q.x - p.x, q.z - p.z) || 0.001;
          },
        });
      }
      motes(pos, { n: 3, k: 1, color: BAND[arm], radius: radius * 0.8, y: 0.6 });
    }
  }

  /** Boss heart breaks: sharp slivers in the heart color and the three band colors + a big color ring. */
  function heartShatter(pos, color = 0xff6a5a) {
    const y = pos.y ?? 1;
    const cols = [color, color, ...BAND];
    cols.forEach((c, i) => shards(pos, c, { n: i < 2 ? 12 : 8, k: 1, speed: 11, up: 5, y, size: 1.7, life: 1.8, main: true }));
    ring(pos, 11, { color, r0: 0.8, life: 0.7, opacity: 0.7, y: 0.1, thick: 0.5 });
    ring(pos, 7, { color: BAND[0], r0: 0.5, life: 0.55, opacity: 0.55, y: 0.12, thick: 0.35 });
    ring(pos, 9, { color: BAND[2], r0: 0.5, life: 0.6, opacity: 0.5, y: 0.14, thick: 0.3 });
    motes(pos, { n: 12, k: 1, color, radius: 1.5, y, rise: 1.5, size: 0.14 });
  }

  /** Level 3+ drum mark: ink cracks that stay on the ground for 3 s. */
  function crack(at, radius, { life = 3, n = 3 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.4, 0.4);
      const r = radius * rnd(0.6, 0.95);
      bolt(at, { x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r }, {
        color: 0x1c1712, width: 0.05, life, opacity: 0.8, jitter: 0.25, parts: 2, ink: true, mark: true,
      });
    }
  }

  /** Level 3+ guitar mark: faint orange string lines on the ground along the move, 1.5 s. */
  function strings(from, dir, range, color = INSTRUMENT_INFO.guitar.color) {
    const nx = -dir.z;
    const nz = dir.x;
    for (const off of [-0.18, 0.18]) {
      seg(
        { x: from.x + nx * off, z: from.z + nz * off },
        { x: from.x + dir.x * range + nx * off, z: from.z + dir.z * range + nz * off },
        { color, width: 0.025, life: 1.5, opacity: 0.3, core: 0.5, mark: true },
      );
    }
  }

  return {
    get calm() { return calm; },
    setCalm(v) { calm = !!v; },
    setHeat(k) {
      heat = k;
      glow.setCore(0.9 * (1 - HEAT_WHITE * heat));
    },
    setFocus(p) { focus = p ? { x: p.x, z: p.z } : null; },
    rays,
    bandSpiral,
    heartShatter,
    crack,
    strings,
    seg,
    bolt,
    ring,
    disc,
    puff,
    motes,
    debris,
    shards,
    ghostMaterial,

    /** Cast tell shared by all specials: a dust ring collapses into the kid in 0.15 s. */
    castIn(at, color, k) {
      ring(at, 0.25, { color: DUST, r0: 1.6, life: 0.15, opacity: 0.4 + 0.3 * k, thick: 0.16 });
      puff(at, { n: 10, k, radius: 1.3, inward: true, alpha: 0.28 });
      motes(at, { n: 5, k, color });
    },

    /** Tinted spark that dies to gray ash. */
    spark(at, color, k = 1) {
      motes(at, { n: 5, k, color, radius: 0.2, y: 0.7 });
      shards(at, color, { n: 4, k, speed: 2.5, up: 1, y: 0.7 });
      puff(at, { n: 3, k, color: ASH, radius: 0.35, y: 0.6, alpha: 0.35 });
    },

    /** Glowing note heads circling a point; the returned handle is moved / removed by the caller. */
    orbit(color, { n = 3, radius = 0.7, y = 1.1, size = 0.13 } = {}) {
      let t = rnd(0, TAU);
      return {
        update(dt, at, strength = 1) {
          t += dt * (calm ? 0.8 : 3);
          for (let i = 0; i < n; i++) {
            const a = t + (i * TAU) / n;
            emit(glow, {
              p: { x: at.x + Math.cos(a) * radius, y: y + Math.sin(a * 2) * 0.08, z: at.z + Math.sin(a) * radius },
              life: 0.09, w: size * strength, shape: SHAPE.DOT, color, alpha: 0.8 * strength,
            });
          }
        },
      };
    },

    /** Spinning column of light streaks and dust on a rising helix (Whirlwind). */
    vortex(color, { radius = 2, height = 2.4, k = 1 } = {}) {
      let t = rnd(0, TAU);
      let acc = 0;
      return {
        update(dt, at, strength = 1) {
          t += dt * (calm ? 2 : 6);
          acc += dt * (calm ? 0.6 : 1) * 170 * k * strength;
          for (; acc >= 1; acc -= 1) {
            const h = Math.random();
            const a = t + h * TAU * 1.6 + rnd(-0.3, 0.3);
            const r = radius * (0.25 + 0.75 * h);
            const px = at.x + Math.cos(a) * r;
            const pz = at.z + Math.sin(a) * r;
            const sp = 5 + 5 * h;
            const dark = Math.random() < 0.4;
            emit(dark ? ink : glow, dark
              ? {
                p: { x: px, y: 0.2 + h * height, z: pz },
                v: { x: -Math.sin(a) * sp * 0.6, y: rnd(0.3, 1), z: Math.cos(a) * sp * 0.6 },
                life: rnd(0.4, 0.7), drag: 1.5, w: rnd(0.25, 0.5), shape: SHAPE.DOT, color: DUST, alpha: 0.4 * strength,
                rot: rnd(0, TAU), spin: rnd(-2, 2),
              }
              : {
                p: { x: px, y: 0.2 + h * height, z: pz },
                v: { x: -Math.sin(a) * sp, y: rnd(0.4, 1.2), z: Math.cos(a) * sp },
                life: rnd(0.2, 0.34), drag: 2, w: rnd(0.07, 0.12), len: 0.3, stretch: 0.05, color, alpha: (0.45 + 0.35 * k) * strength,
              });
          }
        },
      };
    },

    /** Push the world fog back for `duration` s (Clear Air). */
    clearAir(duration) {
      const f = scene.fog;
      if (!f) return;
      if (!fogSave) {
        fogSave = { near: f.near, far: f.far, density: f.density };
        if (f.isFogExp2) f.density *= 0.6;
        else { f.near *= 1.3; f.far *= 1.35; }
      }
      fogTime = duration;
    },

    restoreFog() {
      const f = scene.fog;
      if (fogSave && f) {
        if (f.isFogExp2) f.density = fogSave.density;
        else { f.near = fogSave.near; f.far = fogSave.far; }
      }
      fogSave = null;
      fogTime = 0;
    },

    /** Put one invisible mesh of every kind into the scene for a few frames so shaders compile at load. */
    warmup() {
      const at = { x: 0, z: 0 };
      for (let i = 0; i < 2; i++) {
        seg(at, { x: 0.1, z: 0.1 }, { color: DUST, life: 0.05, opacity: 0 });
        seg(at, { x: 0.1, z: 0.1 }, { color: 0x14100c, life: 0.05, opacity: 0 });
        ring(at, 0.2, { color: DUST, life: 0.05, opacity: 0 });
        ring(at, 0.2, { color: 0x14100c, life: 0.05, opacity: 0 });
        disc(at, 0.2, { color: DUST, life: 0.05, opacity: 0 });
      }
    },

    update(dt) {
      time += dt;
      glow.update(dt);
      ink.update(dt);
      let w = 0;
      for (let i = 0; i < expiry.length; i++) if (expiry[i] > time) expiry[w++] = expiry[i];
      expiry.length = w;
      if (fogSave && (fogTime -= dt) <= 0) this.restoreFog();
      for (const item of live) {
        item.age += dt;
        const t = Math.min(1, item.age / item.life);
        item.tick?.(item.mesh, t, dt);
        const u = item.mesh.material.uniforms;
        u.uTime.value = time;
        let fade = Math.min(1, (1 - t) * 3);
        if (item.mark) fade = (1 - t) * Math.min(1, item.age * 6); // ground marks fade over their whole life
        if (item.evict >= 0) {
          item.evict -= dt;
          fade *= Math.max(0, item.evict / 0.2);
          if (item.evict <= 0) { release(item); continue; }
        }
        u.uOpacity.value = item.opacity * fade;
        if (t >= 1) release(item);
      }
    },

    clear() {
      for (const item of [...live]) release(item);
      this.restoreFog();
    },
  };
}
