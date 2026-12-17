import * as THREE from 'three';
import { INSTRUMENT_INFO } from '../config.js';
import { SHAPE } from './particles.js';
import { FX_LAYER } from './outline.js';
import { layered } from './props.js';

// Lullaby Shield bubble around the kid (combo "shield", also Heartbeat).
// The bubble is a lullaby you can see: a clear glass shell with a bright fresnel rim, a white hair
// line at the silhouette, and three wobbling "staff lines" of sound that circle it. A dark ink shell
// just outside gives it the same thin black outline as the rest of the game.
// Beats: pop in (overshoot, light pulled inward), breathe, ripple where a block lands,
// flicker when it is about to run out, shatter into shards when it breaks, dissolve when it expires.

const R = 0.85; // bubble radius
const CY = 0.65; // bubble center height
const INK = 0x0b0910;
const POP_TIME = 0.28;
const HIT_TIME = 0.38;
const WARN_TIME = 1.5; // flicker in the last seconds
const OUT_TIME = 0.24; // expire dissolve
const OUTER = 1.16; // 2-block outer shell scale
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// staff-line look per instrument: guitar thin and taut, drum thick and beating, flute loose and fast.
// kind: 0 = lullaby staff lines (drum), 1 = lightning shield (guitar: a crackling web of bolts),
// 2 = ice shield (flute: a dome of frosted ice plates; ice spikes keep breaking out of the floor round it)
const STYLE = {
  guitar: { freq: 9, amp: 0.04, thick: 0.02, spin: 1.4, beat: 0, kind: 1 },
  drum: { freq: 4, amp: 0.03, thick: 0.034, spin: 0.6, beat: 1 },
  flute: { freq: 3, amp: 0.11, thick: 0.016, spin: 4, beat: 0, kind: 2 }, // kind 2 = ice shield
};
const styleByColor = new Map(Object.entries(INSTRUMENT_INFO).map(([id, info]) => [info.color, STYLE[id]]));

