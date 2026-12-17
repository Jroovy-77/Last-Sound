import * as THREE from 'three';
import { INSTRUMENT_INFO } from '../config.js';
import { createParticleLayer, SHAPE } from './particles.js';
import { FX_LAYER } from './outline.js';
import { createSpecialVfx, hotColor } from './specialVfx.js';
import { createShieldVfx } from './shieldVfx.js';
import { worldUniforms } from '../world/worldMaterial.js';
import { createScars } from './scars.js';
import { createGuitarVfx } from './guitarVfx.js';
import { createDrumVfx } from './drumVfx.js';
import { createFluteVfx } from './fluteVfx.js';
import { createElementVfx } from './elementVfx.js';
import { createMinibossVfx } from './minibossVfx.js';

// Combat VFX. Each attack is built from layers (docs/vfx-plan.md §2):
//   1. ground mark  - flat tapered stroke / crescent / thin rim (pooled shader meshes)
//   2. shard volley - dozens of pointed streaks in the air, varied length and timing
//   3. ink twins    - a dark, slightly larger shard trailing each light shard (the dark outline)
//   4. debris/smoke - dark chunks that fall and land, dark wisps, small embers
//   5. impact flash - white pop + colored bloom + radial shards where a hit lands
// Light layers are additive, dark layers are normal-blended (additive cannot draw black).
//
// Nothing is allocated per hit: ground marks are pooled, particles live in two GPU ring buffers.

const Y = 0.06; // ground marks sit just above the ground to avoid z-fighting
const PI = Math.PI;
const INK = 0x0b0910;
const SMOKE = 0x1a1620;
const AIR = 0xf4f2ee; // monster attacks: plain white air waves (no instrument color)
const rnd = (a, b) => a + Math.random() * (b - a);

// Density budget (docs/vfx-plan.md §6), loosened 2026-12-17 at the user's call: keep the original vivid
// look (no opacity cap on player effects); thin out only in extreme crowds.
const LIVE_BUDGET = 1200; // particles alive at once in the ink + glow layers (specialVfx has its own)
const FAR = 20; // m from the focus (the kid): beyond it an effect keeps only its main layer
const FOOT_Y = 0.035; // ground decals under the effects (Y 0.06); never the same height as another layer
const INK_Y = 0.025;
// kinds drawn in the world layer (layer 0) so characters can stand over them
const WORLD_KINDS = new Set(['ink']);
// normal-attack marks: locked reference (.claude/skills/last-sound-vfx-style), Hits heat never touches them
const ATTACK_KINDS = new Set(['line', 'cone', 'ring', 'wave']);

// Per-instrument feel. Guitar: thin taut strings. Drum: short heavy shards, lots of debris and dust.
// Flute: very long thin streaks, almost no debris, soft wind wisps.
const FLAVOR = {
  guitar: { w: 0.12, len: 0.28, stretch: 0.03, life: 0.42, drag: 7, debris: 5, dust: 1, wisp: 0.3 },
  drum: { w: 0.17, len: 0.3, stretch: 0.028, life: 0.34, drag: 9, debris: 12, dust: 6, wisp: 0.2 },
  flute: { w: 0.075, len: 0.45, stretch: 0.045, life: 0.5, drag: 4.5, debris: 1, dust: 0, wisp: 0.7 },
};
const flavorByColor = new Map(Object.entries(INSTRUMENT_INFO).map(([id, info]) => [info.color, FLAVOR[id]]));
const flavorOf = (color) => flavorByColor.get(color) ?? FLAVOR.guitar;

// ---------- shared geometry (built once) ----------

const lineGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(PI / 2); // uv.y runs 0..1 along z
const discGeo = new THREE.CircleGeometry(1, 64).rotateX(-PI / 2);
const coneGeos = new Map();
function coneGeo(angleDeg) {
  if (!coneGeos.has(angleDeg)) {
    const a = (angleDeg * PI) / 180;
    // Circle sector in XY centered on +Y, then rotate so +Y → +Z.
    coneGeos.set(angleDeg, new THREE.CircleGeometry(1, 40, PI / 2 - a / 2, a).rotateX(PI / 2));
  }
  return coneGeos.get(angleDeg);
}
const sphereGeos = new Map();
function sphereGeo(radius) {
  if (!sphereGeos.has(radius)) sphereGeos.set(radius, new THREE.SphereGeometry(radius, 16, 12));
  return sphereGeos.get(radius);
}

