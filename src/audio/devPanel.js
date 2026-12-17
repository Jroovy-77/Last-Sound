// Dev-only sound panel (?sfx): play any synthesized sound, simulate game events, try the zone reverbs
// and the Muffler dome. Sounds made in JS (Karplus-Strong guitar, room tone) have no sfx-skill audition
// page, so this is where they are heard (docs/sfx-plan.md, step 0).
const ZONES = ['tutorial', 'stage1', 'stage2', 'stage3', 'theater'];

export async function createSoundPanel(audio, events, getPlayer) {
  await audio.ready;
  const el = document.createElement('div');
  el.id = 'sfx-panel';
  el.style.cssText =
    'position:fixed;top:8px;right:8px;z-index:50;width:340px;max-height:92vh;overflow:auto;' +
    'background:rgba(16,16,20,.92);color:#ddd;font:12px/1.3 system-ui,sans-serif;padding:8px 10px;' +
    'border:1px solid #444;border-radius:6px';
  const btn = (label, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'margin:2px;padding:3px 6px;background:#2a2a32;color:#eee;border:1px solid #555;border-radius:4px;cursor:pointer;font:inherit';
    b.onclick = (e) => {
      e.stopPropagation();
      fn();
      b.blur(); // keep arrow keys for the game
    };
    return b;
  };
  const section = (title) => {
    const h = document.createElement('div');
    h.textContent = title;
    h.style.cssText = 'margin:8px 0 2px;color:#e8b34a;font-weight:600';
    el.appendChild(h);
    const box = document.createElement('div');
    el.appendChild(box);
    return box;
  };

  const head = document.createElement('div');
  head.innerHTML = '<b>Sound panel</b> · <span style="opacity:.7">click once to start audio</span>';
  el.appendChild(head);

  const near = () => {
    const p = getPlayer().position;
    return (dx, dz) => ({ position: { x: p.x + dx, z: p.z + dz }, kind: 'stalker' });
  };
  const sim = section('Simulate events');
  const chain = (n, gap, fn) => { for (let i = 0; i < n; i++) setTimeout(fn, i * gap * 1000); };
  sim.append(
    btn('8 hits at once', () => { const e = near(); for (let i = 0; i < 8; i++) events.emit('hit', { enemy: e(3 + i, 0), damage: 10 }); }),
    btn('heavy + stun', () => events.emit('hit', { enemy: near()(-4, 2), damage: 25, stun: true })),
    btn('kill chain ×8', () => chain(8, 0.25, () => events.emit('kill', { enemy: near()((Math.random() - 0.5) * 16, 4) }))),
    btn('multi-kill (one attack)', () => { const id = Math.random(); for (let i = 0; i < 4; i++) events.emit('kill', { enemy: near()(i, 1), attackId: id }); }),
    btn('far left / far right hit', () => { events.emit('hit', { enemy: near()(-22, 0), damage: 10 }); setTimeout(() => events.emit('hit', { enemy: near()(22, 0), damage: 10 }), 400); }),
    btn('guitar: press ×4 (strum d/u)', () => chain(4, 0.4, () => events.emit('attack', { chord: 'C', instrument: 'guitar', kind: 'press' }))),
    btn('guitar: hold ×4 (soft)', () => chain(4, 0.4, () => events.emit('attack', { chord: 'G', instrument: 'guitar', kind: 'held' }))),
    btn('drum: press after idle (flam)', () => events.emit('attack', { chord: 'C', instrument: 'drum', kind: 'press' })),
    btn('drum: hold ×4 (ghost, hands)', () => chain(4, 0.4, () => events.emit('attack', { chord: 'Am', instrument: 'drum', kind: 'held' }))),
    btn('flute: press, then hold ×3', () => chain(4, 0.4, (() => { let i = 0; return () => events.emit('attack', { chord: 'F', instrument: 'flute', kind: i++ ? 'held' : 'press' }); })())),
    btn('finale Lv5 (duck + repeat)', () => {
      events.emit('cast', { id: 'finale', instrument: 'guitar', level: 5 });
      setTimeout(() => events.emit('castRepeat', { id: 'finale', instrument: 'guitar', level: 5 }), 400);
    }),
    btn('player hurt', () => events.emit('playerHit', { enemy: { kind: 'stalker' } })),
  );

  const mon = section('Monster voices (hurt / call / spawn / die)');
  const KINDS = { stalker: 'stk', muffler: 'muf', sludge: 'slg', leaker: 'lkr', woofer: 'wfr' };
  for (const [kind, p] of Object.entries(KINDS)) {
    const row = document.createElement('div');
    row.append(`${kind}: `);
    for (const act of ['hurt', 'call', 'spawn', 'die']) {
      const id = `${p}_${act}`;
      if (audio.soundIds().includes(id)) row.appendChild(btn(act, () => audio.play(id)));
    }
    mon.appendChild(row);
  }
  mon.appendChild(btn('swarm: 6 stalkers hit at once', () => {
    const e = near();
    for (let i = 0; i < 6; i++) events.emit('hit', { enemy: { ...e(i * 2 - 5, 3), alive: true }, damage: 10 });
  }));

  const ten = section('Tension bed');
  const tenState = document.createElement('span');
  const setTen = (v) => { audio.forceIntensity(v); tenState.textContent = ` now: ${v === null ? 'from game' : v}`; };
  for (const v of [0, 0.3, 0.6, 0.85, 1]) ten.appendChild(btn(String(v), () => setTen(v)));
  ten.append(btn('from game', () => setTen(null)), tenState);
  setTen(null);

  const dome = section('Muffler dome');
  const domeState = document.createElement('span');
  const setDome = (v) => { audio.forceDome(v); domeState.textContent = ` now: ${v === null ? 'from game' : v ? 'inside' : 'outside'}`; };
  dome.append(btn('inside', () => setDome(true)), btn('outside', () => setDome(false)), btn('from game', () => setDome(null)), domeState);
  setDome(null);

  const zones = section('Zone reverb + room tone');
  for (const z of ZONES) zones.appendChild(btn(z, () => audio.setZone(z)));

  const groups = new Map();
  for (const id of audio.soundIds().sort()) {
    const g = id.split('_')[0];
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(id);
  }
  const all = section(`All sounds (${audio.soundIds().length})`);
  for (const [g, ids] of groups) {
    const row = document.createElement('div');
    row.style.margin = '3px 0';
    const label = document.createElement('span');
    label.textContent = `${g}: `;
    label.style.opacity = '0.6';
    row.appendChild(label);
    for (const id of ids) row.appendChild(btn(id.slice(g.length + 1) || id, () => audio.play(id)));
    all.appendChild(row);
  }
  document.body.appendChild(el);
  return el;
}
