import { MINIBOSS, PLAYER, ENEMIES, STAGE_ROSTER } from '../config.js';
import { resolveCircleVsBoxes } from '../world/level.js';
import { randomSpot } from '../world/spots.js';
import { RUST } from '../fx/specialVfx.js';

// "ผู้คุมเงียบ": one oversized monster per entry in MINIBOSS.kinds. It wanders on its own and ignores the kid until
// hit, then roars and chases: a ground slam that slows every few seconds, stalkers at half hp, and
// a silence dome that halves normal attacks. It is a `static` enemy (boss AI, not the swarm's).

export function createMiniboss({ level, enemies, player, events, vfx, zone, kind = 'muffler', others = [] }) {
  const minion = STAGE_ROSTER[zone]?.[0] ?? 'stalker';
  const charge = kind === 'rammer' ? { ...ENEMIES.rammer.attack, ...MINIBOSS.charge } : null;
  const farFromSpawn = (x, z) => Math.hypot(x - level.spawn.x, z - level.spawn.z) >= MINIBOSS.minSpawnDist;
  const spot = randomSpot(level, MINIBOSS.radius, (x, z) => farFromSpawn(x, z)
    && others.every((o) => Math.hypot(x - o.enemy.position.x, z - o.enemy.position.z) >= MINIBOSS.minGap))
    ?? randomSpot(level, MINIBOSS.radius, farFromSpawn)
    ?? randomSpot(level, MINIBOSS.radius);
  if (!spot) return null;

  const e = enemies.spawn(kind, spot.x, spot.z);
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

  function wake() {
    s.awake = true;
    events.emit('enemyWindup', { enemy: e }); // the roar
    for (const r of [1, 1.6]) fx.ring(e.position, MINIBOSS.dome * r * 0.7, { color: RUST, life: 0.7, opacity: 0.6 });
    fx.puff(e.position, { n: 26, color: RUST, radius: 2.2, alpha: 0.35 });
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
      const busy = enemies.attackStep(e, charge, dt, player, level.colliders);
      if (!busy && d > e.radius + PLAYER.radius) walk(dt, pp, MINIBOSS.chaseSpeed, true);
      return;
    }

    if (s.windup > 0) {
      if ((s.windup -= dt) <= 0) {
        fx.ring(e.position, slam.radius, { color: RUST, life: 0.4, opacity: 0.7 });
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
    update(dt) {
      if (!e.alive) return; // enemies.update plays the death pose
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

      if (e.stun === 0 && e.root === 0) {
        if (s.awake) chase(dt);
        else roam(dt);
      }
      const dist = Math.hypot(player.position.x - e.position.x, player.position.z - e.position.z);
      if (s.awake && e.stun === 0 && s.contact === 0 && dist < e.radius + PLAYER.radius) {
        s.contact = 1;
        enemies.hitPlayer(e, player);
      }

      // rust dust under its feet; it pulses once awake
      if ((s.aura -= dt) <= 0) {
        s.aura = s.awake ? 0.7 : 1.4;
        fx.ring(e.position, s.awake ? 2.4 : 1.9, { color: RUST, r0: 1, life: s.aura, opacity: s.awake ? 0.55 : 0.35 });
        fx.puff(e.position, { n: 7, color: RUST, radius: 1.5, alpha: 0.28 });
        if (s.awake && e.dome) fx.ring(e.position, MINIBOSS.dome, { color: RUST, r0: MINIBOSS.dome * 0.96, life: s.aura, opacity: 0.2 });
      }
      for (const m of e.mats) m.emissiveIntensity = e.flash > 0 ? 0.8 : 0;
      e.mesh.rotation.z = 0; // pose() adds its walk sway on top, so it must start level each step
      enemies.animate(e, dt);
    },
  };
}
