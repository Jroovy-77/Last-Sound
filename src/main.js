import * as THREE from 'three';
import { MINIBOSS, SIM, PLAYER, INSTRUMENT_INFO, SKILLS, COMBO_ORDER, SPECIALS, CAGES, BOSS, GROOVE, LANDMARK, CINEMATIC, TUTORIAL_OPENING, INSTRUMENTS } from './config.js';
import { createInput } from './core/input.js';
import { createBindings } from './core/bindings.js';
import { connectGlyphs } from './ui/glyphs.js';
import { createEvents } from './core/events.js';
import { createIsoCamera } from './world/camera.js';
import { buildZone } from './world/level.js';
import { gustFor } from './world/windPaper.js';
import { REVEAL, flyTime } from './fx/chestReveal.js';
import { ZONES, ZONE_ORDER } from './world/zones.js';
import { createPlayer } from './entities/player.js';
import { createEnemies } from './entities/enemies.js';
import { createSpawner } from './entities/spawner.js';
import { createBoss } from './entities/boss.js';
import { createMiniboss } from './entities/miniboss.js';
import { createCages } from './entities/cages.js';
import { createTutorial } from './world/tutorial.js';
import { createCinematic, panTime, clearView } from './world/cinematic.js';
import { STAGE_LINES, INSTRUMENT_LINES, MINIBOSS_LINES, THEATER_SHOT, BOSS_LINE, VOICE, EXIT_LINES } from './world/story.js';
import { createStoryLine } from './ui/storyLine.js';
import { createLandmark } from './world/landmark.js';
import { createChargeMeter } from './ui/chargeMeter.js';
import { createExitSign, exitInfo } from './ui/exitSign.js';
import { loadModels } from './entities/models.js';
import { createSpirits } from './entities/spirits.js';
import { createCombat } from './combat/combat.js';
import { createVfx } from './fx/vfx.js';
import { createOutline } from './fx/outline.js';
import { createSwirl } from './fx/swirl.js';
import { createBloom } from './fx/bloom.js';
import { createLevelUpVfx } from './fx/levelUpVfx.js';
import { createHud } from './ui/hud.js';
import { createHeartGain } from './ui/heartGain.js';
import { createPortal } from './fx/portal.js';
import { readSave, writeSave, clearSave } from './core/save.js';
import { createMinimap } from './ui/minimap.js';
import { createEnemyBars } from './ui/enemyBars.js';
import { createEdgeMarkers } from './ui/edgeMarkers.js';
import { createScreens } from './ui/screens.js';
import { createCutscene } from './ui/cutscene.js';
import { loadSettings, saveSettings } from './ui/settings.js';
import { createHitsCounter } from './ui/hitsCounter.js';
import { createGroove } from './combat/groove.js';
import { createSoundDrops } from './entities/soundDrops.js';
import { createLevelUp } from './ui/levelUp.js';
import { createDamageNumbers } from './ui/damageNumbers.js';
import { createSlowmo } from './core/slowmo.js';
import { createAudio } from './audio/audio.js';

// Keyboard-only game: warn on touch-only devices (design: mobile shows a warning).
const isTouchOnly = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
if (isTouchOnly) document.getElementById('mobile-warning').hidden = false;

// Prototype URL params: ?zone=stage2 picks a zone, &all=1 unlocks every combo and instrument.
const params = new URLSearchParams(location.search);
let zoneId = ZONES[params.get('zone')] ? params.get('zone') : 'stage1';
const firstZone = zoneId;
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
const baseFar = iso.camera.far;

// ---- zone flow (PROTOTYPE until the stage system, Phase 7) ----
// Walk into the open exit -> next zone in ZONE_ORDER, loaded in place (no page reload).
const EXIT_RADIUS = 2.5;
let level = null;
let activeExit = -1;
let boss = null; // theater zone only (entities/boss.js)
let minibosses = []; // stage goals (stages 1-3): kill them all to open the exit
let cages = null;
let exitOpen = false;
const questText = () => {
  const names = minibosses.map((m) => MINIBOSS.names[m.kind] ?? MINIBOSS.names.muffler).join(' & ');
  return `Defeat ${names} ${minibosses.filter((m) => m.dead).length}/${minibosses.length}`;
};
/** The stage goal in the quest tracker (ui/questTracker.js): one row per mini-boss, then the way out. */
function showGoal() {
  if (!minibosses.length) { minimap.tracker.setMain(null); return; }
  const rows = minibosses.map((m) => ({ text: `Defeat ${MINIBOSS.names[m.kind] ?? MINIBOSS.names.muffler}`, count: `${m.dead ? 1 : 0}/1`, done: m.dead }));
  if (minibosses.every((m) => m.dead)) rows.push({ text: 'Find the open exit', done: false });
  minimap.tracker.setMain('Silence the guardians', rows);
}
const camTarget = new THREE.Vector3();
const BOSS_ZOOM = BOSS.zoom; // boss room: camera farther so the 7 m boss and the arena fit

// Banner subtitle per zone: the tutorial room, the 3 stages, then the boss.
const zoneSubtitle = (id) => {
  const i = ZONE_ORDER.indexOf(id);
  if (id === 'tutorial') return 'Prologue';
  if (id === 'theater') return 'Final Act';
  return i > 0 ? `Stage ${i}` : '';
};

