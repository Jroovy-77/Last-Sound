import * as THREE from 'three';
import { CAGES, SPECIALS, SKILLS, SKILL_LEVELS, CHORD_KEYS, PLAYER, STAGE_ROSTER } from '../config.js';
import { spreadSpots } from '../world/spots.js';
import { resolveCircleVsBoxes, pointBlocked } from '../world/level.js';
import { backGlow } from '../ui/hazeArt.js';
import { DUST } from '../fx/specialVfx.js';
import { FX_LAYER } from '../fx/outline.js';
import { createChestReveal } from '../fx/chestReveal.js';

// Three pages of music locked in treasure chests across the map. Coming close shuts a ring around the kid:
// kill everyone inside within CAGES.clearTime s -> the dust chains fall -> break the chest (the ring opens) ->
// the chest flies apart, the page floats out and its notes fly into the kid (fx/chestReveal.js) -> pick one of
// the current instrument's specials. Out of time: the ring drops, the
// guards vanish (no drops), and the chest waits for the kid to walk off and come back (fresh guards).

const GROW = 0.75; // s the ring takes to sweep out to CAGES.arena
const MAX_PICKS = 3; // specials a run can hold; later cages raise their level instead
const LAMP = 0xd9a35b;
const ARROWS = Object.fromEntries(Object.entries(CHORD_KEYS).map(([key, chord]) =>
  [chord, { ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓', ArrowLeft: '←' }[key]]));
const CARD = { guitar: ['#d9a35b', '217,163,91'], drum: ['#c0645a', '192,100,90'], flute: ['#8fb4c4', '143,180,196'] };
const TUNE = ['flt_c_legato', 'flt_am_legato', 'flt_f_legato', 'flt_g_legato'];

const baseGeo = new THREE.BoxGeometry(1.5, 0.75, 1.05);
const lidGeo = new THREE.CylinderGeometry(0.525, 0.525, 1.5, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
const strapGeo = new THREE.BoxGeometry(0.14, 0.8, 1.1);
const lidStrapGeo = new THREE.CylinderGeometry(0.555, 0.555, 0.14, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
const lockGeo = new THREE.BoxGeometry(0.26, 0.3, 0.1);
const edgeGeo = new THREE.RingGeometry(0.88, 1.08, 160, 1).rotateX(-Math.PI / 2);

/**
 * The ring's line on the ground (user, 18 Dec: make it soft on the eye): a thin hot core at radius 1
 * with a wide soft glow both sides, no hard edges, a slow shimmer running round it. Additive.
 */
function edgeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xffb35a) }, uCore: { value: new THREE.Color(0xffe6bf) }, uOpacity: { value: 0.8 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform vec3 uCore; uniform float uOpacity; uniform float uTime;
      varying vec2 vP;
      void main() {
        float r = length(vP);
        float d = r - 1.0;
        float core = exp(-d * d / (2.0 * 0.006 * 0.006));
        float halo = exp(-d * d / (2.0 * 0.03 * 0.03)) * (d < 0.0 ? 0.55 : 0.35); // a little more glow inside the ring
        float a = atan(vP.y, vP.x);
        float shimmer = 0.8 + 0.2 * sin(a * 24.0 - uTime * 2.0) * sin(a * 7.0 + uTime * 1.3);
        vec3 col = uColor * halo * shimmer + uCore * core;
        gl_FragColor = vec4(col * uOpacity, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
const chainGeo = new THREE.TorusGeometry(1.1, 0.06, 6, 24);
const wallGeo = new THREE.CylinderGeometry(1, 1, 1.6, 96, 1, true).translate(0, 0.8, 0);

/**
 * The ring wall as a curtain of light (user, 18 Dec: the old flat band looked cheap): bright at the
 * ground, fading up, thin streaks of light rising through it. Additive, scrolled upward (update()).
 */
let curtainTex = null;
function curtainTexture() {
  if (curtainTex) return curtainTex;
  const W = 512;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const streak = Array.from({ length: W }, () => 0);
  for (let i = 0; i < 70; i++) { // soft vertical streaks, different widths and strengths
    const x0 = Math.random() * W;
    const w = 1 + Math.random() * 4;
    const k = 0.3 + Math.random() * 0.7;
    for (let x = Math.floor(x0 - w * 3); x <= x0 + w * 3; x++) streak[(x + W) % W] = Math.max(streak[(x + W) % W], k * Math.exp(-(((x - x0) / w) ** 2)));
  }
  for (let y = 0; y < H; y++) {
    const up = 1 - y / (H - 1); // 0 at the bottom row (flipY), 1 at the top
    for (let x = 0; x < W; x++) {
      const seg = 0.55 + 0.45 * Math.sin(y / H * Math.PI * 2 * 3 + streak[x] * 4); // streaks break into dashes as they rise
      const a = 0.28 + streak[x] * seg * 0.85; // no height fade here: this layer scrolls (curtainFade holds still)
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, Math.round(255 * a));
    }
  }
  g.putImageData(img, 0, 0);
  curtainTex = new THREE.CanvasTexture(c);
  curtainTex.wrapS = curtainTex.wrapT = THREE.RepeatWrapping;
  curtainTex.repeat.set(3, 1);
  return curtainTex;
}

/**
 * Height fade of the curtain, still while the streaks scroll (user, 18 Dec: the top showed a hard
 * edge, the scrolled bright foot wrapped round to the top): full at the foot, smoothly 0 at the top.
 */
let fadeTex = null;
function curtainFade() {
  if (fadeTex) return fadeTex;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 128, 0, 0); // canvas bottom = wall foot
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    const v = (1 - u) ** 2 * (3 - 2 * (1 - u)) * (1 - u) ** 0.6; // smooth, long tail, exactly 0 at the top
    grad.addColorStop(u, `rgb(${Math.round(255 * v)},${Math.round(255 * v)},${Math.round(255 * v)})`);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  fadeTex = new THREE.CanvasTexture(c);
  fadeTex.wrapT = THREE.ClampToEdgeWrapping;
  return fadeTex;
}
const wood = new THREE.MeshStandardMaterial({ color: 0x7a4f2a, roughness: 0.85 });
const brass = new THREE.MeshStandardMaterial({ color: 0xc99a45, roughness: 0.5, metalness: 0.4, emissive: 0x3a2a10 });
const chainMat = new THREE.MeshStandardMaterial({ color: DUST, roughness: 1 });

function buildChest() {
  const root = new THREE.Group();
  const box = new THREE.Group();
  box.rotation.y = Math.PI / 4; // front faces the camera
  const add = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  add(box, baseGeo, wood, 0, 0.38, 0).userData.part = 'base'; // breaks into planks (fx/chestReveal.js)
  add(box, lidGeo, wood, 0, 0.76, 0).userData.part = 'lid';
  for (const x of [-0.5, 0.5]) {
    add(box, strapGeo, brass, x, 0.38, 0);
    add(box, lidStrapGeo, brass, x, 0.76, 0);
  }
  add(box, lockGeo, brass, 0, 0.66, 0.55);
  const chains = new THREE.Group();
  for (const [y, tilt] of [[0.45, 0.2], [0.8, -0.25]]) add(chains, chainGeo, chainMat, 0, y, 0).rotation.set(Math.PI / 2 + tilt, 0, 0);
  root.add(box, chains);
  return { root, chains };
}

export function createCages({ scene, level, enemies, player, events, vfx, combat, levelUp, audio, zone, camera, freeSpots = null }) {
  const roster = STAGE_ROSTER[zone] ?? ['stalker']; // guards only from this stage's monsters
  const spots = freeSpots?.map(([x, z]) => ({ x, z }))
    ?? spreadSpots(level, CAGES.count, { minSpawnDist: CAGES.minSpawnDist, minGap: CAGES.minGap });
  const fx = vfx.special;
  const reveal = createChestReveal(scene, vfx.kit);

  const list = spots.map((spot, i) => {
    const { root, chains } = buildChest();
    root.position.set(spot.x, 0, spot.z);
    scene.add(root);
    const wall = new THREE.Mesh(wallGeo, new THREE.MeshBasicMaterial({
      map: curtainTexture().clone(), alphaMap: curtainFade(), color: 0xff9440, transparent: true, opacity: 1, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    }));
    wall.material.map.needsUpdate = true;
    wall.layers.set(FX_LAYER);
    const edge = new THREE.Mesh(edgeGeo, edgeMaterial());
    edge.position.y = 0.11;
    edge.layers.set(FX_LAYER);
    wall.add(edge);
    wall.position.set(spot.x, 0, spot.z);
    wall.scale.set(CAGES.arena, 1, CAGES.arena);
    wall.visible = false;
    scene.add(wall);
    return {
      x: spot.x, z: spot.z, root, chains, wall, inside: false, guards: null, target: null,
      state: 'locked', // locked -> open (chains gone, breakable) -> broken
      reinforce: CAGES.reinforce.every, extra: 0, grow: GROW, note: i, noteTime: i * 0.3, glow: 0, timer: 0, rearm: true,
    };
  });

  function guard(c, kind, r) {
    let at = { x: c.x, z: c.z };
    for (let i = 0; i < 12; i++) { // a spot the kid can walk to
      const a = Math.random() * Math.PI * 2;
      at = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
      if (!pointBlocked(at.x, at.z, 0.6, level.colliders)) break;
    }
    resolveCircleVsBoxes(at, 0.6, level.colliders);
    const e = enemies.spawn(kind, at.x, at.z);
    e.pinned = true;
    e.home = { x: at.x, z: at.z, aggro: CAGES.aggro };
    // the body may be reused after it dies: remember which life this was
    c.guards.push({ e, home: e.home });
  }

  const guardsAlive = (c) => c.guards.some((g) => g.e.alive && g.e.home === g.home);

  function post(c) {
    c.guards = [];
    const n = CAGES.guards[0] + Math.floor(Math.random() * (CAGES.guards[1] - CAGES.guards[0] + 1));
    for (let i = 0; i < n; i++) guard(c, i % 4 === 3 ? (roster[1] ?? roster[0]) : roster[0], 2.5 + Math.random() * (CAGES.guardRadius - 3));
  }

  function open(c) {
    if (c.inside) events.emit('cageClear', { at: c });
    c.state = 'open';
    c.root.remove(c.chains);
    fx.puff(c, { n: 28, radius: 1.4, y: 0.9 });
    fx.ring(c, 2.2, { color: LAMP, life: 0.6, opacity: 0.6 });
    // a target like the boss heart: attacks lock on and break it
    c.target = enemies.addStatic({
      kind: 'cage', cage: c, alive: true, hp: CAGES.hp, maxHp: CAGES.hp, radius: 1.1,
      position: c.root.position, mesh: c.root, mats: [], anim: null, baseScale: 1, ccResist: 0,
    });
  }

  function cards() {
    const { skills, instruments } = combat;
    const inst = instruments.current;
    const owned = Object.keys(SPECIALS).filter((id) => skills.isUnlocked(id));
    let ids = Object.keys(SPECIALS).filter((id) => SPECIALS[id].instrument === inst && !skills.isUnlocked(id));
    let upgrade = false;
    if (owned.length >= MAX_PICKS || !ids.length) {
      ids = owned.filter((id) => skills.level(id) < SKILL_LEVELS.max);
      upgrade = true;
    }
    return ids.sort(() => Math.random() - 0.5).slice(0, 3).map((id) => {
      const [color, rgb] = CARD[SPECIALS[id].instrument];
      return {
        kind: 'inst', id, color, glow: backGlow(rgb),
        title: upgrade ? `${SKILLS[id].name} Lv${skills.level(id) + 1}` : SKILLS[id].name,
        desc: `${SPECIALS[id].instrument} · ${SKILLS[id].keys.map((k) => ARROWS[k]).join(' ')}`,
        apply: () => (upgrade ? skills.upgrade(id) : skills.unlock(id)),
      };
    });
  }

  /** Out of time: drop the ring, the guards fade away (no drops), reset for a retry. */
  function fail(c) {
    c.inside = false;
    c.wall.visible = false;
    fx.ring(c, CAGES.arena, { color: 0x8a8070, r0: CAGES.arena, life: 0.6, opacity: 0.5 });
    for (const g of c.guards ?? []) {
      if (!g.e.alive || g.e.home !== g.home) continue;
      g.e.alive = false;
      g.e.dying = 0.4; // shrinks away (enemies.js), no kill event
      fx.puff(g.e.position, { n: 8, radius: 0.5, y: 0.6 });
    }
    c.guards = null;
    c.extra = 0;
    c.reinforce = CAGES.reinforce.every;
    c.rearm = false;
    events.emit('cageFail', { at: c });
  }

  /** Pull a body back inside the ring. */
  function keepIn(c, pos, r) {
    const d = Math.hypot(pos.x - c.x, pos.z - c.z);
    const max = CAGES.arena - r;
    if (d <= max) return;
    pos.x = c.x + ((pos.x - c.x) * max) / d;
    pos.z = c.z + ((pos.z - c.z) * max) / d;
    resolveCircleVsBoxes(pos, r, level.colliders);
  }

  // free chests: no guards, no ring, breakable from the start
  if (freeSpots) for (const c of list) { c.guards = []; open(c); }

  events.on('kill', ({ enemy }) => {
    const c = enemy.cage;
    if (!c || !list.includes(c) || c.state === 'broken') return;
    c.state = 'broken';
    if (c.inside) events.emit('cageBroken', { at: c });
    c.inside = false;
    c.wall.visible = false;
    // the chest flies apart, the page rises, its notes fly into the kid, then the cards; main.js
    // turns it into a short camera shot (chestShot)
    events.emit('chestBurst', { at: { x: c.x, z: c.z } });
    reveal.burst(c.root, c, player, () => {
      const offer = cards();
      if (offer.length) levelUp.offer(offer, 'A page of music · choose one');
    });
    fx.puff(c, { n: 26, radius: 1.6, y: 0.6 });
  });

  return {
    list,
    /** True while a ring is shut: no stray spawns then. */
    get locked() { return list.some((c) => c.inside); },
    /** The ring being fought (quest tracker): s left of CAGES.clearTime and monsters still in it; null when none. */
    get active() {
      const c = list.find((o) => o.inside && o.state !== 'broken' && o.guards);
      if (!c) return null;
      if (c.state === 'open') return { phase: 'break' }; // cleared: now break the chest
      const left = enemies.list.filter((e) => e.alive && !e.static
        && Math.hypot(e.position.x - c.x, e.position.z - c.z) <= CAGES.arena).length;
      return { time: Math.max(0, c.timer), total: CAGES.clearTime, left };
    },
    /** The chest reveal alone: also runs during its camera shot, while the world waits. */
    reveal(dt) { reveal.update(dt, camera); },
    update(dt) {
      reveal.update(dt, camera);
      for (const c of list) {
        const d = Math.hypot(player.position.x - c.x, player.position.z - c.z);
        if (c.state !== 'broken') {
          if (!c.rearm && d > CAGES.trigger + CAGES.rearm) c.rearm = true; // walked off after a fail
          if (!c.guards && d < 30 && c.rearm) post(c);
          // one ring at a time: overlapping rings could hold the kid away from both chests
          if (!freeSpots && !c.inside && c.rearm && c.guards && d < CAGES.trigger && !list.some((o) => o.inside)) {
            c.inside = true;
            c.timer = c.state === 'locked' ? CAGES.clearTime : 0;
            if (c.timer) events.emit('cageStart', { at: c });
            c.wall.visible = true;
            c.grow = 0; // the curtain sweeps out from the chest (update below)
            fx.ring(c, 2.5, { color: 0xffe2a8, r0: 0.5, life: 0.35, opacity: 0.9 });
            fx.motes(c, { n: 14, color: LAMP, radius: 1, y: 0.6, rise: 2 });
          }
          if (c.inside) {
            keepIn(c, player.position, PLAYER.radius);
            for (const g of c.guards) if (g.e.alive && g.e.home === g.home) keepIn(c, g.e.position, g.e.radius);
            if (c.grow < GROW) { // opening: out from the chest fast, easing; the curtain rises as it goes
              c.grow = Math.min(GROW, c.grow + dt);
              const k = 1 - (1 - c.grow / GROW) ** 3;
              const r = 1.2 + (CAGES.arena - 1.2) * k;
              c.wall.scale.set(r, 0.15 + 0.85 * k, r);
              c.wall.children[0].material.uniforms.uOpacity.value = 0.8 + 0.9 * (1 - k); // the edge burns bright while it moves
              for (let i = 0; i < 6; i++) { // sparks thrown off the moving front
                const a = Math.random() * Math.PI * 2;
                fx.motes({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r }, { n: 1, color: 0xffd28a, radius: 0.1, y: 0.15, rise: 1.2 + 1.5 * (1 - k) });
              }
              if (c.grow >= GROW) fx.ring(c, CAGES.arena, { color: 0xffe2a8, r0: CAGES.arena - 0.6, life: 0.4, opacity: 0.8 }); // settles with a ripple
            }
            const now = performance.now() / 1000;
            c.wall.material.map.offset.set(now * 0.02, -now * 0.35); // the light drifts round and rises
            c.wall.children[0].material.uniforms.uTime.value = now;
            c.wall.material.opacity = 1 + Math.sin(now * 2.5) * 0.15;
            if (Math.random() < dt * 30) { // sparks rising off the foot of the curtain
              const a = Math.random() * Math.PI * 2;
              fx.motes({ x: c.x + Math.cos(a) * CAGES.arena, z: c.z + Math.sin(a) * CAGES.arena }, { n: 1, color: LAMP, radius: 0.1, y: 0.2, rise: 1.4 });
            }
          }
          // faint music through the fog: the only way to find them
          if (d < CAGES.hearRange && (c.noteTime -= dt) <= 0) {
            c.noteTime = 0.85;
            audio.play(TUNE[c.note++ % TUNE.length], { at: c, gain: 0.45 * (1 - d / CAGES.hearRange), wet: 1.8 });
          }
          if ((c.glow -= dt) <= 0) {
            c.glow = 0.3;
            fx.motes(c, { n: 2, color: LAMP, radius: 0.4, y: 1.8, rise: 0.6 });
          }
          // the chest is solid
          if (d < 1.1 + PLAYER.radius && d > 0.01) {
            const k = (1.1 + PLAYER.radius) / d;
            player.position.x = c.x + (player.position.x - c.x) * k;
            player.position.z = c.z + (player.position.z - c.z) * k;
          }
        }
        if (c.state !== 'locked' || !c.guards) continue;
        if (c.inside && (c.timer -= dt) <= 0) { fail(c); continue; }

        const r = CAGES.reinforce;
        if (d < CAGES.aggro && c.extra < r.max && (c.reinforce -= dt) <= 0) {
          c.reinforce = r.every;
          for (let i = 0; i < r.count; i++, c.extra++) guard(c, roster[0], CAGES.guardRadius - 0.5);
        }
        const crowded = enemies.list.some((e) => e.alive && !e.static
          && Math.hypot(e.position.x - c.x, e.position.z - c.z) <= CAGES.arena);
        if (!crowded && !guardsAlive(c)) open(c);
      }
    },
    dispose() {
      for (const c of list) {
        scene.remove(c.root, c.wall);
        c.wall.material.map.dispose();
        c.wall.material.dispose();
        c.wall.children[0].material.dispose();
        if (c.target) enemies.remove(c.target);
      }
      list.length = 0;
      reveal.clear();
    },
  };
}
