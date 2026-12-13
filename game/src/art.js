// Emberfall Tactics painting: every tile, tree, wall and unit is drawn
// with canvas paths from code. No images, no fonts beyond the system stack.

export const TILE = 64;

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function drawTile(ctx, glyph, x, y, t) {
  const px = x * TILE, py = y * TILE;
  const r = hash(x, y);
  // Base ash ground with a warm checker so the grid reads at a glance.
  ctx.fillStyle = (x + y) % 2 ? '#4a3b33' : '#524239';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = 'rgba(255,190,120,0.05)';
  for (let i = 0; i < 3; i++) {
    const sx = px + 8 + hash(x * 3 + i, y) * 48;
    const sy = py + 8 + hash(x, y * 3 + i) * 48;
    ctx.fillRect(sx, sy, 3, 2);
  }
  if (glyph === 'f') drawCharwood(ctx, px, py, r);
  else if (glyph === '^') drawHighGround(ctx, px, py, r);
  else if (glyph === '#') drawWall(ctx, px, py, r);
  else if (glyph === '~') drawRiver(ctx, px, py, t, r);
  else if (glyph === '*') drawVent(ctx, px, py, t, r);
  else if (glyph === 'B') drawBeacon(ctx, px, py, t);
  ctx.strokeStyle = 'rgba(20,12,8,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawCharwood(ctx, px, py, r) {
  ctx.fillStyle = '#33402c';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = '#3d4f33';
  ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
  const trees = [[20, 24], [42, 18], [32, 42]];
  for (const [tx, ty] of trees) {
    ctx.fillStyle = '#2a1d14';
    ctx.fillRect(px + tx - 2, py + ty + 6, 4, 10);
    for (let i = 0; i < 3; i++) {
      const w = 22 - i * 5, top = py + ty - 14 + i * 8;
      ctx.fillStyle = i === 2 ? '#5d7d43' : '#476336';
      ctx.beginPath();
      ctx.moveTo(px + tx - w / 2, top + 14);
      ctx.lineTo(px + tx, top);
      ctx.lineTo(px + tx + w / 2, top + 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,140,60,0.8)';
    ctx.beginPath();
    ctx.arc(px + tx + (r * 10 - 5), py + ty - 2, 1.8, 0, 7);
    ctx.fill();
  }
  badge(ctx, px, py, 'COVER -3', '#9fd08a');
}

function drawHighGround(ctx, px, py, r) {
  ctx.fillStyle = '#6b5636';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = '#7d6842';
  ctx.beginPath();
  ctx.moveTo(px + 4, py + TILE - 6);
  ctx.lineTo(px + TILE / 2, py + 8 + r * 4);
  ctx.lineTo(px + TILE - 4, py + TILE - 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#97804f';
  ctx.beginPath();
  ctx.moveTo(px + TILE / 2, py + 8 + r * 4);
  ctx.lineTo(px + TILE - 4, py + TILE - 6);
  ctx.lineTo(px + TILE / 2, py + TILE - 6);
  ctx.closePath();
  ctx.fill();
  badge(ctx, px, py, 'HIGH +1', '#ffd98a');
}

function drawWall(ctx, px, py, r) {
  ctx.fillStyle = '#5c5a66';
  ctx.fillRect(px + 2, py + 6, TILE - 4, TILE - 10);
  ctx.fillStyle = '#6e6c7a';
  ctx.fillRect(px + 2, py + 6, TILE - 4, 12);
  ctx.strokeStyle = 'rgba(24,22,32,0.55)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 3; row++) {
    const yy = py + 20 + row * 13;
    ctx.beginPath(); ctx.moveTo(px + 3, yy); ctx.lineTo(px + TILE - 3, yy); ctx.stroke();
    const off = row % 2 ? 16 : 32;
    ctx.beginPath(); ctx.moveTo(px + off, yy - 13); ctx.lineTo(px + off, yy); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,170,90,0.25)';
  ctx.fillRect(px + 6 + r * 40, py + 8, 8, 3);
}

function drawRiver(ctx, px, py, t, r) {
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, '#2b5d7a');
  grad.addColorStop(1, '#1d4258');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(170,225,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const yy = py + 14 + i * 18 + Math.sin(t / 500 + r * 6 + i) * 2;
    ctx.beginPath();
    ctx.moveTo(px + 6, yy);
    ctx.quadraticCurveTo(px + 20, yy - 4, px + 34, yy);
    ctx.quadraticCurveTo(px + 48, yy + 4, px + 58, yy);
    ctx.stroke();
  }
}

