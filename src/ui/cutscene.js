// Story cutscenes (intro at Start, outro after the boss): ink-wash art layers from
// public/cutscene/ (AI stills, see tools/cutscene-key.py) moved on a 2D canvas.
// Colour is the story: the intro drains it into the demon, the outro blooms it back.
// Each image gets a grey copy at load; "saturation" cross-fades grey -> colour, and the
// outro bloom masks the colour pass with a wobbly ink blob. Shots cross-fade into each other.
// Drawn in code on top of the art: light motes, falling ink ash, window glows, ink blots,
// the light beam, fog and a paper grain. Narration: English + Thai subs.
// Sound is synthesized here with Web Audio (no files). Esc / Enter / Space skips.

import { navCap } from './glyphs.js';

const IDS = ['A1', 'A2', 'A3', 'A3b', 'A4', 'B1', 'B2', 'B3', 'C1', 'C2', 'C4', 'D1', 'D2', 'D3', 'D4', 'D7'];
// Sprite rects in the sheets [x, y, w, h] (measured from the keyed alpha).
const PEOPLE = [[52, 189, 180, 429], [260, 148, 190, 473], [479, 165, 180, 455], [677, 174, 195, 447], [892, 157, 207, 464], [1113, 174, 188, 447]];
const BIRD = [[50, 210, 280, 273], [372, 246, 297, 217], [674, 336, 309, 224], [1007, 266, 286, 197]];
const VH = 640; // virtual stage height; backgrounds are 1493 x 640
// Lit shop windows in A3 (virtual units): warm glows that flicker, then go out.
const WINDOWS = [[110, 470, 70], [250, 480, 60], [420, 470, 55], [1000, 475, 75], [1180, 470, 70], [1330, 480, 55], [560, 455, 35], [900, 450, 40]];
const XF = 0.9; // shot cross-fade, s
// Narration (ElevenLabs, public/cutscene/vo/): [file, start s]. Starts are set from each clip's
// measured speech (ffmpeg silencedetect) so the voice lands on its subtitle.
const VO = {
  intro: [['vo_intro_1', 0.5], ['vo_intro_2', 5.6], ['vo_intro_3', 11.0], ['vo_intro_4', 15.7]],
  outro: [['vo_outro_1', 0.35], ['vo_outro_2', 4.4], ['vo_outro_3', 8.8], ['vo_outro_4', 15.3]],
};
// Colour ribbons sucked into the demon: [colour, start x, start y, width, delay s, bend]
const RIBBONS = [
  ['#e2574c', 80, 560, 34, 0, -260], ['#f2b13c', 300, 600, 30, 0.25, -180], ['#46ab9c', 520, 590, 28, 0.15, -320],
  ['#4f7fc2', 160, 470, 24, 0.5, -140], ['#e58db0', 420, 520, 26, 0.65, -220], ['#f6d25a', 650, 560, 22, 0.8, -120],
  ['#7cc06a', 30, 420, 20, 0.95, -90],
];

const SUBS = {
  intro: [
    [0.6, 4.9, 'Long ago, this city sang with light and sound.', 'กาลครั้งหนึ่ง เมืองนี้เคยเต็มไปด้วยแสงและเสียงเพลง'],
    [5.6, 10.3, 'Then the demons came, and swallowed the light.', 'จนปีศาจมาเยือน และกลืนกินแสงสว่างไป'],
    [11.0, 15.2, 'Doors closed. Streets fell silent.', 'ประตูทุกบานปิดลง ถนนเงียบงัน'],
    [15.85, 19.7, 'One sound remained. You were chosen.', 'เหลือเพียงเสียงสุดท้าย… และเธอคือผู้ถูกเลือก'],
  ],
  outro: [
    [0.5, 3.9, 'The last note breaks the darkness.', 'โน้ตสุดท้ายทลายความมืด'],
    [4.4, 8.4, 'Light pours back into the city.', 'แสงสว่างไหลกลับคืนสู่เมือง'],
    [8.9, 14.8, 'And the people come home to the streets.', 'และผู้คนก็กลับมาเดินบนถนนอีกครั้ง'],
    [15.4, 20.2, 'The city sings again.', 'เมืองกลับมาขับขานอีกครั้ง'],
  ],
};

