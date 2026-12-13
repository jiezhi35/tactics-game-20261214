// Enemy AI: score every reachable tile + target combination the way a player
// reads the forecast — expected damage, kills, focus on the wounded, terrain
// safety, and not ending a turn inside the whole banner's reach.
import { reachableTiles, forecast, inRange, hasLineOfSight, terrainAt } from './rules.js';
import { manhattan } from './config.js';

function threatAt(map, units, unit, x, y) {
  // How much damage the opposing team could deal to `unit` standing on x,y.
  let threat = 0;
  for (const foe of units) {
    if (!foe.alive || foe.team === unit.team) continue;
    const reach = foe.move + foe.range[1];
    if (Math.abs(foe.x - x) + Math.abs(foe.y - y) <= reach) {
      threat += Math.max(1, foe.atk - unit.def) * 0.55;
    }
  }
  return threat;
}

export function planEnemyTurn(map, units, unit) {
  const tiles = reachableTiles(map, units, unit);
  const foes = units.filter((u) => u.alive && u.team !== unit.team);
  let best = null;

  for (const tile of tiles.values()) {
    const terrain = terrainAt(map, tile.x, tile.y);
    const safety = terrain.def * 1.6 + terrain.evade * 0.08 +
      terrain.height * (unit.range[1] > 1 ? 3 : 0.5);
    const danger = threatAt(map, units, unit, tile.x, tile.y);
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - tile.x) + Math.abs(f.y - tile.y)));

    // Option A: strike someone from this tile.
    for (const foe of foes) {
      if (!inRange(map, unit, foe, tile.x, tile.y)) continue;
      if (!hasLineOfSight(map, { x: tile.x, y: tile.y }, foe)) continue;
      const ghost = { ...unit, x: tile.x, y: tile.y };
      const f = forecast(map, units, ghost, foe, tile.x, tile.y);
      const expected = (f.base + (f.crit / 100) * f.base * 0.6) * (f.hit / 100);
      let score = expected * 2.2 + safety - danger * 0.35;
      if (f.base >= foe.hp + foe.shield) score += 26;          // secure the kill
      score += (1 - foe.hp / foe.maxHp) * 9;                   // focus the wounded
      if (foe.classId === 'cleric' || foe.classId === 'mage') score += 5; // hunt soft targets
      if (f.counter) score -= f.counterDmg * 0.8;              // respect the counter
      if (unit.hp <= unit.maxHp * 0.35) score -= danger * 0.5; // wounded: be careful
      if (!best || score > best.score) best = { score, tile, target: foe };
    }
    // Option B: advance toward the fight (or hold good ground).
    const advance = -nearest * 1.15 + safety - danger * 0.22 +
      (unit.range[1] > 1 && nearest >= 2 && nearest <= 4 ? 2.5 : 0);
    if (!best || advance > best.score) best = { score: advance, tile, target: null };
  }
  return best || { tile: { x: unit.x, y: unit.y, path: [] }, target: null };
}
