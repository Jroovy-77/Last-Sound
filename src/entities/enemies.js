import * as THREE from 'three';
import { ENEMIES, PLAYER } from '../config.js';
import { resolveCircleVsBoxes } from '../world/level.js';
import { hitsCone } from '../combat/attacks.js';
import { instantiate } from './models.js';
import { addFrostCoat } from '../fx/frostCoat.js';

// Enemies: Tripo models (placeholder meshes if a GLB is missing) + chase AI.
// Stalker / Muffler hurt by contact. Kinds with `attack` in config run a small state machine:
//   chase → windup (white air telegraph on the ground) → act → recover → chase
// Monster attack VFX are plain white air waves (vfx.airTell / airWave); the kid bleeds a little when hit.

// Seconds each one-shot attack clip is squeezed into (clips are 2 s, too slow for contact hits).
const STRIKE_TIME = { stalker: 0.6, muffler: 0.8 };
const AIR_ORB = 0xf4f2ee; // sludge glob in flight (white, like every monster attack)
// Seconds per walk loop at full speed, and the time the death clip is squeezed into (animation-handoff.md).
const WALK_CYCLE = { muffler: 1.6 };
const DIE_TIME = { stalker: 0.4, muffler: 0.8 };
const SHRINK_TIME = 0.15;
const TOPPLE_TIME = 0.8; // rammer death: no clip, it falls on its face

/**
 * Body motion done in code, on top of (or instead of) the clips:
 * rammer - its charge clip barely leans, so the whole body rears back, then rams head first;
 * sludge - humanoid clips tear the blob apart, so it only squashes and stretches.
 */
function pose(e, dt) {
  if (e.kind !== 'rammer' && e.kind !== 'sludge') return;
  const moved = Math.hypot(e.position.x - e.lastX, e.position.z - e.lastZ);
  const walking = dt > 0 && moved / dt > 0.2;
  e.lastX = e.position.x;
  e.lastZ = e.position.z;
  const state = e.atk?.state;
  const k = state === 'windup' ? Math.min(1, 1 - e.atk.t / ENEMIES[e.kind].attack.windup) : 0;
  const b = e.baseScale;

  if (e.kind === 'sludge') {
    if (e.dying > 0) return;
    let tall = 0; // > 0 stretched, < 0 squashed
    let lean = 0;
    if (state === 'windup') tall = -0.38 * k + Math.sin(k * 45) * 0.03 * k; // gathers itself
    else if (state === 'recover') tall = 0.42 * Math.min(1, e.atk.t / 0.4) ** 2; // snaps up as it spits
    else if (walking) {
      e.beat += dt * 6.5;
      tall = Math.sin(e.beat) * 0.16;
      lean = Math.max(0, Math.sin(e.beat)) * 0.14;
    } else {
      e.beat += dt * 2.5;
      tall = Math.sin(e.beat) * 0.05;
    }
    e.mesh.scale.set(b * (1 - tall * 0.55), b * (1 + tall), b * (1 - tall * 0.55));
    e.mesh.rotation.x = lean;
    return;
  }

  let lean = 0;
  let crouch = 0;
  let bob = 0;
  if (e.dying > 0) lean = 1.45 * Math.min(1, 1 - (e.dying - SHRINK_TIME) / TOPPLE_TIME);
  else if (state === 'windup') { lean = -0.3 * Math.min(1, k * 2); crouch = 0.14 * k; }
  else if (state === 'charge') {
    e.beat += dt * 18;
    lean = 0.65;
    bob = Math.abs(Math.sin(e.beat)) * 0.16;
  } else if (state === 'recover') lean = -0.22 * Math.min(1, e.atk.t / 0.6); // jolts back upright
  else if (e.stun > 0) lean = -0.15;
  else if (walking) {
    e.beat += dt * 5.5;
    bob = Math.abs(Math.sin(e.beat)) * 0.09;
    e.mesh.rotation.z += Math.sin(e.beat) * 0.07;
  }
  e.lean += (lean - e.lean) * Math.min(1, dt * 14);
  e.mesh.rotation.x = e.lean;
  if (!(e.hop > 0)) e.position.y = bob * b;
  if (e.dying <= 0) e.mesh.scale.set(b * (1 + crouch * 0.5), b * (1 - crouch), b * (1 + crouch * 0.5));
}

