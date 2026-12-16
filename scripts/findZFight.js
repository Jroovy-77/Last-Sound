// Dev tool: list coplanar overlapping faces (z-fighting) in each stage map.
// Run: node scripts/findZFight.js   (prints the worst offenders per stage)
import { STAGES, BOSS_MAP } from '../src/world/maps/index.js';
import { generateMap } from '../src/world/mapGen.js';

const EPS = 0.0008; // faces closer than 0.8 mm count as coplanar
const MIN = 0.004;  // overlap must be larger than 4 mm in both face axes

function aabb(p) {
  if (p.k !== 'box' || p.rx || p.rz) return null;
  const q = Math.round(p.ry / (Math.PI / 2));
  if (Math.abs(p.ry - q * Math.PI / 2) > 1e-4) return null;
  const [w, d] = q % 2 ? [p.d, p.w] : [p.w, p.d];
  return { p, x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y, y1: p.y + p.h, z0: p.z - d / 2, z1: p.z + d / 2 };
}
const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

{
  for (const stage of [...STAGES, BOSS_MAP]) {
    const map = generateMap(stage);
    const boxes = map.parts.map(aabb).filter(Boolean).sort((a, b) => a.x0 - b.x0);
    const hits = new Map();
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i];
      for (let j = i + 1; j < boxes.length && boxes[j].x0 <= a.x1 + EPS; j++) {
        const b = boxes[j];
        const ox = ov(a.x0, a.x1, b.x0, b.x1), oy = ov(a.y0, a.y1, b.y0, b.y1), oz = ov(a.z0, a.z1, b.z0, b.z1);
        const faces = [];
        if (ox > MIN && oz > MIN && Math.abs(a.y1 - b.y1) < EPS) faces.push('top');
        // Only faces the iso camera can see: top, +x, +z (-x/-z/bottom are back faces).
        if (oy > MIN && oz > MIN && Math.abs(a.x1 - b.x1) < EPS) faces.push('+x');
        if (ox > MIN && oy > MIN && Math.abs(a.z1 - b.z1) < EPS) faces.push('+z');
        for (const f of faces) {
          if (a.p.c === b.p.c) continue; // same color: fighting is invisible
          const dim = (q) => `${q.c.toString(16)}[${q.w.toFixed(2)}x${q.h.toFixed(2)}x${q.d.toFixed(2)} y${q.y.toFixed(2)}]`;
          const key = `${f} ${dim(a.p)} / ${dim(b.p)}`.replace(/\[[^\]]*\]/g, (m) => m.replace(/\d+\.\d+/g, (v) => (+v).toFixed(1)));
          const e = hits.get(key) || { n: 0, at: [a.p.x.toFixed(1), a.p.y.toFixed(2), a.p.z.toFixed(1)] };
          e.n++; hits.set(key, e);
        }
      }
    }
    const list = [...hits].sort((x, y) => y[1].n - x[1].n).slice(0, 25);
    process.stdout.write("\n" + `\n== ${stage.id ?? stage.name}: ${[...hits.values()].reduce((s, e) => s + e.n, 0)} hits`);
    for (const [k, e] of list) process.stdout.write("\n" + [String(e.n).padStart(5), k, "at", e.at.join(",")].join(" "));
  }
}
