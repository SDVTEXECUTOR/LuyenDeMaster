/* noeltower-render.js — phần VẼ của Tower Noel (canvas 2D, sắc nét theo devicePixelRatio, nền được cache).
   createRenderer(canvas, T) → { resize(), setLevel(n), draw(g, ui, now) }
   ui = { selId, build, hover:[cx,cy]|null, buildErr:string|null } */
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const TAU = Math.PI * 2;

const THEMES = [
  { g: ["#e6f1ff", "#cfe3fb"], t: ["rgba(255,255,255,.6)", "rgba(255,255,255,.34)"], ts: "rgba(147,197,253,.35)", p: ["#6b4a2f", "#a47c58", "#cfa97f"], deco: ["pine", "tuft", "rock"], flake: "#fff", dark: 0 },
  { g: ["#d9f3ff", "#a5e0f7"], t: ["rgba(255,255,255,.55)", "rgba(255,255,255,.3)"], ts: "rgba(56,189,248,.35)", p: ["#2f7ea6", "#6fc0e6", "#c4ebfa"], deco: ["iceblock", "tuft", "crystal"], flake: "#fff", dark: 0 },
  { g: ["#ffe4ef", "#fbc9dd"], t: ["rgba(255,255,255,.6)", "rgba(255,255,255,.35)"], ts: "rgba(244,114,182,.35)", p: ["#9a3412", "#e58a3a", "#fbbf77"], deco: ["lolli", "cane", "tuft"], flake: "#fff", dark: 0 },
  { g: ["#fff4d6", "#f6dfae"], t: ["rgba(255,255,255,.6)", "rgba(255,255,255,.34)"], ts: "rgba(217,119,6,.28)", p: ["#57534e", "#a8a29e", "#ddd9d4"], deco: ["pine", "lamp", "tuft"], flake: "#fff", dark: 0 },
  { g: ["#16294a", "#0c1730"], t: ["rgba(147,197,253,.11)", "rgba(147,197,253,.05)"], ts: "rgba(147,197,253,.2)", p: ["#0b1220", "#334155", "#516176"], deco: ["crystal", "crystal", "rock"], flake: "#bae6fd", dark: 1 },
  { g: ["#dfe7f1", "#b9c6d8"], t: ["rgba(255,255,255,.55)", "rgba(255,255,255,.3)"], ts: "rgba(100,116,139,.3)", p: ["#3f4d63", "#94a3b8", "#d3dce8"], deco: ["rock", "pine", "tuft"], flake: "#fff", dark: 0 },
  { g: ["#1b1647", "#0d0a2b"], t: ["rgba(165,180,252,.1)", "rgba(165,180,252,.045)"], ts: "rgba(165,180,252,.2)", p: ["#262063", "#5559d6", "#a5b4fc"], deco: ["star", "star", "crystal"], flake: "#fde68a", dark: 1 },
  { g: ["#dbe4ff", "#b4c3f5"], t: ["rgba(255,255,255,.55)", "rgba(255,255,255,.3)"], ts: "rgba(99,102,241,.3)", p: ["#1e3a8a", "#5b8def", "#c3d6fb"], deco: ["iceblock", "crystal", "tuft"], flake: "#fff", dark: 0 },
  { g: ["#173d1f", "#0b1f10"], t: ["rgba(134,239,172,.085)", "rgba(134,239,172,.04)"], ts: "rgba(134,239,172,.18)", p: ["#16110d", "#443a32", "#7fb21b"], deco: ["slime", "rock", "slime"], flake: "#86efac", dark: 1, rise: 1 }
];
const TCOL = {
  snow: { a: "#7cc0ff", b: "#1d4ed8", glow: "#bfe0ff" }, candy: { a: "#ff8a9a", b: "#b91c1c", glow: "#ffd0d6" },
  bell: { a: "#ffe08a", b: "#a16207", glow: "#fff1b8" }, tree: { a: "#5eea8a", b: "#15803d", glow: "#c8ffd9" }
};

function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else { c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); } }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = (t) => 1 - (1 - t) * (1 - t);

