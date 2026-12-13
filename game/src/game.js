// Emberfall Tactics: input, animation, enemy phase and UI wiring.
// Rules come from logic.js; this file owns the living game state.

import { COLS, ROWS, MISSIONS } from './data.js';
import {
  newGame, reachableTiles, pathTo, canAttack, damagePreview, applyDamage,
  planEnemy, checkWinner, heroesAlive, enemiesAlive, terrainAt, unitAt,
  manhattan, hasSight, startHeroTurn, endHeroTurnHazards, key,
} from './logic.js';
import { TILE, drawTile, drawUnit, drawHighlight } from './art.js';
import { sfx, startMusic, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

let state = null;
let hover = null;
let animating = false;
let undoSnapshot = null;
let volleyFirst = null;
const floaters = [];
const particles = [];
const projectiles = [];
const displayPos = new Map(); // uid -> {x, y} in tile coords, for tweens

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const selected = () => state.units.find((u) => u.uid === state.selected) || null;
const byUid = (uid) => state.units.find((u) => u.uid === uid);

function unlocked() {
  try { return Math.max(0, Math.min(2, Number(localStorage.getItem('emberfall-unlocked') || 0))); }
  catch { return 0; }
}
function setUnlocked(n) {
  try { localStorage.setItem('emberfall-unlocked', String(Math.max(unlocked(), n))); } catch { /* private mode */ }
}

function loadMission(index) {
  state = newGame(index, Number(params.get('seed') || 20261213));
  state.log.unshift(state.mission.intro);
  state.log.unshift(state.mission.name + ' — ' + state.mission.objective);
  undoSnapshot = null;
  volleyFirst = null;
  floaters.length = 0; particles.length = 0; projectiles.length = 0;
  displayPos.clear();
  for (const u of state.units) displayPos.set(u.uid, { x: u.x, y: u.y });
  const first = heroesAlive(state)[0];
  state.selected = first ? first.uid : null;
  $('overlay').classList.remove('show');
  renderTabs();
  refresh();
  showBanner(state.mission.name.toUpperCase());
}

function renderTabs() {
  const tabs = $('missionTabs');
  tabs.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const b = document.createElement('button');
    b.textContent = (i > unlocked() && !SHOT ? '🔒 ' : '') + m.name;
    b.className = i === state.missionIndex ? 'active' : '';
    b.disabled = i > unlocked() && !SHOT;
    b.onclick = () => { startMusic(); loadMission(i); };
    tabs.appendChild(b);
  });
}

function showBanner(text, ms = 1500) {
  const el = $('banner');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => el.classList.remove('show'), ms);
}

function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 0.6 + Math.random() * 2.2;
    particles.push({
      x: (x + 0.5) * TILE, y: (y + 0.5) * TILE,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1,
      life: 1, color, size: 2 + Math.random() * 3,
    });
  }
}

function floater(x, y, text, color = '#ffe9a8') {
  floaters.push({ x: (x + 0.5) * TILE, y: y * TILE + 6, text, color, life: 1 });
}

