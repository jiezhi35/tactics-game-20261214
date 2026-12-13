// Ember Banner — game flow: campaign, initiative turns, player commands,
// enemy activations, combat resolution with counters, and the side panel.
import { COLS, ROWS, TILE, DIFFICULTIES, makeRng, key, inBoard, manhattan, clamp } from './config.js';
import { MAPS } from './maps.js';
import { CLASSES, makeUnit, resetUnitIds } from './units.js';
import { reachableTiles, rangeTiles, inRange, hasLineOfSight, forecast, resolveStrike, buildTurnOrder, terrainAt, unitAt } from './rules.js';
import { planEnemyTurn } from './ai.js';
import { drawBoard, spawnParticles, spawnFloater } from './render.js';
import { sfx, startMusic, setMuted, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const state = {
  screen: 'title',           // title | battle | mapclear | victory | defeat
  mapIndex: 0, map: MAPS[0], units: [], order: [], turnIdx: 0, round: 1,
  active: null, mode: 'move', // move | action | target | ability | busy
  reachable: null, targetTiles: null, aoeTiles: null,
  hover: null, cursor: { x: 1, y: 4 }, threatUnit: null,
  pending: null,             // {kind:'attack'|'ability', target?, tile?}
  particles: [], floaters: [], shake: 0, time: 0,
  log: [], difficulty: 'banner', seed: Number(params.get('seed')) || 20261214,
  rng: makeRng(20261214), battleId: 0, animating: false,
  stats: { kills: 0, losses: 0, rounds: 0, damageDealt: 0 },
  levels: {}, helpOpen: false, startedAt: 0,
};
const SAVE_KEY = 'ember-banner-save-v1';

function saveProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      mapIndex: state.mapIndex, difficulty: state.difficulty, levels: state.levels,
    }));
  } catch { /* private mode: play on without saving */ }
}
function loadProgress() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; }
}
function clearProgress() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } }

function log(text, cls = '') {
  state.log.unshift({ text, cls });
  state.log = state.log.slice(0, 40);
  el('status').textContent = text;
  renderLog();
}
function renderLog() {
  el('log').innerHTML = state.log.map((e) =>
    '<div class="' + e.cls + '">' + e.text + '</div>').join('');
}
function banner(text, ms = 1300) {
  const b = el('banner');
  b.textContent = text;
  b.classList.remove('hidden');
  setTimeout(() => b.classList.add('hidden'), ms);
}

// ---------- battle setup ----------
function startCampaign(difficulty, fromMap = 0, levels = {}) {
  state.difficulty = difficulty;
  state.levels = levels;
  state.stats = { kills: 0, losses: 0, rounds: 0, damageDealt: 0 };
  startBattle(fromMap);
}

function startBattle(mapIndex) {
  state.battleId++;
  state.mapIndex = mapIndex;
  state.map = MAPS[mapIndex];
  state.screen = 'battle';
  state.rng = makeRng(state.seed + mapIndex * 7919);
  resetUnitIds();
  const diff = DIFFICULTIES[state.difficulty];
  state.units = [
    ...state.map.player.map(([c, x, y, name]) =>
      makeUnit(c, 'player', x, y, name, diff, state.levels[name] || 1)),
    ...state.map.enemy.map(([c, x, y, name]) => makeUnit(c, 'enemy', x, y, name, diff)),
  ];
  state.round = 0;
  state.log = [];
  state.particles = []; state.floaters = []; state.pending = null;
  hideOverlay();
  log(state.map.intro);
  log(state.map.objective, 'good');
  banner(state.map.title, 1600);
  nextRound();
  saveProgress();
}

function nextRound() {
  state.round++;
  state.stats.rounds++;
  for (const u of state.units) { u.moved = false; u.acted = false; }
  state.order = buildTurnOrder(state.units, state.rng);
  state.turnIdx = -1;
  advanceTurn();
}

function alive(team) { return state.units.filter((u) => u.alive && u.team === team); }

function checkBattleEnd() {
  const boss = state.units.find((u) => u.boss);
  if (alive('player').length === 0) { endBattle(false); return true; }
  if (alive('enemy').length === 0 || (boss && !boss.alive)) { endBattle(true); return true; }
  return false;
}

function endBattle(won) {
  state.battleId++; // cancel any pending enemy activation
  state.mode = 'busy';
  state.pending = null;
  if (!won) {
    state.screen = 'defeat';
    sfx.defeat();
    showEndOverlay(false);
    return;
  }
  sfx.victory();
  for (const u of alive('player')) {
    state.levels[u.name] = Math.min(4, (state.levels[u.name] || 1) + 1);
  }
  if (state.mapIndex >= MAPS.length - 1) {
    state.screen = 'victory';
    clearProgress();
    showEndOverlay(true);
  } else {
    state.screen = 'mapclear';
    saveProgress();
    showMapClearOverlay();
  }
  renderAll();
}

