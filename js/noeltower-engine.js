/* noeltower-engine.js — lõi game Tower Noel (thuần logic, không đụng DOM) để dễ test/cân bằng. */
export const CELL = 40, GW = 12, GH = 8, W = GW * CELL, H = GH * CELL, WAVES = 25, LIVES = 20;

export const TOWERS = {
  snow:  { name: "Pháo tuyết",  e: "❄️", cost: 50,  dmg: 11, range: 92,  rate: .65, kind: "single", desc: "Bắn đơn, ổn định" },
  candy: { name: "Kẹo gậy",     e: "🍭", cost: 90,  dmg: 8,  range: 112, rate: 1.0, kind: "pierce", desc: "Xuyên qua nhiều quái" },
  bell:  { name: "Chuông",      e: "🔔", cost: 70,  dmg: 2,  range: 82,  rate: 1.3, kind: "slow",   desc: "Làm chậm quái trong tầm" },
  tree:  { name: "Cây thông",   e: "🎄", cost: 130, dmg: 16, range: 105, rate: 1.5, kind: "splash", radius: 44, desc: "Bắn đèn, nổ lan" }
};
export const UNLOCK = { candy: 150, bell: 200, tree: 300 };      // POINT mở tháp
export const PERM_MAX = 10;
const BASE = { d: 30, r: 25, s: 35 };
export const upCost = (stat, lv) => Math.round(BASE[stat] * (1 + lv * .9));
export const permMul = (up, type) => ({
  dmg: 1 + .12 * (up[type + "_d"] || 0),
  range: 1 + .04 * (up[type + "_r"] || 0),
  rate: 1 + .06 * (up[type + "_s"] || 0)
});
export const owned = (up, type) => type === "snow" || (up[type + "_u"] || 0) > 0;
export const RUN_MAX = 5;
export const runUpCost = (type, lv) => Math.round(TOWERS[type].cost * .7 * (lv + 1));

export const ENEMIES = {
  snowman: { e: "⛄", hp: 1,   spd: 40, s: 30 },
  imp:     { e: "🧌", hp: .7,  spd: 64, s: 30 },
  yeti:    { e: "🐻‍❄️", hp: 3.2, spd: 28, s: 38 },
  mini:    { e: "🦣", hp: 26,  spd: 24, s: 54, boss: 1 },
  mini2:   { e: "🦣", hp: 48,  spd: 24, s: 60, boss: 1 },
  boss:    { e: "🧌", hp: 70,  spd: 22, s: 72, boss: 1 }
};

/* 3 mẫu đường đi (toạ độ ô), lật ngang/dọc cho các màn sau */
const LAYOUTS = [
  [[-1, 1], [9, 1], [9, 3], [2, 3], [2, 6], [12, 6]],
  [[-1, 6], [3, 6], [3, 1], [7, 1], [7, 5], [11, 5], [11, 2], [12, 2]],
  [[-1, 0], [10, 0], [10, 6], [1, 6], [1, 2], [7, 2], [7, 4], [12, 4]]
];
export const LEVEL_NAMES = ["Rừng thông tuyết", "Hồ băng", "Đồi kẹo", "Làng Noel", "Hang băng", "Núi Bắc Cực", "Cánh đồng sao", "Lâu đài băng", "Hang ổ Grinch"];

