import { describe, it, expect } from 'vitest';
import { createEvents } from '../src/core/events.js';
import { createTutorialQuest } from '../src/world/tutorialQuest.js';

function setup({ skills = true, insts = true } = {}) {
  const events = createEvents();
  const calls = { spawn: [], offerSkills: 0, offerInstruments: 0, finish: 0 };
  const spawned = [];
  const hooks = {
    spawn(n) {
      calls.spawn.push(n);
      const out = Array.from({ length: n }, () => ({}));
      spawned.push(...out);
      return out;
    },
    offerSkills() { calls.offerSkills++; return skills; },
    offerInstruments() { calls.offerInstruments++; return insts; },
    comboKeys: () => ['↑', '→', '↑'],
    onChange() {},
    onFinish() { calls.finish++; },
  };
  const quest = createTutorialQuest({ events, hooks });
  const killAll = (list) => list.forEach((enemy) => events.emit('kill', { enemy }));
  return { events, quest, calls, spawned, killAll };
}

/** Plays the quest up to (entering) the given step. */
function playTo(t, step) {
  const { quest, events, spawned, killAll } = t;
  quest.start();
  if (step === 'move') return;
  ['KeyW', 'KeyA', 'KeyS', 'KeyD'].forEach((k) => quest.press(k));
  if (step === 'dash') return;
  quest.update(0.1, { dashing: true });
  if (step === 'fight') return;
  killAll(spawned.slice(0, 2));
  if (step === 'skillCard') return;
  events.emit('cardPick', { index: 0 });
}

describe('tutorial quest', () => {
  it('walks all steps in order', () => {
    const t = setup();
    const { quest, events, calls, spawned, killAll } = t;
    quest.start();
    expect(quest.active).toBe(true);
    expect(quest.step).toBe('move');
    ['KeyW', 'KeyA', 'KeyS', 'KeyD'].forEach((k) => quest.press(k));
    expect(quest.step).toBe('dash');
    quest.update(0.1, { dashing: true });
    expect(quest.step).toBe('fight');
    expect(calls.spawn).toEqual([2]);
    killAll(spawned.slice(0, 2));
    expect(quest.step).toBe('skillCard');
    expect(calls.offerSkills).toBe(1);
    events.emit('cardPick', { index: 0 });
    expect(quest.step).toBe('combo');
    expect(calls.spawn).toEqual([2, 3]);
    events.emit('cast', { id: 'wave' });
    killAll(spawned.slice(2, 5));
    expect(quest.step).toBe('instCard');
    expect(calls.offerInstruments).toBe(1);
    events.emit('cardPick', { index: 0 });
    expect(quest.step).toBe('switch');
    events.emit('switch', { instrument: 'drum' });
    expect(calls.finish).toBe(1);
    expect(quest.active).toBe(false);
    expect(quest.step).toBe(null);
  });

  it('quest line text', () => {
    const t = setup();
    const { quest, spawned, killAll } = t;
    quest.start();
    expect(quest.text).toBe('Move: W A S D 0/4');
    quest.press('KeyW');
    expect(quest.text).toBe('Move: W A S D 1/4');
    ['KeyA', 'KeyS', 'KeyD'].forEach((k) => quest.press(k));
    expect(quest.text).toBe('Dash: Shift');
    quest.update(0.1, { dashing: true });
    expect(quest.text).toBe('Defeat them with the arrow keys 0/2');
    killAll(spawned.slice(0, 1));
    expect(quest.text).toBe('Defeat them with the arrow keys 1/2');
    killAll(spawned.slice(1, 2));
    expect(quest.text).toBe('Choose a skill');
    t.events.emit('cardPick', { index: 0 });
    expect(quest.text).toBe('Cast your skill (↑ → ↑) 0/1 · Defeat 0/3');
    t.events.emit('cast', { id: 'wave' });
    killAll(spawned.slice(2, 3));
    expect(quest.text).toBe('Cast your skill (↑ → ↑) 1/1 · Defeat 1/3');
    killAll(spawned.slice(3, 5));
    expect(quest.text).toBe('Choose an instrument');
    t.events.emit('cardPick', { index: 0 });
    expect(quest.text).toBe('Switch instrument: Q / E');
  });

  it('counts each WASD key once', () => {
    const t = setup();
    t.quest.start();
    for (let i = 0; i < 5; i++) t.quest.press('KeyW');
    t.quest.press('KeyX');
    expect(t.quest.text).toBe('Move: W A S D 1/4');
  });

  it('ignores kills of other enemies', () => {
    const t = setup();
    playTo(t, 'fight');
    t.events.emit('kill', { enemy: {} });
    expect(t.quest.text).toBe('Defeat them with the arrow keys 0/2');
  });

  it('respawns a target when step 5 runs out of monsters', () => {
    const t = setup();
    playTo(t, 'combo');
    expect(t.quest.step).toBe('combo');
    t.killAll(t.spawned.slice(2, 5));
    expect(t.quest.step).toBe('combo');
    t.quest.update(0.1, { dashing: false });
    expect(t.calls.spawn).toEqual([2, 3, 1]);
    expect(t.quest.text).toBe('Cast your skill (↑ → ↑) 0/1 · Defeat 3/3');
    t.events.emit('cast', { id: 'wave' });
    expect(t.quest.step).toBe('instCard');
  });

  it('stop() detaches from events', () => {
    const t = setup();
    playTo(t, 'fight');
    t.quest.stop();
    t.killAll(t.spawned.slice(0, 2));
    t.events.emit('cardPick', { index: 0 });
    t.events.emit('switch', {});
    expect(t.calls.offerSkills).toBe(0);
    expect(t.quest.active).toBe(false);
    expect(t.calls.finish).toBe(0);
  });

  it('skips a card step when there is nothing to offer', () => {
    const t = setup({ skills: false });
    playTo(t, 'skillCard');
    expect(t.quest.step).toBe('combo');
  });

  it('cardPick before its step does nothing', () => {
    const t = setup();
    t.quest.start();
    t.events.emit('cardPick', { index: 0 });
    expect(t.quest.step).toBe('move');
  });
});