// ---------- turn flow ----------
async function advanceTurn() {
  if (state.screen !== 'battle') return;
  // Find the next living unit in this round's initiative order.
  let unit = null;
  while (state.turnIdx + 1 < state.order.length) {
    state.turnIdx++;
    const candidate = state.order[state.turnIdx];
    if (candidate.alive) { unit = candidate; break; }
  }
  if (!unit) { nextRound(); return; }
  state.active = unit;
  state.pending = null;
  state.cursor = { x: unit.x, y: unit.y };
  if (unit.cooldown > 0) unit.cooldown--;
  // Poison ticks at the start of the victim's own turn.
  if (unit.poison > 0) {
    unit.poison--;
    const absorbed = Math.min(unit.shield, 4);
    unit.shield -= absorbed;
    unit.hp -= (4 - absorbed);
    spawnFloater(state, unit.x, unit.y, '☠ −' + (4 - absorbed), '#b6ff7a');
    spawnParticles(state, unit.x, unit.y, '#8fe06a', 10, 80);
    sfx.poison();
    log(unit.name + ' suffers 4 poison damage.', unit.team === 'player' ? 'bad' : 'good');
    if (unit.hp <= 0) {
      unit.hp = 0; unit.alive = false; unit.deathT = 0.0001;
      log(unit.name + ' succumbs to venom!', unit.team === 'player' ? 'bad' : 'good');
      if (unit.team === 'player') state.stats.losses++; else state.stats.kills++;
      renderAll();
      if (!checkBattleEnd()) { await sleep(650); advanceTurn(); }
      return;
    }
  }
  if (unit.stunned) {
    unit.stunned = false;
    unit.acted = true;
    spawnFloater(state, unit.x, unit.y, 'Stunned!', '#ffe27a');
    log(unit.name + ' is stunned and loses the turn.', unit.team === 'player' ? 'bad' : 'good');
    renderAll();
    await sleep(750);
    finishActivation(unit);
    return;
  }
  if (unit.team === 'player') {
    state.mode = 'move';
    state.reachable = reachableTiles(state.map, state.units, unit);
    sfx.turn();
    log('Round ' + state.round + ' — ' + unit.name + ' (' + unit.label + ') to act.');
    renderAll();
  } else {
    state.mode = 'busy';
    state.reachable = null;
    renderAll();
    await sleep(420);
    runEnemyActivation(unit, state.battleId);
  }
}

function finishActivation(unit) {
  if (state.screen !== 'battle') return;
  // The shrine mends whoever ends their turn upon it.
  if (unit.alive && state.map.rows[unit.y][unit.x] === 'S' && unit.hp < unit.maxHp) {
    const healed = Math.min(6, unit.maxHp - unit.hp);
    unit.hp += healed;
    spawnFloater(state, unit.x, unit.y, '✚ +' + healed, '#a8e8a0');
    log(unit.name + ' rests at the shrine and mends ' + healed + ' HP.', 'good');
  }
  unit.acted = true;
  state.pending = null;
  state.mode = 'busy';
  renderAll();
  if (!checkBattleEnd()) setTimeout(advanceTurn, 260);
}

async function animateMove(unit, pathKeys) {
  state.animating = true;
  const steps = pathKeys.map((k) => k.split(',').map(Number));
  for (let i = 1; i < steps.length; i++) {
    const [tx, ty] = steps[i];
    const [sx, sy] = [unit.px, unit.py];
    const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const t = Math.min(1, (performance.now() - t0) / 150);
        unit.px = sx + (tx - sx) * t;
        unit.py = sy + (ty - sy) * t;
        if (t < 1) requestAnimationFrame(tick); else resolve();
      };
      tick();
    });
    unit.x = tx; unit.y = ty; unit.px = tx; unit.py = ty;
  }
  state.animating = false;
}

async function runEnemyActivation(unit, battleId) {
  const plan = planEnemyTurn(state.map, state.units, unit);
  const path = plan.tile.path || [];
  if (path.length > 1) {
    sfx.move();
    await animateMove(unit, path);
    if (battleId !== state.battleId || state.screen !== 'battle') return;
    await sleep(180);
  }
  if (plan.target && plan.target.alive && inRange(state.map, unit, plan.target)) {
    await performStrike(unit, plan.target);
    if (battleId !== state.battleId || state.screen !== 'battle') return;
  } else {
    log(unit.name + ' advances and holds ground.');
  }
  finishActivation(unit);
}

