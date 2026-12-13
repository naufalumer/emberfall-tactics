// Emberfall Tactics rules: grid, movement, sight, damage and enemy AI.
// Pure functions over plain state so the same code runs in the browser
// and under Node in the logic tests. No DOM, no randomness without a seed.

import { COLS, ROWS, TERRAIN, HEROES, ENEMIES, MISSIONS } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function terrainAt(state, x, y) {
  return TERRAIN[state.map[y][x]] || TERRAIN['.'];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

export function newGame(missionIndex, seed = 20261213) {
  const mission = MISSIONS[missionIndex];
  const units = [];
  mission.heroes.forEach(([x, y], i) => {
    const h = HEROES[i];
    units.push({
      uid: 'h' + i, side: 'hero', kind: h.id, name: h.name, role: h.role,
      hp: h.hp, maxHp: h.hp, move: h.move, range: h.range, damage: h.damage,
      color: h.color, cloak: h.cloak, glyph: h.glyph, ability: h.ability,
      x, y, ap: 2, cooldown: 0, overwatch: false, guard: 0,
    });
  });
  mission.enemies.forEach(([kind, x, y], i) => {
    const e = ENEMIES[kind];
    units.push({
      uid: 'e' + i, side: 'enemy', kind, name: e.name, role: e.name,
      hp: e.hp, maxHp: e.hp, move: e.move, range: e.range, damage: e.damage,
      color: e.color, cloak: '#3a3348', glyph: e.glyph, ability: null,
      x, y, ap: 2, cooldown: 0, overwatch: false, guard: 0,
    });
  });
  return {
    missionIndex, mission, map: mission.map, units,
    turn: 1, phase: 'hero', selected: null, mode: 'move',
    log: [], winner: null, seed, rngState: seed,
    stats: { dealt: 0, taken: 0, kills: 0, healed: 0 },
  };
}

export function heroesAlive(state) {
  return state.units.filter((u) => u.side === 'hero' && u.hp > 0);
}
export function enemiesAlive(state) {
  return state.units.filter((u) => u.side === 'enemy' && u.hp > 0);
}

// Dijkstra over terrain move costs. Occupied tiles block passage for
// everyone; the mover's own tile costs 0. Returns Map key -> {cost, from}.
export function reachableTiles(state, unit) {
  const dist = new Map([[key(unit.x, unit.y), { cost: 0, from: null }]]);
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = queue.shift();
    if (cost > dist.get(key(x, y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(state, nx, ny);
      if (!t.passable) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.uid !== unit.uid) continue;
      const next = cost + t.moveCost;
      if (next > unit.move) continue;
      const k = key(nx, ny);
      if (!dist.has(k) || next < dist.get(k).cost) {
        dist.set(k, { cost: next, from: key(x, y) });
        queue.push([next, nx, ny]);
      }
    }
  }
  return dist;
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = reach.get(k) ? reach.get(k).from : null;
  }
  return path;
}

// Bresenham sight line; stone walls between the endpoints block shots.
// Adjacent tiles always see each other.
export function hasSight(state, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === b.x && y === b.y) return true;
    if (!(x === a.x && y === a.y) && terrainAt(state, x, y).blocksSight) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return false;
}

export function effectiveRange(state, unit) {
  const high = terrainAt(state, unit.x, unit.y).high;
  return unit.range + (high && unit.range > 1 ? 1 : 0);
}

// Deterministic damage: base, +2 flank (ally of attacker adjacent to the
// target on another side), +1 from high ground, minus target cover and
// guard, floor of 1. Cover only helps against ranged attacks.
export function damagePreview(state, attacker, target, opts = {}) {
  const base = opts.base ?? attacker.damage;
  const ranged = manhattan(attacker, target) > 1;
  let flank = 0;
  if (!ranged) {
    const helpers = state.units.filter((u) =>
      u.hp > 0 && u.side === attacker.side && u.uid !== attacker.uid &&
      manhattan(u, target) === 1);
    if (helpers.length) flank = 2;
  }
  const high = terrainAt(state, attacker.x, attacker.y).high &&
    !terrainAt(state, target.x, target.y).high ? 1 : 0;
  const cover = opts.ignoreCover ? 0
    : (ranged ? terrainAt(state, target.x, target.y).cover : 0) + (target.guard || 0);
  const total = Math.max(1, base + flank + high - cover);
  return { total, base, flank, high, cover, ranged };
}

