import * as THREE from 'three';
import { SIM, PLAYER, INSTRUMENT_INFO } from './config.js';
import { createInput } from './core/input.js';
import { createEvents } from './core/events.js';
import { createIsoCamera } from './world/camera.js';
import { buildZone } from './world/level.js';
import { ZONES, ZONE_ORDER } from './world/zones.js';
import { createPlayer } from './entities/player.js';
import { createEnemies } from './entities/enemies.js';
import { createProtoSpawner } from './entities/spawner.js';
import { loadModels } from './entities/models.js';
import { createSpirits } from './entities/spirits.js';
import { createCombat } from './combat/combat.js';
import { createVfx } from './fx/vfx.js';
import { createOutline } from './fx/outline.js';
import { createHud } from './ui/hud.js';
import { createMinimap } from './ui/minimap.js';
import { createEnemyBars } from './ui/enemyBars.js';
import { createAudio } from './audio/audio.js';

// Keyboard-only game: warn on touch-only devices (design: mobile shows a warning).
const isTouchOnly = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
if (isTouchOnly) document.getElementById('mobile-warning').hidden = false;

// Prototype URL params: ?zone=stage2 picks a zone, &all=1 unlocks every combo and instrument.
const params = new URLSearchParams(location.search);
let zoneId = ZONES[params.get('zone')] ? params.get('zone') : 'stage1';
const unlockAll = params.has('all');

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();