const VERT = /* glsl */ `
  varying vec3 vP;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vP = normalize(position);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const GLOW_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uAlpha;
  uniform float uStaff;
  uniform float uFreq;
  uniform float uAmp;
  uniform float uThick;
  uniform float uSpin;
  uniform float uBeat;
  uniform float uHit;
  uniform vec3 uHitDir;
  uniform float uKind;
  varying vec3 vP;
  varying vec3 vN;
  varying vec3 vV;
  float band(float y, float w) { return 1.0 - smoothstep(w * 0.35, w, abs(y)); }
  vec3 hash3(vec3 p) {
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453);
  }
  // distance to the nearest Voronoi cell wall: thin, branching, crack-like lines (the lightning web)
  float cellEdge(vec3 x, float seed) {
    vec3 n = floor(x);
    vec3 f = fract(x);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec3 g = vec3(float(i), float(j), float(k));
      vec3 r = g + hash3(n + g + seed) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return sqrt(d2) - sqrt(d1);
  }
  void main() {
    float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    float rim = pow(f, 2.6);
    float edge = smoothstep(0.86, 0.97, f);
    float lon = atan(vP.x, vP.z);
    float staff = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float y0 = (fi - 1.0) * 0.27 + 0.05;
      float wob = sin(lon * uFreq + uTime * uSpin * (1.0 + fi * 0.35) + fi * 2.1) * uAmp * (1.0 + uBeat * 1.6);
      staff += band(vP.y - y0 - wob, uThick * (1.0 + uBeat * 0.8));
    }
    // lines stay faint over the kid's body, strong toward the rim
    staff *= uStaff * (0.2 + 0.8 * smoothstep(0.15, 0.7, f));
    float web = 0.0;
    float webCore = 0.0;
    if (uKind > 0.5 && uKind < 1.5) {
      // lightning shield: two layers of crack-lines; the layout jumps to a new one every ~0.12 s
      // (a re-strike) and patches flick on and off faster, so it crackles instead of glowing flat
      // warp the cells so the walls zigzag like bolts instead of reading as a glass mesh
      float jt = floor(uTime * 12.0);
      // triangle-wave warp: sharp kinks (a bolt's zigzag), not smooth curls
      vec3 tw = abs(fract(vec3(vP.y * 7.0 + jt * 0.37, vP.z * 8.0 - jt * 0.21, vP.x * 7.5 + jt * 0.53)) - 0.5) - 0.25;
      vec3 q = vP + 0.11 * tw;
      float e1 = cellEdge(q * 1.7, floor(uTime * 8.0) * 1.37); // big cells: long arcs
      float e2 = cellEdge(q * 5.0 + 3.1, floor(uTime * 13.0) * 0.71);
      // only some branches carry current at a time: whole patches flick on and off
      float on1 = step(0.5, fract(sin(dot(floor(vP * 2.2), vec3(12.9, 78.2, 37.7)) + floor(uTime * 10.0) * 3.11) * 43758.55));
      float on2 = step(0.62, fract(sin(dot(floor(vP * 3.5), vec3(39.3, 11.7, 83.1)) + floor(uTime * 20.0) * 7.13) * 43758.55));
      float l1 = (1.0 - smoothstep(0.0, 0.15, e1)) * on1;
      float l2 = (1.0 - smoothstep(0.0, 0.055, e2)) * on2;
      float side = 0.25 + 0.75 * smoothstep(0.1, 0.75, f); // keep the kid readable through the front
      web = (l1 + l2 * 0.35) * side * uStaff;
      webCore = ((1.0 - smoothstep(0.0, 0.045, e1)) * on1 + (1.0 - smoothstep(0.0, 0.016, e2)) * on2 * 0.4) * side * uStaff;
      staff = 0.0;
    }
    float plate = 0.0;
    float seam = 0.0;
    float spark = 0.0;
    if (uKind > 1.5) {
      // ice shield: fixed plates of ice (Voronoi cells); white seams between them, each plate a slightly
      // different frost, thicker and whiter ice toward the base, and a few glinting specks
      vec3 c = vP * 2.6;
      float e = cellEdge(c, 4.0);
      vec3 cid = floor(c + hash3(floor(c)) ); // stable per region: varies the plates' frost
      float shade = fract(sin(dot(cid, vec3(17.1, 31.7, 11.3))) * 4375.85);
      seam = (1.0 - smoothstep(0.02, 0.1, e)) * (0.5 + 0.5 * smoothstep(0.1, 0.8, f)); // chunky seams
      float base = 1.0 - smoothstep(-0.6, 0.5, vP.y);
      plate = (0.1 + 0.4 * floor(shade * 3.0) / 2.0 + 0.35 * base) * (0.45 + 0.55 * f); // stepped frost per plate
      float g = fract(sin(dot(floor(vP * 38.0), vec3(12.9, 78.2, 37.7))) * 43758.55);
      spark = step(0.985, g) * (0.5 + 0.5 * sin(uTime * 6.0 + g * 60.0));
      staff = 0.0;
    }
    float ripple = 0.0;
    float flash = 0.0;
    if (uHit > 0.0) {
      float d = acos(clamp(dot(vP, uHitDir), -1.0, 1.0));
      float k = 1.0 - uHit;
      ripple = exp(-pow((d - uHit * 2.8) / 0.2, 2.0)) * k;
      flash = (1.0 - smoothstep(0.0, 0.8, d)) * k * k;
    }
    float fill = uKind > 1.5 ? 0.6 : uKind > 0.5 ? 0.55 : 1.0; // lightning: an electric field, not a glass ball
    vec3 col = uColor * (fill * (0.06 + rim * 0.95) + staff * 0.8 + uBeat * rim * 0.35 + ripple * 0.7 + web * 1.6)
      + vec3(1.0) * (edge * 0.6 + staff * 0.15 + ripple * 0.85 + flash * 0.7 + webCore * 1.3)
      + mix(uColor, vec3(1.0), 0.55) * plate + vec3(0.9, 0.97, 1.0) * (seam * 0.75 + spark);
    gl_FragColor = vec4(col, uAlpha);
  }
`;