async function tweenUnit(unit, path) {
  for (const step of path.slice(1)) {
    const from = displayPos.get(unit.uid);
    const start = performance.now();
    const dur = 130;
    await new Promise((resolve) => {
      const frame = (now) => {
        const k = Math.min(1, (now - start) / dur);
        displayPos.set(unit.uid, {
          x: from.x + (step.x - from.x) * k,
          y: from.y + (step.y - from.y) * k,
        });
        if (k < 1) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
    unit.x = step.x; unit.y = step.y;
  }
  displayPos.set(unit.uid, { x: unit.x, y: unit.y });
}

async function strike(attacker, target, opts = {}) {
  const preview = damagePreview(state, attacker, target, opts);
  const amount = opts.amount ?? preview.total;
  if (manhattan(attacker, target) > 1) {
    sfx[attacker.kind === 'pyre' || attacker.kind === 'spitter' ? 'fire' : 'bow']();
    await new Promise((resolve) => {
      projectiles.push({
        x0: (attacker.x + 0.5) * TILE, y0: (attacker.y + 0.5) * TILE - 14,
        x1: (target.x + 0.5) * TILE, y1: (target.y + 0.5) * TILE - 14,
        t: 0, color: attacker.kind === 'pyre' || attacker.kind === 'spitter' ? '#ff9a3d' : '#fff3d6',
        done: resolve,
      });
    });
  } else {
    sfx.melee();
    const home = { x: attacker.x, y: attacker.y };
    displayPos.set(attacker.uid, {
      x: home.x + (target.x - home.x) * 0.38,
      y: home.y + (target.y - home.y) * 0.38,
    });
    await sleep(150);
    displayPos.set(attacker.uid, home);
  }
  const { died } = applyDamage(state, attacker, target, amount, opts.label);
  floater(target.x, target.y, '-' + amount, target.side === 'hero' ? '#ff9a8a' : '#ffe9a8');
  burst(target.x, target.y, target.side === 'hero' ? '#ff7a59' : '#ffb347', died ? 30 : 14);
  if (died) { sfx.death(); state.log.unshift(target.name + ' falls.'); }
  else sfx.hurt();
  refresh();
  await sleep(240);
  return died;
}

function afterAction(unit) {
  checkWinner(state);
  if (state.winner) return finishMission();
  if (unit && unit.ap <= 0) {
    const next = heroesAlive(state).find((u) => u.ap > 0);
    if (next) state.selected = next.uid;
  }
  refresh();
}

function finishMission() {
  const won = state.winner === 'hero';
  if (won) {
    setUnlocked(Math.min(2, state.missionIndex + 1));
    sfx.win();
    const alive = heroesAlive(state).length;
    const stars = alive === 4 && state.turn <= 6 ? 3 : alive >= 3 ? 2 : 1;
    $('overlayTitle').textContent = 'Victory!';
    $('overlayStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('overlayText').textContent =
      state.mission.name + ' cleared in ' + state.turn + ' turns. ' +
      alive + '/4 heroes standing · ' + state.stats.kills + ' enemies felled · ' +
      state.stats.dealt + ' damage dealt · ' + state.stats.healed + ' healed.';
    $('overlayBtn').textContent = state.missionIndex < 2 ? 'Next mission' : 'Play again';
    showBanner('VICTORY', 2200);
  } else {
    sfx.lose();
    $('overlayTitle').textContent = 'The squad falls';
    $('overlayStars').textContent = '';
    $('overlayText').textContent =
      'The ember takes another squad on turn ' + state.turn +
      '. Use cover, flank, and overwatch — then try again.';
    $('overlayBtn').textContent = 'Try again';
    showBanner('DEFEAT', 2200);
  }
  $('overlay').classList.add('show');
  renderTabs();
  refresh();
}

async function heroMove(unit, x, y) {
  const reach = reachableTiles(state, unit);
  if (!reach.has(key(x, y)) || (x === unit.x && y === unit.y)) return false;
  undoSnapshot = { uid: unit.uid, x: unit.x, y: unit.y, ap: unit.ap };
  animating = true;
  sfx.move();
  await tweenUnit(unit, pathTo(reach, x, y));
  unit.ap -= 1;
  state.log.unshift(unit.name + ' moves to ' + terrainAt(state, x, y).name.toLowerCase() + '.');
  animating = false;
  afterAction(unit);
  return true;
}

async function heroAttack(unit, target) {
  undoSnapshot = null;
  animating = true;
  unit.ap -= 1;
  await strike(unit, target);
  animating = false;
  afterAction(unit);
}

function abilityTargets(unit) {
  const ab = unit.ability;
  if (!ab || unit.cooldown > 0 || unit.ap < 1) return [];
  if (ab.id === 'shieldwall') return [{ x: unit.x, y: unit.y, self: true }];
  if (ab.id === 'mend') {
    return heroesAlive(state)
      .filter((u) => u.hp < u.maxHp && manhattan(unit, u) <= 4 && hasSight(state, unit, u))
      .map((u) => ({ x: u.x, y: u.y, uid: u.uid }));
  }
  if (ab.id === 'volley') {
    return enemiesAlive(state)
      .filter((e) => canAttack(state, unit, e) && e.uid !== volleyFirst)
      .map((e) => ({ x: e.x, y: e.y, uid: e.uid }));
  }
  if (ab.id === 'nova') {
    const tiles = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (manhattan(unit, { x, y }) <= 4 && manhattan(unit, { x, y }) >= 1 &&
          hasSight(state, unit, { x, y })) tiles.push({ x, y });
    }
    return tiles;
  }
  return [];
}

async function useAbility(unit, x, y) {
  const ab = unit.ability;
  const targetUnit = unitAt(state, x, y);
  if (ab.id === 'shieldwall') {
    unit.ap -= 1; unit.cooldown = ab.cooldown;
    for (const u of heroesAlive(state)) {
      if (manhattan(unit, u) <= 1) u.guard = Math.max(u.guard, 4);
    }
    sfx.guard();
    state.log.unshift('Bram raises Shield Wall: +4 cover for Bram and neighbours.');
    burst(unit.x, unit.y, '#a0dcff', 20);
    state.mode = 'move';
    afterAction(unit);
    return;
  }
  if (ab.id === 'mend' && targetUnit && targetUnit.side === 'hero') {
    unit.ap -= 1; unit.cooldown = ab.cooldown;
    const healed = Math.min(10, targetUnit.maxHp - targetUnit.hp);
    targetUnit.hp += healed;
    state.stats.healed += healed;
    sfx.heal();
    floater(targetUnit.x, targetUnit.y, '+' + healed, '#9fd08a');
    burst(targetUnit.x, targetUnit.y, '#9fd08a', 18);
    state.log.unshift('Tomas mends ' + targetUnit.name + ' for ' + healed + '.');
    state.mode = 'move';
    afterAction(unit);
    return;
  }
  if (ab.id === 'volley' && targetUnit && targetUnit.side === 'enemy') {
    if (!volleyFirst) {
      volleyFirst = targetUnit.uid;
      sfx.select();
      state.log.unshift('Split Volley: pick a second target.');
      refresh();
      return;
    }
    const first = byUid(volleyFirst);
    volleyFirst = null;
    unit.ap -= 1; unit.cooldown = ab.cooldown;
    state.mode = 'move';
    animating = true;
    if (first && first.hp > 0) await strike(unit, first, { base: 5, label: 'Sella (volley)' });
    if (targetUnit.hp > 0) await strike(unit, targetUnit, { base: 5, label: 'Sella (volley)' });
    animating = false;
    afterAction(unit);
    return;
  }
  if (ab.id === 'nova') {
    unit.ap -= 1; unit.cooldown = ab.cooldown;
    state.mode = 'move';
    animating = true;
    sfx.fire();
    burst(x, y, '#ff9a3d', 46);
    burst(x, y, '#ffe9a8', 24);
    const caught = enemiesAlive(state).filter(
      (e) => Math.abs(e.x - x) <= 1 && Math.abs(e.y - y) <= 1);
    state.log.unshift('Odile unleashes Ember Nova — ' + caught.length + ' caught in the blast.');
    for (const e of caught) {
      if (e.hp > 0) await strike(unit, e, { amount: 6, ignoreCover: true, label: 'Ember Nova' });
    }
    animating = false;
    afterAction(unit);
  }
}

async function clickTile(x, y) {
  if (animating || state.phase !== 'hero' || state.winner) return;
  startMusic();
  const clicked = unitAt(state, x, y);
  const unit = selected();
  if (state.mode === 'ability' && unit) {
    const ok = abilityTargets(unit).some((t) => t.x === x && t.y === y);
    if (ok) { await useAbility(unit, x, y); return; }
    state.mode = 'move'; volleyFirst = null; refresh(); return;
  }
  if (clicked && clicked.side === 'hero') {
    state.selected = clicked.uid;
    sfx.select();
    refresh();
    return;
  }
  if (!unit || unit.ap < 1) { sfx.deny(); return; }
  if (clicked && clicked.side === 'enemy') {
    if (canAttack(state, unit, clicked)) await heroAttack(unit, clicked);
    else {
      sfx.deny();
      $('forecast').innerHTML = '<b>Out of reach.</b> ' + unit.name + ' has range ' +
        unit.range + (terrainAt(state, unit.x, unit.y).high ? ' (+1 on high ground)' : '') +
        '; move closer or pick a target with a red frame.';
    }
    return;
  }
  const moved = await heroMove(unit, x, y);
  if (!moved) sfx.deny();
}

async function enemyPhase() {
  state.phase = 'enemy';
  showBanner('ENEMY TURN');
  sfx.enemyTurn();
  refresh();
  await sleep(650);
  for (const enemy of enemiesAlive(state)) {
    if (state.winner || enemy.hp <= 0) break;
    const plan = planEnemy(state, enemy);
    if (plan.path.length > 1) {
      animating = true;
      await tweenUnit(enemy, plan.path);
      animating = false;
      // Overwatch reaction fire after the move, before the attack.
      for (const hero of heroesAlive(state).filter((u) => u.overwatch)) {
        if (enemy.hp <= 0) break;
        if (canAttack(state, hero, enemy)) {
          hero.overwatch = false;
          state.log.unshift(hero.name + ' fires on overwatch!');
          animating = true;
          await strike(hero, enemy, { label: hero.name + ' (overwatch)' });
          animating = false;
          checkWinner(state);
        }
      }
    }
    if (enemy.hp > 0 && plan.targetUid && !state.winner) {
      const target = byUid(plan.targetUid);
      if (target && target.hp > 0 && canAttack(state, enemy, target)) {
        animating = true;
        await strike(enemy, target);
        animating = false;
      }
    }
    checkWinner(state);
    if (state.winner) break;
    await sleep(180);
  }
  for (const u of heroesAlive(state)) u.overwatch = false;
  if (state.winner) return finishMission();
  state.turn += 1;
  startHeroTurn(state);
  const first = heroesAlive(state).find((u) => u.ap > 0);
  if (first) state.selected = first.uid;
  showBanner('TURN ' + state.turn + ' — YOUR MOVE');
  sfx.turn();
  refresh();
}

async function endTurn() {
  if (animating || state.phase !== 'hero' || state.winner) return;
  startMusic();
  undoSnapshot = null;
  state.mode = 'move'; volleyFirst = null;
  const hazards = endHeroTurnHazards(state);
  for (const h of hazards) {
    const u = byUid(h.uid);
    if (u) { floater(u.x, u.y, '-' + h.amount + ' vent', '#ffb27a'); burst(u.x, u.y, '#ff9a3d', 18); }
  }
  checkWinner(state);
  if (state.winner) return finishMission();
  await enemyPhase();
}

// ---- rendering ----------------------------------------------------------

function draw(now) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state.map[y][x], x, y, now);
  }
  const unit = selected();
  if (state.phase === 'hero' && unit && unit.ap > 0 && !state.winner) {
    if (state.mode === 'ability') {
      for (const t of abilityTargets(unit)) drawHighlight(ctx, t.x, t.y, 'ability', now);
      if (unit.ability.id === 'nova' && hover) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = hover.x + dx, y = hover.y + dy;
          if (x >= 0 && y >= 0 && x < COLS && y < ROWS) drawHighlight(ctx, x, y, 'attack', now);
        }
      }
    } else {
      const reach = reachableTiles(state, unit);
      for (const k of reach.keys()) {
        const [x, y] = k.split(',').map(Number);
        if (!(x === unit.x && y === unit.y)) drawHighlight(ctx, x, y, 'move', now);
      }
      if (hover && reach.has(key(hover.x, hover.y))) {
        for (const step of pathTo(reach, hover.x, hover.y).slice(1)) {
          drawHighlight(ctx, step.x, step.y, 'path', now);
        }
      }
      for (const e of enemiesAlive(state)) {
        if (canAttack(state, unit, e)) drawHighlight(ctx, e.x, e.y, 'attack', now);
      }
    }
  }
  if (hover) drawHighlight(ctx, hover.x, hover.y, 'hover', now);
  const sorted = [...state.units].filter((u) => u.hp > 0)
    .sort((a, b) => displayPos.get(a.uid).y - displayPos.get(b.uid).y);
  for (const u of sorted) {
    const p = displayPos.get(u.uid);
    drawUnit(ctx, u, (p.x + 0.5) * TILE, (p.y + 0.5) * TILE, now,
      { selected: u.uid === state.selected && state.phase === 'hero' });
  }
  // Projectiles, particles, floaters.
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.t += 0.09;
    const x = p.x0 + (p.x1 - p.x0) * p.t;
    const y = p.y0 + (p.y1 - p.y0) * p.t - Math.sin(p.t * Math.PI) * 26;
    ctx.strokeStyle = p.color; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 10, y + 3); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = '#fff6e3';
    ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
    if (p.t >= 1) { projectiles.splice(i, 1); p.done(); }
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.028;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'center';
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 0.75; f.life -= 0.016;
    if (f.life <= 0) { floaters.splice(i, 1); continue; }
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(20,10,4,0.85)'; ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(draw);
}

