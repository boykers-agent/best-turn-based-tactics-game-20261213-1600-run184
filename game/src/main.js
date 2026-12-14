// LUMEN DEEP — abyssal turn-based tactics.
// Five lamp-lit divers descend a bioluminescent trench against the abyssal
// brood. Initiative interleaves every unit by speed; light, currents, vents
// and coral decide fights as much as harpoons do. Three missions (rout /
// hold the relay / slay the Broodmother), star ratings, diver levels,
// forecast combat with counters, a scoring AI, and a headless bot mode
// (?bot=N) that plays AI-vs-AI for balance testing. ?seed= fixes the RNG;
// ?shot=battle|relay|boss|victory|help stages screenshot presets.
import { W, H, TERRAIN, DIVERS, ABYSSAL, MISSIONS } from './data.js';
import { drawDiver, drawAbyssal, drawPortrait } from './sprites.js';
import { sfx, setMuted, isMuted } from './audio.js';

const TILE = 64, BW = W * TILE, BH = H * TILE;
const $ = id => document.getElementById(id);
const canvas = $('board'), ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;
const inBoard = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hash2(x, y) { let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }

const G = {
  mission: 0, units: [], order: [], turn: 0, round: 1, active: null,
  mode: 'move', moved: false, acted: false, undo: null, busy: false, over: false,
  hover: null, cursor: { x: 1, y: 4 }, inspect: null, reach: new Map(),
  particles: [], floaters: [], shots: [], shake: 0, hold: 0,
  levels: [1, 1, 1, 1, 1], unlocked: 1, stars: [0, 0, 0],
  seed: Number(params.get('seed')) || 7, rng: mulberry32(7), instant: false,
  logLines: [], started: false,
};
try { const s = JSON.parse(localStorage.getItem('lumen-deep') || 'null');
  if (s) { G.levels = s.levels; G.unlocked = s.unlocked; G.stars = s.stars; } } catch { /* private mode */ }
function save() { try { localStorage.setItem('lumen-deep',
  JSON.stringify({ levels: G.levels, unlocked: G.unlocked, stars: G.stars })); } catch { /* ignore */ } }

const mission = () => MISSIONS[G.mission];
const terrainAt = (x, y) => TERRAIN[mission().map[y][x]];
const unitAt = (x, y) => G.units.find(u => u.alive && u.x === x && u.y === y);
const divers = () => G.units.filter(u => u.alive && u.side === 'diver');
const foes = () => G.units.filter(u => u.alive && u.side === 'foe');
const ri = (a, b) => a + Math.floor(G.rng() * (b - a + 1));

function makeUnit(side, def, x, y, level = 1) {
  const bonus = side === 'diver' ? level - 1 : 0;
  return { ...def, side, kind: def.kind || def.id, x, y, px: x * TILE + 32, py: y * TILE + 32,
    maxhp: def.hp + bonus * 5, hp: def.hp + bonus * 5, atk: def.atk + bonus,
    level, alive: true, cd: 0, stun: 0, mark: 0, surge: 0, age: 0,
    face: side === 'diver' ? 1 : -1, seed: G.rng(), done: false, flash: 0 };
}

function setupMission(idx, seed = G.seed) {
  G.mission = idx; G.rng = mulberry32(seed * 1000 + idx * 77 + 13);
  G.units = []; G.round = 1; G.turn = 0; G.over = false; G.hold = 0;
  G.particles = []; G.floaters = []; G.shots = []; G.inspect = null; G.hover = null;
  const m = mission();
  m.divers.forEach(([x, y], i) => G.units.push(makeUnit('diver', DIVERS[i], x, y, G.levels[i])));
  m.foes.forEach(([kind, x, y]) => G.units.push(makeUnit('foe', { ...ABYSSAL[kind], kind }, x, y)));
  rollOrder();
  G.logLines = [];
  log(`— ${m.name}: ${m.objective}.`);
  updateMissionButtons(); updateObjective();
}
function rollOrder() {
  G.order = G.units.filter(u => u.alive)
    .map(u => ({ u, k: u.speed + G.rng() * 2.5 }))
    .sort((a, b) => b.k - a.k).map(o => o.u);
  G.order.forEach(u => u.done = false);
  G.turn = 0;
}

// ---------- light & dark ----------
function litSet() {
  const lit = new Set();
  const add = (x, y, r) => { for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++)
    if (Math.abs(dx) + Math.abs(dy) <= r && inBoard(x + dx, y + dy)) lit.add(key(x + dx, y + dy)); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = terrainAt(x, y); if (t.light) add(x, y, t.light);
  }
  for (const u of G.units) if (u.alive) {
    if (u.side === 'diver') add(u.x, u.y, 2);
    if (u.kind === 'mother') add(u.x, u.y, 2);       // her lure is a false lamp
    if (u.kind === 'siren') add(u.x, u.y, 1);
  }
  return lit;
}
const isDark = (x, y, lit) => terrainAt(x, y).dark && !lit.has(key(x, y));

// ---------- movement ----------
function reachable(u) {
  const best = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, path: [] }]]);
  const frontier = [{ x: u.x, y: u.y, cost: 0, path: [] }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const t = terrainAt(x, y); if (t.block) continue;
      const occ = unitAt(x, y);
      if (occ && occ.side !== u.side) continue;              // cannot pass foes
      const cost = cur.cost + t.cost;
      if (cost > u.move) continue;
      const prev = best.get(key(x, y));
      if (prev && prev.cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(key(x, y), node); frontier.push(node);
    }
  }
  for (const [k, n] of best) { const occ = unitAt(n.x, n.y);
    if (occ && occ !== u) best.delete(k); }                  // cannot end occupied
  return best;
}
function threatTiles(u) {
  const out = new Set();
  for (const n of reachable(u).values())
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
      const d = Math.abs(x - n.x) + Math.abs(y - n.y);
      if (d >= u.range[0] && d <= u.range[1]) out.add(key(x, y));
    }
  return out;
}

// ---------- combat math ----------
function forecast(att, def, opts = {}) {
  const lit = litSet(), t = terrainAt(def.x, def.y);
  const d = dist(att, def);
  let hit = 92 + (t.hit || 0);
  if (def.mark > 0) hit += 25;
  if (d > 1 && isDark(def.x, def.y, lit)) hit -= 20;         // shooting into the dark
  if (d >= 4) hit -= 6;                                       // extreme range
  if (att.stun) hit -= 0;
  hit = clamp(hit, 35, 99);
  let crit = att.crit;
  if (att.kind === 'lurker' && isDark(att.x, att.y, lit)) crit += 20;
  if (def.mark > 0) crit += 10;
  const defEff = opts.pierce ? 0 : def.def + (t.def || 0);
  const base = Math.max(1, att.atk + (opts.bonus || 0) + (att.surge || 0) - defEff);
  const counter = !opts.noCounter && def.alive && def.atk > 0 &&
    d >= def.range[0] && d <= def.range[1] && !def.stun;
  let cDmg = 0, cHit = 0;
  if (counter) {
    const ta = terrainAt(att.x, att.y);
    cHit = clamp(92 + (ta.hit || 0) + (att.mark > 0 ? 25 : 0), 35, 99);
    cDmg = Math.max(1, def.atk - att.def - (ta.def || 0));
  }
  return { hit, crit, dmgMin: Math.max(1, base - 2), dmgMax: base + 2, base,
    counter, cDmgMin: Math.max(1, cDmg - 2), cDmgMax: cDmg + 2, cHit,
    dark: d > 1 && isDark(def.x, def.y, lit), terrain: t.name };
}
function targetsFrom(u, x = u.x, y = u.y, range = u.range, side = null) {
  return G.units.filter(v => v.alive && v !== u &&
    (side ? v.side === side : v.side !== u.side) &&
    Math.abs(v.x - x) + Math.abs(v.y - y) >= range[0] &&
    Math.abs(v.x - x) + Math.abs(v.y - y) <= range[1]);
}

