// Top-right minimap, "Silent Dust" style (docs/ui-design.md §6.3): a patch wiped clean on
// fogged glass (shape, haze and rim are baked once, see bakeGlass), walkable ground drawn as a faint fill with bright
// outlines, revealed only where the kid has been (fog of war), zone name under it. Rotated with the iso camera like
// Diablo IV: screen-up = map-up.
//
// Per zone: a blocked mask is baked once (4 px/m) and turned into an outline image with a
// pixel pass. An "explored" canvas grows as the kid walks; the visible map = outline image
// masked by explored, recomposited only when something new is revealed.

import { addMotes } from './motes.js';
import { createQuestTracker } from './questTracker.js';

const W = 200; // CSS px
const H = 200;
const VIEW = 50; // metres across the width
const PX_PER_M = 4; // bake resolution
const REVEAL_RADIUS = 16; // metres revealed around the kid
const REVEAL_STEP = 1.5; // re-reveal after moving this far
// Wiped-glass patch (100 x 100 units, scaled to W x H): drawn and clipped in the canvas, no CSS mask.
const BLOB = new Path2D('M51 9c19-1 37 13 39 33 3 21-11 41-33 46-23 5-44-9-48-31C5 34 27 10 51 9z');

/** Soft round blob (radial gradient to transparent). */
function blob(g, x, y, r, rgb, a) {
  const grd = g.createRadialGradient(x, y, 0, x, y, r);
  grd.addColorStop(0, `rgba(${rgb},${a})`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/**
 * The hazy disc, baked once (concept art: a pale fog patch with a dry-brush edge).
 * base: mottled pale fog under the map. rim: ragged dry-brush edge + scattered dust over it.
 */
function bakeGlass(dpr) {
  const make = () => {
    const c = document.createElement('canvas');
    c.width = W * dpr;
    c.height = H * dpr;
    const g = c.getContext('2d');
    g.scale((W * dpr) / 100, (H * dpr) / 100);
    return [c, g];
  };
  let seed = 3;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const [base, b] = make();
  b.save();
  b.clip(BLOB);
  b.fillStyle = 'rgba(150,143,128,0.78)';
  b.fillRect(0, 0, 100, 100);
  for (let i = 0; i < 40; i++) { // mottled fog: lighter and darker clouds
    const light = rand() > 0.4;
    blob(b, 10 + rand() * 80, 10 + rand() * 80, 8 + rand() * 18, light ? '206,198,180' : '96,91,80', light ? 0.22 : 0.16);
  }
  b.restore();

  const [rim, r] = make();
  // soft inner shade so the edge reads as a rim
  r.save();
  r.clip(BLOB);
  r.lineJoin = 'round';
  r.strokeStyle = 'rgba(40,37,32,0.22)';
  r.lineWidth = 7;
  r.stroke(BLOB);
  r.restore();
  // dry-brush edge: many short pale dabs and specks scattered around the outline
  for (let i = 0; i < 900; i++) {
    const a = rand() * Math.PI * 2;
    const k = rand();
    const d = 40 + (k * k) * 12 * (rand() > 0.5 ? 1 : -0.4); // mostly just outside, some inside
    const x = 50 + Math.cos(a) * d;
    const y = 50 + Math.sin(a) * d;
    r.fillStyle = `rgba(200,192,174,${(0.12 + rand() * 0.4).toFixed(2)})`;
    const sz = 0.25 + rand() * 0.8;
    r.fillRect(x, y, sz, sz);
  }
  r.lineCap = 'round';
  for (let i = 0; i < 14; i++) { // a few brush strokes along the edge
    const a = rand() * Math.PI * 2;
    r.strokeStyle = `rgba(196,188,170,${(0.1 + rand() * 0.18).toFixed(2)})`;
    r.lineWidth = 0.8 + rand() * 2.4;
    r.beginPath();
    r.arc(50, 50, 39 + rand() * 6, a, a + 0.25 + rand() * 0.6);
    r.stroke();
  }
  return { base, rim };
}

/** Warm glowing dot for the kid (no shadowBlur per frame). */
function bakeKid() {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const g = c.getContext('2d');
  blob(g, 24, 24, 22, '217,163,91', 0.45);
  blob(g, 24, 24, 9, '255,226,170', 1);
  blob(g, 24, 24, 4, '255,248,230', 1);
  return c;
}

export function createMinimap(root) {
  const wrap = document.createElement('div');
  wrap.id = 'hud-minimap';
  wrap.innerHTML = '<div class="minimap-title"></div>';
  const titleEl = wrap.firstChild;
  const canvas = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  wrap.appendChild(canvas);
  const tracker = createQuestTracker(wrap); // quest list under the map (ui/questTracker.js)
  addMotes(wrap, { n: 12, rise: 8, size: [3, 7] }); // dust drifting off the wiped glass
  root.appendChild(wrap);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const glass = bakeGlass(dpr);
  const kidDot = bakeKid();

  let bounds = null;
  let outline = null; // full map, outline style
  let explored = null; // white where revealed
  let visible = null; // outline ∩ explored
  let lastReveal = null;
  const scale = W / VIEW;

  function setLevel(level, name = '') {
    titleEl.textContent = name;
    bounds = level.bounds;
    const w = Math.ceil((bounds.maxX - bounds.minX) * PX_PER_M);
    const h = Math.ceil((bounds.maxZ - bounds.minZ) * PX_PER_M);

    // 1) blocked mask
    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = h;
    const m = mask.getContext('2d', { willReadFrequently: true });
    m.fillStyle = '#fff';
    for (const c of level.colliders) {
      m.fillRect(
        (c.minX - bounds.minX) * PX_PER_M,
        (c.minZ - bounds.minZ) * PX_PER_M,
        (c.maxX - c.minX) * PX_PER_M,
        (c.maxZ - c.minZ) * PX_PER_M,
      );
    }
    const src = m.getImageData(0, 0, w, h).data;

    // 2) outline pass: walkable = faint fill, walkable pixel touching a blocked one = bright edge
    outline = document.createElement('canvas');
    outline.width = w;
    outline.height = h;
    const o = outline.getContext('2d');
    const img = o.createImageData(w, h);
    const out = img.data;
    const blocked = (x, y) => x < 0 || y < 0 || x >= w || y >= h || src[(y * w + x) * 4] > 127;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (blocked(x, y)) { out[i] = 70; out[i + 1] = 66; out[i + 2] = 58; out[i + 3] = 150; continue; } // buildings: darker fog
        const edge = blocked(x - 1, y) || blocked(x + 1, y) || blocked(x, y - 1) || blocked(x, y + 1);
        if (edge) { out[i] = 52; out[i + 1] = 48; out[i + 2] = 41; out[i + 3] = 170; } // soft ink edge
        else { out[i] = 214; out[i + 1] = 206; out[i + 2] = 188; out[i + 3] = 60; }
      }
    }
    o.putImageData(img, 0, 0);
    // soften once at bake time (painted look); never a filter per frame
    const soft = document.createElement('canvas');
    soft.width = w;
    soft.height = h;
    const sg = soft.getContext('2d');
    sg.filter = 'blur(1.2px)';
    sg.drawImage(outline, 0, 0);
    outline = soft;

    explored = document.createElement('canvas');
    explored.width = w;
    explored.height = h;
    visible = document.createElement('canvas');
    visible.width = w;
    visible.height = h;
    lastReveal = null;
  }

  function reveal(p, metres = REVEAL_RADIUS) {
    if (metres === REVEAL_RADIUS) {
      if (lastReveal && Math.hypot(p.x - lastReveal.x, p.z - lastReveal.z) < REVEAL_STEP) return;
      lastReveal = { x: p.x, z: p.z };
    }
    const e = explored.getContext('2d');
    const x = (p.x - bounds.minX) * PX_PER_M;
    const y = (p.z - bounds.minZ) * PX_PER_M;
    const r = metres * PX_PER_M;
    const g = e.createRadialGradient(x, y, r * 0.6, x, y, r);
    g.addColorStop(0, '#fff');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    e.fillStyle = g;
    e.beginPath();
    e.arc(x, y, r, 0, Math.PI * 2);
    e.fill();

    const v = visible.getContext('2d');
    v.globalCompositeOperation = 'source-over';
    v.clearRect(0, 0, visible.width, visible.height);
    v.drawImage(outline, 0, 0);
    v.globalCompositeOperation = 'destination-in';
    v.drawImage(explored, 0, 0);
  }

  // World offset (dx, dz) -> map offset (u right, v down), in metres.
  const project = (dx, dz, up, right) => [dx * right.x + dz * right.z, -(dx * up.x + dz * up.z)];

  /** One quest line under the zone name; null hides it. */
  /** One-line goal (tutorial steps): shown as a single objective under "Quest". */
  function setQuest(text, done = false) {
    tracker.setMain(text ? 'Quest' : null, text ? [{ text, done }] : []);
  }

  function update({ player, enemies, exit, iso, cages = [] }) {
    const up = iso.screenUp;
    const right = iso.screenRight;
    if (!outline) return;
    const p = player.position;
    reveal(p);
    const cx = W / 2;
    const cy = H / 2;
    const toPx = (x, z) => {
      const [u, v] = project(x - p.x, z - p.z, up, right);
      return [cx + u * scale, cy + v * scale];
    };

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(glass.base, 0, 0, W, H);
    ctx.save(); // map and enemies stay inside the wiped patch
    ctx.scale(W / 100, H / 100);
    ctx.clip(BLOB);
    ctx.scale(100 / W, 100 / H);
    // Same basis as project(), as a canvas matrix: baked px -> world -> map px.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(right.x * scale, -up.x * scale, right.z * scale, -up.z * scale, 0, 0);
    ctx.translate(bounds.minX - p.x, bounds.minZ - p.z);
    ctx.scale(1 / PX_PER_M, 1 / PX_PER_M);
    ctx.drawImage(visible, 0, 0);
    ctx.restore();

    for (const e of enemies.list) {
      if (!e.alive || e.cage || e.boss) continue;
      const [x, y] = toPx(e.position.x, e.position.z);
      if (x < 0 || y < 0 || x > W || y > H) continue;
      const big = e.kind === 'muffler';
      ctx.fillStyle = big ? '#8c3524' : '#3a3630'; // dark specks; big ones rust
      ctx.beginPath();
      ctx.arc(x, y, big ? 3.5 : 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore(); // end of the glass clip
    ctx.drawImage(glass.rim, 0, 0, W, H);

    // Offsets pulled in to an ellipse just inside the rim.
    const toRim = (x, y, k = 0.74) => {
      const t = Math.min(1, 1 / Math.max(1e-6, Math.hypot((x - cx) / (cx * k), (y - cy) / (cy * k))));
      return [cx + (x - cx) * t, cy + (y - cy) * t, t];
    };
    const now = performance.now() / 1000;
    // Small arrow at the rim toward something off the map
    const arrow = (x, y, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(y - cy, x - cx));
      ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(30,26,20,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    };
    // Pages of music: a paper-coloured arrow, a small square once on the map
    for (const c of cages) {
      if (c.state === 'broken') continue;
      const [x, y, t] = toRim(...toPx(c.x, c.z), 0.8);
      if (t < 1) { arrow(x, y, '#f4e7c3'); continue; }
      ctx.fillStyle = '#f4e7c3';
      ctx.strokeStyle = 'rgba(30,26,20,0.85)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - 3, y - 4, 6, 8);
      ctx.fillRect(x - 3, y - 4, 6, 8);
    }
    // Mini-boss: a rust arrow, or a slow-blinking dot once on the map
    for (const e of enemies.list) {
      if (!e.alive || !e.boss) continue;
      const [x, y, t] = toRim(...toPx(e.position.x, e.position.z), 0.8);
      if (t < 1) { arrow(x, y, '#c0503a'); continue; }
      ctx.fillStyle = `rgba(168,67,47,${0.55 + 0.45 * Math.sin(now * 2.6)})`;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Open exit: glowing diamond, or an arrow on the edge when off-map
    if (exit) {
      const [ex, ey] = toPx(exit.x, exit.z);
      // Clamp to an ellipse inside the edge fade so the arrow stays readable.
      const dx = ex - cx;
      const dy = ey - cy;
      const t = Math.min(1, 1 / Math.max(1e-6, Math.hypot(dx / (cx * 0.74), dy / (cy * 0.74))));
      ctx.save();
      ctx.translate(cx + dx * t, cy + dy * t);
      ctx.fillStyle = '#e2ad62';
      ctx.beginPath();
      if (t < 1) {
        ctx.rotate(Math.atan2(dy, dx));
        ctx.moveTo(7, 0);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-4, 5);
        ctx.closePath();
      } else {
        ctx.rotate(Math.PI / 4);
        ctx.rect(-4, -4, 8, 8);
      }
      ctx.fill();
      ctx.restore();
    }

    // Kid: the warm light in the middle (concept art)
    ctx.drawImage(kidDot, cx - 12, cy - 12, 24, 24);
  }

  return { setLevel, update, setQuest, tracker, reveal: (p, metres) => outline && reveal(p, metres) };
}
