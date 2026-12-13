/* unlock-cutscene.js — CUTSCENE MỞ KHOÁ (dùng chung: khoá môn + khoá web)
   playUnlock({ kind:"subject"|"web", name, icon, until, skipCountdown, preview, onDone })
   - kind "subject": đếm ngược 30s → cây búa giáng xuống đập vỡ ổ khoá + xích → môn học sáng lên.
   - kind "web"    : đếm ngược 30s → đám đông học sinh đẩy cánh cửa lớn mở tung → ánh sáng tràn ra.
   - until (ms)    : mốc mở khoá thật. Đang đếm ngược mà người dùng mới vào trang vẫn chạy tiếp đúng giờ.
   - skipCountdown : bỏ phần đếm ngược, diễn thẳng đoạn phá khoá (dùng khi admin bấm mở tay lúc học sinh đang xem).
   - onDone(reason): "done" (đã diễn xong → trang được phép hiện nội dung) | "skip" (người dùng bấm Bỏ qua khi đang đếm ngược).
   Trả về { release(), stop(), seek(giây), seekCount(giâyCònLại) } — seek* chỉ để thử/chụp hình.
   Vẽ hoàn toàn bằng canvas (không ảnh, không thư viện). Âm thanh tổng hợp bằng WebAudio, lỗi âm thanh => im lặng. */

const VW = 430, VH = 820, TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeIn = (t) => Math.pow(clamp(t), 3);
const easeIO = (t) => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeBack = (t) => { t = clamp(t); const k = 1.70158; return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2); };
const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FONT = 'Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const pad2 = (n) => String(n).padStart(2, "0");

function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function shade(hex, k) { /* k<0 tối đi, k>0 sáng lên */
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")";
}
function text(c, s, x, y, size, weight, color, align, font) {
  c.font = weight + " " + size + "px " + (font || FONT); c.fillStyle = color; c.textAlign = align || "center"; c.textBaseline = "middle"; c.fillText(s, x, y);
}
function fitText(c, s, x, y, maxW, size, weight, color) {
  let z = size; c.font = weight + " " + z + "px " + FONT;
  while (z > 12 && c.measureText(s).width > maxW) { z -= 1; c.font = weight + " " + z + "px " + FONT; }
  text(c, s, x, y, z, weight, color);
}

/* ───────────── Âm thanh tổng hợp ───────────── */
function makeSfx() {
  let ac = null, dead = false;
  const ctx = () => {
    if (dead) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { dead = true; return null; } }
    if (ac.state === "suspended") ac.resume().catch(() => {});
    return ac;
  };
  const tone = (f0, f1, dur, type, vol, delay) => {
    const a = ctx(); if (!a) return; const t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  };
  const noise = (dur, vol, freq, type, delay) => {
    const a = ctx(); if (!a) return; const n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = a.createGain(), t = a.currentTime + (delay || 0); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t);
  };
  const safe = (fn) => (...a) => { try { fn(...a); } catch (e) {} };
  return {
    tick: safe((p) => tone(620 + p * 45, 620 + p * 45, 0.09, "sine", 0.1)),
    swoosh: safe(() => { noise(0.28, 0.16, 900, "bandpass"); tone(300, 90, 0.25, "sine", 0.08); }),
    hit: safe(() => { tone(140, 38, 0.5, "sine", 0.5); noise(0.18, 0.35, 220, "lowpass"); noise(0.7, 0.22, 3200, "highpass", 0.03); tone(1900, 700, 0.25, "triangle", 0.07, 0.02); }),
    bang: safe(() => { tone(90, 50, 0.18, "sine", 0.22); noise(0.1, 0.12, 400, "lowpass"); }),
    snap: safe(() => { noise(0.3, 0.3, 1800, "highpass"); tone(120, 40, 0.45, "sawtooth", 0.18); }),
    creak: safe(() => { tone(110, 190, 0.9, "sawtooth", 0.05); tone(95, 150, 0.9, "square", 0.03, 0.05); }),
    roar: safe(() => { noise(1.6, 0.14, 700, "bandpass"); noise(1.2, 0.08, 1500, "bandpass", 0.2); }),
    chime: safe(() => { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.55, "sine", 0.13, i * 0.1)); }),
    close: safe(() => { dead = true; if (ac) ac.close().catch(() => {}); })
  };
}

