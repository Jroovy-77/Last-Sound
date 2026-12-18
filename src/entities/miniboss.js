import { Color } from 'three';
import { MINIBOSS, PLAYER, ENEMIES, STAGE_ROSTER, CAMERA, CINEMATIC } from '../config.js';
import { addRimGlow } from '../fx/rimGlow.js';
import { resolveCircleVsBoxes, pointBlocked } from '../world/level.js';
import { randomSpot } from '../world/spots.js';
import { createSweep, createStorm } from './minibossSkills.js';

// "ผู้คุมเงียบ": one oversized monster per entry in MINIBOSS.kinds. It wanders on its own and ignores the kid until
// hit, then roars and chases: a ground slam that slows every few seconds, stalkers at half hp, and
// a silence dome that halves normal attacks. It is a `static` enemy (boss AI, not the swarm's).
// The Hush (muffler) also sweeps a wide sector in front; Iron Bellow (rammer) also rolls a storm ring
// round the kid and dashes (runners in minibossSkills.js, white-air VFX in vfx.miniboss).

/** True when nothing solid stands on the ground line from (x, z) toward the camera for MINIBOSS.viewClear m
 * (the fixed camera looks from +sin(yaw), +cos(yaw)): a wall there would hide the mini-boss in its shot. */
export function inView(x, z, colliders, clear = MINIBOSS.viewClear) {
  const yaw = (CAMERA.yawDeg * Math.PI) / 180;
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const list = Array.isArray(colliders) ? colliders : [...colliders];
  for (let t = 1; t <= clear; t += 0.5) {
    const px = x + dx * t;
    const pz = z + dz * t;
    if (list.some((c) => px > c.minX && px < c.maxX && pz > c.minZ && pz < c.maxZ)) return false;
  }
  return true;
}

