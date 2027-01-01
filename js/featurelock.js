/* featurelock.js — KHOÁ THEO MÔN / MÃ ĐỀ / TÍNH NĂNG (kèm lý do, hẹn giờ)
   Dữ liệu Firebase:  config/featureLocks/{subject|exam|feature}/{key} =
     { state: "open"|"soon"|"locked", reason, from, until, by, at }
   - state "soon"   : hiện "Coming soon"
   - state "locked" : hiện "Tạm khoá"
   - from  (ms)     : trước giờ này vẫn MỞ, từ giờ này mới có hiệu lực  (hẹn giờ tự khoá)
   - until (ms)     : tới giờ này tự MỞ lại, trang hiện đếm ngược        (hẹn giờ tự mở)
   - Không có bản ghi => dùng mặc định (SUBJECTS[].def, còn lại là mở).
   - Admin không bao giờ bị chặn. Lỗi mạng/Firebase => KHÔNG khoá (fail-open). */
import { FIREBASE_CONFIG, ADMIN_LIST, SESSION_KEY, SESSION_KEY_KHTN } from "/js/config.js";

export const NODE = "config/featureLocks";
export const LOG_NODE = "config/featureLockLog";
const CACHE = "ldm_featurelock_cache";

/* ⏳ GIỜ ĐÓNG TẤT CẢ CÁC MÔN: 13:00 Thứ Bảy 02/01/2027 (giờ VN). Muốn mở lại / dời lịch thì sửa dòng này. */
export const CLOSE_AT = Date.parse("2027-01-02T13:00:00+07:00");
let skew = 0;   // lệch giờ máy so với server Firebase, chống chỉnh đồng hồ
export const serverNow = () => Date.now() + skew;

/* def: trạng thái mặc định khi admin chưa chỉnh. content: môn đã có đề để làm bài. */
export const SUBJECTS = [
  { key: "english",  label: "Tiếng Anh 9",       icon: "🇬🇧", def: "open", content: true },
  { key: "toan",     label: "Toán 9",            icon: "📐", def: "soon", content: true },
  { key: "khtn",     label: "Khoa học tự nhiên 9", icon: "🧪", def: "soon", content: true },
  { key: "tinhoc",   label: "Tin học 9",         icon: "💻", def: "open", content: true },
  { key: "lichsu",   label: "Lịch sử 9",         icon: "📜", def: "open", content: true },
  { key: "gdcd",     label: "GDCD 9",            icon: "⚖️", def: "open", content: true },
  { key: "gddp",     label: "Giáo dục địa phương 9", icon: "🏡", def: "open", content: true },
  { key: "diali",    label: "Địa lí 9",          icon: "🌍", def: "open", content: true },
  { key: "congnghe", label: "Công nghệ 9",       icon: "⚙️", def: "open", content: true }
];
export const FEATURES = [
  { key: "leaderboard", label: "Bảng xếp hạng",  icon: "🏆" },
  { key: "huongdi",     label: "Chọn - Hướng đi", icon: "🧭" },
  { key: "community",   label: "Cộng đồng",      icon: "👥" },
  { key: "gameplay",    label: "GamePlay / Noel", icon: "🎮" },
  { key: "shop",        label: "Shop",           icon: "🛒" },
  { key: "rich",        label: "Đại gia",        icon: "💎" },
  { key: "messenger",   label: "Messenger",      icon: "💬" },
  { key: "invite",      label: "Mời bạn bè",     icon: "🎁" },
  { key: "codes",       label: "Nhập Code",      icon: "🎁" },
  { key: "download",    label: "Tải ứng dụng",   icon: "⬇️" }
];
export const STATE_LABEL = { open: "Đang mở", soon: "Coming soon", locked: "Tạm khoá" };

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function defaultState(kind, key) {
  if (kind === "subject") { const s = SUBJECTS.find((x) => x.key === key); return s ? s.def : "open"; }
  return "open";
}

/* Trả về { state, reason, until, hasRecord } — state đã tính cả hẹn giờ. */
export function resolveLock(data, kind, key, now) {
  now = now || serverNow();
  if (kind === "subject" && now >= CLOSE_AT) return { state: "locked", reason: "Đã hết đợt ôn thi.", until: 0, from: CLOSE_AT, hasRecord: true };
  const rec = data && data[kind] && data[kind][key];
  if (!rec) return { state: defaultState(kind, key), reason: "", until: 0, hasRecord: false };
  let state = rec.state === "locked" || rec.state === "soon" ? rec.state : "open";
  if (state !== "open") {
    if (rec.from && now < Number(rec.from)) state = "open";
    else if (rec.until && now >= Number(rec.until)) state = "open";
  }
  return { state, reason: rec.reason || "", until: Number(rec.until) || 0, from: Number(rec.from) || 0, hasRecord: true };
}

