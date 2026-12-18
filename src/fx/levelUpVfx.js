import * as THREE from 'three';
import { FX_LAYER } from './outline.js';
import { revealTextures } from './chestReveal.js';

// Level up on the kid (user, 18 Dec): the Sound bar fills -> for LEVEL_FX.lead s before the cards
// open, a gold light rises round the kid: a white flash, a pillar of light, sparks spiralling up,
// a ground ring rolling out, a warm pool under the feet, two small notes. It follows the kid.
// Gold + white cores like the chest's light (fx/chestReveal.js); FX_LAYER (no ink outline).

const GOLD = 0xffc56a;
export const LEVEL_FX = { lead: 0.8, life: 1.3 }; // s before the cards; s it lasts
const rnd = (a, b) => a + Math.random() * (b - a);

function sprite(map, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  s.layers.set(FX_LAYER);
  return s;
}

export function createLevelUpVfx(scene, vfx) {
  const kit = vfx.kit;
  const T = revealTextures();
  const pillar = sprite(T.pillar, GOLD);
  pillar.center.set(0.5, 0);
  const halo = sprite(T.glow, GOLD);
  const notes = [0, 1].map((i) => { const n = sprite(T.notes[i], 0xffffff); n.scale.setScalar(0.32); return n; });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: T.glow, color: GOLD, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  pool.layers.set(FX_LAYER);
  const parts = [pillar, halo, pool, ...notes];
  for (const o of parts) { o.visible = false; scene.add(o); }
  let t = -1;
  let who = null;
  let spark = 0;

  return {
    /** Start on `player` (its position is followed). */
    play(player) {
      who = player;
      t = 0;
      spark = 0;
      for (const o of parts) o.visible = true;
      const p = { x: player.position.x, y: 1, z: player.position.z };
      kit.glow.emit({ p, life: 0.14, w: 2.4, shape: 1, color: 0xffffff, alpha: 1 });
      kit.glow.emit({ p, life: 0.45, w: 3.2, shape: 1, color: GOLD, alpha: 0.6 });
      vfx.ring({ x: p.x, y: 0, z: p.z }, 3.2, GOLD); // the attack ring shape, rolling out over the ground
      kit.embers(p, GOLD, 12, 1.2);
    },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const L = LEVEL_FX.life;
      const k = t / L;
      if (k >= 1) { t = -1; for (const o of parts) o.visible = false; return; }
      const { x, z } = who.position;
      const fadeIn = Math.min(1, t / 0.12);
      const fadeOut = 1 - Math.max(0, (k - 0.55) / 0.45);
      pillar.position.set(x, 0.05, z);
      pillar.scale.set(1.5 * (1 - 0.4 * k), 0.8 + 3.6 * Math.min(1, t / 0.25), 1);
      pillar.material.opacity = 0.85 * fadeIn * fadeOut;
      halo.position.set(x, 1, z);
      halo.scale.setScalar(2.4 - 0.8 * k);
      halo.material.opacity = 0.7 * fadeIn * fadeOut;
      pool.position.set(x, 0.12, z);
      pool.scale.setScalar(2.2 + 1.2 * k);
      pool.material.opacity = 0.5 * fadeIn * fadeOut;
      notes.forEach((n, i) => { // two notes lift off either side
        const a = t * 2.4 + i * Math.PI;
        n.position.set(x + Math.cos(a) * 0.55, 0.9 + t * 1.3, z + Math.sin(a) * 0.55);
        n.material.opacity = fadeIn * fadeOut;
      });
      // sparks spiralling up round the kid
      spark += dt * 60 * fadeOut;
      while (spark >= 1) {
        spark--;
        const a = t * 9 + rnd(0, 0.4) + (Math.random() < 0.5 ? Math.PI : 0);
        const r = 0.5 + rnd(-0.08, 0.08);
        kit.glow.emit({ p: { x: x + Math.cos(a) * r, y: 0.15 + t * 2.2 * rnd(0.6, 1), z: z + Math.sin(a) * r },
          v: { x: -Math.sin(a) * 0.6, y: rnd(1.2, 2.2), z: Math.cos(a) * 0.6 }, drag: 1.5,
          life: rnd(0.4, 0.7), w: rnd(0.06, 0.11), shape: 1, color: Math.random() < 0.3 ? 0xffffff : GOLD, alpha: 0.95 });
      }
    },
  };
}