const INK_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    gl_FragColor = vec4(uColor, smoothstep(0.8, 0.94, f) * uAlpha);
  }
`;

const GROUND_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
// ground under the bubble: a bright rim, a dashed inner "note" ring turning slowly, soft fill
const GROUND_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uAlpha;
  uniform float uKind;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ang = atan(p.y, p.x);
    // lightning shield: the rim is a jagged, flickering zigzag of current instead of a clean circle
    float zz = uKind > 0.5 && uKind < 1.5 ? (abs(fract(ang * 9.0 + floor(uTime * 14.0) * 0.37) - 0.5) - 0.25) * 0.09 : 0.0;
    float rim = 1.0 - smoothstep(0.0, 0.04, abs(r - 0.9 - zz));
    if (uKind > 1.5) {
      // ice shield: a frosted floor, grainy and whiter at the dome's foot, fading out ragged
      float gr = fract(sin(dot(floor(p * 40.0), vec2(12.9, 78.2))) * 43758.55);
      float foot = 1.0 - smoothstep(0.0, 0.25, abs(r - 0.8 + (gr - 0.5) * 0.08));
      float frost = (1.0 - smoothstep(0.55, 1.0, r + (gr - 0.5) * 0.15)) * (0.25 + 0.5 * gr);
      gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.7), (foot * 0.6 + frost * 0.35) * uAlpha);
      return;
    }
    float seg = fract(ang * 14.0 / 6.2832 + uTime * 0.2);
    float dash = smoothstep(0.3, 0.4, seg) * (1.0 - smoothstep(0.75, 0.85, seg));
    float inner = (1.0 - smoothstep(0.0, 0.025, abs(r - 0.72))) * dash;
    float fill = (1.0 - smoothstep(0.2, 0.92, r)) * 0.14;
    float a = (rim * 0.75 + inner * 0.5 + fill) * uAlpha;
    gl_FragColor = vec4(uColor + vec3(rim * 0.3), a);
  }
`;

const sphere = new THREE.SphereGeometry(R, 40, 28);
const disc = new THREE.CircleGeometry(1.15, 48).rotateX(-Math.PI / 2);

function glowMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: GLOW_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uAlpha: { value: 1 }, uStaff: { value: 1 },
      uFreq: { value: 9 }, uAmp: { value: 0.04 }, uThick: { value: 0.02 }, uSpin: { value: 1 }, uBeat: { value: 0 },
      uHit: { value: 0 }, uHitDir: { value: new THREE.Vector3(0, 0, 1) }, uKind: { value: 0 },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

function fxMesh(scene, geo, mat, order) {
  const m = new THREE.Mesh(geo, mat);
  m.layers.set(FX_LAYER);
  m.renderOrder = order;
  m.frustumCulled = false;
  m.visible = false;
  scene.add(m);
  return m;
}

