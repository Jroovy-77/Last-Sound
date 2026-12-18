// Quest tracker under the minimap (look: Diablo 4's objective list). A fixed-width column, right
// aligned, that wraps instead of running off the screen:
//   main:  the stage goal, a title and one row per objective (count turns gold when done)
//   event: the chest ring while it is shut: a countdown bar + "clear the ring" + monsters left
// A row's text may name buttons, as {dash} (ui/glyphs.js).
// When the event is up the main goal steps back (dimmed). Results flash on the event header.

import { fmt } from './glyphs.js';

const clockText = (s) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Pure: the event section's text and bar from cages.active ({ time, total, left }). */
export function eventView(ev, warnAt = 10) {
  return {
    clock: clockText(ev.time),
    fill: Math.max(0, Math.min(1, ev.time / ev.total)),
    warn: ev.time <= warnAt,
    left: `Monsters left: ${ev.left}`,
  };
}

export function createQuestTracker(parent) {
  const el = document.createElement('div');
  el.className = 'qt';
  el.hidden = true;
  el.innerHTML = `
    <section class="qt-main"><h4 class="qt-title"></h4><ul class="qt-rows"></ul></section>
    <section class="qt-event" hidden>
      <h4 class="qt-title"><span class="qt-ev-name">Locked Chest</span><i class="qt-ico"></i></h4>
      <div class="qt-timer"><i class="qt-glass">⧗</i><div class="qt-bar"><i></i></div><b class="qt-clock"></b></div>
      <ul class="qt-rows"><li class="qt-goal"></li><li class="qt-left"></li></ul>
    </section>`;
  parent.appendChild(el);
  const main = el.querySelector('.qt-main');
  const mainTitle = main.querySelector('.qt-title');
  const mainRows = main.querySelector('.qt-rows');
  const ev = el.querySelector('.qt-event');
  const evName = ev.querySelector('.qt-ev-name');
  const bar = ev.querySelector('.qt-bar i');
  const clock = ev.querySelector('.qt-clock');
  const left = ev.querySelector('.qt-left');
  const goal = ev.querySelector('.qt-goal');
  const timer = ev.querySelector('.qt-timer');
  let resultT = 0;
  let lastBottom = -1;

  function li(text, count, done) {
    const row = document.createElement('li');
    row.innerHTML = fmt(text);
    if (count) {
      const b = document.createElement('b');
      b.textContent = ` ${count}`;
      row.appendChild(b);
    }
    row.classList.toggle('done', !!done);
    return row;
  }

  return {
    /** title: section header (null hides the tracker); rows: [{ text, count?, done? }]. */
    setMain(title, rows = []) {
      el.hidden = !title;
      mainTitle.textContent = title ?? '';
      mainRows.replaceChildren(...rows.map((r) => li(r.text, r.count, r.done)));
    },
    /** Per frame: the chest ring (cages.active) or null; dt counts down a result flash. */
    update(active, dt) {
      if (resultT > 0 && (resultT -= dt) <= 0) { ev.hidden = true; ev.className = 'qt-event'; }
      if (active?.phase === 'break') { // ring cleared: the next step is the chest itself
        if (resultT <= 0) {
          ev.hidden = false;
          ev.className = 'qt-event open';
          evName.textContent = 'Chest unlocked';
          timer.hidden = true;
          goal.textContent = 'Break the chest';
          left.hidden = true;
        }
      } else if (active) {
        const v = eventView(active);
        resultT = 0;
        ev.hidden = false;
        ev.className = 'qt-event';
        evName.textContent = 'Locked Chest';
        timer.hidden = false;
        goal.textContent = 'Clear the monsters in the ring';
        left.hidden = false;
        bar.style.transform = `scaleX(${v.fill.toFixed(3)})`;
        clock.textContent = v.clock;
        ev.classList.toggle('warn', v.warn);
        left.textContent = v.left;
      }
      main.classList.toggle('dim', !ev.hidden);
      // the hits counter (style.css #hud-hits) sits below the tracker: publish where it ends
      const bottom = el.hidden ? 0 : Math.round(el.getBoundingClientRect().bottom);
      if (bottom !== lastBottom) { lastBottom = bottom; document.documentElement.style.setProperty('--qt-bottom', `${bottom}px`); }
    },
    /** The ring ended: 'clear' (gold, chest broken) or 'fail' (red), shown for a moment. */
    result(kind) {
      ev.hidden = false;
      ev.className = `qt-event ${kind}`;
      evName.textContent = kind === 'clear' ? 'Page of music found' : 'Out of time · come back to retry';
      resultT = 2.5;
    },
  };
}
