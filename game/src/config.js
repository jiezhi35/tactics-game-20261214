// Ember Banner — board geometry, terrain table and tuning constants.
export const COLS = 11;
export const ROWS = 8;
export const TILE = 72;
export const BOARD_W = COLS * TILE;   // 792
export const BOARD_H = ROWS * TILE;   // 576

// Terrain: move cost to enter (Infinity = impassable), defence bonus subtracted
// from incoming damage, evasion added to the defender's dodge chance, and a
// height bonus that extends ranged attacks and adds damage from above.
export const TERRAIN = {
  '.': { name: 'Meadow',  cost: 1,        def: 0, evade: 0,  height: 0, blurb: 'Open ground. No bonus.' },
  'F': { name: 'Pinewood',cost: 2,        def: 2, evade: 15, height: 0, blurb: '+2 DEF, +15% dodge. Costs 2 to enter.' },
  'H': { name: 'Highland',cost: 2,        def: 1, evade: 5,  height: 1, blurb: 'High ground: +1 range & damage for ranged, +1 DEF.' },
  'W': { name: 'River',   cost: Infinity, def: 0, evade: 0,  height: 0, blurb: 'Too deep to cross. Use a bridge.' },
  'B': { name: 'Bridge',  cost: 1,        def: 0, evade: 0,  height: 0, blurb: 'A plank bridge over the river.' },
  '#': { name: 'Ruins',   cost: Infinity, def: 0, evade: 0,  height: 0, blurb: 'Fallen stone. Blocks movement and shots.' },
  'S': { name: 'Shrine',  cost: 1,        def: 1, evade: 0,  height: 0, blurb: 'End a turn here to mend 6 HP.' },
  'R': { name: 'Road',    cost: 1,        def: 0, evade: 0,  height: 0, blurb: 'A worn road. No bonus.' },
};

export const TEAM_COLORS = {
  player: { main: '#ffb454', dark: '#8a4d12', ring: '#ffd98a', cloth: '#c65b2e' },
  enemy:  { main: '#7fd4c9', dark: '#14524c', ring: '#b7f0e8', cloth: '#2e7f78' },
};

export const DIFFICULTIES = {
  story:  { label: 'Story',  enemyHp: 0.85, enemyDmg: 0.8,  note: 'A gentler march.' },
  banner: { label: 'Banner', enemyHp: 1,    enemyDmg: 1,    note: 'The intended fight.' },
  iron:   { label: 'Iron',   enemyHp: 1.18, enemyDmg: 1.15, note: 'For tacticians.' },
};

// Deterministic RNG (mulberry32) so a seed always replays the same battle.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
