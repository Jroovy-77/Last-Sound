// Top-left minimap in the Diablo IV / Hell Clock style: frameless, translucent rectangle that
// fades out at the edges, walkable ground drawn as a faint fill with bright outlines, revealed
// only where the kid has been (fog of war), zone name on top. Rotated with the iso camera like
// Diablo IV: screen-up = map-up, so the map always matches what is on screen.
//
// Per zone: a blocked mask is baked once (4 px/m) and turned into an outline image with a
// pixel pass. An "explored" canvas grows as the kid walks; the visible map = outline image
// masked by explored, recomposited only when something new is revealed.

const W = 300; // CSS px
const H = 200;
const VIEW = 64; // metres across the width
const PX_PER_M = 4; // bake resolution
const REVEAL_RADIUS = 16; // metres revealed around the kid
const REVEAL_STEP = 1.5; // re-reveal after moving this far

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
  root.appendChild(wrap);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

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
        if (blocked(x, y)) continue;
        const edge = blocked(x - 1, y) || blocked(x + 1, y) || blocked(x, y - 1) || blocked(x, y + 1);
        const i = (y * w + x) * 4;
        if (edge) { out[i] = 232; out[i + 1] = 226; out[i + 2] = 212; out[i + 3] = 235; }
        else { out[i] = 150; out[i + 1] = 146; out[i + 2] = 138; out[i + 3] = 60; }
      }
    }
    o.putImageData(img, 0, 0);

    explored = document.createElement('canvas');
    explored.width = w;
    explored.height = h;
    visible = document.createElement('canvas');
    visible.width = w;
    visible.height = h;
    lastReveal = null;
  }

  function reveal(p) {
    if (lastReveal && Math.hypot(p.x - lastReveal.x, p.z - lastReveal.z) < REVEAL_STEP) return;
    lastReveal = { x: p.x, z: p.z };
    const e = explored.getContext('2d');
    const x = (p.x - bounds.minX) * PX_PER_M;
    const y = (p.z - bounds.minZ) * PX_PER_M;
    const r = REVEAL_RADIUS * PX_PER_M;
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

  function update({ player, enemies, exit, iso }) {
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
    // Same basis as project(), as a canvas matrix: baked px -> world -> map px.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(right.x * scale, -up.x * scale, right.z * scale, -up.z * scale, 0, 0);
    ctx.translate(bounds.minX - p.x, bounds.minZ - p.z);
    ctx.scale(1 / PX_PER_M, 1 / PX_PER_M);
    ctx.drawImage(visible, 0, 0);
    ctx.restore();

    for (const e of enemies.list) {
      if (!e.alive) continue;
      const [x, y] = toPx(e.position.x, e.position.z);
      if (x < 0 || y < 0 || x > W || y > H) continue;
      const big = e.kind === 'muffler';
      ctx.fillStyle = big ? '#c06aff' : '#ff5a4a';
      ctx.beginPath();
      ctx.arc(x, y, big ? 3.5 : 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Open exit: glowing diamond, or an arrow on the edge when off-map
    if (exit) {
      const [ex, ey] = toPx(exit.x, exit.z);
      // Clamp to an ellipse inside the edge fade so the arrow stays readable.
      const dx = ex - cx;
      const dy = ey - cy;
      const t = Math.min(1, 1 / Math.max(1e-6, Math.hypot(dx / (cx * 0.72), dy / (cy * 0.72))));
      ctx.save();
      ctx.translate(cx + dx * t, cy + dy * t);
      ctx.fillStyle = '#ffd76a';
      ctx.shadowColor = '#ffb020';
      ctx.shadowBlur = 8;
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

    // Kid: small white arrow along facing (yaw, 0 = +Z)
    const f = player.state.facing;
    const [fu, fv] = project(Math.sin(f), Math.cos(f), up, right);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(fv, fu));
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-1.5, 0);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  return { setLevel, update };
}