export function buildPath(level) {
  let pts = LAYOUTS[(level - 1) % 3].map(p => p.slice());
  const g = Math.floor((level - 1) / 3);
  if (g === 1) pts = pts.map(p => [GW - 1 - p[0], p[1]]);
  if (g === 2) pts = pts.map(p => [p[0], GH - 1 - p[1]]);
  const px = pts.map(p => [p[0] * CELL + CELL / 2, p[1] * CELL + CELL / 2]);
  const segs = []; let len = 0;
  for (let i = 0; i < px.length - 1; i++) { const l = Math.hypot(px[i + 1][0] - px[i][0], px[i + 1][1] - px[i][1]); segs.push(l); len += l; }
  const blocked = new Set();
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let k = 0; k <= n; k++) { const cx = a[0] + Math.sign(b[0] - a[0]) * k, cy = a[1] + Math.sign(b[1] - a[1]) * k; if (cx >= 0 && cx < GW && cy >= 0 && cy < GH) blocked.add(cx + "," + cy); }
  }
  return { px, segs, len, blocked };
}
function posAt(path, d) {
  let i = 0; while (i < path.segs.length - 1 && d > path.segs[i]) { d -= path.segs[i]; i++; }
  const t = Math.min(1, d / path.segs[i]), a = path.px[i], b = path.px[i + 1];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export const HP_BASE = 70, LV_HP = .7;
export const waveHpMul = (w, level) => Math.pow(1.1, w - 1) * (1 + LV_HP * (level - 1) * Math.min(1, (w + 4) / 16));
export function waveList(w) {
  const l = [], n = 8 + Math.floor(w * 1.1);
  for (let i = 0; i < n; i++) { let t = "snowman"; if (w >= 3 && i % 3 === 1) t = "imp"; if (w >= 6 && i % 5 === 4) t = "yeti"; l.push(t); }
  if (w === 10) l.push("mini"); if (w === 20) l.push("mini2"); if (w === WAVES) l.push("boss");
  return l;
}

export function createGame(level, up, saved) {
  const path = buildPath(level);
  const g = {
    level, up: up || {}, path, wave: 0, lives: LIVES, gold: 150 + level * 40, towers: [], enemies: [], fx: [], queue: [], qt: 0,
    waveActive: false, leaked: 0, over: null, ptsRun: 0, nid: 1, time: 0, events: []
  };
  if (saved) {
    g.wave = saved.wave; g.lives = saved.lives; g.gold = saved.gold; g.ptsRun = saved.ptsRun || 0;
    g.towers = (saved.towers || []).map(t => mkTower(g, t[0], t[1], t[2], t[3] || 0));
  }
  return g;
}
function mkTower(g, type, cx, cy, lv) { return { id: g.nid++, type, cx, cy, x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2, lv, cd: 0, spent: TOWERS[type].cost }; }
export const serialize = (g) => ({ level: g.level, wave: g.wave, lives: g.lives, gold: g.gold, ptsRun: g.ptsRun, towers: g.towers.map(t => [t.type, t.cx, t.cy, t.lv]) });

export function canPlace(g, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return false;
  if (g.path.blocked.has(cx + "," + cy)) return false;
  return !g.towers.some(t => t.cx === cx && t.cy === cy);
}
export function placeTower(g, type, cx, cy) {
  if (!owned(g.up, type) || !canPlace(g, cx, cy)) return null;
  const c = TOWERS[type].cost; if (g.gold < c) return null;
  g.gold -= c; const t = mkTower(g, type, cx, cy, 0); g.towers.push(t); return t;
}
export function upgradeTower(g, id) {
  const t = g.towers.find(x => x.id === id); if (!t || t.lv >= RUN_MAX) return false;
  const c = runUpCost(t.type, t.lv); if (g.gold < c) return false;
  g.gold -= c; t.lv++; t.spent += c; return true;
}
export function sellTower(g, id) {
  const i = g.towers.findIndex(x => x.id === id); if (i < 0) return 0;
  const v = Math.floor(g.towers[i].spent * .6); g.gold += v; g.towers.splice(i, 1); return v;
}
export function stats(g, t) {
  const b = TOWERS[t.type], m = permMul(g.up, t.type);
  return { dmg: b.dmg * m.dmg * (1 + .6 * t.lv), range: b.range * m.range * (1 + .06 * t.lv), cd: b.rate / (m.rate * (1 + .08 * t.lv)) };
}

export function startWave(g) {
  if (g.waveActive || g.over || g.wave >= WAVES) return false;
  g.wave++; g.waveActive = true; g.leaked = 0;
  const gap = Math.max(.35, .75 - g.wave * .012);
  g.queue = waveList(g.wave).map((type, i) => ({ type, at: i * gap }));
  g.qt = 0; return true;
}
function spawn(g, type) {
  const d = ENEMIES[type], hp = HP_BASE * d.hp * waveHpMul(g.wave, g.level);
  g.enemies.push({ id: g.nid++, type, hp, max: hp, spd: d.spd, d: 0, slowT: 0, x: g.path.px[0][0], y: g.path.px[0][1], boss: !!d.boss, rw: Math.max(1, Math.round(hp * .1)) });
}
export function step(g, dt) {
  if (g.over) return;
  g.time += dt;
  if (g.waveActive) {
    g.qt += dt;
    while (g.queue.length && g.queue[0].at <= g.qt) spawn(g, g.queue.shift().type);
  }
  for (const e of g.enemies) {
    if (e.slowT > 0) e.slowT -= dt;
    e.d += e.spd * (e.slowT > 0 ? .55 : 1) * dt;
    const p = posAt(g.path, Math.min(e.d, g.path.len - .01)); e.x = p[0]; e.y = p[1];
    if (e.d >= g.path.len) { e.gone = 1; g.leaked++; g.lives -= e.boss ? 5 : 1; g.events.push({ k: "leak" }); }
  }
  g.enemies = g.enemies.filter(e => !e.gone);
  for (const t of g.towers) {
    t.cd -= dt; if (t.cd > 0) continue;
    const s = stats(g, t), kind = TOWERS[t.type].kind;
    let tgt = null;
    for (const e of g.enemies) { if (Math.hypot(e.x - t.x, e.y - t.y) <= s.range && (!tgt || e.d > tgt.d)) tgt = e; }
    if (!tgt) { t.cd = 0; continue; }
    t.cd = s.cd;
    if (kind === "single") { hit(g, tgt, s.dmg); g.fx.push({ k: "line", x0: t.x, y0: t.y, x1: tgt.x, y1: tgt.y, life: .12, c: "#e0f2fe" }); }
    else if (kind === "pierce") {
      const dx = tgt.x - t.x, dy = tgt.y - t.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      for (const e of g.enemies.slice()) { const ex = e.x - t.x, ey = e.y - t.y, a = ex * ux + ey * uy; if (a < 0 || a > s.range) continue; if (Math.abs(ex * uy - ey * ux) <= 16) hit(g, e, s.dmg); }
      g.fx.push({ k: "line", x0: t.x, y0: t.y, x1: t.x + ux * s.range, y1: t.y + uy * s.range, life: .15, c: "#fca5a5", w: 4 });
    } else if (kind === "splash") {
      for (const e of g.enemies.slice()) if (Math.hypot(e.x - tgt.x, e.y - tgt.y) <= TOWERS.tree.radius) hit(g, e, s.dmg);
      g.fx.push({ k: "boom", x: tgt.x, y: tgt.y, r: TOWERS.tree.radius, life: .25, c: "#fde68a" });
    } else if (kind === "slow") {
      for (const e of g.enemies.slice()) if (Math.hypot(e.x - t.x, e.y - t.y) <= s.range) { e.slowT = 1.4; hit(g, e, s.dmg); }
      g.fx.push({ k: "ring", x: t.x, y: t.y, r: s.range, life: .35, c: "#7dd3fc" });
    }
  }
  g.enemies = g.enemies.filter(e => e.hp > 0 || (g.gold += e.rw, g.events.push({ k: "kill" }), false));
  for (const f of g.fx) f.life -= dt; g.fx = g.fx.filter(f => f.life > 0);
  if (g.lives <= 0) { g.lives = 0; g.over = "lose"; g.waveActive = false; return; }
  if (g.waveActive && !g.queue.length && !g.enemies.length) {
    g.waveActive = false;
    const pts = Math.floor(3 + g.wave * .8) + (g.leaked === 0 ? 3 : 0);
    g.ptsRun += pts; g.gold += 20 + g.wave * 3; g.events.push({ k: "clear", wave: g.wave, pts });
    if (g.wave >= WAVES) { const bonus = 200 + 40 * g.level; g.ptsRun += bonus; g.over = "win"; g.events.push({ k: "win", bonus }); }
  }
}
function hit(g, e, dmg) { e.hp -= dmg; }
