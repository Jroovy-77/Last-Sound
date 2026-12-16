import * as THREE from 'three';
import { ENEMIES, SOUND } from '../config.js';

// Sound drops: a killed enemy leaves a glowing note worth ENEMIES[kind].song. Within SOUND.magnet
// m the note flies to the kid; touching it adds to the Sound bar (emits 'songPickup' {value}).
// Notes bob and fade out after SOUND.life s.

const geo = new THREE.OctahedronGeometry(0.16);
const mat = new THREE.MeshBasicMaterial({ color: 0xffe08a });

// Soft glow around every note so it reads through the fog of stages 1-2: one texture and one
// material shared by all halos (additive, ignores fog); each note only owns a pooled sprite.
function haloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,236,170,1)');
  grad.addColorStop(0.25, 'rgba(255,208,110,0.55)');
  grad.addColorStop(1, 'rgba(255,190,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const haloMat = new THREE.SpriteMaterial({
  map: haloTexture(),
  blending: THREE.AdditiveBlending,
  transparent: true,
  depthWrite: false,
  fog: false,
  opacity: 0.8,
});
const HALO_SIZE = 1.1; // m at note scale 1 (the sprite is a child of the note, so it scales with it)

function makeNote() {
  const mesh = new THREE.Mesh(geo, mat);
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(HALO_SIZE);
  mesh.add(halo);
  mesh.userData.halo = halo;
  return mesh;
}

export function createSoundDrops(scene, events) {
  const drops = []; // { mesh, value, age, pulled }
  const free = [];
  let calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function drop(at, value) {
    const mesh = free.pop() || makeNote();
    mesh.scale.setScalar(0.8 + Math.min(value, 5) * 0.25);
    mesh.position.set(at.x + (Math.random() - 0.5) * 0.4, 0.5, at.z + (Math.random() - 0.5) * 0.4);
    mesh.visible = true;
    scene.add(mesh);
    drops.push({ mesh, value, age: 0, pulled: false, phase: Math.random() * 6.28 });
  }

  events.on('kill', ({ enemy }) => {
    if (enemy.static && !enemy.boss) return; // boss heart, cage
    const value = ENEMIES[enemy.kind]?.song ?? 1;
    drop(enemy.position, value);
  });

  function remove(i) {
    const d = drops[i];
    scene.remove(d.mesh);
    free.push(d.mesh);
    drops.splice(i, 1);
  }

  function update(dt, player) {
    const p = player.position;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      const m = d.mesh;
      const dx = p.x - m.position.x;
      const dz = p.z - m.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < SOUND.magnet) d.pulled = true;
      if (d.pulled) {
        const step = Math.min(dist, SOUND.pullSpeed * dt);
        m.position.x += (dx / (dist || 1)) * step;
        m.position.z += (dz / (dist || 1)) * step;
      }
      if (dist < SOUND.pickup) {
        events.emit('songPickup', { value: d.value });
        remove(i);
        continue;
      }
      if (d.age > SOUND.life) { remove(i); continue; }
      m.rotation.y += dt * 3;
      m.position.y = 0.5 + Math.sin(d.age * 4) * 0.12;
      // slow breathing glow (still when reduced motion is on)
      m.userData.halo.scale.setScalar(calm ? HALO_SIZE : HALO_SIZE * (1 + 0.18 * Math.sin(d.age * 2.4 + d.phase)));
    }
  }

  function clear() {
    for (let i = drops.length - 1; i >= 0; i--) remove(i);
  }

  return { update, clear, setCalm(v) { calm = !!v; }, get count() { return drops.length; } };
}