// ---------- effects & damage ----------
function burst(x, y, color, n = 14, speed = 2.4) {
  if (G.instant) return;
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = (0.4 + Math.random()) * speed;
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.7,
      life: 26 + Math.random() * 22, color, r: 1.6 + Math.random() * 2.6 }); }
}
function floater(u, text, color = '#fff') {
  if (!G.instant) G.floaters.push({ x: u.px, y: u.py - 34, text, color, life: 52 });
}
function log(msg) {
  G.logLines.unshift(msg); G.logLines = G.logLines.slice(0, 30);
  if (!G.instant) $('log').innerHTML = G.logLines.slice(0, 7).map(l => `<div>${l}</div>`).join('');
}
let toastTimer = 0;
function toast(msg, ms = 3400) {
  if (G.instant) return;
  const el = $('toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function hurt(u, dmg, src) {
  u.hp -= dmg; u.flash = 8;
  burst(u.px, u.py, u.side === 'diver' ? '#ffd76b' : '#8cffc8', 12);
  floater(u, '-' + dmg, '#ffdf8a');
  if (u.hp <= 0 && u.alive) {
    u.alive = false; u.hp = 0;
    burst(u.px, u.py, '#ffffff', 30, 3.4);
    floater(u, u.kind === 'egg' ? 'BROKEN' : 'DOWN', '#ff9d9d');
    log(u.kind === 'egg' ? `💥 A brood egg cracks open, empty.` :
      `${u.side === 'diver' ? '🫧' : '☠'} ${u.name} is ${u.side === 'diver' ? 'dragged into the dark' : 'slain'}${src ? ' by ' + src.name : ''}.`);
    if (!G.instant) sfx.die();
  }
}
function healUnit(u, amt, src) {
  const real = Math.min(amt, u.maxhp - u.hp);
  u.hp += real; floater(u, '+' + real, '#a7f3a1');
  burst(u.px, u.py - 8, '#a7f3a1', 12, 1.4);
  if (real > 0) log(`✚ ${src ? src.name + ' repairs ' : ''}${u.name} for ${real} HP.`);
  return real;
}

async function slide(u, path) {
  if (G.instant || !path.length) { const last = path[path.length - 1];
    if (last) { u.x = last.x; u.y = last.y; u.px = u.x * TILE + 32; u.py = u.y * TILE + 32; } return; }
  sfx.move();
  for (const step of path) {
    u.face = step.x > u.x ? 1 : step.x < u.x ? -1 : u.face;
    const sx = u.px, sy = u.py, tx = step.x * TILE + 32, ty = step.y * TILE + 32;
    for (let i = 1; i <= 7; i++) { u.px = sx + (tx - sx) * i / 7; u.py = sy + (ty - sy) * i / 7; await sleep(16); }
    u.x = step.x; u.y = step.y;
    burst(u.px, u.py + 16, 'rgba(160,220,240,0.8)', 3, 0.8);
  }
}
async function projectile(att, def, color) {
  if (G.instant) return;
  G.shots.push({ x1: att.px, y1: att.py - 10, x2: def.px, y2: def.py - 6, t: 0, color });
  sfx.shoot(); await sleep(190);
}

// One attack roll. opts: {bonus, pierce, noCounter, splash, label}
async function attack(att, def, opts = {}) {
  if (!att.alive || !def.alive) return;
  att.face = def.x > att.x ? 1 : def.x < att.x ? -1 : att.face;
  const f = forecast(att, def, opts);
  const ranged = dist(att, def) > 1;
  if (ranged) await projectile(att, def, att.side === 'diver' ? '#7ee8fa' : '#b8ff5e');
  else if (!G.instant) { att.lunge = 7; sfx.shoot(); await sleep(110); }
  const roll = G.rng() * 100;
  if (roll > f.hit) {
    floater(def, 'MISS', '#bfe9f7'); log(`💨 ${att.name} misses ${def.name} (${f.hit}% to hit).`);
    if (!G.instant) sfx.miss();
  } else {
    const crit = G.rng() * 100 < f.crit;
    let dmg = Math.max(1, f.base + ri(-2, 2));
    if (crit) dmg = Math.round(dmg * 1.6);
    if (!G.instant) { crit ? sfx.crit() : sfx.hit(); G.shake = crit ? 6 : 3; }
    log(`${crit ? '💥 CRIT! ' : '⚔ '}${att.name} hits ${def.name} for ${dmg}${opts.label ? ' (' + opts.label + ')' : ''}.`);
    hurt(def, dmg, att);
    if (opts.splash && def.alive !== undefined) {
      for (const v of G.units.filter(v => v.alive && v.side === def.side && v !== def && dist(v, def) === 1)) {
        log(`🧪 Acid splashes ${v.name} for 4.`); hurt(v, 4, att);
      }
    }
    if (att.kind === 'siren' && def.alive) {           // song-pull
      const dx = Math.sign(att.x - def.x), dy = Math.sign(att.y - def.y);
      const nx = def.x + (Math.abs(att.x - def.x) >= Math.abs(att.y - def.y) ? dx : 0);
      const ny = def.y + (Math.abs(att.x - def.x) >= Math.abs(att.y - def.y) ? 0 : dy);
      if (inBoard(nx, ny) && !unitAt(nx, ny) && !terrainAt(nx, ny).block) {
        def.x = nx; def.y = ny; def.px = nx * TILE + 32; def.py = ny * TILE + 32;
        log(`🎵 The siren's song drags ${def.name} closer.`); floater(def, 'PULLED', '#ffb7ec');
      }
    }
  }
  att.surge = 0;
  if (!G.instant) await sleep(260);
  if (f.counter && def.alive && att.alive && !checkEnd()) {
    def.face = att.x > def.x ? 1 : -1;
    if (dist(att, def) > 1) await projectile(def, att, '#ffb454');
    if (G.rng() * 100 <= f.cHit) {
      const dmg = Math.max(1, (f.cDmgMin + f.cDmgMax) / 2 + ri(-2, 2));
      log(`↩ ${def.name} counterattacks ${att.name} for ${Math.round(dmg)}.`);
      if (!G.instant) sfx.hit();
      hurt(att, Math.round(dmg), def);
    } else { floater(att, 'MISS', '#bfe9f7'); log(`↩ ${def.name}'s counter misses.`); }
    if (!G.instant) await sleep(240);
  }
}

// ---------- abilities ----------
function abilityReady(u) { return u.cd <= 0; }
function abilityTargets(u) {
  if (u.id === 'ren') return targetsFrom(u, u.x, u.y, [2, 4]);
  if (u.id === 'ilya') return G.units.filter(v => v.alive && v.side === 'diver' && dist(u, v) <= 3);
  return [];
}
async function useAbility(u, target = null) {
  u.cd = u.ability ? u.ability.cd : 3;
  if (u.id === 'kaia') {
    if (!G.instant) { sfx.slam(); G.shake = 7; }
    burst(u.px, u.py, '#ffb454', 26, 3.2);
    log(`⚓ Kaia slams the anchor — the trench floor rings.`);
    for (const v of targetsFrom(u, u.x, u.y, [1, 1])) {
      hurt(v, 9, u); if (v.alive) { v.stun = 1; floater(v, 'STUNNED', '#ffe66d'); }
    }
    if (!G.instant) await sleep(380);
  } else if (u.id === 'ren' && target) {
    log(`🎯 Ren's piercing rail ignores ${target.name}'s armour.`);
    await attack(u, target, { bonus: 5, pierce: true, noCounter: true, label: 'Piercing Rail' });
  } else if (u.id === 'ilya' && target) {
    if (!G.instant) sfx.heal();
    target.stun = 0; target.mark = 0;
    healUnit(target, 15, u);
    if (!G.instant) await sleep(320);
  } else if (u.id === 'sana') {
    if (!G.instant) sfx.sonar();
    if (!G.instant) G.particles.push({ ring: true, x: u.px, y: u.py, r: 8, life: 30, color: '#e3a7ff' });
    const hit = foes().filter(v => dist(u, v) <= 3);
    log(`📡 Sana's sonar pulse marks ${hit.length} foe${hit.length === 1 ? '' : 's'}.`);
    for (const v of hit) { v.mark = 2; hurt(v, 5, u); floater(v, 'MARKED', '#e3a7ff'); }
    if (!G.instant) await sleep(380);
  } else if (u.id === 'milo') {
    u.surge = 6; G.moved = false;                       // move again
    log(`🌊 Milo rides the riptide — moving again, next strike +6.`);
    floater(u, 'RIPTIDE +6', '#ffe66d');
    burst(u.px, u.py, '#ffe66d', 16, 2);
    if (!G.instant) { sfx.move(); await sleep(240); }
  }
}

// ---------- AI: score every reachable tile, then act ----------
// Expected damage, kills, healer/diver focus, terrain cover, light,
// exposure to return fire, and mission pull (relay / boss / eggs).
function exposure(u, x, y) {
  let threat = 0;
  for (const v of G.units) {
    if (!v.alive || v.side === u.side || v.atk === 0) continue;
    const d = Math.abs(v.x - x) + Math.abs(v.y - y);
    if (d <= v.move + v.range[1]) threat += Math.max(1, v.atk - u.def) * (d <= v.range[1] ? 1 : 0.55);
  }
  return threat;
}
function aiPlan(u) {
  const lit = litSet();
  const reach = reachable(u);
  const foesAlive = G.units.filter(v => v.alive && v.side !== u.side);
  let best = null;
  const consider = (score, plan) => { if (!best || score > best.score) best = { score, ...plan }; };

  for (const node of reach.values()) {
    const t = terrainAt(node.x, node.y);
    let base = (t.def || 0) * 2.2 + (t.heal && u.hp < u.maxhp ? 6 : 0)
      + (lit.has(key(node.x, node.y)) ? 1.2 : (u.kind === 'lurker' ? 3 : -1))
      - exposure(u, node.x, node.y) * (u.hp < u.maxhp * 0.35 ? 0.85 : 0.42)
      - node.cost * 0.15;
    if (mission().hold && u.side === 'diver' && t.relay) base += 26;
    if (mission().hold && u.side === 'foe') {
      const relay = findRelay();
      if (relay) base -= (Math.abs(node.x - relay.x) + Math.abs(node.y - relay.y)) * 1.1;
    }
    // approach pull so nobody idles out of range
    const nearest = Math.min(...foesAlive.map(v => Math.abs(v.x - node.x) + Math.abs(v.y - node.y)), 99);
    base -= nearest * 1.35;
    consider(base, { node, action: 'wait' });

    // plain attacks from this tile
    for (const v of targetsFrom(u, node.x, node.y)) {
      const save = { x: u.x, y: u.y }; u.x = node.x; u.y = node.y;
      const f = forecast(u, v);
      u.x = save.x; u.y = save.y;
      let s = base + f.base * f.hit / 100 * 2.1 + f.crit * 0.06;
      if (f.dmgMax >= v.hp) s += 30 + v.atk;                       // secure the kill
      if (v.id === 'ilya' || v.id === 'sana') s += 7;               // snipe support
      if (v.kind === 'egg') s += 16;                                // break eggs early
      if (v.kind === 'mother') s += 9;
      if (v.mark > 0) s += 4;
      if (f.counter) s -= Math.max(1, f.cDmgMax) * f.cHit / 100 * 0.8;
      if (u.kind === 'spitter') s += G.units.filter(w => w.alive && w.side === v.side && w !== v && dist(w, v) === 1).length * 5;
      consider(s, { node, action: 'attack', target: v });
    }
    // abilities from this tile
    if (abilityReady(u) && u.side === 'diver') {
      const save = { x: u.x, y: u.y }; u.x = node.x; u.y = node.y;
      if (u.id === 'kaia') {
        const adj = targetsFrom(u, node.x, node.y, [1, 1]);
        if (adj.length) consider(base + adj.length * 17 + (adj.length > 1 ? 12 : 0),
          { node, action: 'ability' });
      } else if (u.id === 'ren') {
        for (const v of targetsFrom(u, node.x, node.y, [2, 4])) {
          const f = forecast(u, v, { bonus: 5, pierce: true, noCounter: true });
          let s = base + f.base * f.hit / 100 * 2.1 + (v.def >= 4 ? 10 : 0);
          if (f.dmgMax >= v.hp) s += 32;
          consider(s, { node, action: 'ability', target: v });
        }
      } else if (u.id === 'sana') {
        const near = foesAlive.filter(v => Math.abs(v.x - node.x) + Math.abs(v.y - node.y) <= 3);
        if (near.length >= 2) consider(base + near.length * 13, { node, action: 'ability' });
      } else if (u.id === 'ilya') {
        for (const v of G.units.filter(w => w.alive && w.side === 'diver' &&
            Math.abs(w.x - node.x) + Math.abs(w.y - node.y) <= 3 && w.hp < w.maxhp - 6)) {
          consider(base + (v.maxhp - v.hp) * 1.7 + (v.hp < v.maxhp * 0.4 ? 14 : 0),
            { node, action: 'ability', target: v });
        }
      }
      u.x = save.x; u.y = save.y;
    }
  }
  return best;
}
function findRelay() {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (terrainAt(x, y).relay) return { x, y };
  return null;
}
async function aiTakeTurn(u) {
  if (u.kind === 'egg' || u.move === 0) return;
  let plan = aiPlan(u);
  if (!plan) return;
  if (plan.node.path.length) await slide(u, plan.node.path);
  if (checkEnd()) return;
  if (plan.action === 'attack' && plan.target.alive) {
    await attack(u, plan.target, { splash: u.kind === 'spitter' });
  } else if (plan.action === 'ability') {
    await useAbility(u, plan.target || null);
    if (u.id === 'milo' && !checkEnd()) { /* handled below */ }
  } else if (u.id === 'milo' && abilityReady(u) && !targetsFrom(u).length) {
    await useAbility(u);                                        // riptide, then re-plan
    plan = aiPlan(u);
    if (plan && plan.node.path.length) await slide(u, plan.node.path);
    if (plan && plan.action === 'attack' && plan.target.alive) await attack(u, plan.target);
  }
}

// ---------- turn flow ----------
function checkEnd() {
  if (G.over) return true;
  const m = mission();
  let win = false, lose = false;
  if (!divers().length) lose = true;
  else if (m.boss) win = !foes().some(u => u.kind === 'mother');
  else if (!foes().length) win = true;
  else if (m.hold && G.hold >= m.hold) win = true;
  if (!win && !lose) return false;
  G.over = true;
  if (!G.instant) showEnd(win);
  G.result = win ? 'win' : 'lose';
  return true;
}
async function startActivation() {
  if (checkEnd()) return;
  while (G.turn < G.order.length && !G.order[G.turn].alive) G.turn++;
  if (G.turn >= G.order.length) return endRound();
  const u = G.order[G.turn];
  G.active = u; G.moved = false; G.acted = false; G.undo = null; G.mode = 'move';
  G.cursor = { x: u.x, y: u.y };
  if (u.cd > 0) u.cd--;
  const t = terrainAt(u.x, u.y);
  if (t.heal && u.hp < u.maxhp) { healUnit(u, t.heal, null); log(`♨ ${u.name} rests in the vent's warmth.`); }
  refreshUI();
  if (u.stun > 0) {
    u.stun = 0; log(`💫 ${u.name} is stunned and loses the activation.`);
    floater(u, 'STUNNED', '#ffe66d');
    if (!G.instant) await sleep(650);
    return finishActivation();
  }
  if (u.side === 'foe') {
    G.busy = true; refreshUI();
    if (!G.instant) await sleep(340);
    await aiTakeTurn(u);
    G.busy = false;
    return finishActivation();
  }
  G.reach = reachable(u);
  refreshUI();
}
async function finishActivation() {
  const u = G.active;
  if (u && u.alive) {
    const t = terrainAt(u.x, u.y);
    if (t.current && !G.over) {                                 // the trench pushes back
      const nx = u.x + t.current[0], ny = u.y + t.current[1];
      if (inBoard(nx, ny) && !unitAt(nx, ny) && !terrainAt(nx, ny).block) {
        log(`🌀 The current carries ${u.name} ${t.current[0] > 0 ? 'east' : t.current[0] < 0 ? 'west' : 'north'}.`);
        await slide(u, [{ x: nx, y: ny }]);
      }
    }
    u.done = true;
  }
  G.turn++;
  if (checkEnd()) { refreshUI(); return; }
  if (G.turn >= G.order.length) return endRound();
  return startActivation();
}
async function endRound() {
  const m = mission();
  if (m.hold) {
    const relay = findRelay();
    const holder = relay && unitAt(relay.x, relay.y);
    if (holder && holder.side === 'diver') {
      G.hold++;
      log(`📶 Relay held by ${holder.name} — ${G.hold}/${m.hold} rounds.`);
      toast(`📶 Relay held ${G.hold}/${m.hold} — keep a diver on the beacon!`);
      if (!G.instant) sfx.sonar();
    } else if (G.hold > 0) log(`📶 The relay falls silent (${G.hold}/${m.hold} banked).`);
    updateObjective();
  }
  for (const u of G.units) { if (u.mark > 0) u.mark--; }
  // eggs hatch
  for (const egg of G.units.filter(u => u.alive && u.kind === 'egg')) {
    egg.age++;
    if (egg.age >= 3) {
      egg.alive = false;
      const baby = makeUnit('foe', { ...ABYSSAL.gnasher, kind: 'gnasher' }, egg.x, egg.y);
      baby.name = 'Hatchling'; G.units.push(baby);
      log(`🐣 A brood egg hatches — a hatchling gnasher joins the fight!`);
      burst(baby.px, baby.py, '#8cffc8', 24, 2.6);
      if (!G.instant) sfx.hatch();
    }
  }
  G.round++;
  if (checkEnd()) { refreshUI(); return; }
  rollOrder();
  log(`— Round ${G.round}. The lamps hold.`);
  return startActivation();
}

// ---------- board rendering ----------
function drawTerrain(c, x, y, t, time) {
  const px = x * TILE, py = y * TILE, h1 = hash2(x, y), h2 = hash2(y + 40, x + 9);
  const depth = 0.55 + (y / H) * 0.45;
  const g = c.createLinearGradient(px, py, px, py + TILE);
  if (t.dark) { g.addColorStop(0, '#04101d'); g.addColorStop(1, '#020a13'); }
  else {
    g.addColorStop(0, `rgb(${10 + h1 * 8},${52 + h2 * 14},${72 + h1 * 16})`);
    g.addColorStop(1, `rgb(${6 + h2 * 6},${38 * depth + 12},${56 * depth + 14})`);
  }
  c.fillStyle = g; c.fillRect(px, py, TILE, TILE);
  // silt ripples + speckles
  c.strokeStyle = 'rgba(150,210,225,0.10)'; c.lineWidth = 1.4;
  for (let i = 0; i < 2; i++) { c.beginPath();
    const ry = py + 14 + i * 26 + h1 * 8;
    c.moveTo(px + 4, ry); c.quadraticCurveTo(px + 32, ry - 5 + h2 * 8, px + 60, ry); c.stroke(); }
  for (let i = 0; i < 5; i++) {
    c.fillStyle = `rgba(190,235,245,${0.10 + hash2(x * 7 + i, y * 3) * 0.16})`;
    c.beginPath(); c.arc(px + hash2(x + i * 13, y) * 60 + 2, py + hash2(x, y + i * 17) * 60 + 2, 1.3, 0, 7); c.fill();
  }
  const ch = mission().map[y][x];
  if (ch === 'c') {                                               // glow coral
    const cols = ['#ff8fb3', '#ffb454', '#e3a7ff'];
    for (let i = 0; i < 5; i++) {
      const bx = px + 12 + hash2(x + i * 3, y) * 40, by = py + 52 - hash2(x, y + i * 5) * 10;
      const hh = 16 + hash2(x * 2 + i, y * 3) * 22, sway = Math.sin(time * 1.6 + i + x) * 2;
      c.strokeStyle = cols[i % 3]; c.lineWidth = 3.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + sway, by - hh * 0.6, bx + sway * 1.6, by - hh); c.stroke();
      c.beginPath(); c.moveTo(bx, by - hh * 0.45); c.lineTo(bx + 8, by - hh * 0.75); c.stroke();
      c.fillStyle = '#fff0f6'; c.beginPath(); c.arc(bx + sway * 1.6, by - hh, 2.6, 0, 7); c.fill();
    }
    const rg = c.createRadialGradient(px + 32, py + 34, 2, px + 32, py + 34, 40);
    rg.addColorStop(0, 'rgba(255,150,190,0.30)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(px - 8, py - 8, 80, 80);
  } else if (ch === 'k') {                                        // kelp
    for (let i = 0; i < 6; i++) {
      const bx = px + 8 + i * 10 + h1 * 4, sway = Math.sin(time * 1.3 + i * 1.2 + x * 2) * 5;
      c.strokeStyle = i % 2 ? '#1f7a4d' : '#2a9d63'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(bx, py + 62);
      c.quadraticCurveTo(bx + sway, py + 36, bx + sway * 1.7, py + 8 + (i % 3) * 6); c.stroke();
      c.fillStyle = 'rgba(120,230,160,0.8)';
      c.beginPath(); c.ellipse(bx + sway, py + 34, 3, 6, sway * 0.06, 0, 7); c.fill();
    }
  } else if (ch === 'v') {                                        // thermal vent
    const rg = c.createRadialGradient(px + 32, py + 40, 2, px + 32, py + 40, 46);
    rg.addColorStop(0, 'rgba(255,170,80,0.55)'); rg.addColorStop(0.5, 'rgba(255,110,50,0.20)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(px - 14, py - 14, 92, 92);
    c.fillStyle = '#2c2c34';
    c.beginPath(); c.moveTo(px + 18, py + 60); c.lineTo(px + 27, py + 26); c.lineTo(px + 37, py + 26);
    c.lineTo(px + 46, py + 60); c.closePath(); c.fill();
    c.fillStyle = '#454552'; c.beginPath(); c.ellipse(px + 32, py + 27, 6, 3, 0, 0, 7); c.fill();
    c.fillStyle = '#ffb454'; c.beginPath(); c.ellipse(px + 32, py + 27, 3.6, 1.8, 0, 0, 7); c.fill();
    for (let i = 0; i < 4; i++) {                                 // rising bubbles
      const ph = (time * 0.35 + hash2(x + i, y) ) % 1;
      c.strokeStyle = `rgba(255,220,170,${0.75 - ph * 0.6})`; c.lineWidth = 1.3;
      c.beginPath(); c.arc(px + 28 + i * 3 + Math.sin(time * 3 + i) * 2, py + 24 - ph * 22, 1.6 + ph * 2.2, 0, 7); c.stroke();
    }
  } else if (ch === 'w') {                                        // wreck hull
    c.save(); c.translate(px + 32, py + 36); c.rotate(-0.16 + h1 * 0.2);
    c.fillStyle = '#4a3a30'; c.fillRect(-28, -12, 56, 24);
    c.fillStyle = '#5d4a3a'; c.fillRect(-28, -12, 56, 7);
    c.fillStyle = '#2e231c';
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(-19 + i * 13, 1, 4, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(220,190,150,0.5)'; c.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(-19 + i * 13, 1, 4, 0, 7); c.stroke(); }
    c.fillStyle = '#6b563f'; c.fillRect(-6, -24, 14, 12);         // cabin stub
    c.restore();
  } else if (ch === '#') {                                        // basalt spire
    c.fillStyle = '#1b2733';
    c.beginPath(); c.moveTo(px + 6, py + 62); c.lineTo(px + 20, py + 14); c.lineTo(px + 34, py + 4);
    c.lineTo(px + 48, py + 20); c.lineTo(px + 58, py + 62); c.closePath(); c.fill();
    c.fillStyle = '#2b3d4d';
    c.beginPath(); c.moveTo(px + 20, py + 14); c.lineTo(px + 34, py + 4); c.lineTo(px + 40, py + 62);
    c.lineTo(px + 24, py + 62); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(140,200,225,0.35)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(px + 34, py + 4); c.lineTo(px + 28, py + 34); c.stroke();
    c.fillStyle = 'rgba(126,232,250,0.8)';
    c.beginPath(); c.arc(px + 44, py + 40, 1.8, 0, 7); c.fill();
    c.beginPath(); c.arc(px + 18, py + 48, 1.5, 0, 7); c.fill();
  } else if (ch === 'b') {                                        // whale fall ribs
    c.strokeStyle = '#d9cdb4'; c.lineWidth = 4.4; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) { c.beginPath();
      c.arc(px + 16 + i * 16, py + 58, 20 - i * 2, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); }
    c.fillStyle = '#c9bb9c'; c.fillRect(px + 4, py + 54, 56, 5);
  } else if (ch === 'R') {                                        // relay beacon
    const rg = c.createRadialGradient(px + 32, py + 32, 2, px + 32, py + 32, 52);
    rg.addColorStop(0, 'rgba(126,232,250,0.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(px - 20, py - 20, 104, 104);
    c.strokeStyle = '#7ee8fa'; c.lineWidth = 2;
    c.beginPath(); c.arc(px + 32, py + 34, 20 + Math.sin(time * 3) * 2.5, 0, 7); c.stroke();
    c.fillStyle = '#33566b'; c.fillRect(px + 24, py + 30, 16, 26);
    c.fillStyle = '#7ee8fa'; c.fillRect(px + 27, py + 34, 10, 8);
    c.strokeStyle = '#9fd3e6'; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(px + 32, py + 30); c.lineTo(px + 32, py + 10); c.stroke();
    const blink = Math.sin(time * 4.4) > 0;
    c.fillStyle = blink ? '#fff3b0' : '#8a6a34';
    c.beginPath(); c.arc(px + 32, py + 8, 4, 0, 7); c.fill();
    if (blink) { const bg = c.createRadialGradient(px + 32, py + 8, 1, px + 32, py + 8, 20);
      bg.addColorStop(0, 'rgba(255,243,176,0.8)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = bg; c.fillRect(px + 10, py - 14, 44, 44); }
  }
  if (t.current) {                                                // current arrows
    const [dx, dy] = t.current;
    c.save(); c.translate(px + 32, py + 32); c.rotate(Math.atan2(dy, dx));
    c.fillStyle = 'rgba(126,232,250,0.20)'; c.fillRect(-30, -30, 60, 60);
    for (let i = 0; i < 3; i++) {
      const off = ((time * 26 + i * 20) % 56) - 28;
      c.strokeStyle = `rgba(180,245,255,${0.75 - Math.abs(off) / 60})`; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(off - 6, -9); c.lineTo(off + 4, 0); c.lineTo(off - 6, 9); c.stroke();
    }
    c.restore();
  }
  c.strokeStyle = 'rgba(120,190,215,0.13)'; c.lineWidth = 1;
  c.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawBoard(time) {
  const c = ctx;
  c.save();
  if (G.shake > 0) { c.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake); G.shake *= 0.82; if (G.shake < 0.4) G.shake = 0; }
  const lit = litSet();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTerrain(c, x, y, terrainAt(x, y), time);
  // darkness where no lamp reaches (only truly dark tiles bite, but the
  // whole trench dims away from light so lamps read as safety)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!lit.has(key(x, y))) { c.fillStyle = terrainAt(x, y).dark ? 'rgba(1,6,12,0.42)' : 'rgba(2,12,20,0.20)';
      c.fillRect(x * TILE, y * TILE, TILE, TILE); }
  }
  const u = G.active, playerTurn = u && u.side === 'diver' && !G.busy && !G.over;
  if (G.inspect && G.inspect.alive) {                             // threat zone
    c.fillStyle = 'rgba(200,90,255,0.16)';
    for (const k of threatTiles(G.inspect)) { const [x, y] = k.split(',').map(Number);
      c.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4); }
  }
  if (playerTurn && G.mode === 'move' && !G.moved) {              // move highlight
    for (const n of G.reach.values()) {
      if (n.x === u.x && n.y === u.y) continue;
      c.fillStyle = 'rgba(70,190,255,0.30)';
      c.beginPath(); c.roundRect(n.x * TILE + 3, n.y * TILE + 3, TILE - 6, TILE - 6, 9); c.fill();
      c.strokeStyle = 'rgba(160,230,255,0.75)'; c.lineWidth = 1.6; c.stroke();
    }
    if (G.hover && G.reach.has(key(G.hover.x, G.hover.y))) {      // path preview
      const node = G.reach.get(key(G.hover.x, G.hover.y));
      c.fillStyle = '#ffe9a8';
      for (const p of node.path) { c.beginPath(); c.arc(p.x * TILE + 32, p.y * TILE + 32, 4.4, 0, 7); c.fill(); }
    }
  }
  // attack / ability target rings
  let ringTargets = [];
  if (playerTurn && !G.acted) {
    if (G.mode === 'attack') ringTargets = targetsFrom(u);
    else if (G.mode === 'ability') ringTargets = abilityTargets(u);
    else ringTargets = targetsFrom(u);                            // always show who is in reach
  }
  for (const v of ringTargets) {
    const col = G.mode === 'ability' && u.id === 'ilya' ? '#a7f3a1' : '#ff5d5d';
    c.strokeStyle = col; c.lineWidth = 3;
    c.beginPath(); c.arc(v.px, v.py + 4, 27 + Math.sin(time * 5) * 2, 0, 7); c.stroke();
    c.fillStyle = col;
    c.beginPath(); c.moveTo(v.px - 6, v.py - 40); c.lineTo(v.px + 6, v.py - 40); c.lineTo(v.px, v.py - 31); c.fill();
  }
  if (playerTurn && G.mode === 'ability' && (u.id === 'kaia' || u.id === 'sana')) {
    c.strokeStyle = 'rgba(255,180,84,0.85)'; c.lineWidth = 2.4; c.setLineDash([7, 6]);
    c.beginPath(); c.arc(u.px, u.py, (u.id === 'kaia' ? 1.45 : 3.45) * TILE, 0, 7); c.stroke(); c.setLineDash([]);
  }
  // cursor + hover
  if (G.hover) { c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2;
    c.strokeRect(G.hover.x * TILE + 1.5, G.hover.y * TILE + 1.5, TILE - 3, TILE - 3); }
  if (playerTurn) { c.strokeStyle = '#ffe66d'; c.lineWidth = 2.2;
    const cx = G.cursor.x * TILE, cy = G.cursor.y * TILE, L = 13;
    for (const [ox, oy, dx, dy] of [[2, 2, 1, 1], [62, 2, -1, 1], [2, 62, 1, -1], [62, 62, -1, -1]]) {
      c.beginPath(); c.moveTo(cx + ox + dx * L, cy + oy); c.lineTo(cx + ox, cy + oy); c.lineTo(cx + ox, cy + oy + dy * L); c.stroke();
    } }
  // units, back to front
  const sorted = [...G.units].filter(v => v.alive).sort((a, b) => a.py - b.py);
  for (const v of sorted) {
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.ellipse(v.px, v.py + 24, 20, 6, 0, 0, 7); c.fill();
    if (v === u && !G.over) {                                     // active ring
      c.strokeStyle = v.side === 'diver' ? '#ffd76b' : '#ff5d5d'; c.lineWidth = 3;
      c.beginPath(); c.ellipse(v.px, v.py + 24, 25 + Math.sin(time * 4.5) * 2, 8.5, 0, 0, 7); c.stroke();
    }
    const lunge = v.lunge ? (v.lunge--, v.face * 7) : 0;
    if (v.flash > 0) { v.flash--; c.save(); c.globalCompositeOperation = 'lighter'; }
    if (v.side === 'diver') drawDiver(c, v, v.px + lunge, v.py, 1.06, time);
    else drawAbyssal(c, v, v.px + lunge, v.py, v.kind === 'mother' ? 1.12 : 1.02, time);
    if (v.flash > 0) c.restore();
    // name + hp bar
    c.font = '700 11px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center';
    c.fillStyle = 'rgba(2,14,22,0.72)';
    const label = v.name + (v.side === 'diver' && v.level > 1 ? ' Lv' + v.level : '');
    const tw = c.measureText(label).width + 10;
    c.beginPath(); c.roundRect(v.px - tw / 2, v.py - 47, tw, 15, 7); c.fill();
    c.fillStyle = v.side === 'diver' ? '#ffe9a8' : '#ffb7ec';
    c.fillText(label, v.px, v.py - 36);
    const bw = 44, pct = clamp(v.hp / v.maxhp, 0, 1);
    c.fillStyle = 'rgba(2,14,22,0.8)'; c.fillRect(v.px - bw / 2 - 1, v.py + 27, bw + 2, 7);
    c.fillStyle = pct > 0.5 ? '#39d98a' : pct > 0.25 ? '#ffb454' : '#ff5d5d';
    c.fillRect(v.px - bw / 2, v.py + 28, bw * pct, 5);
    c.font = '700 10px system-ui, sans-serif'; c.fillStyle = '#eaf7fc';
    c.fillText(`${v.hp}/${v.maxhp}`, v.px, v.py + 43);
    const tags = [];
    if (v.stun) tags.push(['💫', '#ffe66d']);
    if (v.mark > 0) tags.push(['◎ MARK', '#e3a7ff']);
    if (v.side === 'diver' && v.cd > 0) tags.push(['✦' + v.cd, '#9fd3e6']);
    if (v.kind === 'egg') tags.push(['🐣' + (3 - v.age), '#8cffc8']);
    tags.forEach(([txt, col], i) => { c.fillStyle = col; c.font = '700 10px system-ui, sans-serif';
      c.fillText(txt, v.px + 30, v.py - 26 + i * 12); });
  }
  // projectiles, particles, floaters
  for (const s of G.shots) {
    s.t += 0.09; const x = s.x1 + (s.x2 - s.x1) * s.t, y = s.y1 + (s.y2 - s.y1) * s.t - Math.sin(s.t * Math.PI) * 16;
    c.strokeStyle = s.color; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - (s.x2 - s.x1) * 0.07, y - (s.y2 - s.y1) * 0.07); c.lineTo(x, y); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill();
  }
  G.shots = G.shots.filter(s => s.t < 1);
  for (const p of G.particles) {
    if (p.ring) { p.r += 9; p.life--;
      c.strokeStyle = p.color; c.globalAlpha = clamp(p.life / 30, 0, 1); c.lineWidth = 3;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.stroke(); c.globalAlpha = 1; continue; }
    p.x += p.vx; p.y += p.vy; p.vy -= 0.045; p.life--;          // bubbles rise
    c.globalAlpha = clamp(p.life / 34, 0, 1); c.fillStyle = p.color;
    c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); c.globalAlpha = 1;
  }
  G.particles = G.particles.filter(p => p.life > 0);
  c.textAlign = 'center';
  for (const f of G.floaters) {
    f.y -= 0.85; f.life--;
    c.globalAlpha = clamp(f.life / 30, 0, 1);
    c.font = '800 17px "Avenir Next", system-ui, sans-serif';
    c.strokeStyle = 'rgba(2,14,22,0.9)'; c.lineWidth = 4; c.strokeText(f.text, f.x, f.y);
    c.fillStyle = f.color; c.fillText(f.text, f.x, f.y); c.globalAlpha = 1;
  }
  G.floaters = G.floaters.filter(f => f.life > 0);
  // ambient motes + vignette
  c.fillStyle = 'rgba(200,240,255,0.35)';
  for (let i = 0; i < 26; i++) {
    const mx = (hash2(i, 3) * BW + time * (4 + i % 5)) % BW;
    const my = (hash2(i, 8) * BH - time * (6 + i % 7)) % BH;
    c.beginPath(); c.arc(mx, my < 0 ? my + BH : my, 1.3, 0, 7); c.fill();
  }
  const vg = c.createRadialGradient(BW / 2, BH / 2, BH * 0.42, BW / 2, BH / 2, BW * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(1,8,14,0.5)');
  c.fillStyle = vg; c.fillRect(0, 0, BW, BH);
  c.restore();
}

// ---------- DOM UI ----------
function updateMissionButtons() {
  $('missions').innerHTML = MISSIONS.map((m, i) =>
    `<button data-m="${i}" class="${i === G.mission ? 'on' : ''}" ${i >= G.unlocked && !params.get('shot') ? 'disabled style="opacity:.45"' : ''}>
      ${i + 1}. ${m.name}${G.stars[i] ? ' ' + '★'.repeat(G.stars[i]) : ''}</button>`).join('');
  $('missions').querySelectorAll('button').forEach(b =>
    b.onclick = () => { startMission(Number(b.dataset.m)); });
}
function updateObjective() {
  const m = mission();
  const extra = m.hold ? ` · Relay held <b>${G.hold}/${m.hold}</b>` : '';
  $('objective').innerHTML = `<b>Mission ${m.id}: ${m.name}</b> — ${m.objective}${extra}
    <p>${m.brief}</p>`;
}
function chipColor(u) {
  return u.side === 'diver' ? u.color :
    { gnasher: '#5d93ad', lurker: '#3fae8a', spitter: '#9ec94f', crab: '#e07a52',
      siren: '#ff9de2', mother: '#ffe66d', egg: '#8cffc8' }[u.kind] || '#ccc';
}
function shownUnit() {
  if (G.hover) { const v = unitAt(G.hover.x, G.hover.y); if (v) return v; }
  return G.active;
}
function refreshUI() {
  if (G.instant) return;
  const nextIdx = G.order.findIndex((u, i) => i > G.turn && u.alive);
  $('chips').innerHTML = G.order.map((u, i) =>
    `<span class="chip ${u.side === 'foe' ? 'foe' : ''} ${i === G.turn && !G.over ? 'active' : ''}
      ${i === nextIdx ? 'next' : ''} ${u.done ? 'done' : ''} ${!u.alive ? 'dead' : ''}">
      <i style="background:${chipColor(u)}"></i>${u.name} <small>${u.alive ? u.hp + 'hp' : '✝'}</small>
      ${i === G.turn && !G.over ? '▶' : i === nextIdx ? '<small>NEXT</small>' : ''}</span>`).join('');
  $('round-label').textContent = `ROUND ${G.round} · par ${mission().par}`;
  const u = shownUnit();
  if (u) {
    const pct = clamp(u.hp / u.maxhp * 100, 0, 100);
    const terr = terrainAt(u.x, u.y);
    $('card').innerHTML = `<canvas id="portrait" width="92" height="92"></canvas>
      <div class="who"><h2 style="color:${chipColor(u)}">${u.name}
        <span>${u.side === 'diver' ? u.role + ' · Lv' + u.level : 'ABYSSAL'}${u === G.active && !G.over ? ' · ACTING' : ''}</span></h2>
      <div class="hpbar ${pct < 32 ? 'low' : ''}"><i style="width:${pct}%"></i></div>
      <div class="stats"><span>HP <b>${u.hp}/${u.maxhp}</b></span><span>ATK <b>${u.atk}</b></span>
        <span>DEF <b>${u.def}</b></span><span>MOVE <b>${u.move}</b></span>
        <span>RANGE <b>${u.range[0]}–${u.range[1]}</b></span><span>SPD <b>${u.speed}</b></span>
        <span>CRIT <b>${u.crit}%</b></span><span>on <b>${terr.name}</b></span></div>
      <div class="ability">${u.side === 'diver'
        ? `<b>✦ ${u.ability.name}</b> ${u.cd > 0 ? `(ready in ${u.cd})` : '(READY)'} — ${u.ability.desc}`
        : u.desc}${u.mark > 0 ? ' <b>◎ MARKED</b>' : ''}${u.stun ? ' <b>💫 STUNNED</b>' : ''}</div></div>`;
    drawPortrait($('portrait').getContext('2d'), u, 92, 92);
  }
  updateForecast();
  const a = G.active, myTurn = a && a.side === 'diver' && !G.busy && !G.over;
  $('act-attack').disabled = !myTurn || G.acted || !targetsFrom(a).length;
  $('act-ability').disabled = !myTurn || G.acted || !abilityReady(a);
  $('act-ability').innerHTML = myTurn
    ? `✦ ${a.ability.name}${a.cd > 0 ? ' (' + a.cd + ')' : ''} <kbd>Q</kbd>` : '✦ Ability <kbd>Q</kbd>';
  $('act-undo').disabled = !myTurn || !G.undo || G.acted;
  $('act-wait').disabled = !myTurn;
  $('act-attack').classList.toggle('armed', G.mode === 'attack');
  $('act-ability').classList.toggle('armed', G.mode === 'ability');
  $('status').textContent = a ? `${a.name} acting, round ${G.round}` : '';
}
function updateForecast() {
  const el = $('forecast'), a = G.active;
  if (!a || a.side !== 'diver' || G.over) { el.innerHTML = a && a.side === 'foe'
    ? `🌑 <b>${a.name}</b> is moving — watch the dark.` : ''; return; }
  const v = G.hover && unitAt(G.hover.x, G.hover.y);
  if (v && v.side === 'foe') {
    const inRange = dist(a, v) >= a.range[0] && dist(a, v) <= a.range[1];
    const f = forecast(a, v);
    el.innerHTML = `⚔ <b>${a.name} → ${v.name}</b> ${inRange ? '' : '<span class="bad">(out of range ' + a.range[0] + '–' + a.range[1] + ')</span>'}<br>
      Damage <b>${f.dmgMin}–${f.dmgMax}</b> · hit <b>${f.hit}%</b> · crit <b>${f.crit}%</b>
      ${f.dark ? '· <span class="bad">🌑 shooting into the dark −20%</span>' : ''}
      ${v.mark > 0 ? '· <span class="good">◎ marked +25%</span>' : ''}<br>
      ${f.counter ? `↩ Counter: <span class="bad">${f.cDmgMin}–${f.cDmgMax} dmg at ${f.cHit}%</span>`
        : '<span class="good">No counterattack.</span>'} · ${v.name} stands on ${f.terrain}.`;
  } else if (G.hover) {
    const t = terrainAt(G.hover.x, G.hover.y), lit = litSet();
    el.innerHTML = `<b>${t.name}</b> — ${t.desc}${isDark(G.hover.x, G.hover.y, lit) ? ' <span class="bad">🌑 Unlit right now.</span>' : ''}`;
  } else el.innerHTML = '';
}

// ---------- overlays ----------
function showOverlay(html) { const o = $('overlay'); o.innerHTML = `<div class="sheet">${html}</div>`; o.classList.remove('hidden'); }
function hideOverlay() { $('overlay').classList.add('hidden'); }
function showHelp() {
  showOverlay(`<h2>🪔 How to dive — Lumen Deep</h2>
    <p>Five divers, one trench, no sunlight. Units act <b>one at a time in speed order</b>
    (the strip up top). On a diver's activation: <b>move</b> along the blue tiles, then
    <b>attack</b> a red-ringed foe or fire the <b>✦ ability</b> — or attack first and move after.
    Hover any foe for the honest forecast; defenders <b>counterattack</b> if you are in their range.</p>
    <h3>The trench fights too</h3><ul>
    <li>🌑 <b>The dark</b> — ranged shots into unlit tiles lose 20% hit. Diver lamps, vents, coral and the relay push light back. Lurkers crit harder from darkness; Sana's sonar <b>marks</b> hidden foes (+25% to be hit).</li>
    <li>🌀 <b>Currents</b> shove you one tile at activation end. ♨ <b>Vents</b> heal 5. Glow coral &amp; kelp give cover but cost 2 to enter; wrecks and whale ribs are +DEF strongpoints.</li>
    <li>🐣 <b>Brood eggs</b> hatch gnashers in 3 rounds — break them. The Broodmother's lure is not a lamp.</li></ul>
    <h3>The dive team</h3><div class="roster" id="roster"></div>
    <p>Win missions to level the team (+5 HP, +1 ATK each) and earn ★★★ (win · beat par · keep everyone breathing).
    Keys: arrows/WASD cursor, Enter confirm, F attack, Q ability, U undo move, Space wait, H help, M mute.</p>
    <button class="big-btn" id="ov-close">Back to the trench</button>`);
  $('roster').innerHTML = DIVERS.map((d, i) =>
    `<div class="r"><canvas width="86" height="76" data-i="${i}"></canvas><b style="color:${d.color}">${d.name}</b>
     <span>${d.role} · HP ${d.hp} · ATK ${d.atk} · rng ${d.range[0]}–${d.range[1]}</span>
     <span>✦ ${d.ability.name}</span></div>`).join('');
  $('roster').querySelectorAll('canvas').forEach(cv => {
    const d = DIVERS[Number(cv.dataset.i)];
    drawPortrait(cv.getContext('2d'), { ...d, side: 'diver', kind: d.id, face: 1, seed: 0.4 }, 86, 76);
  });
  $('ov-close').onclick = hideOverlay;
}
function showEnd(win) {
  const m = mission();
  if (win) {
    sfx.win();
    const standing = divers().length;
    const stars = 1 + (G.round <= m.par ? 1 : 0) + (standing === 5 ? 1 : 0);
    G.stars[G.mission] = Math.max(G.stars[G.mission], stars);
    G.unlocked = Math.max(G.unlocked, Math.min(3, G.mission + 2));
    const levelled = G.mission < 2;
    if (levelled) G.levels = G.levels.map(l => Math.min(3, l + 1));
    save(); updateMissionButtons();
    showOverlay(`<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <h2 style="text-align:center">${G.mission === 2 ? '🌅 The trench goes quiet' : '🪔 Mission complete — ' + m.name}</h2>
      <p style="text-align:center">Won in <b>${G.round} rounds</b> (par ${m.par}) with <b>${standing}/5 divers</b> still breathing.
      ${levelled ? 'The team levels up: <b>+5 HP, +1 ATK</b> for the next descent.' :
        'The Broodmother is dead, her eggs cold. Five lamps rise toward a sun they have never seen.'}</p>
      <div style="text-align:center">
      ${G.mission < 2 ? `<button class="big-btn" id="ov-next">Descend: ${MISSIONS[G.mission + 1].name} →</button>` : ''}
      <button class="big-btn" id="ov-replay">↺ Replay</button></div>`);
    if (G.mission < 2) $('ov-next').onclick = () => startMission(G.mission + 1);
    $('ov-replay').onclick = () => startMission(G.mission);
  } else {
    sfx.lose();
    showOverlay(`<h2 style="text-align:center">🌑 The lamps go out</h2>
      <p style="text-align:center">The trench keeps what it catches. ${m.name} held for ${G.round} rounds —
      fight in the light, mark the dark, and break the eggs early.</p>
      <div style="text-align:center"><button class="big-btn" id="ov-retry">↺ Dive again</button></div>`);
    $('ov-retry').onclick = () => startMission(G.mission);
  }
}

// ---------- player actions ----------
async function playerMove(node) {
  const u = G.active;
  G.undo = { x: u.x, y: u.y };
  G.busy = true; refreshUI();
  await slide(u, node.path);
  G.moved = true; G.busy = false;
  G.reach = reachable(u);
  if (targetsFrom(u).length && !G.acted) G.mode = 'attack';
  refreshUI();
}
async function playerAttack(v) {
  const u = G.active;
  G.busy = true; G.acted = true; refreshUI();
  await attack(u, v, {});
  G.busy = false;
  if (checkEnd()) { refreshUI(); return; }
  if (G.moved) return finishActivation();
  G.mode = 'move'; G.reach = reachable(u); refreshUI();
}
async function playerAbility(target = null) {
  const u = G.active;
  if (u.id === 'milo') {                                        // surge keeps the activation open
    G.busy = true; await useAbility(u); G.busy = false;
    G.reach = reachable(u); G.mode = 'move'; refreshUI(); return;
  }
  G.busy = true; G.acted = true; refreshUI();
  await useAbility(u, target);
  G.busy = false;
  if (checkEnd()) { refreshUI(); return; }
  if (G.moved) return finishActivation();
  G.mode = 'move'; G.reach = reachable(u); refreshUI();
}
function armMode(mode) {
  const u = G.active;
  if (!u || u.side !== 'diver' || G.busy || G.over) return;
  if (mode === 'ability') {
    if (!abilityReady(u) || G.acted) return;
    if (u.id === 'kaia' || u.id === 'sana' || u.id === 'milo') { playerAbility(); return; }
    G.mode = G.mode === 'ability' ? 'move' : 'ability';
    toast(u.id === 'ren' ? '🎯 Pick a foe at range 2–4 for the Piercing Rail.' : '✚ Pick an ally within 3 to repair.');
  } else {
    G.mode = G.mode === 'attack' ? 'move' : 'attack';
  }
  sfx.select(); refreshUI();
}
async function confirmTile(x, y) {
  const u = G.active;
  if (!u || u.side !== 'diver' || G.busy || G.over) return;
  const v = unitAt(x, y);
  if (G.mode === 'ability' && v && abilityTargets(u).includes(v)) return playerAbility(v);
  if (!G.acted && v && v.side === 'foe' && targetsFrom(u).includes(v)) return playerAttack(v);
  if (!G.moved && G.reach.has(key(x, y)) && !(x === u.x && y === u.y)) return playerMove(G.reach.get(key(x, y)));
  if (v && v.side === 'foe') { G.inspect = G.inspect === v ? null : v; refreshUI(); }
}

// ---------- input ----------
function tileFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * W);
  const y = Math.floor((e.clientY - r.top) / r.height * H);
  return inBoard(x, y) ? { x, y } : null;
}
canvas.addEventListener('mousemove', e => {
  const t = tileFromEvent(e);
  if (t && (!G.hover || t.x !== G.hover.x || t.y !== G.hover.y)) {
    G.hover = t; G.cursor = { ...t }; refreshUI();
  }
});
canvas.addEventListener('mouseleave', () => { G.hover = null; refreshUI(); });
canvas.addEventListener('click', e => { const t = tileFromEvent(e); if (t) confirmTile(t.x, t.y); });
canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  const t = tileFromEvent(e); if (!t) return;
  const v = unitAt(t.x, t.y);
  G.inspect = v && v.side === 'foe' ? (G.inspect === v ? null : v) : null;
  if (G.inspect) toast(`🟣 ${v.name}'s threat zone — every tile it can strike next activation.`);
  refreshUI();
});
document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'h') { showHelp(); return; }
  if (k === 'm') { toggleSound(); return; }
  if (k === 'escape') { hideOverlay(); G.inspect = null; G.mode = 'move'; refreshUI(); return; }
  const u = G.active;
  if (!u || u.side !== 'diver' || G.busy || G.over) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (k === 'f') { armMode('attack'); return; }
  if (moves[k]) { const [dx, dy] = moves[k];
    G.cursor = { x: clamp(G.cursor.x + dx, 0, W - 1), y: clamp(G.cursor.y + dy, 0, H - 1) };
    G.hover = { ...G.cursor }; e.preventDefault(); refreshUI(); return; }
  if (k === 'enter') confirmTile(G.cursor.x, G.cursor.y);
  else if (k === 'q') armMode('ability');
  else if (k === 'u') doUndo();
  else if (k === ' ') { e.preventDefault(); finishActivation(); }
});
function doUndo() {
  const u = G.active;
  if (!u || !G.undo || G.acted || G.busy) return;
  u.x = G.undo.x; u.y = G.undo.y; u.px = u.x * TILE + 32; u.py = u.y * TILE + 32;
  G.undo = null; G.moved = false; G.mode = 'move'; G.reach = reachable(u);
  log(`↩ ${u.name} swims back.`); refreshUI();
}
function toggleSound() {
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? '♪ Off' : '♪ On';
}
$('act-attack').onclick = () => armMode('attack');
$('act-ability').onclick = () => armMode('ability');
$('act-undo').onclick = doUndo;
$('act-wait').onclick = () => { if (G.active && G.active.side === 'diver' && !G.busy && !G.over) finishActivation(); };
$('btn-help').onclick = showHelp;
$('btn-sound').onclick = toggleSound;
$('btn-restart').onclick = () => startMission(G.mission);

