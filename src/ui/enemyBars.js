import * as THREE from 'three';
import { ENEMIES, MINIBOSS, HP_BARS } from '../config.js';

// Enemy health bars: DOM overlay, one pooled bar per damaged enemy, pinned above its head.
// Only close to the kid: shown within HP_BARS.near m, hidden past near + HP_BARS.keep (a far enemy just hit
// keeps its bar HP_BARS.hitShow s so the hit reads, then it goes too: no clutter); fades out when it dies.
// Red fill drops at once, a pale "chip" trails behind it so the size of each hit reads.
// Big enemies (Muffler) get a name plate and one tick per hit point.

const NAMES = { muffler: 'Muffler' };
const nameOf = (e) => (e.boss && MINIBOSS.names[e.kind]) || NAMES[e.kind];
const HEAD = 0.35; // m above the model's top
const FADE_MS = 350;
const v = new THREE.Vector3();

function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // reflow so the animation starts again
  el.classList.add(cls);
}

export function createEnemyBars(root) {
  const layer = document.createElement('div');
  layer.id = 'hud-enemybars';
  root.prepend(layer); // under the rest of the HUD
  const bars = new Map(); // enemy -> bar
  const lastHp = new WeakMap(); // hp when its bar last went away (a drop below it = a fresh hit)
  const free = [];

  function make(e) {
    const el = free.pop() || document.createElement('div');
    const big = !!nameOf(e);
    el.className = big ? 'ebar big' : 'ebar';
    el.innerHTML = (big ? `<div class="ebar-name">${nameOf(e)}</div>` : '') +
      '<div class="ebar-track"><i class="chip"></i><i class="fill"></i></div>';
    el.style.setProperty('--n', e.maxHp);
    el.style.visibility = '';
    layer.appendChild(el);
    const bar = {
      el,
      fill: el.querySelector('.fill'),
      chip: el.querySelector('.chip'),
      hp: lastHp.get(e) ?? e.maxHp,
      chipHp: lastHp.get(e) ?? e.maxHp,
      hitAt: performance.now(),
      chipDelay: 0,
      dead: 0,
      height: (ENEMIES[e.kind]?.modelHeight ?? 1) + HEAD,
    };
    bars.set(e, bar);
    replay(el, 'in');
    return bar;
  }

  function release(e, bar) {
    bar.el.remove();
    free.push(bar.el);
    bars.delete(e);
  }

  /** Call once per rendered frame, after the camera moved. */
  function update(enemies, camera, dt, kid = null) {
    const near = (e, r) => kid && Math.hypot(e.position.x - kid.x, e.position.z - kid.z) <= r;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const now = performance.now();
    for (const e of enemies.list) {
      let bar = bars.get(e);
      if (!bar) {
        if (e.noBar || !e.alive || e.spawning > 0) continue; // boss heart has its own HUD; a crawl-out waits
        if (!near(e, HP_BARS.near) && !(e.hp < e.maxHp && e.hp < (lastHp.get(e) ?? e.maxHp))) { lastHp.set(e, e.hp); continue; } // far: only a fresh hit shows it
        bar = make(e);
      }
      // Pooled enemy respawned at full hp: drop the old bar.
      // (or out of range and no fresh hit)
      if (e.alive && !bar.dead && !near(e, HP_BARS.near + HP_BARS.keep) && now - bar.hitAt > HP_BARS.hitShow * 1000) { lastHp.set(e, e.hp); release(e, bar); continue; }
      if (!e.alive && !bar.dead) {
        bar.dead = now;
        bar.el.classList.add('out');
      }
      if (bar.dead && now - bar.dead > FADE_MS) { release(e, bar); continue; }

      const hp = e.alive ? Math.max(0, e.hp) : 0;
      if (hp < bar.hp) {
        bar.hitAt = now;
        bar.chipDelay = 0.35; // chip waits, then drains
        replay(bar.el, 'hit');
      }
      bar.hp = hp;
      if (bar.chipDelay > 0) bar.chipDelay -= dt;
      else bar.chipHp = Math.max(hp, bar.chipHp - e.maxHp * dt * 1.6);
      bar.fill.style.transform = `scaleX(${(hp / e.maxHp).toFixed(3)})`;
      bar.chip.style.transform = `scaleX(${(bar.chipHp / e.maxHp).toFixed(3)})`;
      bar.el.classList.toggle('low', hp / e.maxHp <= 0.3);

      v.set(e.position.x, e.position.y + bar.height, e.position.z).project(camera);
      const off = v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1;
      bar.el.style.visibility = off ? 'hidden' : '';
      if (!off) {
        bar.el.style.transform =
          `translate(${((v.x + 1) * 0.5 * w).toFixed(1)}px, ${((1 - v.y) * 0.5 * h).toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
  }

  function clear() {
    for (const [e, bar] of bars) release(e, bar);
  }

  return { update, clear };
}
