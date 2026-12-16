import * as THREE from 'three';
import { ENEMIES, SOUND } from '../config.js';

// Sound drops: a killed enemy leaves a glowing note worth ENEMIES[kind].song. Within SOUND.magnet
// m the note flies to the kid; touching it adds to the Sound bar (emits 'songPickup' {value}).
// Notes bob and fade out after SOUND.life s.

const geo = new THREE.OctahedronGeometry(0.16);
const mat = new THREE.MeshBasicMaterial({ color: 0xffe08a });

export function createSoundDrops(scene, events) {
  const drops = []; // { mesh, value, age, pulled }
  const free = [];

  function drop(at, value) {
    const mesh = free.pop() || new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(0.8 + Math.min(value, 5) * 0.25);
    mesh.position.set(at.x + (Math.random() - 0.5) * 0.4, 0.5, at.z + (Math.random() - 0.5) * 0.4);
    mesh.visible = true;
    scene.add(mesh);
    drops.push({ mesh, value, age: 0, pulled: false });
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
    }
  }

  function clear() {
    for (let i = drops.length - 1; i >= 0; i--) remove(i);
  }

  return { update, clear, setCalm() {}, get count() { return drops.length; } };
}