const cl = (v) => Math.max(0, Math.min(1, v));
const sm = (v) => { v = cl(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, k) => a + (b - a) * k;
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function greyCopy(img) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
    p[i] = l * 0.97; p[i + 1] = l * 0.96; p[i + 2] = l * 0.95; // cold ink grey
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** A small tile of paper fibre noise, drawn as a pattern over every frame. */
function grainTile() {
  const c = document.createElement('canvas');
  c.width = c.height = 192;
  const g = c.getContext('2d');
  const d = g.createImageData(192, 192);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 70;
    d.data[i] = v; d.data[i + 1] = v * 0.97; d.data[i + 2] = v * 0.9; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/**
 * opts.audio(): the game's AudioContext (or null), opts.volume(): sfx volume 0..1.
 * play(name) resolves when the scene ends or is skipped.
 */
export function createCutscene(root, opts = {}) {
  const el = document.createElement('div');
  el.id = 'cutscene';
  el.hidden = true;
  el.innerHTML = '<canvas></canvas><div class="cs-sub"><p class="cs-en"></p><p class="cs-th"></p></div>' +
    '<div class="cs-title" hidden><h1>' + [...'Last Sound'].map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('') +
    '</h1><i class="cs-rule"></i><p>Thanks for playing</p></div>' +
    `<p class="cs-skip">${navCap('skip')} skip</p>`;
  root.appendChild(el);
  const canvas = el.querySelector('canvas');
  const c = canvas.getContext('2d');
  const subEl = el.querySelector('.cs-sub');
  const enEl = el.querySelector('.cs-en');
  const thEl = el.querySelector('.cs-th');
  const titleEl = el.querySelector('.cs-title');
  const pass = document.createElement('canvas'); // colour pass for the bloom mask
  const pc = pass.getContext('2d');
  const prev = document.createElement('canvas'); // outgoing shot during a cross-fade
  const xc = prev.getContext('2d');
  let grain = null;

  const art = {};
  const ready = Promise.all(IDS.map((id) => new Promise((res) => {
    const img = new Image();
    img.onload = () => { art[id] = { img, grey: greyCopy(img) }; res(); };
    img.onerror = () => res(); // a missing layer just is not drawn
    img.src = `${import.meta.env.BASE_URL}cutscene/${id}.webp`;
  })));

  let active = null; // { name, t, done, sfx, lastSub, hold }
  let W = 0, H = 0, k = 1, viewW = 0;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = canvas.width = Math.round(innerWidth * dpr);
    H = canvas.height = Math.round(innerHeight * dpr);
    pass.width = prev.width = W;
    pass.height = prev.height = H;
    k = Math.max(H / VH, W / 1493);
    viewW = W / k;
  }

  // ---- drawing helpers (virtual units, camera x per layer by parallax) ----
  let cam = 0, zoom = 1, shake = 0, g = c, now = 0;
  function frame(fn) {
    // smooth shake: layered sines instead of per-frame random jumps
    const sx = shake * (Math.sin(now * 37) * 0.6 + Math.sin(now * 61 + 1) * 0.4) * 0.5;
    const sy = shake * (Math.sin(now * 43 + 2) * 0.6 + Math.sin(now * 71) * 0.4) * 0.5;
    g.setTransform(k * zoom, 0, 0, k * zoom, W / 2 * (1 - zoom) + sx * k, H / 2 * (1 - zoom) + sy * k);
    fn();
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** Draw a layer: id, x, y, w (h from aspect) or [sprite rect], parallax p, sat 0..1, alpha, flip. */
  function L(id, x, y, w, { p = 1, sat = 1, a = 1, rect = null, flip = false, rot = 0 } = {}) {
    const A = art[id];
    if (!A || a <= 0) return;
    const [sx, sy, sw, sh] = rect || [0, 0, A.img.naturalWidth, A.img.naturalHeight];
    const h = w * sh / sw;
    const dx = x - cam * p;
    a *= g.globalAlpha; // nest inside a faded group
    g.save();
    g.globalAlpha = a;
    g.translate(dx + w / 2, y + h / 2);
    if (rot) g.rotate(rot);
    if (flip) g.scale(-1, 1);
    if (sat < 1) g.drawImage(A.grey, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    if (sat > 0) { g.globalAlpha = a * sat; g.drawImage(A.img, sx, sy, sw, sh, -w / 2, -h / 2, w, h); }
    g.restore();
  }
  const bg = (id, o = {}) => L(id, 0, 0, 1493, o);
  function walkers(t, sat, list) {
    for (const [i, x0, speed, flip] of list) {
      const x = x0 + speed * t;
      const ph = t * 5.5 + i * 1.7;
      const bob = (1 - Math.cos(ph * 2)) * 2.2; // two soft bounces per stride
      L('D3', x, 600 - 150 - bob, 150 * PEOPLE[i][2] / PEOPLE[i][3], { rect: PEOPLE[i], sat, flip, rot: Math.sin(ph) * 0.025 });
    }
  }
  function birds(t, n, y0, speed, { sat = 1, size = 46, seed = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const s = size * (0.75 + hash(i + seed) * 0.5);
      const f = BIRD[Math.floor(t * 10 + hash(i + seed) * 4) % 4];
      const x = ((hash(i + seed + 9) * (viewW + 300) + t * speed * (0.8 + hash(i) * 0.4)) % (viewW + 300)) - 150 + cam * 0.8;
      const y = y0 + hash(i + seed + 3) * 120 + Math.sin(t * 1.6 + i) * 10;
      L('D7', x, y, s, { rect: f, sat, p: 0.8 });
    }
  }
  /** Glowing dust drifting up (warm) or ink ash falling (cold). Pure function of t. */
  function particles(t, n, { warm = true, a = 1, rise = 30, seed = 0 } = {}) {
    if (a <= 0) return;
    g.save();
    if (warm) g.globalCompositeOperation = 'screen';
    for (let i = 0; i < n; i++) {
      const h1 = hash(i + seed), h2 = hash(i + seed + 50), h3 = hash(i + seed + 99);
      const span = 720;
      let y = (h2 * span + (warm ? -1 : 1) * t * rise * (0.6 + h3)) % span;
      if (y < 0) y += span;
      y -= 40;
      const x = h1 * viewW + Math.sin(t * (0.6 + h3) + i) * 22;
      const r = warm ? 1.5 + h3 * 3.5 : 1 + h3 * 2.2;
      const tw = warm ? 0.55 + 0.45 * Math.sin(t * 3 + i * 2) : 1;
      g.globalAlpha = a * tw * (warm ? 0.85 : 0.5);
      g.fillStyle = warm ? '#ffd890' : '#2b2722';
      g.beginPath();
      if (warm) g.arc(x, y, r, 0, 7);
      else g.ellipse(x, y, r * 1.6, r * 0.7, Math.sin(t + i), 0, 7);
      g.fill();
      if (warm && r > 3.5) { g.globalAlpha *= 0.25; g.beginPath(); g.arc(x, y, r * 3.5, 0, 7); g.fill(); }
    }
    g.restore();
  }
  /** Warm shop-window glows over A3; lit 0..1. */
  function windows(t, lit) {
    if (lit <= 0) return;
    g.save();
    g.globalCompositeOperation = 'screen';
    WINDOWS.forEach(([x, y, r], i) => {
      const fl = 0.85 + 0.15 * Math.sin(t * (5 + i) + i);
      const each = cl(lit * 1.6 - (i % 4) * 0.18); // they go out one by one
      if (each <= 0) return;
      const gr = g.createRadialGradient(x - cam, y, 0, x - cam, y, r * 1.6);
      gr.addColorStop(0, `rgba(255,196,110,${0.55 * fl * each})`);
      gr.addColorStop(1, 'rgba(255,180,90,0)');
      g.fillStyle = gr;
      g.fillRect(x - cam - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
    });
    g.restore();
  }
  /** Ink blots that spread and fade (drawn in code), around cx, cy. */
  function blots(t, n, cx, cy, spread, a = 1, seed = 0) {
    if (a <= 0) return;
    g.save();
    for (let i = 0; i < n; i++) {
      const h1 = hash(i + seed), h2 = hash(i + seed + 7);
      const grow = sm(t * (0.8 + h2));
      const x = cx + (h1 - 0.5) * spread * 2 * grow, y = cy + (h2 - 0.5) * spread * grow;
      const r = (8 + h2 * 40) * grow;
      g.globalAlpha = a * (1 - grow * 0.6) * 0.7;
      g.fillStyle = '#16130f';
      g.beginPath();
      for (let j = 0; j <= 16; j++) {
        const an = j / 16 * Math.PI * 2;
        const rr = r * (1 + 0.25 * Math.sin(an * 3 + i) + 0.12 * Math.sin(an * 7 + i * 2));
        j ? g.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr) : g.moveTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
      }
      g.fill();
    }
    g.restore();
  }
  /** Ink line drawn on along a polyline: progress 0..1 reveals it like a moving brush tip. */
  function drawOn(pts, prog, { w = 3, col = '#1a1612', a = 1 } = {}) {
    if (prog <= 0 || a <= 0 || pts.length < 2) return;
    let total = 0;
    const segL = [];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segL.push(d); total += d; }
    let left = total * cl(prog);
    g.save();
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = col;
    g.globalAlpha = a;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    let tip = pts[0];
    for (let i = 1; i < pts.length && left > 0; i++) {
      const f = Math.min(1, left / segL[i - 1]);
      tip = [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)];
      g.lineTo(tip[0], tip[1]);
      left -= segL[i - 1];
    }
    g.stroke();
    if (prog < 1) { // wet ink bead at the brush tip
      g.fillStyle = col;
      g.beginPath();
      g.arc(tip[0], tip[1], w * 1.3, 0, 7);
      g.fill();
    }
    g.restore();
  }

  /** A watercolour ribbon of colour along a curve from (x0,y0) to (x1,y1): head/tail 0..1 are how
   *  far its front and back have travelled, so it streams in, then its tail is swallowed. */
  function ribbon(t, seed, x0, y0, x1, y1, bend, col, wid, head, tail, a = 1) {
    if (a <= 0 || head <= tail) return;
    const mx = (x0 + x1) / 2 - bend * 0.4, my = (y0 + y1) / 2 + bend;
    const at = (f) => { const q = 1 - f; return [q * q * x0 + 2 * q * f * mx + f * f * x1, q * q * y0 + 2 * q * f * my + f * f * y1]; };
    const N = 36, top = [], bot = [];
    for (let j = 0; j <= N; j++) {
      const f = lerp(tail, head, j / N);
      const [x, y] = at(f), [x2, y2] = at(Math.min(1, f + 0.01));
      const len = Math.hypot(x2 - x, y2 - y) || 1;
      const nx = -(y2 - y) / len, ny = (x2 - x) / len;
      const wave = Math.sin(f * 14 - t * 6 + seed) * 18 * (1 - f); // flutter, calmer near the mouth
      const taper = Math.sin(Math.PI * j / N) ** 0.6 * (1 - f * 0.7); // pointed ends, thin into the mouth
      const w = wid * taper * (1 + 0.25 * Math.sin(f * 23 + seed * 3 + t * 2));
      top.push([x + nx * (wave + w), y + ny * (wave + w)]);
      bot.push([x + nx * (wave - w), y + ny * (wave - w)]);
    }
    g.save();
    g.fillStyle = col;
    for (const [off, al] of [[0, 0.5], [4, 0.28]]) { // two washes, slightly offset: a wet edge
      g.globalAlpha = a * al;
      g.beginPath();
      top.forEach(([x, y], j) => (j ? g.lineTo(x + off, y - off) : g.moveTo(x + off, y - off)));
      for (let j = bot.length - 1; j >= 0; j--) g.lineTo(bot[j][0] - off, bot[j][1] + off);
      g.fill();
    }
    g.globalAlpha = a * 0.35; // a thin ink edge on one side
    g.strokeStyle = '#2a211a';
    g.lineWidth = 1.4;
    g.beginPath();
    top.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    for (let d = 0; d < 6; d++) { // drops flicked off the ribbon
      const f = lerp(tail, head, hash(seed * 9 + d));
      const [x, y] = at(f);
      const fly = (t * 0.8 + hash(d + seed)) % 1;
      g.globalAlpha = a * 0.6 * (1 - fly);
      g.fillStyle = col;
      g.beginPath();
      g.arc(x + (hash(d + 3) - 0.5) * 70 * fly, y + 40 * fly + (hash(d + 5) - 0.5) * 30, 2 + hash(d + seed + 1) * 4, 0, 7);
      g.fill();
    }
    g.restore();
  }
  /** Sunrise behind the skyline: a soft warm sun and slow turning rays (code). */
  function sunrise(t, a) {
    if (a <= 0) return;
    const cx = viewW * 0.5, cy = 330 - a * 40;
    g.save();
    g.globalCompositeOperation = 'screen';
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, 520);
    halo.addColorStop(0, `rgba(255,236,190,${0.9 * a})`);
    halo.addColorStop(0.18, `rgba(255,206,130,${0.55 * a})`);
    halo.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = halo;
    g.fillRect(cx - 520, cy - 520, 1040, 1040);
    for (let i = 0; i < 16; i++) {
      const an = i / 16 * Math.PI * 2 + t * 0.05;
      const wid = 0.05 + 0.04 * Math.sin(i * 2.7);
      const len = 700;
      const lg = g.createRadialGradient(cx, cy, 40, cx, cy, len);
      lg.addColorStop(0, `rgba(255,230,170,${0.22 * a * (0.6 + 0.4 * Math.sin(t * 0.8 + i))})`);
      lg.addColorStop(1, 'rgba(255,230,170,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, len, an - wid, an + wid);
      g.fill();
    }
    g.restore();
  }
  /** Little ink music notes floating up out of the city: the sound coming home. */
  function notes(t, u) {
    g.save();
    for (let i = 0; i < 14; i++) {
      const life = ((u * 0.28 + hash(i + 70)) % 1);
      const born = sm((u - hash(i + 71) * 1.2) / 0.6);
      if (born <= 0) continue;
      const x = hash(i + 72) * viewW + Math.sin(t * 1.2 + i) * 26;
      const y = 600 - life * 420;
      const s = 0.7 + hash(i + 73) * 0.7;
      g.globalAlpha = born * Math.sin(Math.PI * life) * 0.75;
      g.translate(x, y);
      g.rotate(Math.sin(t + i) * 0.25);
      g.scale(s, s);
      g.fillStyle = g.strokeStyle = '#2b2119';
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      g.beginPath();
      g.ellipse(0, 0, 7, 5, -0.4, 0, 7);
      g.fill();
      g.beginPath();
      g.moveTo(6, -2); g.lineTo(6, -30);
      if (i % 3 === 0) { g.moveTo(6, -30); g.lineTo(22, -24); g.moveTo(22, -24); g.lineTo(22, -4); g.stroke(); g.beginPath(); g.ellipse(16, -2, 7, 5, -0.4, 0, 7); g.fill(); }
      else { g.quadraticCurveTo(16, -24, 14, -14); g.stroke(); }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.setTransform(k * zoom, 0, 0, k * zoom, W / 2 * (1 - zoom), H / 2 * (1 - zoom)); // back to the frame space
    }
    g.restore();
  }
  /** Ink smoke tendrils curling out from (cx, cy): animated brush strokes. */
  function tendrils(t, cx, cy, n, len, a = 1, seed = 0) {
    if (a <= 0) return;
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const base = hash(i + seed) * Math.PI * 2;
      g.strokeStyle = 'rgba(20,17,14,1)';
      let x = cx + Math.cos(base) * len * 0.35, y = cy + Math.sin(base) * len * 0.35;
      g.beginPath();
      g.moveTo(x, y);
      const segs = 14;
      for (let j = 1; j <= segs; j++) {
        const f = j / segs;
        const an = base + Math.sin(t * (0.8 + hash(i) * 0.6) + f * 4 + i) * 0.9;
        x += Math.cos(an) * len / segs;
        y += Math.sin(an) * len / segs - f * 2;
        g.lineTo(x, y);
      }
      g.globalAlpha = a * (0.35 + hash(i + 4) * 0.35);
      g.lineWidth = 3 + hash(i + 2) * 7;
      g.stroke();
    }
    g.restore();
  }
  /** Expanding ink rings (shock waves) from (cx, cy), age in s. */
  function rings(age, cx, cy, n = 3) {
    if (age <= 0) return;
    g.save();
    for (let i = 0; i < n; i++) {
      const v = age - i * 0.18;
      if (v <= 0 || v > 1.4) continue;
      const r = 40 + v * 700;
      g.globalAlpha = (1 - v / 1.4) * 0.6;
      g.strokeStyle = i % 2 ? '#fff2c8' : '#1c1814';
      g.lineWidth = 14 * (1 - v / 1.4) + 2;
      g.beginPath();
      g.ellipse(cx, cy, r, r * 0.8, 0, 0, 7);
      g.stroke();
    }
    g.restore();
  }
  /** Faint wind brush strokes drifting across. */
  function wind(t, n, a = 1) {
    if (a <= 0) return;
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = '#d9d2c4';
    for (let i = 0; i < n; i++) {
      const y = 200 + hash(i + 20) * 380;
      const x = ((hash(i + 30) * (viewW + 600) + t * (120 + hash(i) * 80)) % (viewW + 600)) - 300;
      const L2 = 120 + hash(i + 40) * 200;
      g.globalAlpha = a * 0.35 * Math.sin(Math.PI * (((x + 300) / (viewW + 600))));
      g.lineWidth = 1.5 + hash(i + 50) * 2.5;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + L2 * 0.3, y - 10, x + L2 * 0.7, y + 10, x + L2, y - 4);
      g.stroke();
    }
    g.restore();
  }
  function fog(t, a) {
    if (a <= 0) return;
    for (let i = 0; i < 6; i++) {
      const x = ((i * 330 + t * (12 + i * 4)) % (viewW + 800)) - 400;
      const y = 360 + i * 45 + Math.sin(t * 0.4 + i) * 12;
      const r = g.createRadialGradient(x, y, 0, x, y, 360);
      r.addColorStop(0, `rgba(222,216,204,${0.5 * a})`);
      r.addColorStop(1, 'rgba(222,216,204,0)');
      g.fillStyle = r;
      g.fillRect(x - 360, y - 360, 720, 720);
    }
  }
  function beam(t, a) {
    if (a <= 0) return;
    const cx = viewW / 2;
    const sway = Math.sin(t * 0.7) * 8;
    g.save();
    g.globalCompositeOperation = 'screen';
    for (const [w0, w1, al] of [[60, 210, 0.35], [30, 140, 0.55]]) {
      const lg = g.createLinearGradient(0, 0, 0, 640);
      lg.addColorStop(0, `rgba(255,226,150,${al * a})`);
      lg.addColorStop(1, `rgba(255,214,120,${al * 0.25 * a})`);
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(cx - w0 + sway, -20); g.lineTo(cx + w0 + sway, -20); g.lineTo(cx + w1, 640); g.lineTo(cx - w1, 640);
      g.fill();
    }
    const pool = g.createRadialGradient(cx, 625, 0, cx, 625, 220);
    pool.addColorStop(0, `rgba(255,220,140,${0.5 * a})`);
    pool.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = pool;
    g.fillRect(cx - 220, 525, 440, 200);
    g.restore();
  }
  function wash(color, a) {
    if (a <= 0) return;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = Math.min(1, a);
    g.fillStyle = color;
    g.fillRect(0, 0, W, H);
    g.restore();
  }
  function finishFrame() {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (grain) { // paper fibre
      c.globalCompositeOperation = 'overlay';
      c.globalAlpha = 0.16;
      c.fillStyle = grain;
      c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
    }
    const r = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    r.addColorStop(0, 'rgba(30,24,18,0)');
    r.addColorStop(1, 'rgba(30,24,18,0.55)');
    c.fillStyle = r;
    c.fillRect(0, 0, W, H);
    c.restore();
  }
  /** Draw a scene through wide wet brush strokes that sweep on, one band after another. */
  function brushReveal(drawScene, prog, t) {
    pc.setTransform(1, 0, 0, 1, 0, 0);
    pc.clearRect(0, 0, W, H);
    const keep = g;
    g = pc;
    frame(drawScene);
    g = keep;
    pc.save();
    pc.globalCompositeOperation = 'destination-in';
    pc.setTransform(k, 0, 0, k, 0, 0);
    pc.lineCap = 'round';
    pc.strokeStyle = '#000';
    const bands = 6;
    pc.lineWidth = 180;
    pc.beginPath(); // one path, one stroke: each destination-in op would erase the bands before it
    for (let i = 0; i < bands; i++) {
      const p = cl(prog * 1.6 - i * 0.12);
      if (p <= 0) continue;
      const y = 40 + i * 115, dir = i % 2 ? -1 : 1;
      const x0 = dir > 0 ? -150 : viewW + 150, x1 = lerp(x0, dir > 0 ? viewW + 150 : -150, sm(p));
      pc.moveTo(x0, y);
      const steps = 20;
      for (let j = 1; j <= steps; j++) {
        const x = lerp(x0, x1, j / steps);
        pc.lineTo(x, y + Math.sin(x * 0.01 + i) * 22);
      }
    }
    pc.stroke();
    pc.restore();
    g.drawImage(pass, 0, 0);
  }
  /** Colour pass drawn through a wobbly ink blob of radius r (virtual units) at cx, cy. */
  function bloom(drawScene, r, cx, cy, t) {
    if (r <= 0) return;
    pc.setTransform(1, 0, 0, 1, 0, 0);
    pc.clearRect(0, 0, W, H);
    const keep = g;
    g = pc;
    frame(() => drawScene(1));
    g = keep;
    pc.save();
    pc.globalCompositeOperation = 'destination-in';
    pc.setTransform(k, 0, 0, k, 0, 0);
    pc.beginPath();
    for (let i = 0; i <= 64; i++) {
      const an = i / 64 * Math.PI * 2;
      const rr = r * (1 + 0.12 * Math.sin(an * 5 + t * 2) + 0.07 * Math.sin(an * 11 - t * 3));
      const x = cx + Math.cos(an) * rr, y = cy + Math.sin(an) * rr * 0.8;
      i ? pc.lineTo(x, y) : pc.moveTo(x, y);
    }
    pc.fill();
    pc.restore();
    g.drawImage(pass, 0, 0);
  }

  // ---- the shots: [length s, draw(u, t)] ----
  const pan = () => Math.max(0, 1493 - viewW);
  const STREET_GREY = (u, t, chosen) => {
    frame(() => {
      bg('B1', { p: 0.2, sat: 0 }); bg('A2', { p: 0.45, sat: 0 }); bg('A3b', { sat: 0 });
      bg('A4', { p: 1.15, sat: 0 });
      particles(t, 40, { warm: false, a: 1 - chosen, rise: 26, seed: 3 });
      wind(t, 12, 1 - chosen);
      fog(t, 0.6 + 0.4 * sm(u / 2) - 0.5 * chosen);
    });
  };
  const SHOTS = {
    intro: [
      [5.3, (u, t) => { // the singing city
        cam = pan() * lerp(0.05, 0.4, sm(u / 4.5));
        const city = () => {
          bg('A1', { p: 0.2 }); bg('A2', { p: 0.45 }); bg('A3');
          windows(t, 1);
          L('D4', 1080, 600 - 210, 158, { rot: Math.sin(t * 4) * 0.01 });
          walkers(u, 1, [[0, 180, 26], [1, 400, 32], [2, 820, -24, true], [3, 980, 28], [5, 620, 30], [4, 1250, -22, true]]);
          bg('A4', { p: 1.15 });
          birds(t, 6, 40, 55);
          particles(t, 30, { a: 0.8, seed: 1 });
        };
        // the painting is brushed on in wide wet strokes, top to bottom, at full colour
        if (u < 2.6) brushReveal(city, u / 2.4, t);
        else frame(city);
        wash('#0b0a08', 1 - sm(u / 0.4));
      }],
      [5.5, (u, t) => { // the demon drinks the colour
        const sat = 1 - sm((u - 0.8) / 3);
        cam = pan() * lerp(0.4, 0.55, sm(u / 4.5));
        shake = u < 2.4 ? 2.5 * sm(u / 0.6) : lerp(2.5, 0, sm((u - 2.4) / 1));
        zoom = lerp(1.04, 1, sm(u / 4.5));
        frame(() => {
          bg('B1', { p: 0.2, sat });
          bg('A1', { p: 0.2, a: 1 - sm(u / 2.2), sat });
          const dw = 700, dh = dw * 1152 / 864;
          const dx = cam + viewW * 0.62 - dw / 2;
          const dy = lerp(620, -170, sm(u / 2.4)) + Math.sin(t * 1.3) * 6;
          tendrils(t, dx - cam + dw * 0.5, dy + dh * 0.35, 9, 260, sm(u / 1.5), 1);
          L('C1', dx, dy, dw, { sat });
          bg('B3', { sat });
          const mouthX = dx - cam + dw * 0.5, mouthY = dy + dh * 0.27;
          // the city's colour, torn up off the rooftops and sucked into the mouth (all code)
          RIBBONS.forEach(([col, sx, sy, wid, delay, bend], r) => {
            const v = u - 0.5 - delay;
            if (v <= 0) return;
            const head = sm(v / 1.3), tail = sm((v - 1.1) / 1.4);
            ribbon(t, r, sx, sy, mouthX, mouthY, bend, col, wid, head, tail, 1 - sm((v - 2.6) / 0.5));
          });
          particles(t, 26, { a: sat, seed: 2 });
          particles(t, 30, { warm: false, a: 1 - sat, rise: 20, seed: 5 });
        });
      }],
      [4.8, (u, t) => { cam = pan() * lerp(0.55, 0.6, u / 4.8); STREET_GREY(u, t, 0); }], // shut-in streets
      [4.5, (u, t) => { // the chosen one (same street, no cut)
        cam = pan() * 0.6;
        zoom = lerp(1, 1.1, sm(u / 4.5));
        STREET_GREY(u + 4.5, t, sm(u / 1.5));
        frame(() => {
          beam(t, sm(u / 1.4));
          particles(t, 28, { a: sm((u - 0.5) / 1), rise: 22, seed: 8 });
          L('D1', cam + viewW / 2 - 85, 640 - 255 + (1 - sm(u / 1.2)) * 8, 170, { a: sm(u / 0.8) });
        });
        wash('#0b0a08', sm((u - 3.6) / 0.9));
      }],
    ],
    outro: [
      [4, (u, t) => { // the belly breaks
        cam = pan() * 0.5;
        shake = lerp(0.5, 10, sm(u / 3));
        zoom = lerp(1, 1.12, sm(u / 3)); // push in on the belly
        frame(() => {
          bg('B1', { p: 0.2, sat: 0 });
          L('B3', 0, 330, 1493, { sat: 0 }); // rooftops sunk low: the belly stays in view
          // close-up: belly (crack centre ~ 0.42 w, 0.5 h of the art) on the screen centre
          const dw = 900, dh = dw * 1152 / 864;
          const bx = viewW / 2, by = 320;
          const swell = 1 + 0.03 * sm(u / 2.8) * (1 + Math.sin(t * 9)); // the belly heaves
          const w = dw * swell;
          tendrils(t * (1 + u), bx, by - 120, 12, 340, 1 - sm((u - 3) / 0.4), 9);
          L(u < 1 ? 'C1' : 'C2', cam + bx - 0.42 * w, by - 0.5 * w * dh / dw + Math.sin(t * 2) * 4, w, { sat: 0.4 });
          // light leaking from the cracks, growing and throbbing
          const leak = sm((u - 0.9) / 2) * (0.75 + 0.25 * Math.sin(t * 14));
          g.save();
          g.globalCompositeOperation = 'screen';
          const gr = g.createRadialGradient(bx, by, 0, bx, by, 80 + 260 * leak);
          gr.addColorStop(0, `rgba(255,246,210,${0.95 * leak})`);
          gr.addColorStop(0.35, `rgba(255,200,90,${0.6 * leak})`);
          gr.addColorStop(1, 'rgba(255,170,60,0)');
          g.fillStyle = gr;
          g.fillRect(bx - 400, by - 400, 800, 800);
          // rays bursting out of the belly
          const rays = 14;
          for (let i = 0; i < rays; i++) {
            const an = i / rays * Math.PI * 2 + hash(i) * 0.4 + t * 0.15;
            const len = (120 + hash(i + 3) * 380) * sm((u - 1.4 - hash(i) * 0.8) / 0.9);
            if (len <= 0) continue;
            const wdt = 0.04 + hash(i + 5) * 0.05;
            g.globalAlpha = 0.7 * leak;
            g.fillStyle = '#ffe7a8';
            g.beginPath();
            g.moveTo(bx, by);
            g.lineTo(bx + Math.cos(an - wdt) * len, by + Math.sin(an - wdt) * len);
            g.lineTo(bx + Math.cos(an + wdt) * len, by + Math.sin(an + wdt) * len);
            g.fill();
          }
          g.restore();
          particles(t, 30, { warm: false, a: 1, seed: 4 });
          blots(u - 2.6, 16, bx, by, 560, 1 - sm((u - 3.4) / 0.5), 6);
          rings(u - 2.85, bx, by);
          if (u > 2.8) { // the belly bursts
            const s = lerp(300, 2800, sm((u - 2.8) / 1.0));
            L('C4', cam + bx - s / 2, by - s * 0.28, s, { a: 1 - sm((u - 3.4) / 0.5), rot: (u - 2.8) * 0.2 });
          }
        });
        wash('#fff7e6', sm((u - 3.1) / 0.7));
      }],
      [4.5, (u, t) => { // the colour blooms back
        cam = pan() * lerp(0.5, 0.42, sm(u / 4.5));
        zoom = lerp(1.06, 1, sm(u / 4.5));
        const scene = (sat) => {
          bg('B2', { p: 0.2, sat }); bg('B3', { sat });
          if (sat) particles(t, 50, { a: 1, rise: 40, seed: 11 });
        };
        frame(() => scene(0));
        bloom(scene, sm(u / 3.6) * 1300, viewW / 2, 300, t);
        wash('#fff7e6', 1 - sm(u / 1));
      }, true],
      [6.5, (u, t) => { // people come home
        cam = pan() * lerp(0.05, 0.55, sm(u / 6.5));
        frame(() => {
          bg('B2', { p: 0.2 }); bg('A2', { p: 0.45 }); bg('A3');
          windows(t, sm(u / 2));
          L('D4', 1080, 600 - 210, 158, { rot: Math.sin(t * 4) * 0.01 });
          walkers(u, 1, [[0, 140, 28], [1, 360, 34], [2, 940, -28, true], [3, 1150, -24, true], [4, 520, 30], [5, 720, 32]]);
          L('D2', 640, 640 - 250 + Math.sin(t * 2) * 2, 188);
          bg('A4', { p: 1.15 });
          birds(t, 9, 30, 80, { seed: 4 });
          particles(t, 34, { a: 0.9, seed: 12 });
        });
      }],
      [6, (u, t) => { // the city sings again
        cam = pan() * lerp(0.2, 0.42, sm(u / 6));
        zoom = lerp(1.04, 1, sm(u / 6));
        frame(() => {
          bg('B2', { p: 0.2 });
          sunrise(t, sm(u / 2.5));
          bg('A2', { p: 0.45 });
          notes(t, u);
          birds(t, 10, 50, 60, { size: 40, seed: 7 });
          particles(t, 44, { a: 1, rise: 18, seed: 13 });
        });
        titleEl.hidden = u < 1.6;
        titleEl.classList.toggle('on', u >= 1.7); // letters ink in one by one (style.css)
        titleEl.style.opacity = 1 - sm((u - 5) / 0.6);
        wash('#0b0a08', sm((u - 5.1) / 0.9));
      }],
    ],
  };
  const length = (name) => SHOTS[name].reduce((s, x) => s + x[0], 0);
  function drawAt(name, t, into) {
    const list = SHOTS[name];
    let start = 0, i = 0;
    while (i < list.length - 1 && t >= start + list[i][0]) start += list[i++][0];
    const keep = g;
    g = into;
    zoom = 1; shake = 0;
    list[i][1](t - start, t);
    g = keep;
    return { i, u: t - start };
  }
  function render(name, t) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#efe6d2';
    c.fillRect(0, 0, W, H);
    const { i, u } = drawAt(name, t, c);
    // cross-fade from the shot before (skipped where the shot opens on its own wash or no cut)
    const list = SHOTS[name];
    if (i > 0 && u < XF && !list[i][2] && !(name === 'intro' && i === 3)) {
      xc.setTransform(1, 0, 0, 1, 0, 0);
      xc.fillStyle = '#efe6d2';
      xc.fillRect(0, 0, W, H);
      drawAt(name, t - u - 0.001, xc);
      // brush wipe: the old shot is scrubbed away left to right along a ragged ink edge
      const p = sm(u / XF);
      const edge = lerp(-0.25, 1.25, p) * W;
      xc.save();
      xc.setTransform(1, 0, 0, 1, 0, 0);
      xc.globalCompositeOperation = 'destination-out';
      xc.beginPath();
      xc.moveTo(-10, -10);
      for (let j = 0; j <= 24; j++) {
        const y = j / 24 * H;
        xc.lineTo(edge + Math.sin(j * 1.7 + u * 5) * W * 0.04 + (hash(j) - 0.5) * W * 0.05 - (y / H) * W * 0.12, y);
      }
      xc.lineTo(-10, H + 10);
      xc.fill();
      xc.restore();
      c.globalAlpha = 1 - p * 0.35;
      c.drawImage(prev, 0, 0);
      c.globalAlpha = 1;
    }
    finishFrame();
  }

  // ---- sound (scheduled at start, all synthesized with Web Audio) ----
  // A living city is a bed of small natural sounds: birds of a few kinds, a murmur of voices,
  // footsteps, a breeze in the leaves, a far traffic hum and a street guitar. They swell with
  // the colour and die when the demon drinks it. Everything sits in one small room reverb.
  function sound(name) {
    const ctx = opts.audio?.();
    if (!ctx) return null;
    if (ctx.state === 'suspended') ctx.resume();
    const sr = ctx.sampleRate;
    const out = ctx.createGain();
    out.gain.value = 0.6 * (opts.volume?.() ?? 1);
    const limit = ctx.createDynamicsCompressor(); // the roar is loud: keep the peaks clean
    limit.threshold.value = -8; limit.knee.value = 6; limit.ratio.value = 10; limit.attack.value = 0.003; limit.release.value = 0.2;
    out.connect(limit).connect(ctx.destination);
    const t0 = ctx.currentTime + 0.05;
    const T = (at) => t0 + at;
    const bed = ctx.createGain(); // everything but the narration; dips under the voice
    bed.connect(out);
    const rnd = (a, b) => a + Math.random() * (b - a);

    // shared outdoor reverb: short, bright decay
    const verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, Math.floor(sr * 2.2), sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2;
    }
    verb.buffer = ir;
    const verbIn = ctx.createGain();
    verbIn.gain.value = 0.35;
    verbIn.connect(verb).connect(bed);
    /** A channel strip: gain envelope over the scene + pan + reverb send. env = [[at, level], ...] */
    const bus = (env, pan = 0, wet = 0.3) => {
      const gn = ctx.createGain(), p = ctx.createStereoPanner();
      gn.gain.setValueAtTime(0, t0);
      for (const [at, v] of env) gn.gain.linearRampToValueAtTime(v, T(at));
      p.pan.value = pan;
      gn.connect(p);
      p.connect(bed);
      const s = ctx.createGain(); s.gain.value = wet; p.connect(s).connect(verbIn);
      return gn;
    };
    const noiseBuf = (secs, brown = false) => {
      const b = ctx.createBuffer(1, Math.ceil(sr * secs), sr), d = b.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        d[i] = brown ? (last = (last + 0.02 * w) / 1.02) * 3.5 : w;
      }
      return b;
    };
    const WHITE = noiseBuf(2), BROWN = noiseBuf(4, true);
    const loopNoise = (buf, at, dur, dest) => {
      const n = ctx.createBufferSource();
      n.buffer = buf; n.loop = true;
      n.connect(dest); n.start(T(at), Math.random()); n.stop(T(at + dur));
      return n;
    };
    const tone = (f, at, dur, dest, { type = 'sine', gain = 0.2, glide = 0, attack = 0.01 } = {}) => {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, T(at));
      if (glide) o.frequency.exponentialRampToValueAtTime(glide, T(at + dur));
      e.gain.setValueAtTime(0, T(at));
      e.gain.linearRampToValueAtTime(gain, T(at + attack));
      e.gain.exponentialRampToValueAtTime(0.0001, T(at + dur));
      o.connect(e).connect(dest);
      o.start(T(at)); o.stop(T(at + dur + 0.05));
    };

    // ---- birds: a few species, each a different song shape ----
    function birdNote(at, f0, f1, dur, dest, gain) {
      const o = ctx.createOscillator(), e = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
      o.frequency.setValueAtTime(f0, T(at));
      o.frequency.exponentialRampToValueAtTime(f1, T(at + dur));
      vib.frequency.value = rnd(28, 70); vg.gain.value = f0 * rnd(0.01, 0.04); // syrinx warble
      vib.connect(vg).connect(o.frequency);
      e.gain.setValueAtTime(0, T(at));
      e.gain.linearRampToValueAtTime(gain, T(at + dur * 0.2));
      e.gain.exponentialRampToValueAtTime(0.0001, T(at + dur));
      o.connect(e).connect(dest);
      o.start(T(at)); vib.start(T(at)); o.stop(T(at + dur + 0.02)); vib.stop(T(at + dur + 0.02));
    }
    const SONGS = [
      (at, d, g) => { const f = rnd(3200, 4200), n = 5 + Math.floor(rnd(0, 6)); for (let i = 0; i < n; i++) birdNote(at + i * 0.055, f, f * 0.82, 0.045, d, g); }, // trill
      (at, d, g) => { const f = rnd(2000, 2600); birdNote(at, f, f * 1.45, 0.22, d, g); birdNote(at + 0.3, f * 1.4, f * 0.95, 0.28, d, g * 0.8); }, // two-note whistle
      (at, d, g) => { for (let i = 0; i < 3; i++) birdNote(at + i * rnd(0.09, 0.14), rnd(4200, 5200), rnd(2600, 3200), 0.06, d, g * 0.8); }, // chirps
      (at, d, g) => { const f = rnd(2600, 3000); for (let i = 0; i < 4; i++) birdNote(at + i * 0.16, f * (1 + 0.06 * (i % 2)), f * 1.1, 0.12, d, g * 0.7); }, // tweet-tweet
    ];
    function birds(at, dur, density, env) {
      const strips = [-0.7, -0.3, 0.2, 0.6].map((p) => bus(env, p, 0.4));
      for (let x = at; x < at + dur; x += rnd(0.25, 0.9) / density) {
        const sp = Math.floor(rnd(0, SONGS.length)), d = strips[Math.floor(rnd(0, strips.length))];
        SONGS[sp](x, d, rnd(0.025, 0.06));
      }
    }

    // ---- murmur of voices: sawtooth "throats" through moving vowel formants ----
    const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720]];
    function crowd(at, dur, env, voices = 7) {
      for (let v = 0; v < voices; v++) {
        const strip = bus(env, rnd(-0.8, 0.8), 0.6);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        const pitch = v % 2 ? rnd(95, 135) : rnd(180, 250);
        o.frequency.setValueAtTime(pitch, T(at));
        const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), g1 = ctx.createGain(), g2 = ctx.createGain();
        f1.type = f2.type = 'bandpass'; f1.Q.value = 7; f2.Q.value = 9;
        g1.gain.value = 0.6; g2.gain.value = 0.3;
        const syl = ctx.createGain(); syl.gain.setValueAtTime(0, T(at));
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
        o.connect(f1).connect(g1).connect(syl);
        o.connect(f2).connect(g2).connect(syl);
        syl.connect(lp).connect(strip);
        let x = at + rnd(0, 0.8);
        while (x < at + dur) { // phrases of syllables, then a pause
          const n = 2 + Math.floor(rnd(0, 7));
          for (let i = 0; i < n && x < at + dur; i++) {
            const [a, b] = VOWELS[Math.floor(rnd(0, VOWELS.length))];
            const len = rnd(0.09, 0.2);
            f1.frequency.setTargetAtTime(a * rnd(0.92, 1.08), T(x), 0.02);
            f2.frequency.setTargetAtTime(b * rnd(0.92, 1.08), T(x), 0.02);
            o.frequency.setTargetAtTime(pitch * rnd(0.88, 1.15), T(x), 0.05); // intonation
            syl.gain.setTargetAtTime(rnd(0.05, 0.09), T(x), 0.015);
            syl.gain.setTargetAtTime(0.004, T(x + len * 0.75), 0.02);
            x += len;
          }
          x += rnd(0.3, 1.4);
        }
        o.start(T(at)); o.stop(T(at + dur + 0.2));
      }
      // a laugh or two: quick "ha-ha" bursts
      for (let i = 0; i < 2; i++) {
        const lt = at + rnd(dur * 0.2, dur * 0.8), strip = bus(env, rnd(-0.6, 0.6), 0.6);
        for (let j = 0; j < 4; j++) tone(rnd(260, 320), lt + j * 0.13, 0.1, strip, { type: 'triangle', gain: 0.03, glide: 220 });
      }
    }

    // ---- footsteps on pavement ----
    function steps(at, dur, env, walkers = 4) {
      for (let w = 0; w < walkers; w++) {
        const strip = bus(env, rnd(-0.7, 0.7), 0.25);
        const rate = rnd(0.48, 0.6);
        for (let x = at + rnd(0, 0.5); x < at + dur; x += rate * rnd(0.95, 1.05)) {
          const n = ctx.createBufferSource(); n.buffer = WHITE;
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rnd(900, 1700); bp.Q.value = 1.2;
          const e = ctx.createGain();
          e.gain.setValueAtTime(0, T(x)); e.gain.linearRampToValueAtTime(rnd(0.05, 0.09), T(x + 0.004));
          e.gain.exponentialRampToValueAtTime(0.0001, T(x + 0.07));
          n.connect(bp).connect(e).connect(strip);
          n.start(T(x), Math.random()); n.stop(T(x + 0.09));
        }
      }
    }

    // ---- breeze and leaves ----
    function breeze(at, dur, env, { bright = true } = {}) {
      const strip = bus(env, 0, 0.2);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      const gust = ctx.createGain(); gust.gain.value = 0.5;
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 0.13; lg.gain.value = 0.35; lfo.connect(lg).connect(gust.gain);
      loopNoise(BROWN, at, dur, lp); lp.connect(gust).connect(strip);
      lfo.start(T(at)); lfo.stop(T(at + dur));
      if (bright) { // rustling leaves: high noise in little flurries
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3800;
        const rg = ctx.createGain(); rg.gain.value = 0.02;
        const rl = ctx.createOscillator(), rlg = ctx.createGain();
        rl.frequency.value = 0.31; rlg.gain.value = 0.018; rl.connect(rlg).connect(rg.gain);
        loopNoise(WHITE, at, dur, hp); hp.connect(rg).connect(strip);
        rl.start(T(at)); rl.stop(T(at + dur));
      }
    }
    /** Far traffic and city hum: low, soft, always there in a living city. */
    function hum(at, dur, env) {
      const strip = bus(env, 0, 0.5);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
      loopNoise(BROWN, at, dur, lp); lp.connect(strip);
      for (let x = at + rnd(1, 3); x < at + dur - 2; x += rnd(3, 6)) { // a car passing far away
        const g2 = bus([[x - at + at, 0], [x + 1.2, 0.05], [x + 2.6, 0]].map(([a, v]) => [a, v]), rnd(-0.8, 0.8), 0.6);
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7;
        bp.frequency.setValueAtTime(300, T(x)); bp.frequency.linearRampToValueAtTime(520, T(x + 1.2)); bp.frequency.linearRampToValueAtTime(260, T(x + 2.6));
        loopNoise(BROWN, x, 2.7, bp); bp.connect(g2);
      }
    }

    // ---- the street musician: strummed chords (C G Am F) on the right ----
    const CHORDS = [[130.8, 196, 261.6, 329.6, 392], [98, 146.8, 196, 246.9, 293.7], [110, 164.8, 220, 261.6, 329.6], [87.3, 130.8, 174.6, 220, 261.6]];
    function pluck(f, at, dest, gain) { // a string: bright attack that mellows
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), e = ctx.createGain();
      o.type = 'sawtooth'; o2.type = 'triangle';
      o.frequency.value = f; o2.frequency.value = f * 1.002;
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 9, T(at)); lp.frequency.exponentialRampToValueAtTime(f * 1.6, T(at + 0.9));
      e.gain.setValueAtTime(0, T(at)); e.gain.linearRampToValueAtTime(gain, T(at + 0.004));
      e.gain.exponentialRampToValueAtTime(0.0001, T(at + 2.2));
      o.connect(lp); o2.connect(lp); lp.connect(e).connect(dest);
      o.start(T(at)); o2.start(T(at)); o.stop(T(at + 2.3)); o2.stop(T(at + 2.3));
    }
    function busker(at, dur, env, pan = 0.55) {
      const strip = bus(env, pan, 0.35);
      const beat = 0.5;
      let i = 0;
      for (let x = at; x < at + dur; x += beat, i++) {
        const ch = CHORDS[Math.floor(i / 4) % 4];
        const down = i % 2 === 0;
        ch.forEach((f, j) => pluck(f, x + (down ? j : ch.length - 1 - j) * 0.012, strip, down ? 0.035 : 0.022));
      }
    }
    const pad = (f, at, dur, dest, gain = 0.05) => {
      for (const m of [1, 1.004, 2]) {
        const o = ctx.createOscillator(), e = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = f * m;
        e.gain.setValueAtTime(0, T(at));
        e.gain.linearRampToValueAtTime(gain, T(at + dur * 0.4));
        e.gain.linearRampToValueAtTime(0, T(at + dur));
        o.connect(e).connect(dest);
        o.start(T(at)); o.stop(T(at + dur + 0.05));
      }
    };
    const sweep = (at, dur, f, f2, gain, dest, attack = 0.02) => {
      const lp = ctx.createBiquadFilter(), e = ctx.createGain();
      lp.type = 'lowpass'; lp.Q.value = 0.8;
      lp.frequency.setValueAtTime(f, T(at)); lp.frequency.exponentialRampToValueAtTime(f2, T(at + dur));
      e.gain.setValueAtTime(0, T(at)); e.gain.linearRampToValueAtTime(gain, T(at + attack)); e.gain.linearRampToValueAtTime(0, T(at + dur));
      loopNoise(WHITE, at, dur, lp); lp.connect(e).connect(dest);
    };
    const fx = bus([[0, 1]], 0, 0.4);

    // ---- the demon's voice: a low raspy roar (sawtooth throat, growl, drive, vowel formants, breath) ----
    const drive = ctx.createWaveShaper();
    { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * 7); } drive.curve = c; }
    const demonBus = bus([[0, 1.8]], 0, 0.9);
    drive.connect(demonBus);
    /** f0 -> f1 Hz pitch over dur s; vowel 'a' (open roar) or 'o' (moan); gain; rasp 0..1. */
    function voice(at, dur, f0, f1, { gain = 0.3, vowel = 'a', rasp = 0.7 } = {}) {
      const VF = vowel === 'a' ? [[650, 6], [1100, 8], [2500, 10]] : [[400, 6], [800, 8], [2300, 12]];
      const mix = ctx.createGain(); mix.gain.value = 1;
      for (const [det, type] of [[1, 'sawtooth'], [1.012, 'sawtooth'], [0.5, 'square']]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f0 * det, T(at));
        o.frequency.linearRampToValueAtTime(f0 * det * 1.15, T(at + dur * 0.3)); // swell, then fall
        o.frequency.exponentialRampToValueAtTime(f1 * det, T(at + dur));
        const og = ctx.createGain(); og.gain.value = det === 0.5 ? 0.5 : 0.4;
        o.connect(og).connect(mix);
        o.start(T(at)); o.stop(T(at + dur + 0.1));
      }
      const growl = ctx.createGain(); growl.gain.value = 1 - rasp * 0.5; // amplitude growl = rasp
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.type = 'square'; lfo.frequency.setValueAtTime(rnd(26, 34), T(at)); lfo.frequency.linearRampToValueAtTime(rnd(18, 24), T(at + dur));
      lg.gain.value = rasp * 0.5; lfo.connect(lg).connect(growl.gain);
      lfo.start(T(at)); lfo.stop(T(at + dur + 0.1));
      mix.connect(growl);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, T(at));
      env.gain.linearRampToValueAtTime(gain, T(at + Math.min(0.35, dur * 0.2)));
      env.gain.setValueAtTime(gain, T(at + dur * 0.6));
      env.gain.linearRampToValueAtTime(0, T(at + dur));
      const pre = ctx.createGain(); pre.gain.value = 0.6;
      for (const [f, q] of VF) { // vowel formants, opening and closing a little
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
        bp.frequency.setValueAtTime(f * 0.8, T(at)); bp.frequency.linearRampToValueAtTime(f, T(at + dur * 0.3)); bp.frequency.linearRampToValueAtTime(f * 0.75, T(at + dur));
        growl.connect(bp).connect(pre);
      }
      const body = ctx.createBiquadFilter(); body.type = 'lowpass'; body.frequency.value = 260; // chest
      growl.connect(body).connect(pre);
      pre.connect(env).connect(drive);
      // breath: hissing noise through the same throat
      const bn = ctx.createBiquadFilter(); bn.type = 'bandpass'; bn.frequency.value = vowel === 'a' ? 900 : 600; bn.Q.value = 0.9;
      const be = ctx.createGain();
      be.gain.setValueAtTime(0, T(at)); be.gain.linearRampToValueAtTime(gain * 0.5, T(at + 0.3)); be.gain.linearRampToValueAtTime(0, T(at + dur));
      loopNoise(WHITE, at, dur, bn); bn.connect(be).connect(demonBus);
    }
    /** A layered roar: the throat, an octave-down chest layer and a high snarl, plus a sub thump. */
    function roar(at, dur, f0, f1, o = {}) {
      const gain = o.gain ?? 0.3;
      voice(at, dur, f0 * 0.85, f1 * 0.85, { ...o, gain, rasp: Math.min(1, (o.rasp ?? 0.7) + 0.2) });
      voice(at + 0.04, dur, f0 * 0.43, f1 * 0.43, { ...o, gain: gain * 0.8, vowel: 'o', rasp: 1 });
      voice(at + 0.08, dur * 0.85, f0 * 2.3, f1 * 2.1, { ...o, gain: gain * 0.3, vowel: 'a', rasp: 0.9 });
      tone(46, at, Math.min(1.6, dur), demonBus, { gain: gain * 1.4, glide: 28, attack: 0.04 }); // felt in the chest
    }
    /** A long wet inhale: the demon drinking the colour. */
    function inhale(at, dur, gain = 0.18) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.5;
      bp.frequency.setValueAtTime(500, T(at)); bp.frequency.exponentialRampToValueAtTime(2600, T(at + dur));
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, T(at)); e.gain.linearRampToValueAtTime(gain, T(at + dur * 0.8)); e.gain.linearRampToValueAtTime(0, T(at + dur));
      loopNoise(WHITE, at, dur, bp); bp.connect(e).connect(demonBus);
      voice(at + dur * 0.1, dur * 0.9, 36, 52, { gain: 0.14, vowel: 'o', rasp: 1 }); // throat rumble under it
    }

    if (name === 'intro') {
      // living city 0-4.5 s, drained away 4.5-7.5 s
      const life = [[0.2, 0], [1.6, 1], [5.4, 1], [8.2, 0]];
      birds(0.3, 7.8, 1.2, life);
      crowd(0.4, 7.8, life, 6);
      steps(0.6, 7.6, life, 3);
      breeze(0, 9, life);
      hum(0, 9, life);
      busker(0.5, 7.4, [[0.5, 0], [1.4, 1], [5.4, 1], [7, 0]]);
      // the demon drinks the colour
      roar(5.5, 2.6, 64, 38, { gain: 0.34 }); // it rises over the rooftops
      inhale(7.2, 2.8); // and drinks the colour
      sweep(6.4, 3.4, 5000, 160, 0.12, fx, 0.8);
      tone(110, 5.6, 4.6, fx, { type: 'sawtooth', gain: 0.05, glide: 38 });
      // silence: a cold wind alone
      breeze(9.6, 10.5, [[9.6, 0], [11, 0.9], [18.6, 0.7], [20.1, 0]], { bright: false });
      // the chosen one: a chime and a warm pad
      [880, 1318.5, 1760].forEach((f, i) => tone(f, 15.9 + i * 0.45, 2.8, fx, { gain: 0.07 }));
      pad(261.6, 16.1, 3.9, fx); pad(392, 16.1, 3.9, fx);
    } else {
      // the belly breaks
      tone(48, 0, 3.4, fx, { type: 'sawtooth', gain: 0.08, glide: 36 });
      roar(0.2, 1.4, 54, 40, { gain: 0.26, vowel: 'o', rasp: 0.8 }); // a pained groan
      roar(1.5, 1.2, 60, 44, { gain: 0.3, vowel: 'o', rasp: 0.9 });
      roar(2.4, 1.4, 70, 170, { gain: 0.38, vowel: 'a', rasp: 0.7 }); // the scream climbs as it bursts
      [1, 1.8, 2.4].forEach((at) => sweep(at, 0.22, 6000, 2500, 0.12, fx, 0.005));
      sweep(2.9, 2.2, 3000, 120, 0.4, fx, 0.005);
      tone(70, 2.9, 1.8, fx, { gain: 0.32, glide: 30 });
      // colour (and sound) comes back: first a swell, then the city wakes in layers
      pad(261.6, 4, 4.5, fx, 0.06); pad(329.6, 4.5, 4, fx, 0.05); pad(392, 5, 3.5, fx, 0.05);
      const end = 21;
      birds(5.2, end - 5.4, 1.4, [[5.2, 0], [7, 1], [19.5, 1], [end, 0]]); // birds first
      breeze(5, end - 5, [[5, 0], [7.5, 1], [19.5, 0.8], [end, 0]]);
      hum(7.5, end - 7.5, [[7.5, 0], [9.5, 0.9], [15, 0.9], [17, 0.4], [end, 0]]);
      crowd(8.6, 7.4, [[8.6, 0], [10, 1], [14.6, 1], [16.4, 0.15]], 8); // the people come home
      steps(8.8, 6.6, [[8.8, 0], [9.6, 1], [14.6, 1], [15.8, 0]], 5);
      busker(9, 11, [[9, 0], [10, 1], [15, 1], [18.5, 0.7], [end, 0]]);
      [523.2, 659.3, 784, 1046.5].forEach((f, i) => tone(f, 17 + i * 0.4, 2.2, fx, { gain: 0.045 })); // the title chime
    }
    // narration on top, with the bed ducked under each line
    for (const [id, at] of VO[name] || []) {
      const buf = voBuffers[id];
      if (!buf) continue;
      const src = ctx.createBufferSource(), vg = ctx.createGain();
      src.buffer = buf;
      vg.gain.value = 1.15;
      src.connect(vg).connect(out);
      src.start(T(at));
      const end = at + buf.duration;
      bed.gain.setTargetAtTime(0.5, T(at - 0.15), 0.12);
      bed.gain.setTargetAtTime(1, T(end - 0.1), 0.3);
    }
    return { out, ctx };
  }
  const voBuffers = {};
  /** Decode the narration once the audio context exists (it is created on the first key press). */
  async function loadVoice(name) {
    const ctx = opts.audio?.();
    if (!ctx) return;
    await Promise.all((VO[name] || []).map(async ([id]) => {
      if (voBuffers[id]) return;
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}cutscene/vo/${id}.mp3`);
        if (res.ok) voBuffers[id] = await ctx.decodeAudioData(await res.arrayBuffer());
      } catch { /* missing narration: the scene plays with subtitles only */ }
    }));
  }
  function stopSound(s) {
    if (!s) return;
    s.out.gain.setTargetAtTime(0, s.ctx.currentTime, 0.08);
    setTimeout(() => s.out.disconnect(), 600);
  }

  // ---- run ----
  let last = 0;
  let loading = false; // play() called, art and narration still loading (the screen is already black)
  let skipped = false;
  function tick(ts) {
    if (!active) return;
    if (!active.hold) active.t += Math.min(0.05, (ts - last) / 1000);
    last = ts;
    const t = active.t;
    now = t;
    render(active.name, t);
    const s = SUBS[active.name].find((x) => t >= x[0] && t < x[1]);
    if (s !== active.lastSub) {
      active.lastSub = s;
      if (s) { enEl.textContent = s[2]; thEl.textContent = s[3]; }
    }
    subEl.style.opacity = s ? sm((t - s[0]) / 0.5) * sm((s[1] - t) / 0.5) : 0;
    if (t >= length(active.name)) finish();
    else requestAnimationFrame(tick);
  }
  function finish() {
    if (!active) return;
    const a = active;
    active = null;
    stopSound(a.sfx);
    el.hidden = true;
    titleEl.hidden = true;
    titleEl.classList.remove('on');
    removeEventListener('resize', resize);
    a.done();
  }

  return {
    ready,
    get active() { return !!active || loading; },
    async play(name) {
      // black at once (the game never shows between Start and the first shot); the picture fades in once loaded
      el.hidden = false;
      el.classList.remove('run');
      subEl.style.opacity = 0;
      loading = true;
      skipped = false;
      await ready;
      await loadVoice(name);
      loading = false;
      if (skipped) { el.hidden = true; return; } // skipped while it loaded
      resize();
      grain ||= c.createPattern(grainTile(), 'repeat');
      addEventListener('resize', resize);
      el.classList.add('run');
      return new Promise((done) => {
        active = { name, t: 0, done, sfx: sound(name), lastSub: null, hold: false };
        last = performance.now();
        requestAnimationFrame(tick);
      });
    },
    /** Dev check: freeze the running scene at t seconds (null resumes). */
    seek(t) { if (active) { active.hold = t != null; if (t != null) active.t = t; } },
    /** Presses while a cutscene runs: ok / back / pause / skip skip it; everything else is swallowed. */
    handlePress(p) {
      if (p.nav !== 'ok' && p.nav !== 'back' && p.action !== 'pause' && p.action !== 'skip') return;
      if (loading) skipped = true;
      else finish();
    },
  };
}
