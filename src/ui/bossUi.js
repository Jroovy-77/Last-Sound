import { INSTRUMENT_INFO } from '../config.js';
import { smudge, fogBank, backGlow, puff, hazeRgb } from './hazeArt.js';
import { chordMark } from './glyphs.js';

// Boss DOM (entities/boss.js drives it), "Silent Dust" style (docs/ui-design.md): baked haze sprites
// from hazeArt.js as background images, no CSS filters; #ui.calm cuts every animation (style.css).
//   #boss-hud     top-centre: name, 3 hearts, current heart's hp, skill name under it
//   #boss-phase   centre banner on fog + back glow (boss name on landing, Phase II)
//   steal()       the swallowed instrument's HUD icon breaks into fog, then stays a dark "stolen" slot
//   #boss-qte     phase 3 inside the belly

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
    <div id="boss-suck" hidden></div>
    <div id="boss-qte" hidden><div class="qte-dark"></div><div class="qte-fissures"></div>
    <div class="qte-stage"><div class="qte-fog"></div><div class="qte-glow"></div><div class="qte-key"></div>
    <div class="qte-next"><span></span><span></span></div><div class="qte-sparks"></div></div>
    <div class="qte-hint">Play the chords</div></div>
    <div id="boss-burst" hidden><div class="light"></div><div class="dark"></div></div>
    <div id="boss-win" hidden><h1>The world can hear again</h1><p>The end · Thanks for playing</p></div>`);
  const $ = (s) => root.querySelector(s);
  const hud = $('#boss-hud');
  const heartEls = [...hud.querySelectorAll('.boss-hearts span')];
  const hpFill = hud.querySelector('.boss-hp i');
  const skillEl = hud.querySelector('.boss-skill');
  const phaseEl = $('#boss-phase');
  const qteEl = $('#boss-qte');
  const qteStage = qteEl.querySelector('.qte-stage');
  const qteKey = qteEl.querySelector('.qte-key');
  const qteGlow = qteEl.querySelector('.qte-glow');
  const qteNext = [...qteEl.querySelectorAll('.qte-next span')];
  const qteDark = qteEl.querySelector('.qte-dark');
  const qteFissures = qteEl.querySelector('.qte-fissures');
  const qteSparks = qteEl.querySelector('.qte-sparks');
  const suckEl = $('#boss-suck');
  const winEl = $('#boss-win');
  const burstEl = $('#boss-burst');
  const els = [hud, phaseEl, suckEl, qteEl, burstEl, winEl];

  root.style.setProperty('--boss-smudge', smudge());
  root.style.setProperty('--boss-fog', fogBank());
  root.style.setProperty('--boss-glow', backGlow('168,67,47'));

  let hpKey = '';
  let skillTimer = 0;
  let phaseTimer = 0;
  let qteDarkness = 0;
  const stealTimers = [];
  const fxTimers = [];

  // Belly QTE in light and fog: the current arrow glows in its instrument's colour on a back glow
  // and a bank of fog; the next two wait small and dim; every hit opens a fissure of light.
  const qte = {
    show(chords, i, colorHex) {
      suckEl.hidden = true;
      qteEl.hidden = false;
      const rgb = hazeRgb(colorHex, 0.8);
      qteKey.innerHTML = chordMark(chords[i]);
      qteStage.style.setProperty('--c', hex(colorHex));
      qteStage.style.setProperty('--c-rgb', rgb);
      qteGlow.style.backgroundImage = backGlow(rgb);
      qteNext.forEach((el, n) => { el.innerHTML = chords[i + 1 + n] ? chordMark(chords[i + 1 + n]) : ''; });
      replay(qteKey, 'pop');
      while (qteFissures.children.length < i) addFissure(qteFissures.children.length);
      qteDark.style.opacity = String(Math.min(1, 0.93 + qteDarkness));
    },
    hit() {
      qteDarkness = Math.max(0, qteDarkness - 0.02);
      for (let n = 0; n < 7; n++) { // sparks drift up off the arrow
        const sp = document.createElement('i');
        sp.style.setProperty('--dx', `${(Math.random() - 0.5) * 9}em`);
        sp.style.setProperty('--dy', `${-3 - Math.random() * 4}em`);
        sp.style.animationDelay = `${n * 0.02}s`;
        qteSparks.append(sp);
        fxTimers.push(setTimeout(() => sp.remove(), 800));
      }
    },
    miss() {
      qteDarkness = Math.min(0.07, qteDarkness + 0.03);
      replay(qteStage, 'miss');
    },
    hide() { qteEl.hidden = true; suckEl.hidden = true; },
  };

  /** One slanted crack of light in the belly wall, placed by a seed so the same hit looks the same. */
  function addFissure(i) {
    const r = (k) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    const f = document.createElement('i');
    f.style.left = `${8 + r(1) * 78}%`;
    f.style.top = `${10 + r(2) * 72}%`;
    f.style.width = `${10 + r(3) * 16}em`;
    f.style.setProperty('--rot', `${-60 + r(4) * 120}deg`);
    qteFissures.append(f);
  }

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
    /** Last chord: the fissures blaze, light floods out from the centre to white, holds, then sinks
     *  to the cutscene's dark (#0b0a08). Resolves when the screen is fully dark. */
    burst() {
      qteEl.classList.add('bursting');
      burstEl.hidden = false;
      replay(burstEl, 'go');
      return new Promise((done) => fxTimers.push(setTimeout(done, 3000)));
    },
    /** Sucked in: a soft circle of view closes to black over `seconds`. */
    suckIn(seconds) {
      suckEl.style.setProperty('--suck-t', `${seconds}s`);
      suckEl.classList.remove('closing');
      suckEl.hidden = false;
      void suckEl.offsetWidth;
      suckEl.classList.add('closing');
      return new Promise((done) => fxTimers.push(setTimeout(done, seconds * 1000)));
    },
    qte,
    dispose() {
      fxTimers.splice(0).forEach(clearTimeout);
      clearTimeout(skillTimer);
      clearTimeout(phaseTimer);
      this.unsteal();
      for (const el of els) el.remove();
    },
  };
}
