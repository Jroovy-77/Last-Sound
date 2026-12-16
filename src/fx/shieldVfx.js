import * as THREE from 'three';
import { INSTRUMENT_INFO } from '../config.js';
import { SHAPE } from './particles.js';
import { FX_LAYER } from './outline.js';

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

// staff-line look per instrument: guitar thin and taut, drum thick and beating, flute loose and fast
const STYLE = {
  guitar: { freq: 9, amp: 0.04, thick: 0.02, spin: 1.4, beat: 0 },
  drum: { freq: 4, amp: 0.03, thick: 0.034, spin: 0.6, beat: 1 },
  flute: { freq: 3, amp: 0.11, thick: 0.016, spin: 4, beat: 0 },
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
  varying vec3 vP;
  varying vec3 vN;
  varying vec3 vV;
  float band(float y, float w) { return 1.0 - smoothstep(w * 0.35, w, abs(y)); }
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
    float ripple = 0.0;
    float flash = 0.0;
    if (uHit > 0.0) {
      float d = acos(clamp(dot(vP, uHitDir), -1.0, 1.0));
      float k = 1.0 - uHit;
      ripple = exp(-pow((d - uHit * 2.8) / 0.2, 2.0)) * k;
      flash = (1.0 - smoothstep(0.0, 0.8, d)) * k * k;
    }
    vec3 col = uColor * (0.06 + rim * 0.95 + staff * 0.8 + uBeat * rim * 0.35 + ripple * 0.7)
      + vec3(1.0) * (edge * 0.6 + staff * 0.15 + ripple * 0.85 + flash * 0.7);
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
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ang = atan(p.y, p.x);
    float rim = 1.0 - smoothstep(0.0, 0.04, abs(r - 0.9));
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
      uHit: { value: 0 }, uHitDir: { value: new THREE.Vector3(0, 0, 1) },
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
    uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uAlpha: { value: 0 } },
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
  let calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function applyStyle() {
    for (const m of [shell, outer]) {
      const u = m.material.uniforms;
      u.uFreq.value = style.freq;
      u.uAmp.value = style.amp;
      u.uThick.value = style.thick;
      u.uSpin.value = style.spin * (calm ? 0.3 : 1); // calm: staff lines turn slowly
    }
  }

  function setColor(c) {
    color = c;
    style = styleByColor.get(c) ?? STYLE.guitar;
    for (const m of [shell, outer]) m.material.uniforms.uColor.value.set(c);
    applyStyle();
    ground.material.uniforms.uColor.value.set(c);
  }

  const surface = (dir, s = 1) => ({ x: center.x + dir.x * R * s, y: center.y + dir.y * R * s, z: center.z + dir.z * R * s });
  function randomDir(upOnly = false) {
    const u = rnd(upOnly ? 0 : -1, 1);
    const a = rnd(0, TAU);
    const s = Math.sqrt(1 - u * u);
    return { x: Math.cos(a) * s, y: u, z: Math.sin(a) * s };
  }

  /** Pop in: white flash, light streaks pulled in from around the kid onto the shell. */
  function popIn() {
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
    /** Reduced motion: slow gentle dim instead of the fast expiry flicker, slower staff lines, fewer motes. */
    setCalm(v) {
      calm = !!v;
      applyStyle();
    },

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
    },

    /** Call every frame with the kid's position and player.state.shield (null when none). */
    update(dt, pos, st) {
      center.set(pos.x, pos.y + CY, pos.z);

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
        if (calm) { // ~2 Hz, small amplitude
          flick += dt * TAU * 2;
          alpha = 0.82 + 0.18 * (0.5 + 0.5 * Math.cos(flick));
        } else {
          flick += dt * (7 + (WARN_TIME - timeLeft) * 14);
          alpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.cos(flick));
        }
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

      // a few motes of light drifting up off the shell (flute: swirling around it)
      if (live && (moteT -= dt) <= 0) {
        moteT = calm ? 0.18 : 0.07;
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