export function createRenderer(canvas, T) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const bg = document.createElement("canvas"), bctx = bg.getContext("2d", { alpha: false });
  let S = 1, level = 1, theme = THEMES[0], flakes = [], lastNow = 0;
  const W = T.W, H = T.H, CELL = T.CELL;

  /* ---------- trang trí nền (chỉ vẽ 1 lần) ---------- */
  const DECO = {
    pine(c, x, y, s) { c.fillStyle = "#6b4a2f"; c.fillRect(x - 1.5 * s, y + 5 * s, 3 * s, 4 * s); c.fillStyle = "#166534"; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x, y - 8 * s + i * 5 * s); c.lineTo(x + (6 + i * 1.6) * s, y + 1 * s + i * 4.2 * s); c.lineTo(x - (6 + i * 1.6) * s, y + 1 * s + i * 4.2 * s); c.fill(); } c.fillStyle = "rgba(255,255,255,.85)"; c.beginPath(); c.moveTo(x, y - 8 * s); c.lineTo(x + 3 * s, y - 3.4 * s); c.lineTo(x - 3 * s, y - 3.4 * s); c.fill(); },
    tuft(c, x, y, s) { c.fillStyle = "rgba(255,255,255,.9)"; for (const [dx, dy, r] of [[-4, 1, 3.4], [0, -1, 4.2], [4, 1.5, 3]]) { c.beginPath(); c.ellipse(x + dx * s, y + dy * s, r * s, r * .7 * s, 0, 0, TAU); c.fill(); } },
    rock(c, x, y, s) { c.fillStyle = "rgba(0,0,0,.14)"; c.beginPath(); c.ellipse(x, y + 3 * s, 6 * s, 2 * s, 0, 0, TAU); c.fill(); c.fillStyle = "#8896ab"; c.beginPath(); c.ellipse(x, y, 5.5 * s, 4 * s, 0, 0, TAU); c.fill(); c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse(x - 1.5 * s, y - 1.6 * s, 3 * s, 1.5 * s, 0, 0, TAU); c.fill(); },
    crystal(c, x, y, s) { const g = c.createLinearGradient(x, y - 9 * s, x, y + 5 * s); g.addColorStop(0, "#e0f7ff"); g.addColorStop(1, "#38bdf8"); c.fillStyle = g; c.beginPath(); c.moveTo(x, y - 9 * s); c.lineTo(x + 4 * s, y - 1 * s); c.lineTo(x + 2 * s, y + 5 * s); c.lineTo(x - 2 * s, y + 5 * s); c.lineTo(x - 4 * s, y - 1 * s); c.fill(); c.fillStyle = "rgba(255,255,255,.7)"; c.fillRect(x - 1.2 * s, y - 6 * s, 1.4 * s, 6 * s); },
    iceblock(c, x, y, s) { c.fillStyle = "rgba(255,255,255,.65)"; rr(c, x - 6 * s, y - 4 * s, 12 * s, 9 * s, 2.5 * s); c.fill(); c.strokeStyle = "rgba(14,165,233,.45)"; c.lineWidth = s; c.stroke(); c.fillStyle = "rgba(255,255,255,.9)"; c.fillRect(x - 4 * s, y - 2.6 * s, 4 * s, 1.4 * s); },
    lolli(c, x, y, s) { c.fillStyle = "#fff"; c.fillRect(x - .8 * s, y, 1.6 * s, 8 * s); const g = c.createRadialGradient(x, y - 3 * s, 0, x, y - 3 * s, 6 * s); g.addColorStop(0, "#fff"); g.addColorStop(.35, "#f472b6"); g.addColorStop(1, "#be185d"); c.fillStyle = g; c.beginPath(); c.arc(x, y - 3 * s, 5.6 * s, 0, TAU); c.fill(); },
    cane(c, x, y, s) { c.lineCap = "round"; c.lineWidth = 3.2 * s; c.strokeStyle = "#fff"; c.beginPath(); c.moveTo(x, y + 8 * s); c.lineTo(x, y - 3 * s); c.arc(x + 3.4 * s, y - 3 * s, 3.4 * s, Math.PI, 0); c.stroke(); c.strokeStyle = "#ef4444"; c.setLineDash([2.2 * s, 2.2 * s]); c.stroke(); c.setLineDash([]); },
    lamp(c, x, y, s) { c.fillStyle = "#44403c"; c.fillRect(x - .9 * s, y - 4 * s, 1.8 * s, 12 * s); const g = c.createRadialGradient(x, y - 6 * s, 0, x, y - 6 * s, 9 * s); g.addColorStop(0, "rgba(253,224,71,.8)"); g.addColorStop(1, "rgba(253,224,71,0)"); c.fillStyle = g; c.beginPath(); c.arc(x, y - 6 * s, 9 * s, 0, TAU); c.fill(); c.fillStyle = "#fde047"; c.beginPath(); c.arc(x, y - 6 * s, 2.4 * s, 0, TAU); c.fill(); },
    star(c, x, y, s) { c.fillStyle = "rgba(253,230,138,.95)"; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 1.6 * s : 5 * s, a = i * Math.PI / 4; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); },
    slime(c, x, y, s) { c.fillStyle = "rgba(132,204,22,.5)"; c.beginPath(); c.ellipse(x, y, 8 * s, 4.4 * s, 0, 0, TAU); c.fill(); c.fillStyle = "rgba(190,242,100,.85)"; for (const [dx, dy, r] of [[-3, -1, 1.5], [2, 0, 2.2], [4, -2, 1.1]]) { c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, TAU); c.fill(); } }
  };

  function buildBg() {
    const c = bctx; c.setTransform(1, 0, 0, 1, 0, 0); c.setTransform(S, 0, 0, S, 0, 0);
    const th = theme, rnd = mulberry(level * 7919 + 13);
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, th.g[0]); gr.addColorStop(1, th.g[1]); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    const path = T.buildPath(level), P = path.px;
    /* ô nền */
    for (let x = 0; x < T.GW; x++) for (let y = 0; y < T.GH; y++) {
      if (path.blocked.has(x + "," + y)) continue;
      c.fillStyle = th.t[(x + y) & 1]; rr(c, x * CELL + 1.5, y * CELL + 1.5, CELL - 3, CELL - 3, 7); c.fill();
      c.strokeStyle = th.ts; c.lineWidth = .8; c.stroke();
      c.fillStyle = "rgba(255,255,255,.18)"; rr(c, x * CELL + 4, y * CELL + 3, CELL - 8, 3, 1.5); c.fill();
    }
    /* trang trí nhỏ ở góc ô trống */
    for (let x = 0; x < T.GW; x++) for (let y = 0; y < T.GH; y++) {
      if (path.blocked.has(x + "," + y) || rnd() > .5) continue;
      const k = th.deco[Math.floor(rnd() * th.deco.length)], cx = x * CELL + (rnd() < .5 ? 9 : CELL - 9), cy = y * CELL + (rnd() < .5 ? 12 : CELL - 9);
      c.globalAlpha = .9; DECO[k](c, cx, cy, .62 + rnd() * .12); c.globalAlpha = 1;
    }
    /* đường đi */
    const stroke = (col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); };
    c.lineJoin = "round"; c.lineCap = "round";
    c.save(); c.shadowColor = "rgba(0,0,0,.3)"; c.shadowBlur = 8; c.shadowOffsetY = 2; stroke(th.p[0], 36); c.restore();
    stroke(th.p[1], 31); stroke(th.p[2], 23);
    c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = 1.6; c.setLineDash([6, 8]); c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 130; i++) { const t = rnd() * path.len; let d = t, k = 0; while (k < path.segs.length - 1 && d > path.segs[k]) { d -= path.segs[k]; k++; } const u = d / path.segs[k], x = P[k][0] + (P[k + 1][0] - P[k][0]) * u + (rnd() - .5) * 20, y = P[k][1] + (P[k + 1][1] - P[k][1]) * u + (rnd() - .5) * 20; c.fillStyle = rnd() < .5 ? "rgba(0,0,0,.1)" : "rgba(255,255,255,.2)"; c.beginPath(); c.arc(x, y, .8 + rnd() * 1.2, 0, TAU); c.fill(); }
    /* vignette */
    const v = c.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, W * .66); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, th.dark ? "rgba(0,0,0,.42)" : "rgba(30,58,138,.13)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
  }

  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    let w = Math.max(240, Math.round(r.width * dpr)); w = Math.min(w, 1800);
    S = w / W; canvas.width = w; canvas.height = Math.round(H * S); bg.width = canvas.width; bg.height = canvas.height;
    buildBg();
  }
  function setLevel(n) {
    level = n; theme = THEMES[(n - 1) % THEMES.length]; resize();
    flakes = Array.from({ length: 34 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: .6 + Math.random() * 1.5, v: 8 + Math.random() * 14, p: Math.random() * TAU }));
  }

  /* ---------- tháp ---------- */
  function drawTower(c, t, ui, time, sel) {
    const col = TCOL[t.type], x = t.x, y = t.y, since = time - (t.fired || -9), rec = since < .14 ? 1 - since / .14 : 0, mx = t.lv >= T.RUN_MAX;
    const born = clamp((time - t.born) / .35, 0, 1), pop = t.born > 0 ? 1 + .35 * Math.sin(born * Math.PI) * (1 - born) + (born - 1) * .6 : 1;
    c.save(); c.translate(x, y); c.scale(pop, pop);
    /* hào quang tinh nhuệ / max cấp */
    if (t.elite || mx) {
      const pulse = .55 + .25 * Math.sin(time * 3 + t.id);
      const g = c.createRadialGradient(0, 0, 8, 0, 0, 27); g.addColorStop(0, t.elite ? "rgba(253,224,71,.0)" : "rgba(255,255,255,0)"); g.addColorStop(.7, t.elite ? `rgba(253,224,71,${.42 * pulse})` : `rgba(125,211,252,${.4 * pulse})`); g.addColorStop(1, "rgba(253,224,71,0)");
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 27, 0, TAU); c.fill();
    }
    c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(0, 12, 15, 5, 0, 0, TAU); c.fill();
    /* đế */
    const bgd = c.createLinearGradient(0, -16, 0, 16); bgd.addColorStop(0, col.a); bgd.addColorStop(1, col.b);
    c.fillStyle = bgd; c.beginPath(); c.arc(0, 0, 16.5, 0, TAU); c.fill();
    c.lineWidth = 2.2; c.strokeStyle = t.elite ? "#fde047" : "rgba(255,255,255,.85)"; c.stroke();
    c.fillStyle = "rgba(255,255,255,.28)"; c.beginPath(); c.ellipse(-3, -7, 9, 4.5, -.3, 0, TAU); c.fill();
    c.fillStyle = "rgba(255,255,255,.34)"; c.beginPath(); c.arc(0, -.5, 11.5, 0, TAU); c.fill();
    /* nòng súng xoay theo mục tiêu */
    if (t.type !== "bell") { c.save(); c.rotate(t.aim || 0); const L = 17 + rec * -3; c.fillStyle = "#1e293b"; rr(c, 4, -3.2, L, 6.4, 2.6); c.fill(); c.fillStyle = col.glow; rr(c, 5, -2, L - 3, 2, 1); c.fill(); c.restore(); }
    /* biểu tượng */
    const sh = t.type === "bell" ? Math.sin(time * 60) * 3 * rec : 0;
    c.font = `${21 + rec * 3}px ${EMOJI}`; c.fillStyle = "#000"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(T.TOWERS[t.type].e, sh, -1 + Math.sin(time * 2.2 + t.id) * .8);
    /* cấp: sao */
    const n = t.lv + 1;
    c.fillStyle = mx ? "#fde047" : "#fbbf24"; c.strokeStyle = "rgba(0,0,0,.45)"; c.lineWidth = .8;
    const sw = 5.2, sx0 = -((n - 1) * sw) / 2;
    for (let i = 0; i < n; i++) { const px = sx0 + i * sw, py = 17.5; c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 1.2 : 2.7, a = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); }
    if (t.elite) { c.font = `9px ${EMOJI}`; c.fillStyle = "#000"; c.fillText("✨", 13, -13); }
    if (mx) { c.font = `10px ${EMOJI}`; c.fillStyle = "#000"; c.fillText("👑", 0, -20); }
    c.restore();
    if (sel) { c.save(); c.strokeStyle = "#fde047"; c.lineWidth = 2; c.setLineDash([5, 4]); c.lineDashOffset = -time * 14; rr(c, t.cx * CELL + 2, t.cy * CELL + 2, CELL - 4, CELL - 4, 9); c.stroke(); c.restore(); }
  }

  /* ---------- quái ---------- */
  function drawEnemy(c, e, time) {
    const d = T.ENEMIES[e.type], sz = d.s, spawn = clamp(e.age / .3, 0, 1), sc = .4 + .6 * ease(spawn), bob = Math.sin(e.age * (e.boss ? 5 : 9) + e.ph) * (e.boss ? 1.6 : 2.2);
    c.save(); c.translate(e.x, e.y + bob); c.globalAlpha = spawn;
    c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.ellipse(0, sz * .42 - bob, sz * .38, sz * .12, 0, 0, TAU); c.fill();
    if (e.boss) { const p = .5 + .5 * Math.sin(time * 4), g = c.createRadialGradient(0, 0, sz * .2, 0, 0, sz * .85); g.addColorStop(0, "rgba(239,68,68,0)"); g.addColorStop(.7, `rgba(239,68,68,${.3 + .2 * p})`); g.addColorStop(1, "rgba(239,68,68,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, sz * .85, 0, TAU); c.fill(); }
    if (e.slowT > 0) { c.fillStyle = "rgba(125,211,252,.35)"; c.beginPath(); c.arc(0, 0, sz * .5, 0, TAU); c.fill(); }
    c.scale(sc * (e.vx > 0 ? -1 : 1), sc);                      // emoji mặc định nhìn sang trái → lật khi đi sang phải
    c.font = `${sz}px ${EMOJI}`; c.fillStyle = "#000"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(d.e, 0, 0);
    if (e.hf > 0) { c.globalAlpha = spawn * clamp(e.hf / .09, 0, 1) * .55; c.fillStyle = "#fff"; c.beginPath(); c.arc(0, 0, sz * .44, 0, TAU); c.fill(); }
    c.restore();
    if (e.slowT > 0) { c.font = `11px ${EMOJI}`; c.fillStyle = "#000"; c.textAlign = "center"; c.fillText("❄️", e.x + sz * .45, e.y - sz * .45); }
    if (e.boss) { c.font = `${sz * .42}px ${EMOJI}`; c.fillStyle = "#000"; c.textAlign = "center"; c.fillText("👑", e.x, e.y - sz * .62 + bob); }
    /* thanh máu */
    const w = Math.max(24, sz * .95), h = e.boss ? 6 : 4, bx = e.x - w / 2, by = e.y - sz / 2 - (e.boss ? 16 : 8), r = clamp(e.hp / e.max, 0, 1);
    if (r < 1 || e.boss) {
      c.fillStyle = "rgba(0,0,0,.55)"; rr(c, bx - 1, by - 1, w + 2, h + 2, 3); c.fill();
      c.fillStyle = r > .55 ? "#4ade80" : r > .28 ? "#facc15" : "#f87171"; rr(c, bx, by, Math.max(1.5, w * r), h, 2); c.fill();
    }
  }

  /* ---------- hiệu ứng ---------- */
  function drawFx(c, g, time) {
    c.save();
    for (const f of g.fx) {
      const p = 1 - f.life / f.max;                       // 0 → 1
      switch (f.k) {
        case "shot": {
          const tr = f.t === "tree", q = ease(clamp(p * 1.25, 0, 1)), x = f.x0 + (f.x1 - f.x0) * q, y = f.y0 + (f.y1 - f.y0) * q - (tr ? Math.sin(q * Math.PI) * 16 : 0);
          const col = tr ? "#fde68a" : f.crit ? "#fb923c" : "#e0f2fe";
          c.globalCompositeOperation = "lighter"; c.strokeStyle = col; c.globalAlpha = .55 * (1 - p); c.lineWidth = f.crit ? 4 : 2.4; c.lineCap = "round";
          const bx = f.x0 + (f.x1 - f.x0) * Math.max(0, q - .35), by = f.y0 + (f.y1 - f.y0) * Math.max(0, q - .35); c.beginPath(); c.moveTo(bx, by); c.lineTo(x, y); c.stroke();
          c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
          if (p < .85) { c.fillStyle = tr ? ((f.x0 | 0) & 1 ? "#fb7185" : "#fbbf24") : "#fff"; c.beginPath(); c.arc(x, y, f.crit ? 4.4 : tr ? 4 : 3.2, 0, TAU); c.fill(); c.strokeStyle = col; c.lineWidth = 1.2; c.stroke(); }
          else { const k = (p - .85) / .15; c.globalCompositeOperation = "lighter"; c.strokeStyle = col; c.lineWidth = 1.4; c.globalAlpha = 1 - k; for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 7, r0 = 3 + k * 4, r1 = 6 + k * 8; c.beginPath(); c.moveTo(f.x1 + Math.cos(a) * r0, f.y1 + Math.sin(a) * r0); c.lineTo(f.x1 + Math.cos(a) * r1, f.y1 + Math.sin(a) * r1); c.stroke(); } c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; }
          break;
        }
        case "beam": {
          const a = 1 - p, w = 7 + Math.min(f.lv, 7) * .7;
          c.globalCompositeOperation = "lighter"; c.lineCap = "round";
          c.strokeStyle = `rgba(251,113,133,${.5 * a})`; c.lineWidth = w * (1 + p * .4); c.beginPath(); c.moveTo(f.x0, f.y0); c.lineTo(f.x1, f.y1); c.stroke();
          c.strokeStyle = `rgba(255,255,255,${.95 * a})`; c.lineWidth = w * .38 * a; c.stroke();
          c.strokeStyle = `rgba(239,68,68,${.9 * a})`; c.lineWidth = 2.4; c.setLineDash([5, 5]); c.lineDashOffset = -p * 40; c.stroke(); c.setLineDash([]);
          c.globalCompositeOperation = "source-over"; break;
        }
        case "ring": {
          const r = f.r * ease(p), a = 1 - p; c.globalCompositeOperation = "lighter";
          c.strokeStyle = `rgba(125,211,252,${.85 * a})`; c.lineWidth = 3.5 * a + 1; c.beginPath(); c.arc(f.x, f.y, r, 0, TAU); c.stroke();
          c.strokeStyle = `rgba(253,230,138,${.6 * a})`; c.lineWidth = 1.6; c.beginPath(); c.arc(f.x, f.y, r * .82, 0, TAU); c.stroke();
          const gr = c.createRadialGradient(f.x, f.y, r * .6, f.x, f.y, r); gr.addColorStop(0, "rgba(125,211,252,0)"); gr.addColorStop(1, `rgba(125,211,252,${.2 * a})`); c.fillStyle = gr; c.beginPath(); c.arc(f.x, f.y, r, 0, TAU); c.fill();
          c.globalCompositeOperation = "source-over"; break;
        }
        case "boom": {
          const a = 1 - p, r = f.r * (.35 + .75 * ease(p)); c.globalCompositeOperation = "lighter";
          const gr = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, r); gr.addColorStop(0, `rgba(255,255,255,${.9 * a})`); gr.addColorStop(.3, `rgba(253,224,71,${.75 * a})`); gr.addColorStop(.7, `rgba(239,68,68,${.4 * a})`); gr.addColorStop(1, "rgba(239,68,68,0)");
          c.fillStyle = gr; c.beginPath(); c.arc(f.x, f.y, r, 0, TAU); c.fill();
          const cols = ["#fde047", "#fb7185", "#4ade80", "#60a5fa"];
          for (let i = 0; i < 9; i++) { const ang = i * TAU / 9 + f.x, d = r * (.5 + .7 * ease(p)); c.fillStyle = cols[i & 3]; c.globalAlpha = a; c.beginPath(); c.arc(f.x + Math.cos(ang) * d, f.y + Math.sin(ang) * d - p * 6, 2.1 * a + .5, 0, TAU); c.fill(); }
          c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; break;
        }
        case "die": {
          const a = 1 - p, n = f.boss ? 14 : 7, sz = f.boss ? 1.8 : 1;
          c.globalCompositeOperation = "lighter";
          for (let i = 0; i < n; i++) { const ang = i * TAU / n + 1.3, d = (6 + 20 * sz * ease(p)) * (.6 + (i % 3) * .25); c.fillStyle = i & 1 ? `rgba(224,242,254,${a})` : `rgba(255,255,255,${a})`; c.beginPath(); c.arc(f.x + Math.cos(ang) * d, f.y + Math.sin(ang) * d - p * 8, (3 - p * 2) * sz, 0, TAU); c.fill(); }
          c.strokeStyle = `rgba(255,255,255,${.7 * a})`; c.lineWidth = 2; c.beginPath(); c.arc(f.x, f.y, 6 + 22 * sz * ease(p), 0, TAU); c.stroke();
          c.globalCompositeOperation = "source-over"; break;
        }
        case "place": {
          const a = 1 - p; c.strokeStyle = f.sell ? `rgba(248,113,113,${a})` : f.elite ? `rgba(253,224,71,${a})` : `rgba(255,255,255,${a})`; c.lineWidth = 3 * a + .5;
          c.beginPath(); c.arc(f.x, f.y, 8 + 22 * ease(p), 0, TAU); c.stroke();
          if (f.elite) { c.fillStyle = `rgba(253,224,71,${a})`; for (let i = 0; i < 6; i++) { const ang = i * TAU / 6, d = 12 + 18 * ease(p); c.beginPath(); c.arc(f.x + Math.cos(ang) * d, f.y + Math.sin(ang) * d, 2.2 * a, 0, TAU); c.fill(); } }
          break;
        }
        case "lvl": {
          const a = 1 - p; c.globalCompositeOperation = "lighter";
          c.strokeStyle = `rgba(253,224,71,${a})`; c.lineWidth = 3.4 * a + .5; c.beginPath(); c.arc(f.x, f.y, 10 + 26 * ease(p), 0, TAU); c.stroke();
          c.fillStyle = `rgba(253,224,71,${a})`; for (let i = 0; i < 8; i++) { const ang = i * TAU / 8 + p * 2, d = 10 + 26 * ease(p); c.beginPath(); c.arc(f.x + Math.cos(ang) * d, f.y + Math.sin(ang) * d, 2.4 * a + .3, 0, TAU); c.fill(); }
          c.globalCompositeOperation = "source-over";
          c.globalAlpha = Math.min(1, a * 2); c.font = `800 10px Inter, system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.65)"; c.fillStyle = f.max_ ? "#fde047" : "#fff"; const ty = f.y - 22 - p * 18, tx = f.text || (f.max_ ? "MAX!" : "LEVEL UP!"); c.strokeText(tx, f.x, ty); c.fillText(tx, f.x, ty); c.globalAlpha = 1; break;
        }
        case "leak": { const a = 1 - p; c.fillStyle = `rgba(239,68,68,${.5 * a})`; c.beginPath(); c.arc(f.x, f.y, 10 + 24 * p, 0, TAU); c.fill(); break; }
      }
    }
    /* số sát thương + kẹo (vẽ sau cùng để nằm trên) */
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    for (const f of g.fx) {
      if (f.k !== "num" && f.k !== "coin") continue;
      const p = 1 - f.life / f.max, a = clamp(f.life / (f.max * .45), 0, 1);
      if (f.k === "num") {
        const big = f.crit; c.globalAlpha = a; c.font = `800 ${big ? 13 : 9}px Inter, system-ui, sans-serif`; c.lineWidth = 2.6; c.strokeStyle = "rgba(0,0,0,.7)"; c.fillStyle = big ? "#fb923c" : "#fff";
        const y = f.y - ease(p) * 16, s = big ? 1 + .35 * (1 - p) : 1, t = Math.round(f.v) + (big ? "!" : ""); c.save(); c.translate(f.x, y); c.scale(s, s); c.strokeText(t, 0, 0); c.fillText(t, 0, 0); c.restore();
      } else {
        c.globalAlpha = a; c.font = `800 10px Inter, system-ui, sans-serif`; c.lineWidth = 2.6; c.strokeStyle = "rgba(120,53,15,.85)"; c.fillStyle = "#fde047"; const y = f.y - ease(p) * 20, t = "+" + f.v + " 🍬"; c.strokeText(t, f.x, y); c.fillText(t, f.x, y);
      }
    }
    c.globalAlpha = 1; c.restore();
  }

  /* ---------- đích đến (xe tuần lộc) & cổng quái ---------- */
  function drawEnds(c, g, time) {
    const P = g.path.px, a = P[0], b = P[P.length - 1];
    const ex = clamp(b[0], 16, W - 16), ey = b[1], sx = clamp(a[0], 12, W - 12), sy = a[1];
    c.textAlign = "center"; c.textBaseline = "middle";
    /* cổng sinh quái */
    const sp = .6 + .4 * Math.sin(time * 3);
    const gr = c.createRadialGradient(sx, sy, 2, sx, sy, 26); gr.addColorStop(0, `rgba(168,85,247,${.55 * sp})`); gr.addColorStop(1, "rgba(168,85,247,0)"); c.fillStyle = gr; c.beginPath(); c.arc(sx, sy, 26, 0, TAU); c.fill();
    c.strokeStyle = `rgba(216,180,254,${.5 + .3 * sp})`; c.lineWidth = 2; c.beginPath(); c.arc(sx, sy, 13 + sp * 2, 0, TAU); c.stroke();
    /* đích */
    const gl = c.createRadialGradient(ex, ey, 2, ex, ey, 28); gl.addColorStop(0, "rgba(253,224,71,.5)"); gl.addColorStop(1, "rgba(253,224,71,0)"); c.fillStyle = gl; c.beginPath(); c.arc(ex, ey, 28, 0, TAU); c.fill();
    c.font = `24px ${EMOJI}`; c.fillStyle = "#000"; c.fillText("🛷", ex, ey + Math.sin(time * 2.4) * 1.5);
    c.font = `11px ${EMOJI}`; c.fillStyle = "#000"; c.fillText("🎁", ex - 11, ey + 11); c.fillText("🦌", ex + 12, ey - 14);
  }

  /* ---------- khung hình ---------- */
  function draw(g, ui, now) {
    const c = ctx, dt = Math.min(.1, (now - lastNow) / 1000 || 0); lastNow = now;
    const time = g.time;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bg, 0, 0);
    let sx = 0, sy = 0; if (g.shake > 0) { const m = g.shake * 9; sx = (Math.random() - .5) * m; sy = (Math.random() - .5) * m; }
    c.setTransform(S, 0, 0, S, sx * S, sy * S);
    /* tuyết / sao / tàn lửa nền */
    c.fillStyle = theme.flake;
    for (const f of flakes) {
      if (theme.rise) { f.y -= f.v * dt * .8; if (f.y < -4) { f.y = H + 4; f.x = Math.random() * W; } } else { f.y += f.v * dt; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; } }
      f.x += Math.sin(now / 900 + f.p) * .12; c.globalAlpha = theme.rise || theme.dark ? .5 + .4 * Math.sin(now / 400 + f.p) : .75; c.beginPath(); c.arc(f.x, f.y, f.r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    drawEnds(c, g, time);
    /* ô có thể xây khi đang chọn tháp */
    if (ui.build) {
      const pa = .1 + .07 * Math.sin(now / 280); c.fillStyle = ui.buildErr ? `rgba(248,113,113,${pa})` : `rgba(74,222,128,${pa + .06})`;
      for (let x = 0; x < T.GW; x++) for (let y = 0; y < T.GH; y++) if (T.canPlace(g, x, y)) { rr(c, x * CELL + 2.5, y * CELL + 2.5, CELL - 5, CELL - 5, 7); c.fill(); }
    }
    const sel = g.towers.find(x => x.id === ui.selId);
    if (sel) { const s = T.stats(g, sel), gr = c.createRadialGradient(sel.x, sel.y, s.range * .3, sel.x, sel.y, s.range); gr.addColorStop(0, "rgba(96,165,250,.04)"); gr.addColorStop(1, "rgba(96,165,250,.24)"); c.fillStyle = gr; c.strokeStyle = "rgba(37,99,235,.8)"; c.lineWidth = 1.6; c.beginPath(); c.arc(sel.x, sel.y, s.range, 0, TAU); c.fill(); c.stroke(); }
    if (ui.hover && ui.build) {
      const [hx, hy] = ui.hover, ok = T.canPlace(g, hx, hy) && !ui.buildErr, cx = hx * CELL + CELL / 2, cy = hy * CELL + CELL / 2;
      if (hx >= 0 && hy >= 0 && hx < T.GW && hy < T.GH) {
        const d = T.TOWERS[ui.build], elite = g.starters > 0, s = T.calc(g, ui.build, 0, elite);
        c.fillStyle = ok ? "rgba(34,197,94,.14)" : "rgba(239,68,68,.16)"; c.strokeStyle = ok ? "rgba(22,163,74,.85)" : "rgba(220,38,38,.8)"; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, s.range, 0, TAU); c.fill(); c.stroke();
        c.globalAlpha = ok ? .85 : .45; c.font = `22px ${EMOJI}`; c.fillStyle = "#000"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(d.e, cx, cy); c.globalAlpha = 1;
        c.strokeStyle = ok ? "#22c55e" : "#ef4444"; c.lineWidth = 2; rr(c, hx * CELL + 2, hy * CELL + 2, CELL - 4, CELL - 4, 9); c.stroke();
      }
    }
    /* tháp & quái theo thứ tự y để chồng đúng */
    const ts = g.towers.slice().sort((a, b) => a.y - b.y); for (const t of ts) drawTower(c, t, ui, time, t.id === ui.selId);
    const es = g.enemies.length > 1 ? g.enemies.slice().sort((a, b) => a.y - b.y) : g.enemies; for (const e of es) drawEnemy(c, e, time);
    drawFx(c, g, time);
    /* vạch đỏ khi bị mất mạng */
    if (g.shake > .15 && g.lives < 8) { c.fillStyle = `rgba(239,68,68,${Math.min(.28, g.shake * .5)})`; c.fillRect(0, 0, W, H); }
  }
  return { resize, setLevel, draw, get scale() { return S; } };
}
