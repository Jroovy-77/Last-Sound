import * as THREE from 'three';
import { BOSS, CHORD_KEYS, INSTRUMENT_INFO, PLAYER } from '../config.js';
import { instantiate } from './models.js';
import { createSkillRunner, SKILL_NAMES, hitsCircle, hitsBand, stepToward, applyPull } from './bossSkills.js';
import { createBossTell } from '../fx/bossTell.js';
import { createBossIntro } from './bossIntro.js';

// Boss fight: ผู้กลืนเสียง (design-doc "บอส"). Created by main.js when the theater zone loads.
//   Phase 1: walks slowly at the kid, Golden Mic Slam / Sound Wave (bossSkills.js) + Leakers. Break heart 1.
//   Phase 2: swallows the kid's most-used instrument, faster skills + Mic Suction, Leakers + Woofers. Break heart 2.
//   Phase 3: swallows the kid. Dark screen, press the shown arrows in order (cannot die). Win.
// The heart is a static target in enemies.list (enemies.addStatic): every attack can hit it, an
// open heart is picked first (`priority`), combos deal BOSS.comboMult x (`comboMult`).
// Skill tells are red ground decals (fx/bossTell.js), the only red warnings in the game;
// minion VFX stay plain white air (vfx.airTell / airWave), like every other monster.

const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };
const KEY_OF = Object.fromEntries(Object.entries(CHORD_KEYS).map(([code, chord]) => [chord, code]));
const QTE_INST = ['guitar', 'drum', 'flute'];
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const TELL_CLIP = { slam: 'slam', wave: 'point', suction: 'swallow' };
const HEART_OFF = { y: 2.6, fwd: 2.2 }; // belly heart: up and in front of the body