function buildModel(kind) {
  const cfg = ENEMIES[kind];
  if (!cfg.modelHeight) return null;
  const anim = instantiate(cfg.model ?? kind, cfg.modelHeight, { cloneMaterials: true });
  if (!anim) return null;
  for (const m of anim.materials) {
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveIntensity = 0;
  }
  return { group: anim.root, mats: anim.materials, anim, baseScale: 1 };
}

function buildMesh(kind) {
  const model = buildModel(kind);
  if (model) return model;
  const cfg = ENEMIES[kind];
  const mat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0xb8b8bc, roughness: 1 });
  const g = new THREE.Group();
  if (kind === 'stalker') {
    // Hunched body, head that is mostly a round mouth.
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), mat);
    body.scale.set(1, 0.7, 1.2);
    body.position.y = 0.55;
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), mouthMat);
    mouth.position.set(0, 0.6, 0.62);
    g.add(body, mouth);
  } else if (kind === 'muffler') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), mat);
    body.scale.set(0.9, 1.1, 0.9);
    body.position.y = 0.55;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat);
    head.position.y = 1.15;
    g.add(body, head);
  } else {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 1, 10), mat);
    post.position.y = 0.5;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat);
    head.position.y = 1.2;
    g.add(post, head);
  }
  g.scale.setScalar(cfg.scale);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, mats: [mat], anim: null, baseScale: cfg.scale };
}

/** Pick the looping clip for the enemy's current state. */
function animate(e, dt) {
  const a = e.anim;
  if (!a) return;
  const slowMul = e.slowTime > 0 ? 1 - e.slow : 1;
  let frozen = false;
  if (e.dying > 0 || e.spawning > 0 || e.striking > 0) {
    // one-shot clip already playing
  } else if (e.stun > 0 && a.has('stunned')) {
    a.play('stunned', { fade: 0.15 });
  } else if (e.kind === 'stalker') {
    a.play('run', { fade: 0.15, timeScale: slowMul });
    frozen = e.stun > 0;
  } else if (e.kind === 'rammer') {
    const s = e.atk?.state; // paws the ground, then legs pump; pose() does the lean
    a.play('walk', { fade: 0.12, timeScale: s === 'charge' ? 3.4 : s === 'windup' ? 2.2 : slowMul });
    frozen = e.stun > 0;
  } else if (e.kind !== 'muffler' && a.has('walk')) {
    const moving = !e.atk || e.atk.state === 'chase';
    a.play('walk', { fade: 0.2, timeScale: moving ? slowMul : 0.3 });
    frozen = e.stun > 0;
  } else if (e.kind === 'muffler') {
    if (a.has('walk')) a.play('walk', { fade: 0.2, timeScale: (a.clipDuration('walk') / WALK_CYCLE.muffler) * slowMul });
    else a.play('slam', { fade: 0.2, timeScale: 0 }); // no walk clip: hold the slam's first frame, waddle in code
    frozen = e.stun > 0;
  }
  a.mixer.timeScale = frozen ? 0.15 : 1; // stunned without a stunned clip: nearly frozen
  if (e.kind === 'rammer' && e.dying > 0) a.mixer.timeScale = 0;
  a.mixer.update(dt);
  pose(e, dt);
}

function strike(e) {
  const a = e.anim;
  if (!a || e.striking > 0) return;
  let key = 'bite';
  if (e.kind === 'muffler') key = (e.strikeSide = !e.strikeSide) ? 'strikeL' : 'strikeR';
  const t = STRIKE_TIME[e.kind] ?? 0.6;
  if (a.play(key, { once: true, restart: true, fade: 0.05, timeScale: a.clipDuration(key) / t })) e.striking = t;
}

