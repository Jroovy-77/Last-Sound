import * as THREE from 'three';
import { HEART_DROP, PLAYER } from '../config.js';

// Heart gain (screen UI only): killing a muffler / rammer sends warm lights from where it died on
// screen to the next empty HUD heart (1, miniboss 2). Each light adds +1 heart when it lands
// (capped at maxHearts) and emits 'heartPickup' (chime in audio.js, 'regain' pop in hud.js).

const FLY_MS = 650;
const GAP_MS = 140;

export function createHeartGain(root, events, { camera, player }) {
  const layer = document.createElement('div');
  layer.className = 'heart-gain-layer';
  root.appendChild(layer);
  const v = new THREE.Vector3();
  let inFlight = 0;

  function target(slot) {
    const els = document.querySelectorAll('#hud-hearts .heart');
    const el = els[Math.min(slot, els.length - 1)];
    if (!el) return { x: 40, y: 40 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function fly(from, delay) {
    const fill = player.state.hearts + inFlight;
    if (fill >= PLAYER.maxHearts) return; // full: no light
    const slot = Math.floor(fill); // a half heart is filled first
    inFlight++;
    const to = target(slot);
    const el = document.createElement('div');
    el.className = 'heart-gain';
    layer.appendChild(el);
    // arc: pop up, then swoop into the heart
    const mx = (from.x + to.x) / 2 + (Math.random() - 0.5) * 120;
    const my = Math.min(from.y, to.y) - 90;
    const anim = el.animate([
      { transform: `translate(${from.x}px,${from.y}px) scale(0.3)`, opacity: 0 },
      { transform: `translate(${from.x}px,${from.y - 30}px) scale(1.2)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${mx}px,${my}px) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${to.x}px,${to.y}px) scale(0.6)`, opacity: 1 },
    ], { duration: FLY_MS, delay, easing: 'cubic-bezier(.45,0,.35,1)', fill: 'both' });
    anim.onfinish = () => {
      el.remove();
      inFlight = Math.max(0, inFlight - 1);
      if (player.state.hearts <= 0) return; // already down
      player.state.hearts = Math.min(PLAYER.maxHearts, player.state.hearts + 1);
      events.emit('heartPickup', { hearts: player.state.hearts });
      const burst = document.createElement('div');
      burst.className = 'heart-gain-burst';
      burst.style.transform = `translate(${to.x}px,${to.y}px)`;
      layer.appendChild(burst);
      setTimeout(() => burst.remove(), 500);
    };
  }

  events.on('kill', ({ enemy }) => {
    if (!HEART_DROP.kinds.includes(enemy.kind)) return;
    const n = enemy.boss ? HEART_DROP.miniboss : HEART_DROP.normal;
    v.set(enemy.position.x, enemy.position.y + 1.2, enemy.position.z).project(camera);
    const from = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
    for (let k = 0; k < n; k++) fly(from, k * GAP_MS);
  });

  return {
    clear() {
      for (const c of layer.children) c.getAnimations().forEach((a) => a.cancel()); // no late +1
      layer.replaceChildren();
      inFlight = 0;
    },
  };
}