// One strike plus the defender's counter, with full feedback. Returns when
// the animation settles. Used by the player, the AI and abilities alike.
async function performStrike(attacker, defender, opts = {}) {
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  attacker.lunge = 0.0001; attacker.lungeDir = [dx, dy];
  if (attacker.classId === 'archer') sfx.bow();
  else if (attacker.classId === 'mage' || attacker.classId === 'hexer') sfx.fire();
  else sfx.sword();
  await sleep(210);
  const ev = resolveStrike(state.map, state.units, attacker, defender, state.rng, opts);
  log(ev.text, defender.team === 'player' ? 'bad' : 'good');
  if (ev.type === 'miss') {
    spawnFloater(state, defender.x, defender.y, 'MISS', '#cfd8dc');
    log('  ↳ ' + ev.forecast.reasons.join('; ') || '  ↳ a clean dodge.');
    sfx.miss();
  } else {
    defender.flash = 0.6;
    state.shake = ev.type === 'crit' ? 0.9 : 0.45;
    spawnFloater(state, defender.x, defender.y,
      (ev.type === 'crit' ? 'CRIT −' : '−') + ev.dmg, ev.type === 'crit' ? '#ffd24d' : '#fff');
    spawnParticles(state, defender.x, defender.y,
      attacker.classId === 'mage' ? '#ff9a3d' : '#ffd98a', ev.type === 'crit' ? 26 : 15);
    if (ev.type === 'crit') sfx.crit();
    if (attacker.team === 'player') state.stats.damageDealt += ev.dmg;
    if (ev.died) {
      sfx.death();
      spawnParticles(state, defender.x, defender.y, '#e8e2c8', 30, 170);
      if (defender.team === 'player') state.stats.losses++; else state.stats.kills++;
    }
    if (ev.stunned) spawnFloater(state, defender.x, defender.y, 'Stunned!', '#ffe27a');
  }
  renderAll();
  await sleep(560);
  // Counterattack: a surviving defender in range strikes back once.
  if (!opts.noCounter && defender.alive && attacker.alive &&
      inRange(state.map, defender, attacker) && hasLineOfSight(state.map, defender, attacker)) {
    log(defender.name + ' counters!');
    await performStrike(defender, attacker, { noCounter: true });
  }
}

// ---------- player commands ----------
function playerCanAct() {
  return state.screen === 'battle' && state.active && state.active.team === 'player' &&
    !state.animating && state.mode !== 'busy';
}

async function playerMoveTo(node) {
  const unit = state.active;
  unit.startX = unit.x; unit.startY = unit.y;
  state.mode = 'busy'; state.pending = null; state.threatUnit = null;
  renderAll();
  sfx.move();
  await animateMove(unit, node.path);
  unit.moved = true;
  state.mode = 'action';
  log(unit.name + ' moves. Now strike, use ' +
    (unit.ability ? unit.ability.name : 'an ability') + ', or wait.');
  renderAll();
}

function undoMove() {
  const unit = state.active;
  if (!unit || !unit.moved || unit.startX === undefined) return;
  unit.x = unit.startX; unit.y = unit.startY; unit.px = unit.x; unit.py = unit.y;
  unit.moved = false;
  state.mode = 'move';
  state.pending = null;
  state.reachable = reachableTiles(state.map, state.units, unit);
  log(unit.name + ' steps back. Choose again.');
  renderAll();
}

function beginTargeting(kind) {
  const unit = state.active;
  state.pending = null;
  if (kind === 'attack') {
    state.mode = 'target';
    state.targetTiles = rangeTiles(state.map, unit);
    log(unit.name + ': choose a foe in the red ring (range ' +
      unit.range[0] + '–' + unit.range[1] + ').');
  } else {
    const ab = unit.ability;
    if (!ab || unit.cooldown > 0) { sfx.error(); return; }
    if (ab.target === 'self') {
      state.pending = { kind: 'ability' };
      state.mode = 'action';
    } else {
      state.mode = 'ability';
      state.targetTiles = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        if (d >= 1 && d <= ab.range) state.targetTiles.push({ x, y });
      }
      log(unit.name + ': aim ' + ab.name + '. ' + ab.blurb);
    }
  }
  sfx.select();
  renderAll();
}

function cancelTargeting() {
  state.pending = null;
  state.aoeTiles = null;
  state.mode = state.active && state.active.moved ? 'action' : 'move';
  renderAll();
}

