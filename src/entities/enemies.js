import * as THREE from 'three';
import { ENEMIES, PLAYER } from '../config.js';
import { resolveCircleVsBoxes } from '../world/level.js';
import { instantiate } from './models.js';

// Prototype enemies: Tripo models (placeholder meshes if a GLB is missing) + chase AI + contact damage.
// Phase 5 adds telegraphs (spawn → chase → telegraph → attack) and the Muffler silence dome.

// Seconds each one-shot attack clip is squeezed into (clips are 2 s, too slow for contact hits).
const STRIKE_TIME = { stalker: 0.6, muffler: 0.8 };
// Seconds per walk loop at full speed, and the time the death clip is squeezed into (animation-handoff.md).
const WALK_CYCLE = { muffler: 1.6 };
const DIE_TIME = { stalker: 0.4, muffler: 0.8 };
const SHRINK_TIME = 0.15;

function buildModel(kind) {
  const cfg = ENEMIES[kind];
  if (!cfg.modelHeight) return null;
  const anim = instantiate(kind, cfg.modelHeight, { cloneMaterials: true });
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
  } else if (e.kind === 'muffler') {
    if (a.has('walk')) a.play('walk', { fade: 0.2, timeScale: (a.clipDuration('walk') / WALK_CYCLE.muffler) * slowMul });
    else a.play('slam', { fade: 0.2, timeScale: 0 }); // no walk clip: hold the slam's first frame, waddle in code
    frozen = e.stun > 0;
  }
  a.mixer.timeScale = frozen ? 0.15 : 1; // stunned without a stunned clip: nearly frozen
  a.mixer.update(dt);
}

function strike(e) {
  const a = e.anim;
  if (!a || e.striking > 0) return;
  let key = 'bite';
  if (e.kind === 'muffler') key = (e.strikeSide = !e.strikeSide) ? 'strikeL' : 'strikeR';
  const t = STRIKE_TIME[e.kind] ?? 0.6;
  if (a.play(key, { once: true, restart: true, fade: 0.05, timeScale: a.clipDuration(key) / t })) e.striking = t;
}

export function createEnemies(scene, events) {
  const list = [];

  function spawn(kind, x, z) {
    const cfg = ENEMIES[kind];
    let e = list.find((o) => !o.alive && !(o.dying > 0) && o.kind === kind);
    if (!e) {
      const { group, mats, anim, baseScale } = buildMesh(kind);
      scene.add(group);
      e = { kind, mesh: group, mats, anim, baseScale, position: group.position };
      list.push(e);
    }
    Object.assign(e, {
      alive: true,
      dying: 0,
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
      spawning: 0,
      striking: 0,
    });
    e.position.set(x, 0, z);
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
    }
  });

  const tmp = new THREE.Vector3();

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
      if (!e.alive) continue;

      e.stun = Math.max(0, e.stun - dt);
      e.slowTime = Math.max(0, e.slowTime - dt);
      e.flash = Math.max(0, e.flash - dt);
      e.striking = Math.max(0, e.striking - dt);
      if (e.spawning > 0) {
        e.spawning = Math.max(0, e.spawning - dt);
        e.mesh.rotation.y = Math.atan2(pp.x - e.position.x, pp.z - e.position.z);
        animate(e, dt);
        continue;
      }

      if (e.knockTime > 0) {
        const step = Math.min(dt, e.knockTime);
        e.knockTime -= step;
        e.position.x += e.knockVel.x * step;
        e.position.z += e.knockVel.z * step;
      } else if (e.stun === 0) {
        tmp.set(pp.x - e.position.x, 0, pp.z - e.position.z);
        const d = tmp.length();
        // Room maps: follow the flow field around walls (no-op on gray-box zones).
        if (d > 2) colliders.steer?.(e.position, tmp, d);
        if (d > 1e-3) {
          const speed = e.speed * (e.slowTime > 0 ? 1 - e.slow : 1);
          e.position.addScaledVector(tmp.divideScalar(d), Math.min(d, speed * dt));
          e.mesh.rotation.y = Math.atan2(tmp.x, tmp.z);
        }
      }

      // Contact damage, then the enemy bounces back a little.
      const dx = e.position.x - pp.x;
      const dz = e.position.z - pp.z;
      const dist = Math.hypot(dx, dz);
      if (dist < e.radius + PLAYER.radius && e.stun === 0) {
        strike(e);
        const r = player.takeHit();
        if (r?.hit) events.emit('playerHit', { enemy: e });
        if (r?.blocked) {
          if (r.stunAttacker) e.stun = Math.max(e.stun, r.stunAttacker);
          events.emit('shieldBlock', { enemy: e });
        }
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
      e.mesh.rotation.z = wobble;
      animate(e, dt);
    }

    // Separation so packs don't stack into one blob.
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive) continue;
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
    for (const e of list) if (e.alive) resolveCircleVsBoxes(e.position, e.radius, colliders);
  }

  function clear() {
    for (const e of list) {
      e.alive = false;
      e.dying = 0;
      e.mesh.visible = false;
    }
  }

  return {
    list,
    spawn,
    update,
    clear,
    aliveCount: () => list.reduce((n, e) => n + (e.alive ? 1 : 0), 0),
  };
}