// ---------- ground-mark shaders ----------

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
  uniform float uProgress; // 0 → 1 over the effect's life
  varying vec2 vUv;
  varying vec2 vP;
  // Hell Clock feel (Q-20261217, unlocked by the user): ragged brush edges + a white flash at birth
  float bHash(float n) { return fract(sin(n) * 43758.5453); }
  float bNoise(float x) { float i = floor(x); float f = fract(x); return mix(bHash(i), bHash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  vec3 punch(vec3 c) { return c * 1.4; } // more contrast (user 2026-12-17: colors too faded)
  float flashK() { return 1.0 - smoothstep(0.0, 0.12, uProgress); }
`;

// Brush stroke on the ground: pointed both ends, white spine, head runs out then tail eats in.
const LINE_FRAG = /* glsl */ `${HEAD}
  void main() {
    float v = vUv.y;
    float x = abs(vUv.x - 0.5) * 2.0;
    float head = min(1.0, uProgress * 4.0);
    if (v > head) discard;
    float w = pow(sin(3.14159 * pow(v, 0.7)), 0.8);
    w *= 0.72 + 0.4 * bNoise(v * 11.0);
    float a = 1.0 - smoothstep(w * 0.82, w, x);
    a *= mix(1.0, step(0.32, bNoise(x * 9.0 + 3.0)), smoothstep(0.45, 0.0, v)); // dry tail
    float core = 1.0 - smoothstep(0.0, w * 0.3, x);
    float tail = clamp(uProgress * 1.3 - 0.3, 0.0, 1.0);
    a *= smoothstep(tail, tail + 0.15, v);
    float fl = flashK();
    vec3 col = mix(punch(uColor), vec3(1.0), min(1.0, core * 0.7 + fl * 0.6));
    gl_FragColor = vec4(col, min(1.0, a * uOpacity * 1.35 * (1.0 + fl * 0.5)));
  }
`;

// Crescent front running outward, thinning toward the sides, faint streaks behind it.
const CONE_FRAG = /* glsl */ `${HEAD}
  uniform float uHalf; // half angle, radians
  void main() {
    float r = length(vP);
    float side = abs(atan(vP.x, vP.y)) / uHalf;
    float front = 0.3 + 0.7 * (1.0 - pow(1.0 - min(1.0, uProgress * 2.2), 2.0));
    float thick = mix(0.12, 0.02, side) * (0.65 + 0.6 * bNoise(side * uHalf * 14.0));
    float d = abs(r - front - 0.03 * (bNoise(side * uHalf * 23.0) - 0.5));
    float arc = 1.0 - smoothstep(thick * 0.35, thick, d);
    float core = 1.0 - smoothstep(0.0, thick * 0.4, d);
    float behind = step(r, front) * smoothstep(front - 0.45, front, r);
    float streak = pow(0.5 + 0.5 * sin(side * uHalf * 46.0), 6.0);
    float a = max(arc, behind * (0.08 + 0.22 * streak)) * (1.0 - smoothstep(0.75, 1.0, side));
    float fl = flashK();
    gl_FragColor = vec4(mix(punch(uColor), vec3(1.0), min(1.0, core * 0.8 + fl * 0.6)), min(1.0, a * uOpacity * 1.35 * (1.0 + fl * 0.5)));
  }
`;

// Thin rim expanding outward with a faint wash just inside.
const RING_FRAG = /* glsl */ `${HEAD}
  uniform float uThick;
  void main() {
    float r = length(vP);
    float front = 0.25 + 0.75 * (1.0 - pow(1.0 - min(1.0, uProgress * 1.6), 3.0));
    float ang = atan(vP.x, vP.y);
    float th = uThick * (0.6 + 0.7 * bNoise(ang * 9.0 + 4.0));
    float d = abs(r - front - uThick * 0.6 * (bNoise(ang * 17.0) - 0.5));
    float rim = 1.0 - smoothstep(th * 0.4, th, d);
    float core = 1.0 - smoothstep(0.0, th * 0.35, d);
    float wash = step(r, front) * smoothstep(front - 0.3, front, r) * 0.15;
    float fl = flashK();
    gl_FragColor = vec4(mix(punch(uColor), vec3(1.0), min(1.0, core * 0.8 + fl * 0.6)), min(1.0, max(rim, wash) * uOpacity * 1.35 * (1.0 + fl * 0.5)));
  }
`;

// Orb: dark saturated body, bright fresnel rim, hot white center (reads as a glowing ball, not a flat dot).
const ORB_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
// Orb (user 2026-12-17: "make the ball prettier"): white-hot core, flowing hot bands of the
// instrument color that swirl over the surface, a bright rim and a pulse. The ink shell is a mesh.
const ORB_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec3 n = normalize(vN);
    float facing = max(dot(n, normalize(vV)), 0.0);
    float rim = pow(1.0 - facing, 2.0);
    float swirl = sin(atan(n.y, n.x) * 3.0 + facing * 9.0 - uTime * 14.0) * 0.5 + 0.5;
    float bands = smoothstep(0.55, 0.95, swirl) * (1.0 - facing * 0.6);
    float pulse = 0.85 + 0.15 * sin(uTime * 22.0);
    vec3 hot = mix(uColor * 1.5, vec3(1.0), 0.35);
    vec3 col = uColor * 0.6 + hot * bands * 0.9 + uColor * rim * 1.6 * pulse;
    col = mix(col, vec3(1.0), smoothstep(0.55, 0.95, facing) * 0.95); // white-hot center
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Sound wave: a thin rim whose edge wobbles like a drawn waveform, with a fainter echo rim
// just behind it. Full ring (uArc = PI) for blasts around the kid, or a forward arc ")))"
// that travels out along an attack. Rotation.y aims the arc's center at local +Z.
const WAVE_FRAG = /* glsl */ `${HEAD}
  uniform float uArc;    // half angle of the arc (PI = full ring)
  uniform float uThick;  // rim thickness, fraction of radius
  uniform float uStart;  // radius fraction the wave starts at
  uniform float uWobble; // waveform amplitude, fraction of radius
  uniform float uFreq;   // waveform lobes around the circle
  uniform float uPhase;
  void main() {
    float r = length(vP);
    float ang = atan(vP.x, vP.y);
    float side = abs(ang) / uArc;
    if (side > 1.0) discard;
    float front = mix(uStart, 1.0, 1.0 - pow(1.0 - uProgress, 2.5));
    // two mixed frequencies = an organic waveform; amplitude grows with the radius so a
    // young (small) wave is not a spiky star
    float wave = 0.7 * sin(ang * uFreq + uPhase + uProgress * 9.0)
               + 0.3 * sin(ang * uFreq * 2.37 - uPhase * 1.3 + uProgress * 5.0);
    float wob = uWobble * 1.3 * wave * front * (1.0 - 0.6 * uProgress);
    float d = abs(r - front - wob);
    float t = uThick * (1.0 - 0.5 * uProgress);
    float rim = 1.0 - smoothstep(t * 0.4, t, d);
    float core = 1.0 - smoothstep(0.0, t * 0.35, d);
    float d2 = abs(r - front * 0.88 - wob * 0.5);
    float echo = (1.0 - smoothstep(t * 0.3, t * 0.8, d2)) * 0.4;
    float ends = uArc > 3.1 ? 1.0 : 1.0 - smoothstep(0.6, 1.0, side);
    gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.75), max(rim, echo) * ends * uOpacity);
  }