function aoeFor(unit, tile) {
  const tiles = [];
  if (unit.ability.id === 'volley') {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = tile.x + dx, y = tile.y + dy;
      if (inBoard(x, y)) tiles.push({ x, y });
    }
  } else { // nova: a plus
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = tile.x + dx, y = tile.y + dy;
      if (inBoard(x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}

async function confirmPending() {
  const unit = state.active;
  const pending = state.pending;
  if (!unit || !pending || state.animating) return;
  state.pending = null;
  state.aoeTiles = null;
  state.mode = 'busy';
  renderAll();
  if (pending.kind === 'attack') {
    await performStrike(unit, pending.target);
  } else {
    await performAbility(unit, pending);
  }
  if (state.screen === 'battle') finishActivation(unit);
}

async function performAbility(unit, pending) {
  const ab = unit.ability;
  unit.cooldown = ab.cooldown + 1; // ticks down at own turn starts
  if (ab.id === 'shieldwall') {
    sfx.shield();
    const allies = state.units.filter((u) => u.alive && u.team === 'player' &&
      manhattan(u, unit) <= 1);
    for (const ally of allies) {
      ally.shield = Math.min(12, ally.shield + 8);
      spawnFloater(state, ally.x, ally.y, '🛡 +8', '#8cd2ff');
      spawnParticles(state, ally.x, ally.y, '#8cd2ff', 12, 90);
    }
    log(unit.name + ' raises the Shield Wall — ' + allies.length + ' shielded.', 'good');
    await sleep(600);
  } else if (ab.id === 'mend') {
    sfx.heal();
    const target = pending.target;
    const healed = Math.min(14, target.maxHp - target.hp);
    target.hp += healed;
    target.poison = 0;
    spawnFloater(state, target.x, target.y, '✚ +' + healed, '#a8e8a0');
    spawnParticles(state, target.x, target.y, '#a8e8a0', 20, 100);
    log(unit.name + ' mends ' + target.name + ' for ' + healed + ' HP.', 'good');
    await sleep(650);
  } else if (ab.id === 'venom') {
    const target = pending.target;
    await performStrike(unit, target, { guaranteed: true, noCounter: true });
    if (target.alive) {
      target.poison = 3;
      spawnFloater(state, target.x, target.y, '☠ Poisoned', '#b6ff7a');
      log(target.name + ' is poisoned (4 damage at each turn start, 3 turns).', 'good');
      await sleep(450);
    }
  } else { // volley / nova area damage
    const tiles = aoeFor(unit, pending.tile);
    const dmg = ab.id === 'volley' ? 7 : 10;
    if (ab.id === 'volley') sfx.bow(); else sfx.fire();
    state.shake = 0.8;
    log(unit.name + ' unleashes ' + ab.name + '!', 'good');
    for (const t of tiles) {
      spawnParticles(state, t.x, t.y, ab.id === 'volley' ? '#ffe2ae' : '#ff9a3d', 10, 150);
    }
    await sleep(380);
    for (const t of tiles) {
      const victim = unitAt(state.units, t.x, t.y);
      if (!victim || victim.id === unit.id) continue;
      if (ab.id === 'volley' && victim.team === 'player') continue; // arrows are aimed
      const absorbed = Math.min(victim.shield, dmg);
      victim.shield -= absorbed;
      victim.hp -= (dmg - absorbed);
      victim.flash = 0.6;
      spawnFloater(state, victim.x, victim.y, '−' + dmg, '#ffb98a');
      if (victim.hp <= 0) {
        victim.hp = 0; victim.alive = false; victim.deathT = 0.0001;
        log(victim.name + ' falls to ' + ab.name + '!', victim.team === 'player' ? 'bad' : 'good');
        if (victim.team === 'player') state.stats.losses++; else state.stats.kills++;
        sfx.death();
      } else {
        log(victim.name + ' takes ' + dmg + ' from ' + ab.name + '.',
          victim.team === 'player' ? 'bad' : 'good');
      }
      if (unit.team === 'player' && victim.team === 'enemy') state.stats.damageDealt += dmg;
    }
    renderAll();
    await sleep(650);
  }
}

function onTileClick(x, y) {
  if (!playerCanAct() || !inBoard(x, y)) return;
  const unit = state.active;
  const clicked = unitAt(state.units, x, y);
  state.cursor = { x, y };

  if (state.mode === 'target') {
    if (clicked && clicked.team === 'enemy' && inRange(state.map, unit, clicked) &&
        hasLineOfSight(state.map, unit, clicked)) {
      if (state.pending && state.pending.target === clicked) { confirmPending(); return; }
      state.pending = { kind: 'attack', target: clicked };
      sfx.select(); renderAll();
    } else if (clicked && clicked.team === 'enemy') {
      log(clicked.name + ' is out of range or behind ruins.', 'bad'); sfx.error();
    } else cancelTargeting();
    return;
  }
  if (state.mode === 'ability') {
    const ab = unit.ability;
    const inTiles = state.targetTiles.some((t) => t.x === x && t.y === y);
    if (!inTiles) { cancelTargeting(); return; }
    if (ab.target === 'tile') {
      if (state.pending && state.pending.tile && state.pending.tile.x === x && state.pending.tile.y === y) {
        confirmPending(); return;
      }
      state.pending = { kind: 'ability', tile: { x, y } };
      state.aoeTiles = aoeFor(unit, { x, y });
      sfx.select(); renderAll();
    } else if (ab.target === 'ally' && clicked && clicked.team === 'player') {
      state.pending = { kind: 'ability', target: clicked };
      sfx.select(); renderAll();
    } else if (ab.target === 'enemy' && clicked && clicked.team === 'enemy') {
      state.pending = { kind: 'ability', target: clicked };
      sfx.select(); renderAll();
    } else { sfx.error(); log('That is not a valid target for ' + ab.name + '.', 'bad'); }
    return;
  }
  // move / action modes
  if (clicked && clicked.team === 'enemy') {
    if (inRange(state.map, unit, clicked) && hasLineOfSight(state.map, unit, clicked)) {
      state.mode = 'target';
      state.targetTiles = rangeTiles(state.map, unit);
      state.pending = { kind: 'attack', target: clicked };
      sfx.select(); renderAll();
    } else {
      state.threatUnit = clicked;
      log(clicked.name + ' — ' + CLASSES[clicked.classId].blurb + ' Red tiles: its weapon reach.');
      renderAll();
    }
    return;
  }
  if (state.mode === 'move' && state.reachable && state.reachable.has(key(x, y))) {
    const node = state.reachable.get(key(x, y));
    if (node.path.length > 1) { playerMoveTo(node); return; }
    state.mode = 'action'; renderAll(); return; // staying put
  }
  if (clicked && clicked.id === unit.id) { state.mode = 'action'; renderAll(); }
}

// ---------- panel rendering ----------
function unitCardHtml(unit, heading) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const ab = unit.ability;
  return '<h2>' + unit.glyph + ' ' + unit.name +
    ' <span class="cls">' + unit.label + (unit.level > 1 ? ' · Lv' + unit.level : '') +
    (heading ? ' · ' + heading : '') + '</span></h2>' +
    '<div class="hpbar' + (frac <= 0.3 ? ' low' : '') + '"><i style="width:' + (frac * 100) + '%"></i></div>' +
    '<div>HP <b>' + unit.hp + ' / ' + unit.maxHp + '</b>' +
    (unit.shield ? ' · 🛡 shield ' + unit.shield : '') +
    (unit.poison ? ' · <span class="status-line">☠ poisoned ' + unit.poison + '</span>' : '') +
    (unit.stunned ? ' · <span class="status-line">✦ stunned</span>' : '') + '</div>' +
    '<div class="statgrid">' +
    '<div>ATK<b>' + unit.atk + '</b></div><div>DEF<b>' + unit.def + '</b></div>' +
    '<div>MOVE<b>' + unit.move + '</b></div><div>RANGE<b>' + unit.range[0] + '–' + unit.range[1] + '</b></div></div>' +
    (ab ? '<div class="ability-line">◆ ' + ab.name +
      (unit.cooldown > 0 ? ' (ready in ' + unit.cooldown + ')' : ' (ready)') +
      ' — ' + ab.blurb + '</div>' : '<div class="ability-line">' + CLASSES[unit.classId].blurb + '</div>');
}

function renderPanel() {
  el('objective').innerHTML = '<b>' + state.map.title + '</b> · Round ' + state.round +
    ' · ' + DIFFICULTIES[state.difficulty].label + '<br><span class="obj">⚑ ' +
    state.map.objective + '</span><br><span class="obj">Banner ' + alive('player').length +
    ' standing · Foes ' + alive('enemy').length + ' remaining</span>';
  const unit = state.active;
  if (unit) {
    el('unit-card').innerHTML = unitCardHtml(unit,
      unit.team === 'player' ? 'your move' : 'enemy turn');
  }
  // Forecast / pending confirmation.
  const fc = el('forecast');
  const pending = state.pending;
  if (pending && unit) {
    fc.classList.remove('hidden');
    if (pending.kind === 'attack') {
      const f = forecast(state.map, state.units, unit, pending.target);
      fc.innerHTML = '<h3>⚔ ' + unit.name + ' → ' + pending.target.name + '</h3>' +
        '<div class="big">' + f.hit + '% to hit · <b>' + f.dmgMin + '–' + f.dmgMax +
        ' damage</b> · ' + f.crit + '% crit</div>' +
        (f.kills ? '<div class="kill">A strong roll finishes ' + pending.target.name + '!</div>' : '') +
        '<div>' + (f.counter
          ? '⚠ ' + pending.target.name + ' will counter for about ' + f.counterDmg + '.'
          : 'No counterattack — safe strike.') + '</div>' +
        (f.reasons.length ? '<div class="reasons">' + f.reasons.join(' · ') + '</div>' : '') +
        '<div class="reasons">Click the foe again, or Strike, to commit. Esc cancels.</div>';
    } else {
      const ab = unit.ability;
      let detail = ab.blurb;
      if (pending.tile) {
        const victims = aoeFor(unit, pending.tile)
          .map((t) => unitAt(state.units, t.x, t.y)).filter(Boolean);
        detail += victims.length
          ? ' Caught in the blast: ' + victims.map((v) => v.name).join(', ') + '.'
          : ' The blast catches nobody — aim again?';
      } else if (pending.target) {
        detail += ' Target: ' + pending.target.name + ' (' + pending.target.hp + ' HP).';
      }
      fc.innerHTML = '<h3>◆ ' + ab.name + '</h3><div>' + detail + '</div>' +
        '<div class="reasons">Confirm to unleash. Esc cancels.</div>';
    }
  } else fc.classList.add('hidden');

  // Action buttons.
  const actions = el('actions');
  if (playerCanAct() && unit) {
    const ab = unit.ability;
    const anyTarget = alive('enemy').some((e) =>
      inRange(state.map, unit, e) && hasLineOfSight(state.map, unit, e));
    actions.innerHTML =
      (pending
        ? '<button class="primary" id="act-confirm">' +
          (pending.kind === 'attack' ? '⚔ Strike!' : '◆ Unleash!') + '<small>Enter</small></button>' +
          '<button id="act-cancel">Cancel<small>Esc</small></button>'
        : '<button id="act-attack" ' + (anyTarget ? '' : 'disabled') + '>⚔ Attack<small>1 · range ' +
          unit.range[0] + '–' + unit.range[1] + (anyTarget ? '' : ' · none in reach') + '</small></button>' +
          '<button id="act-ability" ' + (ab && unit.cooldown === 0 ? '' : 'disabled') + '>◆ ' +
          (ab ? ab.name : 'Ability') + '<small>2' + (ab && unit.cooldown > 0 ? ' · ready in ' + unit.cooldown : '') + '</small></button>' +
          (unit.moved ? '<button id="act-undo">↩ Undo move<small>U</small></button>' : '') +
          '<button id="act-wait">⏳ Wait<small>3 · end turn</small></button>');
    const bind = (id, fn) => { const b = el(id); if (b) b.onclick = fn; };
    bind('act-attack', () => beginTargeting('attack'));
    bind('act-ability', () => beginTargeting('ability'));
    bind('act-undo', undoMove);
    bind('act-wait', () => { log(unit.name + ' waits.'); finishActivation(unit); });
    bind('act-confirm', confirmPending);
    bind('act-cancel', cancelTargeting);
  } else if (state.screen === 'battle') {
    actions.innerHTML = '<button disabled>' +
      (unit && unit.team === 'enemy' ? '☾ ' + unit.name + ' is acting…' : '…') + '</button>';
  } else actions.innerHTML = '';

  // Inspect: hovered unit or terrain.
  const inspect = el('inspect');
  const hoverUnit = state.hover ? unitAt(state.units, state.hover.x, state.hover.y) : null;
  if (hoverUnit && (!unit || hoverUnit.id !== unit.id)) {
    inspect.innerHTML = unitCardHtml(hoverUnit, hoverUnit.team === 'player' ? 'ally' : 'foe')
      .replace('<h2>', '<h3>').replace('</h2>', '</h3>');
  } else if (state.hover && inBoard(state.hover.x, state.hover.y)) {
    const t = terrainAt(state.map, state.hover.x, state.hover.y);
    inspect.innerHTML = '<h3>' + t.name + '</h3><div>' + t.blurb + '</div>' +
      '<div class="reasons" style="color:#b9c9ae">Blue tiles: movement · red ring: weapon reach · ' +
      'click a foe to preview its threat.</div>';
  } else {
    inspect.innerHTML = '<h3>Orders</h3><div>Click a <b style="color:#9fd4ff">blue tile</b> to move, ' +
      'a foe in reach to preview damage. <kbd>←↑↓→</kbd> cursor · <kbd>Enter</kbd> confirm · ' +
      '<kbd>1</kbd> attack · <kbd>2</kbd> ability · <kbd>3</kbd> wait · <kbd>Esc</kbd> cancel.</div>';
  }
}

function renderTurnOrder() {
  const bar = el('turn-order');
  bar.innerHTML = '<span class="round-label">ROUND ' + state.round + ' · TURN ORDER</span>' +
    state.order.map((u) =>
      '<span class="chip ' + u.team + (state.active && u.id === state.active.id ? ' active' : '') +
      (!u.alive ? ' dead' : u.acted ? ' acted' : '') + '" title="' + u.name + ' — ' + u.label +
      ', speed ' + u.speed + '"><span class="glyph">' + u.glyph + '</span>' + u.name.replace('Raider ','').replace('War ','').replace('Captain ','') + '</span>'
    ).join('');
}

function renderAll() { renderPanel(); renderTurnOrder(); renderLog(); }

// ---------- overlays: title, help, map clear, campaign end ----------
function showOverlay(html) {
  const o = el('overlay');
  o.innerHTML = '<div class="sheet">' + html + '</div>';
  o.classList.add('show');
}
function hideOverlay() {
  el('overlay').classList.remove('show');
  el('overlay').innerHTML = '';
  state.helpOpen = false;
}

function showTitle() {
  state.screen = 'title';
  const save = loadProgress();
  const roster = ['knight', 'archer', 'mage', 'cleric', 'rogue'].map((c) => {
    const cls = CLASSES[c];
    return '<div><span class="glyph">' + cls.glyph + '</span><b>' + cls.label + '</b>' +
      cls.ability.name + '</div>';
  }).join('');
  showOverlay(
    '<h1><span class="flag">⚑</span> EMBER BANNER</h1>' +
    '<p>Five heroes. Three battles. One valley to win back.<br>' +
    'A turn-based tactics campaign of high ground, pinewood cover, flanking pincers ' +
    'and abilities that combine — shield the archer, volley the bridge, ' +
    'nova the chokepoint, mend the knight, poison the captain.</p>' +
    '<div class="roster">' + roster + '</div>' +
    '<div class="diff-row">' + Object.entries(DIFFICULTIES).map(([id, d]) =>
      '<button data-diff="' + id + '" class="' + (state.difficulty === id ? 'chosen' : '') +
      '" title="' + d.note + '">' + d.label + '</button>').join('') + '</div>' +
    '<button class="primary big-btn" id="btn-start">⚑ Raise the Banner</button>' +
    (save && save.mapIndex > 0
      ? '<button class="big-btn" id="btn-continue">Continue — ' + MAPS[save.mapIndex].title + '</button>'
      : '') +
    '<br><button id="btn-how">How to play</button>' +
    '<p style="font-size:13.5px;color:#b9c9ae">Mouse or keyboard · every strike previews its ' +
    'hit chance, damage and counter · terrain changes the plan</p>');
  el('overlay').querySelectorAll('[data-diff]').forEach((b) => {
    b.onclick = () => { state.difficulty = b.dataset.diff; sfx.select(); showTitle(); };
  });
  el('btn-start').onclick = () => { startMusic(); sfx.turn(); startCampaign(state.difficulty); };
  const cont = el('btn-continue');
  if (cont) cont.onclick = () => {
    startMusic();
    startCampaign(save.difficulty || 'banner', save.mapIndex, save.levels || {});
  };
  el('btn-how').onclick = showHelp;
}

function showHelp() {
  state.helpOpen = true;
  showOverlay(
    '<h2>⚑ How to Play</h2>' +
    '<div class="help-grid">' +
    '<div><b>Turn order.</b> Units act one at a time, fastest first — the bar up top is the whole round. On your turn: move, then attack, use an ability, or wait.</div>' +
    '<div><b>Movement.</b> Blue tiles are reachable; pinewood and highland cost 2, rivers and ruins block. You may pass through allies, not foes. Undo a move with <kbd>U</kbd>.</div>' +
    '<div><b>Forecast.</b> Clicking a foe in reach shows hit %, damage band, crit and whether it counters. Nothing is committed until you Strike.</div>' +
    '<div><b>Terrain.</b> Pinewood: +2 DEF, +15% dodge. Highland: +1 range and damage for ranged. Shrine mends 6 HP at turn end. Ruins block shots.</div>' +
    '<div><b>Flanking.</b> Strike a foe with an ally on its far side: +3 damage, +10% hit, crit chance soars. Pike the Rogue lives for this.</div>' +
    '<div><b>Abilities.</b> Shield Wall, Sky Volley, Ember Nova (mind friendly fire!), Mend, Venom Strike — each on a cooldown, shown as ◆ when ready.</div>' +
    '<div><b>Keys.</b> <kbd>←↑↓→</kbd>/<kbd>WASD</kbd> cursor · <kbd>Enter</kbd> confirm · <kbd>1</kbd> attack · <kbd>2</kbd> ability · <kbd>3</kbd> wait · <kbd>Esc</kbd> cancel · <kbd>H</kbd> help · <kbd>M</kbd> mute.</div>' +
    '<div><b>Campaign.</b> Win three battles. Survivors level up between maps. On the last map, slaying Captain Vess ends it at once.</div>' +
    '</div>' +
    '<button class="primary big-btn" id="btn-close-help">Back to the Banner</button>');
  el('btn-close-help').onclick = () => {
    if (state.screen === 'battle') hideOverlay(); else showTitle();
  };
}

function gradeFor() {
  const s = state.stats;
  const score = 1000 + s.kills * 60 - s.losses * 160 - s.rounds * 12 +
    (state.difficulty === 'iron' ? 250 : state.difficulty === 'story' ? -150 : 0);
  const grade = score >= 1500 ? 'S' : score >= 1300 ? 'A' : score >= 1100 ? 'B' : score >= 900 ? 'C' : 'D';
  return { score, grade };
}

function showMapClearOverlay() {
  const survivors = alive('player');
  showOverlay(
    '<h2>⚑ ' + state.map.title + ' — Won!</h2>' +
    '<p>' + survivors.map((u) => u.name).join(', ') + ' still stand. ' +
    'The banner levels up and marches on, wounds half-mended by the road.</p>' +
    '<table><tr><td>Foes felled</td><td>' + state.stats.kills + '</td></tr>' +
    '<tr><td>Heroes lost</td><td>' + state.stats.losses + '</td></tr>' +
    '<tr><td>Next</td><td>' + MAPS[state.mapIndex + 1].title + '</td></tr></table>' +
    '<button class="primary big-btn" id="btn-next">March On →</button>');
  el('btn-next').onclick = () => { sfx.turn(); startBattle(state.mapIndex + 1); };
}

function showEndOverlay(won) {
  const { score, grade } = gradeFor();
  if (won) {
    showOverlay(
      '<h2>⚑ THE VALLEY IS YOURS</h2>' +
      '<p>Captain Vess\'s banner falls. Ember Banner flies over the ford, ' +
      'the pinewatch and the keep — and the five who carried it are sung of by name.</p>' +
      '<div class="grade">' + grade + '</div>' +
      '<table>' +
      '<tr><td>Foes felled</td><td>' + state.stats.kills + '</td></tr>' +
      '<tr><td>Heroes lost</td><td>' + state.stats.losses + '</td></tr>' +
      '<tr><td>Damage dealt</td><td>' + state.stats.damageDealt + '</td></tr>' +
      '<tr><td>Difficulty</td><td>' + DIFFICULTIES[state.difficulty].label + '</td></tr>' +
      '<tr><td>Score</td><td>' + score + '</td></tr></table>' +
      '<button class="primary big-btn" id="btn-again">⚑ New Campaign</button>');
  } else {
    showOverlay(
      '<h2>☾ The Banner Falls</h2>' +
      '<p>Your five are scattered at ' + state.map.title + '. ' +
      'The valley remembers the attempt — and the ford can be retaken.</p>' +
      '<table><tr><td>Foes felled</td><td>' + state.stats.kills + '</td></tr>' +
      '<tr><td>Rounds held</td><td>' + state.round + '</td></tr></table>' +
      '<button class="primary big-btn" id="btn-retry">↺ Retry this Battle</button>' +
      '<button class="big-btn" id="btn-title">Title</button>');
  }
  const again = el('btn-again');
  if (again) again.onclick = () => showTitle();
  const retry = el('btn-retry');
  if (retry) retry.onclick = () => startBattle(state.mapIndex);
  const title = el('btn-title');
  if (title) title.onclick = () => showTitle();
}

// ---------- input ----------
function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / rect.width * COLS);
  const y = Math.floor((ev.clientY - rect.top) / rect.height * ROWS);
  return inBoard(x, y) ? { x, y } : null;
}
canvas.addEventListener('mousemove', (ev) => {
  const t = tileFromEvent(ev);
  if (t && (!state.hover || t.x !== state.hover.x || t.y !== state.hover.y)) {
    state.hover = t;
    state.cursor = t;
    if (state.mode === 'ability' && state.active && state.active.ability &&
        state.active.ability.target === 'tile' &&
        state.targetTiles.some((tt) => tt.x === t.x && tt.y === t.y)) {
      state.aoeTiles = aoeFor(state.active, t);
    }
    renderPanel();
  }
});
canvas.addEventListener('mouseleave', () => { state.hover = null; renderPanel(); });
canvas.addEventListener('click', (ev) => {
  startMusic();
  const t = tileFromEvent(ev);
  if (t) onTileClick(t.x, t.y);
});

