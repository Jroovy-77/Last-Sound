// Hits counter (right, mid-height): big number + "hits", the damage bonus of the current tier,
// and a thin bar that drains until the streak drops (GROOVE.idleTime). Pops on every skill cast.
import { GROOVE } from '../config.js';

function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

export function createHitsCounter(root) {
  const el = document.createElement('div');
  el.id = 'hud-hits';
  el.innerHTML =
    '<div class="hits-row"><b class="hits-n">0</b><span class="hits-word">hits</span></div>' +
    '<div class="hits-time"><i></i></div><div class="hits-mult"></div>';
  root.appendChild(el);
  const n = el.querySelector('.hits-n');
  const mult = el.querySelector('.hits-mult');
  const time = el.querySelector('.hits-time i');
  let shown = -1;
  let tier = 0;

  return {
    onCast() { replay(el, 'pop'); },
    /** Per frame; t = the clock groove uses. */
    update(groove, t) {
      const h = groove.hits;
      if (h !== shown) {
        if (h < shown && shown > 0) replay(el, 'broke');
        shown = h;
        n.textContent = h;
        el.classList.toggle('idle', h === 0);
      }
      if (groove.tier !== tier) {
        if (groove.tier > tier) replay(el, 'tierup');
        tier = groove.tier;
        el.dataset.tier = tier;
        mult.textContent = tier ? `DMG ×${groove.mult}` : '';
      }
      time.style.transform = `scaleX(${(groove.left(t) / GROOVE.idleTime).toFixed(3)})`;
    },
  };
}