function startMission(idx) {
  hideOverlay();
  setupMission(idx);
  toast(`Mission ${mission().id}: ${mission().name} — ${mission().objective}.`);
  startActivation();
}

// ---------- screenshot presets & bot ----------
function place(u, x, y, hp) { u.x = x; u.y = y; u.px = x * TILE + 32; u.py = y * TILE + 32; if (hp) u.hp = hp; }
function stageShot(name) {
  G.unlocked = 3;
  if (name === 'battle') {
    setupMission(0, 7);
    const [kaia, ren, ilya, sana, milo] = G.units;
    place(kaia, 5, 4); place(ren, 4, 3); place(ilya, 4, 5); place(sana, 5, 6); place(milo, 6, 5);
    const foesU = foes();
    place(foesU[0], 8, 3, 19); place(foesU[1], 9, 5); place(foesU[2], 10, 4); place(foesU[3], 11, 2);
    place(foesU[4], 8, 7); place(foesU[5], 11, 6); place(foesU[6], 10, 8);
    foesU[0].mark = 2;
    G.round = 3;
    place(foesU[7], 9, 6); place(foesU[8], 12, 2); place(foesU[9], 11, 5);
    G.order = [ren, foesU[2], milo, sana, foesU[0], kaia, foesU[3], ilya, ...foesU.slice(1)];
    G.order.forEach((u, i) => u.done = i < 0);
    G.turn = 0; G.active = ren; G.moved = false; G.acted = false; G.mode = 'move';
    G.reach = reachable(ren); G.hover = { x: 8, y: 3 }; G.cursor = { x: 8, y: 3 };
    log('📡 Sana\'s sonar marks the gnasher — +25% to hit.');
    log('⚔ Milo crits the lurker for 17!');
    log('♨ Kaia rests in the vent\'s warmth (+5 HP).');
    toast('Mission 1: Vent Fields — fight in the glow, not the dark.', 60000);
  } else if (name === 'relay') {
    setupMission(1, 11);
    const [kaia, ren, ilya, sana, milo] = G.units;
    place(kaia, 6, 2); place(ren, 4, 2); place(ilya, 5, 4); place(sana, 6, 5); place(milo, 8, 3);
    kaia.hp = 31;
    const f = foes();
    place(f[0], 9, 3, 15); place(f[1], 7, 2); place(f[2], 10, 5); place(f[3], 11, 2);
    place(f[4], 11, 7); place(f[5], 8, 1); place(f[6], 10, 7); place(f[7], 11, 0);
    G.hold = 1; G.round = 5; updateObjective();
    place(f[8], 9, 6); place(f[9], 11, 4);
    G.order = [kaia, f[1], milo, f[2], sana, ren, f[0], ilya, ...f.slice(3)];
    G.turn = 0; G.active = kaia; G.mode = 'move'; G.reach = reachable(kaia);
    G.hover = { x: 7, y: 2 }; G.cursor = { x: 7, y: 2 };
    log('📶 Relay held by Kaia — 1/3 rounds.');
    log('🎵 The siren\'s song drags Milo closer.');
    toast('Mission 2: hold the relay beacon for 3 rounds.', 60000);
  } else if (name === 'boss') {
    setupMission(2, 5);
    const [kaia, ren, ilya, sana, milo] = G.units;
    place(kaia, 6, 4); place(ren, 4, 3); place(ilya, 5, 6); place(sana, 7, 4); place(milo, 7, 6);
    const f = foes();
    const mother = f.find(u => u.kind === 'mother'); mother.hp = 52;
    place(f.find(u => u.kind === 'crab'), 8, 3, 33);
    place(f.find(u => u.kind === 'siren'), 10, 2);
    place(f.find(u => u.kind === 'spitter'), 11, 6);
    place(f.find(u => u.kind === 'gnasher'), 8, 6, 12);
    place(f.find(u => u.kind === 'lurker'), 12, 4);
    G.units.filter(u => u.kind === 'egg').forEach((e, i) => e.age = i);
    G.round = 6;
    G.order = [sana, mother, milo, kaia, f[1], ren, ilya, ...f.slice(2)];
    G.turn = 0; G.active = sana; G.mode = 'ability'; G.reach = reachable(sana);
    G.hover = { x: 10, y: 4 }; G.cursor = { x: 10, y: 4 };
    log('🐣 A brood egg will hatch next round — break it!');
    log('🎯 Ren\'s piercing rail ignores the Siege Crab\'s armour.');
    toast('Mission 3: slay the Broodmother — her lure is not a lamp.', 60000);
  } else if (name === 'victory') {
    setupMission(1, 11);
    const [kaia, ren, ilya, sana, milo] = G.units;
    place(kaia, 6, 2); place(ren, 5, 2); place(ilya, 5, 4); place(sana, 7, 3); place(milo, 7, 2);
    foes().forEach((f, i) => place(f, 10 + (i % 3), 1 + i, 8));
    G.round = 8; G.hold = 3; G.active = kaia; G.order = [...G.units]; G.turn = 0;
    updateObjective(); refreshUI();
    G.over = true; showEnd(true);
    return;
  } else if (name === 'help') {
    setupMission(0, 7);
    G.active = G.units[0]; G.order = [...G.units]; G.turn = 0;
    refreshUI(); showHelp();
    return;
  }
  refreshUI();
}