// ---- side panel ---------------------------------------------------------

function refresh() {
  $('turnLabel').textContent = 'Turn ' + state.turn + ' · ' + state.mission.name;
  const phase = $('phaseLabel');
  phase.textContent = state.winner ? (state.winner === 'hero' ? 'Victory' : 'Defeat')
    : state.phase === 'hero' ? 'Your move' : 'Enemy turn';
  phase.className = state.phase === 'hero' ? 'phase-hero' : 'phase-enemy';
  $('objective').innerHTML = '<b>Objective:</b> ' + state.mission.objective +
    '<br>Heroes ' + heroesAlive(state).length + '/4 · Enemies ' + enemiesAlive(state).length + ' left';
  const unit = selected();
  const card = $('unitCard');
  if (unit) {
    const terrain = terrainAt(state, unit.x, unit.y);
    card.innerHTML =
      '<div class="name">' + unit.name + ' <span class="apPips">' +
      '●'.repeat(unit.ap) + '○'.repeat(Math.max(0, 2 - unit.ap)) + '</span></div>' +
      '<div class="role">' + unit.role + ' · ' + terrain.name +
      (terrain.cover ? ' (cover ' + terrain.cover + ')' : '') +
      (unit.guard ? ' · guard +' + unit.guard : '') +
      (unit.overwatch ? ' · on overwatch ◎' : '') + '</div>' +
      '<div class="stats">' +
      '<div><b>' + unit.hp + '/' + unit.maxHp + '</b><span>Health</span></div>' +
      '<div><b>' + unit.move + '</b><span>Move</span></div>' +
      '<div><b>' + unit.range + '</b><span>Range</span></div>' +
      '<div><b>' + unit.damage + '</b><span>Damage</span></div></div>' +
      '<div class="blurb">' + (unit.ability
        ? '<b>' + unit.ability.name + '</b> — ' + unit.ability.text +
          (unit.cooldown > 0 ? ' (ready in ' + unit.cooldown + ')' : '')
        : '') + '</div>';
    const ab = $('abilityBtn');
    ab.textContent = unit.ability
      ? '✦ ' + unit.ability.name + (unit.cooldown > 0 ? ' (' + unit.cooldown + ')' : '')
      : 'Ability';
    ab.disabled = state.phase !== 'hero' || unit.ap < 1 || unit.cooldown > 0 || !!state.winner;
    ab.className = state.mode === 'ability' ? 'active' : '';
    $('overwatchBtn').disabled = state.phase !== 'hero' || unit.ap < 1 || !!state.winner;
    $('waitBtn').disabled = state.phase !== 'hero' || unit.ap < 1 || !!state.winner;
  }
  $('undoBtn').disabled = !undoSnapshot || state.phase !== 'hero';
  $('endTurn').disabled = state.phase !== 'hero' || !!state.winner;
  $('log').innerHTML = state.log.slice(0, 7).map((l) => '<div>' + l + '</div>').join('');
}

