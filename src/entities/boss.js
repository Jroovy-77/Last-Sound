import * as THREE from 'three';
import { BOSS, CHORD_KEYS, INSTRUMENT_INFO, PLAYER } from '../config.js';
import { instantiate } from './models.js';

// Boss fight: ผู้กลืนเสียง (design-doc "บอส"). Created by main.js when the theater zone loads.
//   Phase 1: slow golden-mic slams on a spotlight circle + Leakers. Break heart 1.
//   Phase 2: swallows the kid's most-used instrument, faster slams, Leakers + Woofers. Break heart 2.
//   Phase 3: swallows the kid. Dark screen, press the shown arrows in order (cannot die). Win.
// The heart is a static target in enemies.list (enemies.addStatic): every attack can hit it, an
// open heart is picked first (`priority`), combos deal BOSS.comboMult x (`comboMult`).
// Monster VFX stay plain white air (vfx.airTell / airWave), like every other monster.

const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };
const KEY_OF = Object.fromEntries(Object.entries(CHORD_KEYS).map(([code, chord]) => [chord, code]));
const QTE_INST = ['guitar', 'drum', 'flute'];
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

export function createBoss({ scene, root, events, vfx, enemies, player, combat, spot }) {
  const offs = [];
  const group = new THREE.Group();
  group.position.set(spot.x, spot.y, spot.z);
  scene.add(group);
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
  heartGroup.position.set(spot.x, spot.y + 2.6, spot.z + 2.2);
  scene.add(heartGroup);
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
  let slamTimer = 3;
  let slam = null; // { at, t }
  let summonTimers = [];
  let swallowed = null; // instrument taken in phase 2
  let qte = null; // { i, dark }
  let hurtCd = 0;
  let busy = 0; // s a one-shot clip is playing
  let bannerT = 0;

  function play(key, seconds) {
    if (!anim?.has(key)) return;
    anim.play(key, { once: true, restart: true, fade: 0.1, timeScale: anim.clipDuration(key) / seconds });
    busy = seconds;
  }

  function banner(text) {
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
    slamTimer = BOSS.slam.every[p];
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
    vfx.special?.heartShatter?.(heart.position, 0xff6a5a);
    vfx.special?.rays?.(heart.position);
    vfx.colorBurst?.(heart.position, { radius: 14 });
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

  function update(dt, input) {
    anim?.mixer.update(dt);
    busy = Math.max(0, busy - dt);
    if (busy === 0 && phase < 3) anim?.play('idle', { fade: 0.3 });
    if (bannerT > 0 && (bannerT -= dt) <= 0) bannerEl.style.opacity = 0;
    hurtCd = Math.max(0, hurtCd - dt);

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

    // golden-mic slam on a spotlight circle where the kid stands
    if (slam) {
      slam.t -= dt;
      if (slam.t <= 0) {
        vfx.airWave('ring', slam.at, null, { radius: BOSS.slam.radius });
        const p = player.position;
        if (Math.hypot(p.x - slam.at.x, p.z - slam.at.z) <= BOSS.slam.radius + PLAYER.radius) {
          const r = player.takeHit();
          if (r?.hit) { events.emit('playerHit', { enemy: heart }); vfx.blood(p, slam.at); }
        }
        events.emit('bossSlam', { at: slam.at });
        slam = null;
      }
    } else if ((slamTimer -= dt) <= 0) {
      slamTimer = BOSS.slam.every[phase];
      slam = { at: { x: player.position.x, z: player.position.z }, t: BOSS.slam.windup };
      vfx.airTell('ring', slam.at, null, { radius: BOSS.slam.radius }, BOSS.slam.windup);
      play('slam', BOSS.slam.windup + 0.8);
      events.emit('enemyWindup', { enemy: heart });
    }

    // minions rise in the arena
    for (const s of summonTimers) {
      if ((s.t -= dt) > 0) continue;
      s.t = s.every;
      const alive = enemies.list.filter((e) => e.alive && e.kind === s.kind).length;
      const n = Math.min(s.count, s.max - alive);
      for (let i = 0; i < n; i++) {
        const x = THREE.MathUtils.randFloat(spot.arena.minX + 1.5, spot.arena.maxX - 1.5);
        const z = THREE.MathUtils.randFloat(spot.arena.minZ + 1, spot.arena.maxZ - 4);
        vfx.airTell('ring', { x, z }, null, { radius: 1 }, 0.8);
        enemies.spawn(s.kind, x, z);
      }
      if (n > 0 && busy === 0) play(s.kind === 'woofer' ? 'point' : 'summon', 1.5);
    }
  }

  startPhase(0);

  return {
    update,
    heart,
    get phase() { return phase; },
    /** Phase 3: the kid is inside the belly; main.js stops the rest of the sim. */
    get swallowedKid() { return phase === 2; },
    dispose() {
      offs.forEach((off) => off());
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