/* ───────────── Cutscene ───────────── */
export function playUnlock(o) {
  o = o || {};
  const kind = o.kind === "web" ? "web" : "subject";
  const until = Number(o.until) || 0;
  const reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const name = String(o.name || (kind === "web" ? "Luyện Đề Master" : "Môn học"));
  const icon = o.icon || "📚";
  const DUR = kind === "web" ? 5.8 : 5.4;
  const sfx = makeSfx();

  const root = document.createElement("div");
  root.id = "ldmCs"; root.setAttribute("role", "alertdialog"); root.setAttribute("aria-label", kind === "web" ? "Web sắp mở cửa" : "Sắp mở khoá môn học");
  root.style.cssText = "position:fixed;inset:0;z-index:2147483400;background:#050816;touch-action:none;opacity:0;transition:opacity .4s ease;overflow:hidden";
  const cv = document.createElement("canvas"); cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  const skip = document.createElement("button");
  skip.type = "button"; skip.textContent = "Bỏ qua ›";
  skip.style.cssText = "position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:12px;z-index:2;font:700 .8rem " + FONT + ";color:#cbd5e1;background:rgba(15,23,42,.55);border:1px solid rgba(148,163,184,.3);border-radius:99px;padding:7px 14px;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);transform:none;box-shadow:none;transition:none;margin:0;width:auto;height:auto;line-height:1.2";
  root.appendChild(cv); root.appendChild(skip); document.body.appendChild(root);
  requestAnimationFrame(() => { root.style.opacity = "1"; });
  const c = cv.getContext("2d");

  let cw = 0, ch = 0, dpr = 1, S = 1, offX = 0, offY = 0;
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1); cw = window.innerWidth; ch = window.innerHeight;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    S = Math.min(cw / VW, ch / VH, 1.4); offX = (cw - VW * S) / 2; offY = (ch - VH * S) / 2;
  };
  resize(); window.addEventListener("resize", resize);

  /* ── trạng thái ── */
  let phase = until && !o.skipCountdown ? "count" : "scene";
  let T = 0, clock = 0, fakeLeft = null, raf = 0, last = 0, finished = false, dead = false, hitStop = 0, lastSecs = -1, shakeAmp = 0;
  let P = [], flags = {}, rnd = mulberry(kind === "web" ? 11 : 5);
  const leftMs = () => (fakeLeft != null ? fakeLeft : until - Date.now());

  /* bụi sao nền */
  const dust = []; { const r = mulberry(99); for (let i = 0; i < 70; i++) dust.push({ x: r(), y: r(), s: 0.4 + r() * 1.6, v: 0.004 + r() * 0.012, p: r() * 6, a: 0.15 + r() * 0.5 }); }

  /* ── dữ liệu cảnh môn học ── */
  const card = { x: 215, y: 470, w: 236, h: 300 };
  const LK = { x: 215, y: 466 };                       // tâm ổ khoá
  const HR = 340, HX = LK.x, HY = LK.y - 6 - HR;       // chốt xoay của búa
  const WIND = -62 * Math.PI / 180;
  const T_SWING = reduce ? 0.15 : 0.45, T_HIT = T_SWING + 0.18;
  const links = [];
  function makeChains() {
    const x0 = card.x - card.w / 2 - 22, x1 = card.x + card.w / 2 + 22, y0 = card.y - card.h / 2 + 14, y1 = card.y + card.h / 2 - 14;
    [[x0, y0, x1, y1], [x1, y0, x0, y1]].forEach((d) => {
      const n = 12, ang = Math.atan2(d[3] - d[1], d[2] - d[0]);
      for (let i = 0; i < n; i++) { const f = i / (n - 1); links.push({ k: "link", x: lerp(d[0], d[2], f), y: lerp(d[1], d[3], f), rot: ang, alt: i % 2, vx: 0, vy: 0, vr: 0, g: 0, fixed: true, t: 0, life: 4 }); }
    });
  }
  if (kind === "subject") makeChains();

  /* ── dữ liệu cảnh cửa web ── */
  const DOOR = { cx: 215, base: 604, hw: 120, spring: 372 };
  const crowd = [];
  { const r = mulberry(31), cols = ["#1e3a8a", "#7f1d1d", "#14532d", "#581c87", "#78350f", "#1f2937", "#134e4a", "#831843", "#9a3412", "#1e40af"], hairs = ["#0b0b10", "#2b1a10", "#3a2414", "#111827", "#4a2c17", "#1c1917"], bags = ["#f59e0b", "#ef4444", "#22c55e", "#38bdf8", "#e879f9", null, null];
    [[12, 706, 0.8, 0.5], [11, 758, 1.0, 0.25], [9, 818, 1.25, 0]].forEach(([n, y, sc, dim], row) => {
      for (let i = 0; i < n; i++) {
        const col = cols[Math.floor(r() * cols.length)];
        crowd.push({ row, x: 18 + (i + 0.5 + (r() - 0.5) * 0.5) * ((VW - 36) / n), y: y + (r() - 0.5) * 10, sc: sc * (0.93 + r() * 0.14), col: shade(col, -dim), hair: shade(hairs[Math.floor(r() * hairs.length)], -dim * 0.6), bag: (() => { const b = bags[Math.floor(r() * bags.length)]; return b ? shade(b, -dim) : null; })(), ph: r() * 6.28, rate: 4 + r() * 3, delay: r() * 0.55 + row * 0.08, hx: 215 + (r() - 0.5) * 70 });
      }
    });
  }

  /* ── hạt ── */
  const spawn = (p) => { P.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, rot: 0, vr: 0, t: 0, life: 1.5, a: 1, drag: 0 }, p)); };
  const CONF = ["#f472b6", "#60a5fa", "#fbbf24", "#34d399", "#a78bfa", "#fb7185", "#ffffff"];
  function confetti(n, x, y, spread, up) {
    for (let i = 0; i < n; i++) spawn({ k: "conf", x: x + (rnd() - 0.5) * spread, y, vx: (rnd() - 0.5) * 420, vy: -up * (0.4 + rnd() * 0.8) - rnd() * 120, g: 520, rot: rnd() * 6, vr: (rnd() - 0.5) * 12, s: 7 + rnd() * 8, col: CONF[Math.floor(rnd() * CONF.length)], life: 3.2 + rnd() * 1.4, flip: rnd() * 6, drag: 0.4 });
  }
  function sparks(n, x, y, power) {
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, sp = (0.3 + rnd()) * power; spawn({ k: "spark", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 700, life: 0.5 + rnd() * 0.6, col: rnd() < 0.5 ? "#fde68a" : "#fb923c", drag: 1.2 }); }
  }
  function puffs(n, x, y, r, col) {
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, sp = 40 + rnd() * 140; spawn({ k: "puff", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 20, s: r * (0.5 + rnd() * 0.7), life: 0.9 + rnd() * 0.6, col, drag: 2.2 }); }
  }

  /* ───────── VẼ: nền ───────── */
  function drawBg() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, "#050816"); g.addColorStop(0.55, "#0b1230"); g.addColorStop(1, "#1a0e36");
    c.fillStyle = g; c.fillRect(0, 0, cw, ch);
    const rg = c.createRadialGradient(cw / 2, ch * 0.55, 0, cw / 2, ch * 0.55, Math.max(cw, ch) * 0.7);
    rg.addColorStop(0, kind === "web" ? "rgba(251,191,36,.10)" : "rgba(99,102,241,.22)"); rg.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = rg; c.fillRect(0, 0, cw, ch);
    for (const d of dust) {
      const y = (((d.y - clock * d.v) % 1) + 1) % 1, x = d.x + Math.sin(clock * 0.4 + d.p) * 0.01;
      c.globalAlpha = d.a * (0.55 + 0.45 * Math.sin(clock * 1.7 + d.p)); c.fillStyle = "#cfe1ff"; c.beginPath(); c.arc(x * cw, y * ch, d.s, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
  const sceneT = (sx, sy) => { c.setTransform(dpr * S, 0, 0, dpr * S, dpr * (offX + (sx || 0) * S), dpr * (offY + (sy || 0) * S)); };

  /* ───────── VẼ: đồng hồ đếm ngược ───────── */
  function drawCountHUD(left, y) {
    const secs = Math.max(0, Math.ceil(left / 1000)), frac = clamp(left / 30000);
    const col = secs <= 5 ? "#f87171" : secs <= 10 ? "#fbbf24" : "#60a5fa";
    const sp = 1 - ((left % 1000) / 1000);            // 0 lúc vừa nhảy giây → 1
    const pulse = secs <= 10 ? 1 + 0.12 * Math.exp(-sp * 7) : 1;
    text(c, kind === "web" ? "🚪  CỬA SẮP MỞ" : "🔓  SẮP MỞ KHOÁ", VW / 2, y - 98, 15, 800, "#94a3b8", "center");
    c.save(); c.translate(VW / 2, y); c.scale(pulse, pulse);
    c.lineWidth = 9; c.lineCap = "round"; c.strokeStyle = "rgba(148,163,184,.16)"; c.beginPath(); c.arc(0, 0, 66, 0, TAU); c.stroke();
    c.shadowColor = col; c.shadowBlur = 18; c.strokeStyle = col; c.beginPath(); c.arc(0, 0, 66, -Math.PI / 2, -Math.PI / 2 + TAU * frac); c.stroke(); c.shadowBlur = 0;
    text(c, String(secs), 0, 4, secs >= 100 ? 54 : 78, 900, "#fff", "center"); c.restore();
    text(c, "giây", VW / 2, y + 88, 13, 700, "#64748b", "center");
  }
  function clockCaption(y) {
    if (!until) return;
    const d = new Date(until);
    text(c, "Mở lúc " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds()), VW / 2, y, 13, 700, "#64748b", "center");
  }

  /* ───────── VẼ: cảnh MÔN HỌC ───────── */
  function drawLockShape(g) {
    c.lineCap = "round"; c.lineJoin = "round";
    const sg = c.createLinearGradient(-30, -70, 30, -10); sg.addColorStop(0, "#f1f5f9"); sg.addColorStop(0.5, "#94a3b8"); sg.addColorStop(1, "#475569");
    c.strokeStyle = sg; c.lineWidth = 15; c.beginPath(); c.moveTo(-27, -4); c.lineTo(-27, -32); c.arc(0, -32, 27, Math.PI, 0); c.lineTo(27, -4); c.stroke();
    const bg = c.createLinearGradient(-50, -8, 50, 72); bg.addColorStop(0, "#fde68a"); bg.addColorStop(0.45, "#f59e0b"); bg.addColorStop(1, "#b45309");
    c.fillStyle = bg; rr(c, -50, -8, 100, 80, 16); c.fill(); c.lineWidth = 3; c.strokeStyle = "#78350f"; c.stroke();
    c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 3; c.beginPath(); c.moveTo(-38, 6); c.lineTo(-38, 40); c.stroke();
    c.fillStyle = "#3b1d06"; c.beginPath(); c.arc(0, 28, 10, 0, TAU); c.fill(); rr(c, -4.5, 30, 9, 22, 3); c.fill();
  }
  const HALF_A = [[-70, -90], [6, -90], [-12, -2], [14, 80], [-70, 80]], HALF_B = [[6, -90], [70, -90], [70, 80], [14, 80], [-12, -2]];
  function drawCard(u) {
    const { x, y, w, h } = card;
    c.save(); c.shadowColor = "rgba(96,165,250," + (0.3 + 0.5 * u) + ")"; c.shadowBlur = 34 + 30 * u;
    const g = c.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2); g.addColorStop(0, "#2563eb"); g.addColorStop(1, "#7c3aed");
    c.fillStyle = g; rr(c, x - w / 2, y - h / 2, w, h, 26); c.fill(); c.restore();
    c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = 2; rr(c, x - w / 2 + 6, y - h / 2 + 6, w - 12, h - 12, 21); c.stroke();
    c.font = "96px " + EMOJI; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff"; c.fillText(icon, x, y - 90);
    fitText(c, name, x, y + h / 2 - 52, w - 34, 28, 800, "#fff");
    if (u < 1) { c.fillStyle = "rgba(8,12,26," + (0.52 * (1 - u)) + ")"; rr(c, x - w / 2, y - h / 2, w, h, 26); c.fill(); }
  }
  function drawLink(p) {
    c.save(); c.translate(p.x, p.y); c.rotate(p.rot); if (p.alt) c.scale(1, 0.42);
    c.lineWidth = 5.5; c.strokeStyle = "#94a3b8"; c.beginPath(); c.ellipse(0, 0, 13, 8, 0, 0, TAU); c.stroke();
    c.lineWidth = 1.8; c.strokeStyle = "rgba(255,255,255,.6)"; c.beginPath(); c.ellipse(0, -1.5, 12, 6.5, 0, Math.PI * 1.1, Math.PI * 1.8); c.stroke(); c.restore();
  }
  function drawHammer(ang, dx, alpha) {
    c.save(); c.globalAlpha = alpha; c.translate(HX + dx, HY); c.rotate(ang);
    const hg = c.createLinearGradient(-11, 0, 11, 0); hg.addColorStop(0, "#92400e"); hg.addColorStop(0.5, "#d97706"); hg.addColorStop(1, "#78350f");
    c.fillStyle = hg; rr(c, -11, -130, 22, HR + 90, 8); c.fill();
    c.strokeStyle = "rgba(0,0,0,.22)"; c.lineWidth = 1.5; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-5 + (i % 2) * 8, -110 + i * 52); c.lineTo(-3 + (i % 2) * 8, -70 + i * 52); c.stroke(); }
    const sg = c.createLinearGradient(0, HR - 70, 0, HR); sg.addColorStop(0, "#e2e8f0"); sg.addColorStop(0.35, "#94a3b8"); sg.addColorStop(1, "#334155");
    c.fillStyle = sg; rr(c, -66, HR - 72, 132, 72, 12); c.fill(); c.strokeStyle = "#1e293b"; c.lineWidth = 3; c.stroke();
    c.fillStyle = "rgba(255,255,255,.55)"; rr(c, -58, HR - 66, 116, 9, 4); c.fill();
    c.fillStyle = "#475569"; rr(c, -15, HR - 82, 30, 14, 4); c.fill();       // ống nối cán
    c.fillStyle = "rgba(15,23,42,.45)"; rr(c, -66, HR - 14, 132, 14, 8); c.fill();
    c.restore();
  }
  const hammerAngle = (t) => {
    if (t < T_SWING) return WIND + Math.sin(t * 38) * 0.012;
    if (t < T_HIT) return lerp(WIND, 0, easeIn((t - T_SWING) / (T_HIT - T_SWING)));
    const a = t - T_HIT;
    if (a < 0.22) return -0.07 * Math.sin(clamp(a / 0.22) * Math.PI);
    return lerp(0, -0.62, easeIO((a - 0.45) / 0.9));
  };
  function impactSubject() {
    flags.hit = true; hitStop = 0.09; shakeAmp = reduce ? 0 : 15;
    const x = LK.x, y = LK.y;
    links.forEach((l) => { const dx = l.x - x, dy = l.y - y, d = Math.hypot(dx, dy) || 1; l.fixed = false; l.vx = dx / d * (220 + rnd() * 260); l.vy = dy / d * 120 - 260 - rnd() * 200; l.vr = (rnd() - 0.5) * 14; l.g = 1250; l.t = 0; P.push(l); });
    spawn({ k: "half", poly: HALF_A, x, y: y - 4, vx: -230, vy: -330, vr: -4.2, g: 1500, life: 2.2, sc: 0.82 });
    spawn({ k: "half", poly: HALF_B, x, y: y - 4, vx: 250, vy: -300, vr: 4.6, g: 1500, life: 2.2, sc: 0.82 });
    for (let i = 0; i < 26; i++) { const a = rnd() * TAU, sp = 160 + rnd() * 520; spawn({ k: "shard", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 220, g: 1300, rot: rnd() * 6, vr: (rnd() - 0.5) * 18, s: 6 + rnd() * 11, col: rnd() < 0.6 ? "#fbbf24" : "#cbd5e1", life: 1.8 }); }
    sparks(60, x, y, 760); puffs(14, x, y, 34, "rgba(203,213,225,.55)");
    sfx.hit(); try { navigator.vibrate && navigator.vibrate([50, 30, 90]); } catch (e) {}
  }
  function drawSubject(left) {
    const inScene = phase === "scene" || phase === "out";
    const ts = inScene ? T : -1;
    const hit = inScene && T >= T_HIT;
    const ta = hit ? T - T_HIT : 0;
    const u = hit ? easeOut((ta - 0.05) / 0.7) : 0;
    let sx = 0, sy = 0;
    if (!inScene && left < 10000 && !reduce) { const a = (1 - left / 10000) * 4; sx = Math.sin(clock * 55) * a; sy = Math.cos(clock * 47) * a * 0.6; }
    if (hit && shakeAmp > 0) { const k = Math.exp(-ta * 7) * shakeAmp; sx = Math.sin(ta * 90) * k; sy = Math.cos(ta * 77) * k * 0.8; }
    sceneT(sx, sy);
    /* tia sáng sau thẻ */
    if (hit) {
      const ra = clamp(1 - ta / 2.8) * 0.55; c.save(); c.globalCompositeOperation = "lighter"; c.translate(card.x, card.y);
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + ta * 0.35; c.fillStyle = "rgba(147,197,253," + ra * (i % 2 ? 0.5 : 0.9) + ")"; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a - 0.07) * 700, Math.sin(a - 0.07) * 700); c.lineTo(Math.cos(a + 0.07) * 700, Math.sin(a + 0.07) * 700); c.closePath(); c.fill(); }
      c.restore();
    }
    /* HUD */
    if (!inScene) { drawCountHUD(left, 150); clockCaption(748); }
    else if (hit && ta > 0.35) {
      const k = easeBack((ta - 0.35) / 0.5); c.save(); c.translate(VW / 2, 150); c.scale(k, k);
      c.shadowColor = "rgba(96,165,250,.9)"; c.shadowBlur = 26; text(c, "ĐÃ MỞ KHOÁ!", 0, 0, 40, 900, "#fff", "center"); c.restore();
      if (ta > 0.8) { c.globalAlpha = clamp((ta - 0.8) / 0.5); fitText(c, name + " đã sẵn sàng", VW / 2, 202, 380, 18, 700, "#bfdbfe"); c.globalAlpha = 1; }
    }
    drawCard(u);
    for (const p of links) if (p.fixed) drawLink(p);
    for (const p of P) if (p.k === "link") drawLink(p);
    if (!hit) {
      const lx = LK.x, ly = LK.y - 4; c.save(); c.translate(lx, ly); c.scale(0.82, 0.82);
      const sh = !inScene && left < 10000 ? Math.sin(clock * 60) * 1.5 * (1 - left / 10000) : 0; c.translate(sh, 0);
      c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 16; c.shadowOffsetY = 6; drawLockShape(); c.restore();
    }
    drawParticles((p) => p.k !== "link");
    /* búa */
    let ang = WIND, dx = 0, al = 1;
    if (!inScene) { const p = clamp((3200 - left) / 3000); if (p <= 0) al = 0; else { dx = (1 - easeOut(p)) * 260; al = clamp(p * 2); ang = WIND + Math.sin(clock * 20) * 0.01; } }
    else {
      ang = hammerAngle(T); if (T > T_HIT + 0.45) al = 1 - clamp((T - T_HIT - 0.55) / 0.7);
      if (T >= T_SWING && T < T_HIT) for (let k = 3; k >= 1; k--) drawHammer(hammerAngle(T - k * 0.012), 0, 0.14 * (4 - k) / 3);
    }
    if (al > 0.01) drawHammer(ang, dx, al);
    /* sóng xung kích + loé */
    if (hit) {
      const r = ta * 900, a = clamp(1 - ta / 0.6);
      if (a > 0) { c.strokeStyle = "rgba(255,255,255," + a * 0.8 + ")"; c.lineWidth = 8 * a + 1; c.beginPath(); c.arc(LK.x, LK.y, r, 0, TAU); c.stroke(); }
    }
    if (hit && ta < 0.3) { sceneFlash(clamp(1 - ta / 0.3) * 0.85); }
    if (hit && ta > 1.1) { c.globalAlpha = clamp((ta - 1.1) / 0.5); text(c, "Vào làm bài ngay thôi! ✨", VW / 2, 690, 17, 700, "#e2e8f0", "center"); c.globalAlpha = 1; }
  }
  function sceneFlash(a) { c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "rgba(255,255,255," + a + ")"; c.fillRect(0, 0, cw, ch); c.restore(); }

  /* ───────── VẼ: cảnh CỬA WEB ───────── */
  function archPath() {
    c.beginPath(); c.moveTo(DOOR.cx - DOOR.hw, DOOR.base); c.lineTo(DOOR.cx - DOOR.hw, DOOR.spring); c.arc(DOOR.cx, DOOR.spring, DOOR.hw, Math.PI, 0); c.lineTo(DOOR.cx + DOOR.hw, DOOR.base); c.closePath();
  }
  function drawLeaf(side, sx) {          // side -1 = cánh trái (bản lề bên trái), +1 = cánh phải
    const hx = side < 0 ? DOOR.cx - DOOR.hw : DOOR.cx + DOOR.hw, yc = 470;
    c.save(); c.translate(hx, yc); c.scale(-side * sx, 1 - 0.08 * (1 - sx)); c.translate(0, -yc);
    const g = c.createLinearGradient(0, 0, DOOR.hw, 0); g.addColorStop(0, "#27364f"); g.addColorStop(1, "#162033");
    c.fillStyle = g; c.fillRect(0, 230, DOOR.hw + 1, 380);
    c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 2; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(i * 30, 230); c.lineTo(i * 30, 610); c.stroke(); }
    c.fillStyle = "#0d1626"; c.fillRect(0, 330, DOOR.hw + 1, 20); c.fillRect(0, 560, DOOR.hw + 1, 20);
    c.fillStyle = "#475569"; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(14 + i * 30, 340, 3.2, 0, TAU); c.fill(); c.beginPath(); c.arc(14 + i * 30, 570, 3.2, 0, TAU); c.fill(); }
    c.strokeStyle = "#64748b"; c.lineWidth = 3.5; c.beginPath(); c.arc(DOOR.hw - 14, 455, 9, 0, TAU); c.stroke();
    c.fillStyle = "rgba(0,0,0," + (0.5 * (1 - sx)) + ")"; c.fillRect(0, 230, DOOR.hw + 1, 380);
    c.restore();
  }
  function drawPerson(f, x, y, sc, push, lit, alpha) {
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.scale(sc, sc);
    if (f.bag) { c.fillStyle = f.bag; rr(c, -19, -64, 38, 48, 9); c.fill(); }
    c.lineCap = "round"; c.strokeStyle = f.col; c.lineWidth = 13;
    for (const s of [-1, 1]) {
      const ex = s * lerp(31, 24, push), ey = lerp(-8, -116, push);
      c.beginPath(); c.moveTo(s * 23, -48); c.lineTo(ex, ey); c.stroke(); c.fillStyle = "#c08a6a"; c.beginPath(); c.arc(ex, ey - 3, 7, 0, TAU); c.fill();
    }
    c.fillStyle = f.col; c.beginPath(); c.moveTo(-27, 6); c.lineTo(-25, -46); c.quadraticCurveTo(-18, -64, 0, -64); c.quadraticCurveTo(18, -64, 25, -46); c.lineTo(27, 6); c.closePath(); c.fill();
    c.fillStyle = "#b9805f"; c.fillRect(-6, -72, 12, 12);
    c.fillStyle = f.hair; c.beginPath(); c.arc(0, -82, 16, 0, TAU); c.fill();
    if (lit > 0.02) {
      c.globalCompositeOperation = "lighter"; c.lineWidth = 2.6; c.strokeStyle = "rgba(255,214,150," + lit + ")";
      c.beginPath(); c.arc(0, -82, 16, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
      c.beginPath(); c.moveTo(-25, -46); c.quadraticCurveTo(-18, -64, 0, -64); c.quadraticCurveTo(18, -64, 25, -46); c.stroke();
      c.globalCompositeOperation = "source-over";
    }
    c.restore();
  }
  function impactWeb() {
    flags.snap = true; hitStop = 0.07; shakeAmp = reduce ? 0 : 10;
    const x = DOOR.cx, y = 484;
    spawn({ k: "bar", x: x - 70, y, w: 150, vx: -240, vy: -180, vr: -3.3, g: 1300, life: 2 });
    spawn({ k: "bar", x: x + 70, y, w: 150, vx: 240, vy: -160, vr: 3.5, g: 1300, life: 2 });
    spawn({ k: "half", poly: HALF_A, x, y, vx: -170, vy: -300, vr: -4, g: 1500, life: 2.2, sc: 0.9 });
    spawn({ k: "half", poly: HALF_B, x, y, vx: 190, vy: -280, vr: 4.4, g: 1500, life: 2.2, sc: 0.9 });
    for (let i = 0; i < 22; i++) { const a = rnd() * TAU, sp = 120 + rnd() * 420; spawn({ k: "shard", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 200, g: 1300, rot: rnd() * 6, vr: (rnd() - 0.5) * 16, s: 5 + rnd() * 9, col: rnd() < 0.5 ? "#fbbf24" : "#64748b", life: 1.7 }); }
    sparks(50, x, y, 620); puffs(10, x, y, 30, "rgba(203,213,225,.5)");
    sfx.snap(); try { navigator.vibrate && navigator.vibrate([40, 20, 70]); } catch (e) {}
  }
  function drawWeb(left) {
    const inScene = phase === "scene" || phase === "out";
    const bang = (() => { if (inScene || left > 8000) return 0; const sp = 1 - ((left % 1000) / 1000); return Math.exp(-sp * 8) * (1 + (8000 - left) / 4000); })();
    const open = inScene ? easeIO((T - 0.7) / 1.1) : 0;               // 0 → 1
    const phi = open * 1.38, sxL = Math.max(0.05, Math.cos(phi));
    let sx = 0, sy = 0;
    if (!inScene && !reduce) sx = Math.sin(clock * 90) * bang * 2.6;
    if (inScene && shakeAmp > 0 && T >= 0.5) { const a = T - 0.5, k = Math.exp(-a * 6) * shakeAmp; sx = Math.sin(a * 80) * k; sy = Math.cos(a * 66) * k * 0.7; }
    if (inScene && T < 0.55 && !reduce) sx = Math.sin(T * 120) * 2.2;
    sceneT(sx, sy);
    /* HUD */
    if (!inScene) { drawCountHUD(left, 128); }
    else if (T > 1.7) {
      const k = easeBack((T - 1.7) / 0.5); c.save(); c.translate(VW / 2, 140); c.scale(k, k);
      c.shadowColor = "rgba(251,191,36,.95)"; c.shadowBlur = 28; text(c, "ĐÃ MỞ CỬA!", 0, 0, 44, 900, "#fff", "center"); c.restore();
      if (T > 2.1) { c.globalAlpha = clamp((T - 2.1) / 0.5); fitText(c, "Chào mừng trở lại " + name, VW / 2, 192, 380, 18, 700, "#fde68a"); c.globalAlpha = 1; }
    }
    /* khung đá + ánh sáng bên trong */
    c.save(); c.translate(0, 0);
    c.lineJoin = "round"; archPath(); c.lineWidth = 26; const fg = c.createLinearGradient(DOOR.cx - 140, 230, DOOR.cx + 140, 620); fg.addColorStop(0, "#475569"); fg.addColorStop(1, "#1e293b"); c.strokeStyle = fg; c.stroke();
    archPath(); c.clip();
    const glow = inScene ? 1 : 0.25 + 0.5 * (1 - clamp(left / 12000)) + bang * 0.25;
    const ig = c.createRadialGradient(DOOR.cx, 480, 10, DOOR.cx, 480, 260); ig.addColorStop(0, "#fffdf0"); ig.addColorStop(0.35, "#fde68a"); ig.addColorStop(1, "#d97706");
    c.fillStyle = inScene ? ig : "#0a0f1e"; c.fillRect(DOOR.cx - DOOR.hw, 230, DOOR.hw * 2, 380);
    if (!inScene) {                                              // khe sáng hắt ra ở giữa 2 cánh
      c.globalCompositeOperation = "lighter"; const sg = c.createLinearGradient(DOOR.cx - 14, 0, DOOR.cx + 14, 0); sg.addColorStop(0, "rgba(255,214,120,0)"); sg.addColorStop(0.5, "rgba(255,226,150," + glow + ")"); sg.addColorStop(1, "rgba(255,214,120,0)");
      c.fillStyle = sg; c.fillRect(DOOR.cx - 14, 232, 28, 372); c.globalCompositeOperation = "source-over";
    }
    drawLeaf(-1, inScene ? sxL : 1); drawLeaf(1, inScene ? sxL : 1);
    c.restore();
    /* thanh sắt + ổ khoá chặn cửa */
    if (!flags.snap) {
      c.save(); c.translate(0, 0);
      const bg = c.createLinearGradient(0, 470, 0, 498); bg.addColorStop(0, "#64748b"); bg.addColorStop(0.5, "#334155"); bg.addColorStop(1, "#0f172a");
      c.fillStyle = bg; rr(c, DOOR.cx - 148, 472, 296, 24, 5); c.fill(); c.fillStyle = "#0b1220"; rr(c, DOOR.cx - 148, 464, 22, 40, 4); c.fill(); rr(c, DOOR.cx + 126, 464, 22, 40, 4); c.fill();
      c.translate(DOOR.cx, 482); c.scale(0.86, 0.86); c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 14; c.shadowOffsetY = 5; drawLockShape(); c.restore();
    }
    /* mặt đất */
    c.fillStyle = "#0a0e1c"; c.fillRect(-60, DOOR.base, VW + 120, VH);
    c.fillStyle = "rgba(251,191,36," + (inScene ? 0.35 * open + 0.05 : glow * 0.12) + ")"; c.fillRect(DOOR.cx - 80 - 70 * open, DOOR.base, 160 + 140 * open, 3);
    /* đám đông */
    const push = inScene ? 1 : clamp(1 - left / 5000);
    const lit = inScene ? clamp(open * 1.2) * 0.9 : glow * 0.3;
    const order = crowd.slice().sort((a, b) => a.row - b.row || a.x - b.x);
    for (const f of order) {
      let x = f.x, y = f.y, sc = f.sc, al = 1, pu = push;
      const w = Math.sin(clock * f.rate + f.ph);
      if (!inScene) { const amp = 1 + (1 - clamp(left / 10000)) * 3.2; y += Math.abs(w) * -2.5 * amp; x += Math.sin(clock * f.rate * 0.7 + f.ph) * 1.4 * amp; pu = clamp(push * (0.6 + 0.4 * (w + 1) / 2) + bang * 0.4); }
      else {
        const lean = easeOut(T / 0.6); y -= 14 * lean; sc *= 1 + 0.04 * lean; x += Math.sin(T * 25 + f.ph) * 1.8 * (T < 0.8 ? 1 : 0.3);
        const q = clamp((T - 1.3 - f.delay) / 1.5);
        if (q > 0) { const e = easeIn(q); x = lerp(x, f.hx, e); y = lerp(y, 560, e); sc *= lerp(1, 0.22, e); al = 1 - clamp((q - 0.72) / 0.28); pu = 1 - clamp(q * 1.4); }
      }
      if (al > 0.01) drawPerson(f, x, y, sc, pu, lit, al);
    }
    /* ánh sáng tràn ra */
    if (inScene && T > 0.7) {
      const e = clamp((T - 0.7) / 0.9), a = (0.55 * (1 - clamp((T - 1.9) / 2.2)) + 0.12) * e;
      c.save(); c.globalCompositeOperation = "lighter"; const lg = c.createRadialGradient(DOOR.cx, 480, 0, DOOR.cx, 480, 130 + e * 520); lg.addColorStop(0, "rgba(255,240,190," + a + ")"); lg.addColorStop(1, "rgba(255,200,90,0)");
      c.fillStyle = lg; c.fillRect(-300, -300, VW + 600, VH + 600);
      c.translate(DOOR.cx, 480); for (let i = 0; i < 12; i++) { const an = i / 12 * TAU + T * 0.2 - Math.PI / 2; c.fillStyle = "rgba(255,230,160," + a * 0.45 + ")"; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(an - 0.06) * 900, Math.sin(an - 0.06) * 900); c.lineTo(Math.cos(an + 0.06) * 900, Math.sin(an + 0.06) * 900); c.closePath(); c.fill(); }
      c.restore();
    }
    drawParticles(() => true);
    if (inScene && flags.snap && T - flags.snapT < 0.25) sceneFlash(clamp(1 - (T - flags.snapT) / 0.25) * 0.6);
  }

  /* ───────── hạt: cập nhật + vẽ ───────── */
  function updateParticles(dt) {
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; if (p.fixed) continue;
      p.t += dt; if (p.t > p.life) { P.splice(i, 1); continue; }
      p.vy += p.g * dt; if (p.drag) { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; if (p.k === "puff" || p.k === "spark") p.vy *= d; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.flip != null) p.flip += dt * 9;
    }
  }
  function drawParticles(filter) {
    for (const p of P) {
      if (!filter(p)) continue;
      const lf = p.t / p.life, a = lf > 0.7 ? 1 - (lf - 0.7) / 0.3 : 1;
      c.save(); c.globalAlpha = clamp(a);
      if (p.k === "shard") { c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.col; c.beginPath(); c.moveTo(-p.s, p.s * 0.6); c.lineTo(p.s * 0.2, -p.s); c.lineTo(p.s, p.s * 0.7); c.closePath(); c.fill(); }
      else if (p.k === "spark") { c.globalCompositeOperation = "lighter"; c.strokeStyle = p.col; c.lineWidth = 2.4; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); c.stroke(); }
      else if (p.k === "conf") { c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.flip)); c.fillStyle = p.col; c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
      else if (p.k === "puff") { const r = p.s * (1 + lf * 1.6); const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, p.col); g.addColorStop(1, "rgba(203,213,225,0)"); c.globalAlpha = clamp(a) * 0.7 * (1 - lf); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.fill(); }
      else if (p.k === "half") { c.translate(p.x, p.y); c.rotate(p.rot); if (p.sc) c.scale(p.sc, p.sc); c.beginPath(); p.poly.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.clip(); drawLockShape(); }
      else if (p.k === "bar") { c.translate(p.x, p.y); c.rotate(p.rot); const bg = c.createLinearGradient(0, -12, 0, 12); bg.addColorStop(0, "#64748b"); bg.addColorStop(1, "#0f172a"); c.fillStyle = bg; rr(c, -p.w / 2, -12, p.w, 24, 4); c.fill(); }
      c.restore();
    }
  }

  /* ───────── vòng lặp ───────── */
  function beginScene() {
    if (phase === "scene") return;
    phase = "scene"; T = 0; fakeLeft = null; flags = {}; sfx.swoosh();
    if (kind === "web") sfx.creak();
  }
  function sceneEvents() {
    if (kind === "subject") {
      if (!flags.sw && T >= T_SWING) { flags.sw = true; sfx.swoosh(); }
      if (!flags.hit && T >= T_HIT) impactSubject();
      if (flags.hit && !flags.conf && T >= T_HIT + 0.5) { flags.conf = true; sfx.chime(); if (!reduce) { confetti(70, 110, 120, 60, 520); confetti(70, 320, 120, 60, 520); confetti(40, 215, 60, 300, 80); } }
    } else {
      if (!flags.snap && T >= 0.6) { impactWeb(); flags.snapT = T; }
      if (!flags.roar && T >= 0.75) { flags.roar = true; sfx.roar(); }
      if (!flags.conf && T >= 1.7) { flags.conf = true; sfx.chime(); if (!reduce) { confetti(80, 110, -10, 80, 100); confetti(80, 320, -10, 80, 100); confetti(50, 215, -20, 300, 60); } }
    }
  }
  function frame(dt) {
    clock += dt;
    drawBg();
    if (phase === "count") {
      const left = leftMs();
      const secs = Math.ceil(left / 1000);
      if (secs !== lastSecs) { lastSecs = secs; if (secs > 0 && secs <= 10) sfx.tick(10 - secs); if (secs > 0 && secs <= 6 && kind === "web") sfx.bang(); }
      if (left <= 0) beginScene();
      else { updateParticles(dt); if (kind === "web") drawWeb(left); else drawSubject(left); return; }
    }
    let d = dt; if (hitStop > 0) { hitStop -= dt; d = dt * 0.08; }
    T += d; sceneEvents(); updateParticles(d);
    if (kind === "web") drawWeb(0); else drawSubject(0);
    if (phase === "scene" && T >= DUR && !finished) finish("done");
  }
  function loop(ts) {
    if (dead) return; raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts;
    if (!finished || phase === "out") frame(dt);
  }
  function destroy() { if (dead) return; dead = true; cancelAnimationFrame(raf); window.removeEventListener("resize", resize); sfx.close(); root.remove(); }
  function finish(reason) {
    if (finished) return; finished = true; phase = "out";
    root.style.opacity = "0";
    try { o.onDone && o.onDone(reason); } catch (e) {}
    setTimeout(destroy, 650);
  }
  skip.onclick = () => finish(phase === "count" ? "skip" : "done");
  raf = requestAnimationFrame(loop);

  return {
    until, kind,
    release() { if (phase === "count") { fakeLeft = null; beginScene(); } },
    stop() { finished = true; destroy(); },
    /* chỉ để thử/chụp hình: tua tới giây thứ s của đoạn diễn (sau đếm ngược) */
    seek(s) {
      cancelAnimationFrame(raf); phase = "scene"; T = 0; flags = {}; P = []; hitStop = 0; shakeAmp = 0; rnd = mulberry(kind === "web" ? 11 : 5);
      links.forEach((l) => { l.fixed = true; l.vx = l.vy = l.vr = 0; });
      while (T < s) { const d = 1 / 60; if (hitStop > 0) { hitStop -= d; T += d * 0.08; } else T += d; clock += d; sceneEvents(); updateParticles(hitStop > 0 ? d * 0.08 : d); }
      drawBg(); if (kind === "web") drawWeb(0); else drawSubject(0);
    },
    seekCount(sec) { cancelAnimationFrame(raf); phase = "count"; fakeLeft = sec * 1000; P = []; clock = 3.3; drawBg(); if (kind === "web") drawWeb(fakeLeft); else drawSubject(fakeLeft); }
  };
}