function forecastFor(x, y) {
  const unit = selected();
  const target = unitAt(state, x, y);
  const terrain = terrainAt(state, x, y);
  if (state.mode === 'ability' && unit) {
    $('forecast').innerHTML = '<b>' + unit.ability.name + ':</b> ' + unit.ability.text +
      (volleyFirst ? ' First target locked — pick the second.' : '');
    return;
  }
  if (target && target.side === 'enemy' && unit) {
    if (canAttack(state, unit, target)) {
      const p = damagePreview(state, unit, target);
      const parts = [p.base + ' base'];
      if (p.flank) parts.push('+' + p.flank + ' flank');
      if (p.high) parts.push('+' + p.high + ' high ground');
      if (p.cover) parts.push('−' + p.cover + ' cover');
      $('forecast').innerHTML = '<b>' + unit.name + ' → ' + target.name + ': ' + p.total +
        ' damage</b> (' + parts.join(', ') + '). ' + target.name + ' has ' +
        target.hp + ' HP' + (p.total >= target.hp ? ' — a killing blow.' : '.');
    } else {
      $('forecast').innerHTML = '<b>' + target.name + '</b> (' + target.hp + '/' + target.maxHp +
        ' HP, range ' + target.range + ', damage ' + target.damage + ') on ' +
        terrain.name.toLowerCase() + '. Out of ' + unit.name + '&rsquo;s reach.';
    }
    return;
  }
  if (target && target.side === 'hero') {
    $('forecast').innerHTML = '<b>' + target.name + ' the ' + target.role + '</b> — ' +
      target.hp + '/' + target.maxHp + ' HP, ' + target.ap + ' AP, on ' +
      terrain.name.toLowerCase() + '. Click to select.';
    return;
  }
  const notes = {
    f: 'Forest: cover −3 against ranged attacks, costs 2 to enter.',
    '^': 'High ground: +1 ranged damage and range, cover 1, costs 2 to enter.',
    '#': 'Stone wall: impassable, blocks sight.',
    '~': 'River: impassable.',
    '*': 'Ember vent: burns for 3 if a hero ends the turn here.',
    B: 'Beacon: stand a hero here to win the mission.',
    '.': 'Ash plain: no cover. Heroes in the open get shot.',
  };
  $('forecast').innerHTML = '<b>' + terrain.name + '.</b> ' + (notes[state.map[y][x]] || '');
}