export function createMiniboss({ level, enemies, player, events, vfx, zone, kind = 'muffler', others = [] }) {
  const minion = STAGE_ROSTER[zone]?.[0] ?? 'stalker';
  const charge = kind === 'rammer' ? { ...ENEMIES.rammer.attack, ...MINIBOSS.charge } : null;
  const farFromSpawn = (x, z) => Math.hypot(x - level.spawn.x, z - level.spawn.z) >= MINIBOSS.minSpawnDist;
  const seen = (x, z) => inView(x, z, level.colliders); // no building between it and the camera (stage-entry shot)
  const pad = MINIBOSS.radius + 1;
  const allowed = (x, z) => !(MINIBOSS.avoid?.[zone] ?? []).some(([x0, x1, z0, z1]) => x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad);
  const spot = randomSpot(level, MINIBOSS.radius, (x, z) => allowed(x, z) && farFromSpawn(x, z) && seen(x, z)
    && others.every((o) => Math.hypot(x - o.enemy.position.x, z - o.enemy.position.z) >= MINIBOSS.minGap))
    ?? randomSpot(level, MINIBOSS.radius, (x, z) => allowed(x, z) && farFromSpawn(x, z) && seen(x, z))
    ?? randomSpot(level, MINIBOSS.radius, (x, z) => allowed(x, z) && farFromSpawn(x, z))
    ?? randomSpot(level, MINIBOSS.radius, allowed);
  if (!spot) return null;

  const e = enemies.spawn(kind, spot.x, spot.z);
  if (e.mats?.length) e.rimU = addRimGlow(e.mats, new Color(CINEMATIC.rim.color)); // lit up in its camera shot (main.js)
  Object.assign(e, {
    boss: true, static: true, pinned: true, spawning: 0,
    hp: MINIBOSS.hp, maxHp: MINIBOSS.hp, radius: MINIBOSS.radius,
    dome: kind === 'muffler' ? MINIBOSS.dome : 0, ccResist: MINIBOSS.ccResist,
  });
  // same height whichever model it wears
  e.baseScale = e.modelScale * (MINIBOSS.scale / ENEMIES.muffler.scale)
    * (ENEMIES.muffler.modelHeight / ENEMIES[kind].modelHeight);
  e.mesh.scale.setScalar(e.baseScale);

  const s = { awake: false, goal: null, stuck: 0, slam: MINIBOSS.slam.every, windup: 0, summoned: false, aura: 0, contact: 0 };
  const fx = vfx.special;
  const mfx = vfx.miniboss;
  const sweep = kind === 'muffler' ? createSweep() : null;
  const storm = charge ? createStorm() : null;
  // live VFX handles (ended on daze / end / cancel) and per-move state owned here
  const m = { sweepH: null, stormH: null, laneH: null, dashLeft: 0, dashHit: false, push: null, retry: 0 };

  const ctx = () => ({
    me: e.position,
    kid: player.position,
    kidR: PLAYER.radius,
    facing: { x: Math.sin(e.mesh.rotation.y), z: Math.cos(e.mesh.rotation.y) },
    blocked: (x, z) => pointBlocked(x, z, e.radius, level.colliders),
    chaseSpeed: MINIBOSS.chaseSpeed,
  });
  const face = (dir) => { e.mesh.rotation.y = Math.atan2(dir.x, dir.z); };

  /** Shove the kid by `vec` over 0.15 s (walls stop it); a new push waits for the current one. */
  function pushKid(vec) {
    if (m.push) return;
    m.push = { x: vec.x, z: vec.z, t: 0.15 };
  }
  function stepPush(dt) {
    if (!m.push) return;
    const k = Math.min(dt, m.push.t) / 0.15;
    player.position.x += m.push.x * k;
    player.position.z += m.push.z * k;
    resolveCircleVsBoxes(player.position, PLAYER.radius, level.colliders);
    if ((m.push.t -= dt) <= 0) m.push = null;
  }

  function sweepEvents(list) {
    for (const ev of list) {
      if (ev.type === 'tell') m.sweepH = mfx.sweepTell(ev.at, ev.dir, MINIBOSS.sweep, ev.life);
      else if (ev.type === 'hit') {
        mfx.sweep(ev.at, ev.dir, MINIBOSS.sweep);
        if (ev.kidHit) {
          enemies.hitPlayer(e, player);
          pushKid(ev.push);
        }
      } else if (ev.type === 'end') {
        m.sweepH?.end();
        m.sweepH = null;
      }
    }
  }

  function endStormFx() {
    m.stormH?.end();
    m.laneH?.end();
    m.stormH = null;
    m.laneH = null;
  }

  function stormEvents(list) {
    for (const ev of list) {
      if (ev.type === 'tell') {
        m.stormH = mfx.stormTell(ev.center, ev.r, ev.life);
        events.emit('enemyWindup', { enemy: e });
      } else if (ev.type === 'trail') {
        enemies.hitPlayer(e, player); // invulnerability blocks repeats; the wall still pushes back
        pushKid(ev.push);
      } else if (ev.type === 'body') {
        if (s.contact === 0) {
          s.contact = 1;
          enemies.hitPlayer(e, player);
        }
      } else if (ev.type === 'dashTell') {
        m.laneH = mfx.stormDashTell(ev.from, ev.dir, ev.length, MINIBOSS.storm.dashTell);
        m.dashLeft = ev.length;
        m.dashHit = false;
        face(ev.dir);
      } else if (ev.type === 'daze') {
        endStormFx();
        mfx.stormDaze(e.position);
        e.stun = ev.wall ? Math.max(MINIBOSS.storm.daze, charge.wallStun) : MINIBOSS.storm.daze;
        if (ev.wall) events.emit('enemyStunned', { enemy: e });
      } else if (ev.type === 'end') endStormFx();
    }
  }

  /** Stunned, rooted or dead mid-move: both moves stop and every piece of their VFX goes the same frame. */
  function cancelMoves() {
    if (sweep) sweepEvents(sweep.cancel());
    if (storm) stormEvents(storm.cancel());
    m.sweepH?.end();
    m.sweepH = null;
    endStormFx();
  }

  /** Storm stages the miniboss acts out: slide + spin (tell, roll), wait (dashTell), dash. */
  function stormStep(dt) {
    const st = storm.state;
    if (!st) return;
    if (st.stage === 'tell' || st.stage === 'roll') {
      e.position.x = st.pos.x;
      e.position.z = st.pos.z;
      resolveCircleVsBoxes(e.position, e.radius, level.colliders);
      e.mesh.rotation.y += 14 * dt;
      mfx.stormRoll(e.position, dt);
    } else if (st.stage === 'dashTell') {
      face(st.dir);
    } else if (st.stage === 'dash' && m.dashLeft > 0) {
      const step = Math.min(m.dashLeft, ENEMIES.rammer.attack.speed * dt);
      const bx = e.position.x + st.dir.x * step;
      const bz = e.position.z + st.dir.z * step;
      e.position.x = bx;
      e.position.z = bz;
      m.dashLeft -= step;
      face(st.dir);
      m.laneH?.end();
      m.laneH = null;
      mfx.stormDash(e.position, st.dir);
      const pp = player.position;
      if (!m.dashHit && Math.hypot(pp.x - e.position.x, pp.z - e.position.z) < e.radius + PLAYER.radius + 0.2) {
        m.dashHit = true;
        enemies.hitPlayer(e, player);
      }
      resolveCircleVsBoxes(e.position, e.radius, level.colliders);
      const wall = Math.hypot(e.position.x - bx, e.position.z - bz) > step * 0.5; // same check as the charge
      if (wall || m.dashLeft <= 1e-6) {
        m.dashLeft = 0;
        storm.dashDone(wall);
      }
    }
  }

  function wake() {
    s.awake = true;
    events.emit('enemyWindup', { enemy: e }); // the roar
    mfx.wake(e.position, e.dome);
  }

  /** Walk toward `to` at `speed`; returns how far it actually got (walls push back). */
  function walk(dt, to, speed, steer) {
    const dx = to.x - e.position.x;
    const dz = to.z - e.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    const dir = { x: dx / d, y: 0, z: dz / d, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
    let len = d;
    if (steer && d > 2) {
      const v = e.position.clone().set(dx, 0, dz);
      level.colliders.steer?.(e.position, v, d);
      len = v.length() || 1;
      dir.x = v.x / len;
      dir.z = v.z / len;
    }
    const before = { x: e.position.x, z: e.position.z };
    const step = Math.min(d, speed * (e.slowTime > 0 ? 1 - e.slow : 1) * dt);
    e.position.x += dir.x * step;
    e.position.z += dir.z * step;
    resolveCircleVsBoxes(e.position, e.radius, level.colliders);
    e.mesh.rotation.y = Math.atan2(dir.x, dir.z);
    return Math.hypot(e.position.x - before.x, e.position.z - before.z);
  }

  function roam(dt) {
    if (!s.goal || Math.hypot(s.goal.x - e.position.x, s.goal.z - e.position.z) < 1 || s.stuck > 1) {
      const p = e.position;
      s.goal = randomSpot(level, e.radius, (x, z) => Math.hypot(x - p.x, z - p.z) < 18, 80);
      s.stuck = 0;
    }
    if (s.goal && walk(dt, s.goal, MINIBOSS.roamSpeed, false) < MINIBOSS.roamSpeed * dt * 0.3) s.stuck += dt;
  }

  function summon() {
    s.summoned = true;
    for (let i = 0; i < MINIBOSS.summon.count; i++) {
      const a = (i / MINIBOSS.summon.count) * Math.PI * 2;
      const at = { x: e.position.x + Math.cos(a) * 3, z: e.position.z + Math.sin(a) * 3 };
      resolveCircleVsBoxes(at, 0.4, level.colliders);
      enemies.spawn(minion, at.x, at.z).pinned = true;
    }
  }

  function chase(dt) {
    const pp = player.position;
    const d = Math.hypot(pp.x - e.position.x, pp.z - e.position.z);
    const slam = MINIBOSS.slam;
    if (!s.summoned && e.hp <= e.maxHp / 2) summon();

    if (charge) {
      if (storm.busy) {
        stormStep(dt);
        return;
      }
      // no room for the ring: the normal charge runs; retry the fit only every 0.5 s
      if (e.atk.state === 'chase' && (m.retry -= dt) <= 0 && storm.ready(ctx())) {
        if (storm.start(ctx())) return; // tell comes next update
        m.retry = 0.5;
      }
      const busy = enemies.attackStep(e, charge, dt, player, level.colliders);
      if (!busy && d > e.radius + PLAYER.radius) walk(dt, pp, MINIBOSS.chaseSpeed, true);
      return;
    }

    if (s.windup > 0) {
      if ((s.windup -= dt) <= 0) {
        fx.puff(e.position, { n: 30, radius: slam.radius * 0.6 });
        fx.debris(e.position, { n: 12, radius: 1.5 });
        vfx.airWave('ring', e.position, null, slam);
        if (d <= slam.radius + PLAYER.radius) {
          enemies.hitPlayer(e, player);
          player.slowDown(slam.slow, slam.slowTime);
        }
      }
      return;
    }
    if (sweep?.busy) { // stands and faces the sweep
      face(sweep.dir);
      return;
    }
    if (sweep?.ready(ctx())) {
      sweepEvents(sweep.start(ctx()));
      face(sweep.dir);
      return;
    }
    if ((s.slam -= dt) <= 0 && d <= slam.radius * 1.5) {
      s.slam = slam.every;
      s.windup = slam.windup;
      vfx.airTell('ring', e.position, null, slam, slam.windup);
      events.emit('enemyWindup', { enemy: e });
      return;
    }
    if (d > e.radius + PLAYER.radius) walk(dt, pp, MINIBOSS.chaseSpeed, true);
  }

  return {
    enemy: e,
    kind,
    get dead() { return !e.alive; },
    get awake() { return s.awake; },
    /** Its camera shot runs (the world waits): it stands still as it was (user, 18 Dec: no walking, no
     *  breathing), only its aura keeps drifting. */
    idle(dt) {
      if (!e.alive) return;
      if ((s.aura -= dt) <= 0) { s.aura = 1.4; mfx.aura(e.position, false, e.dome, kind); }
    },
    update(dt) {
      if (!e.alive) { // enemies.update plays the death pose
        if (sweep?.busy || storm?.busy || m.sweepH || m.stormH || m.laneH) cancelMoves();
        return;
      }
      e.stun = Math.max(0, e.stun - dt);
      e.slowTime = Math.max(0, e.slowTime - dt);
      e.flash = Math.max(0, e.flash - dt);
      e.striking = Math.max(0, e.striking - dt);
      e.root = Math.max(0, e.root - dt);
      s.contact = Math.max(0, s.contact - dt);
      if (!s.awake && e.hp < e.maxHp) wake();
      if (charge && e.stun > 0 && (e.atk.state === 'windup' || e.atk.state === 'charge')) {
        e.atk.state = 'chase'; // stunned mid-move: it loses the charge
        e.atk.cd = charge.cooldown * 0.5;
      }
      stepPush(dt);
      // runners tick every frame (cooldowns run while idle); the storm's own daze stun is not a cancel
      if (sweep) sweepEvents(sweep.update(dt, ctx()));
      if (storm) stormEvents(storm.update(dt, ctx()));
      const selfDaze = storm?.state?.stage === 'daze';
      if ((e.stun > 0 && !selfDaze) || e.root > 0) {
        if (sweep?.busy || storm?.busy) cancelMoves();
      }
      if (m.stormH && storm.busy) mfx.stormTrail(m.stormH, storm.state);

      if (e.stun === 0 && e.root === 0) {
        if (s.awake) chase(dt);
        else roam(dt);
      }
      const dist = Math.hypot(player.position.x - e.position.x, player.position.z - e.position.z);
      if (s.awake && e.stun === 0 && s.contact === 0 && dist < e.radius + PLAYER.radius) {
        s.contact = 1;
        enemies.hitPlayer(e, player);
      }

      // white air and grey dust under its feet; it pulses once awake
      if ((s.aura -= dt) <= 0) {
        s.aura = s.awake ? 0.7 : 1.4;
        // skipped while a sweep / storm is busy: its rings cluttered the move's own floor read
        if (!(sweep?.busy || storm?.busy || m.sweepH || m.stormH || m.laneH)) mfx.aura(e.position, s.awake, e.dome, kind);
      }
      for (const m of e.mats) m.emissiveIntensity = e.flash > 0 ? 0.8 : 0;
      e.mesh.rotation.z = 0; // pose() adds its walk sway on top, so it must start level each step
      enemies.animate(e, dt);
    },
  };
}
