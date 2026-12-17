import * as THREE from 'three';

// Off-screen markers on the screen edge: a box for each unbroken cage (pages of music),
// a red demon for each living mini-boss, the Theater (the boss's landmark, world/landmark.js) once the exit is open (main.js).
// Hidden while the target is on screen.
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

// The Theater: a dark gabled hall with a gold marquee under a black swirl.
const THEATER = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <path d="M6 9c3-5 17-5 20 0-4-2-7 1-10 0s-6-2-10 0z" fill="#1b1720" stroke="#d9a35b" stroke-width="1.2"/>
  <path d="M5 28V16l11-6 11 6v12z" fill="#1b1720" stroke="#2a1d10" stroke-width="2" stroke-linejoin="round"/>
  <path d="M9 19h14v2.4H9z" fill="#d9a35b"/>
  <path d="M10 28v-5M14 28v-5M18 28v-5M22 28v-5" stroke="#6b5a3e" stroke-width="1.6"/>
</svg>`;
const THEATER_KEY = { theater: true }; // marker key for the landmark
export const THEATER_ICON = THEATER;
// The open exit: a lit arch with a down arrow (the sign over it is ui/exitSign.js).
const EXIT = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <path d="M7 28V14a9 9 0 0 1 18 0v14z" fill="#2a1d10" stroke="#e6b96a" stroke-width="2"/>
  <path d="M11 28V15a5 5 0 0 1 10 0v13z" fill="#fff1c8"/>
</svg>`;
const EXIT_KEY = { exit: true };

const PAD = 26; // px from the window edge to the marker centre
const PAD_TOP = 80; // keep clear of the XP bar / hearts row
const v = new THREE.Vector3();
const vs = new THREE.Vector3(); // view space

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
      el.innerHTML = `<i class="edgemark-arrow"></i><span class="edgemark-icon">${kind === 'boss' ? DEMON : kind === 'theater' ? THEATER : kind === 'exit' ? EXIT : BOX}</span>`;
      layer.appendChild(el);
      marks.set(target, el);
    }
    return el;
  }

  /** Places (or hides) one marker; returns true when it is shown. */
  function place(el, x, y, z, camera, w, h, from) {
    // Perspective camera: a point behind the camera (often a target far down-screen) projects mirrored
    // through the centre. Then use its view-space direction instead, pushed far off screen.
    vs.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    let sx, sy;
    if (vs.z > -camera.near) {
      const len = Math.hypot(vs.x, vs.y) || 1;
      sx = w / 2 + (vs.x / len) * 1e5;
      sy = h / 2 - (vs.y / len) * 1e5;
    } else {
      v.set(x, y, z).project(camera);
      sx = (v.x + 1) * 0.5 * w;
      sy = (1 - v.y) * 0.5 * h;
      if (sx > 0 && sx < w && sy > 0 && sy < h) return false; // on screen: the thing itself is visible
    }
    // Slide from the kid on screen toward the target until it meets the inset rectangle,
    // so the marker sits on the real line kid -> target.
    const L = PAD, R = w - PAD, T = PAD_TOP, B = h - PAD;
    const cx = Math.min(R, Math.max(L, from ? from.x : w / 2));
    const cy = Math.min(B, Math.max(T, from ? from.y : h / 2));
    const dx = sx - cx;
    const dy = sy - cy;
    const tx = dx > 0 ? (R - cx) / dx : dx < 0 ? (L - cx) / dx : Infinity;
    const ty = dy > 0 ? (B - cy) / dy : dy < 0 ? (T - cy) / dy : Infinity;
    const t = Math.max(0, Math.min(tx, ty));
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
  function update({ camera, enemies, cages = [], landmark = null, landmarkPull = 0, exit = null, hidden = false, player = null }) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    let from = null;
    if (player) {
      v.set(player.x, 1, player.z).project(camera);
      from = { x: (v.x + 1) * 0.5 * w, y: (1 - v.y) * 0.5 * h };
    }
    const mm = minimap?.getBoundingClientRect();
    avoid = mm && mm.width ? { left: mm.left - PAD, bottom: mm.bottom + PAD } : null;
    const seen = new Set();
    if (!hidden) {
      for (const c of cages) {
        if (c.state === 'broken') continue;
        const el = get(c, 'cage');
        if (place(el, c.x, 1, c.z, camera, w, h, from)) seen.add(c);
      }
      if (landmark && place(get(THEATER_KEY, 'theater'), landmark.x, 1, landmark.z, camera, w, h)) seen.add(THEATER_KEY);
      if (landmark) marks.get(THEATER_KEY)?.classList.toggle('pull', landmarkPull > 0.3); // the boss is pulling
      if (exit && place(get(EXIT_KEY, 'exit'), exit.x, 1, exit.z, camera, w, h)) seen.add(EXIT_KEY);
      for (const e of enemies.list) {
        if (!e.alive || !e.boss) continue;
        const el = get(e, 'boss');
        if (place(el, e.position.x, 1.2, e.position.z, camera, w, h, from)) seen.add(e);
      }
    }
    for (const [target, el] of marks) {
      if (seen.has(target)) { el.hidden = false; continue; }
      if (cages.includes(target) && target.state !== 'broken' && !hidden) { el.hidden = true; continue; }
      if (target.alive && target.boss && !hidden) { el.hidden = true; continue; }
      if (target === THEATER_KEY && landmark && !hidden) { el.hidden = true; continue; }
      if (target === EXIT_KEY && exit && !hidden) { el.hidden = true; continue; }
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
