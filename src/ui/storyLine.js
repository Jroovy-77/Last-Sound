import { beatLength } from '../world/story.js';

// One story beat at a time, bottom-left over the play (Hi-Fi Rush portrait box / Hades subtitles):
// the game does NOT stop. Each id plays once per session. Timed by update(dt), so it waits while
// the game is paused, a card panel is open or a camera shot runs.
export function createStoryLine(root) {
  const el = document.createElement('div');
  el.id = 'story-line';
  el.innerHTML = '<div class="sl-portrait"></div><div class="sl-text"><b class="sl-name"></b><p></p></div>';
  root.appendChild(el);
  const portrait = el.querySelector('.sl-portrait');
  const name = el.querySelector('.sl-name');
  const text = el.querySelector('p');

  const seen = new Set();
  const queue = []; // { lines, name, icon, delay }
  let cur = null; // { left }

  function show(b) {
    portrait.innerHTML = b.icon ? `<img src="${b.icon}" alt="">` : '';
    el.classList.toggle('narrator', !b.icon);
    name.textContent = b.name ?? '';
    text.innerHTML = b.lines.map((l) => `<span>${l.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</span>`).join('');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    cur = { left: Math.max(beatLength(b.lines), b.hold ?? 0) }; // hold: stays up while its voice plays
    b.onShow?.();
  }

  return {
    /** Queue a beat unless `id` was told already. beat: { lines, name?, icon?, delay?, hold?, onShow? }. */
    tell(id, beat) {
      if (seen.has(id) || !beat?.lines?.length) return;
      seen.add(id);
      queue.push({ delay: 0, ...beat });
    },
    update(dt) {
      if (cur) {
        if ((cur.left -= dt) <= 0) { cur = null; el.classList.remove('show'); }
        return;
      }
      if (queue.length && (queue[0].delay -= dt) <= 0) show(queue.shift());
    },
    /** Zone change: drop what was waiting (what was told stays told). */
    clear() {
      queue.length = 0;
      cur = null;
      el.classList.remove('show');
    },
    get showing() { return !!cur; },
  };
}
