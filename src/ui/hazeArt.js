// Hazy painted sprites for the "Silent Dust" HUD (docs/ui-design.md), baked once on a 2D canvas
// and used as static background images: soft glow and fog without any CSS filter at run time
// (CSS blur / drop-shadow repainted every frame and made the game lag).
//   ember(lit, variant)  heart: puffy warm glow with a bright core and a few sparks / cold ash
//   puff(rgb)            beat slot: hazy cloud, tinted by the instrument that played it
//   smudge()             dark fog patch behind text rows and icons

const cache = new Map();

function rng(seed) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/** Soft round blob: radial gradient from rgba(rgb, a) to transparent. */
function blob(g, x, y, r, rgb, a) {
  const grd = g.createRadialGradient(x, y, 0, x, y, r);
  grd.addColorStop(0, `rgba(${rgb},${a})`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

function memo(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

export function ember(lit, variant = 0) {
  return memo(`ember${lit}${variant}`, () => {
    const S = 96;
    const [c, g] = canvas(S, S);
    const rand = rng(11 + variant * 7);
    const cx = S / 2;
    const cy = S / 2;
    if (lit) {
      blob(g, cx, cy, 46, '217,163,91', 0.28); // wide halo
      // lumpy glow body: overlapping warm blobs around the centre
      for (let i = 0; i < 9; i++) {
        const a = rand() * Math.PI * 2;
        const d = 5 + rand() * 10;
        blob(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 15 + rand() * 13, '232,176,104', 0.4 + rand() * 0.2);
      }
      blob(g, cx + (rand() - 0.5) * 4, cy + (rand() - 0.5) * 4, 20, '255,226,170', 0.95); // hot core
      blob(g, cx, cy, 10, '255,246,222', 1);
      for (let i = 0; i < 5; i++) { // sparks drifting off it
        const a = rand() * Math.PI * 2;
        const d = 26 + rand() * 16;
        blob(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2 + rand() * 2.5, '255,220,160', 0.8);
      }
    } else {
      // cold ash: a faint gray smoke ring, a dim ember left in the middle
      for (let i = 0; i < 7; i++) {
        const a = rand() * Math.PI * 2;
        const d = 6 + rand() * 10;
        blob(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 12 + rand() * 10, '120,114,102', 0.16);
      }
      blob(g, cx, cy, 8, '150,120,92', 0.45);
    }
    return `url(${c.toDataURL()})`;
  });
}

export function puff(rgb = '138,132,120', lit = false) {
  return memo(`puff${rgb}${lit}`, () => {
    const S = 128;
    const [c, g] = canvas(S, S);
    const rand = rng(rgb.length * 13 + (lit ? 5 : 1));
    const cx = S / 2;
    const cy = S / 2;
    for (let i = 0; i < 14; i++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * 22;
      blob(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 16 + rand() * 18, rgb, lit ? 0.22 + rand() * 0.18 : 0.08 + rand() * 0.08);
    }
    if (lit) {
      blob(g, cx, cy, 30, rgb, 0.55);
      blob(g, cx, cy, 14, '255,240,214', 0.5);
    }
    for (let i = 0; i < (lit ? 10 : 5); i++) { // dust specks
      const a = rand() * Math.PI * 2;
      const d = 20 + rand() * 36;
      blob(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + rand() * 2, lit ? '255,226,180' : '190,182,166', lit ? 0.7 : 0.35);
    }
    return `url(${c.toDataURL()})`;
  });
}

export function smudge() {
  return memo('smudge', () => {
    const W = 256;
    const H = 64;
    const [c, g] = canvas(W, H);
    const rand = rng(3);
    for (let i = 0; i < 34; i++) {
      const x = 34 + rand() * (W - 68);
      blob(g, x, H / 2 + (rand() - 0.5) * 10, 20 + rand() * 12, '20,19,15', 0.1 + rand() * 0.06);
    }
    return `url(${c.toDataURL()})`;
  });
}

/** Cooldown cover: a bank of gray fog, solid on the right, its left edge frayed into wisps. */
export function fogBank() {
  return memo('fogBank', () => {
    const W = 384;
    const H = 64;
    const [c, g] = canvas(W, H);
    const rand = rng(17);
    for (let i = 0; i < 70; i++) {
      blob(g, rand() * W, H / 2 + (rand() - 0.5) * 24, 18 + rand() * 18, '38,35,30', 0.4 + rand() * 0.2);
    }
    for (let i = 0; i < 26; i++) { // paler wisps on top
      blob(g, rand() * W, H / 2 + (rand() - 0.5) * 28, 10 + rand() * 14, '96,90,80', 0.06 + rand() * 0.06);
    }
    // fade the leading (left) edge and the top / bottom so it reads as fog, not a box
    g.globalCompositeOperation = 'destination-in';
    const gx = g.createLinearGradient(0, 0, W, 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)');
    gx.addColorStop(0.28, 'rgba(0,0,0,1)');
    gx.addColorStop(0.9, 'rgba(0,0,0,1)');
    gx.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gx;
    g.fillRect(0, 0, W, H);
    const gy = g.createLinearGradient(0, 0, 0, H);
    gy.addColorStop(0, 'rgba(0,0,0,0)');
    gy.addColorStop(0.3, 'rgba(0,0,0,1)');
    gy.addColorStop(0.7, 'rgba(0,0,0,1)');
    gy.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gy;
    g.fillRect(0, 0, W, H);
    return `url(${c.toDataURL()})`;
  });
}

/** "r,g,b" of a 0xRRGGBB colour, mixed toward the fog gray (the world has little colour). */
export function hazeRgb(hex, mix = 0.62) {
  const f = [0x8a, 0x84, 0x78];
  const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  return c.map((v, i) => Math.round(v * mix + f[i] * (1 - mix))).join(',');
}

/** Fade a sprite to nothing toward its edges (an ellipse), so no blob is cut by the canvas border. */
function feather(g, W, H, inner = 0.45) {
  g.save();
  g.globalCompositeOperation = 'destination-in';
  g.translate(W / 2, H / 2);
  g.scale(W / 2, H / 2); // unit circle = the canvas ellipse
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  grd.addColorStop(0, 'rgba(0,0,0,1)');
  grd.addColorStop(inner, 'rgba(0,0,0,1)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

/** Upgrade card body: a tall patch of dark fog, edges frayed into wisps (no hard box). */
export function cardFog() {
  return memo('cardFog', () => {
    const W = 192;
    const H = 288;
    const [c, g] = canvas(W, H);
    const rand = rng(29);
    for (let i = 0; i < 90; i++) {
      const x = 30 + rand() * (W - 60);
      const y = 30 + rand() * (H - 60);
      blob(g, x, y, 26 + rand() * 30, '24,22,18', 0.22 + rand() * 0.18);
    }
    for (let i = 0; i < 30; i++) { // pale drifting wisps
      blob(g, rand() * W, rand() * H, 10 + rand() * 22, '110,103,92', 0.04 + rand() * 0.05);
    }
    feather(g, W, H, 0.5);
    return `url(${c.toDataURL()})`;
  });
}

/** Light from behind a card: a warm core that spills out as haze. rgb = "r,g,b". */
export function backGlow(rgb = '217,163,91') {
  return memo(`backGlow${rgb}`, () => {
    const W = 256;
    const H = 320;
    const [c, g] = canvas(W, H);
    const rand = rng(41);
    blob(g, W / 2, H / 2, 125, rgb, 0.35);
    blob(g, W / 2, H / 2, 70, rgb, 0.45);
    for (let i = 0; i < 14; i++) {
      blob(g, W / 2 + (rand() - 0.5) * 140, H / 2 + (rand() - 0.5) * 200, 20 + rand() * 30, rgb, 0.08 + rand() * 0.08);
    }
    feather(g, W, H, 0.3);
    return `url(${c.toDataURL()})`;
  });
}

/**
 * A thing rubbed out of the dust in charcoal (the controls pages): fog inside the outline, the outline
 * itself drawn over and over with a loose hand. path = SVG path data in w x h units.
 */
export function charcoal(name, path, w, h) {
  return memo(`charcoal${name}`, () => {
    const K = 2; // sharp enough on a 1080p screen
    const [c, g] = canvas(w * K, h * K);
    g.scale(K, K);
    const rand = rng(name.length * 17 + 5);
    const p = new Path2D(path);
    for (let i = 0; i < 60; i++) { // the dark it sits in, thinned out before the canvas ends
      const x = w * (0.12 + rand() * 0.76);
      const y = h * (0.15 + rand() * 0.7);
      blob(g, x, y, Math.min(40 + rand() * 50, x, w - x, y, h - y), '20,19,15', 0.16);
    }
    g.save();
    g.clip(p);
    g.fillStyle = 'rgba(46,43,37,0.72)';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) blob(g, rand() * w, rand() * h, 16 + rand() * 46, rand() < 0.55 ? '24,22,18' : '122,115,102', 0.06 + rand() * 0.08);
    blob(g, w / 2, 0, w * 0.5, '217,163,91', 0.1); // a little lamp light from above
    g.lineCap = 'round';
    for (let i = 0; i < 150; i++) { // charcoal grain
      const x = rand() * w;
      const y = rand() * h;
      g.strokeStyle = `rgba(${rand() < 0.5 ? '160,152,136' : '16,15,12'},${0.04 + rand() * 0.07})`;
      g.lineWidth = 0.5 + rand() * 1.2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 14 + rand() * 26, y - 5 - rand() * 9);
      g.stroke();
    }
    g.restore();
    g.lineJoin = 'round';
    for (let i = 0; i < 9; i++) { // the loose outline
      g.save();
      g.translate((rand() - 0.5) * 3.2, (rand() - 0.5) * 3.2);
      g.strokeStyle = `rgba(176,168,150,${0.07 + rand() * 0.13})`;
      g.lineWidth = 0.6 + rand() * 2.2;
      g.setLineDash([30 + rand() * 90, 4 + rand() * 18]);
      g.lineDashOffset = rand() * 120;
      g.stroke(p);
      g.restore();
    }
    for (let i = 0; i < 260; i++) { // dust
      g.fillStyle = `rgba(200,190,170,${0.05 + rand() * 0.14})`;
      g.fillRect(rand() * w, rand() * h, 0.6 + rand(), 0.6 + rand());
    }
    return `url(${c.toDataURL()})`;
  });
}

/** Title backdrop (covers the game world): dark ash, banks of fog, one warm lamp glow in the haze. */
export function titleBack() {
  return memo('titleBack', () => {
    const W = 640;
    const H = 360;
    const [c, g] = canvas(W, H);
    const rand = rng(61);
    g.fillStyle = '#14130f';
    g.fillRect(0, 0, W, H);
    blob(g, W / 2, H * 0.44, 300, '58,47,33', 0.75); // lamp-lit haze behind the logo
    blob(g, W / 2, H * 0.44, 140, '120,92,58', 0.35);
    for (let i = 0; i < 120; i++) { // fog banks, thicker near the ground
      const y = H * (0.35 + rand() * 0.7);
      blob(g, rand() * W, y, 40 + rand() * 70, rand() < 0.7 ? '74,70,62' : '110,103,92', 0.05 + rand() * 0.07);
    }
    for (let i = 0; i < 16; i++) { // dim silhouettes of a dead skyline, sunk in the fog
      const w = 20 + rand() * 46;
      const h = 30 + rand() * 90;
      const x = rand() * W;
      g.fillStyle = `rgba(28,26,22,${0.25 + rand() * 0.25})`;
      g.fillRect(x, H * 0.72 - h, w, h + H * 0.3);
    }
    for (let i = 0; i < 60; i++) { // fog drifting over the skyline
      blob(g, rand() * W, H * (0.6 + rand() * 0.35), 30 + rand() * 60, '74,70,62', 0.08 + rand() * 0.08);
    }
    for (let i = 0; i < 260; i++) { // dust specks
      g.fillStyle = `rgba(200,190,170,${0.04 + rand() * 0.12})`;
      g.fillRect(rand() * W, rand() * H, 1, 1);
    }
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62); // vignette
    v.addColorStop(0, 'rgba(20,19,15,0)');
    v.addColorStop(1, 'rgba(20,19,15,0.9)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    return `url(${c.toDataURL('image/jpeg', 0.9)})`;
  });
}

/** Pause card: a wide patch of dark fog with dry-brush specks fraying its rim (like the minimap). */
export function menuFog() {
  return memo('menuFog', () => {
    const W = 480;
    const H = 400;
    const [c, g] = canvas(W, H);
    const rand = rng(53);
    for (let i = 0; i < 140; i++) {
      blob(g, 50 + rand() * (W - 100), 50 + rand() * (H - 100), 36 + rand() * 40, '20,19,15', 0.2 + rand() * 0.16);
    }
    for (let i = 0; i < 40; i++) { // pale wisps drifting through it
      blob(g, rand() * W, rand() * H, 14 + rand() * 30, '120,113,100', 0.03 + rand() * 0.05);
    }
    feather(g, W, H, 0.55);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 700; i++) { // dry-brush specks around the rim
      const a = rand() * Math.PI * 2;
      const d = 0.72 + rand() * 0.26;
      const x = W / 2 + Math.cos(a) * d * W / 2;
      const y = H / 2 + Math.sin(a) * d * H / 2;
      g.fillStyle = `rgba(${rand() < 0.5 ? '30,28,24' : '150,142,128'},${0.08 + rand() * 0.22})`;
      g.fillRect(x, y, 1 + rand() * 2.5, 1 + rand() * 2);
    }
    return `url(${c.toDataURL()})`;
  });
}
