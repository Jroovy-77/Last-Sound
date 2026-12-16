import * as THREE from 'three';
import { FX_LAYER } from './outline.js';

// GPU particle layer: one InstancedMesh, motion solved in the vertex shader from spawn data,
// so the CPU only writes a particle once (at spawn) and never touches it again.
//
// Each particle is a camera-facing quad stretched along its screen-space velocity:
// fast shards read as long pointed streaks and shorten as drag slows them (docs/vfx-plan.md §2.1).
//
// Two layers are used by vfx.js: an additive "glow" layer (light) and a normal-blended "ink"
// layer (dark outlines, debris, smoke). Additive cannot draw black, hence the second layer.

export const SHAPE = { SHARD: 0, DOT: 1, CHUNK: 2 };

const VERT = /* glsl */ `
  uniform float uTime;
  uniform float uBrush; // 1 = Hell Clock brush/hold look (normal attacks), 0 = original (specials)
  attribute vec3 aP0;   // spawn position
  attribute vec3 aV;    // spawn velocity
  attribute vec4 aT;    // birth, life, drag, gravity
  attribute vec4 aS;    // width, length, stretch (len per unit of speed), shape
  attribute vec4 aC;    // rgb, alpha
  attribute vec2 aR;    // rotation, spin (used when stretch == 0)
  varying vec2 vUv;
  varying vec4 vC;
  varying float vShape;
  varying float vAge;
  varying float vMove;
  varying float vSeed;
  void main() {
    vSeed = fract(sin(dot(aP0 + aV, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float t = uTime - aT.x;
    float age = t / aT.y;
    if (age < 0.0 || age > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float k = aT.z;
    float travel = k > 0.0 ? (1.0 - exp(-k * t)) / k : t;
    vec3 g = vec3(0.0, -aT.w, 0.0);
    vec3 p = aP0 + aV * travel + 0.5 * g * t * t;
    vec3 v = aV * exp(-k * t) + g * t;
    if (p.y < 0.05) { p.y = 0.05; v = vec3(0.0); } // debris lands and stays

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec2 vv = (modelViewMatrix * vec4(v, 0.0)).xy;
    float speed = length(vv);
    // a held shard keeps its slash length and direction while it slows (Hell Clock: flash, hold, cut)
    vec2 vv0 = (modelViewMatrix * vec4(aV, 0.0)).xy;
    float speed0 = length(vv0);
    float hold = mix(speed, max(speed, speed0 * 0.6), uBrush);
    float ang = aR.x + aR.y * t;
    vec2 dir = aS.z > 0.0 ? (speed > speed0 * 0.15 * uBrush && speed > 1e-3 ? vv / speed : (speed0 > 1e-3 ? vv0 / speed0 : vec2(1.0, 0.0))) : vec2(cos(ang), sin(ang));
    vec2 side = vec2(dir.y, -dir.x); // keeps the quad's winding facing the camera (det +1)

    float grow = smoothstep(0.0, 0.06, age);
    float len = (aS.y + aS.z * hold) * grow;
    float w = aS.x * grow * (aS.w < 0.5 ? mix(1.0 - age * 0.7, 1.0 - 0.7 * smoothstep(0.6, 1.0, age), uBrush) : 1.0); // shards hold, then thin out
    mv.xy += dir * position.y * len + side * position.x * w;
    gl_Position = projectionMatrix * mv;

    vUv = position.xy * 2.0;
    vC = aC;
    vShape = aS.w;
    vAge = age;
    // stretched shards die as they slow down instead of hanging still in the air
    vMove = aS.z > 0.0 ? mix(smoothstep(0.6, 3.5, speed), 1.0, uBrush) : 1.0; // brush: the age fade cuts them instead
  }
`;

