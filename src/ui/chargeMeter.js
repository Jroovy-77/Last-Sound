import * as THREE from 'three';

// Space heavy attack meter (plan keepdetail-4-8/01): a ring over the kid's head fills while Space
// is held, with ticks at 30 / 60 %. Full: it flashes (the PERFECT window, like the Hades bow's
// Power Shot). A perfect release pops "PERFECT!". DOM overlay placed from the camera each frame.
const MUTED = { guitar: '#d9a35b', drum: '#c0645a', flute: '#8fb4c4' };
const v = new THREE.Vector3();

export function createChargeMeter(root, events) {
  const el = document.createElement('div');
  el.id = 'charge-meter';
  el.innerHTML = '<div class="cm-ring"></div><i class="cm-tick" style="--t:0.3"></i><i class="cm-tick" style="--t:0.6"></i>';
  root.appendChild(el);
  const word = document.createElement('div');
  word.id = 'charge-word';
  root.appendChild(word);

  let wordLeft = 0;
  events.on('chargeRelease', ({ perfect, p }) => {
    if (!perfect && p < 1) return;
    word.textContent = perfect ? 'PERFECT!' : 'FULL';
    word.className = perfect ? 'perfect show' : 'show';
    void word.offsetWidth;
    wordLeft = 0.9;
  });

  return {
    /** heavy: combat.heavy; at: the kid's position. */
    update({ camera, heavy, at, instrument, dt, hidden = false }) {
      const on = heavy.active && !hidden;
      el.classList.toggle('on', on);
      v.set(at.x, 2.4, at.z).project(camera);
      const x = (v.x + 1) * 0.5 * window.innerWidth;
      const y = (1 - v.y) * 0.5 * window.innerHeight;
      if (on) {
        el.style.transform = `translate(${x}px, ${y}px)`;
        el.style.setProperty('--p', heavy.level.toFixed(3));
        el.style.setProperty('--c', MUTED[instrument] ?? '#d9a35b');
        el.classList.toggle('full', heavy.level >= 1);
        el.classList.toggle('flash', heavy.flashing);
      }
      if (wordLeft > 0) {
        wordLeft -= dt;
        word.style.transform = `translate(${x}px, ${y - 28}px)`;
        if (wordLeft <= 0) word.className = '';
      }
    },
  };
}
