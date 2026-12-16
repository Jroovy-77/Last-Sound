import { INSTRUMENTS, INSTRUMENT_INFO, COMBOS, COMBO_ORDER } from '../config.js';

// DOM HUD: hearts (top-right; minimap is top-left, see minimap.js), instruments (bottom-left), last 3 beats (bottom center),
// combo list with progress + cooldown (bottom-right). Timer and Song bar come in Phases 6-7.

const ARROWS = { C: '↑', G: '→', Am: '↓', F: '←' };
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

export function createHud(root) {
  root.insertAdjacentHTML(
    'beforeend',
    `<div id="hud-hearts"></div>
     <div id="hud-instruments">
       <span class="hud-key">Q</span>
       ${INSTRUMENTS.map((i) => `<div class="inst" data-inst="${i}" style="--c:${hex(INSTRUMENT_INFO[i].color)}">${INSTRUMENT_INFO[i].name}</div>`).join('')}
       <span class="hud-key">E</span>
     </div>
     <div id="hud-beats">${[0, 1, 2].map(() => '<div class="beat"></div>').join('')}</div>
     <div id="hud-combos">
       ${COMBO_ORDER.map((id) => `<div class="combo" data-id="${id}">
          <div class="cd"></div>
          <span class="keys">${COMBOS[id].keys.map((k) => `<b>${ARROWS[k]}</b>`).join('')}</span>
          <span class="name">${COMBOS[id].name}</span>
          <span class="lv"></span>
        </div>`).join('')}
     </div>`,
  );

  const heartsEl = root.querySelector('#hud-hearts');
  const instEls = Object.fromEntries([...root.querySelectorAll('.inst')].map((el) => [el.dataset.inst, el]));
  const beatEls = [...root.querySelectorAll('.beat')];
  const comboEls = Object.fromEntries(
    [...root.querySelectorAll('.combo')].map((el) => [
      el.dataset.id,
      { el, cd: el.querySelector('.cd'), lv: el.querySelector('.lv'), keys: [...el.querySelectorAll('.keys b')] },
    ]),
  );

  let lastHearts = '';

  return {
    update({ hearts, maxHearts, combat }) {
      const h = `${hearts}/${maxHearts}`;
      if (h !== lastHearts) {
        lastHearts = h;
        heartsEl.innerHTML = Array.from({ length: maxHearts }, (_, i) =>
          `<span class="heart${i < hearts ? '' : ' empty'}">♥</span>`).join('');
      }

      const { instruments, skills, tracker } = combat;
      for (const i of INSTRUMENTS) {
        instEls[i].classList.toggle('owned', instruments.owned.includes(i));
        instEls[i].classList.toggle('active', instruments.current === i);
      }

      const now = combat.now();
      const recent = tracker.recent(now);
      beatEls.forEach((el, i) => {
        const b = recent[i];
        el.textContent = b ? ARROWS[b.chord] : '';
        el.style.setProperty('--c', b ? hex(INSTRUMENT_INFO[b.instrument].color) : '#444');
        el.classList.toggle('on', !!b);
      });

      const progress = tracker.progress(now);
      for (const id of COMBO_ORDER) {
        const c = comboEls[id];
        const lv = skills.level(id);
        const f = skills.cooldownFraction(id);
        c.el.classList.toggle('locked', lv === 0);
        c.el.classList.toggle('ready', lv > 0 && f === 0);
        c.lv.textContent = lv ? `Lv${lv}` : '🔒';
        c.cd.style.width = `${Math.round(f * 100)}%`;
        const p = lv > 0 && f === 0 ? progress[id] : 0;
        c.keys.forEach((k, i) => {
          k.classList.toggle('done', i < p);
          k.classList.toggle('next', p > 0 && i === p);
        });
      }
    },
  };
}
