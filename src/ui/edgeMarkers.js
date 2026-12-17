import * as THREE from 'three';

// Off-screen markers on the screen edge: a box for each unbroken cage (pages of music),
// a red demon for each living mini-boss. Hidden while the target is on screen.
// DOM overlay, one pooled element per target, placed every frame from the camera projection.

const BOX = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <path d="M5 13h22v13H5z" fill="#b5793a" stroke="#2a1d10" stroke-width="2" stroke-linejoin="round"/>
  <path d="M5 13c0-5 4-7 11-7s11 2 11 7z" fill="#d9a24f" stroke="#2a1d10" stroke-width="2" stroke-linejoin="round"/>
  <path d="M5 13h22" stroke="#2a1d10" stroke-width="2"/>
  <path d="M13.5 11h5v6h-5z" fill="#f4e7c3" stroke="#2a1d10" stroke-width="1.6"/>
  <path d="M10 6.6v19.4M22 6.6v19.4" stroke="#7a4f22" stroke-width="2"/>
</svg>`;

const DEMON = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <path d="M7 12 3 3l9 5M25 12l4-9-9 5" fill="#8c1f14" stroke="#2a0d08" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M16 7c7 0 11 4 11 10 0 5-3 7-5 9l-1 3h-10l-1-3c-2-2-5-4-5-9 0-6 4-10 11-10z" fill="#d23a24" stroke="#2a0d08" stroke-width="2" stroke-linejoin="round"/>
  <path d="M9 15l5 2-1 3-4-2zM23 15l-5 2 1 3 4-2z" fill="#ffd64a" stroke="#2a0d08" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M11 24l2-2 1.5 2 1.5-2 1.5 2 1.5-2 2 2" fill="none" stroke="#2a0d08" stroke-width="1.6" stroke-linejoin="round"/>
</svg>`;

const PAD = 26; // px from the window edge to the marker centre
const PAD_TOP = 80; // keep clear of the XP bar / hearts row
const v = new THREE.Vector3();

export function createEdgeMarkers(root) {
  const layer = document.createElement('div');
  layer.id = 'hud-edgemarks';
  root.appendChild(layer);
  const marks = new Map(); // target -> element
  const free = [];
  const minimap = root.querySelector('#hud-minimap');
  let avoid = null; // minimap box grown by PAD, refreshed each update

  function get(target, kind) {
    let el = marks.get(target);
    if (el && el.dataset.kind !== kind) { el.remove(); free.push(el); el = null; }
    if (!el) {
      el = free.pop() || document.createElement('div');
      el.dataset.kind = kind;
      el.className = `edgemark ${kind}`;
      el.innerHTML = `<i class="edgemark-arrow"></i><span class="edgemark-icon">${kind === 'boss' ? DEMON : BOX}</span>`;
      layer.appendChild(el);
      marks.set(target, el);
    }
    return el;
  }

  /** Places (or hides) one marker; returns true when it is shown. */
  function place(el, x, y, z, camera, w, h) {
    v.set(x, y, z).project(camera);
    const sx = (v.x + 1) * 0.5 * w;
    const sy = (1 - v.y) * 0.5 * h;
    if (sx > 0 && sx < w && sy > 0 && sy < h) return false; // on screen: the thing itself is visible
    // Slide from the centre toward the target until it meets the inset rectangle.
    const cx = w / 2;
    const cy = (h + PAD_TOP - PAD) / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const hx = w / 2 - PAD;
    const hy = (h - PAD_TOP - PAD) / 2;
    const t = Math.min(hx / Math.max(1e-6, Math.abs(dx)), hy / Math.max(1e-6, Math.abs(dy)));
    let px = cx + dx * t;
    let py = cy + dy * t;
    // Keep off the minimap (top-right): slide left along the top edge, or down along the right edge.
    if (avoid && px > avoid.left && py < avoid.bottom) {
      if (py <= PAD_TOP + 1) px = avoid.left;
      else py = avoid.bottom;
    }
    el.style.transform = `translate(${px}px, ${py}px)`;
    el.style.setProperty('--a', `${Math.atan2(sy - py, sx - px)}rad`); // arrow from the marker to the target
    return true;
  }

  /** Call once per rendered frame, after the camera moved. */
  function update({ camera, enemies, cages = [], hidden = false }) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const mm = minimap?.getBoundingClientRect();
    avoid = mm && mm.width ? { left: mm.left - PAD, bottom: mm.bottom + PAD } : null;
    const seen = new Set();
    if (!hidden) {
      for (const c of cages) {
        if (c.state === 'broken') continue;
        const el = get(c, 'cage');
        if (place(el, c.x, 1, c.z, camera, w, h)) seen.add(c);
      }
      for (const e of enemies.list) {
        if (!e.alive || !e.boss) continue;
        const el = get(e, 'boss');
        if (place(el, e.position.x, 1.2, e.position.z, camera, w, h)) seen.add(e);
      }
    }
    for (const [target, el] of marks) {
      if (seen.has(target)) { el.hidden = false; continue; }
      if (cages.includes(target) && target.state !== 'broken' && !hidden) { el.hidden = true; continue; }
      if (target.alive && target.boss && !hidden) { el.hidden = true; continue; }
      el.remove(); // gone (broken cage, dead boss, new zone): back to the pool
      el.hidden = false;
      free.push(el);
      marks.delete(target);
    }
  }

  function clear() {
    for (const el of marks.values()) { el.remove(); free.push(el); }
    marks.clear();
  }

  return { update, clear };
}
