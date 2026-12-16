import * as THREE from 'three';
import { CAGES, SPECIALS, SKILLS, SKILL_LEVELS, CHORD_KEYS, PLAYER, STAGE_ROSTER } from '../config.js';
import { spreadSpots } from '../world/spots.js';
import { resolveCircleVsBoxes } from '../world/level.js';
import { backGlow } from '../ui/hazeArt.js';
import { DUST } from '../fx/specialVfx.js';

// Three musicians locked in cages across the map. Guards camp around each; kill everyone near ->
// the dust chains fall -> break the cage -> pick one of the current instrument's specials.
// The musician only unlocks the skill: no following, no other role.

const MAX_PICKS = 3; // specials a run can hold; later cages raise their level instead
const LAMP = 0xd9a35b;
const ARROWS = Object.fromEntries(Object.entries(CHORD_KEYS).map(([key, chord]) =>
  [chord, { ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓', ArrowLeft: '←' }[key]]));
const CARD = { guitar: ['#d9a35b', '217,163,91'], drum: ['#c0645a', '192,100,90'], flute: ['#8fb4c4', '143,180,196'] };
const TUNE = ['flt_c_legato', 'flt_am_legato', 'flt_f_legato', 'flt_g_legato'];

const barGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.8, 6);
const plateGeo = new THREE.CylinderGeometry(1.05, 1.1, 0.14, 16);
const chainGeo = new THREE.TorusGeometry(1.08, 0.06, 6, 24);
const bodyGeo = new THREE.CapsuleGeometry(0.24, 0.45, 4, 10);
const headGeo = new THREE.SphereGeometry(0.19, 12, 10);
const iron = new THREE.MeshStandardMaterial({ color: 0x3b3833, roughness: 0.8 });
const chainMat = new THREE.MeshStandardMaterial({ color: DUST, roughness: 1 });
const musicianMat = new THREE.MeshStandardMaterial({ color: 0x9a7b55, roughness: 0.9, emissive: LAMP, emissiveIntensity: 0.25 });

function buildCage() {
  const root = new THREE.Group();
  const bars = new THREE.Group();
  const add = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(bars, barGeo, iron, Math.cos(a) * 0.95, 0.95, Math.sin(a) * 0.95);
  }
  add(bars, plateGeo, iron, 0, 0.07, 0);
  add(bars, plateGeo, iron, 0, 1.92, 0);
  const chains = new THREE.Group();
  for (const [y, tilt] of [[0.7, 0.25], [1.25, -0.3]]) add(chains, chainGeo, chainMat, 0, y, 0).rotation.set(Math.PI / 2 + tilt, 0, 0);
  const musician = new THREE.Group();
  add(musician, bodyGeo, musicianMat, 0, 0.6, 0);
  add(musician, headGeo, musicianMat, 0, 1.22, 0);
  root.add(bars, chains);
  return { root, chains, musician };
}

export function createCages({ scene, level, enemies, player, events, vfx, combat, levelUp, audio, zone }) {
  const roster = STAGE_ROSTER[zone] ?? ['stalker']; // guards only from this stage's monsters
  const spots = spreadSpots(level, CAGES.count, { minSpawnDist: CAGES.minSpawnDist, minGap: CAGES.minGap });
  const fx = vfx.special;

  const list = spots.map((spot, i) => {
    const { root, chains, musician } = buildCage();
    root.position.set(spot.x, 0, spot.z);
    musician.position.copy(root.position);
    scene.add(root, musician);
    return {
      x: spot.x, z: spot.z, root, chains, musician, guards: null, target: null,
      state: 'locked', // locked -> open (chains gone, breakable) -> broken
      reinforce: CAGES.reinforce.every, extra: 0, note: i, noteTime: i * 0.3, glow: 0,
    };
  });

  function guard(c, kind, r) {
    const a = Math.random() * Math.PI * 2;
    const at = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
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

  events.on('kill', ({ enemy }) => {
    const c = enemy.cage;
    if (!c || !list.includes(c) || c.state === 'broken') return;
    c.state = 'broken';
    fx.debris(c, { n: 24, radius: 0.9 });
    fx.puff(c, { n: 30, radius: 1.6, y: 0.8 });
    fx.motes(c, { n: 24, color: LAMP, radius: 0.8, rise: 1.8 });
    const offer = cards();
    if (offer.length) levelUp.offer(offer, 'A musician is free · choose one');
  });

  return {
    list,
    update(dt) {
      for (const c of list) {
        const d = Math.hypot(player.position.x - c.x, player.position.z - c.z);
        if (c.state !== 'broken') {
          if (!c.guards && d < 30) post(c);
          // faint music through the fog: the only way to find them
          if (d < CAGES.hearRange && (c.noteTime -= dt) <= 0) {
            c.noteTime = 0.85;
            audio.play(TUNE[c.note++ % TUNE.length], { at: c, gain: 0.45 * (1 - d / CAGES.hearRange), wet: 1.8 });
          }
          if ((c.glow -= dt) <= 0) {
            c.glow = 0.3;
            fx.motes(c, { n: 2, color: LAMP, radius: 0.4, y: 1.8, rise: 0.6 });
          }
          // the cage is solid
          if (d < 1.1 + PLAYER.radius && d > 0.01) {
            const k = (1.1 + PLAYER.radius) / d;
            player.position.x = c.x + (player.position.x - c.x) * k;
            player.position.z = c.z + (player.position.z - c.z) * k;
          }
        }
        if (c.state !== 'locked' || !c.guards) continue;

        const r = CAGES.reinforce;
        if (d < CAGES.aggro && c.extra < r.max && (c.reinforce -= dt) <= 0) {
          c.reinforce = r.every;
          for (let i = 0; i < r.count; i++, c.extra++) guard(c, roster[0], CAGES.guardRadius - 0.5);
        }
        const crowded = enemies.list.some((e) => e.alive && !e.static
          && Math.hypot(e.position.x - c.x, e.position.z - c.z) <= CAGES.guardRadius);
        if (!crowded && !guardsAlive(c)) open(c);
      }
    },
    dispose() {
      for (const c of list) {
        scene.remove(c.root, c.musician);
        if (c.target) enemies.remove(c.target);
      }
      list.length = 0;
    },
  };
}
