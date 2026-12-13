// Pure battle rules: movement flood-fill, line of sight, combat forecasting
// and resolution. No DOM here, so the same code drives play, AI and tests.
import { COLS, ROWS, TERRAIN, inBoard, key, manhattan, clamp } from './config.js';

export function terrainAt(map, x, y) { return TERRAIN[map.rows[y][x]]; }
export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Dijkstra over terrain costs. Enemies block passage; allies may be passed
// through but not stopped on. Returns Map key -> {x, y, cost, path:[keys]}.
export function reachableTiles(map, units, unit) {
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, path: [start] }]]);
  const queue = [best.get(start)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const step = terrainAt(map, x, y).cost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(units, x, y);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, k] };
      best.set(k, node);
      queue.push(node);
    }
  }
  // Cannot end on an ally's tile (own start tile is fine).
  for (const [k, node] of [...best]) {
    const occupant = unitAt(units, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from a given position, honouring height bonus.
export function attackRange(map, unit, fromX = unit.x, fromY = unit.y) {
  const bonus = unit.range[1] > 1 ? terrainAt(map, fromX, fromY).height : 0;
  return [unit.range[0], unit.range[1] + bonus];
}
export function inRange(map, unit, target, fromX = unit.x, fromY = unit.y) {
  const [lo, hi] = attackRange(map, unit, fromX, fromY);
  const d = Math.abs(target.x - fromX) + Math.abs(target.y - fromY);
  return d >= lo && d <= hi;
}
// Every tile inside the weapon's ring from a position (for the overlay).
export function rangeTiles(map, unit, fromX = unit.x, fromY = unit.y) {
  const [lo, hi] = attackRange(map, unit, fromX, fromY);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}

// Ruins block ranged shots: sample the line between tile centres.
export function hasLineOfSight(map, a, b) {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 4;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.round(a.x + (b.x - a.x) * t);
    const y = Math.round(a.y + (b.y - a.y) * t);
    if ((x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
    if (map.rows[y][x] === '#') return false;
  }
  return true;
}

// Is the attacker striking from the flank? True when an ally of the attacker
// stands on the opposite side of the defender (a pincer).
export function isFlanking(units, attacker, defender) {
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  if (manhattan(attacker, defender) !== 1) return false;
  return units.some((u) => u.alive && u.team === attacker.team && u.id !== attacker.id &&
    u.x === defender.x + dx && u.y === defender.y + dy);
}

// The forecast shown before committing: hit chance, damage band, crit chance,
// whether the defender can counter, and the reasons behind each number.
export function forecast(map, units, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const atkTerrain = terrainAt(map, fromX, fromY);
  const defTerrain = terrainAt(map, defender.x, defender.y);
  const ranged = manhattan({ x: fromX, y: fromY }, defender) > 1;
  const flanking = isFlanking(units, { ...attacker, x: fromX, y: fromY }, defender);
  const heightBonus = ranged && atkTerrain.height > defTerrain.height ? 2 : 0;
  const armour = attacker.classId === 'mage' || attacker.classId === 'hexer'
    ? Math.floor(defender.def / 2) : defender.def;
  const base = Math.max(1, attacker.atk + heightBonus - armour - defTerrain.def + (flanking ? 3 : 0));
  const hit = clamp(attacker.hit - defTerrain.evade + (flanking ? 10 : 0) +
    (heightBonus ? 10 : 0) - (ranged && defTerrain.height > atkTerrain.height ? 10 : 0), 35, 99);
  const crit = flanking ? 35 : attacker.classId === 'rogue' ? 20 : 8;
  const counter = defender.alive && inRange(map, defender, { x: fromX, y: fromY }) &&
    hasLineOfSight(map, defender, { x: fromX, y: fromY });
  const reasons = [];
  if (defTerrain.def) reasons.push(defTerrain.name + ' −' + defTerrain.def + ' dmg');
  if (defTerrain.evade) reasons.push(defTerrain.name + ' +' + defTerrain.evade + '% dodge');
  if (heightBonus) reasons.push('High ground +2 dmg, +10% hit');
  if (flanking) reasons.push('Flanked! +3 dmg, crit up');
  if (armour < defender.def) reasons.push('Fire ignores half armour');
  return {
    hit, crit, dmgMin: Math.max(1, base - 2), dmgMax: base + 2, base,
    counter, flanking, reasons,
    counterDmg: counter ? Math.max(1, defender.atk - attacker.def - atkTerrain.def) : 0,
    kills: base + 2 >= defender.hp + defender.shield,
  };
}

// Resolve one strike. Returns an event describing what happened, for the log
// and the floating combat text. Damage variance is ±2 around the forecast.
export function resolveStrike(map, units, attacker, defender, rng, opts = {}) {
  const f = forecast(map, units, attacker, defender);
  const roll = rng() * 100;
  if (!opts.guaranteed && roll >= f.hit) {
    return { type: 'miss', attacker, defender, forecast: f,
      text: attacker.name + ' misses ' + defender.name + ' (' + f.hit + '% to hit)' };
  }
  const crit = rng() * 100 < f.crit;
  let dmg = f.base + Math.floor(rng() * 5) - 2;
  if (crit) dmg = Math.round(dmg * 1.6);
  dmg = Math.max(1, dmg);
  const absorbed = Math.min(defender.shield, dmg);
  defender.shield -= absorbed;
  defender.hp -= (dmg - absorbed);
  const died = defender.hp <= 0;
  if (died) { defender.hp = 0; defender.alive = false; defender.deathT = 0.0001; }
  // The hexer's curse can stun a survivor.
  let stunned = false;
  if (!died && attacker.classId === 'hexer' && rng() < 0.25) {
    defender.stunned = true; stunned = true;
  }
  return { type: crit ? 'crit' : 'hit', attacker, defender, dmg, absorbed, died, stunned, forecast: f,
    text: attacker.name + (crit ? ' CRITS ' : ' hits ') + defender.name + ' for ' + dmg +
      (absorbed ? ' (' + absorbed + ' absorbed by shield)' : '') +
      (died ? ' — ' + defender.name + ' falls!' : '') + (stunned ? ' Stunned!' : '') };
}

// Initiative: fastest first, ties broken by the seeded rng, rebuilt each round.
export function buildTurnOrder(units, rng) {
  return units.filter((u) => u.alive)
    .map((u) => ({ u, roll: u.speed + rng() * 2 }))
    .sort((a, b) => b.roll - a.roll)
    .map((e) => e.u);
}