// ---- input --------------------------------------------------------------

function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / rect.width * COLS);
  const y = Math.floor((ev.clientY - rect.top) / rect.height * ROWS);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

canvas.addEventListener('mousemove', (ev) => {
  hover = tileFromEvent(ev);
  if (hover) forecastFor(hover.x, hover.y);
});
canvas.addEventListener('mouseleave', () => { hover = null; });
canvas.addEventListener('click', (ev) => {
  const t = tileFromEvent(ev);
  if (t) clickTile(t.x, t.y);
});

$('abilityBtn').onclick = () => {
  const unit = selected();
  if (!unit) return;
  startMusic();
  if (unit.ability.id === 'shieldwall') { useAbility(unit, unit.x, unit.y); return; }
  state.mode = state.mode === 'ability' ? 'move' : 'ability';
  volleyFirst = null;
  sfx.select();
  forecastFor(unit.x, unit.y);
  refresh();
};
$('overwatchBtn').onclick = () => {
  const unit = selected();
  if (!unit || unit.ap < 1 || state.phase !== 'hero') return;
  startMusic();
  unit.ap -= 1;
  unit.overwatch = true;
  undoSnapshot = null;
  sfx.guard();
  state.log.unshift(unit.name + ' goes on overwatch ◎.');
  afterAction(unit);
};
$('waitBtn').onclick = () => {
  const unit = selected();
  if (!unit) return;
  unit.ap = 0;
  afterAction(unit);
};
$('undoBtn').onclick = () => {
  if (!undoSnapshot) return;
  const unit = byUid(undoSnapshot.uid);
  unit.x = undoSnapshot.x; unit.y = undoSnapshot.y; unit.ap = undoSnapshot.ap;
  displayPos.set(unit.uid, { x: unit.x, y: unit.y });
  state.selected = unit.uid;
  undoSnapshot = null;
  sfx.select();
  refresh();
};
$('endTurn').onclick = () => endTurn();
$('soundBtn').onclick = () => {
  startMusic();
  $('soundBtn').textContent = 'Sound: ' + (toggleMute() ? 'off' : 'on');
};
$('overlayBtn').onclick = () => {
  const next = state.winner === 'hero' && state.missionIndex < 2
    ? state.missionIndex + 1 : state.missionIndex;
  loadMission(next);
};
$('overlayRetry').onclick = () => loadMission(state.missionIndex);

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Tab') {
    ev.preventDefault();
    const ready = heroesAlive(state).filter((u) => u.ap > 0);
    if (!ready.length) return;
    const i = ready.findIndex((u) => u.uid === state.selected);
    state.selected = ready[(i + 1) % ready.length].uid;
    state.mode = 'move'; volleyFirst = null;
    sfx.select(); refresh();
  } else if (ev.key === '1') $('abilityBtn').click();
  else if (ev.key === '2') $('overwatchBtn').click();
  else if (ev.key.toLowerCase() === 'e' || ev.key === 'Enter') endTurn();
  else if (ev.key.toLowerCase() === 'm') $('soundBtn').click();
  else if (ev.key === 'Escape') { state.mode = 'move'; volleyFirst = null; refresh(); }
});