export function createBoss({ scene, root, events, vfx, enemies, player, combat, spot }) {
  const offs = [];
  const group = new THREE.Group();
  // Starts on the stage; the intro (bossIntro.js) jumps it down onto the arena floor, where the
  // fight happens (tells only sit right on the floor).
  const a = spot.arena;
  const stage = { x: spot.x, y: spot.y ?? 0, z: spot.z };
  const land = {
    x: Math.min(a.maxX, Math.max(a.minX, spot.x)),
    z: Math.min(a.maxZ, Math.max(a.minZ, BOSS.intro.landZ)),
  };
  group.position.set(stage.x, stage.y, stage.z);
  scene.add(group);
  const runner = createSkillRunner();
  const tell = createBossTell(scene);
  const anim = instantiate('boss', BOSS.modelHeight);
  if (anim) group.add(anim.root);
  else { // placeholder: a big dark half-body
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 12), new THREE.MeshStandardMaterial({ color: 0x3a2a30 }));
    body.scale.set(1, 1.3, 0.8);
    body.position.y = 2.6;
    group.add(body);
  }
  anim?.play('idle');

  // Belly heart: glowing orb in front of the body; combat hits it as an "enemy".
  const heartMat = new THREE.MeshBasicMaterial({ color: 0xff6a5a, transparent: true, opacity: 0.95, fog: false });
  const heartGroup = new THREE.Group();
  heartGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), heartMat));
  scene.add(heartGroup);
  function placeHeart() {
    const ry = group.rotation.y;
    heartGroup.position.set(
      group.position.x + Math.sin(ry) * HEART_OFF.fwd,
      group.position.y + HEART_OFF.y,
      group.position.z + Math.cos(ry) * HEART_OFF.fwd,
    );
  }
  placeHeart();
  const heart = enemies.addStatic({
    kind: 'bossHeart', mesh: heartGroup, mats: [], anim: null, baseScale: 1, position: heartGroup.position,
    radius: BOSS.heartRadius, priority: true, comboMult: BOSS.comboMult, noBar: true,
    alive: false, hp: 1, maxHp: 1,
  });

  // ---- HUD: boss name, 3 hearts, current heart's hp; belly QTE; win screen ----
  root.insertAdjacentHTML('beforeend', `<div id="boss-hud"><div class="boss-name">The Sound Swallower</div>
    <div class="boss-hearts">${'<span>♥</span>'.repeat(3)}</div><div class="boss-hp"><i></i></div></div>
    <div id="boss-qte" hidden><div class="qte-dark"></div><div class="qte-key"></div>
    <div class="qte-hint">Press the arrows</div><div class="qte-cracks"></div></div>
    <div id="boss-win" hidden><h1>The world can hear again</h1><p>The end · Thanks for playing</p></div>
    <div class="boss-banner"></div>`);
  const hud = root.querySelector('#boss-hud');
  const heartEls = [...hud.querySelectorAll('.boss-hearts span')];
  const hpFill = hud.querySelector('.boss-hp i');
  const qteEl = root.querySelector('#boss-qte');
  const qteKey = qteEl.querySelector('.qte-key');
  const qteDark = qteEl.querySelector('.qte-dark');
  const qteCracks = qteEl.querySelector('.qte-cracks');
  const winEl = root.querySelector('#boss-win');
  const bannerEl = root.querySelector('.boss-banner');

  const usage = { guitar: 0, drum: 0, flute: 0 };
  offs.push(events.on('attack', ({ instrument }) => { usage[instrument] = (usage[instrument] ?? 0) + 1; }));

  let phase = 0; // 0, 1 = heart fights; 2 = belly QTE; 3 = won
  let heartTimer = 0;
  let heartOpen = false;
  let waveHit = false; // the current Sound Wave already hit (or was blocked by) the kid
  let summonTimers = [];
  let swallowed = null; // instrument taken in phase 2
  let qte = null; // { i, dark }
  let hurtCd = 0;
  let busy = 0; // s a one-shot clip is playing
  let bannerT = 0;
  let bannerMajor = false; // story banners (swallowed instrument) are not covered by skill names

  function play(key, seconds) {
    if (!anim?.has(key)) return;
    anim.play(key, { once: true, restart: true, fade: 0.1, timeScale: anim.clipDuration(key) / seconds });
    busy = seconds;
  }

  // TODO(Task 6): skill names move to ui/bossUi.js.
  function banner(text, minor = false) {
    if (minor && bannerMajor && bannerT > 0) return;
    bannerMajor = !minor;
    bannerEl.textContent = text;
    bannerEl.style.opacity = 1;
    bannerT = 2.5;
  }

  function startPhase(p) {
    phase = p;
    heart.hp = heart.maxHp = BOSS.heartHp[p];
    heart.alive = false;
    heart.dying = 0;
    heartOpen = false;
    heartTimer = 1.5;
    heartGroup.visible = true;
    heartGroup.scale.setScalar(1);
    runner.reset();
    tell.clear();
    summonTimers = BOSS.summon[p].map((s) => ({ ...s, t: 2 }));
    heartEls.forEach((el, i) => el.classList.toggle('gone', i < p));
  }

  function swallowInstrument() {
    const owned = combat.instruments.owned;
    if (owned.length < 2) return;
    const most = [...owned].sort((a, b) => usage[b] - usage[a])[0];
    swallowed = most;
    owned.splice(owned.indexOf(most), 1);
    if (combat.instruments.current === most) combat.instruments.current = owned[0];
    events.emit('switch', { instrument: combat.instruments.current });
    events.emit('bossSwallow', { instrument: most });
    play('swallow', 3);
    banner(`The Sound Swallower swallowed your ${INSTRUMENT_INFO[most].name}!`);
  }

  function startQte() {
    phase = 2;
    heartGroup.visible = false;
    heart.alive = false;
    runner.reset();
    tell.clear();
    for (const e of enemies.list) if (e.alive && !e.static) { e.alive = false; e.mesh.visible = false; }
    play('swallow', 3);
    qte = { i: 0, dark: 0 };
    qteEl.hidden = false;
    hud.hidden = true;
    player.object.visible = false;
    events.emit('bossQte', {});
    showQte();
  }

  function showQte() {
    qteKey.textContent = ARROW[BOSS.qte[qte.i]];
    qteKey.style.setProperty('--c', hex(INSTRUMENT_INFO[QTE_INST[qte.i % 3]].color));
    qteKey.classList.remove('pop');
    void qteKey.offsetWidth; // restart the pop animation
    qteKey.classList.add('pop');
    qteCracks.innerHTML = '<span></span>'.repeat(qte.i);
    qteDark.style.opacity = String(Math.min(0.97, 0.75 + qte.dark));
  }

  function qteInput(input) {
    for (const [chord, code] of Object.entries(KEY_OF)) {
      if (!input.wasPressed(code)) continue;
      if (chord === BOSS.qte[qte.i]) {
        events.emit('attack', { chord, instrument: QTE_INST[qte.i % 3], dir: null, kind: 'press' }); // sounds the chord
        qte.i += 1;
        qte.dark = Math.max(0, qte.dark - 0.05);
        if (qte.i >= BOSS.qte.length) { win(); return; }
      } else {
        events.emit('qteMiss', {});
        qte.dark = Math.min(0.22, qte.dark + 0.06); // darkness squeezes in, no hearts lost
      }
      showQte();
      return;
    }
  }

  function win() {
    phase = 3;
    qteEl.hidden = true;
    player.object.visible = true;
    if (swallowed && !combat.instruments.owned.includes(swallowed)) combat.instruments.owned.push(swallowed);
    play('burst', 2);
    // The ending is the outro cutscene (main.js on bossDefeated); #boss-win stays hidden.
    events.emit('bossDefeated', {});
  }

  offs.push(events.on('kill', ({ enemy }) => {
    if (enemy !== heart || phase > 1) return;
    vfx.airWave('ring', heart.position, null, { radius: 4 });
    events.emit('bossHeartBreak', { phase });
    if (phase === 0) {
      startPhase(1);
      swallowInstrument();
    } else startQte();
  }));

  offs.push(events.on('hit', ({ enemy }) => {
    if (enemy !== heart || hurtCd > 0 || busy > 0) return;
    hurtCd = 1.2;
    play('hurt', 0.5);
  }));

  // Intro: no phase, skills, summons or heart until it is over.
  let intro = createBossIntro({ stage, land, onLand: landed });
  heartGroup.visible = false;
  hud.hidden = true;
  const camAim = new THREE.Vector3();

  function landed() {
    vfx.bossLand(land, 4);
    events.emit('kick', {});
    events.emit('bossHit', { id: 'land', at: land }); // slam thud
    play('point', 1.2);
    banner('The Sound Swallower');
  }

  function introUpdate(dt, input) {
    const done = intro.update(dt, input);
    const { boss: b, squash } = intro.pose;
    group.position.set(b.x, b.y, b.z);
    group.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    const kid = player.position;
    group.rotation.y = Math.atan2(kid.x - b.x, kid.z - b.z);
    if (!done) return;
    intro = null;
    group.scale.setScalar(1);
    hud.hidden = false;
    startPhase(0);
  }

  function update(dt, input) {
    anim?.mixer.update(dt);
    busy = Math.max(0, busy - dt);
    if (busy === 0 && phase < 3) anim?.play('idle', { fade: 0.3 });
    if (bannerT > 0 && (bannerT -= dt) <= 0) bannerEl.style.opacity = 0;
    hurtCd = Math.max(0, hurtCd - dt);

    if (intro) { introUpdate(dt, input); return; }
    if (phase === 2) { qteInput(input); return; }
    if (phase === 3) return;

    // heart open / close cycle (closed = untargetable)
    heartTimer -= dt;
    if (heartTimer <= 0) {
      heartOpen = !heartOpen;
      heartTimer = heartOpen ? BOSS.heartOpen : BOSS.heartClosed;
      heart.alive = heartOpen;
    }
    heartGroup.scale.setScalar(heartOpen ? 1 + 0.08 * Math.sin(performance.now() / 120) : 0.55);
    heartMat.opacity = heartOpen ? 0.95 : 0.35;
    heartMat.color.setHex(heart.flash > 0 ? 0xffffff : 0xff6a5a);
    heart.flash = Math.max(0, heart.flash - dt);
    hpFill.style.transform = `scaleX(${Math.max(0, heart.hp / heart.maxHp).toFixed(3)})`;
    hud.classList.toggle('open', heartOpen);

    // skills (red ground tells), then the slow walk while no skill is running
    const kid = player.position;
    for (const ev of runner.update(dt, { phase, boss: group.position, kid })) skillEvent(ev);
    const wave = runner.wave;
    tell.band(wave);
    if (wave && !waveHit && hitsBand(kid, wave.at, wave.r, wave.thick, PLAYER.radius)) {
      waveHit = hurtKid(wave.at); // a dash through the band dodges it
    }
    if (runner.pull) {
      const p = applyPull(kid, runner.pull, dt, BOSS.walk.minDist); // the kid's dash still works
      kid.x = p.x;
      kid.z = p.z;
    }
    tell.update(dt);
    if (!runner.busy) { // locked in place while a skill tells / acts
      const p = stepToward(group.position, kid, BOSS.walk.speed, dt, BOSS.walk.minDist, spot.arena);
      group.position.x = p.x;
      group.position.z = p.z;
      group.rotation.y = Math.atan2(kid.x - p.x, kid.z - p.z);
    }
    placeHeart();

    // minions rise in the arena
    for (const s of summonTimers) {
      s.t -= dt;
      if (runner.busy) s.t = Math.max(s.t, 0.1); // no summons over a skill
      if (s.t > 0) continue;
      s.t = s.every;
      const alive = enemies.list.filter((e) => e.alive && e.kind === s.kind).length;
      const n = Math.min(s.count, s.max - alive);
      for (let i = 0; i < n; i++) {
        const x = THREE.MathUtils.randFloat(spot.arena.minX + 1.5, spot.arena.maxX - 1.5);
        const z = THREE.MathUtils.randFloat(spot.arena.minZ + 1, spot.arena.maxZ - 4);
        vfx.airTell('ring', { x, z }, null, { radius: 1 }, 0.8);
        enemies.spawn(s.kind, x, z);
      }
      if (n > 0) banner('Summon', true);
      if (n > 0 && busy === 0) play(s.kind === 'woofer' ? 'point' : 'summon', 1.5);
    }
  }

  /** null = no effect (invulnerable / dashing), else the takeHit result. */
  function hurtKid(from) {
    const r = player.takeHit();
    if (r?.hit) { events.emit('playerHit', { enemy: heart }); vfx.blood(player.position, from); }
    return r;
  }

  function skillEvent(ev) {
    if (ev.type === 'tell') {
      tell.circle(ev);
      play(TELL_CLIP[ev.id], ev.life + (ev.id === 'slam' ? 0.8 : 0.3));
      banner(SKILL_NAMES[ev.id], true);
      events.emit('bossTell', { id: ev.id, life: ev.life, at: ev.at });
    } else if (ev.type === 'flash') {
      events.emit('bossFlash', { id: ev.id });
    } else if (ev.type === 'hit') {
      if (ev.id !== 'slam') play('slam', 0.8); // the slam tell's own clip lands on the hit
      vfx.airWave('ring', ev.at, null, { radius: ev.radius });
      if (hitsCircle(player.position, ev.at, ev.radius, PLAYER.radius)) hurtKid(ev.at);
      events.emit('bossHit', { id: ev.id, at: ev.at });
      events.emit('kick', {});
    } else if (ev.type === 'release') {
      waveHit = false;
      events.emit('bossWave', { at: ev.at });
    }
  }

  return {
    update,
    heart,
    get phase() { return phase; },
    /** Live boss position (it walks); main.js frames the camera on it. */
    get position() { return group.position; },
    /** Intro or inside the belly: main.js stops the rest of the sim and only runs the boss. */
    get cinematic() { return !!intro || phase === 2; },
    /** Camera override while a cinematic aims it, else null (main.js frames kid + boss). */
    get camera() {
      if (!intro) return null;
      const k = intro.pose.cam; // 0 = fight framing, 1 = on the boss
      const kid = player.position;
      const b = group.position;
      camAim.set(
        (kid.x + b.x) * 0.5 + (b.x - kid.x) * 0.5 * k,
        1.5 * k,
        (kid.z + b.z) * 0.5 + (b.z - kid.z) * 0.5 * k,
      );
      return { target: camAim, zoom: BOSS.zoom - 0.15 * k, lerp: 10 };
    },
    dispose() {
      offs.forEach((off) => off());
      runner.reset();
      tell.dispose();
      scene.remove(group, heartGroup);
      heart.alive = false;
      const i = enemies.list.indexOf(heart);
      if (i >= 0) enemies.list.splice(i, 1);
      for (const el of [hud, qteEl, winEl, bannerEl]) el.remove();
      player.object.visible = true;
      if (swallowed && !combat.instruments.owned.includes(swallowed)) combat.instruments.owned.push(swallowed);
    },
  };
}