/** fx = { glow, ink, shard, soundWaves, debris } from createVfx. */
export function createShieldVfx(scene, fx) {
  const shell = fxMesh(scene, sphere, glowMaterial(), 6);
  const outer = fxMesh(scene, sphere, glowMaterial(), 6);
  outer.material.uniforms.uStaff.value = 0;
  const inkMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: INK_FRAG,
    uniforms: { uColor: { value: new THREE.Color(INK) }, uAlpha: { value: 0.6 } },
    transparent: true, depthWrite: false,
  });
  const inkShell = fxMesh(scene, sphere, inkMat, 5);
  const ground = fxMesh(scene, disc, new THREE.ShaderMaterial({
    vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
    uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uAlpha: { value: 0 }, uKind: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), 4);
  const meshes = [shell, outer, inkShell, ground];

  const center = new THREE.Vector3();
  let ref = null; // the player's current shield object
  let live = false;
  let age = 0;
  let color = 0xffffff;
  let style = STYLE.guitar;
  let blocks = 0;
  let timeLeft = 0;
  let hit = -1; // ripple progress 0..1, -1 = none
  let squash = 0;
  let flick = 0;
  let out = 0; // > 0 while dissolving after expiry
  let moteT = 0;
  let arcT = 0;
  let snowT = 0;
  let calm = false;

  function setColor(c) {
    color = c;
    style = styleByColor.get(c) ?? STYLE.guitar;
    for (const m of [shell, outer]) {
      const u = m.material.uniforms;
      u.uColor.value.set(c);
      u.uFreq.value = style.freq;
      u.uAmp.value = style.amp;
      u.uThick.value = style.thick;
      u.uSpin.value = style.spin;
      u.uKind.value = style.kind ?? 0;
    }
    ground.material.uniforms.uColor.value.set(c);
    ground.material.uniforms.uKind.value = style.kind ?? 0;
  }

  const surface = (dir, s = 1) => ({ x: center.x + dir.x * R * s, y: center.y + dir.y * R * s, z: center.z + dir.z * R * s });
  function randomDir(upOnly = false) {
    const u = rnd(upOnly ? 0 : -1, 1);
    const a = rnd(0, TAU);
    const s = Math.sqrt(1 - u * u);
    return { x: Math.cos(a) * s, y: u, z: Math.sin(a) * s };
  }

  const zappy = () => style.kind === 1 && fx.arc;
  const icy = () => style.kind === 2;

  // ice shield spikes: faceted crystals (ink rim, blue body, white core) that break out of the floor round
  // the dome where the kid is, stay planted there and melt back down: walking leaves a trail of ice
  const crystalGeo = new THREE.OctahedronGeometry(1, 0);
  const rimMat = new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.BackSide });
  const crown = Array.from({ length: 30 }, () => {
    const g = layered(crystalGeo, 0.35, INSTRUMENT_INFO.flute.color); // softer core: reads as ice, not a white tile
    const rimMesh = new THREE.Mesh(crystalGeo, rimMat);
    rimMesh.scale.set(1.6, 1.12, 1.6);
    rimMesh.renderOrder = -1;
    rimMesh.layers.set(FX_LAYER);
    g.add(rimMesh);
    g.visible = false;
    scene.add(g);
    return {
      g, at: new THREE.Vector3(), off: new THREE.Vector3(), size: new THREE.Vector3(), q: new THREE.Quaternion(),
      vel: new THREE.Vector3(), spin: new THREE.Vector3(), fly: 0, life: 0, max: 1,
    };
  });
  const UPV = new THREE.Vector3(0, 1, 0);
  const spikeDir = new THREE.Vector3();
  let spikeT = 0;
  const lastPos = new THREE.Vector3();
  const moveDir = new THREE.Vector3(); // smoothed walking direction (length ~ how much the kid is moving)
  /** One ice spike breaks out of the floor at angle `ang` round `pos`, planted in the world. */
  function spike(pos, ang = rnd(0, TAU), big = Math.random() < 0.6, lead = 0) {
    const c = crown.find((x) => x.life <= 0 && x.fly <= 0) ?? crown.reduce((a, b) => (b.fly <= 0 && b.life < a.life ? b : a));
    const r = R * (big ? rnd(0.9, 1.12) : rnd(0.7, 0.85));
    const tilt = big ? rnd(0.55, 0.85) : rnd(0.3, 0.55); // leaning out: their length shows from above
    // `lead`: walking, it breaks out ahead of the kid (the path ices over before the kid gets there)
    c.at.set(pos.x + Math.sin(ang) * r + moveDir.x * lead, pos.y, pos.z + Math.cos(ang) * r + moveDir.z * lead);
    c.off.set(Math.sin(ang), 0, Math.cos(ang));
    c.q.setFromUnitVectors(UPV, spikeDir.set(Math.sin(ang) * Math.sin(tilt), Math.cos(tilt), Math.cos(ang) * Math.sin(tilt)));
    c.size.set(...(big ? [rnd(0.11, 0.15), rnd(0.6, 0.9), 0] : [rnd(0.08, 0.12), rnd(0.4, 0.6), 0]));
    c.size.z = c.size.x;
    c.max = c.life = rnd(1, 1.4);
    c.fly = 0;
    c.g.visible = true;
    c.g.quaternion.copy(c.q);
    c.g.position.copy(c.at);
    c.g.scale.setScalar(0.0001);
    // the floor cracks open where it breaks out: a puff of ice chips
    if (!calm) for (let i = 0; i < 2; i++) {
      fx.shard(INSTRUMENT_INFO.flute.color, { x: c.at.x, y: 0.1, z: c.at.z },
        { x: c.off.x * rnd(0.8, 2) + rnd(-0.6, 0.6), y: rnd(1.5, 3), z: c.off.z * rnd(0.8, 2) + rnd(-0.6, 0.6) },
        { life: rnd(0.2, 0.3), drag: 5, w: 0.04, len: rnd(0.08, 0.14), stretch: 0.02 });
    }
  }
  /** Cast: a full ring breaks out at once, one after another round the kid. */
  function crownUp(pos) {
    const n = calm ? 8 : 12;
    for (let i = 0; i < n; i++) spike(pos, (i / n) * TAU + rnd(-0.2, 0.2), i % 3 !== 2);
    lastPos.set(pos.x, pos.y, pos.z);
    moveDir.set(0, 0, 0);
    spikeT = 0.1;
  }
  /** The crown bursts: every crystal tumbles away as a chunk. */
  function crownBreak() {
    for (const c of crown) {
      if (c.life <= 0 || c.fly > 0) continue;
      const s = rnd(2, 3.5);
      c.life = 0;
      c.vel.set(c.off.x * s, rnd(2.5, 4.5), c.off.z * s);
      c.spin.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12));
      c.fly = rnd(0.5, 0.65);
    }
  }
  /** Lightning shield: an arc leaving the shell into the air (or down to the floor) like a loose tendril. */
  function tendril(len = rnd(0.6, 1.3), width = 0.045) {
    const d = randomDir();
    if (d.y < -0.2) d.y = -0.2;
    const a = surface(d, 0.98);
    const ground = Math.random() < 0.3;
    const b = ground
      ? { x: a.x + d.x * len, y: 0.04, z: a.z + d.z * len }
      : { x: a.x + d.x * len, y: a.y + d.y * len * 0.8 + rnd(-0.2, 0.3), z: a.z + d.z * len };
    fx.arc(a, b, { width, life: rnd(0.2, 0.3), amp: 0.1 });
    if (ground && fx.scars && !calm) fx.scars.stroke(b, { x: d.x, z: d.z }, color, 0.3);
  }

  /** Pop in: white flash, light streaks pulled in from around the kid onto the shell. */
  function popIn() {
    if (zappy()) for (let i = 0; i < 6; i++) tendril(rnd(0.7, 1.3), 0.045);
    if (icy()) crownUp({ x: center.x, y: center.y - CY, z: center.z });
    const p = { x: center.x, y: center.y, z: center.z };
    fx.glow.emit({ p, life: 0.12, w: 2.2, shape: SHAPE.DOT, color: 0xffffff, alpha: 0.8 });
    fx.glow.emit({ p, life: 0.3, w: 2.8, shape: SHAPE.DOT, color, alpha: 0.45 });
    const drag = 7;
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, TAU);
      const r0 = rnd(2, 2.8);
      const y = rnd(0.2, 1.3);
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const dist = r0 - R * 0.95;
      fx.glow.emit({
        p: { x: center.x + dx * r0, y, z: center.z + dz * r0 },
        v: { x: -dx * dist * drag, y: (center.y - y) * drag * 0.6, z: -dz * dist * drag },
        life: 0.3, drag, w: rnd(0.04, 0.07), len: 0.12, stretch: 0.03,
        color: i % 3 ? color : 0xffffff, alpha: 0.9, delay: rnd(0, 0.06),
      });
    }
  }

  function shards(n, s, power) {
    for (let i = 0; i < n; i++) {
      const d = randomDir();
      const sp = rnd(3.5, 7.5) * power;
      fx.shard(color, surface(d, s), { x: d.x * sp, y: d.y * sp + rnd(1, 3), z: d.z * sp },
        { life: rnd(0.35, 0.55), drag: 5, w: rnd(0.07, 0.12), len: rnd(0.2, 0.34), stretch: 0.035, delay: rnd(0, 0.03) });
    }
  }

  /** Broken by a hit: the glass bursts into colored shards with ink twins, dark chunks fall. */
  function shatter() {
    const p = { x: center.x, y: center.y, z: center.z };
    if (zappy()) for (let i = 0; i < 9; i++) tendril(rnd(1.2, 2), 0.06); // the stored charge bursts out
    if (icy()) crownBreak();
    fx.glow.emit({ p, life: 0.1, w: 2.4, shape: SHAPE.DOT, color: 0xffffff, alpha: 0.9 });
    fx.glow.emit({ p, life: 0.26, w: 3, shape: SHAPE.DOT, color, alpha: 0.55 });
    shards(34, 1, 1);
    fx.debris(p, null, 7, 0.9);
    fx.soundWaves(center, color, 2.2, 2, { life: 0.4 });
  }

  /** Ran out of time: the shell drifts apart as rising motes of light. */
  function dissolve() {
    for (let i = 0; i < 22; i++) {
      const d = randomDir();
      fx.glow.emit({
        p: surface(d), v: { x: d.x * 0.8, y: rnd(0.6, 1.6), z: d.z * 0.8 }, life: rnd(0.5, 0.8), drag: 2, grav: -0.5,
        w: rnd(0.04, 0.07), shape: SHAPE.DOT, color: i % 4 ? color : 0xffffff, alpha: 0.85,
      });
    }
    fx.soundWaves(center, color, 1.5, 1, { life: 0.35, opacity: 0.5 });
  }

  function hideAll() {
    for (const m of meshes) m.visible = false;
  }

  return {
    setCalm(c) { calm = !!c; },
    /** A hit was blocked by the shield; `from` = attacker position. */
    block(from) {
      if (!live) return;
      const dx = from.x - center.x;
      const dz = from.z - center.z;
      const len = Math.hypot(dx, dz) || 1;
      const dir = new THREE.Vector3(dx / len, 0.15, dz / len).normalize();
      shell.material.uniforms.uHitDir.value.copy(dir);
      hit = 0;
      squash = 1;
      const p = surface(dir);
      fx.glow.emit({ p, life: 0.1, w: 0.9, shape: SHAPE.DOT, color: 0xffffff, alpha: 0.9 });
      fx.glow.emit({ p, life: 0.22, w: 1.3, shape: SHAPE.DOT, color, alpha: 0.7 });
      for (let i = 0; i < 10; i++) {
        const a = Math.atan2(dir.x, dir.z) + rnd(-0.9, 0.9);
        const sp = rnd(5, 10);
        fx.shard(color, p, { x: Math.sin(a) * sp, y: rnd(0, 3), z: Math.cos(a) * sp },
          { life: rnd(0.18, 0.28), drag: 9, w: 0.08, len: 0.16, stretch: 0.03 });
      }
      fx.soundWaves({ x: p.x, z: p.z }, color, 0.9, 1, { life: 0.28, opacity: 0.7, start: 0.3 });
      if (zappy()) {
        for (let i = 0; i < 3; i++) {
          fx.arc(p, { x: p.x + dir.x * rnd(0.4, 0.8) + rnd(-0.3, 0.3), y: p.y + rnd(-0.3, 0.4), z: p.z + dir.z * rnd(0.4, 0.8) + rnd(-0.3, 0.3) },
            { width: 0.04, life: 0.22 });
        }
      }
    },

    /** Call every frame with the kid's position and player.state.shield (null when none). */
    update(dt, pos, st) {
      center.set(pos.x, pos.y + CY, pos.z);
      // ice spikes (run even after the shield is gone): planted ones rise out of the floor, hold, then sink
      // back and melt where they stand; broken ones tumble away as chunks
      for (const c of crown) {
        if (c.life > 0 && c.fly <= 0) {
          c.life -= dt;
          if (c.life <= 0) { c.g.visible = false; continue; }
          const t = c.max - c.life;
          const g = Math.min(1, t / 0.09);
          const up = 1 + 2.2 * (g - 1) ** 3 + 1.2 * (g - 1) ** 2; // ease-out-back: it cracks up out of the floor
          const melt = Math.min(1, c.life / 0.35);
          const k = up * melt;
          c.g.scale.set(c.size.x * Math.max(k, 0.0001), c.size.y * Math.max(k, 0.0001), c.size.z * Math.max(k, 0.0001));
          c.g.position.set(c.at.x, c.at.y + 0.02 - (1 - melt) * c.size.y * 0.5, c.at.z);
          continue;
        }
        if (c.fly <= 0) continue;
        c.fly -= dt;
        if (c.fly <= 0) { c.g.visible = false; continue; }
        c.vel.y -= 14 * dt;
        c.g.position.addScaledVector(c.vel, dt);
        if (c.g.position.y < 0.05) { c.g.position.y = 0.05; c.vel.y *= -0.3; c.vel.x *= 0.5; c.vel.z *= 0.5; }
        c.g.rotation.x += c.spin.x * dt;
        c.g.rotation.y += c.spin.y * dt;
        c.g.rotation.z += c.spin.z * dt;
        const k = Math.min(1, c.fly / 0.15) * 0.75;
        c.g.scale.set(c.size.x * k * 1.6, c.size.y * k * 0.7, c.size.z * k * 1.2); // stubby, uneven chunks
      }

      if (st && st !== ref) { // new cast (or recast on top)
        setColor(st.color ?? 0xffffff);
        age = live ? Math.min(age, POP_TIME * 0.4) : 0;
        live = true;
        out = 0;
        hit = -1;
        popIn();
      }
      if (st) {
        if (st.blocks < blocks && blocks >= 2) shards(18, OUTER, 0.8); // outer shell gone
        blocks = st.blocks;
        timeLeft = st.time;
      } else if (live) {
        live = false;
        if (blocks <= 0 || timeLeft > 0.08) shatter();
        else { dissolve(); out = OUT_TIME; }
        if (out <= 0) hideAll();
      }
      ref = st;

      if (!live && out <= 0) return;
      age += dt;

      // scale: overshoot pop, breathing, drum beat bump, squash on a block
      const k = Math.min(1, age / POP_TIME);
      const pop = k < 1 ? 0.2 + 0.8 * (1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2)) : 1;
      const beat = style.beat ? Math.exp(-(age % 1) * 7) * Math.min(1, age) : 0;
      squash = Math.max(0, squash - dt * 6);
      let s = pop * (1 + 0.025 * Math.sin(age * 3.2) + 0.05 * beat - 0.1 * squash);

      let alpha = 1;
      if (live && timeLeft < WARN_TIME) {
        flick += dt * (7 + (WARN_TIME - timeLeft) * 14);
        alpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.cos(flick));
      }
      if (out > 0) {
        out -= dt;
        const o = Math.max(0, out / OUT_TIME);
        alpha *= o;
        s *= 1 + (1 - o) * 0.15;
        if (out <= 0) { hideAll(); return; }
      }

      if (hit >= 0) {
        hit += dt / HIT_TIME;
        if (hit >= 1) hit = -1;
      }

      const su = shell.material.uniforms;
      su.uTime.value = age;
      su.uAlpha.value = alpha;
      su.uBeat.value = beat;
      su.uHit.value = Math.max(0, hit);
      shell.position.copy(center);
      shell.scale.setScalar(s);
      inkShell.position.copy(center);
      inkShell.scale.setScalar(s * 1.035);
      inkMat.uniforms.uAlpha.value = 0.6 * alpha;

      const two = live && blocks >= 2;
      outer.visible = two;
      if (two) {
        const ou = outer.material.uniforms;
        ou.uTime.value = age;
        ou.uAlpha.value = 0.55 * alpha;
        ou.uBeat.value = beat;
        outer.position.copy(center);
        outer.scale.setScalar(s * OUTER);
      }

      const gu = ground.material.uniforms;
      gu.uTime.value = age;
      gu.uAlpha.value = Math.min(1, age / POP_TIME) * alpha * (0.7 + 0.3 * beat);
      ground.position.set(center.x, pos.y + 0.07, center.z);
      ground.scale.setScalar(pop);
      shell.visible = inkShell.visible = ground.visible = true;

      if (icy()) {
        // new spikes keep breaking out round the kid: steadily, and faster while walking
        // walking direction, smoothed: unit-ish while walking, fades to 0 standing still
        if (dt > 0) {
          const vx = (pos.x - lastPos.x) / dt;
          const vz = (pos.z - lastPos.z) / dt;
          const sp = Math.hypot(vx, vz);
          const m = Math.min(1, dt * 8);
          moveDir.x += ((sp > 0.5 ? vx / sp : 0) - moveDir.x) * m;
          moveDir.z += ((sp > 0.5 ? vz / sp : 0) - moveDir.z) * m;
        }
        lastPos.set(pos.x, pos.y, pos.z);
        spikeT -= dt;
        if (live && out <= 0 && spikeT <= 0) {
          const walking = moveDir.length() > 0.3;
          spikeT = walking ? (calm ? rnd(0.1, 0.14) : rnd(0.035, 0.06)) : calm ? rnd(0.18, 0.26) : rnd(0.08, 0.13);
          if (walking) {
            // ahead and to the front sides, pushed out in front of the kid
            const heading = Math.atan2(moveDir.x, moveDir.z);
            spike(pos, heading + rnd(-0.9, 0.9), Math.random() < 0.7, rnd(1.3, 2.4));
          } else spike(pos);
        }
        // snow: white specks drifting down round the dome; cold mist pooling at its foot
        if (live && (snowT -= dt) <= 0) {
          snowT = calm ? 0.2 : 0.06;
          const a = rnd(0, TAU);
          const r = rnd(0.3, 1.5);
          fx.glow.emit({
            p: { x: center.x + Math.sin(a) * r, y: rnd(1.3, 2), z: center.z + Math.cos(a) * r },
            v: { x: rnd(-0.2, 0.2), y: rnd(-0.7, -0.4), z: rnd(-0.2, 0.2) }, life: rnd(1, 1.5), drag: 0.5,
            w: rnd(0.03, 0.05), shape: SHAPE.DOT, color: 0xffffff, alpha: 0.9,
          });
          if (!calm && Math.random() < 0.35) {
            const b = rnd(0, TAU);
            fx.glow.emit({
              p: { x: center.x + Math.sin(b) * R * 1.05, y: 0.15, z: center.z + Math.cos(b) * R * 1.05 },
              v: { x: Math.sin(b) * 0.5, y: 0.05, z: Math.cos(b) * 0.5 }, life: rnd(0.8, 1.2), drag: 1.2,
              w: rnd(0.45, 0.7), shape: SHAPE.DOT, color: 0xcfefff, alpha: 0.13,
            });
          }
        }
      }
      // lightning shield: loose tendrils keep arcing off the shell
      if (live && zappy() && (arcT -= dt) <= 0) {
        arcT = calm ? rnd(0.3, 0.5) : rnd(0.06, 0.14);
        tendril();
      }
      // a few motes of light drifting up off the shell (flute: swirling around it)
      if (live && !icy() && (moteT -= dt) <= 0) {
        moteT = 0.07;
        const d = randomDir(true);
        const swirl = style.spin > 2 ? 1.6 : 0.3;
        fx.glow.emit({
          p: surface(d), v: { x: d.x * 0.2 + d.z * swirl, y: rnd(0.3, 0.8), z: d.z * 0.2 - d.x * swirl },
          life: rnd(0.6, 0.9), drag: 1.5, w: rnd(0.035, 0.06), shape: SHAPE.DOT, color, alpha: 0.7 * alpha,
        });
      }
    },
  };
}
