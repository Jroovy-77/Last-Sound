import * as THREE from 'three';
import { CAGES, SPECIALS, SKILLS, SKILL_LEVELS, CHORD_KEYS, PLAYER, STAGE_ROSTER } from '../config.js';
import { spreadSpots } from '../world/spots.js';
import { resolveCircleVsBoxes, pointBlocked } from '../world/level.js';
import { backGlow } from '../ui/hazeArt.js';
import { DUST } from '../fx/specialVfx.js';
import { FX_LAYER } from '../fx/outline.js';

// Three pages of music locked in treasure chests across the map. Coming close shuts a ring around the kid:
// kill everyone inside within CAGES.clearTime s -> the dust chains fall -> break the chest (the ring opens) ->
// the page floats out -> pick one of the current instrument's specials. Out of time: the ring drops, the
// guards vanish (no drops), and the chest waits for the kid to walk off and come back (fresh guards).

const MAX_PICKS = 3; // specials a run can hold; later cages raise their level instead
const LAMP = 0xd9a35b;
const ARROWS = Object.fromEntries(Object.entries(CHORD_KEYS).map(([key, chord]) =>
  [chord, { ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓', ArrowLeft: '←' }[key]]));
const CARD = { guitar: ['#d9a35b', '217,163,91'], drum: ['#c0645a', '192,100,90'], flute: ['#8fb4c4', '143,180,196'] };
const TUNE = ['flt_c_legato', 'flt_am_legato', 'flt_f_legato', 'flt_g_legato'];

const PAGE_RISE = 1.6; // seconds the page floats up before the cards open
const baseGeo = new THREE.BoxGeometry(1.5, 0.75, 1.05);
const lidGeo = new THREE.CylinderGeometry(0.525, 0.525, 1.5, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
const strapGeo = new THREE.BoxGeometry(0.14, 0.8, 1.1);
const lidStrapGeo = new THREE.CylinderGeometry(0.555, 0.555, 0.14, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
const lockGeo = new THREE.BoxGeometry(0.26, 0.3, 0.1);
const edgeGeo = new THREE.RingGeometry(0.975, 1, 96).rotateX(-Math.PI / 2);
const chainGeo = new THREE.TorusGeometry(1.1, 0.06, 6, 24);
const sheetGeo = new THREE.PlaneGeometry(0.72, 0.95);
const wallGeo = new THREE.CylinderGeometry(1, 1, 1.1, 64, 1, true).translate(0, 0.55, 0);
const wood = new THREE.MeshStandardMaterial({ color: 0x7a4f2a, roughness: 0.85 });
const brass = new THREE.MeshStandardMaterial({ color: 0xc99a45, roughness: 0.5, metalness: 0.4, emissive: 0x3a2a10 });
const chainMat = new THREE.MeshStandardMaterial({ color: DUST, roughness: 1 });

/** A yellowed page with two staves and a few notes, painted once. */
let sheetMat = null;
function sheetMaterial() {
  if (sheetMat) return sheetMat;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 168;
  const g = c.getContext('2d');
  g.fillStyle = '#e8dcc0';
  g.fillRect(0, 0, 128, 168);
  g.strokeStyle = g.fillStyle = '#3a2f22';
  g.lineWidth = 1.5;
  for (const top of [34, 100]) {
    for (let i = 0; i < 5; i++) g.fillRect(10, top + i * 8, 108, 1.5);
    [28, 54, 80, 104].forEach((x, i) => {
      const y = top + [28, 12, 20, 4][(i + (top > 50 ? 1 : 0)) % 4];
      g.beginPath();
      g.ellipse(x, y, 7, 5, -0.4, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x + 5, y - 26, 2.5, 26);
    });
  }
  sheetMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.DoubleSide });
  sheetMat.map.colorSpace = THREE.SRGBColorSpace;
  return sheetMat;
}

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
  add(box, baseGeo, wood, 0, 0.38, 0);
  add(box, lidGeo, wood, 0, 0.76, 0);
  for (const x of [-0.5, 0.5]) {
    add(box, strapGeo, brass, x, 0.38, 0);
    add(box, lidStrapGeo, brass, x, 0.76, 0);
  }
  add(box, lockGeo, brass, 0, 0.66, 0.55);
  const chains = new THREE.Group();
  for (const [y, tilt] of [[0.45, 0.2], [0.8, -0.25]]) add(chains, chainGeo, chainMat, 0, y, 0).rotation.set(Math.PI / 2 + tilt, 0, 0);
  root.add(box, chains);
  const sheet = new THREE.Mesh(sheetGeo, sheetMaterial()); // inside the chest until it breaks
  sheet.visible = false;
  return { root, chains, sheet };
}

export function createCages({ scene, level, enemies, player, events, vfx, combat, levelUp, audio, zone, freeSpots = null }) {
  const roster = STAGE_ROSTER[zone] ?? ['stalker']; // guards only from this stage's monsters
  const spots = freeSpots?.map(([x, z]) => ({ x, z }))
    ?? spreadSpots(level, CAGES.count, { minSpawnDist: CAGES.minSpawnDist, minGap: CAGES.minGap });
  const fx = vfx.special;

  const list = spots.map((spot, i) => {
    const { root, chains, sheet } = buildChest();
    root.position.set(spot.x, 0, spot.z);
    sheet.position.set(spot.x, 0.6, spot.z); // outside the chest group: it stays when the chest is gone
    scene.add(root, sheet);
    const wall = new THREE.Mesh(wallGeo, new THREE.MeshBasicMaterial({
      color: LAMP, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
    }));
    wall.layers.set(FX_LAYER);
    const edge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0.85, depthWrite: false }));
    edge.position.y = 0.12;
    edge.layers.set(FX_LAYER);
    wall.add(edge);
    wall.position.set(spot.x, 0, spot.z);
    wall.scale.set(CAGES.arena, 1, CAGES.arena);
    wall.visible = false;
    scene.add(wall);
    return {
      x: spot.x, z: spot.z, root, chains, sheet, wall, inside: false, rising: 0, guards: null, target: null,
      state: 'locked', // locked -> open (chains gone, breakable) -> broken
      reinforce: CAGES.reinforce.every, extra: 0, note: i, noteTime: i * 0.3, glow: 0, timer: 0, rearm: true,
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
    scene.remove(c.root); // the chest bursts apart
    c.sheet.visible = true;
    c.rising = PAGE_RISE;
    fx.debris(c, { n: 24, radius: 0.9 });
    fx.puff(c, { n: 30, radius: 1.6, y: 0.8 });
    fx.motes(c, { n: 24, color: LAMP, radius: 0.8, rise: 1.8 });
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
    update(dt) {
      for (const c of list) {
        if (c.rising > 0) { // the page floats out of the broken chest, then the cards open
          c.rising -= dt;
          const k = 1 - Math.max(0, c.rising) / PAGE_RISE;
          c.sheet.position.y = 0.6 + 2 * (1 - (1 - k) ** 2);
          c.sheet.rotation.y = Math.PI / 4 + (1 - k) ** 2 * Math.PI * 4; // ends facing the camera
          if (c.rising <= 0) {
            scene.remove(c.sheet);
            const offer = cards();
            if (offer.length) levelUp.offer(offer, 'A page of music · choose one');
          }
        }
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
            fx.ring(c, CAGES.arena, { color: LAMP, r0: 1, life: 0.6, opacity: 0.7 });
          }
          if (c.inside) {
            keepIn(c, player.position, PLAYER.radius);
            for (const g of c.guards) if (g.e.alive && g.e.home === g.home) keepIn(c, g.e.position, g.e.radius);
            c.wall.material.opacity = 0.28 + Math.sin(performance.now() / 400) * 0.06;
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
        scene.remove(c.root, c.sheet, c.wall);
        c.wall.material.dispose();
        c.wall.children[0].material.dispose();
        if (c.target) enemies.remove(c.target);
      }
      list.length = 0;
    },
  };
}
