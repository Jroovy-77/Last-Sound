import { describe, it, expect } from 'vitest';
import { ACTIONS, actionsOf, bindable, createBindings } from '../src/core/bindings.js';
import { createInput, padStyle, stickAxis } from '../src/core/input.js';
import { label, symbol } from '../src/ui/glyphs.js';

const store = (init = null) => {
  let v = init;
  return { getItem: () => v, setItem: (_, x) => { v = x; }, get value() { return v; } };
};

describe('bindings', () => {
  it('every action has its own default on each device', () => {
    for (const dev of ['key', 'pad']) {
      const codes = actionsOf(dev).map((a) => a[dev]);
      expect(new Set(codes).size).toBe(codes.length);
      codes.forEach((c) => expect(bindable(dev, c)).toBe(true));
    }
    expect(actionsOf('key').length).toBe(ACTIONS.length);
  });
  it('a button in use trades places, and the change is kept', () => {
    const s = store();
    const b = createBindings(s);
    expect(b.bind('pad', 'dash', 'B4')).toBe('prev');
    expect(b.of('pad', 'prev')).toBe('B7');
    expect(createBindings(s).of('pad', 'dash')).toBe('B4');
    b.reset('pad');
    expect(createBindings(s).of('pad', 'dash')).toBe('B7');
  });
  it('devices are separate', () => {
    const b = createBindings(store());
    b.bind('key', 'dash', 'KeyK');
    expect(b.of('pad', 'dash')).toBe('B7');
  });
  it('refuses system keys and the Xbox / PS button', () => {
    const b = createBindings(store());
    for (const k of ['ControlLeft', 'AltLeft', 'MetaLeft', 'F5', '']) expect(b.bind('key', 'dash', k)).toBe(false);
    expect(b.bind('pad', 'dash', 'B16')).toBe(false);
  });
  it('broken or doubled saves fall back to the defaults', () => {
    expect(createBindings(store('{oops')).of('key', 'dash')).toBe('Shift');
    expect(createBindings(store(JSON.stringify({ key: { dash: 'KeyQ' } }))).of('key', 'dash')).toBe('Shift');
  });
});

describe('controller input', () => {
  function setup(save = null) {
    const on = {};
    const target = { addEventListener: (t, fn) => { on[t] = fn; } };
    const pad = { id: 'DualSense Wireless Controller', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) };
    let pads = [pad];
    const b = createBindings(store(save));
    const input = createInput(b, target, () => pads);
    const set = (i, v) => { pad.buttons[i] = { pressed: v > 0, value: v }; };
    return { input, b, pad, set, on, unplug: () => { pads = [null]; } };
  }
  it('a press is one press, latched until the step', () => {
    const { input, set } = setup();
    set(3, 1);
    input.poll(0);
    input.poll(16);
    expect(input.wasPressed('atkUp')).toBe(true);
    input.endStep();
    input.poll(32);
    expect(input.wasPressed('atkUp')).toBe(false);
    expect(input.isDown('atkUp')).toBe(true);
    expect(input.device).toBe('pad');
    expect(input.pad.style).toBe('ps');
  });
  it('a trigger resting near its edge does not flicker', () => {
    const { input, set } = setup();
    let n = 0;
    input.onPress((p) => { if (p.action === 'dash') n++; });
    [0.2, 0.5, 0.4, 0.5, 0.4, 0.1, 0.6].forEach((v, i) => { set(7, v); input.poll(i); });
    expect(n).toBe(2);
  });
  it('the D-pad walks until it gets another job', () => {
    const { input, set, b } = setup();
    set(12, 1);
    input.poll(0);
    expect(input.moveAxis()).toEqual({ x: 0, y: 1 });
    b.bind('pad', 'atkUp', 'B12');
    expect(input.moveAxis()).toEqual({ x: 0, y: 0 });
  });
  it('the stick walks, and moves a menu once per tilt, then repeats', () => {
    const { input, pad } = setup();
    const navs = [];
    input.onPress((p) => { if (p.nav) navs.push([p.nav, p.repeat]); });
    pad.axes[1] = 1;
    input.poll(0);
    input.poll(100);
    expect(input.moveAxis().y).toBeCloseTo(-1);
    expect(navs).toEqual([['down', false]]);
    input.poll(500);
    expect(navs[1]).toEqual(['down', true]);
  });
  it('an early handler holds a press back from the sim', () => {
    const { input, set } = setup();
    input.onPress((p) => p.action === 'dash', { early: true });
    set(7, 1);
    input.poll(0);
    expect(input.wasPressed('dash')).toBe(false);
  });
  it('unplugging tells the game and goes back to the keyboard', () => {
    const { input, set, unplug } = setup();
    let lost = 0;
    input.onPadLost(() => lost++);
    set(0, 1);
    input.poll(0);
    unplug();
    input.poll(16);
    input.poll(32);
    expect(lost).toBe(1);
    expect(input.device).toBe('key');
    expect(input.isDown('atkDown')).toBe(false);
  });
  it('both Shift keys are one key; browser shortcuts pass', () => {
    const { input, on } = setup();
    const ev = (code, o = {}) => ({ code, repeat: false, preventDefault() { this.prevented = true; }, ...o });
    on.keydown(ev('ShiftRight'));
    expect(input.wasPressed('dash')).toBe(true);
    const reload = ev('KeyE', { ctrlKey: true });
    on.keydown(reload);
    expect(reload.prevented).toBeUndefined();
    expect(input.wasPressed('next')).toBe(false);
  });
  it('stick dead zone and controller names', () => {
    expect(stickAxis(0.1, 0.1)).toEqual({ x: 0, y: 0 });
    expect(stickAxis(1, 0).x).toBeCloseTo(1);
    expect(padStyle('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)')).toBe('xbox');
    expect(padStyle('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)')).toBe('ps');
    expect(padStyle('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
  });
  it('button names follow the controller', () => {
    expect(label('pad', 'B7', 'xbox')).toBe('RT');
    expect(label('pad', 'B7', 'ps')).toBe('R2');
    expect(label('key', 'KeyK')).toBe('K');
    expect(symbol('pad', 'B3', 'xbox')).toContain('>Y<');
    expect(symbol('pad', 'B12', 'ps')).toContain('D-pad up');
  });
});