function drawVent(ctx, px, py, t, r) {
  ctx.fillStyle = '#3d2a24';
  ctx.fillRect(px, py, TILE, TILE);
  const glow = 0.65 + 0.35 * Math.sin(t / 280 + r * 9);
  const grad = ctx.createRadialGradient(px + 32, py + 34, 2, px + 32, py + 34, 26);
  grad.addColorStop(0, 'rgba(255,220,130,' + glow + ')');
  grad.addColorStop(0.45, 'rgba(255,110,40,' + glow * 0.85 + ')');
  grad.addColorStop(1, 'rgba(120,30,10,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(px + 32, py + 34, 26, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ff8a3d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 14, py + 48); ctx.lineTo(px + 28, py + 34);
  ctx.lineTo(px + 38, py + 42); ctx.lineTo(px + 50, py + 26);
  ctx.stroke();
  badge(ctx, px, py, 'VENT -3', '#ffb27a');
}

function drawBeacon(ctx, px, py, t) {
  ctx.fillStyle = '#5d4a2e';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = '#4a3a24';
  ctx.fillRect(px + 24, py + 22, 16, 36);
  ctx.fillStyle = '#6e5836';
  ctx.fillRect(px + 20, py + 18, 24, 8);
  const flick = 0.8 + 0.2 * Math.sin(t / 120);
  const grad = ctx.createRadialGradient(px + 32, py + 12, 1, px + 32, py + 12, 30);
  grad.addColorStop(0, 'rgba(255,240,180,' + flick + ')');
  grad.addColorStop(0.4, 'rgba(255,150,50,0.75)');
  grad.addColorStop(1, 'rgba(255,110,30,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(px + 32, py + 12, 30, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.moveTo(px + 32, py - 2);
  ctx.quadraticCurveTo(px + 40, py + 10, px + 32, py + 18);
  ctx.quadraticCurveTo(px + 24, py + 10, px + 32, py - 2);
  ctx.fill();
  badge(ctx, px, py, 'BEACON', '#ffe9a8');
}

function badge(ctx, px, py, text, color) {
  ctx.font = '700 8px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = 'rgba(16,10,6,0.62)';
  ctx.beginPath();
  ctx.roundRect(px + TILE - w - 3, py + TILE - 14, w, 11, 3);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, px + TILE - w / 2 - 3, py + TILE - 5.5);
}

export function drawUnit(ctx, unit, cx, cy, t, opts = {}) {
  const bob = Math.sin(t / 420 + (unit.x * 3 + unit.y)) * 1.6;
  const y = cy + bob;
  // Shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 17, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? '#ffd166' : '#ff5d5d';
  ctx.lineWidth = opts.selected ? 3.5 : 2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 19, 7.5, 0, 0, 7); ctx.stroke();
  if (opts.selected) {
    ctx.strokeStyle = 'rgba(255,240,190,0.9)';
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(cx, y, 24 + Math.sin(t / 200) * 1.5, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }
  const big = unit.kind === 'brute' ? 1.28 : 1;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(big, big);
  // Cloak body.
  ctx.fillStyle = unit.cloak;
  ctx.beginPath();
  ctx.moveTo(-13, 18);
  ctx.quadraticCurveTo(-15, -6, -7, -14);
  ctx.lineTo(7, -14);
  ctx.quadraticCurveTo(15, -6, 13, 18);
  ctx.quadraticCurveTo(0, 22, -13, 18);
  ctx.fill();
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.moveTo(-8, 16);
  ctx.quadraticCurveTo(-9, -4, -4, -11);
  ctx.lineTo(4, -11);
  ctx.quadraticCurveTo(9, -4, 8, 16);
  ctx.quadraticCurveTo(0, 19, -8, 16);
  ctx.fill();
  // Hood behind, face in front.
  ctx.fillStyle = unit.cloak;
  ctx.beginPath(); ctx.arc(0, -17, 10, 0, 7); ctx.fill();
  ctx.fillStyle = unit.side === 'hero' ? '#f2c79b' : '#d8cfe8';
  ctx.beginPath(); ctx.arc(0, -16, 7.2, 0, 7); ctx.fill();
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.arc(0, -20.5, 7.4, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  // Eyes: heroes calm, enemies ember.
  ctx.fillStyle = unit.side === 'hero' ? '#2b1d12' : '#ffcf5e';
  ctx.beginPath(); ctx.arc(-3, -16.5, 1.3, 0, 7); ctx.arc(3, -16.5, 1.3, 0, 7); ctx.fill();
  drawGlyph(ctx, unit);
  ctx.restore();
  if (unit.overwatch) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('◎', cx + 18, cy - 20);
  }
  if (unit.guard > 0) {
    ctx.strokeStyle = 'rgba(160,220,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, y - 2, 21, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke();
  }
  drawHealthBar(ctx, unit, cx, cy - 34 * big);
}

function drawGlyph(ctx, unit) {
  ctx.strokeStyle = '#fff3d6';
  ctx.fillStyle = '#fff3d6';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  const g = unit.glyph;
  if (g === 'shield') {
    ctx.beginPath();
    ctx.moveTo(11, -8); ctx.lineTo(19, -5); ctx.lineTo(19, 4);
    ctx.quadraticCurveTo(19, 12, 11, 16);
    ctx.quadraticCurveTo(3, 12, 3, 4); ctx.lineTo(3, -5); ctx.closePath();
    ctx.fillStyle = '#c98f2e'; ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.stroke();
  } else if (g === 'bow') {
    ctx.beginPath(); ctx.arc(12, 0, 13, -1.25, 1.25); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12 + Math.cos(-1.25) * 13, Math.sin(-1.25) * 13);
    ctx.lineTo(12 + Math.cos(1.25) * 13, Math.sin(1.25) * 13);
    ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(20, 0); ctx.lineWidth = 2; ctx.stroke();
  } else if (g === 'flame') {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(13, -14);
    ctx.quadraticCurveTo(21, -2, 13, 6);
    ctx.quadraticCurveTo(5, -2, 13, -14);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(13, -7);
    ctx.quadraticCurveTo(17, 0, 13, 4);
    ctx.quadraticCurveTo(9, 0, 13, -7);
    ctx.fill();
  } else if (g === 'cross') {
    ctx.fillRect(10, -8, 5, 16);
    ctx.fillRect(4.5, -2.5, 16, 5);
  } else if (g === 'horn') {
    ctx.strokeStyle = '#f2d8b0';
    ctx.beginPath(); ctx.moveTo(-8, -22); ctx.quadraticCurveTo(-18, -28, -16, -16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -22); ctx.quadraticCurveTo(18, -28, 16, -16); ctx.stroke();
  } else if (g === 'wraith') {
    ctx.strokeStyle = 'rgba(200,245,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(-12, 14);
    ctx.quadraticCurveTo(-6, 6, 0, 14);
    ctx.quadraticCurveTo(6, 6, 12, 14);
    ctx.stroke();
  } else if (g === 'spit') {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(13, -4, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(13, -4, 2.2, 0, 7); ctx.fill();
  } else {
    // Claw marks.
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(9 + i * 5, -8);
      ctx.quadraticCurveTo(13 + i * 5, 0, 9 + i * 5, 9);
    }
    ctx.stroke();
  }
}

