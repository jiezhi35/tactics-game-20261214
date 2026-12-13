// Screenshot scenes (?shot=battle|ability|boss|victory). Each stages a real
// battle moment through the game's own state — units repositioned mid-fight,
// a forecast open, an ability aimed — so the frame is the game itself.
import { reachableTiles, rangeTiles } from './rules.js';

function place(state, name, x, y, hp) {
  const u = state.units.find((unit) => unit.name === name);
  if (!u) return null;
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp !== undefined) u.hp = hp;
  return u;
}
function setOrder(state, names) {
  const byName = new Map(state.units.map((u) => [u.name, u]));
  const front = names.map((n) => byName.get(n)).filter(Boolean);
  state.order = [...front, ...state.units.filter((u) => !front.includes(u))];
  state.turnIdx = 0;
  state.active = front[0];
}

export function stageShot(name, api) {
  const { state } = api;
  document.getElementById('banner').classList.add('hidden');
  if (name === 'ability') {
    api.startBattle(1);
    state.round = 3;
    const sella = place(state, 'Sella', 4, 4, 17);
    place(state, 'Bram', 5, 3, 26);
    place(state, 'Wren', 3, 2, 19);
    place(state, 'Odile', 3, 5, 22);
    place(state, 'Pike', 6, 5, 15);
    place(state, 'Brute', 7, 4, 31);
    place(state, 'Raider Spear', 7, 3, 20);
    place(state, 'Hexer', 8, 5, 14);
    place(state, 'War Wolf', 6, 2, 12);
    setOrder(state, ['Sella', 'War Wolf', 'Pike', 'Hexer', 'Wren', 'Brute', 'Odile', 'Bram']);
    for (const u of state.units) u.acted = ['Pike', 'Wren'].includes(u.name);
    state.mode = 'ability';
    state.targetTiles = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 11; x++) {
      const d = Math.abs(x - sella.x) + Math.abs(y - sella.y);
      if (d >= 1 && d <= 3) state.targetTiles.push({ x, y });
    }
    state.pending = { kind: 'ability', tile: { x: 7, y: 4 } };
    state.aoeTiles = api.aoeFor(sella, { x: 7, y: 4 });
    state.hover = { x: 7, y: 4 };
    state.cursor = { x: 7, y: 4 };
    api.log('Sella aims Ember Nova at the brute and his guard — Pike, step clear!', 'good');
    api.log('Hexer curses Pike for 6. The pinewood blunts the bolt.', 'bad');
    return;
  }
  if (name === 'boss') {
    api.startBattle(2);
    state.round = 4;
    const pike = place(state, 'Pike', 5, 2, 18);
    place(state, 'Bram', 5, 0, 24); // far side of the captain: the pincer
    place(state, 'Captain Vess', 5, 1, 33);
    place(state, 'Wren', 3, 4, 16);
    place(state, 'Sella', 7, 4, 14);
    place(state, 'Odile', 5, 5, 20);
    place(state, 'Brute', 4, 2, 28);
    setOrder(state, ['Pike', 'Captain Vess', 'Wren', 'Brute', 'Odile', 'Sella', 'Bram']);
    for (const u of state.units) u.acted = ['Bram'].includes(u.name);
    const captain = state.units.find((u) => u.boss);
    captain.shield = 4;
    pike.poison = 0;
    state.mode = 'target';
    state.targetTiles = rangeTiles(state.map, pike);
    state.pending = { kind: 'attack', target: captain };
    state.hover = { x: 5, y: 1 };
    state.cursor = { x: 5, y: 1 };
    api.log('Pike slips behind Captain Vess — Bram holds her front. Flanked!', 'good');
    api.log('Captain Vess strikes Bram for 9. His shield absorbs 4.', 'bad');
    return;
  }
  if (name === 'victory') {
    api.startBattle(2);
    state.round = 6;
    state.stats = { kills: 19, losses: 1, rounds: 6, damageDealt: 342 };
    for (const u of state.units) if (u.team === 'enemy') { u.alive = false; u.hp = 0; u.deathT = 2; }
    place(state, 'Bram', 5, 3, 21);
    place(state, 'Wren', 4, 4, 15);
    place(state, 'Sella', 6, 4, 12);
    place(state, 'Odile', 5, 5, 19);
    place(state, 'Pike', 6, 2, 17);
    state.screen = 'victory';
    state.mode = 'busy';
    state.active = state.units[0];
    // Reuse the real end overlay by faking a boss kill through the flow:
    api.log('Captain Vess falls! The valley is yours.', 'good');
    const overlay = document.getElementById('overlay');
    overlay.innerHTML = '<div class="sheet"><h2>⚑ THE VALLEY IS YOURS</h2>' +
      '<p>Captain Vess\'s banner falls. Ember Banner flies over the ford, ' +
      'the pinewatch and the keep — and the five who carried it are sung of by name.</p>' +
      '<div class="grade">S</div>' +
      '<table><tr><td>Foes felled</td><td>19</td></tr>' +
      '<tr><td>Heroes lost</td><td>1</td></tr>' +
      '<tr><td>Damage dealt</td><td>342</td></tr>' +
      '<tr><td>Difficulty</td><td>Banner</td></tr>' +
      '<tr><td>Score</td><td>1776</td></tr></table>' +
      '<button class="primary big-btn">⚑ New Campaign</button></div>';
    overlay.classList.add('show');
    return;
  }
  // Default cover scene: the ford, mid-battle, Bram on the bridge with his
  // movement tiles lit and a forecast open against the brute.
  state.round = 2;
  const bram = place(state, 'Bram', 5, 4, 27);
  bram.shield = 8;
  place(state, 'Wren', 3, 2, 20);
  place(state, 'Sella', 2, 5, 18);
  place(state, 'Odile', 3, 6, 24);
  const pike = place(state, 'Pike', 6, 3, 19);
  pike.poison = 2;
  const brute = place(state, 'Brute', 6, 4, 29);
  place(state, 'Raider Spear', 7, 5, 17);
  place(state, 'Hexer', 8, 6, 20);
  place(state, 'War Wolf', 8, 2, 13);
  setOrder(state, ['Bram', 'War Wolf', 'Pike', 'Wren', 'Hexer', 'Odile', 'Sella', 'Brute']);
  for (const u of state.units) u.acted = ['Wren', 'Sella'].includes(u.name);
  state.mode = 'move';
  state.reachable = reachableTiles(state.map, state.units, bram);
  state.pending = { kind: 'attack', target: brute };
  state.hover = { x: 6, y: 4 };
  state.cursor = { x: 6, y: 4 };
  api.log('Round 2 — Bram holds the bridge. Blue tiles: his move. The brute is in reach.', 'good');
  api.log('Wren shoots the war wolf for 8 from the pines. No counter — too far.', 'good');
  api.log('Hexer poisons Pike. Odile, Mend is ready.', 'bad');
}