document.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'h') { state.helpOpen ? (state.screen === 'battle' ? hideOverlay() : showTitle()) : showHelp(); return; }
  if (k === 'm') { toggleMute(); return; }
  if (state.screen !== 'battle') {
    if (k === 'enter' || k === ' ') {
      const btn = el('btn-start') || el('btn-next') || el('btn-retry') || el('btn-again');
      if (btn) { ev.preventDefault(); btn.click(); }
    }
    return;
  }
  const dirs = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
  if (dirs[k]) {
    ev.preventDefault();
    state.cursor = {
      x: clamp(state.cursor.x + dirs[k][0], 0, COLS - 1),
      y: clamp(state.cursor.y + dirs[k][1], 0, ROWS - 1),
    };
    state.hover = { ...state.cursor };
    if (state.mode === 'ability' && state.active && state.active.ability &&
        state.active.ability.target === 'tile' &&
        state.targetTiles.some((tt) => tt.x === state.cursor.x && tt.y === state.cursor.y)) {
      state.aoeTiles = aoeFor(state.active, state.cursor);
    }
    renderPanel();
  } else if (k === 'enter' || k === ' ') {
    ev.preventDefault();
    startMusic();
    if (state.pending) confirmPending();
    else onTileClick(state.cursor.x, state.cursor.y);
  } else if (k === 'escape') {
    if (state.pending || state.mode === 'target' || state.mode === 'ability') cancelTargeting();
  } else if (k === '1' && playerCanAct()) beginTargeting('attack');
  else if (k === '2' && playerCanAct()) beginTargeting('ability');
  else if (k === '3' && playerCanAct() && !state.pending) {
    log(state.active.name + ' waits.'); finishActivation(state.active);
  } else if (k === 'u' && playerCanAct()) undoMove();
});

