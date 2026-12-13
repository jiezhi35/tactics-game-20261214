// Unit classes: silhouette, stats, weapon range and one signature ability each.
// range is [min, max] in Manhattan tiles; speed drives the turn order.
export const CLASSES = {
  knight: {
    label: 'Knight', glyph: '♞', hp: 34, atk: 11, def: 5, move: 4, speed: 6, range: [1, 1], hit: 90,
    blurb: 'Armoured anchor. Shrugs off blows, holds the line.',
    ability: { id: 'shieldwall', name: 'Shield Wall', cooldown: 3, target: 'self',
      blurb: 'Bram and adjacent allies gain a 8-point shield.' },
  },
  archer: {
    label: 'Archer', glyph: '➶', hp: 22, atk: 10, def: 2, move: 4, speed: 9, range: [2, 3], hit: 88,
    blurb: 'Longbow. Deadly from a highland, helpless up close.',
    ability: { id: 'volley', name: 'Sky Volley', cooldown: 3, target: 'tile', range: 4,
      blurb: 'Rain arrows on a 3×3 patch at range 4 (7 damage, no counter).' },
  },
  mage: {
    label: 'Ember Mage', glyph: '✦', hp: 20, atk: 13, def: 1, move: 4, speed: 7, range: [1, 2], hit: 85,
    blurb: 'Glass cannon. Fire ignores half of armour.',
    ability: { id: 'nova', name: 'Ember Nova', cooldown: 4, target: 'tile', range: 3,
      blurb: 'Explode a tile and its neighbours for 10 fire damage.' },
  },
  cleric: {
    label: 'Cleric', glyph: '✚', hp: 24, atk: 7, def: 3, move: 4, speed: 8, range: [1, 2], hit: 90,
    blurb: 'Keeps the banner standing. Light stings the foe.',
    ability: { id: 'mend', name: 'Mend', cooldown: 2, target: 'ally', range: 3,
      blurb: 'Restore 14 HP to an ally within 3 tiles and cleanse poison.' },
  },
  rogue: {
    label: 'Rogue', glyph: '†', hp: 24, atk: 10, def: 2, move: 6, speed: 12, range: [1, 1], hit: 92,
    blurb: 'Fastest feet on the field. Flanking hits crit hard.',
    ability: { id: 'venom', name: 'Venom Strike', cooldown: 3, target: 'enemy', range: 1,
      blurb: 'A guaranteed strike that poisons for 4 damage a turn, 3 turns.' },
  },
  spear: {
    label: 'Raider Spear', glyph: '♟', hp: 26, atk: 9, def: 3, move: 4, speed: 7, range: [1, 1], hit: 88,
    blurb: 'A steady spearman of the ford raiders.',
    ability: null,
  },
  brute: {
    label: 'Brute', glyph: '♜', hp: 40, atk: 13, def: 4, move: 3, speed: 4, range: [1, 1], hit: 82,
    blurb: 'Slow, huge, and hits like a falling gate.',
    ability: null,
  },
  hexer: {
    label: 'Hexer', glyph: '☾', hp: 20, atk: 11, def: 1, move: 4, speed: 8, range: [1, 2], hit: 86,
    blurb: 'Curses from the treeline; her bolts can stun.',
    ability: null,
  },
  wolf: {
    label: 'War Wolf', glyph: '♘', hp: 18, atk: 9, def: 1, move: 6, speed: 11, range: [1, 1], hit: 90,
    blurb: 'Runs down stragglers and wounded archers.',
    ability: null,
  },
  captain: {
    label: 'Captain', glyph: '♛', hp: 52, atk: 14, def: 6, move: 4, speed: 9, range: [1, 2], hit: 92,
    blurb: 'Captain Vess, banner of the raiders. Kill her to win.',
    ability: null, boss: true,
  },
};

let nextId = 1;
export function makeUnit(classId, team, x, y, name, difficulty, level = 1) {
  const c = CLASSES[classId];
  const hpScale = team === 'enemy' ? difficulty.enemyHp : 1;
  const levelHp = team === 'player' ? (level - 1) * 4 : 0;
  const levelAtk = team === 'player' ? (level - 1) * 2 : 0;
  const maxHp = Math.round(c.hp * hpScale) + levelHp;
  return {
    id: nextId++, classId, team, x, y,
    name: name || c.label,
    label: c.label, glyph: c.glyph, boss: !!c.boss,
    maxHp, hp: maxHp,
    atk: c.atk + levelAtk, def: c.def, move: c.move, speed: c.speed,
    range: c.range.slice(), hit: c.hit,
    ability: c.ability, cooldown: 0,
    shield: 0, poison: 0, stunned: false, level,
    moved: false, acted: false, alive: true,
    px: x, py: y, flash: 0, lunge: 0, lungeDir: [0, 0], deathT: 0,
  };
}
export function resetUnitIds() { nextId = 1; }
