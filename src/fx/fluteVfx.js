import { INSTRUMENT_INFO } from '../config.js';

// Flute specials VFX, same approach as guitarVfx.js / drumVfx.js: built only from the normal-attack
// prototype kit (vfx.kit): brush shards with ink twins, flash then hold then cut, flute blue + white core.
// Flute reads light and airy: long thin streaks that ride the wind; a hit bursts into wind (no ice: user, 2026-12-17).
// Every lasting state shows the whole time it lasts (slowed, ghosted, range buff): user feedback.

const BLUE = INSTRUMENT_INFO.flute.color;
const WHITE = 0xffffff;
const INK = 0x0b0910;
const PALE = 0xcfefff; // mist only (never ice): never white on white
const DOT = 1;
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

export function createFluteVfx(kit) {
  const { shard, impact, embers, ringBurst, soundWaves, soundArcs, blownDust, scars, glow, ink } = kit;
  const n = (base, k) => Math.max(1, Math.round(base * (kit.calm() ? 0.5 : 1) * (0.6 + 0.4 * k)));
  const dirOf = (a, b) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    return { dir: { x: dx / d, z: dz / d }, d };
  };
  /** A thin wind streak: blue (or white) shard with its ink twin, long and fast. */
  const streak = (p, v, k, white = false, life = rnd(0.2, 0.3)) =>
    shard(white ? WHITE : BLUE, p, v, { life, drag: 6, w: white ? 0.035 : 0.05 + 0.02 * k, len: rnd(0.5, 0.9), stretch: 0.08 });
  /** A glowing dot with an ink shell and a white core (notes, slow marks). */
  const bead = (p, k, size = 0.26, a = 1, color = BLUE) => {
    ink.emit({ p, life: 0.18, w: size * 1.45, shape: DOT, color: INK, alpha: 0.55 * a });
    glow.emit({ p, life: 0.18, w: size + 0.05 * k, shape: DOT, color, alpha: a });
    glow.emit({ p, life: 0.18, w: size * 0.4, shape: DOT, color: WHITE, alpha: 0.9 * a });
  };

  /** The flute's hit: a burst of wind. A white flash as heavy as the drum's, long blue/white streaks
   *  flung out (along `dir` when given, else all round) and a blue wind scar on the floor. */
  function windBurst(pos, dir, k, power = 1) {
    const p = { x: pos.x, y: 0.7, z: pos.z };
    glow.emit({ p, life: 0.1, w: 1.3 * power, shape: DOT, color: WHITE, alpha: 0.95 });
    impact(pos, BLUE, (0.7 + 0.35 * k) * power);
    const base = dir ? Math.atan2(dir.z, dir.x) : 0;
    for (let i = 0, c = n(8 * power, k); i < c; i++) {
      const a = dir ? base + rnd(-0.8, 0.8) : rnd(0, TAU);
      const s = rnd(8, 12) * (0.8 + 0.3 * power);
      streak({ x: p.x, y: rnd(0.4, 1.1), z: p.z }, { x: Math.cos(a) * s, y: rnd(0, 1.5), z: Math.sin(a) * s }, k, i % 3 === 0);
    }
    const m = dir ?? { x: Math.cos(base + 1), z: Math.sin(base + 1) };
    scars.stroke(pos, m, BLUE, 0.7 * power);
  }

  return {
    windBurst,
    /** Every flute special starts with this: a light blue sound ring and wind peeling off the kid. */
    castIn(at, k) {
      soundWaves(at, BLUE, 1.4, 1, { life: 0.3, opacity: 0.6 + 0.3 * k });
      blownDust(at, 0.8, n(6, k), BLUE, { swirl: 1.5 });
    },

    // ---------------- Gale Dash ----------------
    galeStart(at, dir, k) {
      soundArcs(at, { x: -dir.x, z: -dir.z }, 1.6, BLUE, Math.PI / 3, 2);
      blownDust(at, 1, n(8, k), BLUE, { arcDir: { x: -dir.x, z: -dir.z }, arcHalf: 0.8 });
    },
    /** Every step of the dash: three lanes of wind streaks along the ground covered (from -> to). */
    galeTrail(from, to, dir, k) {
      const { d } = dirOf(from, to);
      const side = { x: dir.z, z: -dir.x };
      for (const s of [-0.5, -0.25, 0, 0.25, 0.5]) { // wide ribbon of wind
        const t = Math.random();
        const p = { x: from.x + (to.x - from.x) * t + side.x * s, y: 0.6 + s * 0.6, z: from.z + (to.z - from.z) * t + side.z * s };
        shard(s === 0 ? WHITE : BLUE, p, { x: dir.x * (4 + d * 10), y: 0, z: dir.z * (4 + d * 10) },
          { life: rnd(0.25, 0.35), drag: 5, w: s === 0 ? 0.08 : 0.11 + 0.03 * k, len: rnd(0.9, 1.3), stretch: 0.1 });
      }
    },
    /** An enemy run through: flash, and streaks thrown the way the dash goes (it is knocked back). */
    galeHit(pos, dir, k) {
      windBurst(pos, dir, k, 1.3);
      for (let i = 0, c = n(3, k); i < c; i++) {
        const a = Math.atan2(dir.z, dir.x) + rnd(-0.5, 0.5);
        streak({ x: pos.x, y: rnd(0.4, 1), z: pos.z }, { x: Math.cos(a) * rnd(7, 11), y: rnd(0, 2), z: Math.sin(a) * rnd(7, 11) }, k, i % 2 === 0);
      }
    },
    /** Dash done: the whole path is left as one brush stroke of wind, and the air bursts at the end. */
    galeEnd(from, at, dir, k) {
      const { d } = dirOf(from, at);
      if (d > 0.5) kit.line(from, dir, d, 1 + 0.3 * k, BLUE);
      for (let i = 1; i <= 3; i++) { // wind arcs along the path
        const p = { x: from.x + (dir.x * d * i) / 4, z: from.z + (dir.z * d * i) / 4 };
        soundArcs(p, dir, 1.2, BLUE, Math.PI / 4, 1);
      }
      windBurst(at, dir, k, 1);
      blownDust(at, 1.2, n(8, k), BLUE, { arcDir: dir, arcHalf: 0.9 });
    },

    // ---------------- Frost Note ----------------
    /** A cold gust rolls out in a ring: streaks fan outward, blue wind scars on the floor. */
    frost(at, radius, k) {
      impact(at, BLUE, 0.9 + 0.4 * k);
      soundWaves(at, BLUE, radius, 2, { gap: 0.08, opacity: 0.85 + 0.15 * k });
      ringBurst(at, radius * 0.5, BLUE);
      for (let i = 0, c = n(12, k); i < c; i++) {
        const a = (i / c) * TAU + rnd(-0.2, 0.2);
        const r = radius * rnd(0.5, 0.95);
        const p = { x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r };
        scars.stroke(p, { x: Math.cos(a), z: Math.sin(a) }, BLUE, rnd(0.4, 0.7));
        const sw = (a + 0.6); // swept: the gust curls as it spreads, not straight needles
        shard(i % 3 ? BLUE : WHITE, { x: at.x + Math.cos(a) * 0.4, y: rnd(0.3, 0.9), z: at.z + Math.sin(a) * 0.4 },
          { x: Math.cos(sw) * r * 6, y: 0, z: Math.sin(sw) * r * 6 },
          { life: rnd(0.22, 0.3), drag: 6, w: 0.09 + 0.03 * k, len: rnd(0.4, 0.6), stretch: 0.12 });
      }
    },
    frostHit(pos, k) {
      windBurst(pos, null, k, 0.8);
    },
    /** A slowed enemy: a ring of wind beads orbits it for as long as the slow lasts. */
    frostMark(e, k) {
      let t = rnd(0, TAU);
      let tick = 0;
      return {
        update(dt, pos, a = 1) {
          t += dt * 2.5;
          if ((tick -= dt) > 0) return;
          tick = 0.08;
          const r = (e.radius ?? 0.4) + 0.2;
          for (let i = 0; i < 3; i++) {
            const ang = t + (i * TAU) / 3;
            bead({ x: pos.x + Math.cos(ang) * r, y: (e.radius ?? 0.4) + 0.3 + Math.sin(t * 2 + i) * 0.2, z: pos.z + Math.sin(ang) * r },
              k, 0.2, a, BLUE);
          }
        },
      };
    },

    // ---------------- Whirlwind ----------------
    /** The vortex: streaks spiral in toward the eye; called every frame, throttled inside. */
    whirl(at, radius, k) {
      let spin = 0;
      let rim = 0;
      return {
        update(dt) {
          if ((rim -= dt) <= 0) { // the edge of the pull: a brush ring with its ink rim
            rim = 0.5;
            kit.ring(at, radius, BLUE);
            glow.emit({ p: { x: at.x, y: 0.5, z: at.z }, life: 0.5, w: 1.4, shape: DOT, color: BLUE, alpha: 0.4 }); // the eye
            glow.emit({ p: { x: at.x, y: 0.5, z: at.z }, life: 0.3, w: 0.5, shape: DOT, color: WHITE, alpha: 0.7 });
          }
          if ((spin -= dt) > 0) return;
          spin = kit.calm() ? 0.1 : 0.04;
          for (let i = 0; i < 3; i++) {
            const a = rnd(0, TAU);
            const r = radius * rnd(0.6, 1);
            const p = { x: at.x + Math.cos(a) * r, y: rnd(0.3, 0.9), z: at.z + Math.sin(a) * r };
            const tan = { x: -Math.sin(a), z: Math.cos(a) };
            const s = rnd(8, 12);
            shard(i < 2 ? WHITE : BLUE, p, { x: (tan.x * 0.85 - Math.cos(a) * 0.5) * s, y: rnd(0.5, 1.5), z: (tan.z * 0.85 - Math.sin(a) * 0.5) * s },
              { life: rnd(0.3, 0.4), drag: 4, w: i === 0 ? 0.08 : 0.13 + 0.03 * k, len: rnd(0.9, 1.3), stretch: 0.14 });
          }
          if (Math.random() < 0.4) ink.emit({ p: { x: at.x + rnd(-0.4, 0.4), y: rnd(0.3, 1.2), z: at.z + rnd(-0.4, 0.4) },
            v: { x: 0, y: rnd(1, 2), z: 0 }, life: 0.5, drag: 2, w: rnd(0.4, 0.7), shape: DOT, color: 0x3a3028, alpha: 0.22 });
        },
      };
    },
    /** One tick of the pull: a sound ring folding inward. */
    whirlPulse(at, radius, k) {
      soundWaves(at, BLUE, radius * 0.7, 1, { life: 0.3, opacity: 0.5 + 0.3 * k, start: 0.4 });
    },
    whirlHit(pos, k) {
      windBurst(pos, null, k, 0.5);
    },
    /** The vortex lets go: streaks fling outward. */
    whirlEnd(at, radius, k) {
      ringBurst(at, radius * 0.5, BLUE);
      blownDust(at, radius * 0.6, n(10, k), BLUE, { swirl: 2 });
    },

    // ---------------- Piercing Trill ----------------
    /** One long needle of sound: brush line, white-hot core shards laid along it, small rims down its length. */
    trill(o, dir, range, width, k) {
      kit.line(o, dir, range, Math.max(0.9, width * 2.5) * (0.8 + 0.3 * k), BLUE);
      const steps = Math.round(range * 0.9);
      for (let j = 0; j < steps; j++) {
        const t = (j + Math.random() * 0.5) / steps;
        const p = { x: o.x + dir.x * range * t, y: 0.72, z: o.z + dir.z * range * t };
        const v = { x: dir.x * 4, y: 0, z: dir.z * 4 };
        const fade = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3 * 0.7; // the far tail thins out
        const len = (range / steps) * 1.3;
        const delay = t * 0.08;
        // thin ink rim only, then a wide blue body, then the white-hot core: blue must own the fill
        ink.emit({ p, v, life: 0.3, drag: 8, w: 0.36 * fade, len, stretch: 0.02, color: INK, alpha: 0.4, delay: delay + 0.01 });
        glow.emit({ p, v, life: 0.28, drag: 8, w: 0.3 * fade, len, stretch: 0.02, color: BLUE, alpha: 0.95, delay });
        glow.emit({ p, v, life: 0.24, drag: 8, w: (0.09 + 0.03 * k) * fade, len, stretch: 0.02, color: WHITE, alpha: 1, delay });
      }
      soundWaves(o, BLUE, 1.4, 2, { gap: 0.06, opacity: 0.95 }); // the note leaves the kid
      const end = { x: o.x + dir.x * range, z: o.z + dir.z * range };
      glow.emit({ p: { x: end.x, y: 0.72, z: end.z }, life: 0.18, w: 1.6, shape: DOT, color: WHITE, alpha: 0.95, delay: 0.08 }); // tip flare
      impact(end, BLUE, 0.9 + 0.3 * k);
    },
    /** An enemy pierced (a dome shield shatters around it). */
    trillHit(pos, dir, dome, k) {
      windBurst(pos, dir, k, 0.8);
      if (dome) { ringBurst(pos, dome * 0.6, BLUE); soundWaves(pos, BLUE, dome, 1, { life: 0.35 }); }
    },

    // ---------------- Fog Veil ----------------
    /** Mist hangs around the kid while ghosted: pale drifting puffs and a dark rim; called every frame. */
    fog(radius, k) {
      let drift = 0;
      let veil = 0;
      return {
        update(dt, at) {
          if ((veil -= dt) <= 0) { // the edge of the veil: a soft ring the whole time (reviewer: "no mist ring")
            veil = 0.5;
            kit.ring(at, 1.7, BLUE); // brush ring with its ink rim: the edge of the veil
            soundWaves(at, PALE, 1.5, 1, { life: 0.45, opacity: 0.7, start: 0.75 });
          }
          if ((drift -= dt) > 0) return;
          drift = kit.calm() ? 0.25 : 0.12;
          // banners of mist wrapping the kid at ~2x its radius, centre kept clear
          // soft mist puffs drifting round the kid in a band (~1.2-1.8 m), centre kept clear; no blades
          for (let i = 0; i < 3; i++) {
            const a = rnd(0, TAU);
            const r = rnd(1.2, 1.8);
            const p = { x: at.x + Math.cos(a) * r, y: rnd(0.3, 0.9), z: at.z + Math.sin(a) * r };
            const v = { x: -Math.sin(a) * 1.2, y: rnd(0, 0.2), z: Math.cos(a) * 1.2 };
            ink.emit({ p: { x: p.x, y: p.y - 0.05, z: p.z }, v, life: 1, drag: 1, w: rnd(2, 2.6), shape: DOT, color: 0x16242e, alpha: 0.22 });
            glow.emit({ p, v, life: 1, drag: 1, w: rnd(1.7, 2.3), shape: DOT, color: BLUE, alpha: 0.28 + 0.08 * k });
            glow.emit({ p, v, life: 0.8, drag: 1, w: rnd(0.9, 1.2), shape: DOT, color: PALE, alpha: 0.15 }); // dim: never bury the kid
          }
        },
      };
    },
    /** An enemy that lost the kid: a little blue mark over its head. */
    fogLost(pos, h, k) {
      bead({ x: pos.x, y: h, z: pos.z }, k, 0.2, 0.9);
    },
    fogEnd(at, radius, k) {
      blownDust(at, radius * 0.5, n(12, k), PALE, { swirl: 1.5 });
    },

    // ---------------- Pied Melody ----------------
    /** The curved line of notes from the kid to the spot (pts along the curve). */
    piedLine(pts, k) {
      for (let i = 1; i < pts.length; i++) {
        const { dir, d } = dirOf(pts[i - 1], pts[i]);
        const p = { x: pts[i - 1].x, y: 0.8, z: pts[i - 1].z };
        shard(i % 2 ? BLUE : WHITE, p, { x: dir.x * d * 6, y: 0, z: dir.z * d * 6 },
          { life: 0.3, drag: 6, w: 0.05, len: d * 0.9, stretch: 0.03, delay: i * 0.03 });
      }
      pts.forEach((p, i) => { if (i % 2 === 0) bead({ x: p.x, y: 0.8, z: p.z }, k, 0.3); });
      soundWaves(pts[pts.length - 1], BLUE, 1.8, 2, { gap: 0.08, opacity: 0.9 });
      impact(pts[pts.length - 1], BLUE, 0.7 + 0.3 * k);
    },
    /** Notes circling the spot while the melody lasts; the led enemies are drawn along thin streaks. */
    piedNotes(at, k) {
      let t = 0;
      let tick = 0;
      let call = 0;
      let pull = 0;
      return {
        update(dt, led) {
          t += dt * 2;
          if ((call -= dt) <= 0) { // the tune calling: a ring off the spot
            call = 0.6;
            kit.ring(at, 1.3, BLUE); // the lure point on the floor, brush ring with ink rim
            soundWaves(at, BLUE, 2.2, 1, { life: 0.4, opacity: 0.6 + 0.3 * k });
          }
          if ((tick -= dt) > 0) return;
          tick = 0.07;
          for (let i = 0; i < 5; i++) {
            const a = t + (i * TAU) / 5;
            const np = { x: at.x + Math.cos(a) * 1.5, y: 1.6 + Math.sin(t * 3 + i) * 0.25, z: at.z + Math.sin(a) * 1.5 };
            bead(np, k, 1.2); // note head: big, ink shell, white core
            const stem = { x: np.x + 0.3, y: np.y + 0.45, z: np.z };
            shard(BLUE, stem, { x: 0, y: 0.01, z: 0 }, { life: 0.08, drag: 0, w: 0.13, len: 0.9, stretch: 0.9 }); // stem
            shard(BLUE, { x: stem.x + 0.18, y: stem.y + 0.4, z: stem.z }, { x: 0.01, y: -0.005, z: 0 }, // flag
              { life: 0.08, drag: 0, w: 0.11, len: 0.35, stretch: 0.35 });
            glow.emit({ p: np, v: { x: Math.sin(a) * 2, y: 0, z: -Math.cos(a) * 2 }, life: 0.3, drag: 2, // trail behind the note
              w: 0.07, len: 0.35, stretch: 0.05, color: BLUE, alpha: 0.8 });
          }
          if ((pull -= 0.07) <= 0) { // thin pull-lines from each led monster to the spot
            pull = 0.5;
            for (const e of led) {
              if (!e.alive) continue;
              const { dir, d } = dirOf(e.position, at);
              if (d > 0.8) kit.line(e.position, dir, d, 0.35, BLUE);
            }
          }
          for (const e of led) {
            if (!e.alive || Math.random() > 0.5) continue;
            const { dir } = dirOf(e.position, at);
            shard(BLUE, { x: e.position.x, y: (e.radius ?? 0.4) * 2 + 0.4, z: e.position.z }, { x: dir.x * 6, y: 0, z: dir.z * 6 },
              { life: 0.3, drag: 4, w: 0.09, len: 0.6, stretch: 0.08 }); // pulled toward the tune
          }
        },
      };
    },

    // ---------------- Clear Air ----------------
    /** A gust that blows the fog away: wide sound rims, everything flung outward. */
    clear(at, radius, k) {
      impact(at, BLUE, 0.8 + 0.3 * k);
      soundWaves(at, PALE, radius * 1.6, 1, { life: 0.6, opacity: 0.5 + 0.3 * k });
      soundWaves(at, BLUE, radius, 2, { gap: 0.1, opacity: 0.8 + 0.2 * k });
      ringBurst(at, radius * 0.45, BLUE);
      blownDust(at, radius * 0.6, n(22, k), BLUE, { swirl: 0.6 });
      embers({ x: at.x, y: 0.8, z: at.z }, BLUE, n(6, k), 0.8);
    },
    /** While the range buff lasts: a slow blue rim of wind circling the kid at waist height. */
    clearAura(k) {
      let ring = 0;
      let dash = 0;
      let t = 0;
      return {
        update(dt, at) {
          t += dt * 3;
          if ((dash -= dt) <= 0 && !kit.calm()) { // a slow wind-dash ring turning round the kid
            dash = 0.12;
            for (let i = 0; i < 3; i++) {
              const a = t + (i * TAU) / 3;
              shard(BLUE, { x: at.x + Math.cos(a) * 1.6, y: 0.4, z: at.z + Math.sin(a) * 1.6 },
                { x: -Math.sin(a) * 4, y: 0, z: Math.cos(a) * 4 }, { life: 0.25, drag: 3, w: 0.1 + 0.03 * k, len: 0.6, stretch: 0.1 });
            }
          }
          if ((ring -= dt) > 0) return;
          ring = kit.calm() ? 0.6 : 0.4; // a thin double rim round the kid, pulsing, for as long as the buff lasts
          soundWaves(at, BLUE, 1.9, 2, { gap: 0.12, life: 0.45, opacity: 0.9 + 0.1 * k, start: 0.7 });
          glow.emit({ p: { x: at.x + rnd(-0.6, 0.6), y: 0.3, z: at.z + rnd(-0.6, 0.6) }, v: { x: 0, y: rnd(1.5, 2.5), z: 0 },
            life: 0.5, drag: 1, w: 0.07, len: 0.3, stretch: 0.06, color: BLUE, alpha: 0.9 }); // wind rising off the kid
        },
      };
    },
  };
}
