/* restguard.js — NHẮC NGHỈ & KHOÁ LUYỆN ĐỀ THEO TÀI KHOẢN
   Cấu hình (admin chỉnh): config/restLimit = { enabled, nudgeMin, dayNudgeMin, warnMin, lockMin, lockHours, exempt:{user:true} }
   Dữ liệu từng học sinh : usage/<key> = { day, total, exams:{mãĐề:giây}, lockUntil, lockCount }
   Quy tắc:
   - Chỉ tính thời gian ĐANG HOẠT ĐỘNG (tab hiện + có thao tác trong 60s) lúc làm đề.
   - nudgeMin  : cộng dồn trong ngày cho TỪNG mã đề -> nhắc nghỉ (hiện sau khi nộp bài / về menu, không ngắt giữa bài).
   - dayNudgeMin: tổng cả ngày -> nhắc nhẹ lần 2.
   - warnMin   : cảnh báo "sắp nghỉ bắt buộc" (thanh nhỏ, không chặn).
   - lockMin   : đủ phút -> cho nộp xong bài đang làm rồi khoá luyện đề lockHours giờ. Chat/shop/game vẫn dùng được.
   - Admin và danh sách miễn không bị tính. Lỗi mạng => không khoá (fail-open). */
import { FIREBASE_CONFIG, ADMIN_LIST, SESSION_KEY, SESSION_KEY_KHTN } from "/js/config.js";

export const REST_NODE = "config/restLimit";
export const USAGE_NODE = "usage";
export const DEFAULTS = { enabled: true, nudgeMin: 45, dayNudgeMin: 120, warnMin: 170, lockMin: 180, lockHours: 5, exempt: {} };
const FLAGS = "ldm_rest_flags";

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
export function fmtDur(min) { min = Math.round(min); if (min >= 60 && min % 60 === 0) return (min / 60) + " giờ"; if (min > 60) return Math.floor(min / 60) + " giờ " + (min % 60) + " phút"; return min + " phút"; }
const fmtCd = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60, p = (n) => String(n).padStart(2, "0"); return p(h) + ":" + p(m) + ":" + p(s); };

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY_KHTN) || localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
}
function isAdminSess(s) {
  if (!s || s.isAdmin !== true) return false;
  const u = String(s.username || "").toLowerCase();
  return ADMIN_LIST.some((a) => String(a.user).toLowerCase() === u || String((a.profile && a.profile.username) || "").toLowerCase() === u);
}

/* ───── trạng thái ───── */
let cfg = { ...DEFAULTS }, usage = { day: today(), total: 0, exams: {} }, pend = {}, curKey = null;
let lastAct = Date.now(), sess = null, off = false, ready = false, db = null, D = null, opts = {};
let lockPending = false, pendingNudge = null, flags = null, lockInfoShown = false;
const hosts = { block: false };

function loadFlags() {
  try { const f = JSON.parse(localStorage.getItem(FLAGS) || "null"); if (f && f.day === today()) return f; } catch (e) {}
  return { day: today(), nudged: {}, dayNudged: false, warned: false };
}
function saveFlags() { try { localStorage.setItem(FLAGS, JSON.stringify(flags)); } catch (e) {} }

