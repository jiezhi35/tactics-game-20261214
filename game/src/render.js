// Canvas rendering: hand-drawn terrain, distinct unit silhouettes per class,
// movement / range overlays that never hide the board, particles and the
// floating combat text that explains every hit, miss and crit.
import { COLS, ROWS, TILE, BOARD_W, BOARD_H, TEAM_COLORS, key } from './config.js';
import { rangeTiles } from './rules.js';

function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function drawTerrain(ctx, state) {
  const { map, time } = state;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const ch = map.rows[y][x];
    const px = x * TILE, py = y * TILE;
    const v = tileHash(x, y);
    // Base meadow with a gentle checker and speckle.
    ctx.fillStyle = (x + y) % 2 ? '#40684c' : '#456f51';
    if (ch === 'F') ctx.fillStyle = '#2f5741';
    if (ch === 'H') ctx.fillStyle = '#7a7a52';
    if (ch === 'W') ctx.fillStyle = '#275d7d';
    if (ch === 'B') ctx.fillStyle = '#275d7d';
    if (ch === '#') ctx.fillStyle = '#4c4f55';
    if (ch === 'R' || ch === 'S') ctx.fillStyle = '#8a7a55';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(255,255,240,' + (0.03 + v * 0.05) + ')';
    ctx.fillRect(px + 6 + v * 40, py + 8 + ((v * 97) % 48), 14, 3);
    ctx.fillRect(px + 10 + ((v * 57) % 44), py + 40 + v * 20, 10, 3);

    if (ch === '.' || ch === 'F') {
      ctx.strokeStyle = 'rgba(170,230,160,0.4)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const gx = px + 10 + ((v * (31 + i * 17)) % 52), gy = py + 16 + ((v * (47 + i * 23)) % 46);
        ctx.beginPath();
        ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
        ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 3, gy - 9);
        ctx.moveTo(gx + 6, gy); ctx.lineTo(gx + 9, gy - 6);
        ctx.stroke();
      }
      if (v > 0.82) { // a scatter of valley flowers
        ctx.fillStyle = v > 0.91 ? '#ffd98a' : '#f2a7c3';
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(px + 12 + ((v * (61 + i * 29)) % 48), py + 14 + ((v * (83 + i * 19)) % 44), 2.2, 0, 7);
          ctx.fill();
        }
      }
    }
    if (ch === 'W' || ch === 'B') {
      ctx.strokeStyle = 'rgba(190,235,255,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const wy = py + 14 + i * 22 + Math.sin(time * 1.6 + x + i) * 2;
        ctx.beginPath();
        ctx.moveTo(px + 6, wy);
        ctx.quadraticCurveTo(px + 24, wy - 5, px + 42, wy);
        ctx.quadraticCurveTo(px + 56, wy + 5, px + 68, wy);
        ctx.stroke();
      }
    }
    if (ch === 'B') {
      ctx.fillStyle = '#9a6b3f';
      ctx.fillRect(px, py + 10, TILE, TILE - 20);
      ctx.fillStyle = '#7d552f';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 15, py + 10, 3, TILE - 20);
      ctx.fillStyle = '#b5854f';
      ctx.fillRect(px, py + 10, TILE, 5); ctx.fillRect(px, py + TILE - 15, TILE, 5);
    }
    if (ch === 'F') {
      for (const [ox, oy, s] of [[20, 44, 1], [48, 36, 0.8], [34, 56, 0.65]]) {
        const cx = px + ox, cy = py + oy;
        ctx.fillStyle = '#5a3d24';
        ctx.fillRect(cx - 2, cy, 4, 10 * s);
        ctx.fillStyle = '#1f4530';
        for (let i = 0; i < 3; i++) {
          const w = (22 - i * 5) * s, top = cy - (16 + i * 11) * s;
          ctx.beginPath();
          ctx.moveTo(cx - w / 2, cy - i * 10 * s);
          ctx.lineTo(cx + w / 2, cy - i * 10 * s);
          ctx.lineTo(cx, top);
          ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = 'rgba(140,220,170,0.35)';
        ctx.beginPath(); ctx.arc(cx - 4 * s, cy - 24 * s, 3 * s, 0, 7); ctx.fill();
      }
    }
    if (ch === 'H') {
      ctx.fillStyle = '#8f8a5e';
      ctx.beginPath(); ctx.ellipse(px + 36, py + 46, 30, 18, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#a49d6e';
      ctx.beginPath(); ctx.ellipse(px + 36, py + 40, 20, 12, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(60,55,30,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 16, py + 52); ctx.lineTo(px + 30, py + 38); ctx.lineTo(px + 44, py + 50); ctx.stroke();
      ctx.fillStyle = '#e8e2c8';
      ctx.beginPath(); ctx.moveTo(px + 36, py + 14); ctx.lineTo(px + 42, py + 26); ctx.lineTo(px + 30, py + 26); ctx.closePath(); ctx.fill();
    }
    if (ch === '#') {
      ctx.fillStyle = '#62666e';
      ctx.fillRect(px + 8, py + 34, 24, 30);
      ctx.fillRect(px + 38, py + 18, 20, 46);
      ctx.fillStyle = '#767b84';
      ctx.fillRect(px + 8, py + 34, 24, 6); ctx.fillRect(px + 38, py + 18, 20, 6);
      ctx.fillStyle = '#3c3f45';
      ctx.fillRect(px + 44, py + 30, 8, 12);
      ctx.strokeStyle = 'rgba(20,20,25,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 14, py + 40); ctx.lineTo(px + 24, py + 56); ctx.stroke();
    }
    if (ch === 'S') {
      const glow = 0.55 + Math.sin(time * 2.4) * 0.2;
      ctx.strokeStyle = 'rgba(255,220,140,' + glow + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px + 36, py + 36, 24, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,140,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px + 36, py + 36, 15, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffe9b0';
      ctx.font = 'bold 20px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('✚', px + 36, py + 43);
    }
    if (ch === 'R') {
      ctx.fillStyle = 'rgba(210,190,140,0.5)';
      ctx.beginPath(); ctx.ellipse(px + 36, py + 36, 30, 16, v, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(10,25,18,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }
}

function drawOverlays(ctx, state) {
  const { active, mode, reachable, hover, map, time } = state;
  if (!active || !active.alive || state.screen !== 'battle') return;
  const pulse = 0.27 + Math.sin(time * 4) * 0.06;

  if ((mode === 'move' || mode === 'idle') && reachable && active.team === 'player' && !active.moved) {
    for (const node of reachable.values()) {
      ctx.fillStyle = 'rgba(90,175,255,' + pulse + ')';
      ctx.fillRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,220,255,0.55)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(node.x * TILE + 3, node.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = 'rgba(190,230,255,0.85)';
      ctx.beginPath(); ctx.arc(node.x * TILE + 36, node.y * TILE + 36, 3.5, 0, 7); ctx.fill();
    }
    // Path preview to the hovered destination.
    if (hover && reachable.has(key(hover.x, hover.y))) {
      const path = reachable.get(key(hover.x, hover.y)).path;
      ctx.strokeStyle = 'rgba(255,240,190,0.95)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      ctx.beginPath();
      path.forEach((k, i) => {
        const [x, y] = k.split(',').map(Number);
        const cx = x * TILE + 36, cy = y * TILE + 36;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
    }
  }
  if (mode === 'target' || mode === 'ability') {
    const tiles = state.targetTiles || rangeTiles(map, active);
    for (const t of tiles) {
      ctx.fillStyle = mode === 'ability' ? 'rgba(200,130,255,0.13)' : 'rgba(255,90,70,0.16)';
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = mode === 'ability' ? 'rgba(220,170,255,0.8)' : 'rgba(255,130,110,0.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    }
    // Area-of-effect footprint under the cursor.
    if (state.aoeTiles) {
      for (const t of state.aoeTiles) {
        ctx.fillStyle = 'rgba(255,150,40,0.55)';
        ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3;
        ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
  }
  // Threat preview: hovering an enemy shows where it can strike.
  if (state.threatUnit && state.threatUnit.alive) {
    for (const t of rangeTiles(map, state.threatUnit)) {
      ctx.fillStyle = 'rgba(255,60,60,0.13)';
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (hover) {
    ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 3;
    const px = hover.x * TILE, py = hover.y * TILE, c = 14;
    ctx.beginPath();
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
      ctx.moveTo(px + sx + dx * c, py + sy);
      ctx.lineTo(px + sx, py + sy);
      ctx.lineTo(px + sx, py + sy + dy * c);
    }
    ctx.stroke();
  }
}

// One distinct silhouette per class, drawn around (cx, cy) with radius r.
function drawFigure(ctx, unit, cx, cy, r, time) {
  const colors = TEAM_COLORS[unit.team];
  const bob = Math.sin(time * 2.6 + unit.id * 1.7) * 1.6;
  cy += bob;
  const skin = unit.team === 'player' ? '#f2c49b' : '#bfe3d8';
  ctx.lineJoin = 'round';

  if (unit.classId === 'wolf') {
    ctx.fillStyle = '#5b6672';
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.25, r * 0.95, r * 0.5, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.85, cy - r * 0.15, r * 0.42, 0, 7); ctx.fill();
    ctx.fillStyle = '#454f59';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.7 + s * r * 0.22, cy - r * 0.45);
      ctx.lineTo(cx + r * 0.85 + s * r * 0.3, cy - r * 0.85);
      ctx.lineTo(cx + r * 1.0 + s * r * 0.18, cy - r * 0.4);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#5b6672'; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - r * 0.9, cy + r * 0.1);
    ctx.quadraticCurveTo(cx - r * 1.35, cy - r * 0.3, cx - r * 1.2, cy - r * 0.7); ctx.stroke();
    ctx.fillStyle = colors.main;
    ctx.fillRect(cx + r * 0.45, cy - r * 0.35, r * 0.5, r * 0.22); // war collar
    ctx.fillStyle = '#14181d';
    ctx.beginPath(); ctx.arc(cx + r * 1.0, cy - r * 0.2, r * 0.09, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(cx + r * 1.18, cy); ctx.lineTo(cx + r * 1.28, cy + r * 0.22); ctx.lineTo(cx + r * 1.05, cy + r * 0.12); ctx.closePath(); ctx.fill();
    return;
  }

  const big = unit.classId === 'brute' || unit.boss;
  const w = r * (big ? 1.15 : 0.82);
  // Cloak / robe body.
  ctx.fillStyle = colors.cloth;
  ctx.beginPath();
  ctx.moveTo(cx - w, cy + r * 1.05);
  ctx.quadraticCurveTo(cx - w * 0.9, cy - r * 0.35, cx, cy - r * 0.45);
  ctx.quadraticCurveTo(cx + w * 0.9, cy - r * 0.35, cx + w, cy + r * 1.05);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.45);
  ctx.quadraticCurveTo(cx + w * 0.9, cy - r * 0.35, cx + w, cy + r * 1.05);
  ctx.lineTo(cx, cy + r * 1.05);
  ctx.closePath(); ctx.fill();
  // Belt sash in team colour.
  ctx.fillStyle = colors.main;
  ctx.fillRect(cx - w * 0.72, cy + r * 0.42, w * 1.44, r * 0.18);
  // Head.
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(cx, cy - r * 0.72, r * 0.42, 0, 7); ctx.fill();

  const steel = '#c9d2dc', steelDark = '#8d99a6', wood = '#8a5a33';
  switch (unit.classId) {
    case 'knight': {
      ctx.fillStyle = steel;
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.78, r * 0.48, Math.PI, 0); ctx.fill();
      ctx.fillRect(cx - r * 0.48, cy - r * 0.78, r * 0.96, r * 0.3);
      ctx.fillStyle = colors.main; // plume
      ctx.beginPath(); ctx.ellipse(cx, cy - r * 1.32, r * 0.16, r * 0.34, 0.35, 0, 7); ctx.fill();
      ctx.fillStyle = steelDark; // shield
      ctx.beginPath();
      ctx.moveTo(cx - w * 1.15, cy - r * 0.2); ctx.lineTo(cx - w * 0.35, cy - r * 0.2);
      ctx.lineTo(cx - w * 0.35, cy + r * 0.55);
      ctx.quadraticCurveTo(cx - w * 0.75, cy + r * 0.95, cx - w * 1.15, cy + r * 0.55);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = colors.main;
      ctx.beginPath(); ctx.arc(cx - w * 0.75, cy + r * 0.18, r * 0.2, 0, 7); ctx.fill();
      ctx.strokeStyle = steel; ctx.lineWidth = r * 0.14; ctx.lineCap = 'round'; // sword
      ctx.beginPath(); ctx.moveTo(cx + w * 0.8, cy + r * 0.5); ctx.lineTo(cx + w * 1.35, cy - r * 0.55); ctx.stroke();
      break;
    }
    case 'archer': {
      ctx.fillStyle = '#3e6b3a'; // hood
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.72, r * 0.52, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - r * 0.52, cy - r * 0.72); ctx.lineTo(cx, cy - r * 1.45); ctx.lineTo(cx + r * 0.52, cy - r * 0.72); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = wood; ctx.lineWidth = r * 0.13; // bow
      ctx.beginPath(); ctx.arc(cx + w * 0.95, cy, r * 0.85, -1.15, 1.15); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.6;
      const bx = cx + w * 0.95 + Math.cos(1.15) * r * 0.85, by = Math.sin(1.15) * r * 0.85;
      ctx.beginPath(); ctx.moveTo(bx, cy - by); ctx.lineTo(bx, cy + by); ctx.stroke();
      ctx.strokeStyle = steel; ctx.lineWidth = r * 0.09; // arrow
      ctx.beginPath(); ctx.moveTo(cx + w * 0.2, cy); ctx.lineTo(bx + r * 0.35, cy); ctx.stroke();
      break;
    }
    case 'mage': case 'hexer': {
      ctx.fillStyle = unit.classId === 'mage' ? '#5b3a8a' : '#173f3a'; // tall hat
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.55, cy - r * 0.95);
      ctx.quadraticCurveTo(cx + r * 0.1, cy - r * 1.9, cx + r * 0.62, cy - r * 1.75);
      ctx.quadraticCurveTo(cx + r * 0.25, cy - r * 1.25, cx + r * 0.55, cy - r * 0.95);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - r * 0.68, cy - r * 1.02, r * 1.36, r * 0.16);
      ctx.strokeStyle = wood; ctx.lineWidth = r * 0.13; ctx.lineCap = 'round'; // staff
      ctx.beginPath(); ctx.moveTo(cx + w * 0.95, cy + r * 1.0); ctx.lineTo(cx + w * 1.1, cy - r * 1.1); ctx.stroke();
      const glow = 0.7 + Math.sin(time * 5 + unit.id) * 0.3;
      ctx.fillStyle = unit.classId === 'mage' ? 'rgba(255,150,60,' + glow + ')' : 'rgba(140,255,220,' + glow + ')';
      ctx.beginPath(); ctx.arc(cx + w * 1.1, cy - r * 1.28, r * 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff3d0';
      ctx.beginPath(); ctx.arc(cx + w * 1.1, cy - r * 1.28, r * 0.14, 0, 7); ctx.fill();
      break;
    }
    case 'cleric': {
      ctx.strokeStyle = 'rgba(255,226,150,0.95)'; ctx.lineWidth = r * 0.12; // halo
      ctx.beginPath(); ctx.ellipse(cx, cy - r * 1.38, r * 0.42, r * 0.15, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = '#f4ead2'; // veil
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.78, r * 0.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#ffe9b0'; // cross emblem
      ctx.fillRect(cx - r * 0.09, cy - r * 0.05, r * 0.18, r * 0.55);
      ctx.fillRect(cx - r * 0.26, cy + r * 0.1, r * 0.52, r * 0.17);
      ctx.strokeStyle = wood; ctx.lineWidth = r * 0.12; ctx.lineCap = 'round'; // mace
      ctx.beginPath(); ctx.moveTo(cx + w * 0.8, cy + r * 0.6); ctx.lineTo(cx + w * 1.15, cy - r * 0.3); ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath(); ctx.arc(cx + w * 1.2, cy - r * 0.42, r * 0.24, 0, 7); ctx.fill();
      break;
    }
    case 'rogue': {
      ctx.fillStyle = '#33302e'; // dark hood + mask
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.72, r * 0.52, Math.PI, 0); ctx.fill();
      ctx.fillRect(cx - r * 0.42, cy - r * 0.72, r * 0.84, r * 0.34);
      ctx.fillStyle = skin;
      ctx.fillRect(cx - r * 0.34, cy - r * 0.86, r * 0.68, r * 0.16);
      ctx.strokeStyle = steel; ctx.lineWidth = r * 0.13; ctx.lineCap = 'round'; // twin daggers
      ctx.beginPath(); ctx.moveTo(cx - w * 0.8, cy + r * 0.45); ctx.lineTo(cx - w * 1.3, cy - r * 0.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + w * 0.8, cy + r * 0.45); ctx.lineTo(cx + w * 1.3, cy - r * 0.05); ctx.stroke();
      break;
    }
    case 'spear': {
      ctx.fillStyle = steelDark; // kettle helm
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.8, r * 0.46, Math.PI, 0); ctx.fill();
      ctx.fillRect(cx - r * 0.62, cy - r * 0.84, r * 1.24, r * 0.14);
      ctx.strokeStyle = wood; ctx.lineWidth = r * 0.12; ctx.lineCap = 'round'; // spear
      ctx.beginPath(); ctx.moveTo(cx + w * 0.85, cy + r * 1.05); ctx.lineTo(cx + w * 1.05, cy - r * 1.55); ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath(); ctx.moveTo(cx + w * 1.05, cy - r * 1.95); ctx.lineTo(cx + w * 1.22, cy - r * 1.45); ctx.lineTo(cx + w * 0.88, cy - r * 1.45); ctx.closePath(); ctx.fill();
      break;
    }
    case 'brute': {
      ctx.fillStyle = steelDark; // horned helm
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.78, r * 0.5, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#e8ddc4'; ctx.lineWidth = r * 0.18; ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + s * r * 0.45, cy - r * 0.95);
        ctx.quadraticCurveTo(cx + s * r * 0.95, cy - r * 1.05, cx + s * r * 0.9, cy - r * 1.5); ctx.stroke();
      }
      ctx.fillStyle = steelDark; // pauldrons
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * w * 0.95, cy - r * 0.28, r * 0.42, 0, 7); ctx.fill(); }
      ctx.strokeStyle = wood; ctx.lineWidth = r * 0.16; // maul
      ctx.beginPath(); ctx.moveTo(cx + w * 0.9, cy + r * 0.7); ctx.lineTo(cx + w * 1.4, cy - r * 0.5); ctx.stroke();
      ctx.fillStyle = steelDark;
      ctx.save(); ctx.translate(cx + w * 1.45, cy - r * 0.62); ctx.rotate(0.6);
      ctx.fillRect(-r * 0.42, -r * 0.3, r * 0.84, r * 0.6); ctx.restore();
      break;
    }
    case 'captain': {
      ctx.fillStyle = '#2b2f3a'; // cape
      ctx.beginPath();
      ctx.moveTo(cx - w * 1.25, cy + r * 1.1); ctx.lineTo(cx - w * 0.6, cy - r * 0.5);
      ctx.lineTo(cx + w * 0.6, cy - r * 0.5); ctx.lineTo(cx + w * 1.25, cy + r * 1.1);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = colors.cloth;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.8, cy + r * 1.05);
      ctx.quadraticCurveTo(cx - w * 0.7, cy - r * 0.35, cx, cy - r * 0.45);
      ctx.quadraticCurveTo(cx + w * 0.7, cy - r * 0.35, cx + w * 0.8, cy + r * 1.05);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.72, r * 0.42, 0, 7); ctx.fill();
      ctx.fillStyle = '#e9c46a'; // crown
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.45, cy - r * 1.02);
      for (let i = 0; i <= 4; i++) ctx.lineTo(cx - r * 0.45 + i * r * 0.225, cy - r * (i % 2 ? 1.02 : 1.38));
      ctx.lineTo(cx + r * 0.45, cy - r * 1.02);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = wood; ctx.lineWidth = r * 0.11; ctx.lineCap = 'round'; // banner pole
      ctx.beginPath(); ctx.moveTo(cx - w * 1.15, cy + r * 1.05); ctx.lineTo(cx - w * 1.15, cy - r * 1.8); ctx.stroke();
      ctx.fillStyle = colors.main;
      const wave = Math.sin(time * 3.2) * r * 0.08;
      ctx.beginPath();
      ctx.moveTo(cx - w * 1.15, cy - r * 1.8);
      ctx.quadraticCurveTo(cx - w * 0.55, cy - r * 1.68 + wave, cx - w * 0.1, cy - r * 1.78);
      ctx.lineTo(cx - w * 0.1, cy - r * 1.25);
      ctx.quadraticCurveTo(cx - w * 0.6, cy - r * 1.35 + wave, cx - w * 1.15, cy - r * 1.3);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = steel; ctx.lineWidth = r * 0.14; // longsword
      ctx.beginPath(); ctx.moveTo(cx + w * 0.75, cy + r * 0.55); ctx.lineTo(cx + w * 1.4, cy - r * 0.7); ctx.stroke();
      break;
    }
    default: break;
  }
  // Eyes.
  if (unit.classId !== 'rogue') {
    ctx.fillStyle = '#20242a';
    ctx.beginPath(); ctx.arc(cx - r * 0.16, cy - r * 0.72, r * 0.06, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.16, cy - r * 0.72, r * 0.06, 0, 7); ctx.fill();
  }
}