const FRAG = /* glsl */ `
  uniform float uInk;
  uniform float uBrush;
  uniform float uCore; // how white the hot center gets (vfx setHeat lowers it: purer color)
  varying vec2 vUv;
  varying vec4 vC;
  varying float vShape;
  varying float vAge;
  varying float vMove;
  varying float vSeed;
  float pHash(float n) { return fract(sin(n) * 43758.5453); }
  float pNoise(float x) { float i = floor(x); float f = fract(x); return mix(pHash(i), pHash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main() {
    vec2 c = vUv; // x across, y along motion, both -1..1
    float a;
    float core;
    if (vShape < 0.5) {
      // pointed both ends, fattest a little behind the head, long thin tail
      float prof = c.y > 0.2 ? (1.0 - c.y) / 0.8 : (c.y + 1.0) / 1.2;
      prof = pow(clamp(prof, 0.0, 1.0), 0.9);
      // brush shard: ragged width along its length, dry-brush gaps in the tail
      prof *= 1.0 + uBrush * (-0.2 + 0.3 * pNoise(c.y * 3.0 + vSeed * 40.0));
      float d = abs(c.x) / max(prof, 1e-3);
      a = 1.0 - smoothstep(mix(0.7, 0.82, uBrush), 1.0, d);
      a *= mix(1.0, step(0.3, pNoise(c.x * 6.0 + vSeed * 17.0)), smoothstep(0.0, -1.0, c.y) * uBrush);
      core = 1.0 - smoothstep(0.0, 0.5, d);
    } else if (vShape < 1.5) {
      float r = length(c);
      a = pow(max(0.0, 1.0 - r), 1.6);
      core = pow(max(0.0, 1.0 - r * 2.0), 2.0);
    } else {
      // jagged chunk
      float th = atan(c.y, c.x);
      float d = length(c) * (1.0 + 0.22 * sin(th * 3.0 + 1.7) + 0.12 * sin(th * 5.0));
      a = 1.0 - smoothstep(0.62, 0.72, d);
      core = 0.0;
    }
    // flash white at birth, hold, then cut fast (Hell Clock timing)
    float fade = (1.0 - smoothstep(mix(0.55, 0.75, uBrush), 1.0, vAge)) * vMove;
    float flash = (1.0 - smoothstep(0.0, 0.15, vAge)) * step(vShape, 1.5) * uBrush;
    vec3 col = uInk > 0.5 ? vC.rgb : mix(vC.rgb, vec3(1.0), min(1.0, core * uCore + flash * 0.5));
    float alpha = a * fade * vC.a;
    // brush layers: more contrast - hotter, denser light shards and blacker ink twins
    if (uBrush > 0.5) {
      if (uInk > 0.5) { col *= 0.55; alpha = min(1.0, alpha * 1.4); }
      else { col *= 1.45; alpha = min(1.0, alpha * 1.3); }
    }
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createParticleLayer(scene, { max = 3000, ink = false, renderOrder = 0, brush = false } = {}) {
  const base = new THREE.PlaneGeometry(1, 1); // x,y in -0.5..0.5
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));

  const specs = { aP0: 3, aV: 3, aT: 4, aS: 4, aC: 4, aR: 2 };
  const attrs = {};
  for (const [name, size] of Object.entries(specs)) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    attrs[name] = a;
  }
  // Start everything dead (birth far in the past).
  for (let i = 0; i < max; i++) {
    attrs.aT.array[i * 4] = -1e6;
    attrs.aT.array[i * 4 + 1] = 1;
  }
  geo.instanceCount = max;

  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uInk: { value: ink ? 1 : 0 }, uCore: { value: 0.9 }, uBrush: { value: brush ? 1 : 0 } },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: ink ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  mesh.layers.set(FX_LAYER); // drawn after the outline pass, never outlined
  scene.add(mesh);

  const expire = new Float64Array(max); // time each slot dies (for the live-particle budget)
  let head = 0;
  let dirtyLo = Infinity;
  let dirtyHi = -1;
  const color = new THREE.Color();

  return {
    get time() { return material.uniforms.uTime.value; },

    /** White-hot center strength of glow particles (default 0.9). */
    setCore(k) { material.uniforms.uCore.value = k; },

    /** Particles still alive or waiting on their delay (vfx.js budget: ~320 at once). */
    liveCount() {
      const now = material.uniforms.uTime.value;
      let n = 0;
      for (let i = 0; i < max; i++) if (expire[i] > now) n++;
      return n;
    },

    /**
     * p, v: {x,y,z}; life s; drag 1/s; grav m/s²; w, len, stretch: size; shape: SHAPE.*;
     * color: hex; alpha; rot, spin; delay s.
     */
    emit(o) {
      const i = head;
      head = (head + 1) % max;
      const now = material.uniforms.uTime.value;
      const A = attrs;
      A.aP0.array.set([o.p.x, o.p.y, o.p.z], i * 3);
      A.aV.array.set([o.v?.x ?? 0, o.v?.y ?? 0, o.v?.z ?? 0], i * 3);
      A.aT.array.set([now + (o.delay ?? 0), o.life, o.drag ?? 0, o.grav ?? 0], i * 4);
      expire[i] = now + (o.delay ?? 0) + o.life;
      A.aS.array.set([o.w, o.len ?? o.w, o.stretch ?? 0, o.shape ?? SHAPE.SHARD], i * 4);
      color.set(o.color);
      A.aC.array.set([color.r, color.g, color.b, o.alpha ?? 1], i * 4);
      A.aR.array.set([o.rot ?? 0, o.spin ?? 0], i * 2);
      if (i < dirtyLo) dirtyLo = i;
      if (i > dirtyHi) dirtyHi = i;
    },

    update(dt) {
      material.uniforms.uTime.value += dt;
      if (dirtyHi < 0) return;
      for (const [name, size] of Object.entries(specs)) {
        const a = attrs[name];
        a.clearUpdateRanges();
        a.addUpdateRange(dirtyLo * size, (dirtyHi - dirtyLo + 1) * size);
        a.needsUpdate = true;
      }
      dirtyLo = Infinity;
      dirtyHi = -1;
    },
  };
}
