import * as THREE from 'three';
import {
  NORMAL_ATTACKS, COMBOS, ATTACK_INTERVAL, BAND_BONUS, SKILL_LEVELS, CHORD_ACTION, INSTRUMENTS,
  INSTRUMENT_INFO, TARGETING, SKILLS, SPECIALS, ELEMENTS, GROOVE, CHARGE,
} from '../config.js';
import { createCharge, heavySpec } from './charge.js';
import {
  ELEMENT_OF, chainTargets, feedbackDamage, createElements, nextBeatTime, createRipples, createChill,
} from './elements.js';
import { SPECIAL_CASTS, levelK, specialTint } from './specials.js';
import { pickTarget } from './targeting.js';
import { resolveShape, scaleSpec, specReach, spreadDirs, hitsRing, hitsLine } from './attacks.js';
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
 *        'quake' {at, radius, instrument, step} (a drum quake / pulse lands),
 *        'beamTick' {instrument, kind: 'beam' | 'sweep'} (a held flute beam ticks),
 *        heavy attack (hold Space, combat/charge.js): 'chargeStart' {instrument}, 'chargeFull'
 *        {instrument, at}, 'chargeRelease' {instrument, p, perfect, dir, at}, 'chargeCancel' (zone change)
 */
export function createCombat({
  player, enemies, vfx, events, scene = null, unlockAll = false, damageMult = () => 1,
  untilBeat = () => null, // s to the next music beat (audio clock), for the drum element
}) {
  const skills = createSkillState({ defs: SKILLS, unlocked: unlockAll ? Object.keys(SKILLS) : [] });
  const tracker = createComboTracker({ combos: SKILLS });
  let encoreUntil = 0;
  let charging = false; // a special (drum Crescendo) is charging
  const heavy = createCharge(); // Space heavy attack
  const buff = { mul: 1, until: 0 }; // Clear Air: longer reach for a while
  const instruments = { owned: unlockAll ? [...INSTRUMENTS] : ['guitar'], current: 'guitar' };
  const projectiles = [];
  const pending = []; // Lv5 second casts
  const timers = []; // { t, fn }: delayed hits (quake telegraphs, pulses, echo bursts)
  const effects = []; // { update(dt) -> keep? }: held beams, spinning sweeps, drum auras
  let time = 0;
  let attackTimer = 0; // shared by all arrows
  let queued = null; // one buffered beat pressed during the attack interval
  let heldChord = null; // last chord whose button is still held → repeat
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
    // the mini-boss dome halves normal attacks inside it (piercing sound gets through)
    const dome = !spec.combo && !spec.piercesDome && enemies.domed?.(enemy.position) ? 0.5 : 1;
    const r = applyHit(enemy, spec, origin, damageMult() * dome); // Hits streak bonus (groove.js)
    if (!r) return;
    if (!spec.element) vfx.spark(enemy.position, colorOf(instrument)); // elements draw their own, smaller
    events.emit('hit', { enemy, damage: r.damage, instrument, stun: !!spec.stun, combo: !!spec.combo, band: !!spec.band }); // ui/damageNumbers.js tiers
    if (r.killed) events.emit('kill', { enemy, attackId });
    if (spec.combo && spec.damage) comboElement(enemy, spec, instrument, attackId);
  }

  // ---- instrument elements (combat/elements.js): only combo hits, a band combo carries all three ----
  const elements = createElements();
  function comboElement(enemy, spec, instrument, attackId) {
    for (const inst of spec.band ? INSTRUMENTS : [instrument]) {
      const kind = ELEMENT_OF[inst];
      if (kind && elements.ready(enemy, time, kind)) ELEMENT_PROCS[kind](enemy, spec, attackId);
    }
  }
  /** Element sound cue for audio.js: kind = zap|strike|crack|pulse|chill|freeze|shatter|coldwave. */
  function elementSound(kind, at, extra) {
    events.emit('element', { kind, at: { x: at.x, z: at.z }, ...extra });
  }
  const ELEMENT_PROCS = {
    /** Guitar Feedback: lightning jumps on from the hit enemy, link by link. */
    feedback(enemy, spec, attackId) {
      const cfg = ELEMENTS.feedback;
      const cast = elements.cast(attackId, 'feedback');
      vfx.element?.jolt(enemy); // every combo-hit enemy crackles
      if (cast.chains >= cfg.maxPerCast) return; // a few clear chains per cast, not one per enemy hit
      cast.chains++;
      const chain = chainTargets(enemy, enemies.list, cfg, cast.struck);
      for (const e of chain) cast.struck.add(e);
      const damage = feedbackDamage(spec.damage, cfg);
      let from = enemy;
      chain.forEach((to, i) => {
        const link = from;
        from = to;
        timers.push({
          t: cfg.startDelay + cfg.jumpDelay * i, // after the combo's own flash, so the bolt reads
          fn: () => {
            if (!to.alive) return;
            const a = { x: link.position.x, z: link.position.z };
            vfx.element?.bolt(a, to.position, i);
            vfx.element?.jolt(to);
            elementSound('zap', to.position, { step: i });
            hit(to, { damage, piercesDome: true, element: 'feedback' }, a, 'guitar', attackId);
          },
        });
      });
    },

    /** Drum Beat Ripple: a crack under the enemy that pulses on the next music beats. */
    ripple(enemy, spec, attackId) {
      const cfg = ELEMENTS.ripple;
      const cast = elements.cast(attackId, 'ripple');
      if (cast.chains >= cfg.maxPerCast) return;
      const beatLen = 60 / GROOVE.bpm;
      const first = nextBeatTime(time, untilBeat(), beatLen, cfg.minGap);
      const r = ripples.add({ x: enemy.position.x, z: enemy.position.z }, first, beatLen, { attackId });
      if (r.isNew) {
        cast.chains++;
        vfx.element?.crackOpen(r.crack);
        elementSound('crack', r.crack);
      } else vfx.element?.crackRefresh(r.crack);
    },

    /** Flute Frostbite: chill stacks slow the enemy, 3 stacks freeze it, a hit on ice shatters it. */
    chill(enemy, spec, attackId) {
      const cfg = ELEMENTS.chill;
      const canFreeze = (enemy.ccResist ?? 1) >= 1; // mini-bosses never freeze [ต้องให้คนเติม]
      const r = chill.apply(enemy, time, canFreeze);
      if (r.kind === 'chill') {
        const slow = cfg.slowPer * r.stacks;
        if (!(enemy.slowTime > 0 && enemy.slow > slow)) { // keep a stronger slow (Frost Note)
          enemy.slow = slow;
          enemy.slowTime = cfg.decay;
        }
        vfx.element?.frost(enemy, r.stacks, cfg.decay);
        elementSound('chill', enemy.position, { stacks: r.stacks });
      } else if (r.kind === 'freeze') {
        enemy.stun = Math.max(enemy.stun || 0, cfg.freeze);
        vfx.element?.freeze(enemy, cfg.freeze);
        elementSound('freeze', enemy.position);
      } else {
        enemy.stun = Math.min(enemy.stun || 0, 0.15); // the ice is gone
        vfx.element?.shatter(enemy);
        elementSound('shatter', enemy.position);
        const at = { x: enemy.position.x, z: enemy.position.z };
        hit(enemy, { damage: cfg.shatter, piercesDome: true, element: 'chill' }, at, 'flute', attackId);
        for (const e of hitsRing(enemies.list, at, cfg.splashRadius)) {
          if (e !== enemy) hit(e, { damage: cfg.splash, piercesDome: true, element: 'chill' }, at, 'flute', attackId);
        }
      }
    },
  };
  const chill = createChill();
  const ripples = createRipples();
  function updateRipples() {
    const cfg = ELEMENTS.ripple;
    let sounded = false;
    for (const { crack, step, last } of ripples.due(time)) {
      for (const e of hitsRing(enemies.list, crack, cfg.radius)) {
        hit(e, { damage: cfg.damage, stun: cfg.stun, piercesDome: true, element: 'ripple' }, crack, 'drum', crack.attackId);
      }
      vfx.element?.crackPulse(crack, step, last);
      if (!sounded) { // one drum note per beat, however many cracks pulse on it
        sounded = true;
        events.emit('quake', { at: { x: crack.x, z: crack.z }, radius: 1.3, instrument: 'drum', step });
        elementSound('pulse', crack, { step });
      }
    }
  }

  /** N distinct living enemies nearest to the kid within range. */
  function nearestN(n, range) {
    const o = player.position;
    return enemies.list
      .filter((e) => e.alive && Math.hypot(e.position.x - o.x, e.position.z - o.z) <= range + e.radius)
      .sort((a, b) => a.position.distanceToSquared(o) - b.position.distanceToSquared(o))
      .slice(0, n);
  }

  const after = (t, fn) => (t > 0 ? timers.push({ t, fn }) : fn());
  const rotate = (d, a) => ({
    x: d.x * Math.cos(a) + d.z * Math.sin(a),
    z: -d.x * Math.sin(a) + d.z * Math.cos(a),
  });

  /** Drum: telegraph ring now, the hit lands `delay` s later on that exact spot. */
  function quakeAt(at, spec, instrument, attackId, { delay = spec.delay ?? 0, step = 0 } = {}) {
    const color = colorOf(instrument);
    const p = { x: at.x, z: at.z };
    if (delay > 0) vfx.telegraph(p, spec.radius, color, delay);
    if (spec.pull) {
      // finale: suck the crowd in first, the slam lands on the packed spot
      const pull = { damage: 0, pull: spec.pull };
      for (const e of hitsRing(enemies.list, p, spec.pullRadius ?? spec.radius)) applyHit(e, pull, p);
      vfx.telegraph(p, spec.pullRadius ?? spec.radius, color, delay);
    }
    after(delay, () => {
      for (const e of hitsRing(enemies.list, p, spec.radius)) hit(e, spec, p, instrument, attackId);
      vfx.ring(p, spec.radius, color);
      events.emit('quake', { at: p, radius: spec.radius, instrument, step });
    });
  }

  /** Target picking with priority: an open boss heart in range wins over every mode (design: boss). */
  function pick(mode, range) {
    const o = player.position;
    const pri = enemies.list.find((e) => e.priority && e.alive
      && Math.hypot(e.position.x - o.x, e.position.z - o.z) <= range + e.radius);
    return pri ?? pickTarget(mode, enemies.list, o, range, TARGETING.clusterRadius);
  }

  /** Where a ground attack lands: on the picked target, else a little ahead of the kid. */
  function landingSpot(spec, mode) {
    const o = player.position;
    const t = mode === 'self' ? null : pick(mode, spec.range);
    if (t) return { at: { x: t.position.x, z: t.position.z }, dir: dirTo(t) };
    const f = facingDir();
    const d = Math.min(spec.range, 2.5);
    return { at: { x: o.x + f.x * d, z: o.z + f.z * d }, dir: f };
  }

  /** Lines from the kid (flute beams, guitar strike): hit + draw. */
  function fireLines(spec, origin, dir, instrument, attackId, big) {
    const color = colorOf(instrument);
    for (const e of resolveShape(spec, enemies.list, origin, dir)) hit(e, spec, origin, instrument, attackId);
    for (const d of spreadDirs(dir, spec.count, spec.spread)) vfx.line(origin, d, spec.range, spec.width, color);
    if (big) vfx.ring(origin, spec.range * 0.5, color);
  }

  /** Run one attack row. Always fires (the player pressed a key); aims at a target if one is in reach. */
  function fire(spec, mode, instrument, { big = false } = {}) {
    const origin = player.position;
    const attackId = ++attackSeq;
    const color = colorOf(instrument);

    if (spec.shape === 'special') {
      return SPECIAL_CASTS[spec.id](spec, specialContext(spec, instrument, attackId));
    }

    if (spec.shape === 'shield') {
      player.addShield(spec, color);
      lightningShield = null; // a new shield replaces the old one's element
      iceShield = null;
      vfx.ring(origin, 1.6, color);
      if (spec.aura) addAura({ ...spec.aura, combo: spec.combo }, spec.duration, instrument, attackId);
      if (spec.sweep) addSweep({ ...spec.sweep, combo: spec.combo }, spec.duration, instrument, attackId);
      if (spec.coldWave) addColdWave({ ...spec.coldWave, combo: spec.combo }, spec.duration, instrument, attackId);
      if (spec.zap) addZap(spec, instrument, attackId);
      if (spec.blockFreeze) iceShield = { instrument, attackId, until: time + spec.duration };
      return null;
    }
    if (spec.shape === 'quake') {
      const { at, dir } = landingSpot(spec, mode);
      quakeAt(at, spec, instrument, attackId);
      if (big) vfx.ring(origin, 3, color);
      return dir;
    }
    if (spec.shape === 'quakeLine') {
      const { dir } = landingSpot(spec, mode);
      const o = { x: origin.x, z: origin.z };
      for (let i = 1; i <= spec.count; i++) {
        const d = (spec.range * i) / spec.count;
        after(spec.interval * (i - 1), () =>
          quakeAt({ x: o.x + dir.x * d, z: o.z + dir.z * d }, spec, instrument, attackId, { step: i - 1 }));
      }
      return dir;
    }
    if (spec.shape === 'quakeRain') {
      const pool = nearestN(spec.count, spec.range);
      for (let i = 0; i < spec.count; i++) {
        const target = pool.length ? pool[i % pool.length] : null;
        const a = Math.random() * Math.PI * 2;
        const r = spec.range * (0.3 + Math.random() * 0.4);
        const fallback = { x: origin.x + Math.cos(a) * r, z: origin.z + Math.sin(a) * r };
        // aim at where the target is when this beat of the roll comes, not where it was
        after(spec.interval * i, () => {
          const at = target?.alive ? { x: target.position.x, z: target.position.z } : fallback;
          quakeAt(at, spec, instrument, attackId, { step: i });
        });
      }
      if (big) vfx.ring(origin, 3, color);
      return pool[0] ? dirTo(pool[0]) : null;
    }
    if (spec.shape === 'pulse') {
      const already = new Set(); // each enemy is hit once per cast, by the first wave that reaches it
      for (let i = 0; i < spec.count; i++) {
        after(spec.interval * i, () => {
          const r = (spec.radius * (i + 1)) / spec.count;
          const at = { x: player.position.x, z: player.position.z };
          for (const e of hitsRing(enemies.list, at, r)) {
            if (already.has(e)) continue;
            already.add(e);
            hit(e, spec, at, instrument, attackId);
          }
          vfx.ring(at, r, color);
          events.emit('quake', { at, radius: r, instrument, step: i });
        });
      }
      return null;
    }
    if (spec.shape === 'beam') {
      let dir = landingSpot(spec, mode).dir;
      let left = spec.duration;
      let tick = 0;
      effects.push({
        update(dt) {
          left -= dt;
          const o = player.position;
          const t = pick('densest', spec.range);
          if (t) { // turn toward the crowd, limited rate
            const want = Math.atan2(t.position.x - o.x, t.position.z - o.z);
            const cur = Math.atan2(dir.x, dir.z);
            let diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
            diff = Math.max(-spec.turn * dt, Math.min(spec.turn * dt, diff));
            dir = { x: Math.sin(cur + diff), z: Math.cos(cur + diff) };
          }
          player.state.facing = Math.atan2(dir.x, dir.z);
          if ((tick -= dt) <= 0) {
            tick += spec.tick;
            for (const e of hitsLine(enemies.list, o, dir, spec.range, spec.width)) hit(e, spec, o, instrument, attackId);
            vfx.beamTick(o, dir, spec.range, spec.width, color, { streaks: 10 });
            events.emit('beamTick', { instrument, kind: 'beam' });
          }
          return left > 0;
        },
      });
      if (big) vfx.ring(origin, 3, color);
      return dir;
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
      target = pick(mode, search);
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

    if (spec.shape === 'line') {
      fireLines(spec, origin, dir, instrument, attackId, big);
      if (spec.echo) { // a 2nd burst, rotated half a step so it covers the gaps of the 1st
        const half = Math.PI / Math.max(1, spec.count ?? 1);
        after(spec.echo, () =>
          fireLines(spec, player.position, rotate(dir, half), instrument, attackId, false));
      }
      return dir;
    }
    for (const e of resolveShape(spec, enemies.list, origin, dir)) hit(e, spec, origin, instrument, attackId);
    if (spec.shape === 'cone') vfx.cone(origin, dir, spec.range, spec.angle, color);
    else if (spec.shape === 'ring') vfx.ring(origin, spec.radius, color);
    if (big) vfx.ring(origin, reach * 1.3, color); // band bonus: wider color wave
    return dir;
  }

  /** What one special cast gets to work with (combat/specials.js). */
  function specialContext(spec, instrument, attackId) {
    return {
      player, enemies, scene, events, after,
      fx: vfx.special,
      gfx: vfx.guitar, // guitar specials draw here (fx/guitarVfx.js)
      dfx: vfx.drum, // drum specials draw here (fx/drumVfx.js)
      ffx: vfx.flute, // flute specials draw here (fx/fluteVfx.js)
      tint: specialTint(instrument),
      k: levelK(spec.level),
      pick,
      dirTo,
      facing: facingDir,
      spot: (range, mode = 'nearest') => landingSpot({ range }, mode),
      hit: (e, s, origin) => hit(e, s, origin, instrument, attackId),
      addEffect: (e) => effects.push(e),
      setEncore: (s) => { encoreUntil = time + s; },
      encorePending: () => time < encoreUntil,
      setRangeBuff: (mul, s) => { buff.mul = mul; buff.until = time + s; },
      charging: () => charging,
      setCharging: (v) => { charging = v; },
      kick: () => events.emit('kick', {}),
    };
  }

  /** Clear Air's reach bonus on a copy of the row. */
  function reached(spec) {
    if (time >= buff.until) return spec;
    const s = { ...spec };
    for (const k of ['range', 'radius']) if (k in s) s[k] *= buff.mul;
    return s;
  }

  /** Drum shield: a ring pulse around the kid every `tick` s for `duration` s. */
  function addAura(a, duration, instrument, attackId) {
    let left = duration;
    let tick = a.tick;
    const color = colorOf(instrument);
    effects.push({
      update(dt) {
        left -= dt;
        if ((tick -= dt) <= 0) {
          tick += a.tick;
          const at = { x: player.position.x, z: player.position.z };
          for (const e of hitsRing(enemies.list, at, a.radius)) hit(e, a, at, instrument, attackId);
          vfx.ring(at, a.radius, color);
          events.emit('quake', { at, radius: a.radius, instrument, step: 0 });
        }
        return left > 0;
      },
    });
  }

  /** Flute ice shield: a cold wave rolls out round the kid every `tick` s (hits carry the combo, so they chill). */
  function addColdWave(a, duration, instrument, attackId) {
    let left = duration;
    let tick = 0.25;
    effects.push({
      update(dt) {
        left -= dt;
        if ((tick -= dt) <= 0) {
          tick += a.tick;
          const at = { x: player.position.x, z: player.position.z };
          for (const e of hitsRing(enemies.list, at, a.radius)) hit(e, a, at, instrument, attackId);
          vfx.element?.coldWave(at, a.radius);
          elementSound('coldwave', at);
        }
        return left > 0;
      },
    });
  }

  /**
   * Guitar lightning shield: while the kid's shield lasts, a bolt jumps from the shell to the nearest
   * monster every zap.tick s; the attacker of a blocked hit gets struck back (events 'shieldBlock').
   */
  let lightningShield = null; // { spec, instrument, attackId } while a guitar shield is up
  let iceShield = null; // { instrument, attackId, until } while a flute (ice) shield is up
  function addZap(spec, instrument, attackId) {
    const z = spec.zap;
    const me = { spec, instrument, attackId };
    lightningShield = me;
    let left = spec.duration;
    let tick = z.tick * 0.5;
    effects.push({
      update(dt) {
        left -= dt;
        if (left <= 0 || !player.state.shield || lightningShield !== me) {
          if (lightningShield === me) lightningShield = null;
          return false;
        }
        if ((tick -= dt) <= 0) {
          tick += z.tick;
          const at = { x: player.position.x, z: player.position.z };
          const near = hitsRing(enemies.list, at, z.radius).filter((e) => !e.static || e.boss)
            .sort((a, b) => Math.hypot(a.position.x - at.x, a.position.z - at.z) - Math.hypot(b.position.x - at.x, b.position.z - at.z))[0];
          if (near) {
            shieldBolt(near, 1);
            elementSound('zap', near.position);
            hit(near, { damage: z.damage, stun: z.stun, piercesDome: true, element: 'feedback' }, at, instrument, attackId);
          }
        }
        return true;
      },
    });
  }
  /** A bolt from the shell's surface (toward the target) into the target. */
  function shieldBolt(target, i) {
    const p = player.position;
    const dx = target.position.x - p.x;
    const dz = target.position.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    vfx.element?.bolt({ x: p.x + (dx / d) * 0.85, z: p.z + (dz / d) * 0.85 }, target.position, i);
    vfx.element?.jolt(target);
  }
  events.on('shieldBlock', ({ enemy }) => {
    // ice shield: the attacker freezes solid on the shell (a mini-boss only gets a chill stack)
    if (iceShield && time < iceShield.until && enemy?.alive) {
      const cfg = ELEMENTS.chill;
      if (chill.freeze(enemy, time, (enemy.ccResist ?? 1) >= 1)) {
        enemy.stun = Math.max(enemy.stun || 0, cfg.freeze);
        vfx.element?.freeze(enemy, cfg.freeze);
        elementSound('freeze', enemy.position);
      } else ELEMENT_PROCS.chill(enemy, {}, iceShield.attackId);
      iceShield = null;
    }
    const ls = lightningShield;
    if (!ls || !enemy?.alive) return;
    const r = ls.spec.retaliate;
    shieldBolt(enemy, 0);
    elementSound('strike', enemy.position);
    hit(enemy, { damage: r.damage, stun: r.stun, piercesDome: true, element: 'feedback' }, player.position, ls.instrument, ls.attackId);
  });

  /** Flute shield: `count` short beams spinning around the kid; each enemy hit at most every hitCooldown s. */
  function addSweep(w, duration, instrument, attackId) {
    let left = duration;
    let tick = 0;
    let angle = player.state.facing;
    let whoosh = 0;
    const lastHit = new Map();
    const color = colorOf(instrument);
    effects.push({
      update(dt) {
        left -= dt;
        angle += w.spin * dt;
        whoosh += w.spin * dt;
        if (whoosh >= Math.PI) { // one whoosh per half turn
          whoosh -= Math.PI;
          events.emit('beamTick', { instrument, kind: 'sweep' });
        }
        if ((tick -= dt) <= 0) {
          tick += w.tick;
          const o = player.position;
          for (let k = 0; k < w.count; k++) {
            const a = angle + (k * 2 * Math.PI) / w.count;
            const d = { x: Math.sin(a), z: Math.cos(a) };
            for (const e of hitsLine(enemies.list, o, d, w.range, w.width)) {
              if (time - (lastHit.get(e) ?? -1e9) < w.hitCooldown) continue;
              lastHit.set(e, time);
              hit(e, w, o, instrument, attackId);
            }
            vfx.beamTick(o, d, w.range, w.width, color, { streaks: 2 });
          }
        }
        return left > 0;
      },
    });
  }

  /** kind: 'press' (a new arrow press), 'queued' (pressed during the interval) or 'held' (repeat). */
  /** Space let go: the held instrument's heavy move, sized by the charge (combat/charge.js). */
  function fireHeavy({ p, perfect }) {
    const instrument = instruments.current;
    const at = { x: player.position.x, z: player.position.z };
    const dir = fire(reached(heavySpec(instrument, p, perfect)), CHARGE[instrument].target, instrument, { big: p >= 1 });
    attackTimer = ATTACK_INTERVAL;
    queued = null;
    events.emit('chargeRelease', { instrument, p, perfect, dir, at });
  }

  function normalAttack(chord, kind = 'press') {
    const instrument = instruments.current;
    const row = NORMAL_ATTACKS[chord];
    const dir = fire(reached(row[instrument]), row.target, instrument);
    attackTimer = ATTACK_INTERVAL;
    events.emit('attack', { chord, instrument, dir, kind });
  }

  function fireCombo(id, level, instrument, band) {
    const c = SKILLS[id];
    let spec = { ...scaleSpec(c[instrument], level), combo: true, id, level, band: !!band };
    if (band && spec.damage) spec = { ...spec, damage: spec.damage * BAND_BONUS };
    if (SPECIALS[id]) {
      if (instrument === 'guitar') vfx.guitar.castIn(player.position, levelK(level));
      else if (instrument === 'drum') vfx.drum.castIn(player.position, levelK(level));
      else if (instrument === 'flute') vfx.flute.castIn(player.position, levelK(level));
      else vfx.special.castIn(player.position, specialTint(instrument), levelK(level));
    }
    return fire(reached(spec), c.target, instrument, { big: band });
  }

  /** A new arrow press: it is a beat for combos, and a normal attack unless it completes a combo. */
  function beat(chord) {
    const instrument = instruments.current;
    events.emit('beat', { chord, instrument });
    let match = tracker.push(chord, instrument, time);
    // a special only answers to its own instrument, and only once unlocked (else: plain attack)
    const own = match && SPECIALS[match.id];
    if (own && (own.instrument !== instrument || !skills.isUnlocked(match.id))) match = null;
    if (match) {
      const r = skills.tryCast(match.id);
      if (r.ok) {
        tracker.consume();
        const encore = time < encoreUntil && match.id !== 'encore';
        if (encore) encoreUntil = 0;
        const dir = fireCombo(match.id, r.level, instrument, match.band);
        if (encore) pending.push({ t: 0.45, id: match.id, level: r.level, instrument, band: match.band }); // free replay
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
    if (input.wasPressed('prev')) switchInstrument(-1);
    if (input.wasPressed('next')) switchInstrument(1);

    // Space heavy attack (shelved; it shares the 'skip' button): while it charges the arrows wait and the kid walks slowly
    const was = heavy.active;
    const r = heavy.update(dt, CHARGE.enabled && input.isDown('skip'), charging, CHARGE.enabled && input.wasPressed('skip'));
    if (heavy.active && !was) events.emit('chargeStart', { instrument: instruments.current });
    if (r === 'full') events.emit('chargeFull', { instrument: instruments.current, at: { x: player.position.x, z: player.position.z } });
    else if (r) fireHeavy(r);
    player.state.chargeMul = heavy.active ? CHARGE.moveMul : 1;

    for (const [chord, action] of Object.entries(CHORD_ACTION)) {
      if (input.wasPressed(action) && !heavy.active) {
        heldChord = chord;
        beat(chord);
      }
    }
    if (heldChord && (!input.isDown(CHORD_ACTION[heldChord]) || heavy.active)) heldChord = null;

    if (attackTimer <= 0 && !heavy.active) {
      if (queued) {
        const c = queued;
        queued = null;
        normalAttack(c, 'queued');
      } else if (heldChord) {
        normalAttack(heldChord, 'held'); // hold = repeat (repeats are not combo beats)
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

    for (let i = timers.length - 1; i >= 0; i--) {
      if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].fn();
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      if (!effects[i].update(dt)) effects.splice(i, 1);
    }
    updateRipples();

    updateProjectiles(dt);
  }

  function clearProjectiles() {
    for (const p of projectiles) vfx.removeMesh(p.mesh);
    projectiles.length = 0;
    pending.length = 0;
    timers.length = 0;
    for (const e of effects) e.dispose?.();
    effects.length = 0;
    encoreUntil = 0;
    buff.until = 0;
    charging = false;
    if (heavy.active) events.emit('chargeCancel', {});
    heavy.cancel();
    player.state.chargeMul = 1;
    vfx.special?.clear();
    vfx.element?.clear();
    ripples.clear();
  }

  return {
    skills,
    tracker,
    /** Space heavy attack state for the meter: { active, level, flashing }. */
    heavy,
    instruments,
    now: () => time,
    update,
    switchInstrument,
    /** Checkpoint (core/save.js): skill levels + instruments. */
    snapshot: () => ({ skills: skills.snapshot(), owned: [...instruments.owned], current: instruments.current }),
    restore(snap) {
      skills.restore(snap.skills);
      instruments.owned.splice(0, instruments.owned.length, ...snap.owned);
      instruments.current = snap.current;
    },
    /** Dev / tests: fire a skill without the beats or cooldown. */
    debugCast(id, level = 1, band = false) {
      const instrument = SPECIALS[id]?.instrument ?? instruments.current;
      instruments.current = instrument;
      const dir = fireCombo(id, level, instrument, band);
      events.emit('cast', { id, instrument, level, band, dir });
    },
    clearProjectiles,
  };
}
