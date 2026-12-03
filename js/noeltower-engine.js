/* noeltower-engine.js — lõi game Tower Noel (thuần logic, không đụng DOM) để dễ test/cân bằng.
   v2: giới hạn số unit, 3 unit khởi đầu TINH NHUỆ (miễn phí, mạnh hơn unit mua), cấp tối đa 8,
   chế độ nhắm mục tiêu, sự kiện/hiệu ứng cho phần vẽ. */
export const CELL = 40, GW = 12, GH = 8, W = GW * CELL, H = GH * CELL, WAVES = 25, LIVES = 20;

export const TOWERS = {
  snow:  { name: "Pháo tuyết",  e: "❄️", cost: 50,  dmg: 11, range: 92,  rate: .65, kind: "single", limit: 6, crit: .08, desc: "Bắn đơn, ổn định, có thể chí mạng" },
  candy: { name: "Kẹo gậy",     e: "🍭", cost: 90,  dmg: 8,  range: 112, rate: 1.0, kind: "pierce", limit: 4, desc: "Xuyên qua nhiều quái" },
  bell:  { name: "Chuông",      e: "🔔", cost: 70,  dmg: 2,  range: 82,  rate: 1.3, kind: "slow",   limit: 3, desc: "Làm chậm quái trong tầm" },
  tree:  { name: "Cây thông",   e: "🎄", cost: 130, dmg: 16, range: 105, rate: 1.5, kind: "splash", radius: 44, limit: 4, desc: "Bắn đèn, nổ lan" }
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

/* ── giới hạn đội hình ── */
export const BASE_CAP = 10, CAP_UP_MAX = 5;
export const unitCap = (up) => BASE_CAP + Math.min(CAP_UP_MAX, Number(up && up.cap_x) || 0);
export const capUpCost = (lv) => 200 * (lv + 1);               // POINT nâng sức chứa đội hình vĩnh viễn

/* ── unit khởi đầu tinh nhuệ ── */
export const STARTERS = 3;
export const ELITE = { dmg: 1.5, range: 1.12, rate: 1.2 };

/* ── nâng cấp trong ván ── */
export const RUN_MAX = 7;                                      // 8 cấp (Lv1 → Lv8)
export const MAX_BONUS = 1.25;                                 // cấp tối đa: +25% sát thương
export const runUpCost = (type, lv) => Math.round(TOWERS[type].cost * .7 * (lv + 1));
export const MODES = ["Đầu hàng", "Cuối hàng", "Mạnh nhất", "Gần nhất"];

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

export const HP_BASE = 70, LV_HP = 1.0;
export const waveHpMul = (w, level) => Math.pow(1.1, w - 1) * (1 + LV_HP * (level - 1) * Math.min(1, (w + 4) / 16));
export function waveList(w) {
  const l = [], n = 8 + Math.floor(w * 1.1);
  for (let i = 0; i < n; i++) { let t = "snowman"; if (w >= 3 && i % 3 === 1) t = "imp"; if (w >= 6 && i % 5 === 4) t = "yeti"; l.push(t); }
  if (w === 10) l.push("mini"); if (w === 20) l.push("mini2"); if (w === WAVES) l.push("boss");
  return l;
}

const FXMAX = 220;
function fx(g, o) { if (g.fx.length < FXMAX || o.k === "lvl" || o.k === "coin") { o.max = o.life; g.fx.push(o); } }

export function createGame(level, up, saved) {
  const path = buildPath(level);
  const g = {
    level, up: up || {}, path, wave: 0, lives: LIVES, gold: 150 + level * 40, towers: [], enemies: [], fx: [], queue: [], qt: 0,
    waveActive: false, leaked: 0, over: null, ptsRun: 0, nid: 1, time: 0, events: [], starters: STARTERS, shake: 0, kills: 0
  };
  if (saved) {
    g.wave = saved.wave; g.lives = saved.lives; g.gold = saved.gold; g.ptsRun = saved.ptsRun || 0;
    g.starters = saved.starters == null ? 0 : saved.starters;           // ván lưu cũ (v1) không có lính khởi đầu
    g.towers = (saved.towers || []).map(t => mkTower(g, t[0], t[1], t[2], t[3] || 0, !!t[4], t[5] || 0, t[6]));
  }
  return g;
}
function mkTower(g, type, cx, cy, lv, elite, mode, spent) {
  return { id: g.nid++, type, cx, cy, x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2, lv, cd: 0, elite: !!elite, mode: mode || 0,
    spent: spent == null ? (elite ? 0 : TOWERS[type].cost) : spent, kills: 0, born: 0, aim: 0 };
}
export const serialize = (g) => ({ level: g.level, wave: g.wave, lives: g.lives, gold: g.gold, ptsRun: g.ptsRun, starters: g.starters,
  towers: g.towers.map(t => [t.type, t.cx, t.cy, t.lv, t.elite ? 1 : 0, t.mode, t.spent]) });

export function canPlace(g, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return false;
  if (g.path.blocked.has(cx + "," + cy)) return false;
  return !g.towers.some(t => t.cx === cx && t.cy === cy);
}
export const countOf = (g, type) => g.towers.reduce((n, t) => n + (t.type === type ? 1 : 0), 0);
/* Lý do không mua được 1 tháp loại `type` (null = được). Không kiểm tra ô. */
export function buyBlock(g, type) {
  if (!owned(g.up, type)) return "own";
  if (g.towers.length >= unitCap(g.up)) return "cap";
  if (countOf(g, type) >= TOWERS[type].limit) return "limit";
  if (g.starters <= 0 && g.gold < TOWERS[type].cost) return "gold";
  return null;
}
export function placeTower(g, type, cx, cy) {
  if (buyBlock(g, type) || !canPlace(g, cx, cy)) return null;
  const free = g.starters > 0;
  if (free) g.starters--; else g.gold -= TOWERS[type].cost;
  const t = mkTower(g, type, cx, cy, 0, free, 0); t.born = g.time; g.towers.push(t);
  fx(g, { k: "place", x: t.x, y: t.y, life: .5, elite: free });
  return t;
}
export function upgradeTower(g, id) {
  const t = g.towers.find(x => x.id === id); if (!t || t.lv >= RUN_MAX) return false;
  const c = runUpCost(t.type, t.lv); if (g.gold < c) return false;
  g.gold -= c; t.lv++; t.spent += c;
  fx(g, { k: "lvl", x: t.x, y: t.y, life: 1, lv: t.lv, max_: t.lv >= RUN_MAX });
  g.events.push({ k: "lvl", id: t.id, lv: t.lv });
  return true;
}
export const sellValue = (t) => Math.floor(t.spent * .6);
export function sellTower(g, id) {
  const i = g.towers.findIndex(x => x.id === id); if (i < 0) return 0;
  const t = g.towers[i], v = sellValue(t); g.gold += v; g.towers.splice(i, 1);
  fx(g, { k: "place", x: t.x, y: t.y, life: .4, sell: 1 });
  return v;
}
export function cycleMode(g, id) { const t = g.towers.find(x => x.id === id); if (t) t.mode = (t.mode + 1) % MODES.length; return t ? t.mode : 0; }

/* chỉ số tháp ở cấp lv (dùng cả để xem trước cấp kế tiếp) */
export function calc(g, type, lv, elite) {
  const b = TOWERS[type], m = permMul(g.up, type), e = elite ? ELITE : { dmg: 1, range: 1, rate: 1 }, mx = lv >= RUN_MAX ? MAX_BONUS : 1;
  return {
    dmg: b.dmg * m.dmg * (1 + .6 * lv) * e.dmg * mx,
    range: b.range * m.range * (1 + .06 * lv) * e.range,
    cd: b.rate / (m.rate * (1 + .08 * lv) * e.rate),
    radius: (b.radius || 0) * (1 + .04 * lv),
    slow: lv >= RUN_MAX ? .45 : .55
  };
}
export const stats = (g, t) => calc(g, t.type, t.lv, t.elite);

export function startWave(g) {
  if (g.waveActive || g.over || g.wave >= WAVES) return false;
  g.wave++; g.waveActive = true; g.leaked = 0;
  const gap = Math.max(.35, .75 - g.wave * .012);
  g.queue = waveList(g.wave).map((type, i) => ({ type, at: i * gap }));
  g.qt = 0; g.events.push({ k: "wave", wave: g.wave, boss: g.wave % 5 === 0 && (g.wave === 10 || g.wave === 20 || g.wave === WAVES) });
  return true;
}
function spawn(g, type) {
  const d = ENEMIES[type], hp = HP_BASE * d.hp * waveHpMul(g.wave, g.level);
  g.enemies.push({ id: g.nid++, type, hp, max: hp, spd: d.spd, d: 0, slowT: 0, slowF: .55, x: g.path.px[0][0], y: g.path.px[0][1], vx: 1, hf: 0, age: 0, ph: Math.random() * 6.283, boss: !!d.boss, rw: Math.max(1, Math.round(hp * .1)) });
}

function pick(g, t, s) {
  let tgt = null, best = 0;
  const m = t.mode;
  for (const e of g.enemies) {
    const dist = Math.hypot(e.x - t.x, e.y - t.y); if (dist > s.range) continue;
    const v = m === 0 ? e.d : m === 1 ? -e.d : m === 2 ? e.hp : -dist;
    if (!tgt || v > best) { tgt = e; best = v; }
  }
  return tgt;
}
function hit(g, e, dmg, crit) {
  e.hp -= dmg; e.hf = .09;
  if (g.fx.length < 150) fx(g, { k: "num", x: e.x + (Math.random() - .5) * 10, y: e.y - 14, v: dmg, crit: !!crit, life: .65 });
}

export function step(g, dt) {
  if (g.over) return;
  g.time += dt; if (g.shake > 0) g.shake = Math.max(0, g.shake - dt);
  if (g.waveActive) {
    g.qt += dt;
    while (g.queue.length && g.queue[0].at <= g.qt) spawn(g, g.queue.shift().type);
  }
  for (const e of g.enemies) {
    e.age += dt; if (e.hf > 0) e.hf -= dt;
    if (e.slowT > 0) e.slowT -= dt;
    const px = e.x;
    e.d += e.spd * (e.slowT > 0 ? e.slowF : 1) * dt;
    const p = posAt(g.path, Math.min(e.d, g.path.len - .01)); e.x = p[0]; e.y = p[1];
    if (Math.abs(e.x - px) > .01) e.vx = e.x > px ? 1 : -1;
    if (e.d >= g.path.len) { e.gone = 1; g.leaked++; g.lives -= e.boss ? 5 : 1; g.shake = Math.max(g.shake, e.boss ? .5 : .22); g.events.push({ k: "leak", boss: e.boss }); fx(g, { k: "leak", x: Math.min(W - 10, e.x), y: e.y, life: .5 }); }
  }
  g.enemies = g.enemies.filter(e => !e.gone);
  for (const t of g.towers) {
    t.cd -= dt; if (t.cd > 0) continue;
    const s = stats(g, t), def = TOWERS[t.type], kind = def.kind;
    const tgt = pick(g, t, s);
    if (!tgt) { t.cd = 0; continue; }
    t.cd = s.cd; t.aim = Math.atan2(tgt.y - t.y, tgt.x - t.x); t.fired = g.time;
    if (kind === "single") {
      const crit = Math.random() < (def.crit || 0) + (t.lv >= RUN_MAX ? .08 : 0);
      hit(g, tgt, s.dmg * (crit ? 2 : 1), crit);
      fx(g, { k: "shot", t: t.type, x0: t.x, y0: t.y, x1: tgt.x, y1: tgt.y, life: .13, crit });
    } else if (kind === "pierce") {
      const dx = tgt.x - t.x, dy = tgt.y - t.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      for (const e of g.enemies) { const ex = e.x - t.x, ey = e.y - t.y, a = ex * ux + ey * uy; if (a < 0 || a > s.range) continue; if (Math.abs(ex * uy - ey * ux) <= 16) hit(g, e, s.dmg); }
      fx(g, { k: "beam", x0: t.x, y0: t.y, x1: t.x + ux * s.range, y1: t.y + uy * s.range, life: .2, lv: t.lv });
    } else if (kind === "splash") {
      for (const e of g.enemies) if (Math.hypot(e.x - tgt.x, e.y - tgt.y) <= s.radius) hit(g, e, s.dmg);
      fx(g, { k: "shot", t: "tree", x0: t.x, y0: t.y, x1: tgt.x, y1: tgt.y, life: .16 });
      fx(g, { k: "boom", x: tgt.x, y: tgt.y, r: s.radius, life: .38 });
    } else if (kind === "slow") {
      for (const e of g.enemies) if (Math.hypot(e.x - t.x, e.y - t.y) <= s.range) { e.slowT = 1.4; e.slowF = s.slow; hit(g, e, s.dmg); }
      fx(g, { k: "ring", x: t.x, y: t.y, r: s.range, life: .5 });
    }
  }
  /* quái chết: cộng kẹo, ghi hiệu ứng */
  let any = false;
  for (const e of g.enemies) if (e.hp <= 0) { any = true; break; }
  if (any) {
    const alive = [];
    for (const e of g.enemies) {
      if (e.hp > 0) { alive.push(e); continue; }
      g.gold += e.rw; g.kills++;
      g.events.push({ k: "kill", x: e.x, y: e.y, boss: e.boss });
      fx(g, { k: "die", x: e.x, y: e.y, e: e.type, boss: e.boss, life: e.boss ? .9 : .45 });
      fx(g, { k: "coin", x: e.x, y: e.y - 8, v: e.rw, life: .9 });
      if (e.boss) g.shake = Math.max(g.shake, .45);
    }
    g.enemies = alive;
  }
  for (const f of g.fx) f.life -= dt;
  if (g.fx.length) g.fx = g.fx.filter(f => f.life > 0);
  if (g.lives <= 0) { g.lives = 0; g.over = "lose"; g.waveActive = false; return; }
  if (g.waveActive && !g.queue.length && !g.enemies.length) {
    g.waveActive = false;
    const pts = Math.floor(3 + g.wave * .8) + (g.leaked === 0 ? 3 : 0);
    g.ptsRun += pts; g.gold += 20 + g.wave * 3; g.events.push({ k: "clear", wave: g.wave, pts, perfect: g.leaked === 0 });
    if (g.wave >= WAVES) { const bonus = 200 + 40 * g.level; g.ptsRun += bonus; g.over = "win"; g.events.push({ k: "win", bonus }); }
  }
}
