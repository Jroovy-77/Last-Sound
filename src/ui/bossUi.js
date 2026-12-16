import { INSTRUMENT_INFO } from '../config.js';
import { smudge, fogBank, backGlow, puff, hazeRgb } from './hazeArt.js';

// Boss DOM (entities/boss.js drives it), "Silent Dust" style (docs/ui-design.md): baked haze sprites
// from hazeArt.js as background images, no CSS filters; #ui.calm cuts every animation (style.css).
//   #boss-hud     top-centre: name, 3 hearts, current heart's hp, skill name under it
//   #boss-phase   centre banner on fog + back glow (boss name on landing, Phase II)
//   steal()       the swallowed instrument's HUD icon breaks into fog, then stays a dark "stolen" slot
//   #boss-qte     phase 3 inside the belly

const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // reflow so the animation starts again
  el.classList.add(cls);
}

export function createBossUi(root) {
  root.insertAdjacentHTML('beforeend', `<div id="boss-hud" hidden><div class="boss-name">The Sound Swallower</div>
    <div class="boss-hearts">${'<span>♥</span>'.repeat(3)}</div><div class="boss-hp"><i></i></div>
    <div class="boss-skill"></div></div>
    <div id="boss-phase"><div class="sub"></div><div class="title"></div><div class="rule"></div></div>
    <div id="boss-qte" hidden><div class="qte-dark"></div><div class="qte-key"></div>
    <div class="qte-hint">Press the arrows</div><div class="qte-cracks"></div></div>
    <div id="boss-win" hidden><h1>The world can hear again</h1><p>The end · Thanks for playing</p></div>`);
  const $ = (s) => root.querySelector(s);
  const hud = $('#boss-hud');
  const heartEls = [...hud.querySelectorAll('.boss-hearts span')];
  const hpFill = hud.querySelector('.boss-hp i');
  const skillEl = hud.querySelector('.boss-skill');
  const phaseEl = $('#boss-phase');
  const qteEl = $('#boss-qte');
  const qteKey = qteEl.querySelector('.qte-key');
  const qteDark = qteEl.querySelector('.qte-dark');
  const qteCracks = qteEl.querySelector('.qte-cracks');
  const winEl = $('#boss-win');
  const els = [hud, phaseEl, qteEl, winEl];

  root.style.setProperty('--boss-smudge', smudge());
  root.style.setProperty('--boss-fog', fogBank());
  root.style.setProperty('--boss-glow', backGlow('168,67,47'));

  let hpKey = '';
  let skillTimer = 0;
  let phaseTimer = 0;
  let qteDarkness = 0;
  const stealTimers = [];

  const qte = {
    show(chords, i, colorHex) {
      qteEl.hidden = false;
      qteKey.textContent = ARROW[chords[i]];
      qteKey.style.setProperty('--c', hex(colorHex));
      replay(qteKey, 'pop');
      qteCracks.innerHTML = '<span></span>'.repeat(i);
      qteDark.style.opacity = String(Math.min(0.97, 0.75 + qteDarkness));
    },
    hit() { qteDarkness = Math.max(0, qteDarkness - 0.05); },
    miss() { qteDarkness = Math.min(0.22, qteDarkness + 0.06); },
    hide() { qteEl.hidden = true; },
  };

  return {
    showHud() { hud.hidden = false; },
    hideHud() { hud.hidden = true; },
    /** broken = hearts already broken (0-3). */
    setHearts(broken) { heartEls.forEach((el, i) => el.classList.toggle('gone', i < broken)); },
    setHp(frac, open) {
      const k = `${Math.max(0, frac).toFixed(3)}|${open}`;
      if (k === hpKey) return; // DOM writes only on change
      hpKey = k;
      hpFill.style.transform = `scaleX(${Math.max(0, frac).toFixed(3)})`;
      hud.classList.toggle('open', open);
    },
    /** Small skill name under the boss bar: fades in, holds ~1.6 s, fades out. */
    skillName(text) {
      skillEl.textContent = text;
      replay(skillEl, 'show');
      clearTimeout(skillTimer);
      skillTimer = setTimeout(() => skillEl.classList.remove('show'), 2100);
    },
    /** Centre banner on fog: rises in, holds 2 s, sinks back. */
    phaseBanner(title, sub = '') {
      phaseEl.querySelector('.title').textContent = title;
      phaseEl.querySelector('.sub').textContent = sub;
      replay(phaseEl, 'show');
      clearTimeout(phaseTimer);
      phaseTimer = setTimeout(() => phaseEl.classList.remove('show'), 2900);
    },
    /** The instrument's HUD icon breaks into fog that drifts off, then stays a dark stolen slot. */
    steal(instrument) {
      const el = root.querySelector(`#hud-instruments .inst[data-inst="${instrument}"]`);
      if (!el) return;
      el.style.setProperty('--steal-puff', puff(hazeRgb(INSTRUMENT_INFO[instrument].color), true));
      replay(el, 'stealing');
      stealTimers.push(setTimeout(() => el.classList.add('stolen'), 450));
      stealTimers.push(setTimeout(() => el.classList.remove('stealing'), 1300));
    },
    unsteal() {
      stealTimers.splice(0).forEach(clearTimeout);
      for (const el of root.querySelectorAll('#hud-instruments .inst')) el.classList.remove('stealing', 'stolen');
    },
    qte,
    dispose() {
      clearTimeout(skillTimer);
      clearTimeout(phaseTimer);
      this.unsteal();
      for (const el of els) el.remove();
    },
  };
}