function drawHealthBar(ctx, unit, cx, top) {
  const w = 38, h = 6;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,6,4,0.75)';
  ctx.beginPath(); ctx.roundRect(cx - w / 2 - 1, top - 1, w + 2, h + 2, 3); ctx.fill();
  ctx.fillStyle = unit.side === 'hero'
    ? (frac > 0.35 ? '#7fd08c' : '#ffb347')
    : (frac > 0.35 ? '#ff7a59' : '#ffcf5e');
  if (frac > 0) {
    ctx.beginPath(); ctx.roundRect(cx - w / 2, top, w * frac, h, 2); ctx.fill();
  }
  ctx.fillStyle = '#fff6e3';
  ctx.font = '700 8.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(unit.hp + '', cx, top - 2.5);
}

export function drawHighlight(ctx, x, y, kind, t) {
  const px = x * TILE, py = y * TILE;
  if (kind === 'move') {
    ctx.fillStyle = 'rgba(127,208,140,0.30)';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = 'rgba(220,255,225,0.9)';
    ctx.beginPath(); ctx.arc(px + 32, py + 32, 4, 0, 7); ctx.fill();
  } else if (kind === 'attack') {
    ctx.strokeStyle = 'rgba(255,80,60,' + (0.75 + 0.25 * Math.sin(t / 160)) + ')';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 10); ctx.lineTo(px + 22, py + 22);
    ctx.moveTo(px + TILE - 10, py + 10); ctx.lineTo(px + TILE - 22, py + 22);
    ctx.stroke();
  } else if (kind === 'ability') {
    ctx.fillStyle = 'rgba(255,180,80,0.16)';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(255,220,150,0.95)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  } else if (kind === 'hover') {
    ctx.strokeStyle = 'rgba(255,246,220,0.95)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  } else if (kind === 'path') {
    ctx.fillStyle = 'rgba(255,240,190,0.85)';
    ctx.beginPath(); ctx.arc(px + 32, py + 32, 5.5, 0, 7); ctx.fill();
  }
}
