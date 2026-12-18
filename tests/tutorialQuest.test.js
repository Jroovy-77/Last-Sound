import { describe, it, expect } from 'vitest';
import { createEvents } from '../src/core/events.js';
import { createTutorialQuest } from '../src/world/tutorialQuest.js';

function setup({ skills = true, insts = true, opts = {} } = {}) {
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
  const quest = createTutorialQuest({ events, hooks, ...opts });
  const killAll = (list) => list.forEach((enemy) => events.emit('kill', { enemy }));
  return { events, quest, calls, spawned, killAll };
}

/** Plays the quest up to (entering) the given step. */
function playTo(t, step) {
  const { quest, spawned, killAll } = t;
  quest.start();
  if (step === 'bar') return;
  killAll(spawned.slice(0, 4)); // the bar's 4
  if (step === 'dash') return;
  quest.update(0.1, { dashing: true });
  if (step === 'skillCard') return;
  t.events.emit('cardPick', { index: 0 });
}

describe('tutorial quest', () => {
  it('walks all steps in order, starting on the bar', () => {
    const t = setup();
    const { quest, events, calls, spawned, killAll } = t;
    quest.start();
    expect(quest.active).toBe(true);
    expect(quest.step).toBe('bar');
    expect(calls.spawn).toEqual([4]);
    killAll(spawned.slice(0, 4));
    expect(quest.step).toBe('dash');
    quest.update(0.1, { dashing: true });
    expect(quest.step).toBe('skillCard');
    expect(calls.offerSkills).toBe(1);
    events.emit('cardPick', { index: 0 });
    expect(quest.step).toBe('combo');
    expect(calls.spawn).toEqual([4, 3]);
    events.emit('cast', { id: 'wave' });
    killAll(spawned.slice(4, 7));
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
    expect(quest.text).toBe('Play the chords: {atkUp} {atkDown} {atkLeft} {atkRight} 0/4');
    killAll(spawned.slice(0, 1));
    expect(quest.text).toBe('Play the chords: {atkUp} {atkDown} {atkLeft} {atkRight} 1/4');
    killAll(spawned.slice(1, 4));
    expect(quest.text).toBe('Dash: {dash}');
    quest.update(0.1, { dashing: true });
    expect(quest.text).toBe('Choose a skill');
    t.events.emit('cardPick', { index: 0 });
    expect(quest.text).toBe('Cast your skill (↑ → ↑) 0/1 · Defeat 0/3');
    t.events.emit('cast', { id: 'wave' });
    killAll(spawned.slice(4, 5));
    expect(quest.text).toBe('Cast your skill (↑ → ↑) 1/1 · Defeat 1/3');
    killAll(spawned.slice(5, 7));
    expect(quest.text).toBe('Choose an instrument');
    t.events.emit('cardPick', { index: 0 });
    expect(quest.text).toBe('Switch instrument: {prev} {next}');
  });

  it('ignores kills of other enemies', () => {
    const t = setup();
    playTo(t, 'bar');
    t.events.emit('kill', { enemy: {} });
    expect(t.quest.text).toBe('Play the chords: {atkUp} {atkDown} {atkLeft} {atkRight} 0/4');
  });

  it('respawns a target when the combo step runs out of monsters', () => {
    const t = setup();
    playTo(t, 'combo');
    expect(t.quest.step).toBe('combo');
    t.killAll(t.spawned.slice(4, 7));
    expect(t.quest.step).toBe('combo');
    t.quest.update(0.1, { dashing: false });
    expect(t.calls.spawn).toEqual([4, 3, 1]);
    expect(t.quest.text).toBe('Cast your skill (↑ → ↑) 0/1 · Defeat 3/3');
    t.events.emit('cast', { id: 'wave' });
    expect(t.quest.step).toBe('instCard');
  });

  it('stop() detaches from events', () => {
    const t = setup();
    t.quest.start();
    t.quest.stop();
    t.killAll(t.spawned);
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
    expect(t.quest.step).toBe('bar');
  });

  it('the bar can take its monsters from outside (a group per chord) and counts only those', () => {
    const t = setup({ opts: { barCount: 5, barSpawn: false } });
    t.quest.start();
    expect(t.calls.spawn).toEqual([]); // nothing spawned for the bar itself
    expect(t.quest.text).toBe('Play the chords: {atkUp} {atkDown} {atkLeft} {atkRight} 0/5');
    const groupA = [{}, {}, {}];
    t.quest.adopt(groupA);
    t.killAll(groupA);
    t.events.emit('kill', { enemy: {} }); // not the quest's
    expect(t.quest.text).toBe('Play the chords: {atkUp} {atkDown} {atkLeft} {atkRight} 3/5');
    const groupB = [{}, {}];
    t.quest.adopt(groupB);
    t.killAll(groupB);
    expect(t.quest.step).toBe('dash');
  });
});
