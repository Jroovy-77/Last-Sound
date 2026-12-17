import * as THREE from 'three';
import { FX_LAYER } from './outline.js';

// Props for the instrument specials (ghost guitar, war drum, sticks...): every part is an ink shell,
// an instrument-colour body and a white core, so props match the brush shards of the prototype.

const WHITE = 0xffffff;
const INK = 0x0b0910;

/** One prop part as three nested meshes: ink shell (back faces), instrument-colour body, white core. */
export function layered(geo, k, color, set) {
  const g = new THREE.Group();
  const parts = [
    [INK, 0.55, 1.22, THREE.BackSide, THREE.NormalBlending],
    [color, 0.55 + 0.35 * k, 1, THREE.FrontSide, THREE.AdditiveBlending],
    [WHITE, 0.45 + 0.35 * k, 0.55, THREE.FrontSide, THREE.AdditiveBlending],
  ];
  for (const [tint, opacity, scale, side, blending] of parts) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity, depthWrite: false, side, blending }));
    m.scale.setScalar(scale);
    m.layers.set(FX_LAYER);
    g.add(m);
  }
  set?.(g);
  return g;
}

export function propGroup(scene, children) {
  const g = new THREE.Group();
  for (const c of children) g.add(c);
  scene.add(g);
  return {
    object: g,
    remove() {
      scene.remove(g);
      g.traverse((m) => m.material?.dispose());
    },
  };
}

