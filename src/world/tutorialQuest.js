// Starting quest (docs/superpowers/specs/2026-12-17-tutorial-quest-design.md): forced steps, in order.
// No DOM here: it listens to game events, counts, and calls hooks to spawn monsters and open cards.
// world/tutorial.js owns it and draws the hint, the quest line and the fence.

export const STEPS = ['move', 'dash', 'fight', 'skillCard', 'combo', 'instCard', 'switch'];

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const FIGHT_COUNT = 2;
const COMBO_COUNT = 3;

/**
 * hooks: spawn(n) → enemies · offerSkills() / offerInstruments() → false if nothing to offer ·
 * comboKeys() → arrow glyphs · onChange() · onFinish()
 */
export function createTutorialQuest({ events, hooks }) {
  let step = null;
  let moved = new Set();
  let mine = new Set(); // enemies this step spawned and still alive
  let kills = 0;
  let casts = 0;
  let offs = [];

  const spawn = (n) => { for (const e of hooks.spawn(n)) mine.add(e); };

  function go(next) {
    step = next;
    kills = 0;
    casts = 0;
    mine = new Set();
    if (step === 'fight') spawn(FIGHT_COUNT);
    else if (step === 'skillCard' && !hooks.offerSkills()) return go('combo');
    else if (step === 'combo') spawn(COMBO_COUNT);
    else if (step === 'instCard' && !hooks.offerInstruments()) return go('switch');
    hooks.onChange();
  }

  function finish() {
    stop();
    hooks.onFinish();
  }

  function stop() {
    offs.forEach((off) => off());
    offs = [];
    step = null;
  }

  function onKill({ enemy }) {
    if (!mine.delete(enemy)) return;
    kills++;
    if (step === 'fight' && kills >= FIGHT_COUNT) go('skillCard');
    else if (step === 'combo' && kills >= COMBO_COUNT && casts > 0) go('instCard');
    else hooks.onChange();
  }

  function onCast() {
    if (step !== 'combo') return;
    casts++;
    if (kills >= COMBO_COUNT) go('instCard');
    else hooks.onChange();
  }

  function onCardPick() {
    if (step === 'skillCard') go('combo');
    else if (step === 'instCard') go('switch');
  }

  return {
    start() {
      stop();
      moved = new Set();
      offs = [
        events.on('kill', onKill),
        events.on('cast', onCast),
        events.on('cardPick', onCardPick),
        events.on('switch', () => { if (step === 'switch') finish(); }),
      ];
      go('move');
    },
    stop,
    press(code) {
      if (step !== 'move' || !MOVE_KEYS.includes(code) || moved.has(code)) return;
      moved.add(code);
      if (moved.size >= MOVE_KEYS.length) go('dash');
      else hooks.onChange();
    },
    update(dt, { dashing }) {
      if (step === 'dash' && dashing) go('fight');
      // every monster down but no skill cast yet: give the skill something to hit
      else if (step === 'combo' && casts === 0 && mine.size === 0) {
        spawn(1);
        hooks.onChange();
      }
    },
    get active() { return step !== null; },
    get step() { return step; },
    get text() {
      switch (step) {
        case 'move': return `Move: W A S D ${moved.size}/4`;
        case 'dash': return 'Dash: Shift';
        case 'fight': return `Defeat them with the arrow keys ${kills}/${FIGHT_COUNT}`;
        case 'skillCard': return 'Choose a skill';
        case 'combo': return `Cast your skill (${hooks.comboKeys().join(' ')}) ${Math.min(casts, 1)}/1 · Defeat ${Math.min(kills, COMBO_COUNT)}/${COMBO_COUNT}`;
        case 'instCard': return 'Choose an instrument';
        case 'switch': return 'Switch instrument: Q / E';
        default: return '';
      }
    },
  };
}