/** quest: the starting quest runs here first (New game), so the stage's goals wait for it. */
let landmark = null; // the boss's Theater on the horizon + sound drifting to it (world/landmark.js)
let pullIn = null; // s to the boss's next breath (LANDMARK.pull), null = not on this stage
const nextPull = () => LANDMARK.pull.every + (Math.random() * 2 - 1) * LANDMARK.pull.jitter;
function loadZone(id, { quest = false } = {}) {
  tutorial?.stopQuest();
  cine?.cancel();
  story?.clear();
  dyingToken++; // a restart / quit / skip cancels a death sequence in progress
  loseFogEl.className = '';
  if (level) {
    level.dispose();
    enemies.clear();
    enemyBars.clear();
    edgeMarks.clear();
    drops.clear();
    heartGain.clear();
    dmgNums.clear();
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
  lightBase.hemi = hemi.intensity; // as the stage set them: a camera shot dims from here
  lightBase.sun = sun.intensity;
  landmark?.dispose();
  landmark = createLandmark(scene, id, level.bounds);
  pullIn = landmark && LANDMARK.pull.on.includes(id) ? LANDMARK.pull.first : null;
  audio.setZone(id); // zone reverb
  applyStageLook(level.map?.env);
  // Stage 3: the boss-room entrance is always the theater's front door (exit 0). Other stages:
  // 1 of the candidates at random (design: 1 of 3, re-rolled every attempt).
  activeExit = !level.exits.length ? -1 : id === 'stage3' ? 0 : Math.floor(Math.random() * level.exits.length);

  minimap.setLevel(level, ZONES[id].name);
  spawner.reset(id); // stage spawn table restarts at 0:00
  boss?.dispose();
  boss = level.boss
    ? createBoss({ scene, root: document.getElementById('ui'), events, vfx, enemies, player, combat, spot: level.boss })
    : null;
  if (boss && !introSeen.has('boss') && !params.has('nocine')) { // the narrator names it while the camera finds it
    introSeen.add('boss');
    cine.narrate(BOSS_LINE, Math.max(VOICE.boss[1] + 0.2, BOSS.intro.panTo + BOSS.intro.crouch + BOSS.intro.jump + BOSS.intro.hold + 0.4));
    audio.voice(VOICE.boss[0]);
  }
  cages?.dispose();
  const hasGoals = !!level.map && !level.boss && ZONES[id].timed;
  minibosses = [];
  const freeSpots = CAGES.freeSpots[id];
  cages = hasGoals || freeSpots
    ? createCages({ scene, level, enemies, player, events, vfx, combat, levelUp, audio, zone: id, camera: iso.camera, freeSpots }) : null;
  if (quest) { setExitOpen(false); spawnGoals({ quest: true }); } // New game: the camera meets the mini-boss first, then the quest
  else spawnGoals();
  player.position.copy(level.spawn);
  player.state.hearts = PLAYER.maxHearts; // design: hearts refill at the start of every stage
  player.state.downTime = 0; // back on its feet after a lost run
  player.state.actionTime = 0;
  dying = false;
  player.state.calm = !ZONES[id].timed && !level.boss; // practice room: timid walk; boss room: normal walk
  iso.snapTo(cameraTarget(), level.boss ? BOSS_ZOOM : 1);
  if (!level.boss && !leaving && !quest) hud.showBanner(ZONES[id].name, zoneSubtitle(id)); // boss room: the intro names the boss
}

/** The stage's mini-bosses, its exit (open when there are none) and its quest line. */
function spawnGoals({ quest = false } = {}) {
  const hasGoals = !!level.map && !level.boss && ZONES[zoneId].timed;
  for (const kind of (hasGoals && MINIBOSS.kinds[zoneId]) || []) {
    const m = createMiniboss({ level, enemies, player, events, vfx, zone: zoneId, kind, others: minibosses });
    if (m) minibosses.push(m);
  }
  if (!quest) {
    setExitOpen(!minibosses.length);
    showGoal();
    introMinibosses();
  } // quest mode: the opening quest (tutorial) plays first; onQuestDone shows the mini-bosses after it
}

// Stage entry (judges' feedback: play with the camera): visit each mini-boss with its name card.
// Once per stage per session; Try again goes straight to the fight.
const introSeen = new Set();
function introMinibosses() {
  if (!minibosses.length || introSeen.has(zoneId) || params.has('nocine')) return;
  introSeen.add(zoneId);
  const far = (a, b) => panTime(Math.hypot(a.x - b.x, a.z - b.z));
  // first (stages 1-2): pull far back to show the Theater, where all the sound is drifting
  const lead = landmark && LANDMARK.shotOn.includes(zoneId) ? [{
    at: landmark.focus, pan: far(player.position, landmark.focus), zoom: LANDMARK.shot.zoom, hold: LANDMARK.shot.hold, push: LANDMARK.shot.push, tilt: LANDMARK.shot.tilt, lift: LANDMARK.shot.lift,
    card: { title: THEATER_SHOT.title, sub: 'Where all the sound goes' },
  }] : [];
  const shots = lead.concat(minibosses.map((m, i) => ({
    at: m.enemy.position,
    pan: far(i ? minibosses[i - 1].enemy.position : (lead[0]?.at ?? player.position), m.enemy.position),
    card: { title: MINIBOSS.names[m.kind] ?? MINIBOSS.names.muffler, sub: 'Mini-boss', line: MINIBOSS_LINES[m.kind] },
    hold: MINIBOSS_LINES[m.kind] ? 2.8 : undefined, // time to read the epithet
  })));
  shots[0].say = STAGE_LINES[zoneId]; // the narrator's line is read, not spoken (kept short)
  // on arrival the narrator says the mini-boss's name and a short epithet, then it roars (the card has the rest)
  minibosses.forEach((m, i) => { shots[i].roar = m; shots[i].voice = [VOICE[m.kind]].filter(Boolean); });
  // a low camera that turns to a side no building hides (or the play angle, with the fade, if none)
  minibosses.forEach((m, i) => {
    const B = CINEMATIC.boss;
    const v = clearView(m.enemy.position, level.map?.groups ?? [], B);
    Object.assign(shots[lead.length + i], { tilt: v.tilt, yaw: v.yaw, lift: B.lift, zoom: B.zoom, push: B.push, orbit: v.clear ? B.orbit : 0 });
  });
  if (zoneId === 'stage3' && level.exits[activeExit]) { // last: the Theater doors, the boss behind them
    const door = level.exits[activeExit];
    const aim = { x: door.x, z: door.z - LANDMARK.doorShot.behind }; // pulled back: the boss towers over the roof
    shots.push({ at: aim, zoom: LANDMARK.doorShot.zoom, pan: far(shots[shots.length - 1].at, aim), hold: LANDMARK.doorShot.hold, push: LANDMARK.doorShot.push, tilt: LANDMARK.doorShot.tilt, lift: LANDMARK.doorShot.lift, card: { title: THEATER_SHOT.title, sub: THEATER_SHOT.sub }, say: THEATER_SHOT.say, voice: [VOICE.doors] });
  }
  for (const s of shots) { // room for the voice, then the roar
    const said = (s.voice ?? []).reduce((n, [, len]) => n + len, 0);
    if (said || s.roar) s.hold = Math.max(s.hold ?? CINEMATIC.hold, said + (s.roar ? CINEMATIC.roarTime : 0.3));
  }
  shots[shots.length - 1].back = far(shots[shots.length - 1].at, player.position);
  audio.stopVoice(CINEMATIC.voiceFade); // user (18 Dec): a line still playing (the instrument's) fades out as the shot starts
  cine.play(shots, player.position, {
    onShot: (i) => {
      const s = shots[i];
      shotSubject = s.roar ?? null; // the rim light follows this mini-boss
      // onShot fires as the camera sets off: the name as it arrives, the roar right after
      let at = s.pan;
      for (const [id, len] of s.voice ?? []) { audio.voice(id, at); at += len; }
      if (s.roar) setTimeout(() => cine.active && audio.roar(s.roar.kind, s.roar.enemy.position), (at - 0.15) * 1000);
    },
    onEnd: () => { audio.stopVoice(0.3); shotSubject = null; },
  });
}

/** The last mini-boss fell: the camera shows where the open exit is, then comes back (no narrator). */
// A chest breaks (user, 18 Dec: a tiny cutscene, playing with the camera): the camera darts in low on it,
// eases round while the page rises, and rides back to the kid with the notes. The world waits; Space skips.
events.on('chestBurst', ({ at }) => {
  if (params.has('nocine') || cine.active || dying || leaving) return;
  const C = CINEMATIC.chest;
  const v = clearView(at, level.map?.groups ?? [], { ...CINEMATIC.boss, ...C });
  audio.stopVoice(CINEMATIC.voiceFade);
  const back = flyTime(Math.hypot(player.position.x - at.x, player.position.z - at.z)) - 0.05; // rides back with the light
  cine.play([{ at, pan: C.pan, hold: REVEAL.rise - C.pan, back, zoom: C.zoom, push: C.push, lift: C.lift, tilt: v.tilt, yaw: v.yaw, orbit: v.clear ? C.orbit : 0 }],
    player.position, { lead: 0 });
});

function exitShot() {
  const door = level.exits[activeExit];
  if (!door || params.has('nocine')) return;
  if (dying || leaving || !exitOpen) return;
  if (paused || levelUp.isOpen || cine.active) { setTimeout(exitShot, 400); return; } // wait for the cards / menu
  const pan = panTime(Math.hypot(door.x - player.position.x, door.z - player.position.z));
  const line = EXIT_LINES[zoneId] ?? EXIT_LINES.stage1;
  const vo = VOICE[`open_${zoneId}`];
  audio.stopVoice(CINEMATIC.voiceFade);
  cine.play([{
    at: door, pan, hold: Math.max(CINEMATIC.exitHold, (vo?.[1] ?? 0) + 0.3), zoom: CINEMATIC.exitZoom,
    card: { title: line.title, sub: exitInfoFor(ZONE_ORDER[ZONE_ORDER.indexOf(zoneId) + 1])?.name ?? 'Exit' },
    say: line.say, back: pan,
  }], player.position, {
    onShot: () => vo && audio.voice(vo[0], pan),
    onEnd: () => audio.stopVoice(0.3),
  });
}

/** After the opening quest: wait for its last card / the menu to close, then show the mini-bosses. */
function introAfterQuest() {
  if (dying || leaving) return;
  if (paused || levelUp.isOpen || cine.active) { setTimeout(introAfterQuest, 400); return; }
  introMinibosses();
}

/** New game / restart mid-quest: the starting quest, fenced in at the stage spawn. */
function startQuest() {
  introSeen.delete(firstZone); // the page-load zone (behind the title) already counted as shown
  loadZone(firstZone, { quest: true });
  tutorial.startQuest(level.spawn);
}

// Checkpoint = what the kid carried into this stage. "Try again" goes back to it, "Continue" too.
let checkpoint = null;
let freshStart = null; // state at boot, for New game
const snapshot = () => ({ combat: combat.snapshot(), cards: levelUp.snapshot() });
function restore(snap) {
  combat.restore(snap.combat);
  levelUp.restore(snap.cards);
}
function restartStage() {
  const again = tutorial.questActive; // mid-quest: the quest starts over
  restore(checkpoint);
  if (again) startQuest();
  else loadZone(zoneId);
}

// Screen-edge darkening (CSS, no GPU cost). Under the HUD: #ui children added later sit on top.
// Camera shot on a mini-boss (user, 18 Dec: the zoom looked cheap): the stage light a step down
// while the camera holds on it. (A rim glow on its body was tried and removed at the user's ask.)
const lightBase = { hemi: hemi.intensity, sun: sun.intensity };
let shotSubject = null; // the mini-boss the running shot looks at (set by introMinibosses)
let shotLight = 0; // 0..1, eased
function updateShotLight(dt) {
  const R = CINEMATIC.rim;
  shotLight += ((cine.active && shotSubject ? 1 : 0) - shotLight) * Math.min(1, dt * R.ease);
  if (shotLight < 0.002) shotLight = 0;
  hemi.intensity = lightBase.hemi * (1 - R.dim * shotLight);
  sun.intensity = lightBase.sun * (1 - R.dim * 0.5 * shotLight);
}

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

function setExitOpen(open) {
  if (open && !exitOpen && minibosses.length) { // a stage exit opened: show where (camera), first time: hint
    tutorial?.exitOpened();
    setTimeout(exitShot, CINEMATIC.exitDelay * 1000); // after the kill's burst settles
  }
  exitOpen = open;
  level.setActiveExit?.(open ? activeExit : -1);
  level.exitMarkers?.forEach((m, i) => m.material.color.set(open && i === activeExit ? 0xfff1c8 : 0x6a6a6a));
  if (portal.set(level.exits[activeExit] ?? null, open) && minibosses.length) {
    portal.ignite();
    events.emit('portalOpen', {});
  }
}
const openExit = () => (exitOpen && activeExit >= 0 ? level.exits[activeExit] : null);

function checkExit() {
  if (leaving || activeExit < 0 || !exitOpen) return;
  const e = level.exits[activeExit];
  if (Math.hypot(player.position.x - e.x, player.position.z - e.z) > EXIT_RADIUS) return;
  const next = ZONE_ORDER[ZONE_ORDER.indexOf(zoneId) + 1];
  if (next) leaveZone(next);
}

// Stage exit: the arch flares, the screen washes warm then dark, the next stage loads behind it,
// and the dark lifts once that stage has drawn a frame; then the usual stage title comes up.
const COVER_MS = 600;
const HOLD_MS = 250;
const REVEAL_MS = 700;
const veilEl = document.createElement('div');
veilEl.id = 'zone-veil';
document.body.appendChild(veilEl);

// Out of hearts (design ui-design.md 7): the kid falls, gray fog floods the screen, then the lose
// screen (Try again / Quit to title). Boss room: Try again restarts the whole fight.
const DEATH_FALL_MS = 1300; // the Fall clip (PLAYER.fallTime 1.2 s) plays out first
const DEATH_FOG_MS = 1600;
const loseFogEl = document.createElement('div');
loseFogEl.id = 'lose-fog';
document.getElementById('ui').appendChild(loseFogEl); // under #screen (z 5), over the HUD
let dyingToken = 0;
let dying = false;
function die() {
  dying = true;
  const token = dyingToken;
  setTimeout(() => {
    if (token !== dyingToken) return;
    setPaused(true);
    loseFogEl.className = 'on' + (calmMotion || !settings.motion ? ' calm' : '');
    setTimeout(() => {
      if (token !== dyingToken) return;
      if (screens.isOpen) screens.closeAll();
      screens.open('lose');
    }, DEATH_FOG_MS);
  }, DEATH_FALL_MS);
}

let leaving = false; // freezes the sim and blocks menus while the exit transition runs
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function leaveZone(next) {
  if (leaving) return;
  leaving = true;
  const from = zoneId;
  const calm = calmMotion || !settings.motion;
  events.emit('portalEnter', {});
  portal.ignite();
  veilEl.className = 'on' + (calm ? ' calm' : '');
  void veilEl.offsetWidth; // apply the clear state before the transition starts
  veilEl.classList.add('shut');
  await wait(COVER_MS);
  if (zoneId === from) { // a restart or quit in the meantime wins
    loadZone(next);
    checkpoint = snapshot();
    writeSave({ zone: next, ...checkpoint });
    await nextFrame();
    await nextFrame(); // shaders and textures of the new stage are warm
    await wait(HOLD_MS);
  }
  veilEl.classList.remove('shut');
  leaving = false;
  last = performance.now();
  acc = 0;
  if (zoneId !== from && !level.boss) hud.showBanner(ZONES[zoneId].name, zoneSubtitle(zoneId)); // the usual stage title
  await wait(REVEAL_MS);
  if (!leaving) veilEl.className = '';
}

const bindings = createBindings();
const input = createInput(bindings);
connectGlyphs(bindings, input); // the buttons on screen follow the bindings and the device in use
const vfx = createVfx(scene);
const portal = createPortal(scene);
const scars = vfx.kit.scars; // burns left on the floor by hits
vfx.warmup(); // pre-compile mark / orb shaders so the first big fight does not hitch
vfx.setFocus(player.position); // effects far from the kid keep only their main layer
const outline = createOutline(renderer); // thin black ink lines on the world; VFX drawn on top
const swirl = createSwirl(renderer); // boss suck-in whirlpool over the finished frame
const bloom = createBloom(renderer); // soft glow round the brightest pixels (Settings > Glow)
const enemies = createEnemies(scene, events, vfx);
const spawner = createSpawner(enemies);
const groove = createGroove(); // Hits: +1 per combo skill cast
// Damage multiplier per hit: Hits tier x "louder" cards.
const combat = createCombat({
  player, enemies, vfx, events, scene, unlockAll,
  damageMult: () => groove.mult * levelUp.damage,
  untilBeat: () => audio.untilBeat(), // drum element pulses on the music beat
});
const spirits = createSpirits(scene, player, combat, events);
const hud = createHud(document.getElementById('ui'), events);
const minimap = createMinimap(document.getElementById('ui'));
const enemyBars = createEnemyBars(document.getElementById('ui'));
const edgeMarks = createEdgeMarkers(document.getElementById('ui')); // off-screen cages / mini-bosses on the screen edge
const drops = createSoundDrops(scene, events); // killed enemies drop Sound
const heartGain = createHeartGain(document.getElementById('ui'), events, { camera: iso.camera, player }); // muffler/rammer kill: light flies to a HUD heart
const levelUp = createLevelUp(document.getElementById('ui'), events, combat, input); // Sound bar + upgrade cards
const levelFx = createLevelUpVfx(scene, vfx); // gold light on the kid before the level-up cards
events.on('levelUpFx', () => levelFx.play(player));
// The starting quest's forced steps (keepDetail 3.1): the world holds still until the shown key is pressed
// (sim time scale 0; the music runs on audio time, so it keeps playing).
const slowmo = createSlowmo();
// ...and the tutorial's camera shots: a push-in (followed like a boss camera) and the world in black and white
// except a ring of colour around the kid (a backdrop-filter veil over the 3D view, under the HUD)
let focusCam = null;
const veil = document.createElement('div');
veil.id = 'cinema-veil';
canvas.after(veil);
const setCinema = ({ gray = false, cam = null } = {}) => {
  focusCam = cam;
  veil.classList.toggle('on', gray);
};
const veilA = new THREE.Vector3();
const veilB = new THREE.Vector3();
/** Per frame after the camera moved: keep the veil's hole of colour on the kid, colorRadius m wide. */
function updateVeil() {
  if (!veil.classList.contains('on')) return;
  const p = player.position;
  veilA.set(p.x, 0.5, p.z).project(iso.camera);
  veilB.setFromMatrixColumn(iso.camera.matrixWorld, 0).multiplyScalar(TUTORIAL_OPENING.colorRadius).add(veilA.set(p.x, 0.5, p.z)).project(iso.camera);
  veilA.set(p.x, 0.5, p.z).project(iso.camera);
  const x = (veilA.x + 1) / 2 * innerWidth;
  const y = (1 - veilA.y) / 2 * innerHeight;
  const r = Math.hypot((veilB.x + 1) / 2 * innerWidth - x, (1 - veilB.y) / 2 * innerHeight - y);
  veil.style.setProperty('--x', `${x.toFixed(1)}px`);
  veil.style.setProperty('--y', `${y.toFixed(1)}px`);
  veil.style.setProperty('--r', `${r.toFixed(1)}px`);
}
// Starting quest (fenced, New game) + first-time hints (stage goal, minimap, exit): world/tutorial.js
const tutorial = createTutorial({
  root: document.getElementById('ui'), events, input, scene, enemies, levelUp, combat,
  slowmo,
  setCinema,
  fxBusy: () => vfx.busy,
  getQuest: () => (minibosses.length ? questText() : null),
  setQuestLine: (text) => minimap.setQuest(text),
  onQuestDone: () => {
    player.state.hearts = PLAYER.maxHearts; // the stage really starts now: hearts refill as at every stage start
    drops.clear(); // notes left by the quest's monsters: the Sound bar starts the stage empty
    checkpoint = snapshot(); // Try again / Restart stage keep what the quest gave (level, skill, instrument)
    setExitOpen(!minibosses.length); // the mini-bosses were placed before the quest
    showGoal();
    hud.showBanner(ZONES[zoneId].name, zoneSubtitle(zoneId));
    tutorial.begin();
    introAfterQuest(); // user (18 Dec): the tutorial first, then the camera finds the mini-bosses
  },
  blocked: () => screens.isOpen || levelUp.isOpen || cutscene.active, player, camera: iso.camera,
});
const dmgNums = createDamageNumbers(document.getElementById('ui'), events);
const cine = createCinematic(document.getElementById('ui')); // stage-entry camera shots (world/cinematic.js)
// Story beats while playing (world/story.js): the game keeps running, each told once per session.
const story = createStoryLine(document.getElementById('ui'));
events.on('cardPick', ({ id }) => {
  if (INSTRUMENT_LINES[id]) {
    story.tell(`inst:${id}`, {
      lines: INSTRUMENT_LINES[id], name: INSTRUMENT_INFO[id].name, icon: `./icons/instrument_${id}.png`,
      hold: VOICE[id] ? VOICE[id][1] + 0.4 : 0, onShow: () => VOICE[id] && audio.voice(VOICE[id][0]),
    });
  }
});
const audio = createAudio(events); // synthesizes all sounds in the background; plays after the first key press
// ?sfx: dev sound panel (every sound, simulated events, zone reverbs, Muffler dome)
if (import.meta.env.DEV && params.has('sfx')) import('./audio/devPanel.js').then((m) => m.createSoundPanel(audio, events, () => player));

events.on('kill', ({ enemy }) => {
  if (!minibosses.some((m) => m.enemy === enemy)) return;
  const cleared = minibosses.every((m) => m.dead);
  if (cleared) setExitOpen(true);
  showGoal();
});
events.on('clearAir', ({ at, radius }) => minimap.reveal(at, radius));

const stats = { kills: 0 };
events.on('kill', () => stats.kills++);
events.on('cageBroken', () => minimap.tracker.result('clear')); // the chest broke open: the page is out
events.on('cageFail', () => minimap.tracker.result('fail')); // out of time: the ring dropped, retry

// Hits: every combo skill cast; getting hurt halves the streak.
const hitsUi = createHitsCounter(document.getElementById('ui'));
events.on('cast', ({ id, instrument, band, dir }) => {
  groove.cast(combat.now());
  hitsUi.onCast();
  // the skill's air throws the paper the way the skill goes (a beam along it, a cone in its fan, ...)
  level.blowPaper?.(player.position.x, player.position.z, dir, gustFor(id, instrument, band));
});
events.on('playerHit', () => groove.hurt());

// Combo release feedback (design-doc: hit-stop on cast): echo waves + blown dust, a short freeze,
// a small camera kick. Band bonus (all 3 instruments) hits harder.
const CAST_FEEL = { hitStop: 0.07, bandHitStop: 0.1, shake: 0.12, shakeTime: 0.16 };
let hitStop = 0;
let shake = 0;
let shakeAmp = CAST_FEEL.shake;
let shakeTime = CAST_FEEL.shakeTime;
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const kickCamera = () => {
  if (calmMotion) return;
  shake = shakeTime = CAST_FEEL.shakeTime;
  shakeAmp = CAST_FEEL.shake;
};
events.on('kick', kickCamera); // Crescendo Slam landing
// Space heavy attack let go (combat/charge.js): a bigger release = a bigger flash; full = a kick
events.on('chargeRelease', ({ instrument, p, perfect }) => {
  if (p >= 0.6) vfx.cast(player.position, INSTRUMENT_INFO[instrument].color, { band: perfect, power: 0.5 + p * (perfect ? 0.9 : 0.6) });
  if (p >= 1) { hitStop = perfect ? CAST_FEEL.bandHitStop : CAST_FEEL.hitStop; kickCamera(); }
});
const chargeMeter = createChargeMeter(document.getElementById('ui'), events);
const exitSign = createExitSign(document.getElementById('ui')); // what the open exit leads to
events.on('cast', ({ id, instrument, band, level }) => {
  // specials carry their own VFX: no big waves, shake only for the three slams and only from Lv2
  if (SPECIALS[id]) {
    if (SPECIALS[id][instrument].shake && level >= 2 && id !== 'crescendo') kickCamera();
    return;
  }
  vfx.cast(player.position, INSTRUMENT_INFO[instrument].color, { band, power: band ? 1.3 : 1 });
  hitStop = band ? CAST_FEEL.bandHitStop : CAST_FEEL.hitStop;
  shake = shakeTime = CAST_FEEL.shakeTime;
  shakeAmp = CAST_FEEL.shake;
});
// shield ate a hit: ripple where it landed, tiny freeze and a light kick (much less than a real hurt)
const BLOCK_FEEL = { hitStop: 0.05, shake: 0.12, shakeTime: 0.14 };
// the silence a monster swallowed escapes when it dies (not for the static boss heart)
// monsters seep up out of the floor: a blot of ink under each one (stalker crawls out of its shadow)
events.on('shieldBlock', ({ enemy }) => {
  vfx.shield.block(enemy.position);
  hitStop = Math.max(hitStop, BLOCK_FEEL.hitStop);
  shake = shakeTime = BLOCK_FEEL.shakeTime;
  shakeAmp = BLOCK_FEEL.shake;
});
// Hell Clock feel (Q-20261217): every hit scars the floor and lands with a tiny freeze + kick;
// a kill leaves a burn splat and its swallowed silence drifts up (vfx.death).
const HIT_FEEL = { hitStop: 0.03, shake: 0.05, shakeTime: 0.08, gap: 0.12 };
let lastHitFeel = -1;
events.on('hit', ({ enemy, instrument }) => {
  if (enemy.static) return;
  const dx = enemy.position.x - player.position.x;
  const dz = enemy.position.z - player.position.z;
  const d = Math.hypot(dx, dz) || 1;
  const color = INSTRUMENT_INFO[instrument]?.color ?? 0xffffff;
  scars.stroke(enemy.position, { x: dx / d, z: dz / d }, color, Math.min(1.6, 0.7 + (enemy.radius ?? 0.5)));
  const now = performance.now() / 1000;
  if (calmMotion || now - lastHitFeel < HIT_FEEL.gap) return;
  lastHitFeel = now;
  hitStop = Math.max(hitStop, HIT_FEEL.hitStop);
  if (shake <= 0) {
    shake = shakeTime = HIT_FEEL.shakeTime;
    shakeAmp = HIT_FEEL.shake;
  }
});
events.on('kill', ({ enemy }) => {
  if (enemy.static) return;
  const size = Math.min(2, 0.6 + (enemy.radius ?? 0.5));
  scars.splat(enemy.position, 0xffd9a0, size);
  vfx.death(enemy.position, { scale: size });
});
// Losing a heart: a longer freeze and a harder camera jolt than a cast, so the hit is felt.
const HURT_FEEL = { hitStop: 0.12, shake: 0.32, shakeTime: 0.3 };
events.on('playerHit', () => {
  hitStop = Math.max(hitStop, HURT_FEEL.hitStop);
  shake = shakeTime = HURT_FEEL.shakeTime;
  shakeAmp = HURT_FEEL.shake;
});

window.addEventListener('resize', () => {
  iso.camera.aspect = window.innerWidth / window.innerHeight;
  iso.camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- menu screens: title, how to play, pause (ui/screens.js) ----
// UI-level keys, handled outside the fixed-step sim so they work while paused.
// The sim is paused whenever a screen is open; the title opens on load (?zone=... skips it).
let paused = false;
const settings = loadSettings();
function applySettings() {
  audio.setVolume({ music: settings.music, sfx: settings.sfx });
  vfx.setCalm(calmMotion || !settings.motion);
  drops.setCalm(calmMotion || !settings.motion);
  document.getElementById('ui').classList.toggle('calm', !settings.motion); // style.css: same as reduced motion
  bloom.params.enabled = settings.glow;
}
applySettings();
const MENU_SOUND = { move: ['card_hover', { gain: 0.6 }], ok: ['card_pick', { gain: 0.7 }], back: ['card_hover', { gain: 0.5, rate: 0.8 }] };
// Story cutscenes: intro after Start, outro after the boss (ui/cutscene.js). The sim stays paused.
const cutscene = createCutscene(document.getElementById('ui'), { audio: () => audio.context, volume: () => settings.sfx });
const screens = createScreens(
  document.getElementById('ui'),
  {
    hasSave: () => !!readSave(),
    continue: () => {
      const saved = readSave();
      if (!saved || !ZONES[saved.zone]) return;
      restore(saved);
      loadZone(saved.zone);
      checkpoint = snapshot();
      setPaused(false);
      tutorial.begin();
    },
    start: () => {
      clearSave();
      tutorial.reset();
      restore(freshStart);
      checkpoint = freshStart;
      startQuest();
      cutscene.play('intro').then(() => setPaused(false));
    },
    resume: () => setPaused(false),
    restart: () => { restartStage(); setPaused(false); },
    quit: () => { restore(freshStart); checkpoint = freshStart; loadZone(firstZone); },
    sound: (k) => audio.play(...MENU_SOUND[k]),
    changed: () => { applySettings(); saveSettings(settings); },
  },
  () => ({ title: ZONES[zoneId].name, sub: zoneSubtitle(zoneId) }),
  () => ({
    hearts: player.state.hearts,
    maxHearts: PLAYER.maxHearts,
    combos: [...COMBO_ORDER, ...Object.keys(SPECIALS)].filter((id) => combat.skills.level(id) > 0)
      .map((id) => ({ id, name: SKILLS[id].name, keys: SKILLS[id].keys, level: combat.skills.level(id) })),
    instrument: combat.instruments.current,
    owned: [...combat.instruments.owned],
  }),
  settings,
  { bindings, input },
);

function setPaused(v) {
  paused = v;
  if (!v) {
    input.endStep(); // drop presses made while paused
    last = performance.now();
    acc = 0;
  }
}

// Test keys (npm run dev only, gone from the build): F1 every skill + instrument · F2 next stage ·
// F3 can't be hurt (toggle) · F4 +5 Hits. A small note on screen says what was done.
const cheat = { god: false };
const cheatNote = document.createElement('div');
cheatNote.id = 'cheat-note';
document.getElementById('ui').append(cheatNote);
let cheatTimer = 0;
function noteCheat(text) {
  cheatNote.textContent = text;
  cheatNote.classList.add('show');
  clearTimeout(cheatTimer);
  cheatTimer = setTimeout(() => cheatNote.classList.remove('show'), 1600);
}
const CHEATS = {
  F1() {
    Object.keys(SKILLS).forEach((id) => combat.skills.unlock(id));
    for (const id of INSTRUMENTS) if (!combat.instruments.owned.includes(id)) combat.instruments.owned.push(id);
    noteCheat('F1 · All skills + instruments');
  },
  F2() {
    const next = ZONE_ORDER[ZONE_ORDER.indexOf(zoneId) + 1];
    if (!next || leaving) return noteCheat('F2 · No next stage');
    noteCheat(`F2 · ${ZONES[next].name}`);
    leaveZone(next);
  },
  F3() {
    cheat.god = !cheat.god;
    noteCheat(`F3 · Invincible ${cheat.god ? 'ON' : 'OFF'}`);
  },
  F4() {
    for (let i = 0; i < 5; i++) groove.cast(combat.now());
    hitsUi.onCast();
    noteCheat(`F4 · Hits ${groove.hits}`);
  },
};

window.addEventListener('keydown', (e) => {
  const cheatKey = import.meta.env.DEV && CHEATS[e.code];
  if (cheatKey) e.preventDefault(); // no browser help / find bar
  if (cheatKey && !e.repeat && !cutscene.active && !screens.isOpen && !dying) CHEATS[e.code]();
});
input.onPress((p) => {
  if (cutscene.active) {
    if (!p.repeat) cutscene.handlePress(p);
    return true;
  }
  if (screens.isOpen) return screens.handlePress(p);
  // Esc pauses as well after a rebind, unless it was given another job
  if (p.repeat || (p.action !== 'pause' && (p.action || p.code !== 'Escape')) || dying || leaving) return false;
  setPaused(true);
  screens.open('pause');
  return true;
});
// Auto-pause when the tab loses focus or the controller in use disconnects.
const autoPause = () => { if (!screens.isOpen && !cutscene.active && !leaving) { setPaused(true); screens.open('pause'); } };
window.addEventListener('blur', autoPause);
input.onPadLost(autoPause);
// Browsers start sound on a key or a click; a controller press may not count. Then say how to turn it on.
input.onGesture(audio.unlock);
const soundNote = document.createElement('div');
soundNote.id = 'sound-note';
soundNote.setAttribute('role', 'status');
soundNote.hidden = true;
soundNote.textContent = 'The sound is still locked · click once or press any key';
document.getElementById('ui').append(soundNote);
let soundAsked = 0; // when a controller press last tried to start the sound
input.onPress((p) => {
  if (p.device === 'pad' && audio.context?.state !== 'running') {
    audio.unlock();
    soundAsked ||= performance.now();
  }
  return false;
}, { early: true });
/** Per frame: the note shows once the browser had its chance to start the sound, and goes when it runs. */
function updateSoundNote(now) {
  const locked = soundAsked > 0 && audio.context?.state !== 'running';
  if (!locked) soundAsked = 0;
  const show = locked && now - soundAsked > 600;
  if (soundNote.hidden === show) soundNote.hidden = !show;
}

// Dev readout: hidden by default so it does not cover the HUD; ?debug shows it.
const debugEl = document.getElementById('debug');
debugEl.hidden = !params.has('debug');
// Boss beaten from inside the belly: a beat of quiet, then the ending, then back to the title.
events.on('bossDefeated', () => { // boss.js already played the burst-to-dark transition
  setPaused(true);
  clearSave(); // the story is over
  cutscene.play('outro').then(() => { restore(freshStart); checkpoint = freshStart; loadZone(firstZone); screens.open('title'); });
});
freshStart = snapshot();
checkpoint = freshStart;
loadZone(zoneId);
if (!params.has('zone')) { setPaused(true); screens.open('title'); } else if (params.has('tut')) startQuest(); else tutorial.begin();

let dashWas = false; // dash VFX edges: push-off, streaks while moving, skid at the end
// Boss room: frame the kid and the boss together (the live boss position: it walks).
const exitInfos = new Map();
const exitInfoFor = (id) => {
  if (!exitInfos.has(id)) exitInfos.set(id, exitInfo(id, ZONES, MINIBOSS.kinds, MINIBOSS.names));
  return exitInfos.get(id);
};

function cameraTarget() {
  if (!level?.boss) return player.position;
  const b = boss?.position ?? level.boss;
  return camTarget.set(
    player.position.x + (b.x - player.position.x) * BOSS.camBias,
    0,
    player.position.z + (b.z - player.position.z) * BOSS.camBias,
  );
}

function step(dt) {
  if (levelUp.isOpen) { input.endStep(); return; } // upgrade cards: the world waits
  if (cine.active) { input.endStep(); return; } // camera shot (run in frame()): the world waits
  story.update(dt);
  if (pullIn !== null && (pullIn -= dt) <= 0) { // the boss draws a breath far away
    pullIn = nextPull();
    landmark.pull();
    events.emit('bossPull', { at: landmark.at });
  }
  cine.tickSay(dt); // narrator over the boss intro
  if (boss?.cinematic) { // boss intro / sucked in / inside the belly: only the boss runs
    boss.update(dt, input);
    input.endStep();
    return;
  }
  player.update(dt, input.moveAxis(), input.wasPressed('dash'), iso, level.colliders);
  const dashing = player.state.dashTime > 0;
  if (dashing && !dashWas) vfx.dashStart(player.position, player.state.dashDir);
  if (dashing) vfx.dashStep(player.position, player.state.dashDir);
  else if (dashWas) vfx.dashEnd(player.position, player.state.dashDir);
  dashWas = dashing;
  tutorial.stepQuest(dt); // starting quest: held inside its fence
  player.state.minHearts = cheat.god ? Infinity : tutorial.questActive ? 1 : 0; // F3 / the starting quest can't be lost
  if (ZONES[zoneId].timed && !cages?.locked && !tutorial.questActive) {
    spawner.update(dt, player.position, level.colliders, level.bounds);
  }
  enemies.update(dt, player, level.colliders);
  combat.update(dt, input);
  groove.update(combat.now());
  drops.update(dt, player);
  boss?.update(dt, input);
  for (const m of minibosses) m.update(dt);
  cages?.update(dt);
  levelFx.update(dt);
  levelUp.update(dt); // opens the cards after the level-up light
  if (player.state.hearts <= 0 && !dying) die();
  checkExit();
  input.endStep();
}

let last = performance.now();
let acc = 0;
let fps = 60;
function frame(now) {
  const frameDt = Math.min((now - last) / 1000, SIM.maxFrameDt);
  last = now;
  input.poll(now);
  updateSoundNote(now);
  fps += (1 / Math.max(frameDt, 1e-3) - fps) * 0.05;
  portal.update(frameDt, iso.camera);
  if (leaving) {
    // the sim holds still while the exit transition runs
  } else if (!paused && hitStop > 0) {
    hitStop -= frameDt; // freeze sim and VFX on the cast flash frame
  } else if (!paused && cine.active) {
    // stage-entry shot: runs on real time (a tutorial slow-mo must not freeze it); the world and the
    // tutorial wait until it ends
    cine.update(frameDt, input);
    input.endStep();
    for (const m of minibosses) m.idle(frameDt); // the subject is alive on screen: it breathes, its aura drifts
    cages?.reveal(frameDt); // a chest's page rises through its own shot
    vfx.update(frameDt);
  } else if (!paused) {
    tutorial.update(frameDt);
    const worldDt = frameDt * slowmo.update(frameDt); // 1, or 0 while a tutorial step waits for its key
    acc += worldDt;
    while (acc >= SIM.fixedDt) {
      step(SIM.fixedDt);
      acc -= SIM.fixedDt;
    }
    vfx.update(worldDt);
    vfx.shield.update(worldDt, player.position, player.state.shield);
    spirits.update(worldDt);
  }
  const cam = cine.camera ?? boss?.camera ?? focusCam; // stage-entry shots / boss cinematics / a tutorial shot aim the camera themselves
  iso.follow(cam?.target ?? cameraTarget(), frameDt, cam?.zoom ?? (level.boss ? BOSS_ZOOM : 1), cam?.lerp, cam?.tilt, cam?.yaw);
  updateShotLight(frameDt);
  updateVeil();
  if (shake > 0 && !paused && !settings.shake) shake = 0;
  if (shake > 0 && !paused) {
    // small, fast camera kick on combo release (decays to 0; no lasting offset)
    shake = Math.max(0, shake - frameDt);
    const a = shakeAmp * (shake / shakeTime);
    iso.camera.position.x += (Math.random() * 2 - 1) * a;
    iso.camera.position.z += (Math.random() * 2 - 1) * a;
  }
  // the shadow map covers 36 m around this point: during a camera shot it follows what the camera looks
  // at (user, 18 Dec: the mini-boss had no shadow 50 m from the kid), else the kid
  const lit = cine.camera?.target ?? player.position;
  sun.target.position.set(lit.x, player.position.y, lit.z); // on the ground: a lifted shot target (the Theater roof) would lift the shadow box off it
  sun.position.copy(sun.target.position).add(sunOffset);
  // real maps: cutaway, beacon. During a stage-entry / exit shot the buildings fade around what the camera
  // looks at (a mini-boss under an awning), not around the kid
  level.update?.(frameDt, cine.camera?.target ?? player.position, iso.camera, renderer, cine.active ? CINEMATIC.fadeRing : undefined);
  landmark?.update(paused ? 0 : frameDt, cam?.target ?? player.position);
  const wantFar = cine.active ? LANDMARK.shot.far : baseFar; // the pulled-back shot must reach the Theater
  if (iso.camera.far !== wantFar) { iso.camera.far = wantFar; iso.camera.updateProjectionMatrix(); }
  outline.render(scene, iso.camera);
  bloom.render();
  swirl.render(boss?.swirl ?? 0);
  enemyBars.update(enemies, iso.camera, paused ? 0 : frameDt, cine.active ? null : player.position); // quiet bars near the kid
  dmgNums.update(iso.camera, paused ? 0 : frameDt);
  audio.setMusicHits(groove.hits); // music: faint beat from 1 Hit, a new layer every 3
  hitsUi.update(groove, combat.now());

  hud.update({
    hearts: player.state.hearts,
    maxHearts: PLAYER.maxHearts,
    combat,
    dash: player.state.dashCooldown,
  });
  minimap.update({ player, enemies, iso, exit: openExit(), cages: cages?.list });
  minimap.tracker.update(cages?.active ?? null, paused ? 0 : frameDt); // chest ring timer
  chargeMeter.update({ camera: iso.camera, heavy: combat.heavy, at: player.position, instrument: combat.instruments.current, dt: paused ? 0 : frameDt, hidden: paused });
  const nextZone = ZONE_ORDER[ZONE_ORDER.indexOf(zoneId) + 1];
  edgeMarks.update({ camera: iso.camera, enemies, cages: cages?.list, landmark: exitOpen ? landmark?.at : null, landmarkPull: landmark?.surge ?? 0, exit: openExit(), hidden: paused || dying || cine.active, player: player.position });
  exitSign.update({ camera: iso.camera, exit: openExit(), info: exitInfoFor(nextZone), dt: paused ? 0 : frameDt, hidden: paused || cine.active || leaving });
  // dash, shield, Muffler dome, exit hum, far-off city; camera pans enemy sounds by their place on screen
  audio.update({ player, exit: openExit(), paused, camera: iso.camera, enemies });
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
  tutorial,
  cutscene, input, bindings,
    player, iso, scene, enemies, combat, groove, levelUp, drops, events, stats, loadZone, spirits, outline, bloom, renderer, swirl, cine, levelFx, audio, vfx,
    get level() { return level; },
    get zoneId() { return zoneId; },
    get activeExit() { return activeExit; },
    get paused() { return paused; },
    get boss() { return boss; },
    get minibosses() { return minibosses; },
    get cages() { return cages; },
    get exitOpen() { return exitOpen; },
  };
