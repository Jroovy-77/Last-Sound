import * as THREE from 'three';
import { FX_LAYER } from './outline.js';

// Ground scars (Q-20261217-vfx-hellclock-feel, layer A): every hit leaves a brush-stroke burn on the
// floor that flashes in the instrument color, then cools to dark ink and stays a while, so a fight
// leaves its marks on the room. A new layer: it only sits under the locked attack VFX, never edits it.
// One InstancedMesh, a fixed ring of slots: nothing is allocated per hit.

const MAX = 48;
const SCAR_Y = 0.045; // between the ink blots (0.025) / foot ring (0.035) and the attack marks (0.06)
const HOT = 0.28; // s of instrument-colored flash before it cools
const LIFE = 7; // s a scar stays
const BURNT = new THREE.Color(0x15100e);

const VERT = /* glsl */ `
  attribute vec4 aData; // birth time, kind (0 stroke, 1 splat), seed, unused
  attribute vec3 aColor;
  varying vec2 vUv;
  varying vec4 vData;
  varying vec3 vColor;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vData = aData;
    vColor = aColor;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBurnt;
  varying vec2 vUv;
  varying vec4 vData;
  varying vec3 vColor;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x); float f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main() {
    float age = uTime - vData.x;
    if (age < 0.0 || age > ${LIFE.toFixed(1)}) discard;
    float seed = vData.z;
    float m;
    if (vData.y < 0.5) {
      // tapered brush stroke along x: thick head, dry ragged tail, bristle streaks across it
      float x = vUv.x;
      float t = (x + 1.0) * 0.5;
      float width = 0.95 * pow(1.0 - t, 0.6) * smoothstep(-1.0, -0.82, x);
      width *= 0.75 + 0.35 * noise(t * 7.0 + seed * 13.0);
      float edge = abs(vUv.y) / max(width, 1e-3);
      float bristle = noise(vUv.y * 22.0 + seed * 31.0); // dry brush: gaps grow toward the tail
      m = (1.0 - smoothstep(0.75, 1.0, edge)) * step(t * 0.85, bristle + 0.25);
    } else {
      // splat: ragged blob with a few spikes thrown outward
      float r = length(vUv);
      float a = atan(vUv.y, vUv.x);
      float rim = 0.45 + 0.12 * noise(a * 3.0 + seed * 9.0) + 0.45 * pow(noise(a * 5.0 + seed * 17.0), 6.0);
      m = 1.0 - smoothstep(rim - 0.08, rim, r);
    }
    if (m < 0.01) discard;
    float hot = 1.0 - smoothstep(0.0, ${HOT.toFixed(2)}, age);
    vec3 col = mix(uBurnt, mix(vColor * 1.4, vec3(1.0), 0.35), hot);
    // fades the whole time after the flash (user: "fade slowly"), and dries out like ink: blotchy
    // patches vanish first, the stroke breaks apart before it is gone
    float life = clamp((age - ${HOT.toFixed(2)}) / ${(LIFE - HOT).toFixed(2)}, 0.0, 1.0);
    float fade = pow(1.0 - life, 1.4);
    vec2 cell = floor(vUv * 9.0 + seed * 7.0);
    float blot = fract(sin(dot(cell, vec2(12.9898, 78.233)) + seed) * 43758.5453);
    float dry = smoothstep(life * 1.1 - 0.15, life * 1.1, blot * 0.9 + 0.1);
    gl_FragColor = vec4(col, m * mix(0.72, 1.0, hot) * fade * mix(1.0, dry, step(0.001, life)));
  }
`;

export function createScars(scene) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const data = new Float32Array(MAX * 4).fill(-99);
  const colors = new Float32Array(MAX * 3);
  const aData = new THREE.InstancedBufferAttribute(data, 4);
  const aColor = new THREE.InstancedBufferAttribute(colors, 3);
  geo.setAttribute('aData', aData);
  geo.setAttribute('aColor', aColor);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uBurnt: { value: BURNT } },
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.layers.set(FX_LAYER);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, hidden);
  scene.add(mesh);

  let time = 0;
  let next = 0;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const tmp = new THREE.Color();

  function add(at, yaw, sx, sz, kind, color) {
    const i = next;
    next = (next + 1) % MAX;
    pos.set(at.x, SCAR_Y + i * 0.0001, at.z); // tiny step per slot: overlapping scars never z-fight
    q.setFromAxisAngle(up, yaw);
    scl.set(sx, 1, sz);
    mesh.setMatrixAt(i, m4.compose(pos, q, scl));
    data.set([time, kind, Math.random() * 10, 0], i * 4);
    tmp.set(color);
    colors.set([tmp.r, tmp.g, tmp.b], i * 3);
    mesh.instanceMatrix.needsUpdate = true;
    aData.needsUpdate = true;
    aColor.needsUpdate = true;
  }

  return {
    /** Brush stroke under a hit enemy, its head toward the hitter and its tail flung away. */
    stroke(at, dir, color, size = 1) {
      const len = (1.5 + Math.random() * 0.8) * size;
      const yaw = Math.atan2(-dir.z, dir.x) + (Math.random() - 0.5) * 0.5;
      add({ x: at.x + dir.x * len * 0.3, z: at.z + dir.z * len * 0.3 }, yaw, len, 0.55 * size, 0, color);
    },
    /** Ragged burn splat where an enemy died. */
    splat(at, color, size = 1) {
      const s = (1.6 + Math.random() * 0.5) * size;
      add(at, Math.random() * Math.PI * 2, s, s, 1, color);
    },
    update(dt) {
      time += dt;
      mat.uniforms.uTime.value = time;
    },
  };
}