`;

// Monster windup warning (docs/design-doc.md: plain white, no instrument color). A steady thin rim
// plus a faint fill that grows from the origin to the rim over exactly the windup, so it shows WHEN.
// shape 0 = ring (disc), 1 = lane (line geo), 2 = cone (sector). Opacity never fades during the windup.
const tellFrag = (shape) => /* glsl */ `#define SHAPE ${shape}
  ${HEAD}
  uniform float uThick;  // rim thickness across (fraction of the unit size)
  uniform float uThickB; // lane only: rim thickness along the lane
  uniform float uPulse;  // 0 = no end-of-windup pulse (calm mode)
  uniform float uHalf;   // cone half angle, radians
  float rimA(float d, float t) { return 1.0 - smoothstep(t * 0.4, t, d); }
  void main() {
    float s;
    float rim;
    float tf = uThick;
    #if SHAPE == 0
      s = length(vP);
      rim = rimA(abs(s - 1.0), uThick);
    #elif SHAPE == 1
      s = vUv.y;
      float x = abs(vUv.x - 0.5) * 2.0;
      rim = max(rimA(1.0 - x, uThick), rimA(1.0 - s, uThickB));
      tf = uThickB;
    #else
      s = length(vP);
      float side = abs(atan(vP.x, vP.y)) / uHalf;
      rim = max(rimA(abs(s - 1.0), uThick), rimA((1.0 - side) * uHalf * s, uThick));
    #endif
    float fill = 1.0 - smoothstep(uProgress - 0.03, uProgress, s);
    float front = rimA(abs(s - uProgress), tf) * step(0.001, uProgress);
    float pl = uPulse * smoothstep(0.75, 0.8, uProgress) * (0.5 + 0.5 * sin(uProgress * 90.0));
    float a = rim * 0.55 * (1.0 + 0.8 * pl) + fill * 0.15 + front * 0.3;
    a = min(a, 0.95);
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`;

// Ink seeping out of the floor where a monster is born: an uneven blot that spreads, then fades.
// Normal blending (dark), unit disc; lives in the world layer so the monster stands over it.
const INK_FRAG = /* glsl */ `${HEAD}
  uniform float uSeed;
  void main() {
    float r = length(vP);
    float ang = atan(vP.y, vP.x);
    float edge = 0.78 + 0.12 * sin(ang * 3.0 + uSeed) + 0.08 * sin(ang * 7.0 - uSeed * 1.7);
    float g = 1.0 - pow(1.0 - min(1.0, uProgress * 2.0), 2.0);
    float R = edge * g;
    float a = 1.0 - smoothstep(R * 0.7, R, r);
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`;

// Thin soft ring under the kid's feet (always on), cream like the lamps.
const FOOT_FRAG = /* glsl */ `${HEAD}
  void main() {
    float r = length(vP);
    float rim = smoothstep(0.55, 0.88, r) * (1.0 - smoothstep(0.9, 1.0, r));
    float fill = (1.0 - smoothstep(0.0, 0.9, r)) * 0.12;
    float a = rim * 0.9 + fill;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`;

function markMaterial(frag, extra = {}, world = false) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT_UV,
    fragmentShader: frag,
    uniforms: {
      uColor: { value: new THREE.Color() },
      uOpacity: { value: 1 },
      uWhite: { value: 1 },
      uProgress: { value: 0 },
      ...extra,
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: world ? THREE.NormalBlending : THREE.AdditiveBlending,
    polygonOffset: world,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

const MARKS = {
  line: () => new THREE.Mesh(lineGeo, markMaterial(LINE_FRAG)),
  cone: () => new THREE.Mesh(coneGeo(90), markMaterial(CONE_FRAG, { uHalf: { value: PI / 4 } })),
  ring: () => new THREE.Mesh(discGeo, markMaterial(RING_FRAG, { uThick: { value: 0.1 } })),
  wave: () => new THREE.Mesh(discGeo, markMaterial(WAVE_FRAG, {
    uArc: { value: PI }, uThick: { value: 0.05 }, uStart: { value: 0.2 },
    uWobble: { value: 0.02 }, uFreq: { value: 12 }, uPhase: { value: 0 },
  })),
  tellRing: () => new THREE.Mesh(discGeo, tellMat(0)),
  tellLane: () => new THREE.Mesh(lineGeo, tellMat(1)),
  tellCone: () => new THREE.Mesh(coneGeo(90), tellMat(2)),
  ink: () => new THREE.Mesh(discGeo, markMaterial(INK_FRAG, { uSeed: { value: 0 } }, true)),
};

function tellMat(shape) {
  return markMaterial(tellFrag(shape), {
    uThick: { value: 0.05 }, uThickB: { value: 0.05 }, uPulse: { value: 1 }, uHalf: { value: PI / 4 },
  });
}

const orbTime = { value: 0 }; // shared by every orb material
const orbMaterial = (color) => new THREE.ShaderMaterial({
  vertexShader: ORB_VERT, fragmentShader: ORB_FRAG, uniforms: { uColor: { value: new THREE.Color(color) }, uTime: orbTime },
});
const orbShell = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, transparent: true, opacity: 0.85, depthWrite: false });

export function createVfx(scene) {
  const active = [];
  const free = { line: [], cone: [], ring: [], wave: [], tellRing: [], tellLane: [], tellCone: [], ink: [] };
  const orbMats = new Map(); // color → shared orb material
  const orbs = new Map(); // live projectile mesh → { color, r, f, prev, has }
  const orbMat = (color) => {
    if (!orbMats.has(color)) orbMats.set(color, orbMaterial(color));
    return orbMats.get(color);
  };

  // Reduced motion: fewer particles, no wobble, softer flashes (setCalm).
  let calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // density < 1 when more than LIVE_BUDGET particles are alive: emit proportionally fewer (main layers stay)
  let density = 1;
  const cn = (n) => {
    const k = (calm ? 0.5 : 1) * density;
    return k >= 1 ? n : Math.max(calm || n > 0 ? 1 : 0, Math.round(n * k));
  };
  const fa = (a) => (calm ? a * 0.5 : a);
  // Far from the focus (the kid) an effect keeps only its main layer: no debris, dust, smoke, embers.
  let focus = null;
  const far = (p) => focus !== null && (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2 > FAR * FAR;

  // Per-frame budgets (reset in update): only a safety net, real fights stay far below them.
  const WAVE_BUDGET = 64; // sound-wave meshes per frame
  let waveBudget = WAVE_BUDGET;
  let deathCount = 0;
  let inkBudget = 6; // ink blots per frame
  const warmMeshes = [];
  const sv = { x: 0, y: 0, z: 0 }; // scratch vectors for the orb loop
  const sp = { x: 0, y: 0, z: 0 };

  // Hits heat (setHeat, 0..1 from the Hits tier): colored effects get purer hues and stronger
  // marks as the streak climbs. White, gray and the monsters' air waves are left as they are.
  let heat = 0;
  const HEAT_OPACITY = 0.7; // marks: opacity × (1 + this × heat)
  const HEAT_WHITE = 0.55; // white cores (marks and glow particles) shrink by this × heat

  // Dark first, light on top: the light shard sits inside its dark twin = dark outline.
  const ink = createParticleLayer(scene, { max: 3500, ink: true, renderOrder: 5, brush: true });
  const glow = createParticleLayer(scene, { max: 3500, ink: false, renderOrder: 6, brush: true });
  const glowEmit = glow.emit;
  glow.emit = (o) => {
    if (heat > 0 && o.color !== undefined) o.color = hotColor(o.color, heat);
    glowEmit(o);
  };

  // ---------- ground marks ----------

  function acquire(kind) {
    let m = free[kind].pop();
    if (!m) {
      m = MARKS[kind]();
      m.frustumCulled = false;
      m.layers.set(WORLD_KINDS.has(kind) ? 0 : FX_LAYER);
      scene.add(m);
    }
    m.visible = true;
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    return m;
  }

  function play(kind, mesh, color, life, opacity, delay = 0) {
    const u = mesh.material.uniforms;
    const lit = heat > 0 && !ATTACK_KINDS.has(kind) && kind !== 'ink' && !kind.startsWith('tell') && color !== AIR;
    if (lit) {
      color = hotColor(color, heat);
      opacity = Math.min(1, opacity * (1 + HEAT_OPACITY * heat));
    }
    u.uWhite.value = lit ? 1 - HEAT_WHITE * heat : 1;
    u.uColor.value.set(color);
    u.uOpacity.value = delay > 0 || kind.startsWith('tell') ? 0 : opacity;
    u.uProgress.value = 0;
    active.push({ kind, mesh, life, max: life, baseOpacity: opacity, delay });
  }

  // ---------- particle recipes ----------

  /** A light shard with its dark twin trailing a hair behind on the same path. */
  function shard(color, p, v, o) {
    ink.emit({
      p, v, life: o.life * 1.08, drag: o.drag, w: o.w * 1.75, len: o.len * 1.3, stretch: o.stretch * 1.2,
      color: INK, alpha: 0.75, delay: (o.delay ?? 0) + 0.014,
    });
    glow.emit({ p, v, life: o.life, drag: o.drag, w: o.w, len: o.len, stretch: o.stretch, color, delay: o.delay });
  }

  function debris(p, f, n, spread = 1) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 2 * PI);
      const s = rnd(1.5, 4.5) * spread;
      ink.emit({
        p: { x: p.x + rnd(-0.15, 0.15), y: p.y, z: p.z + rnd(-0.15, 0.15) },
        v: { x: Math.cos(a) * s, y: rnd(3, 7.5), z: Math.sin(a) * s },
        life: rnd(0.7, 1.2), drag: 1.2, grav: 22, w: rnd(0.07, 0.16), shape: SHAPE.CHUNK,
        color: INK, alpha: 0.95, rot: rnd(0, 2 * PI), spin: rnd(-14, 14), delay: rnd(0, 0.04),
      });
    }
  }

  function dust(p, n, radius) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 2 * PI);
      const s = rnd(1, 2.5) * radius;
      ink.emit({
        p: { x: p.x + Math.cos(a) * radius * 0.3, y: 0.25, z: p.z + Math.sin(a) * radius * 0.3 },
        v: { x: Math.cos(a) * s, y: rnd(0.3, 1.2), z: Math.sin(a) * s },
        life: rnd(0.6, 0.9), drag: 3, w: rnd(0.7, 1.3) * Math.min(1.5, 0.5 + radius * 0.25), shape: SHAPE.DOT,
        color: 0x3a3028, alpha: 0.32, rot: rnd(0, 2 * PI), spin: rnd(-1, 1),
      });
    }
  }

  function embers(p, color, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 2 * PI);
      const s = rnd(1, 4) * power;
      glow.emit({
        p, v: { x: Math.cos(a) * s, y: rnd(2, 5), z: Math.sin(a) * s },
        life: rnd(0.35, 0.7), drag: 2, grav: 9, w: rnd(0.05, 0.09), len: 0.08, stretch: 0.012,
        color, alpha: 0.9, delay: rnd(0, 0.05),
      });
    }
  }

  function impact(pos, color, power = 1) {
    const f = flavorOf(color);
    const p = { x: pos.x, y: 0.6, z: pos.z };
    glow.emit({ p, life: 0.09, w: 1.1 * power, shape: SHAPE.DOT, color: 0xffffff, alpha: 0.9 });
    glow.emit({ p, life: 0.2, w: 1.7 * power, shape: SHAPE.DOT, color, alpha: 0.7 });
    ink.emit({ p, life: 0.28, w: 1.6 * power, shape: SHAPE.DOT, color: SMOKE, alpha: 0.35, delay: 0.04 });
    const n = Math.round(7 * power);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 2 * PI);
      const s = rnd(7, 13) * power;
      shard(color, p, { x: Math.cos(a) * s, y: rnd(-1, 4), z: Math.sin(a) * s },
        { life: rnd(0.18, 0.28), drag: 10, w: f.w * 0.8, len: 0.15, stretch: f.stretch * 0.9 });
    }
    debris(p, f, Math.round((f.debris * 0.6 + 1) * power), 0.8);
    embers(p, color, 3);
  }

  /** count shards fanning from origin along dir; spread in radians; width = lateral band in m. */
  function volley(origin, dir, range, spread, count, color, width = 0) {
    const f = flavorOf(color);
    const yaw0 = Math.atan2(dir.x, dir.z);
    const side = { x: dir.z, z: -dir.x };
    for (let i = 0; i < count; i++) {
      const yaw = yaw0 + rnd(-spread / 2, spread / 2);
      const lat = rnd(-width / 2, width / 2);
      const p = { x: origin.x + side.x * lat, y: rnd(0.45, 1.05), z: origin.z + side.z * lat };
      const dist = range * rnd(0.65, 1.08);
      const s = dist * f.drag; // with drag k the shard coasts to v/k
      const v = { x: Math.sin(yaw) * s, y: rnd(-0.6, 0.9), z: Math.cos(yaw) * s };
      shard(color, p, v, {
        life: f.life * rnd(0.85, 1.15), drag: f.drag, w: f.w * rnd(0.7, 1.3), len: f.len * rnd(0.7, 1.3),
        stretch: f.stretch * rnd(0.8, 1.2), delay: rnd(0, 0.07),
      });
    }
    // dark wisps along the path, and a few embers
    const wisps = Math.round(count * f.wisp);
    for (let i = 0; i < wisps; i++) {
      const t = rnd(0.15, 0.9);
      const yaw = yaw0 + rnd(-spread / 2, spread / 2);
      ink.emit({
        p: { x: origin.x + Math.sin(yaw) * range * t, y: rnd(0.3, 0.9), z: origin.z + Math.cos(yaw) * range * t },
        v: { x: Math.sin(yaw) * 1.5, y: rnd(0.2, 0.8), z: Math.cos(yaw) * 1.5 },
        life: rnd(0.45, 0.7), drag: 2, w: rnd(0.35, 0.7), len: rnd(0.8, 1.4), stretch: 0.05, shape: SHAPE.DOT,
        color: SMOKE, alpha: 0.4, delay: t * 0.12,
      });
    }
    embers({ x: origin.x + dir.x * 0.6, y: 0.8, z: origin.z + dir.z * 0.6 }, color, 3);
  }

  function ringBurst(origin, radius, color) {
    const f = flavorOf(color);
    const n = Math.round(14 + radius * 9);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * PI + rnd(-0.35, 0.35); // uneven spacing: no perfect crown
      const s = radius * rnd(0.55, 1.15) * f.drag;
      const p = { x: origin.x + Math.cos(a) * 0.4, y: rnd(0.25, 0.7), z: origin.z + Math.sin(a) * 0.4 };
      shard(color, p, { x: Math.cos(a) * s, y: rnd(0, 1.5), z: Math.sin(a) * s }, {
        life: f.life * rnd(0.8, 1.1), drag: f.drag, w: f.w * rnd(0.6, 1.4), len: f.len * rnd(0.5, 1.3),
        stretch: f.stretch * rnd(0.6, 1.3), delay: rnd(0, 0.07),
      });
    }
    debris({ x: origin.x, y: 0.3, z: origin.z }, f, f.debris, Math.min(2, radius * 0.5));
    dust(origin, f.dust + Math.round(radius), radius);
  }

  // ---------- sound waves + blown dust (the attack "is" sound: docs/vfx-plan.md §5.1) ----------

  /** n full rings rippling out from origin, staggered like an echo. */
  function soundWaves(origin, color, radius, n = 2, { gap = 0.06, life = 0.42, opacity = 0.75, start = 0.15 } = {}) {
    for (let i = 0; i < n; i++) {
      const m = acquire('wave');
      m.position.set(origin.x, Y + 0.01, origin.z);
      m.scale.setScalar(radius * (1 - i * 0.12));
      const u = m.material.uniforms;
      u.uArc.value = PI;
      u.uThick.value = THREE.MathUtils.clamp(0.14 / radius, 0.012, 0.09);
      u.uStart.value = start;
      u.uWobble.value = THREE.MathUtils.clamp(0.09 / radius, 0.008, 0.05);
      u.uFreq.value = 10 + i * 5 + Math.round(radius * 2);
      u.uPhase.value = rnd(0, 2 * PI);
      play('wave', m, color, life * (1 + i * 0.15), opacity * (1 - i * 0.25), i * gap);
    }
  }

  /** ")))" arcs travelling forward along dir out to range. halfAngle in radians. */
  function soundArcs(origin, dir, range, color, halfAngle, n = 3, { gap = 0.05, life = 0.36, opacity = 0.8 } = {}) {
    const yaw = Math.atan2(dir.x, dir.z);
    for (let i = 0; i < n; i++) {
      const m = acquire('wave');
      m.position.set(origin.x, Y + 0.01, origin.z);
      m.rotation.y = yaw;
      m.scale.setScalar(range * (0.55 + 0.45 * ((i + 1) / n)));
      const u = m.material.uniforms;
      u.uArc.value = halfAngle;
      u.uThick.value = THREE.MathUtils.clamp(0.16 / range, 0.015, 0.08);
      u.uStart.value = 0.1;
      u.uWobble.value = THREE.MathUtils.clamp(0.07 / range, 0.006, 0.04);
      u.uFreq.value = 18 + i * 6;
      u.uPhase.value = rnd(0, 2 * PI);
      play('wave', m, color, life, opacity * (1 - i * 0.18), i * gap);
    }
  }

  /**
   * Dust blown off the ground by the sound: pale motes spiralling outward (swirl = tangential speed)
   * plus darker ground puffs. Reads as air being pushed, not as a projectile.
   */
  function blownDust(origin, radius, n, color, { swirl = 1, arcDir = null, arcHalf = PI } = {}) {
    const yaw0 = arcDir ? Math.atan2(arcDir.x, arcDir.z) : 0;
    for (let i = 0; i < n; i++) {
      // angle in the same convention as soundArcs: 0 = +Z (or arcDir)
      const ang = yaw0 + rnd(-arcHalf, arcHalf);
      const ox = Math.sin(ang);
      const oz = Math.cos(ang);
      const r0 = rnd(0.2, 0.6) * Math.min(radius, 2);
      const out = rnd(0.7, 1.1) * radius * 3.2;
      const tang = rnd(0.5, 1.3) * swirl * radius * 1.2 * (Math.random() < 0.5 ? -1 : 1);
      const p = { x: origin.x + ox * r0, y: rnd(0.1, 0.7), z: origin.z + oz * r0 };
      const v = { x: ox * out + oz * tang, y: rnd(0.4, 1.8), z: oz * out - ox * tang };
      const warm = Math.random() < 0.35;
      glow.emit({
        p, v, life: rnd(0.45, 0.85), drag: 3.2, grav: -0.6, w: rnd(0.035, 0.07), len: rnd(0.08, 0.16), stretch: 0.03,
        color: warm ? color : 0xd8cfc0, alpha: warm ? 0.8 : 0.55, delay: rnd(0, 0.08),
      });
      if (i % 3 === 0) {
        ink.emit({
          p: { x: p.x, y: rnd(0.15, 0.35), z: p.z }, v: { x: v.x * 0.45, y: rnd(0.3, 0.9), z: v.z * 0.45 },
          life: rnd(0.55, 0.9), drag: 3, w: rnd(0.5, 1.0), shape: SHAPE.DOT, color: 0x3a3028, alpha: 0.3,
          rot: rnd(0, 2 * PI), spin: rnd(-2, 2), delay: rnd(0, 0.06),
        });
      }
    }
  }

  const BAND_COLORS = Object.values(INSTRUMENT_INFO).map((i) => i.color);

  /** Combo release around the kid: shock flash, big echoing waves, a ring of blown dust. */
  function cast(origin, color, { band = false, power = 1 } = {}) {
    const p = { x: origin.x, y: 0.6, z: origin.z };
    glow.emit({ p, life: 0.1, w: 2.2 * power, shape: SHAPE.DOT, color: 0xffffff, alpha: 0.8 });
    glow.emit({ p, life: 0.28, w: 3.2 * power, shape: SHAPE.DOT, color, alpha: 0.5 });
    ink.emit({ p: { x: p.x, y: 0.3, z: p.z }, life: 0.4, w: 3 * power, shape: SHAPE.DOT, color: SMOKE, alpha: 0.25, delay: 0.05 });
    if (band) {
      // band bonus: one ripple per instrument color
      BAND_COLORS.forEach((c, i) => soundWaves(origin, c, (3.2 + i * 0.9) * power, 1, { gap: 0, life: 0.5 + i * 0.08 }));
    } else {
      soundWaves(origin, color, 3.6 * power, 3, { gap: 0.07, life: 0.5 });
    }
    blownDust(origin, 1.6 * power, Math.round(36 * power), color, { swirl: 1.4 });
    dust(origin, 6, 1.8 * power);
  }

  // ---------- dash (Shift roll) ----------
  // Not an instrument move, so it uses the kid's own colors (cream + mustard hoodie),
  // never an attack color: the player must not read a dodge as a hit.
  const DASH_HOT = 0xfff1d6;
  const DASH_TINT = 0xe8b34a;

  /** Dirt kicked off the ground, thrown mostly along `toward` (unit xz) with some spread. */
  function kick(p, toward, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(toward.z, toward.x) + rnd(-0.9, 0.9);
      const s = rnd(0.5, 1) * speed;
      ink.emit({
        p: { x: p.x + rnd(-0.2, 0.2), y: rnd(0.1, 0.3), z: p.z + rnd(-0.2, 0.2) },
        v: { x: Math.cos(a) * s, y: rnd(0.4, 1.4), z: Math.sin(a) * s },
        life: rnd(0.45, 0.75), drag: 4, w: rnd(0.45, 0.9), shape: SHAPE.DOT,
        color: 0x3a3028, alpha: 0.38, rot: rnd(0, 2 * PI), spin: rnd(-2, 2), delay: rnd(0, 0.03),
      });
    }
    for (let i = 0; i < Math.ceil(n * 0.7); i++) {
      const a = Math.atan2(toward.z, toward.x) + rnd(-1.1, 1.1);
      const s = rnd(1.5, 3.5);
      ink.emit({
        p: { x: p.x, y: 0.12, z: p.z },
        v: { x: Math.cos(a) * s, y: rnd(2, 4.5), z: Math.sin(a) * s },
        life: rnd(0.5, 0.8), drag: 1.5, grav: 20, w: rnd(0.05, 0.1), shape: SHAPE.CHUNK,
        color: INK, alpha: 0.95, rot: rnd(0, 2 * PI), spin: rnd(-14, 14),
      });
    }
  }

  function dashStart(pos, dir) {
    const back = { x: -dir.x, z: -dir.z };
    const p = { x: pos.x, y: 0.5, z: pos.z };
    glow.emit({ p, life: 0.08, w: 0.9, shape: SHAPE.DOT, color: 0xffffff, alpha: 0.7 });
    // small ground ring where the feet push off
    const m = acquire('ring');
    m.position.set(pos.x, Y, pos.z);
    m.scale.setScalar(0.9);
    m.material.uniforms.uThick.value = 0.14;
    play('ring', m, DASH_TINT, 0.22, 0.6);
    // push-off shards fanning backward, low to the ground
    for (let i = 0; i < 8; i++) {
      const a = Math.atan2(back.z, back.x) + rnd(-0.7, 0.7);
      const s = rnd(5, 9);
      shard(i % 3 ? DASH_HOT : DASH_TINT, { x: pos.x, y: rnd(0.15, 0.45), z: pos.z },
        { x: Math.cos(a) * s, y: rnd(0, 1.2), z: Math.sin(a) * s },
        { life: rnd(0.2, 0.3), drag: 9, w: 0.07, len: 0.12, stretch: 0.03 });
    }
    kick(pos, back, 5, 3);
  }

  /** Called every fixed step while dashing: speed streaks left behind + dust at the feet. */
  function dashStep(pos, dir) {
    const side = { x: dir.z, z: -dir.x };
    for (let i = 0; i < 3; i++) {
      const lat = rnd(-0.32, 0.32);
      const p = { x: pos.x + side.x * lat - dir.x * 0.2, y: rnd(0.25, 1.15), z: pos.z + side.z * lat - dir.z * 0.2 };
      // Moves forward slower than the kid, so in world space it trails behind as a long streak.
      const s = rnd(2.5, 5);
      shard(Math.random() < 0.3 ? DASH_TINT : DASH_HOT, p, { x: dir.x * s, y: 0, z: dir.z * s },
        { life: rnd(0.16, 0.26), drag: 6, w: rnd(0.04, 0.07), len: rnd(0.5, 0.9), stretch: 0.05 });
    }
    // faint warm sheen on the body during the i-frames
    glow.emit({ p: { x: pos.x, y: 0.6, z: pos.z }, life: 0.12, w: 0.9, shape: SHAPE.DOT, color: DASH_TINT, alpha: 0.18 });
    if (Math.random() < 0.5) kick(pos, { x: -dir.x, z: -dir.z }, 1, 1.5);
  }

  function dashEnd(pos, dir) {
    kick(pos, dir, 4, 2.5); // skid: dust carries on forward
    embers({ x: pos.x + dir.x * 0.3, y: 0.3, z: pos.z + dir.z * 0.3 }, DASH_HOT, 4, 0.8);
  }

  const yawOf = (dir) => Math.atan2(dir.x, dir.z);

  // ---------- enemy death: the silence it swallowed escapes ----------

  function death(pos, { scale = 1 } = {}) {
    const s = THREE.MathUtils.clamp(scale, 0.6, 3);
    const crowded = deathCount++ >= 8; // a mass kill: only a couple of puffs each
    const p = { x: pos.x, y: 0.5 + 0.25 * Math.min(s, 2), z: pos.z };
    glow.emit({ p, life: 0.1, w: 1.0 * s, shape: SHAPE.DOT, color: 0xffd9a0, alpha: fa(0.7) });
    if (far(p)) return;
    const puffs = crowded ? 2 : cn(Math.round(4 + 2 * s));
    for (let i = 0; i < puffs; i++) {
      const a = rnd(0, 2 * PI);
      const tan = rnd(0.8, 1.6) * (Math.random() < 0.5 ? -1 : 1); // swirl around the body
      const r = rnd(0.1, 0.35) * s;
      ink.emit({
        p: { x: p.x + Math.cos(a) * r, y: p.y + rnd(-0.3, 0.3) * s, z: p.z + Math.sin(a) * r },
        v: { x: Math.cos(a) * 0.5 - Math.sin(a) * tan, y: rnd(0.9, 1.7), z: Math.sin(a) * 0.5 + Math.cos(a) * tan },
        life: rnd(0.8, 1.1), drag: 1.8, grav: -0.5, w: rnd(0.6, 1.1) * s, shape: SHAPE.DOT,
        color: 0x4a4550, alpha: 0.35, rot: rnd(0, 2 * PI), spin: rnd(-1.5, 1.5), delay: rnd(0, 0.06),
      });
    }
    if (crowded) return;
    for (let i = 0, n = cn(Math.round(3 + 2 * s)); i < n; i++) {
      const a = rnd(0, 2 * PI);
      glow.emit({
        p: { x: p.x + Math.cos(a) * 0.2 * s, y: p.y + rnd(-0.2, 0.2), z: p.z + Math.sin(a) * 0.2 * s },
        v: { x: Math.cos(a) * 0.3, y: rnd(0.6, 1.4), z: Math.sin(a) * 0.3 },
        life: rnd(0.9, 1.3), drag: 1.2, grav: -0.3, w: rnd(0.05, 0.09), shape: SHAPE.DOT,
        color: 0xe8dcc4, alpha: 0.8, delay: rnd(0, 0.1),
      });
    }
  }

  // ---------- color burst: color floods back into the gray world from a point ----------
  // Drives worldUniforms.uBurst (world shader). The stage's own saturation is never touched.
  // No gray flash before it (removed 2026-12-17 at the user's call: it washed the colors out).
  const burst = { t: -1, x: 0, z: 0, radius: 9, strength: 1.35, calm: false };

  /** Newest call replaces the running one. calm: softer and slower.
   *  strength > 1 pushes past the true colors: the town's vertex colors are muted, so 1 barely reads. */
  function colorBurst(pos, { radius = 9, strength = 1.35 } = {}) {
    burst.t = 0;
    burst.x = pos.x;
    burst.z = pos.z;
    burst.radius = radius;
    burst.strength = calm ? Math.min(strength, 0.6) : strength;
    burst.calm = calm;
  }

  function updateBurst(dt) {
    if (burst.t < 0) return;
    burst.t += dt;
    const t = burst.t;
    const k = burst.calm ? 1.6 : 1;
    const grow = 0.35 * k;
    const total = 1.3 * k;
    if (t >= total) {
      burst.t = -1;
      worldUniforms.uBurst.value.w = 0;
      return;
    }
    const g = Math.min(1, t / grow);
    const r = burst.radius * (1 - (1 - g) * (1 - g));
    const s = burst.strength * (g < 1 ? g : 1 - (t - grow) / (total - grow));
    worldUniforms.uBurst.value.set(burst.x, burst.z, Math.max(r, 0.001), Math.max(0, s));
  }

  // ---------- ink seeping out of the floor where a monster spawns ----------

  function spawnInk(pos) {
    if (inkBudget <= 0) return;
    inkBudget--;
    const m = acquire('ink');
    m.position.set(pos.x, INK_Y, pos.z);
    m.scale.setScalar(rnd(0.85, 1.15));
    m.material.uniforms.uSeed.value = rnd(0, 2 * PI);
    play('ink', m, INK, 1.1, 0.8);
  }

  // ---------- thin ring under the kid's feet ----------

  let foot = null; // { mesh, target }
  let footTime = 0;
  const footPos = new THREE.Vector3();

  /** Keep a soft cream ring under `object3d` every frame (hidden while it is hidden). Call once. */
  function footRing(object3d) {
    if (!foot) {
      const mesh = new THREE.Mesh(discGeo, markMaterial(FOOT_FRAG, {}, true));
      mesh.material.uniforms.uColor.value.set(0xffe9b8);
      mesh.material.uniforms.uOpacity.value = 0.35;
      mesh.scale.setScalar(0.68);
      mesh.frustumCulled = false; // layer 0: the kid's body can stand over it
      scene.add(mesh);
      foot = { mesh, target: object3d };
    }
    foot.target = object3d;
  }

  function updateFoot(dt) {
    if (!foot) return;
    footTime += dt;
    const m = foot.mesh;
    m.visible = foot.target.visible;
    if (!m.visible) return;
    foot.target.getWorldPosition(footPos);
    m.position.set(footPos.x, FOOT_Y, footPos.z);
    m.material.uniforms.uOpacity.value = calm ? 0.35 : 0.35 * (1 + 0.12 * Math.sin(footTime * 2.2));
  }

  const scars = createScars(scene); // burns left on the floor by hits
  const special = createSpecialVfx(scene);
  const shield = createShieldVfx(scene, { glow, ink, shard, soundWaves, debris, scars, arc: (...a) => api.element?.arc(...a) });
  special.setCalm?.(calm);
  shield.setCalm?.(calm);

  /** Pre-compile every mark shader and orb material so the first big fight does not hitch. */
  function warmup() {
    const kinds = ['line', 'cone', 'ring', 'wave', 'tellRing', 'tellLane', 'tellCone', 'ink'];
    for (const kind of kinds) {
      const made = [acquire(kind), acquire(kind)];
      for (const m of made) {
        m.position.set(0, Y, 0);
        m.scale.setScalar(0.01); // visible so the real render compiles it, but nothing to see
        play(kind, m, 0xffffff, 0.05, 0);
      }
    }
    for (const info of Object.values(INSTRUMENT_INFO)) orbMat(info.color);
    // one tiny orb actually rendered for a few frames compiles the orb shader
    const orb = new THREE.Mesh(sphereGeo(0.05), orbMat(Object.values(INSTRUMENT_INFO)[0].color));
    orb.layers.set(FX_LAYER);
    orb.frustumCulled = false;
    orb.scale.setScalar(0.01);
    scene.add(orb);
    warmMeshes.push({ mesh: orb, left: 0.1 });
    special.warmup?.();
  }

  const api = {
    special,
    shield,
    warmup,
    death,
    colorBurst,
    spawnInk,
    footRing,
    /** Keep a reference to the kid's position: effects > 20 m away drop their extra layers. */
    setFocus(v) {
      focus = v;
      special.setFocus?.(v);
    },
    /** Hits heat 0..1 (main.js: Hits tier / top tier). Higher = purer hues, stronger marks. */
    setHeat(k) {
      heat = THREE.MathUtils.clamp(k || 0, 0, 1);
      special.setHeat?.(heat);
    },
    setCalm(v) {
      calm = !!v;
      special.setCalm?.(calm);
      shield.setCalm?.(calm);
    },
    cast,
    dashStart,
    dashStep,
    dashEnd,

    line(origin, dir, range, width, color) {
      const m = acquire('line');
      m.position.set(origin.x, Y, origin.z);
      m.rotation.y = yawOf(dir);
      m.scale.set(width * 1.4, 1, range);
      play('line', m, color, 0.26, 0.55);
      const count = Math.round(6 + range * 1.4 + width * 6);
      volley(origin, dir, range, 0.12, count, color, width * 0.8);
      soundArcs(origin, dir, Math.min(range, 8) * 0.7, color, PI / 7 + Math.min(0.5, width * 0.15), 2);
      blownDust(origin, 0.9, 8, color, { arcDir: dir, arcHalf: 0.5, swirl: 0.6 });
    },

    cone(origin, dir, range, angle, color) {
      const m = acquire('cone');
      m.geometry = coneGeo(angle);
      m.material.uniforms.uHalf.value = (angle * PI) / 360;
      m.position.set(origin.x, Y, origin.z);
      m.rotation.y = yawOf(dir);
      m.scale.setScalar(range);
      play('cone', m, color, 0.28, 0.5);
      volley(origin, dir, range, (angle * PI) / 180, Math.round(8 + angle / 5 + range * 1.5), color);
      soundArcs(origin, dir, range * 0.95, color, (angle * PI) / 360, 3);
      blownDust(origin, 1.2, 14, color, { arcDir: dir, arcHalf: (angle * PI) / 360, swirl: 0.7 });
    },

    ring(origin, radius, color) {
      const m = acquire('ring');
      m.position.set(origin.x, Y, origin.z);
      m.scale.setScalar(radius);
      m.material.uniforms.uThick.value = THREE.MathUtils.clamp(0.22 / radius, 0.03, 0.16);
      play('ring', m, color, 0.34, 0.7);
      ringBurst(origin, radius, color);
      soundWaves(origin, color, radius * 1.15, 2);
      blownDust(origin, radius * 0.7, Math.round(10 + radius * 5), color);
    },

    // ---- monster attacks: plain white air waves only (no shards, debris or color) ----

    /**
     * Monster windup warning, white and faint, lasting `life` s (the windup).
     * shape 'ring' {radius} | 'lane' {length, width} | 'cone' {range, angle}; dir = unit xz.
     */
    airTell(shape, pos, dir, p, life) {
      if (shape === 'ring') {
        const m = acquire('ring');
        m.position.set(pos.x, Y, pos.z);
        m.scale.setScalar(p.radius);
        m.material.uniforms.uThick.value = THREE.MathUtils.clamp(0.14 / p.radius, 0.02, 0.1);
        play('ring', m, AIR, life, 0.28);
      } else if (shape === 'lane') {
        const m = acquire('line');
        m.position.set(pos.x, Y, pos.z);
        m.rotation.y = yawOf(dir);
        m.scale.set(p.width, 1, p.length);
        play('line', m, AIR, life, 0.2);
      } else if (shape === 'cone') {
        const m = acquire('cone');
        m.geometry = coneGeo(p.angle);
        m.material.uniforms.uHalf.value = (p.angle * PI) / 360;
        m.position.set(pos.x, Y, pos.z);
        m.rotation.y = yawOf(dir);
        m.scale.setScalar(p.range);
        play('cone', m, AIR, life, 0.18);
      }
    },

    /** Monster attack release: a ripple of white air in the same shape as its warning. */
    airWave(shape, pos, dir, p) {
      if (shape === 'ring') {
        soundWaves(pos, AIR, p.radius, 2, { opacity: 0.32, life: 0.4 });
      } else if (shape === 'lane') {
        soundArcs(pos, dir, Math.min(p.length, 4), AIR, PI / 8, 2, { opacity: 0.28 });
      } else if (shape === 'cone') {
        soundArcs(pos, dir, p.range, AIR, (p.angle * PI) / 360, 3, { opacity: 0.32 });
      }
    },

    /** The kid was hurt: a few small blood drops that spray, fall and vanish (no stain left). */
    blood(pos, from = null) {
      const n = 5 + Math.floor(Math.random() * 4);
      const away = from ? Math.atan2(pos.x - from.x, pos.z - from.z) : rnd(0, 2 * PI);
      for (let i = 0; i < n; i++) {
        const a = away + rnd(-0.9, 0.9);
        const s = rnd(1.2, 3);
        ink.emit({
          p: { x: pos.x, y: rnd(0.6, 0.9), z: pos.z },
          v: { x: Math.sin(a) * s, y: rnd(1.5, 3.5), z: Math.cos(a) * s },
          life: rnd(0.35, 0.55), drag: 1.5, grav: 18, w: rnd(0.05, 0.09), shape: SHAPE.DOT,
          color: i % 3 ? 0xa3161c : 0x6e0c10, alpha: 0.95,
        });
      }
    },

    /** Drum quake warning: a thin faint rim where a quake will land in `life` seconds. */
    telegraph(pos, radius, color, life) {
      const m = acquire('ring');
      m.position.set(pos.x, Y, pos.z);
      m.scale.setScalar(radius);
      m.material.uniforms.uThick.value = THREE.MathUtils.clamp(0.12 / radius, 0.02, 0.1);
      play('ring', m, color, Math.max(0.12, life), 0.35);
    },

    /** Boss lands from a jump: wide smoke ring, ground dust, blown motes and thrown chunks. */
    bossLand(at, radius) {
      ink.emit({ p: { x: at.x, y: 0.4, z: at.z }, life: 0.6, w: radius * 2.2, shape: SHAPE.DOT, color: SMOKE, alpha: 0.4 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 2 * PI + rnd(-0.2, 0.2);
        const s = rnd(1, 2) * radius;
        ink.emit({
          p: { x: at.x + Math.cos(a) * radius * 0.4, y: rnd(0.2, 0.5), z: at.z + Math.sin(a) * radius * 0.4 },
          v: { x: Math.cos(a) * s, y: rnd(0.3, 1), z: Math.sin(a) * s },
          life: rnd(0.8, 1.3), drag: 2.5, w: rnd(1, 1.8), shape: SHAPE.DOT, color: SMOKE, alpha: 0.4,
          rot: rnd(0, 2 * PI), spin: rnd(-1.5, 1.5), delay: rnd(0, 0.05),
        });
      }
      dust(at, 10, radius);
      blownDust(at, radius * 0.6, Math.round(20 + radius * 6), 0xd8cfc0, { swirl: 0.8 });
      debris({ x: at.x, y: 0.2, z: at.z }, null, 10, 1.4);
    },

    /** Instrument stolen: streaks of its color flow from `from` (kid) into `to` (boss mic) for `life` s. */
    stealBeam(from, to, color, life = 1.2) {
      const fy = from.y ?? 0.8;
      const ty = to.y ?? 1.6;
      const travel = 0.35;
      const v = { x: (to.x - from.x) / travel, y: (ty - fy) / travel, z: (to.z - from.z) / travel };
      const n = Math.round(life * 40);
      for (let i = 0; i < n; i++) {
        const delay = (i / n) * Math.max(0, life - travel);
        const p = { x: from.x + rnd(-0.12, 0.12), y: fy + rnd(-0.12, 0.12), z: from.z + rnd(-0.12, 0.12) };
        glow.emit({ p, v, life: travel, w: rnd(0.05, 0.09), len: 0.2, stretch: 0.03, color: i % 4 ? color : 0xffffff, alpha: 0.9, delay });
        if (i % 5 === 0) glow.emit({ p, life: 0.2, w: 0.6, shape: SHAPE.DOT, color, alpha: 0.35, delay });
      }
    },

    /** One tick of a held flute beam (finale / spinning sweep): mark + a few streaks, no dust. */
    beamTick(origin, dir, range, width, color, { streaks = 6 } = {}) {
      const m = acquire('line');
      m.position.set(origin.x, Y, origin.z);
      m.rotation.y = yawOf(dir);
      m.scale.set(width * 1.4, 1, range);
      play('line', m, color, 0.16, 0.45);
      volley(origin, dir, range, 0.05, streaks, color, width * 0.6);
    },

    /** Hit landed on an enemy. */
    spark(pos, color) {
      // as the original: every hit gets the full pop + its ring (density only thins it in extreme crowds)
      impact(pos, color, 1);
      soundWaves(pos, color, 0.9, 1, { life: 0.25, opacity: 0.6, start: 0.3 });
    },

    /** Persistent orb owned by a projectile; caller moves it and removes it via removeMesh. */
    projectileMesh(color, radius) {
      const m = new THREE.Mesh(sphereGeo(radius), orbMat(color));
      m.layers.set(FX_LAYER);
      const shell = new THREE.Mesh(sphereGeo(radius), orbShell); // ink outline, like every bright piece
      shell.scale.setScalar(1.28);
      shell.layers.set(FX_LAYER);
      if (color !== AIR) m.add(shell); // monster air orbs stay plain white (skill color table)
      scene.add(m);
      orbs.set(m, { color, r: radius, f: flavorOf(color), px: NaN, pz: NaN });
      return m;
    },

    /** Geometry and material are shared caches, so only detach the mesh. Pops where it ends. */
    removeMesh(m) {
      scene.remove(m);
      const o = orbs.get(m);
      if (o) {
        orbs.delete(m);
        impact(m.position, o.color, 0.6);
      }
    },

    /** A skill's VFX still on screen (the tutorial waits for it before its next step). */
    get busy() { return special.busy; },
    update(dt) {
      waveBudget = WAVE_BUDGET;
      orbTime.value += dt;
      deathCount = 0;
      inkBudget = 6;
      ink.update(dt);
      glow.update(dt);
      special.update(dt);
      scars.update(dt);
      api.element?.update(dt);
      const live = ink.liveCount() + glow.liveCount();
      density = live > LIVE_BUDGET ? Math.max(0.25, LIVE_BUDGET / live) : 1;
      updateBurst(dt);
      updateFoot(dt);

      for (let i = warmMeshes.length - 1; i >= 0; i--) {
        if ((warmMeshes[i].left -= dt) <= 0) { scene.remove(warmMeshes[i].mesh); warmMeshes.splice(i, 1); }
      }

      // orb halo + trail, emitted at the orb's current position
      for (const [m, o] of orbs) {
        const p = { x: m.position.x, y: m.position.y, z: m.position.z };
        glow.emit({ p, life: 0.05, w: o.r * 5, shape: SHAPE.DOT, color: o.color, alpha: 0.55 });
        glow.emit({ p, life: 0.04, w: o.r * 2.4, shape: SHAPE.DOT, color: 0xffffff, alpha: 0.5 });
        // comet tail: brush shards (with ink twins) flung backwards from the orb's motion
        if (dt > 0 && o.color !== AIR && Number.isFinite(o.px) && Math.random() < 0.45) { // sparse: user found it too much
          const vx = (p.x - o.px) / dt;
          const vz = (p.z - o.pz) / dt;
          const a = rnd(-0.12, 0.12); // one tight streak per frame: reads as a comet, not confetti
          shard(o.color, { x: p.x, y: p.y, z: p.z },
            { x: -vx * 0.12 - vz * a, y: 0, z: -vz * 0.12 + vx * a },
            { life: rnd(0.14, 0.2), drag: 4, w: o.r * 0.32, len: o.r * 2.2, stretch: 0.015 });
        }
        o.px = p.x;
        o.pz = p.z;
        glow.emit({
          p: { x: p.x + rnd(-0.08, 0.08), y: p.y + rnd(-0.08, 0.08), z: p.z + rnd(-0.08, 0.08) },
          life: 0.2, w: o.r * 1.0, shape: SHAPE.DOT, color: o.color, alpha: 0.3,
        });
        if (Math.random() < 0.2) {
          ink.emit({
            p, v: { x: rnd(-0.4, 0.4), y: rnd(0.2, 0.8), z: rnd(-0.4, 0.4) }, life: 0.4, drag: 2,
            w: o.r * 2.2, shape: SHAPE.DOT, color: SMOKE, alpha: 0.35, delay: 0.03,
          });
        }
        if (Math.random() < 0.15) embers(p, o.color, 1, 0.5);
      }

      for (let i = active.length - 1; i >= 0; i--) {
        const fx = active[i];
        if (fx.delay > 0) { fx.delay -= dt; continue; } // staggered waves wait unseen
        fx.life -= dt;
        const t = Math.min(1, 1 - Math.max(0, fx.life) / fx.max);
        const u = fx.mesh.material.uniforms;
        u.uProgress.value = t;
        // windup warnings hold their opacity (fast fade-in only); everything else fades out
        u.uOpacity.value = fx.kind.startsWith('tell')
          ? fx.baseOpacity * Math.min(1, (fx.max - fx.life) / 0.05)
          : ATTACK_KINDS.has(fx.kind)
            ? fx.baseOpacity * (1 - THREE.MathUtils.smoothstep(t, 0.65, 1)) // flash, hold, then cut
            : fx.baseOpacity * (1 - t * t);
        if (fx.life <= 0) {
          fx.mesh.visible = false;
          free[fx.kind].push(fx.mesh);
          active.splice(i, 1);
        }
      }
    },
  };
  // Prototype building blocks for other VFX modules (guitarVfx.js). Same helpers the normal attacks use.
  api.kit = {
    shard, volley, impact, debris, dust, embers, ringBurst, soundWaves, soundArcs, blownDust, scars, ink, glow,
    line: (...a) => api.line(...a),
    ring: (...a) => api.ring(...a),
    calm: () => calm,
  };
  api.guitar = createGuitarVfx(api.kit, scene); // guitar specials in the prototype style
  api.flute = createFluteVfx(api.kit); // flute specials: wind, ice shatter on hit
  api.drum = createDrumVfx(api.kit, scene); // drum specials, moved over one at a time
  api.miniboss = createMinibossVfx(api.kit, scene); // miniboss moves in white air
  api.element = createElementVfx(api.kit, scene); // combo elements: guitar lightning (elementVfx.js)
  return api;
}