// ---- screenshot staging (deterministic mid-battle scenes) ---------------

function place(uid, x, y, hp) {
  const u = byUid(uid);
  u.x = x; u.y = y;
  if (hp !== undefined) u.hp = hp;
  displayPos.set(uid, { x, y });
}

function stageShot(name) {
  if (name === 'cover') {
    loadMission(0);
    state.turn = 3;
    place('h0', 6, 4, 24); place('h1', 2, 2, 20); place('h2', 2, 6, 18); place('h3', 3, 6, 19);
    place('e0', 6, 3, 9); place('e1', 8, 5, 15); place('e2', 9, 1, 12);
    place('e3', 9, 6, 7); place('e4', 7, 5, 11);
    byUid('h0').guard = 4;
    state.selected = 'h1';
    hover = { x: 6, y: 3 };
    state.log = [
      'Sella → Ash Husk: 7 damage. Red frame = in range.',
      'Bram raises Shield Wall: +4 cover for Bram and neighbours.',
      'Odile hits Cinder Spitter for 8 (5/13).',
      '— Turn 3: your move —',
      'Ash Husk hits Bram for 2 (24/30). Cover works.',
    ];
    forecastFor(6, 3);
  } else if (name === 'nova') {
    loadMission(2);
    state.turn = 4;
    place('h0', 5, 5, 21); place('h1', 3, 3, 15); place('h2', 4, 3, 18); place('h3', 4, 6, 22);
    place('e0', 8, 3, 26); place('e1', 7, 2, 10); place('e2', 8, 5, 15);
    place('e3', 10, 2, 12); place('e4', 9, 5, 13); place('e5', 10, 6, 6);
    state.selected = 'h2';
    state.mode = 'ability';
    hover = { x: 8, y: 3 };
    state.log = [
      'Ember Nova targeting: 3x3 blast, 6 damage, ignores cover.',
      'Smoke Wraith hits Sella for 5 (15/20).',
      '— Turn 4: your move —',
      'Ember vent burns Ash Husk for 3.',
    ];
    forecastFor(8, 3);
  } else if (name === 'beacon') {
    loadMission(1);
    state.turn = 5;
    place('h0', 7, 4, 18); place('h1', 6, 2, 20); place('h2', 5, 5, 13); place('h3', 6, 5, 22);
    place('e0', 8, 3, 8); place('e1', 8, 5, 13); place('e2', 9, 2, 12);
    place('e3', 6, 1, 15); place('e4', 10, 4, 9); place('e5', 4, 1, 13);
    byUid('h1').overwatch = true;
    state.selected = 'h0';
    hover = { x: 10, y: 0 };
    state.log = [
      'The beacon is two sprints away. Bram has 2 AP.',
      'Sella goes on overwatch ◎.',
      'Cinder Spitter hits Odile for 5 (13/18).',
      '— Turn 5: your move —',
    ];
    $('forecast').innerHTML = '<b>Beacon.</b> Stand a hero here to win the mission. ' +
      'Bram is selected: green tiles show his move, red frames his attacks.';
  } else if (name === 'victory') {
    loadMission(0);
    state.turn = 6;
    place('h0', 7, 4, 17); place('h1', 6, 2, 20); place('h2', 5, 6, 11); place('h3', 6, 6, 22);
    for (const e of enemiesAlive(state)) e.hp = 0;
    state.stats = { dealt: 74, taken: 31, kills: 5, healed: 10 };
    state.winner = 'hero';
    state.log = [
      'Sella hits Cinder Spitter for 7 — down!',
      'Tomas mends Odile for 10.',
      'Bram hits Ash Husk for 11 — down! (flank +2)',
      '— Turn 6: your move —',
    ];
    finishMission();
  }
  $('banner').classList.remove('show');
  refresh();
}

// Boot.
if (SHOT) stageShot(SHOT);
else loadMission(0);
requestAnimationFrame(draw);

// Small handle for automated play-tests.
window.__ember = {
  get state() { return state; },
  clickTile, endTurn, loadMission,
  select: (uid) => { state.selected = uid; refresh(); },
  isAnimating: () => animating,
};