function toggleMute() {
  setMuted(!isMuted());
  el('btn-mute').textContent = isMuted() ? '♪ Muted' : '♪ Sound';
  if (!isMuted()) startMusic();
}
el('btn-mute').onclick = toggleMute;
el('btn-help').onclick = () => (state.helpOpen ? hideOverlay() : showHelp());
el('btn-restart').onclick = () => {
  if (state.screen === 'battle' || state.screen === 'defeat') startBattle(state.mapIndex);
};

// ---------- main loop ----------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  state.time += dt;
  state.shake = Math.max(0, state.shake - dt * 2.2);
  for (const u of state.units) {
    u.flash = Math.max(0, u.flash - dt * 1.8);
    if (u.lunge > 0) { u.lunge += dt * 3.4; if (u.lunge >= 1) u.lunge = 0; }
    if (!u.alive && u.deathT > 0) u.deathT += dt;
  }
  for (const p of state.particles) {
    p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
  for (const f of state.floaters) f.life += dt;
  state.floaters = state.floaters.filter((f) => f.life < 1.5);
  drawBoard(ctx, state);
  requestAnimationFrame(frame);
}

// ---------- boot ----------
const api = {
  state, startCampaign, startBattle, onTileClick, confirmPending,
  beginTargeting, cancelTargeting, undoMove, finishActivation,
  reachableTiles, forecast, aoeFor, renderAll, log, banner,
  spawnParticles, spawnFloater,
};
window.__game = api;

if (params.get('shot')) {
  // Screenshot scenes: stage a real battle moment, no title overlay.
  startCampaign('banner');
  stageShot(params.get('shot'), api);
  renderAll();
} else {
  // A living backdrop behind the title: the ford, mid-deployment.
  startBattle(0);
  state.screen = 'title';
  state.mode = 'busy';
  showTitle();
  renderAll();
}
requestAnimationFrame(frame);
