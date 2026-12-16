import * as THREE from 'three';
import {
  NORMAL_ATTACKS, COMBOS, ATTACK_INTERVAL, BAND_BONUS, SKILL_LEVELS, CHORD_KEYS, INSTRUMENTS,
  INSTRUMENT_INFO, TARGETING,
} from '../config.js';
import { pickTarget } from './targeting.js';
import { resolveShape, scaleSpec, specReach, spreadDirs, hitsRing } from './attacks.js';
import { applyHit } from './damage.js';
import { createSkillState } from './skills.js';
import { createComboTracker } from './comboTracker.js';

const HOMING_TURN = 8; // rad/s

/**
 * Arrow beats → normal attacks; 3 beats in a row → combo skills. Also projectiles + Q/E switching.
 * Emits: 'beat' {chord, instrument}, 'attack' {chord, instrument, dir},
 *        'cast' {id, instrument, level, band, dir}, 'castRepeat' {id, instrument, level} (Lv5 2nd cast),
 *        'fizzle' {id, reason}, 'attack'.kind = 'press' | 'queued' | 'held',
 *        (dir = {x,z} the attack went, or null for self-only moves like shield)
 *        'hit' {enemy, damage, instrument, stun}, 'kill' {enemy, attackId}, 'switch' {instrument}
 */
