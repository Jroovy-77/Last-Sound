import * as THREE from 'three';

// Starting-quest fence: a low wall of warm light around the stage spawn, plus a thin ring on the
// ground. The kid is held inside it (clampToRing); release() fades it out when the quest ends.

const COLOR = new THREE.Color(0xffd59a);
const HEIGHT = 1.6; // m
const FADE_TIME = 0.8; // s

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `
uniform float uTime; uniform float uFade; uniform vec3 uColor; varying vec2 vUv;
void main() {
  float rise = 1.0 - vUv.y;                                      // bright at the ground, gone at the top
  float stripe = 0.65 + 0.35 * sin(vUv.x * 240.0 - uTime * 1.5); // soft vertical shimmer
  gl_FragColor = vec4(uColor, 0.45 * rise * rise * stripe * uFade);
}`;

/** Keeps a {x, z} point inside the circle; true if it had to move it. */
export function clampToRing(pos, center, radius) {
  const dx = pos.x - center.x;
  const dz = pos.z - center.z;
  const d = Math.hypot(dx, dz);
  if (d <= radius) return false;
  pos.x = center.x + (dx / d) * radius;
  pos.z = center.z + (dz / d) * radius;
  return true;
}

export function createTutorialFence(scene, center, radius) {
  const uniforms = { uTime: { value: 0 }, uFade: { value: 1 }, uColor: { value: COLOR } };
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, HEIGHT, 64, 1, true),
    new THREE.ShaderMaterial({
      uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }),
  );
  wall.position.set(center.x, HEIGHT / 2, center.z);
  const ringMat = new THREE.MeshBasicMaterial({
    color: COLOR, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.08, radius + 0.08, 96), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(center.x, 0.02, center.z);
  const group = new THREE.Group();
  group.add(wall, ring);
  scene.add(group);

  let fading = -1; // seconds of fade left; -1 = not fading
  let gone = false;

  function dispose() {
    if (gone) return;
    gone = true;
    scene.remove(group);
    wall.geometry.dispose();
    wall.material.dispose();
    ring.geometry.dispose();
    ringMat.dispose();
  }

  return {
    update(dt) {
      if (gone) return;
      uniforms.uTime.value += dt;
      if (fading < 0) return;
      fading -= dt;
      const k = Math.max(0, fading / FADE_TIME);
      uniforms.uFade.value = k;
      ringMat.opacity = 0.7 * k;
      if (fading <= 0) dispose();
    },
    release() { if (!gone && fading < 0) fading = FADE_TIME; },
    dispose,
  };
}