export function fmtCountdown(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const p = (n) => String(n).padStart(2, "0");
  return (d ? d + " ngày " : "") + p(h) + ":" + p(m) + ":" + p(s);
}

export function isAdminLocal() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY_KHTN) || localStorage.getItem(SESSION_KEY) || "null");
    if (!s || s.isAdmin !== true) return false;
    const u = String(s.username || "").toLowerCase();
    return ADMIN_LIST.some((a) => String(a.user).toLowerCase() === u || String((a.profile && a.profile.username) || "").toLowerCase() === u);
  } catch (e) { return false; }
}

export function cachedLocks() {
  try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (e) { return null; }
}

/* Lắng nghe realtime. cb(data) được gọi ngay khi có dữ liệu (data có thể là {}). Trả về hàm huỷ. */
export function subscribe(cb) {
  let off = null, dead = false;
  (async () => {
    try {
      const A = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
      const D = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js");
      const app = A.getApps().length ? A.getApp() : A.initializeApp(FIREBASE_CONFIG);
      const db = D.getDatabase(app);
      if (dead) return;
      D.onValue(D.ref(db, ".info/serverTimeOffset"), (s) => { skew = Number(s.val()) || 0; });
      off = D.onValue(D.ref(db, NODE), (snap) => {
        const d = snap.val() || {};
        try { localStorage.setItem(CACHE, JSON.stringify(d)); } catch (e) {}
        cb(d);
      }, () => { /* lỗi đọc => không khoá */ });
    } catch (e) { /* fail-open */ }
  })();
  return () => { dead = true; if (off) off(); };
}