function drawUnit(ctx, state, unit) {
  const { time, active } = state;
  let cx = (unit.px + 0.5) * TILE;
  let cy = (unit.py + 0.5) * TILE;
  if (unit.lunge > 0) {
    const t = Math.sin(Math.min(1, unit.lunge) * Math.PI) * 16;
    cx += unit.lungeDir[0] * t; cy += unit.lungeDir[1] * t;
  }
  const colors = TEAM_COLORS[unit.team];
  const dying = !unit.alive;
  ctx.save();
  if (dying) ctx.globalAlpha = Math.max(0, 1 - unit.deathT * 1.6);
  // Shadow + team ring.
  ctx.fillStyle = 'rgba(8,20,14,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 24, 8, 0, 0, 7); ctx.fill();
  const isActive = active && active.id === unit.id && unit.alive;
  ctx.strokeStyle = isActive ? '#ffe9a8' : colors.ring;
  ctx.lineWidth = isActive ? 4 : 2.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 25, 25 + (isActive ? Math.sin(time * 5) * 2.5 : 0), 9, 0, 0, 7); ctx.stroke();
  if (unit.acted && unit.team === 'player' && !isActive) ctx.globalAlpha *= 0.55;

  drawFigure(ctx, unit, cx, cy - 4, unit.boss ? 23 : 20, time);
  if (unit.flash > 0) {
    ctx.fillStyle = 'rgba(255,80,60,' + Math.min(0.55, unit.flash) + ')';
    ctx.beginPath(); ctx.arc(cx, cy - 6, 26, 0, 7); ctx.fill();
  }
  if (unit.shield > 0) {
    ctx.strokeStyle = 'rgba(140,210,255,0.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 30, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
  }
  // Name + HP bar.
  ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,16,12,0.72)';
  const label = unit.name;
  const tw = ctx.measureText(label).width + 10;
  ctx.fillRect(cx - tw / 2, cy - 52, tw, 15);
  ctx.fillStyle = unit.team === 'player' ? '#ffe2ae' : '#c8f2ea';
  ctx.fillText(label, cx, cy - 40.5);
  const bw = 46;
  ctx.fillStyle = 'rgba(8,12,10,0.8)';
  ctx.fillRect(cx - bw / 2 - 1, cy + 29, bw + 2, 8);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffb454' : '#ff5a4e';
  ctx.fillRect(cx - bw / 2, cy + 30, bw * frac, 6);
  if (unit.shield > 0) {
    ctx.fillStyle = '#8cd2ff';
    ctx.fillRect(cx - bw / 2, cy + 30, Math.min(bw, bw * unit.shield / unit.maxHp), 2.5);
  }
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(unit.hp + (unit.shield ? '+' + unit.shield : ''), cx, cy + 36.5);
  // Status pips.
  let pipX = cx - 22;
  ctx.font = '12px Georgia, serif'; ctx.textAlign = 'left';
  if (unit.poison > 0) { ctx.fillStyle = '#b6ff7a'; ctx.fillText('☠', pipX, cy - 22); pipX += 14; }
  if (unit.stunned) { ctx.fillStyle = '#ffe27a'; ctx.fillText('✦', pipX, cy - 22); pipX += 14; }
  if (unit.cooldown === 0 && unit.ability && unit.team === 'player') {
    ctx.fillStyle = '#ffd98a'; ctx.fillText('◆', cx + 14, cy - 22);
  }
  ctx.restore();
}

export function spawnParticles(state, x, y, color, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x: (x + 0.5) * TILE, y: (y + 0.5) * TILE,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0, maxLife: 0.45 + Math.random() * 0.5, color,
      size: 2 + Math.random() * 3.5,
    });
  }
}
export function spawnFloater(state, x, y, text, color = '#fff') {
  state.floaters.push({ x: (x + 0.5) * TILE, y: y * TILE + 6, text, color, life: 0 });
}

export function drawBoard(ctx, state) {
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 7;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawTerrain(ctx, state);
  drawOverlays(ctx, state);
  // Units sorted by row so southern figures overlap northern ones.
  const sorted = [...state.units].sort((a, b) => a.py - b.py);
  for (const unit of sorted) if (unit.alive || unit.deathT < 0.7) drawUnit(ctx, state, unit);
  // Particles.
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floating combat text.
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    const rise = f.life * 46;
    ctx.globalAlpha = Math.max(0, 1 - f.life / 1.5);
    ctx.font = 'bold 21px Georgia, serif';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,14,10,0.85)';
    ctx.strokeText(f.text, f.x, f.y - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - rise);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Vignette frame.
  const grad = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.55, BOARD_W / 2, BOARD_H / 2, BOARD_W * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(6,12,10,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
}
