import * as THREE from 'three';
import { ENEMIES, MINIBOSS, HP_BARS } from '../config.js';

// Enemy health bars: DOM overlay, one pooled bar per damaged enemy, pinned above its head.
// Hidden until the enemy takes damage (hp < maxHp); fades out when it dies. Two tiers: the HP_BARS.max
// nearest unhurt small enemies within HP_BARS.near m of the kid get a quiet bar (thin, short, faint: just
// "this one is close"); the first hit turns it into the full bar. Big enemies keep the full bar only.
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
      hp: e.maxHp,
      chipHp: e.maxHp,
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

  /** The HP_BARS.max nearest unhurt small enemies close to the kid (a quiet bar already up holds to near + keep). */
  function quietSet(enemies, kid) {
    if (!kid) return new Set();
    const near = [];
    for (const e of enemies.list) {
      if (e.noBar || !e.alive || e.spawning > 0 || e.static || nameOf(e) || e.hp < e.maxHp) continue;
      const d = Math.hypot(e.position.x - kid.x, e.position.z - kid.z);
      if (d <= HP_BARS.near + (bars.get(e)?.quiet ? HP_BARS.keep : 0)) near.push([d, e]);
    }
    return new Set(near.sort((a, b) => a[0] - b[0]).slice(0, HP_BARS.max).map(([, e]) => e));
  }

  /** Call once per rendered frame, after the camera moved. kid: the kid's position for the quiet bars
   * (null: none, e.g. during a camera shot). */
  function update(enemies, camera, dt, kid = null) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const now = performance.now();
    const quiet = quietSet(enemies, kid);
    for (const e of enemies.list) {
      let bar = bars.get(e);
      if (!bar) {
        if (e.noBar || !e.alive) continue; // boss heart has its own HUD
        if (!(e.hp < e.maxHp) && !quiet.has(e)) continue; // never hit and not close: no bar
        bar = make(e);
      }
      const hurt = e.alive && e.hp < e.maxHp;
      if (bar.quiet !== (!hurt && quiet.has(e))) { // tier change: quiet <-> full
        bar.quiet = !hurt && quiet.has(e);
        bar.el.classList.toggle('quiet', bar.quiet);
      }
      // unhurt and no longer one of the close ones (or a pooled enemy back at full hp): fade the bar out
      if (e.alive && !hurt && !bar.quiet && !bar.dead) {
        bar.dead = now;
        bar.el.classList.add('out');
      }
      if (!e.alive && !bar.dead) {
        bar.dead = now;
        bar.el.classList.add('out');
      }
      if (bar.dead && now - bar.dead > FADE_MS) { release(e, bar); continue; }

      const hp = e.alive ? Math.max(0, e.hp) : 0;
      if (hp < bar.hp) {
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
