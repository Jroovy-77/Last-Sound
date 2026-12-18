// Starting quest (docs/superpowers/specs/2026-12-17-tutorial-quest-design.md, reordered by keepDetail 3.1):
// the game's point first: every arrow is a chord and a hit.
// bar: one group per chord (↑ ↓ ← →), placed for that chord's attack. Then dash, a skill card, a combo, an instrument
// card, switching. Walking is never taught: it just works from the first frame.
// No DOM here: it listens to game events, counts, and calls hooks to spawn monsters
// and open cards. world/tutorial.js owns it and draws the hint, the quest line and the fence.
import { TUTORIAL_OPENING } from '../config.js';

export const STEPS = ['bar', 'dash', 'skillCard', 'combo', 'instCard', 'switch'];

const BAR_COUNT = TUTORIAL_OPENING.barEnemies;
const COMBO_COUNT = 3;

/**
 * hooks: spawn(n) → enemies ·
 * offerSkills() / offerInstruments() → false if nothing to offer · comboKeys() → button tokens (ui/glyphs.js fmt) ·
 * onChange() · onFinish()
 * barCount: the bar's kills to go on · barSpawn: false = the bar spawns nothing itself (world/tutorial.js
 * places a group per chord and hands them over with adopt())
 */
export function createTutorialQuest({ events, hooks, barCount = BAR_COUNT, barSpawn = true }) {
  let step = null;
  let need = barCount; // the bar's kills to go on (its groups + a first-beat monster still standing)
  let mine = new Set(); // enemies this step spawned (or carried over) and still alive
  let kills = 0;
  let casts = 0;
  let offs = [];

  const spawn = (n) => {
    const out = n > 0 ? hooks.spawn(n) : [];
    for (const e of out) mine.add(e);
    return out;
  };

  function go(next) {
    step = next;
    kills = 0;
    casts = 0;
    mine = new Set();
    if (step === 'bar') {
      need = barCount;
      if (barSpawn) spawn(barCount);
    } else if (step === 'skillCard' && !hooks.offerSkills()) return go('combo');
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
    if (step === 'bar' && kills >= need) go('dash');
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
      offs = [
        events.on('kill', onKill),
        events.on('cast', onCast),
        events.on('cardPick', onCardPick),
        events.on('switch', () => { if (step === 'switch') finish(); }),
      ];
      go('bar');
    },
    stop,
    update(dt, { dashing }) {
      if (step === 'dash' && dashing) go('skillCard');
      // every monster down but no skill cast yet: give the skill something to hit
      else if (step === 'combo' && casts === 0 && mine.size === 0) {
        spawn(1);
        hooks.onChange();
      }
    },
    get active() { return step !== null; },
    /** Count these (spawned outside the quest) as this step's monsters. */
    adopt(list) {
      for (const e of list) mine.add(e);
    },
    get step() { return step; },
    /** Skill casts in the combo step so far. */
    get casts() { return casts; },
    get text() {
      switch (step) {
        case 'bar': return `Play the chords: {atkUp} {atkDown} {atkLeft} {atkRight} ${kills}/${need}`;
        case 'dash': return 'Dash: {dash}';
        case 'skillCard': return 'Choose a skill';
        case 'combo': return `Cast your skill (${hooks.comboKeys().join(' ')}) ${Math.min(casts, 1)}/1 · Defeat ${Math.min(kills, COMBO_COUNT)}/${COMBO_COUNT}`;
        case 'instCard': return 'Choose an instrument';
        case 'switch': return 'Switch instrument: {prev} {next}';
        default: return '';
      }
    },
  };
}
