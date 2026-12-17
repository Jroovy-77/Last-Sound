import * as THREE from 'three';
import { ENEMIES, INSTRUMENT_INFO } from '../config.js';

// Floating damage numbers on every 'hit', pinned to where the hit landed, in 2 tiers you read without reading
// the digits (keepDetail 3.3):
//   plain hit     small smoke-white
//   combo (crit)  big, the instrument's colour, outlined, hard punch-in, "!" (bigger again for a band combo)
// The first hits after a card pick carry ▲ so the upgrade reads as the reason the number grew.
// Fast hits on one enemy (beams, sweeps) merge into one number that counts up instead of a pile of digits.

const LIFE = 0.8;
const CRIT_LIFE = 1.1;
const MAX = 60;
const MERGE = 0.3; // s: a new hit on the same enemy within this joins the number already up
const FRESH = { hits: 3, time: 4 }; // ▲ on this many hits, this long after a card pick
const v = new THREE.Vector3();
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

/** Tier of a hit: 'crit' (from a combo skill) or 'plain'. */
export function tierOf({ combo }) {
  return combo ? 'crit' : 'plain';
}

/** Digits shown: whole numbers, at least 1 (config damage is already in shown units: a basic hit is 10). */
export const shownDamage = (d) => Math.max(1, Math.round(d));

export function createDamageNumbers(root, events) {
  const layer = document.createElement('div');
  layer.id = 'hud-dmg';
  root.prepend(layer);
  const live = []; // { el, x, y, z, age, dx, life, punch, enemy, tier, total, fresh }
  const free = [];
  let fresh = { hits: 0, until: -1 };
  let clock = 0;

  events.on('cardPick', () => { fresh = { hits: FRESH.hits, until: clock + FRESH.time }; });

  function paint(d) {
    const big = d.tier === 'crit';
    d.el.textContent = `${d.fresh ? '▲' : ''}${shownDamage(d.total)}${big ? '!' : ''}`;
    const base = big ? 1.7 + d.total * 0.01 : 1.25 + d.total * 0.02; // damage is in x10 units (a basic hit = 10)
    d.el.style.fontSize = `${Math.min(big ? 2.9 : 1.9, base * (d.band ? 1.2 : 1)).toFixed(2)}em`;
  }

  events.on('hit', ({ enemy, damage, instrument, combo, band }) => {
    if (!damage || !enemy?.position) return;
    const tier = tierOf({ combo });
    const near = live.find((d) => d.enemy === enemy && d.tier === tier && d.age < MERGE);
    if (near) {
      near.total += damage;
      near.age = 0; // punch again: the number climbs
      paint(near);
      return;
    }
    if (live.length >= MAX) { const old = live.shift(); old.el.remove(); free.push(old.el); }
    const el = free.pop() || document.createElement('div');
    const isFresh = fresh.hits > 0 && clock < fresh.until;
    if (isFresh) fresh.hits--;
    el.className = `dmg ${tier}${damage >= 50 && tier === 'plain' ? ' big' : ''}${isFresh ? ' fresh' : ''}${band ? ' band' : ''}`;
    el.style.setProperty('--c', tier === 'crit' ? css(INSTRUMENT_INFO[instrument]?.color ?? 0xd9a35b) : '');
    layer.appendChild(el);
    const d = {
      el,
      x: enemy.position.x,
      y: (ENEMIES[enemy.kind]?.modelHeight ?? 1) + 0.2,
      z: enemy.position.z,
      age: 0,
      dx: (Math.random() - 0.5) * 30,
      life: tier === 'crit' ? CRIT_LIFE : LIFE,
      punch: tier === 'crit' ? 2.1 : 1.4,
      enemy,
      tier,
      band: !!band,
      total: damage,
      fresh: isFresh,
    };
    paint(d);
    live.push(d);
  });

  /** Per rendered frame, after the camera moved. */
  function update(camera, dt) {
    clock += dt;
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = live.length - 1; i >= 0; i--) {
      const d = live[i];
      d.age += dt;
      if (d.age >= d.life) {
        d.el.remove();
        free.push(d.el);
        live.splice(i, 1);
        continue;
      }
      const k = d.age / d.life;
      v.set(d.x, d.y, d.z).project(camera);
      const sx = (v.x + 1) * 0.5 * w + d.dx * k;
      const sy = (1 - v.y) * 0.5 * h - (d.tier === 'crit' ? 70 : 50) * Math.sqrt(k);
      const s = k < 0.12 ? d.punch - (k / 0.12) * (d.punch - 1) : 1; // punch in
      d.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%) scale(${s.toFixed(2)})`;
      d.el.style.opacity = k > 0.6 ? ((1 - k) / 0.4).toFixed(2) : '1';
    }
  }

  function clear() {
    for (const d of live) { d.el.remove(); free.push(d.el); }
    live.length = 0;
  }

  return { update, clear };
}