export function createCombat({ player, enemies, vfx, events, unlockAll = false }) {
  const skills = createSkillState({ unlocked: unlockAll ? Object.keys(COMBOS) : [] });
  const tracker = createComboTracker();
  const instruments = { owned: unlockAll ? [...INSTRUMENTS] : ['guitar'], current: 'guitar' };
  const projectiles = [];
  const pending = []; // Lv5 second casts
  let time = 0;
  let attackTimer = 0; // shared by all arrows
  let queued = null; // one buffered beat pressed during the attack interval
  let heldCode = null; // last pressed arrow still held → repeat
  let attackSeq = 0; // one id per fire(): audio counts kills per attack (multi-kill)

  const colorOf = (inst) => INSTRUMENT_INFO[inst].color;
  const facingDir = () => ({ x: Math.sin(player.state.facing), z: Math.cos(player.state.facing) });

  function dirTo(target) {
    const dx = target.position.x - player.position.x;
    const dz = target.position.z - player.position.z;
    const d = Math.hypot(dx, dz);
    return d < 1e-4 ? facingDir() : { x: dx / d, z: dz / d };
  }

  function hit(enemy, spec, origin, instrument, attackId) {
    const r = applyHit(enemy, spec, origin);
    if (!r) return;
    vfx.spark(enemy.position, colorOf(instrument));
    events.emit('hit', { enemy, damage: r.damage, instrument, stun: !!spec.stun });
    if (r.killed) events.emit('kill', { enemy, attackId });
  }

  /** N distinct living enemies nearest to the kid within range. */
  function nearestN(n, range) {
    const o = player.position;
    return enemies.list
      .filter((e) => e.alive && Math.hypot(e.position.x - o.x, e.position.z - o.z) <= range + e.radius)
      .sort((a, b) => a.position.distanceToSquared(o) - b.position.distanceToSquared(o))
      .slice(0, n);
  }

  /** Run one attack row. Always fires (the player pressed a key); aims at a target if one is in reach. */
  function fire(spec, mode, instrument, { big = false } = {}) {
    const origin = player.position;
    const attackId = ++attackSeq;
    const color = colorOf(instrument);

    if (spec.shape === 'shield') {
      player.addShield(spec, color);
      vfx.ring(origin, 1.6, color);
      return null;
    }
    if (spec.shape === 'ringAt') {
      const targets = nearestN(spec.count, spec.range);
      for (const t of targets) {
        const at = { x: t.position.x, z: t.position.z };
        for (const e of hitsRing(enemies.list, at, spec.radius)) hit(e, spec, at, instrument, attackId);
        vfx.ring(at, spec.radius, color);
      }
      if (!targets.length) vfx.ring(origin, spec.radius, color);
      return targets[0] ? dirTo(targets[0]) : null;
    }

    const reach = specReach(spec);
    let target = null;
    if (mode !== 'self') {
      const search = mode === 'densest' ? Math.max(reach, TARGETING.densestSearchRange) : reach;
      target = pickTarget(mode, enemies.list, origin, search, TARGETING.clusterRadius);
    }
    const dir = target ? dirTo(target) : facingDir();

    if (spec.shape === 'projectile') {
      const homingTargets = spec.homing && spec.count > 1 ? nearestN(spec.count, spec.range) : [];
      spreadDirs(dir, spec.count, spec.spread).forEach((d, i) => {
        const homingTarget = spec.homing
          ? (homingTargets.length ? homingTargets[i % homingTargets.length] : target)
          : null;
        projectiles.push({
          mesh: vfx.projectileMesh(color, spec.radius),
          pos: new THREE.Vector3(origin.x, 0.7, origin.z),
          dir: { ...d },
          spec,
          instrument,
          attackId,
          travelled: 0,
          target: homingTarget,
          hitSet: new Set(),
        });
      });
      return dir;
    }

    for (const e of resolveShape(spec, enemies.list, origin, dir)) hit(e, spec, origin, instrument, attackId);
    if (spec.shape === 'line') {
      for (const d of spreadDirs(dir, spec.count, spec.spread)) vfx.line(origin, d, spec.range, spec.width, color);
    } else if (spec.shape === 'cone') vfx.cone(origin, dir, spec.range, spec.angle, color);
    else if (spec.shape === 'ring') vfx.ring(origin, spec.radius, color);
    if (big) vfx.ring(origin, reach * 1.3, color); // band bonus: wider color wave
    return dir;
  }

  /** kind: 'press' (a new arrow press), 'queued' (pressed during the interval) or 'held' (repeat). */
  function normalAttack(chord, kind = 'press') {
    const instrument = instruments.current;
    const row = NORMAL_ATTACKS[chord];
    const dir = fire(row[instrument], row.target, instrument);
    attackTimer = ATTACK_INTERVAL;
    events.emit('attack', { chord, instrument, dir, kind });
  }

  function fireCombo(id, level, instrument, band) {
    const c = COMBOS[id];
    let spec = scaleSpec(c[instrument], level);
    if (band && spec.damage) spec = { ...spec, damage: spec.damage * BAND_BONUS };
    return fire(spec, c.target, instrument, { big: band });
  }

  /** A new arrow press: it is a beat for combos, and a normal attack unless it completes a combo. */
  function beat(chord) {
    const instrument = instruments.current;
    events.emit('beat', { chord, instrument });
    const match = tracker.push(chord, instrument, time);
    if (match) {
      const r = skills.tryCast(match.id);
      if (r.ok) {
        tracker.consume();
        const dir = fireCombo(match.id, r.level, instrument, match.band);
        for (let i = 1; i < r.casts; i++) {
          pending.push({ t: SKILL_LEVELS.doubleCastDelay * i, id: match.id, level: r.level, instrument, band: match.band });
        }
        attackTimer = ATTACK_INTERVAL;
        queued = null;
        events.emit('cast', { id: match.id, instrument, level: r.level, band: match.band, dir });
        return;
      }
      events.emit('fizzle', { id: match.id, reason: r.reason }); // locked/cooldown → plain attack
    }
    if (attackTimer <= 0) normalAttack(chord);
    else queued = chord;
  }

  function switchInstrument(step) {
    const { owned } = instruments;
    if (owned.length < 2) return;
    const i = owned.indexOf(instruments.current);
    instruments.current = owned[(i + step + owned.length) % owned.length];
    events.emit('switch', { instrument: instruments.current });
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (p.target && p.target.alive) {
        const want = Math.atan2(p.target.position.x - p.pos.x, p.target.position.z - p.pos.z);
        const cur = Math.atan2(p.dir.x, p.dir.z);
        let diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
        diff = Math.max(-HOMING_TURN * dt, Math.min(HOMING_TURN * dt, diff));
        p.dir = { x: Math.sin(cur + diff), z: Math.cos(cur + diff) };
      }
      const step = p.spec.speed * dt;
      p.pos.x += p.dir.x * step;
      p.pos.z += p.dir.z * step;
      p.travelled += step;
      p.mesh.position.copy(p.pos);

      let done = p.travelled >= p.spec.range;
      for (const e of enemies.list) {
        if (done) break;
        if (!e.alive || p.hitSet.has(e)) continue;
        if (Math.hypot(e.position.x - p.pos.x, e.position.z - p.pos.z) <= p.spec.radius + e.radius) {
          p.hitSet.add(e);
          hit(e, p.spec, p.pos, p.instrument, p.attackId);
          if (!p.spec.pierce) done = true;
        }
      }
      if (done) {
        vfx.removeMesh(p.mesh);
        projectiles.splice(i, 1);
      }
    }
  }

  function update(dt, input) {
    time += dt;
    skills.tick(dt);
    attackTimer = Math.max(0, attackTimer - dt);
    if (input.wasPressed('KeyQ')) switchInstrument(-1);
    if (input.wasPressed('KeyE')) switchInstrument(1);

    for (const [code, chord] of Object.entries(CHORD_KEYS)) {
      if (input.wasPressed(code)) {
        heldCode = code;
        beat(chord);
      }
    }
    if (heldCode && !input.isDown(heldCode)) heldCode = null;

    if (attackTimer <= 0) {
      if (queued) {
        const c = queued;
        queued = null;
        normalAttack(c, 'queued');
      } else if (heldCode) {
        normalAttack(CHORD_KEYS[heldCode], 'held'); // hold = repeat (repeats are not combo beats)
      }
    }

    for (let i = pending.length - 1; i >= 0; i--) {
      pending[i].t -= dt;
      if (pending[i].t <= 0) {
        const p = pending.splice(i, 1)[0];
        fireCombo(p.id, p.level, p.instrument, p.band);
        events.emit('castRepeat', { id: p.id, instrument: p.instrument, level: p.level });
      }
    }

    updateProjectiles(dt);
  }

  function clearProjectiles() {
    for (const p of projectiles) vfx.removeMesh(p.mesh);
    projectiles.length = 0;
    pending.length = 0;
  }

  return {
    skills,
    tracker,
    instruments,
    now: () => time,
    update,
    switchInstrument,
    clearProjectiles,
  };
}
