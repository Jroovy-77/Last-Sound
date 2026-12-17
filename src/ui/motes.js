// Dust motes drifting in light around UI pieces ("Silent Dust", docs/ui-design.md).
// One shared 2D canvas over the UI, no CSS effects: each piece registers an emitter (its box),
// motes are pre-rendered soft dots blitted with drawImage, and only the emitter boxes are cleared
// and redrawn each frame. Emitters inside an open menu (#screen) hide the HUD ones under it.

const SPRITE = 32;
let canvas = null;
let ctx = null;
let dpr = 1;
const emitters = [];
const sprites = {};
let rectAge = 1e9;
let last = 0;
let wipe = false; // an emitter box moved or shrank: clear the whole canvas once so nothing is left behind

let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function sprite(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = SPRITE;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2);
  grd.addColorStop(0, `rgba(${rgb},1)`);
  grd.addColorStop(0.35, `rgba(${rgb},0.55)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, SPRITE, SPRITE);
  return c;
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  rectAge = 1e9;
}

function ensureCanvas() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.id = 'motes';
  canvas.setAttribute('aria-hidden', 'true');
  (document.getElementById('ui') ?? document.body).appendChild(canvas);
  ctx = canvas.getContext('2d');
  sprites.warm = sprite('255,206,140');
  sprites.pale = sprite('230,222,204');
  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
}

function spawn(m, e, fresh) {
  const { w, h } = e.box;
  m.x = rand() * w;
  m.y = h * (0.25 + rand() * 0.75);
  m.vx = (rand() - 0.5) * 6; // px/s
  m.vy = -(e.rise * (0.5 + rand() * 0.8)); // px/s upward
  m.size = e.size[0] + rand() * (e.size[1] - e.size[0]);
  m.alpha = 0.35 + rand() * 0.55;
  m.life = 4 + rand() * 5;
  m.t = fresh ? rand() * m.life : 0; // first batch starts mid-life, no pop-in
}

function measure() {
  for (const e of emitters) {
    const r = e.el.getBoundingClientRect();
    e.visible = r.width > 0 && r.height > 0;
    e.inMenu = !!e.el.closest('#screen');
    const p = e.pad;
    const b = { x: r.left - p, y: r.top - p, w: r.width + p * 2, h: r.height + p * 2 };
    const o = e.box;
    if (b.x !== o.x || b.y !== o.y || b.w !== o.w || b.h !== o.h) wipe = true;
    e.box = b;
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  rectAge += dt;
  if (rectAge > 0.5) { measure(); rectAge = 0; } // layout rarely moves; no per-frame reflow

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (wipe) { ctx.clearRect(0, 0, canvas.width, canvas.height); wipe = false; }
  // clear last frame's boxes only (plus drift margin)
  for (const e of emitters) {
    if (e.drawn) ctx.clearRect(e.drawn.x - 8, e.drawn.y - 8, e.drawn.w + 16, e.drawn.h + 16);
    e.drawn = null;
  }
  const menuOpen = emitters.some((e) => e.inMenu && e.visible);
  for (const e of emitters) {
    if (!e.visible || (menuOpen && !e.inMenu)) continue;
    const { x, y, w, h } = e.box;
    const img = e.warm ? sprites.warm : sprites.pale;
    for (const m of e.motes) {
      m.t += dt;
      if (m.t >= m.life || m.y > h + 4) spawn(m, e, false); // below the box: it shrank (quest list got shorter)
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const k = m.t / m.life;
      const fade = k < 0.2 ? k / 0.2 : k > 0.75 ? (1 - k) / 0.25 : 1;
      if (m.y < -4 || m.x < -4 || m.x > w + 4) continue;
      ctx.globalAlpha = m.alpha * fade;
      ctx.drawImage(img, x + m.x - m.size / 2, y + m.y - m.size / 2, m.size, m.size);
    }
    e.drawn = e.box;
  }
  ctx.globalAlpha = 1;
}

/**
 * Register dust motes around `el`. Sizes and rise are in px; pad grows the box past the element.
 * opts: n motes, warm (lamp sparks vs pale dust), rise px/s, size [min, max] px, pad px.
 */
export function addMotes(el, { n = 10, warm = false, rise = 10, size = [3, 7], pad = 14 } = {}) {
  ensureCanvas();
  const e = { el, warm, rise, size, pad, motes: [], visible: false, box: { x: 0, y: 0, w: 1, h: 1 }, drawn: null };
  const r = el.getBoundingClientRect();
  e.box = { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2 || 60, h: r.height + pad * 2 || 60 };
  for (let i = 0; i < n; i++) {
    const m = {};
    spawn(m, e, true);
    e.motes.push(m);
  }
  emitters.push(e);
  rectAge = 1e9; // measure on the next frame
}
