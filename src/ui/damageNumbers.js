import * as THREE from 'three';
import { ENEMIES } from '../config.js';

// Floating damage numbers on every 'hit': bigger for harder hits. Rise and fade in LIFE s, pinned to where the hit landed.

const LIFE = 0.8;
const MAX = 60;
const v = new THREE.Vector3();

export function createDamageNumbers(root, events) {
  const layer = document.createElement('div');
  layer.id = 'hud-dmg';
  root.prepend(layer);
  const live = []; // { el, x, y, z, age, dx }
  const free = [];

  events.on('hit', ({ enemy, damage }) => {
    if (!damage || !enemy?.position) return;
    if (live.length >= MAX) { const old = live.shift(); old.el.remove(); free.push(old.el); }
    const el = free.pop() || document.createElement('div');
    el.className = damage >= 5 ? 'dmg big' : 'dmg'; // heavy hits glow warm
    const shown = damage < 10 ? Math.round(damage * 10) / 10 : Math.round(damage);
    el.textContent = `${shown}`;
    el.style.fontSize = `${Math.min(2.8, 0.9 + damage * 0.25).toFixed(2)}em`;
    layer.appendChild(el);
    live.push({
      el,
      x: enemy.position.x,
      y: (ENEMIES[enemy.kind]?.modelHeight ?? 1) + 0.2,
      z: enemy.position.z,
      age: 0,
      dx: (Math.random() - 0.5) * 30,
    });
  });

  /** Per rendered frame, after the camera moved. */
  function update(camera, dt) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = live.length - 1; i >= 0; i--) {
      const d = live[i];
      d.age += dt;
      if (d.age >= LIFE) {
        d.el.remove();
        free.push(d.el);
        live.splice(i, 1);
        continue;
      }
      const k = d.age / LIFE;
      v.set(d.x, d.y, d.z).project(camera);
      const sx = (v.x + 1) * 0.5 * w + d.dx * k;
      const sy = (1 - v.y) * 0.5 * h - 50 * Math.sqrt(k);
      const s = k < 0.12 ? 1.4 - k * 3.3 : 1; // punch in
      d.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%) scale(${s.toFixed(2)})`;
      d.el.style.opacity = k > 0.6 ? ((1 - k) / 0.4).toFixed(2) : '1';
    }
  }

  function clear() {
    for (const d of live) { d.el.remove(); free.push(d.el); }
    live.length = 0;
  }

  return { update, clear };
}