/* ─────────── Màn hình chặn toàn trang (dùng cho trang con) ─────────── */
let styled = false;
function addStyle() {
  if (styled) return; styled = true;
  const st = document.createElement("style");
  st.textContent = `
#ldmFeat{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:20px;overflow:auto;font-family:Inter,system-ui,-apple-system,sans-serif;color:#e8edf6;background:radial-gradient(circle at 20% 15%,rgba(37,99,235,.35),transparent 55%),radial-gradient(circle at 80% 85%,rgba(168,85,247,.25),transparent 55%),#060b18;animation:ldmFIn .3s ease}
@keyframes ldmFIn{from{opacity:0}to{opacity:1}}
#ldmFeat .bx{width:min(460px,100%);text-align:center;background:rgba(15,23,42,.72);border:1px solid rgba(148,163,184,.22);border-radius:22px;padding:32px 24px;box-shadow:0 30px 80px rgba(0,0,0,.5)}
#ldmFeat .ic{width:80px;height:80px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;font-size:2.4rem;background:rgba(245,158,11,.16);border:2px solid rgba(245,158,11,.5)}
#ldmFeat.locked .ic{background:rgba(239,68,68,.16);border-color:rgba(239,68,68,.5)}
#ldmFeat h1{margin:0 0 6px;font-size:1.5rem;font-weight:800;color:#fff}
#ldmFeat .why{margin:14px 0;padding:13px 15px;border-radius:14px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);text-align:left;line-height:1.55;white-space:pre-wrap;word-break:break-word}
#ldmFeat .why b{display:block;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;color:#fbbf24;margin-bottom:3px}
#ldmFeat .cd{font-size:1.7rem;font-weight:800;font-variant-numeric:tabular-nums;color:#60a5fa}
#ldmFeat .eta{margin:10px 0;color:#cbd5e1;font-size:.9rem}
#ldmFeat button{font:inherit;font-weight:700;border:0;border-radius:12px;padding:11px 22px;cursor:pointer;background:#2563eb;color:#fff;margin-top:14px}
#ldmFeatPill{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147482001;padding:7px 13px;border-radius:99px;background:#d97706;color:#fff;font:700 .75rem Inter,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.35)}`;
  document.head.appendChild(st);
}
/* ── Cutscene mở khoá môn (đếm ngược 30s → búa đập khoá). Chỉ dùng cho kind "subject". Lỗi nạp => cách cũ. ── */
let csInst = null, csTried = false;
function stopCs() { if (csInst) { csInst.stop(); csInst = null; } }
function runCs(info, skipCountdown, then) {
  if (csInst) { if (skipCountdown) csInst.release(); return; }
  csTried = true;
  import("/js/unlock-cutscene.js").then((m) => {
    if (csInst) return;
    csInst = m.playUnlock({ kind: "subject", name: info.name, icon: info.icon, until: info.until || 0, skipCountdown: !!skipCountdown, onDone: (why) => { csInst = null; if (why === "done") then(); } });
  }).catch(() => { if (skipCountdown) then(); });
}
let tk = null;
export function hideBlock() {
  const el = document.getElementById("ldmFeat"); if (el) el.remove();
  if (tk) { clearInterval(tk); tk = null; }
  document.documentElement.style.overflow = "";
}
/* info: { name, icon, state, reason, until }  */
export function showBlock(info, opts) {
  opts = opts || {}; addStyle(); hideBlock();
  const soon = info.state === "soon";
  const el = document.createElement("div"); el.id = "ldmFeat"; el.className = soon ? "soon" : "locked";
  el.innerHTML = `<div class="bx"><div class="ic">${soon ? "🚧" : "🔒"}</div>
<h1>${esc(info.name || "Tính năng")} — ${soon ? "Coming soon" : "Tạm khoá"}</h1>
<div style="color:#94a3b8;font-size:.92rem">${soon ? "Mục này sắp ra mắt." : "Mục này đang được quản trị viên tạm khoá."}</div>
${info.reason ? `<div class="why"><b>Lý do</b>${esc(info.reason)}</div>` : ""}
${info.until ? `<div class="eta">${soon ? "Dự kiến mở" : "Mở lại"}: <b>${esc(new Date(info.until).toLocaleString("vi-VN"))}</b><div class="cd" id="ldmFCd">--</div></div>` : ""}
<button id="ldmFHome">${opts.preview ? "Đóng xem trước" : "← Về trang chủ"}</button></div>`;
  document.body.appendChild(el);
  document.documentElement.style.overflow = "hidden";
  el.querySelector("#ldmFHome").onclick = () => { if (opts.preview) hideBlock(); else location.href = "/"; };
  if (info.until) {
    const cd = el.querySelector("#ldmFCd");
    if (csInst && csInst.until !== Number(info.until)) { stopCs(); csTried = false; }
    const upd = () => {
      const left = info.until - Date.now(); cd.textContent = fmtCountdown(left);
      if (opts.preview) return;
      if (info.cs && left > 0 && left <= 30000 && !csInst && !csTried) runCs(info, false, () => location.reload());
      else if (left <= 0 && !csInst) { clearInterval(tk); location.reload(); }
    };
    upd(); tk = setInterval(upd, 1000);
  }
}

/* Dùng trong trang con: guardFeature("feature","shop") hoặc guardFeature("subject","toan"). */
export function guardFeature(kind, key, name, icon) {
  const admin = isAdminLocal();
  let pill = null;
  const apply = (d, live) => {
    const r = resolveLock(d, kind, key);
    if (r.state === "open") {
      /* admin mở tay lúc học sinh đang xem màn hình chặn của một MÔN => diễn cảnh đập khoá rồi mới vào */
      if (live && kind === "subject" && !admin && document.getElementById("ldmFeat")) runCs({ name, icon, until: 0 }, true, hideBlock);
      else { stopCs(); hideBlock(); }
      if (pill) { pill.remove(); pill = null; } return; }
    if (admin) {
      addStyle();
      if (!pill) { pill = document.createElement("div"); pill.id = "ldmFeatPill"; document.body.appendChild(pill); }
      pill.textContent = "🛑 Mục này đang " + STATE_LABEL[r.state] + " — chỉ admin thấy";
      return;
    }
    const show = () => showBlock({ name, icon, state: r.state, reason: r.reason, until: r.until, cs: kind === "subject" });
    if (document.body) show(); else addEventListener("DOMContentLoaded", show);
  };
  const c = cachedLocks(); apply(c || {}, false);
  /* đang mở trang môn đúng lúc tới giờ đóng => chặn ngay */
  if (kind === "subject") {
    const t = setInterval(() => { if (serverNow() >= CLOSE_AT) { clearInterval(t); apply(cachedLocks() || {}, false); } }, 1000);
  }
  let seen = false;
  subscribe((d) => { apply(d, seen); seen = true; });
}