export function canAttack(state, attacker, target) {
  if (!target || target.hp <= 0 || target.side === attacker.side) return false;
  const d = manhattan(attacker, target);
  if (d < 1 || d > effectiveRange(state, attacker)) return false;
  if (d > 1 && !hasSight(state, attacker, target)) return false;
  return true;
}

export function applyDamage(state, attacker, target, amount, label) {
  const dealt = Math.min(amount, target.hp);
  target.hp -= amount;
  if (attacker && attacker.side === 'hero') state.stats.dealt += dealt;
  if (target.side === 'hero') state.stats.taken += dealt;
  const died = target.hp <= 0;
  if (died) {
    target.hp = 0;
    target.overwatch = false;
    if (target.side === 'enemy') state.stats.kills += 1;
  }
  state.log.unshift(
    (label || (attacker ? attacker.name : 'The vents')) + ' hits ' + target.name +
    ' for ' + amount + (died ? ' — down!' : ' (' + target.hp + '/' + target.maxHp + ')'));
  return { dealt, died };
}

export function checkWinner(state) {
  if (state.winner) return state.winner;
  if (heroesAlive(state).length === 0) state.winner = 'enemy';
  else if (enemiesAlive(state).length === 0) state.winner = 'hero';
  else if (state.mission.id === 'beacon') {
    const onBeacon = heroesAlive(state).some(
      (u) => terrainAt(state, u.x, u.y).beacon);
    if (onBeacon) state.winner = 'hero';
  }
  return state.winner;
}

// One enemy activation, planned as data so the UI can animate it and the
// tests can assert on it: optional move path, then optional attack target.
export function planEnemy(state, enemy) {
  const heroes = heroesAlive(state);
  if (!heroes.length) return { path: [], target: null };
  const reach = reachableTiles(state, enemy);
  let best = null;
  for (const [k, info] of reach) {
    const [x, y] = k.split(',').map(Number);
    const ghost = { ...enemy, x, y };
    const cover = terrainAt(state, x, y).cover;
    const hazard = terrainAt(state, x, y).hazard ? 6 : 0;
    for (const hero of heroes) {
      if (!canAttack(state, ghost, hero)) continue;
      const dmg = damagePreview(state, ghost, hero).total;
      // Prefer kills, then damage, then soft targets, then safe ground.
      const score = (dmg >= hero.hp ? 100 : 0) + dmg * 3 +
        (hero.maxHp - hero.hp) * 0.15 + cover * 1.2 - hazard - info.cost * 0.1;
      if (!best || score > best.score) {
        best = { score, x, y, targetUid: hero.uid, dmg };
      }
    }
  }
  if (best) {
    return { path: pathTo(reach, best.x, best.y), targetUid: best.targetUid, dmg: best.dmg };
  }
  // No shot from anywhere reachable: advance toward the nearest hero,
  // preferring cover and avoiding vents, without wasting the move.
  let bestTile = { x: enemy.x, y: enemy.y };
  let bestScore = -Infinity;
  for (const [k, info] of reach) {
    const [x, y] = k.split(',').map(Number);
    const nearest = Math.min(...heroes.map((h) => manhattan({ x, y }, h)));
    const score = -nearest * 4 + terrainAt(state, x, y).cover * 1.5 -
      (terrainAt(state, x, y).hazard ? 8 : 0) - info.cost * 0.05;
    if (score > bestScore) { bestScore = score; bestTile = { x, y }; }
  }
  return { path: pathTo(reach, bestTile.x, bestTile.y), targetUid: null };
}

export function startHeroTurn(state) {
  state.phase = 'hero';
  for (const u of state.units) {
    if (u.side === 'hero' && u.hp > 0) {
      u.ap = 2;
      u.guard = 0;
      if (u.cooldown > 0) u.cooldown -= 1;
    }
  }
  state.log.unshift('— Turn ' + state.turn + ': your move —');
}

export function endHeroTurnHazards(state) {
  const events = [];
  for (const u of heroesAlive(state)) {
    const t = terrainAt(state, u.x, u.y);
    if (t.hazard) {
      applyDamage(state, null, u, t.hazard, 'Ember vent');
      events.push({ uid: u.uid, amount: t.hazard });
    }
  }
  return events;
}
