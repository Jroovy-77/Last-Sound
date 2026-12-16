import * as THREE from 'three';
import { FX_LAYER } from './outline.js';

// The ring that shuts around a chest fight: a soft pool of lamp light on the ground and thin rays
// rising from it, drifting slowly. Additive, no hard edge, so it reads as light and not as a wall.

const COLOR = 0xffb45a;
const HEIGHT = 2.4;
const GLOW_AT = 0.95; // where the ground glow peaks, as a share of the radius

/** Rays: bright at the foot, gone at the top, uneven around the ring. */
function rayTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const g = c.getContext('2d');
  const fade = (x, w, top, alpha) => {
    const grad = g.createLinearGradient(0, top, 0, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, `rgba(255,255,255,${alpha})`);
    g.fillStyle = grad;
    g.fillRect(x, top, w, 64 - top);
  };
  fade(0, 512, 30, 0.45); // low even haze
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512;
    const w = 2 + Math.random() * 7;
    const top = Math.random() * 40;
    const a = 0.12 + Math.random() * 0.3;
    fade(x, w, top, a);
    if (x + w > 512) fade(x - 512, w, top, a); // wraps without a seam
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = 2;
  return t;
}

/** Ground glow: nothing in the middle, brightest just inside the edge, soft on both sides. */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [at, a] of [[0, 0], [0.72, 0], [0.88, 0.22], [GLOW_AT - 0.008, 0.75], [GLOW_AT, 1], [GLOW_AT + 0.008, 0.6], [1, 0]]) {
    grad.addColorStop(at, `rgba(255,255,255,${a})`);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(c);
}

const curtainGeo = new THREE.CylinderGeometry(1, 1, HEIGHT, 96, 1, true).translate(0, HEIGHT / 2, 0);
const floorGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
let textures = null;

export function createArenaAura(radius) {
  textures ??= { rays: rayTexture(), glow: glowTexture() };
  const root = new THREE.Group();
  const layer = (geo, map, size) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: COLOR, map, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    }));
    mesh.scale.set(size, 1, size);
    mesh.layers.set(FX_LAYER);
    root.add(mesh);
    return mesh;
  };
  const floor = layer(floorGeo, textures.glow, radius / GLOW_AT);
  floor.position.y = 0.08;
  // two curtains turning against each other make the rays shimmer
  const near = layer(curtainGeo, textures.rays, radius);
  const far = layer(curtainGeo, textures.rays, radius * 0.985);
  let time = 0;

  return {
    root,
    /** Start again from dark (the ring has just shut). */
    show() {
      time = 0;
      root.visible = true;
    },
    update(dt) {
      time += dt;
      const fadeIn = Math.min(1, time / 0.6);
      const breathe = 0.5 + 0.5 * Math.sin(time * 2.2);
      floor.material.opacity = fadeIn * (0.5 + 0.2 * breathe);
      near.material.opacity = fadeIn * (0.34 + 0.12 * breathe);
      far.material.opacity = fadeIn * (0.26 - 0.08 * breathe);
      near.rotation.y = time * 0.06;
      far.rotation.y = -time * 0.045;
    },
    dispose() {
      for (const m of root.children) m.material.dispose();
    },
  };
}