const hemi = new THREE.HemisphereLight(0xcfd2d6, 0x4a4a4e, 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 32; // sun sits 22 m from the kid; nothing casts from below the ground
const DEFAULT_SUN_OFFSET = new THREE.Vector3(-8, 20, 6);
const sunOffset = DEFAULT_SUN_OFFSET.clone(); // per stage: env.sunOffset (low sun = long shadows)
scene.add(sun, sun.target);

// Tripo GLBs (kid, instrument spirits, enemies). A file that fails keeps its placeholder mesh.
await loadModels();

const events = createEvents();
const player = createPlayer(scene, new THREE.Vector3());
const iso = createIsoCamera(window.innerWidth / window.innerHeight);

// ---- zone flow (PROTOTYPE until the stage system, Phase 7) ----
// Walk into the open exit -> next zone in ZONE_ORDER, loaded in place (no page reload).
const EXIT_RADIUS = 2.5;
let level = null;
let activeExit = -1;

// Banner subtitle per zone: the tutorial room, the 3 stages, then the boss.
const zoneSubtitle = (id) => {
  const i = ZONE_ORDER.indexOf(id);
  if (id === 'tutorial') return 'บทนำ';
  if (id === 'theater') return 'บทสุดท้าย';
  return i > 0 ? `ด่าน ${i}` : '';
};

function loadZone(id) {
  if (level) {
    level.dispose();
    enemies.clear();
    enemyBars.clear();
    combat.clearProjectiles();
  }
  // Gray-box zones keep the default lights; real maps set their own in buildZone.
  hemi.color.set(0xcfd2d6);
  hemi.groundColor.set(0x4a4a4e);
  hemi.intensity = 1.6;
  sun.color.set(0xffffff);
  sun.intensity = 1.4;

  zoneId = id;
  level = buildZone(scene, id);
  audio.setZone(id); // zone reverb
  applyStageLook(level.map?.env);
  // 1 of the exit candidates opens at random (design: 1 of 3, re-rolled every attempt).
  activeExit = level.exits.length ? Math.floor(Math.random() * level.exits.length) : -1;
  level.setActiveExit?.(activeExit);
  level.exitMarkers?.forEach((m, i) => m.material.color.set(i === activeExit ? 0xfff1c8 : 0x6a6a6a));

  minimap.setLevel(level, ZONES[id].name);
  player.position.copy(level.spawn);
  player.state.hearts = PLAYER.maxHearts; // design: hearts refill at the start of every stage
  player.state.calm = !ZONES[id].timed; // practice room / theater: timid walk
  iso.snapTo(player.position);
  hud.showBanner(ZONES[id].name, zoneSubtitle(id));
}

// Screen-edge darkening (CSS, no GPU cost). Under the HUD: #ui children added later sit on top.
const vignetteEl = document.createElement('div');
vignetteEl.id = 'vignette';
document.getElementById('ui').prepend(vignetteEl);

function applyStageLook(env) {
  if (env?.sunOffset) sunOffset.fromArray(env.sunOffset);
  else sunOffset.copy(DEFAULT_SUN_OFFSET);
  const v = env?.vignette ?? { strength: 0.3, color: '0,0,0' };
  vignetteEl.style.setProperty('--vig-color', v.color);
  vignetteEl.style.setProperty('--vig-strength', v.strength);
}

function checkExit() {
  if (activeExit < 0) return;
  const e = level.exits[activeExit];
  if (Math.hypot(player.position.x - e.x, player.position.z - e.z) > EXIT_RADIUS) return;
  const next = ZONE_ORDER[ZONE_ORDER.indexOf(zoneId) + 1];
  if (next) loadZone(next);
}

const input = createInput();
const vfx = createVfx(scene);
const outline = createOutline(renderer); // thin black ink lines on the world; VFX drawn on top
const enemies = createEnemies(scene, events);
const spawner = createProtoSpawner(enemies);
const combat = createCombat({ player, enemies, vfx, events, unlockAll });
const spirits = createSpirits(scene, player, combat, events);
const hud = createHud(document.getElementById('ui'), events);
const minimap = createMinimap(document.getElementById('ui'));
const enemyBars = createEnemyBars(document.getElementById('ui'));
const audio = createAudio(events); // synthesizes all sounds in the background; plays after the first key press
// ?sfx: dev sound panel (every sound, simulated events, zone reverbs, Muffler dome)
if (import.meta.env.DEV && params.has('sfx')) import('./audio/devPanel.js').then((m) => m.createSoundPanel(audio, events, () => player));

const stats = { kills: 0 };
events.on('kill', () => stats.kills++);

// Combo release feedback (design-doc: hit-stop on cast): echo waves + blown dust, a short freeze,
// a small camera kick. Band bonus (all 3 instruments) hits harder.
const CAST_FEEL = { hitStop: 0.07, bandHitStop: 0.1, shake: 0.12, shakeTime: 0.16 };
let hitStop = 0;
let shake = 0;
events.on('cast', ({ instrument, band }) => {
  vfx.cast(player.position, INSTRUMENT_INFO[instrument].color, { band, power: band ? 1.3 : 1 });
  hitStop = band ? CAST_FEEL.bandHitStop : CAST_FEEL.hitStop;
  shake = CAST_FEEL.shakeTime;
});

window.addEventListener('resize', () => {
  iso.camera.aspect = window.innerWidth / window.innerHeight;
  iso.camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- pause (Esc) ----
// UI-level keys, handled outside the fixed-step sim so they work while paused.
const pauseEl = document.createElement('div');
pauseEl.id = 'pause';
pauseEl.hidden = true;
pauseEl.innerHTML =
  '<div class="pause-card"><div class="pause-sub">Last Sound</div><h1>หยุดเกม</h1><div class="rule"></div>' +
  '<p class="resume"><kbd>Esc</kbd> เล่นต่อ</p>' +
  '<dl class="pause-keys">' +
  '<dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>เดินหลบ</dd>' +
  '<dt><kbd class="wide">Shift</kbd></dt><dd>พุ่งหลบ</dd>' +
  '<dt><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd><kbd>←</kbd></dt><dd>บีทโจมตี · 3 บีทต่อกัน = คอมโบ</dd>' +
  '<dt><kbd>Q</kbd><kbd>E</kbd></dt><dd>สลับเครื่องดนตรี</dd>' +
  '</dl></div>';
document.getElementById('ui').appendChild(pauseEl);
let paused = false;

function setPaused(v) {
  paused = v;
  pauseEl.hidden = !v;
  if (!v) {
    input.endStep(); // drop presses made while paused
    last = performance.now();
    acc = 0;
  }
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape') setPaused(!paused);
  if (e.code === 'F3') {
    e.preventDefault();
    debugEl.hidden = !debugEl.hidden;
  }
});
// Auto-pause when the tab loses focus.
window.addEventListener('blur', () => { if (!paused) setPaused(true); });

// Dev readout: hidden by default so it does not cover the HUD; F3 or ?debug shows it.
const debugEl = document.getElementById('debug');
debugEl.hidden = !params.has('debug');
loadZone(zoneId);

let dashWas = false; // dash VFX edges: push-off, streaks while moving, skid at the end
function step(dt) {
  player.update(dt, input.moveAxis(), input.dashPressed(), iso, level.colliders);
  const dashing = player.state.dashTime > 0;
  if (dashing && !dashWas) vfx.dashStart(player.position, player.state.dashDir);
  if (dashing) vfx.dashStep(player.position, player.state.dashDir);
  else if (dashWas) vfx.dashEnd(player.position, player.state.dashDir);
  dashWas = dashing;
  if (ZONES[zoneId].timed) {
    spawner.update(dt, player.position, level.colliders, level.bounds, {
      mufflerChance: zoneId === 'stage1' ? 0 : 0.08,
    });
  }
  enemies.update(dt, player, level.colliders);
  combat.update(dt, input);
  // PROTOTYPE: no lose screen yet (Phase 7), refill hearts when empty.
  if (player.state.hearts <= 0) player.state.hearts = PLAYER.maxHearts;
  checkExit();
  input.endStep();
}

let last = performance.now();
let acc = 0;
let fps = 60;
function frame(now) {
  const frameDt = Math.min((now - last) / 1000, SIM.maxFrameDt);
  last = now;
  fps += (1 / Math.max(frameDt, 1e-3) - fps) * 0.05;
  if (!paused && hitStop > 0) {
    hitStop -= frameDt; // freeze sim and VFX on the cast flash frame
  } else if (!paused) {
    acc += frameDt;
    while (acc >= SIM.fixedDt) {
      step(SIM.fixedDt);
      acc -= SIM.fixedDt;
    }
    vfx.update(frameDt);
    spirits.update(frameDt);
  }
  iso.follow(player.position, frameDt);
  if (shake > 0 && !paused) {
    // small, fast camera kick on combo release (decays to 0; no lasting offset)
    shake = Math.max(0, shake - frameDt);
    const a = CAST_FEEL.shake * (shake / CAST_FEEL.shakeTime);
    iso.camera.position.x += (Math.random() * 2 - 1) * a;
    iso.camera.position.z += (Math.random() * 2 - 1) * a;
  }
  sun.position.copy(player.position).add(sunOffset);
  sun.target.position.copy(player.position);
  level.update?.(frameDt, player.position, iso.camera, renderer); // real maps: cutaway, beacon
  outline.render(scene, iso.camera);
  enemyBars.update(enemies, iso.camera, paused ? 0 : frameDt);

  hud.update({
    hearts: player.state.hearts,
    maxHearts: PLAYER.maxHearts,
    combat,
  });
  minimap.update({ player, enemies, iso, exit: activeExit >= 0 ? level.exits[activeExit] : null });
  // dash, shield, Muffler dome, exit hum, far-off city; camera pans enemy sounds by their place on screen
  audio.update({ player, exit: activeExit >= 0 ? level.exits[activeExit] : null, paused, camera: iso.camera, enemies });
  const p = player.position;
  debugEl.textContent =
    `${ZONES[zoneId].name} (${zoneId})  fps ${fps.toFixed(0)}` +
    (level.renderInfo ? `  draws ${level.renderInfo.calls}  tris ${(level.renderInfo.triangles / 1000).toFixed(0)}k` : '') + '\n' +
    `pos ${p.x.toFixed(1)}, ${p.z.toFixed(1)}` +
    (activeExit >= 0 ? `  exit ${p.distanceTo(level.exits[activeExit]).toFixed(0)} m` : '') +
    `  enemies ${enemies.aliveCount()}  kills ${stats.kills}\n` +
    `WASD move · Shift dash · arrows attack · 3 arrows = combo · Q/E instrument · Esc pause`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Dev-only handle for browser verification.
if (import.meta.env.DEV) window.__game = {
    player, iso, scene, enemies, combat, events, stats, loadZone, spirits, outline, audio, vfx,
    get level() { return level; },
    get zoneId() { return zoneId; },
    get activeExit() { return activeExit; },
    get paused() { return paused; },
  };