export function createEnemies(scene, events, vfx = null) {
  const list = [];
  const globs = []; // sludge spit in flight: { mesh, from, to, t, flight, atk, enemy }

  function hitPlayer(e, player) {
    const r = player.takeHit();
    if (r?.hit) {
      events.emit('playerHit', { enemy: e });
      vfx?.blood(player.position, e.position);
    }
    if (r?.blocked) {
      if (r.stunAttacker) e.stun = Math.max(e.stun, r.stunAttacker);
      events.emit('shieldBlock', { enemy: e });
    }
    return r;
  }

  const kidInRing = (player, at, radius) =>
    Math.hypot(player.position.x - at.x, player.position.z - at.z) <= radius + PLAYER.radius;

  /**
   * Special attack state machine. Returns true when it owns the enemy's movement this step
   * (standing to wind up / shoot, or charging), false to let the normal chase run.
   */
  function attackStep(e, atk, dt, player, colliders) {
    const s = e.atk;
    const pp = player.position;
    const dx = pp.x - e.position.x;
    const dz = pp.z - e.position.z;
    const d = Math.hypot(dx, dz) || 1e-6;
    const face = (dir) => { e.mesh.rotation.y = Math.atan2(dir.x, dir.z); };

    if (s.state === 'chase') {
      s.cd -= dt;
      const ready = s.cd <= 0 && d <= atk.trigger && (atk.type !== 'charge' || d > atk.min);
      if (ready) {
        s.state = 'windup';
        s.t = atk.windup;
        s.dir = { x: dx / d, z: dz / d };
        s.at = { x: pp.x, z: pp.z };
        face(s.dir);
        events.emit('enemyWindup', { enemy: e });
        if (atk.type === 'spit') vfx?.airTell('ring', s.at, s.dir, atk, atk.windup + atk.flight);
        else if (atk.type === 'burst') vfx?.airTell('ring', e.position, s.dir, atk, atk.windup);
        else if (atk.type === 'cone') vfx?.airTell('cone', e.position, s.dir, atk, atk.windup);
        else if (atk.type === 'charge') vfx?.airTell('lane', e.position, s.dir, atk, atk.windup);
        return true;
      }
      if (atk.keep && d <= atk.keep) { face({ x: dx / d, z: dz / d }); return true; } // hold range
      return false;
    }

    if (s.state === 'windup') {
      s.t -= dt;
      if (atk.type === 'burst') { // swell up before it bursts
        const k = 1 - s.t / atk.windup;
        e.mesh.scale.setScalar(e.baseScale * (1 + 0.18 * k + 0.04 * Math.sin(k * 40)));
      }
      if (s.t > 0) return true;
      e.mesh.scale.setScalar(e.baseScale);
      if (atk.type === 'spit') {
        const mesh = vfx?.projectileMesh(AIR_ORB, 0.22) ?? null;
        globs.push({ mesh, from: { x: e.position.x, z: e.position.z }, to: s.at, t: 0, atk, enemy: e });
        s.state = 'recover';
        s.t = 0.4;
      } else if (atk.type === 'burst') {
        vfx?.airWave('ring', e.position, s.dir, atk);
        if (kidInRing(player, e.position, atk.radius)) hitPlayer(e, player);
        s.state = 'recover';
        s.t = 0.6;
      } else if (atk.type === 'cone') {
        vfx?.airWave('cone', e.position, s.dir, atk);
        const kid = { alive: true, position: pp, radius: PLAYER.radius };
        if (hitsCone([kid], e.position, s.dir, atk.range, atk.angle).length) hitPlayer(e, player);
        s.state = 'recover';
        s.t = 0.6;
      } else if (atk.type === 'charge') {
        s.state = 'charge';
        s.travelled = 0;
        s.hitKid = false;
      }
      return true;
    }

    if (s.state === 'charge') {
      const step = atk.speed * dt;
      const bx = e.position.x + s.dir.x * step;
      const bz = e.position.z + s.dir.z * step;
      e.position.x = bx;
      e.position.z = bz;
      s.travelled += step;
      face(s.dir);
      if ((s.dust = (s.dust ?? 0) - dt) <= 0) {
        s.dust = 0.12;
        vfx?.airWave('lane', e.position, s.dir, { length: 2 });
        vfx?.special?.puff(e.position, { n: 5, radius: 0.9 });
      }
      if (!s.hitKid && d < e.radius + PLAYER.radius + 0.2) {
        s.hitKid = true;
        hitPlayer(e, player);
      }
      resolveCircleVsBoxes(e.position, e.radius, colliders);
      const pushed = Math.hypot(e.position.x - bx, e.position.z - bz);
      if (pushed > step * 0.5) { // rammed a wall / car: dazed
        e.stun = atk.wallStun;
        vfx?.airWave('ring', e.position, s.dir, { radius: 1.6 });
        events.emit('enemyStunned', { enemy: e });
        s.state = 'chase';
        s.cd = atk.cooldown;
      } else if (s.travelled >= atk.length) {
        s.state = 'recover';
        s.t = 0.6;
      }
      return true;
    }

    // recover
    s.t -= dt;
    if (s.t <= 0) {
      s.state = 'chase';
      s.cd = atk.cooldown;
    }
    return true;
  }

  function updateGlobs(dt, player) {
    for (let i = globs.length - 1; i >= 0; i--) {
      const g = globs[i];
      g.t += dt;
      const k = Math.min(1, g.t / g.atk.flight);
      if (g.mesh) {
        g.mesh.position.set(
          g.from.x + (g.to.x - g.from.x) * k,
          0.6 + Math.sin(k * Math.PI) * 3, // lobbed arc
          g.from.z + (g.to.z - g.from.z) * k,
        );
      }
      if (k < 1) continue;
      if (g.mesh) vfx.removeMesh(g.mesh);
      vfx?.airWave('ring', g.to, null, g.atk);
      if (kidInRing(player, g.to, g.atk.radius)) hitPlayer(g.enemy, player);
      globs.splice(i, 1);
    }
  }

  function spawn(kind, x, z) {
    const cfg = ENEMIES[kind];
    let e = list.find((o) => !o.alive && !(o.dying > 0) && o.kind === kind);
    if (!e) {
      const { group, mats, anim, baseScale } = buildMesh(kind);
      scene.add(group);
      group.rotation.order = 'YXZ'; // lean (x) and roll (z) stay local to where it faces
      e = { kind, mesh: group, mats, anim, baseScale, modelScale: baseScale, position: group.position };
      e.frostU = addFrostCoat(mats); // flute Frostbite frost crust on the skin (driven by e.frost)
      list.push(e);
    }
    e.frostU.uFrost.value = 0; // a reused enemy comes back without old frost
    e.frost = 0;
    Object.assign(e, {
      alive: true,
      dying: 0,
      baseScale: e.modelScale,
      static: false,
      boss: false,
      dome: 0,
      ccResist: 1,
      hp: cfg.hp,
      maxHp: cfg.hp,
      radius: cfg.radius,
      speed: cfg.speed,
      stun: 0,
      slow: 0,
      slowTime: 0,
      knockTime: 0,
      knockVel: { x: 0, z: 0 },
      flash: 0,
      root: 0,
      lure: null,
      hop: 0,
      home: null, // cage guards: {x, z, aggro}
      pinned: false, // never teleported after the kid, not counted by the spawner's cap
      spawning: 0,
      striking: 0,
      atk: cfg.attack ? { state: 'chase', cd: cfg.attack.cooldown * 0.5, t: 0 } : null,
    });
    e.position.set(x, 0, z);
    Object.assign(e, { lean: 0, beat: Math.random() * 6, lastX: x, lastZ: z });
    e.mesh.visible = true;
    e.mesh.scale.setScalar(e.baseScale);
    e.mesh.rotation.set(0, 0, 0);
    // Crawl out of the ground (no moving, no contact damage until it is up).
    if (e.anim?.has('spawn') && cfg.spawnTime) {
      e.spawning = cfg.spawnTime;
      e.anim.play('spawn', { once: true, restart: true, fade: 0, timeScale: e.anim.clipDuration('spawn') / cfg.spawnTime });
    }
    events.emit('enemySpawn', { enemy: e });
    return e;
  }

  events.on('kill', ({ enemy }) => {
    const a = enemy.anim;
    const t = DIE_TIME[enemy.kind];
    enemy.dying = SHRINK_TIME;
    if (t && a?.play('die', { once: true, restart: true, fade: 0.05, timeScale: a.clipDuration('die') / t })) {
      enemy.dying += t; // play the death pose first, then shrink away
      enemy.mesh.rotation.z = 0;
    } else if (enemy.kind === 'rammer') {
      enemy.dying += TOPPLE_TIME;
      enemy.mesh.rotation.z = 0;
    }
  });

  const tmp = new THREE.Vector3();

  /** A cage guard waiting at its post: the kid is far and it has not been hurt. */
  const idleGuard = (e, pp) => !!e.home && e.hp >= e.maxHp
    && Math.hypot(pp.x - e.home.x, pp.z - e.home.z) > e.home.aggro;

  function update(dt, player, colliders) {
    const pp = player.position;
    for (const e of list) {
      if (e.dying > 0) {
        e.dying -= dt;
        e.mesh.scale.setScalar(e.baseScale * Math.max(0.01, Math.min(1, e.dying / SHRINK_TIME)));
        animate(e, dt);
        if (e.dying <= 0) e.mesh.visible = false;
        continue;
      }
      if (e.frostU) { // flute Frostbite frost coat (fx/frostCoat.js), set by fx/elementVfx.js; minibosses too
        e.frostU.uFrost.value = e.frost > 0 ? e.frost : 0;
        e.frostU.uFrostBase.value = e.position.y;
        e.frostU.uFrostH.value = e.frostH || 1;
      }
      if (!e.alive || e.static) continue; // static: boss heart, driven by boss.js

      e.stun = Math.max(0, e.stun - dt);
      e.slowTime = Math.max(0, e.slowTime - dt);
      e.flash = Math.max(0, e.flash - dt);
      e.striking = Math.max(0, e.striking - dt);
      e.root = Math.max(0, e.root - dt);
      if (e.lure && (e.lure.t -= dt) <= 0) e.lure = null;
      if (e.hop > 0) { // launched by Tremor Line
        e.hop = Math.max(0, e.hop - dt);
        e.position.y = Math.sin((e.hop / 0.4) * Math.PI) * 1.1;
      }
      if (e.spawning > 0) {
        e.spawning = Math.max(0, e.spawning - dt);
        e.mesh.rotation.y = Math.atan2(pp.x - e.position.x, pp.z - e.position.z);
        animate(e, dt);
        continue;
      }

      if (e.atk && e.stun > 0 && (e.atk.state === 'windup' || e.atk.state === 'charge')) {
        e.atk.state = 'chase'; // stunned mid-move: it loses the attack
        e.atk.cd = ENEMIES[e.kind].attack.cooldown * 0.5;
        e.mesh.scale.setScalar(e.baseScale);
      }
      if (e.knockTime > 0) {
        const step = Math.min(dt, e.knockTime);
        e.knockTime -= step;
        e.position.x += e.knockVel.x * step;
        e.position.z += e.knockVel.z * step;
      } else if (e.stun === 0 && e.root === 0
        && !(e.atk && !e.lure && !idleGuard(e, pp) && attackStep(e, ENEMIES[e.kind].attack, dt, player, colliders))) {
        // taunted / charmed / lured, or a cage guard that has not seen the kid: walk there instead
        const goal = e.lure ?? (idleGuard(e, pp) ? e.home : null);
        tmp.set((goal ?? pp).x - e.position.x, 0, (goal ?? pp).z - e.position.z);
        const d = tmp.length();
        // Room maps: follow the flow field around walls (no-op on gray-box zones).
        if (!goal && d > 2) colliders.steer?.(e.position, tmp, d);
        if (d > (goal ? 0.3 : 1e-3)) {
          const speed = e.speed * (e.slowTime > 0 ? 1 - e.slow : 1);
          e.position.addScaledVector(tmp.divideScalar(d), Math.min(d, speed * dt));
          e.mesh.rotation.y = Math.atan2(tmp.x, tmp.z);
        }
      }

      // Contact damage, then the enemy bounces back a little.
      const dx = e.position.x - pp.x;
      const dz = e.position.z - pp.z;
      const dist = Math.hypot(dx, dz);
      if (!e.atk && dist < e.radius + PLAYER.radius && e.stun === 0 && !e.lure?.harmless) {
        strike(e);
        hitPlayer(e, player);
        const n = dist || 1;
        e.knockVel = { x: (dx / n) * 6, z: (dz / n) * 6 };
        e.knockTime = 0.2;
      }

      for (const m of e.mats) m.emissiveIntensity = e.flash > 0 ? 0.8 : 0;
      let wobble = e.stun > 0 && !e.anim?.has('stunned') ? Math.sin(e.stun * 30) * 0.15 : 0; // stunned wobble
      if (e.kind === 'muffler' && e.anim && !e.anim.has('walk') && e.stun === 0 && e.striking === 0) {
        e.waddle = (e.waddle || 0) + dt * 5;
        wobble = Math.sin(e.waddle) * 0.07; // heavy side-to-side walk
      }
      if (!e.anim?.has('walk') && (e.kind === 'leaker' || e.kind === 'woofer') && e.stun === 0) {
        e.waddle = (e.waddle || 0) + dt * (e.atk?.state === 'chase' ? 9 : 2);
        wobble = Math.sin(e.waddle) * 0.1; // drum / speaker rocks side to side as it shuffles
      }
      e.mesh.rotation.z = wobble;
      animate(e, dt);
    }
    updateGlobs(dt, player);

    // Separation so packs don't stack into one blob.
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive || a.static) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || b.static) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        a.position.x -= (dx / d) * push;
        a.position.z -= (dz / d) * push;
        b.position.x += (dx / d) * push;
        b.position.z += (dz / d) * push;
      }
    }
    for (const e of list) if (e.alive && !e.static) resolveCircleVsBoxes(e.position, e.radius, colliders);
  }

  /** Add a static target (boss heart) that combat can hit but enemy AI ignores. */
  function addStatic(e) {
    Object.assign(e, { static: true, stun: 0, slow: 0, slowTime: 0, knockTime: 0, knockVel: { x: 0, z: 0 }, flash: 0, dying: 0 });
    if (!list.includes(e)) list.push(e);
    return e;
  }

  function clear() {
    for (const g of globs) if (g.mesh) vfx.removeMesh(g.mesh);
    globs.length = 0;
    for (const e of list) {
      e.alive = false;
      e.dying = 0;
      e.mesh.visible = false;
    }
  }

  return {
    list,
    spawn,
    addStatic,
    hitPlayer,
    animate,
    attackStep, // the mini-boss borrows the charge
    update,
    clear,
    aliveCount: () => list.reduce((n, e) => n + (e.alive ? 1 : 0), 0),
    /** True inside a living mini-boss silence dome. */
    domed: (p) => list.some((e) => e.alive && e.dome && Math.hypot(e.position.x - p.x, e.position.z - p.z) <= e.dome),
    remove(e) {
      const i = list.indexOf(e);
      if (i >= 0) list.splice(i, 1);
    },
  };
}