function exempt() {
  if (!sess || off) return true;
  if (isAdminSess(sess)) return true;
  if (cfg.enabled === false) return true;
  const ex = cfg.exempt || {};
  return !!ex[encodeURIComponent(String(sess.username || "").trim().toLowerCase()).replace(/[.#$\[\]]/g, "_")];
}
const pendTotal = () => Object.values(pend).reduce((a, b) => a + b, 0);
const totalSecs = () => (usage.day === today() ? usage.total || 0 : 0) + pendTotal();
const examSecs = (k) => (usage.day === today() ? ((usage.exams || {})[k] || 0) : 0) + (pend[k] || 0);

/* ───── giao diện ───── */
let styled = false;
function addStyle() {
  if (styled) return; styled = true;
  const st = document.createElement("style");
  st.textContent = `
#ldmRest,#ldmNudge{position:fixed;inset:0;display:grid;place-items:center;padding:20px;overflow:auto;font-family:Inter,system-ui,-apple-system,sans-serif;color:#e8edf6}
#ldmRest{z-index:2147481000;background:radial-gradient(circle at 20% 15%,rgba(16,185,129,.28),transparent 55%),radial-gradient(circle at 80% 85%,rgba(37,99,235,.28),transparent 55%),#060b18}
#ldmNudge{z-index:2147480000;background:rgba(2,6,23,.62);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
#ldmRest .bx,#ldmNudge .bx{width:min(440px,100%);text-align:center;background:rgba(15,23,42,.9);border:1px solid rgba(148,163,184,.22);border-radius:22px;padding:30px 24px;box-shadow:0 30px 80px rgba(0,0,0,.5)}
#ldmRest .ic,#ldmNudge .ic{font-size:3rem;margin-bottom:6px}
#ldmRest h1,#ldmNudge h1{margin:0 0 8px;font-size:1.4rem;font-weight:800;color:#fff}
#ldmRest p,#ldmNudge p{margin:6px 0;color:#cbd5e1;line-height:1.55}
#ldmRest .cd{font-size:2rem;font-weight:800;font-variant-numeric:tabular-nums;color:#34d399;margin-top:4px}
.ldmRb{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px}
.ldmRb button{font:inherit;font-weight:700;border:0;border-radius:12px;padding:11px 20px;cursor:pointer;background:#2563eb;color:#fff}
.ldmRb button.gh{background:transparent;color:#94a3b8;border:1.5px solid rgba(148,163,184,.4)}
#ldmRestWarn{position:fixed;top:0;left:0;right:0;z-index:2147479000;padding:calc(9px + env(safe-area-inset-top,0px)) 14px 9px;background:linear-gradient(90deg,#d97706,#ea580c);color:#fff;font:600 .88rem Inter,system-ui,sans-serif;text-align:center;box-shadow:0 4px 18px rgba(0,0,0,.3)}
#ldmRestWarn button{margin-left:10px;border:0;background:rgba(255,255,255,.25);color:#fff;border-radius:8px;padding:2px 10px;cursor:pointer;font:inherit}`;
  document.head.appendChild(st);
}
function closeEl(id) { const e = document.getElementById(id); if (e) e.remove(); }
let lockTick = null;

export function showRestLock(until, mins) {
  addStyle(); closeEl("ldmRest"); closeEl("ldmNudge"); closeEl("ldmRestWarn");
  const el = document.createElement("div"); el.id = "ldmRest"; el.setAttribute("role", "alertdialog");
  const blocking = !!opts.blocking;
  el.innerHTML = `<div class="bx"><div class="ic">😴</div>
<h1>Nghỉ ngơi một chút nhé!</h1>
<p>Bạn đã luyện đề <b>${esc(fmtDur(mins || cfg.lockMin))}</b> hôm nay. Nghỉ ngơi, vận động hoặc làm việc khác sẽ giúp nhớ bài tốt hơn.</p>
<p>Luyện đề mở lại lúc <b>${esc(new Date(until).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }))}</b> (${esc(new Date(until).toLocaleDateString("vi-VN"))})</p>
<div class="cd" id="ldmRestCd">--:--:--</div>
<p style="font-size:.85rem;color:#94a3b8">Chat, shop và game vẫn dùng được bình thường.</p>
<div class="ldmRb">${blocking ? "" : `<button class="gh" id="ldmRestClose">Đóng</button>`}<button id="ldmRestHome">🏠 Về trang chủ</button></div></div>`;
  document.body.appendChild(el);
  document.documentElement.style.overflow = "hidden";
  const c = el.querySelector("#ldmRestClose"); if (c) c.onclick = () => { closeRest(); if (opts.onDismiss) opts.onDismiss(); };
  el.querySelector("#ldmRestHome").onclick = () => { if (!blocking && opts.onHome) { closeRest(); opts.onHome(); } else location.href = "/"; };
  const cd = el.querySelector("#ldmRestCd");
  const upd = () => { const left = until - Date.now(); cd.textContent = fmtCd(left); if (left <= 0) { closeRest(); usage.lockUntil = 0; if (blocking) location.reload(); } };
  upd(); clearInterval(lockTick); lockTick = setInterval(upd, 1000);
}
function closeRest() { closeEl("ldmRest"); clearInterval(lockTick); lockTick = null; document.documentElement.style.overflow = ""; }

function showNudge(info) {
  addStyle(); closeEl("ldmNudge");
  const el = document.createElement("div"); el.id = "ldmNudge";
  const msg = info.type === "day"
    ? `Hôm nay bạn đã luyện đề tổng cộng hơn <b>${esc(fmtDur(info.mins))}</b> rồi.`
    : `Bạn đã luyện đề <b>${esc(info.key)}</b> hơn <b>${esc(fmtDur(info.mins))}</b> hôm nay rồi.`;
  el.innerHTML = `<div class="bx"><div class="ic">🌿</div><h1>Nghỉ một chút nhé</h1>
<p>${msg}</p><p>Nghỉ ngơi một chút hoặc thử môn khác sẽ giúp bạn nhớ lâu hơn!</p>
<div class="ldmRb"><button id="ldmNudgeRest">😴 Nghỉ ngơi</button><button class="gh" id="ldmNudgeGo">Làm tiếp</button></div></div>`;
  document.body.appendChild(el);
  el.querySelector("#ldmNudgeGo").onclick = () => closeEl("ldmNudge");
  el.querySelector("#ldmNudgeRest").onclick = () => { closeEl("ldmNudge"); if (opts.onRest) opts.onRest(); else location.href = "/"; };
}

function showWarn(minsLeft) {
  addStyle(); let b = document.getElementById("ldmRestWarn");
  if (!b) { b = document.createElement("div"); b.id = "ldmRestWarn"; document.body.appendChild(b); }
  b.innerHTML = `⏳ Còn khoảng <b>${minsLeft} phút</b> nữa sẽ nghỉ bắt buộc ${esc(fmtDur(cfg.lockHours * 60))}. Hãy nộp bài đang làm nhé! <button id="ldmRestWarnX">Ẩn</button>`;
  b.querySelector("#ldmRestWarnX").onclick = () => b.remove();
}

/* ───── lõi ───── */
export function isLocked() {
  if (exempt()) return null;
  const u = Number(usage.lockUntil) || 0;
  return u > Date.now() ? { until: u } : null;
}

async function flush() {
  if (!db || !sess || exempt()) { pend = {}; return; }
  const keys = Object.keys(pend).filter((k) => pend[k] > 0);
  if (!keys.length) return;
  const add = pend; pend = {};
  try {
    await D.runTransaction(D.ref(db, USAGE_NODE + "/" + sess.key), (cur) => {
      cur = cur || {};
      if (cur.day !== today()) cur = { day: today(), total: 0, exams: {}, lockUntil: cur.lockUntil || 0, lockCount: cur.lockCount || 0 };
      cur.exams = cur.exams || {};
      let sum = 0;
      keys.forEach((k) => { cur.exams[k] = (cur.exams[k] || 0) + add[k]; sum += add[k]; });
      cur.total = (cur.total || 0) + sum;
      return cur;
    });
  } catch (e) { keys.forEach((k) => { pend[k] = (pend[k] || 0) + add[k]; }); }
}

async function doLock() {
  lockPending = false;
  await flush();
  const until = Date.now() + cfg.lockHours * 3600 * 1000, mins = cfg.lockMin;
  try {
    await D.runTransaction(D.ref(db, USAGE_NODE + "/" + sess.key), (cur) => {
      cur = cur || {};
      return { day: today(), total: 0, exams: {}, lockUntil: until, lockCount: (cur.lockCount || 0) + 1 };
    });
  } catch (e) { /* mất mạng: vẫn khoá phía máy */ }
  usage = { day: today(), total: 0, exams: {}, lockUntil: until, lockCount: (usage.lockCount || 0) + 1 };
  pend = {};
  showRestLock(until, mins);
  if (opts.onLocked) opts.onLocked();
}

function evaluate() {
  if (exempt()) return;
  flags = flags && flags.day === today() ? flags : loadFlags();
  const tot = totalSecs();
  if (tot >= cfg.lockMin * 60) lockPending = true;
  else if (tot >= cfg.warnMin * 60 && !flags.warned && curKey) { flags.warned = true; saveFlags(); showWarn(Math.max(1, Math.ceil((cfg.lockMin * 60 - tot) / 60))); }
  if (!lockPending && !pendingNudge) {
    if (curKey && !flags.nudged[curKey] && examSecs(curKey) >= cfg.nudgeMin * 60) pendingNudge = { type: "exam", key: curKey, mins: cfg.nudgeMin };
    else if (!flags.dayNudged && tot >= cfg.dayNudgeMin * 60) pendingNudge = { type: "day", mins: cfg.dayNudgeMin };
  }
  if (!curKey) safePoint(); /* không đang làm bài => xử lý ngay */
}

/* Gọi khi AN TOÀN (vừa nộp bài / quay về menu). Trả về true nếu vừa hiện khoá hoặc nhắc. */
export function safePoint() {
  if (!ready || exempt()) return false;
  if (lockPending) { doLock(); return true; }
  if (pendingNudge) {
    const n = pendingNudge; pendingNudge = null;
    flags = flags && flags.day === today() ? flags : loadFlags();
    if (n.type === "day") flags.dayNudged = true; else flags.nudged[n.key] = true;
    saveFlags(); showNudge(n); return true;
  }
  return false;
}

/* Báo đang làm đề nào (null = không làm). */
export function track(key) { curKey = key || null; if (!curKey) { flush(); } }

/* Kiểm tra trước khi bắt đầu đề. Trả về true nếu đang bị khoá (đã hiện màn hình khoá). */
export function enforce() {
  const l = isLocked();
  if (l) { showRestLock(l.until, cfg.lockMin); return true; }
  return false;
}

export function getState() { return { cfg, usage, total: totalSecs() }; }

/* ───── khởi động ───── */
export async function init(o) {
  opts = o || {};
  sess = readSession();
  if (!sess || !sess.key || isAdminSess(sess)) { off = true; return; }
  try {
    const A = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
    D = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js");
    const app = A.getApps().length ? A.getApp() : A.initializeApp(FIREBASE_CONFIG);
    db = D.getDatabase(app);
  } catch (e) { off = true; return; } /* fail-open */
  flags = loadFlags();
  ["pointerdown", "keydown", "touchstart", "wheel", "scroll"].forEach((ev) => addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
  let mm = 0; addEventListener("mousemove", () => { const n = Date.now(); if (n - mm > 2000) { mm = n; lastAct = n; } }, { passive: true });

  D.onValue(D.ref(db, REST_NODE), (s) => {
    const v = s.val() || {};
    cfg = { ...DEFAULTS, ...v, exempt: v.exempt || {} };
    ["nudgeMin", "dayNudgeMin", "warnMin", "lockMin", "lockHours"].forEach((k) => { cfg[k] = Math.max(1, Number(cfg[k]) || DEFAULTS[k]); });
    if (ready) evaluate();
  }, () => {});
  D.onValue(D.ref(db, USAGE_NODE + "/" + sess.key), (s) => {
    const v = s.val();
    usage = v && v.day === today() ? { exams: {}, ...v } : { day: today(), total: 0, exams: {}, lockUntil: (v && v.lockUntil) || 0, lockCount: (v && v.lockCount) || 0 };
    const l = isLocked();
    if (l && !document.getElementById("ldmRest") && opts.autoShowLock) { showRestLock(l.until, cfg.lockMin); }
    if (!l && document.getElementById("ldmRest")) closeRest();
    if (!ready) { ready = true; }
    evaluate();
    if (opts.onChange) opts.onChange(l);
  }, () => { ready = true; });

  setInterval(() => {
    if (exempt() || !ready || isLocked()) return;
    if (curKey && !document.hidden && Date.now() - lastAct < 60000) { pend[curKey] = (pend[curKey] || 0) + 1; evaluate(); }
  }, 1000);
  setInterval(flush, 20000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  addEventListener("pagehide", flush);
}
