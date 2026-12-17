import * as THREE from 'three';
import { THEATER_ICON } from './edgeMarkers.js';

// Hades-style sign over the open exit (plan keepdetail-4-8/04): a glowing badge that floats over the
// arch and says where it leads, so the way out pulls the eye from afar. DOM overlay placed from
// the camera each frame; hidden off screen (the edge marker points the way then).
const ARCH = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <path d="M7 28V14a9 9 0 0 1 18 0v14" fill="#2a1d10" stroke="#e6b96a" stroke-width="2"/>
  <path d="M11 28V15a5 5 0 0 1 10 0v13" fill="#fff1c8" opacity="0.9"/>
  <path d="M16 18v7M13 22l3 3 3-3" fill="none" stroke="#8a5a24" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;
const v = new THREE.Vector3();
const TOP = 150; // px: the badge's bottom edge stays below the hearts / quest line

/** What lies past the exit: { name, sub, theater }. zones: ZONES; names: MINIBOSS.names. */
export function exitInfo(nextId, zones, kinds = {}, names = {}) {
  if (!nextId) return null;
  const z = zones[nextId];
  if (nextId === 'theater') return { name: 'The Theater', sub: 'The Sound Swallower waits', theater: true };
  const foes = (kinds[nextId] ?? []).map((k) => names[k]).filter(Boolean);
  return { name: z?.name ?? nextId, sub: foes.length ? `${foes.join(' & ')} ${foes.length > 1 ? 'wait' : 'waits'}` : '', theater: false };
}

export function createExitSign(root) {
  const el = document.createElement('div');
  el.id = 'exit-sign';
  el.hidden = true;
  root.appendChild(el);
  let shown = null;
  let t = 0;

  return {
    /** exit: {x,z} of the open exit or null; info: exitInfo(...). */
    update({ camera, exit, info, dt, hidden = false }) {
      t += dt;
      if (!exit || !info || hidden) { el.hidden = true; return; }
      if (shown !== info) {
        shown = info;
        el.innerHTML = `<span class="es-icon">${info.theater ? THEATER_ICON : ARCH}</span>` +
          `<span class="es-text"><small>Next</small><b>${info.name}</b>${info.sub ? `<em>${info.sub}</em>` : ''}</span>`;
        el.classList.toggle('theater', info.theater);
      }
      // shown while the arch's foot is on screen; the badge floats over it, kept under the top HUD
      const w = window.innerWidth;
      const h = window.innerHeight;
      v.set(exit.x, 0, exit.z).project(camera);
      const on = v.z < 1 && v.x > -1 && v.x < 1 && v.y > -1 && v.y < 1;
      el.hidden = !on;
      if (!on) return;
      const x = (v.x + 1) * 0.5 * w;
      v.set(exit.x, 3.6 + Math.sin(t * 2) * 0.15, exit.z).project(camera);
      const y = Math.max(TOP, (1 - v.y) * 0.5 * h);
      el.style.transform = `translate(${Math.min(w - 120, Math.max(120, x))}px, ${y}px)`;
    },
  };
}