async function runBot(n) {
  G.instant = true;
  const results = [];
  for (let idx = 0; idx < 3; idx++) {
    let wins = 0, rounds = 0;
    for (let s = 0; s < n; s++) {
      G.levels = [1 + (idx > 0 ? 1 : 0), 1 + (idx > 0 ? 1 : 0), 1 + (idx > 0 ? 1 : 0),
        1 + (idx > 0 ? 1 : 0), 1 + (idx > 0 ? 1 : 0)].map(l => Math.min(3, l + (idx === 2 ? 1 : 0)));
      setupMission(idx, 100 + s * 17);
      G.result = null;
      let guard = 0;
      while (!G.over && guard++ < 60) {
        rollOrder();
        for (const u of [...G.order]) {
          if (G.over) break;
          if (!u.alive) continue;
          G.active = u;
          if (u.cd > 0) u.cd--;
          const t = terrainAt(u.x, u.y);
          if (t.heal && u.hp < u.maxhp) healUnit(u, t.heal, null);
          if (u.stun > 0) { u.stun = 0; continue; }
          await aiTakeTurn(u);
          if (u.alive && terrainAt(u.x, u.y).current) {
            const cur = terrainAt(u.x, u.y).current;
            const nx = u.x + cur[0], ny = u.y + cur[1];
            if (inBoard(nx, ny) && !unitAt(nx, ny) && !terrainAt(nx, ny).block) {
              u.x = nx; u.y = ny; u.px = nx * TILE + 32; u.py = ny * TILE + 32;
            }
          }
          if (checkEnd()) break;
        }
        if (G.over) break;
        // round end: hold, marks, eggs (mirrors endRound without UI)
        const m = mission();
        if (m.hold) { const relay = findRelay(); const holder = relay && unitAt(relay.x, relay.y);
          if (holder && holder.side === 'diver') G.hold++; }
        for (const u of G.units) if (u.mark > 0) u.mark--;
        for (const egg of G.units.filter(u => u.alive && u.kind === 'egg')) {
          egg.age++;
          if (egg.age >= 3) { egg.alive = false;
            const baby = makeUnit('foe', { ...ABYSSAL.gnasher, kind: 'gnasher' }, egg.x, egg.y);
            baby.name = 'Hatchling'; G.units.push(baby); }
        }
        G.round++;
        checkEnd();
      }
      if (G.result === 'win') wins++;
      rounds += G.round;
    }
    results.push(`M${idx + 1} ${MISSIONS[idx].name}: divers win ${wins}/${n}, avg rounds ${(rounds / n).toFixed(1)}`);
  }
  G.instant = false;
  document.title = 'BOT ' + results.join(' | ');
  const pre = document.createElement('pre'); pre.id = 'bot-result';
  pre.textContent = results.join('\n');
  document.body.appendChild(pre);
  console.log(results.join('\n'));
}

// ---------- boot ----------
let lastBubble = 0;
function frame(now) {
  drawBoard(now / 1000);
  if (now - lastBubble > 2600 && G.started) { lastBubble = now; if (Math.random() < 0.6) sfx.bubble(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
const shot = params.get('shot');
if (params.get('bot')) { runBot(Number(params.get('bot')) || 10); }
else if (shot) { stageShot(shot); }
else {
  setupMission(0);
  toast('🪔 Lumen Deep — Mission 1: Vent Fields. Click a blue tile to move; hover a foe for the forecast. H = help.');
  G.started = true;
  startActivation();
}
