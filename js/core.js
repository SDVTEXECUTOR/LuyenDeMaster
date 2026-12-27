/* ══════════════════════════════════════════════════════════════════════
   🧠 CORE.JS — LOGIC DÙNG CHUNG
   V3.3 — Inline MATH_* constants (không phụ thuộc cache config.js)
   ══════════════════════════════════════════════════════════════════════ */

/* ──────────────────────────────────────────────────────────────────────
   📦 IMPORTS
   ────────────────────────────────────────────────────────────────────── */
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase, ref, get, set, remove, push, serverTimestamp, runTransaction, update
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import {
  FIREBASE_CONFIG,
  SESSION_KEY, SESSION_KEY_KHTN,
  UNBAN_NODE, UNBAN_LOCAL_KEY, BAN_PREFIX,
  REGISTRATION_LOCK_NODE, REGISTRATION_CODES_NODE,
  ANNOUNCEMENTS_NODE,
  BAD_WORDS, ADMIN_USER, ADMIN_LIST,
  ALLOWED_HOSTS, ENFORCE_DOMAIN_CHECK
} from "./config.js";

/* ══════════════════════════════════════════════════════════════════════
   📐 MATH CONSTANTS — INLINE (tránh lỗi cache config.js cũ)
   ══════════════════════════════════════════════════════════════════════
   Lý do inline: nếu config.js bị browser cache bản cũ (chưa có MATH_PACK_ID),
   core.js sẽ crash ngay lần import đầu tiên.
   → Inline để chạy được 100% bất kể cache.
   ══════════════════════════════════════════════════════════════════════ */
export const MATH_PRICE_DEFAULT = 75;
const MATH_PRICE_NODE    = "config/mathPrice";
export const MATH_PACK_ID       = "math_test";
const MATH_RESULTS_NODE  = "results_math";

/* Local constants khác */
const PROFANITY_LOCK_NODE = "config/profanityEnabled";
const GIFT_CODES_NODE = "config/giftCodes";
const SITE_LOCK_NODE = "config/siteLock";
const SITE_LOCK_LOG_NODE = "config/siteLockLog";

/* ──────────────────────────────────────────────────────────────────────
   🔥 FIREBASE INIT
   ────────────────────────────────────────────────────────────────────── */
let _db = null;
try {
  const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  _db = getDatabase(app);
} catch (e) {
  console.warn("[core] Firebase init error:", e);
}
export const db = _db;


/* ══════════════════════════════════════════════════════════════════════
   🔐 SECTION 1 — SESSION
   ══════════════════════════════════════════════════════════════════════ */
let _session = null;
export function getSession() { return _session; }

export function saveSession(s) {
  if (!s) return;
  _session = s;
  const str = JSON.stringify(s);
  try {
    localStorage.setItem(SESSION_KEY, str);
    localStorage.setItem(SESSION_KEY_KHTN, str);
  } catch (e) { console.warn("[core] saveSession:", e); }
}

export function loadSession() {
  try {
    const v = localStorage.getItem(SESSION_KEY_KHTN) || localStorage.getItem(SESSION_KEY);
    return v ? JSON.parse(v) : null;
  } catch (e) { return null; }
}

export function clearSession() {
  _session = null;
  /* đăng xuất → máy này không nhận thông báo của tài khoản cũ nữa */
  try { navigator.serviceWorker.getRegistration().then(r => r && r.pushManager.getSubscription()).then(s => s && s.unsubscribe()).catch(() => {}); } catch (e) {}
  [SESSION_KEY, SESSION_KEY_KHTN].forEach(k => {
    try { localStorage.removeItem(k); } catch (e) {}
  });
}

export function isAdminSession() {
  return !!(_session && _session.isAdmin === true);
}

export function isAdminUsername(username) {
  const u = String(username || "").trim().toLowerCase();
  if (!u) return false;
  return ADMIN_LIST.some(a =>
    String(a.user || "").toLowerCase() === u ||
    String((a.profile && a.profile.username) || "").toLowerCase() === u
  );
}


/* ══════════════════════════════════════════════════════════════════════
   🔤 SECTION 2 — NORMALIZE / TEXT UTILS
   ══════════════════════════════════════════════════════════════════════ */
export function normText(s) {
  return String(s || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[.,!?;:'"()\-–—]/g, " ")
    .replace(/\s+/g, " ").trim();
}

export function nameHash(name) {
  return normText(name || "").replace(/\s+/g, "_");
}

const _ACCENT_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function checkProfanity(str) {
  if (!str) return false;
  const low = String(str).toLowerCase();
  const noA = normText(str);
  return BAD_WORDS.some(w =>
    _ACCENT_RE.test(w) ? low.includes(w) : (noA.includes(w) || low.includes(w))
  );
}


/* ══════════════════════════════════════════════════════════════════════
   🔑 SECTION 3 — KEY
   ══════════════════════════════════════════════════════════════════════ */
export function keyOf(u) {
  return encodeURIComponent(String(u).trim().toLowerCase()).replace(/[.#$\[\]]/g, "_");
}

export function getBanKey(name)       { return BAN_PREFIX + "ban_" + nameHash(name); }
export function getViolationKey(name) { return BAN_PREFIX + "vio_" + nameHash(name); }


/* ══════════════════════════════════════════════════════════════════════
   🚫 SECTION 4 — BAN LOCAL
   ══════════════════════════════════════════════════════════════════════ */
/* ⚠️ Web KHÔNG còn tự ban. Ban chỉ do ADMIN thực hiện (adminpanel → bans/<username>.isBanned).
   Các key ban local cũ (do auto-ban trước đây) bị xoá bởi clearAllLocalBans / cleanup bên dưới. */
export function clearAllLocalBans() {
  const ks = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith(BAN_PREFIX) || k === "banned_ip_sim" ||
          k.startsWith("ban_") || k.startsWith("banned_") ||
          k.startsWith("violations_")) ks.push(k);
    }
    ks.forEach(x => { try { localStorage.removeItem(x); } catch (e) {} });
  } catch (e) {}
  return ks.length;
}


/* ══════════════════════════════════════════════════════════════════════
   🚫 SECTION 5 — BAN FIREBASE
   ══════════════════════════════════════════════════════════════════════ */
export async function checkFirebaseBan(username) {
  if (!db || !username) return false;
  try {
    const banRef = ref(db, "bans/" + encodeURIComponent(String(username).toLowerCase()));
    const snap = await get(banRef);
    return snap.exists() && snap.val().isBanned === true;
  } catch (e) { return false; }
}

/* Chỉ GHI NHẬN số lần vi phạm để admin tham khảo — KHÔNG đổi trạng thái ban.
   isBanned luôn giữ nguyên giá trị hiện tại (mặc định false). */
export async function recordFirebaseViolation(username) {
  if (!db || !username || isAdminSession()) return false;
  try {
    const banRef = ref(db, "bans/" + encodeURIComponent(String(username).toLowerCase()));
    const snap = await get(banRef);
    const cur = snap.exists() ? snap.val() : {};
    await set(banRef, {
      isBanned: cur.isBanned === true,
      violations: (cur.violations || 0) + 1,
      timestamp: Date.now()
    });
    return true;
  } catch (e) {
    console.warn("[core] recordFirebaseViolation:", e);
    return false;
  }
}

/* Chỉ đếm vi phạm (không ban, không khoá local). */
export function recordViolation(nameOrUsername, username) {
  const u = username || (_session && _session.username);
  if (u) recordFirebaseViolation(u);
}


/* ══════════════════════════════════════════════════════════════════════
   🔓 SECTION 6 — UNBAN SYNC
   ══════════════════════════════════════════════════════════════════════ */
export async function syncUnbanEpoch() {
  if (!db) return;
  try {
    const snap = await Promise.race([
      get(ref(db, UNBAN_NODE)),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3000))
    ]);
    if (!snap.exists()) return;
    const remote = Number(snap.val()) || 0;
    const local  = Number(localStorage.getItem(UNBAN_LOCAL_KEY) || 0);
    if (remote > local) {
      clearAllLocalBans();
      localStorage.setItem(UNBAN_LOCAL_KEY, String(remote));
    }
  } catch (e) {}
}


/* ══════════════════════════════════════════════════════════════════════
   🌐 SECTION 7 — DOMAIN GUARD
   ══════════════════════════════════════════════════════════════════════ */
export function checkDomain() {
  if (!ENFORCE_DOMAIN_CHECK) return true;
  const cur = String(location.hostname || "").toLowerCase();
  return ALLOWED_HOSTS.map(h => h.toLowerCase()).includes(cur);
}

export function showDomainWarning() {
  document.body.innerHTML =
    '<div style="position:fixed;inset:0;z-index:2147483647;background:linear-gradient(135deg,#0f172a,#1e1b4b);' +
    'color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;' +
    'text-align:center;padding:24px;box-sizing:border-box">' +
    '<div style="max-width:640px">' +
    '<div style="font-size:5.5rem;line-height:1;margin-bottom:16px">🚨</div>' +
    '<h1 style="font-size:clamp(1.8rem,5vw,2.6rem);margin:0 0 16px;font-weight:900;color:#f87171">' +
    'ĐỪNG CÓ ĂN CẮP MÀ BROOOOO!</h1>' +
    '<p style="color:#cbd5e1;font-size:clamp(0.95rem,2.5vw,1.15rem);line-height:1.7;margin:16px 0">' +
    'Trang web này chỉ được phép hoạt động tại:<br>' +
    '<b style="color:#60a5fa;font-size:1.15em;display:inline-block;margin-top:8px;word-break:break-all">' +
    'https://luyendemaster.vercel.app</b></p>' +
    '<p style="color:#64748b;margin-top:32px;font-size:0.85rem;line-height:1.6">' +
    '⚠️ Hành vi sao chép &amp; triển khai trái phép mã nguồn là vi phạm bản quyền.</p>' +
    '</div></div>';
}


/* ══════════════════════════════════════════════════════════════════════
   🔑 SECTION 8 — ĐĂNG KÝ: KHÓA + MÃ 1 LẦN
   ══════════════════════════════════════════════════════════════════════ */
export async function checkRegistrationLock() {
  if (!db) return false;
  try {
    const snap = await get(ref(db, REGISTRATION_LOCK_NODE));
    return snap.exists() && snap.val() === true;
  } catch (e) { return false; }
}

export async function setRegistrationLock(locked) {
  if (!db || !isAdminSession()) return false;
  try {
    await set(ref(db, REGISTRATION_LOCK_NODE), !!locked);
    return true;
  } catch (e) { return false; }
}

/* ══════════════════════════════════════════════════════════════════════
   🛑 KHÓA TOÀN WEB (hiển thị bởi js/sitelock.js)
   ══════════════════════════════════════════════════════════════════════ */
export async function getSiteLock() {
  if (!db) return null;
  try { const snap = await get(ref(db, SITE_LOCK_NODE)); return snap.exists() ? snap.val() : null; } catch (e) { return null; }
}
export async function setSiteLock(locked, opt) {
  if (!db || !isAdminSession()) return false;
  opt = opt || {};
  const by = (getSession() && getSession().username) || "admin";
  const data = {
    locked: !!locked,
    title: String(opt.title || "").slice(0, 80),
    reason: String(opt.reason || "").slice(0, 600),
    until: opt.until ? Number(opt.until) : null,
    grace: Math.max(0, Math.min(600, Number(opt.grace) || 0)),
    by, at: Date.now()
  };
  try {
    await set(ref(db, SITE_LOCK_NODE), data);
    await push(ref(db, SITE_LOCK_LOG_NODE), { locked: data.locked, reason: data.reason, until: data.until, by, at: data.at });
    return true;
  } catch (e) { return false; }
}
export async function getSiteLockLog(n) {
  if (!db) return [];
  try {
    const snap = await get(ref(db, SITE_LOCK_LOG_NODE)); const out = [];
    if (snap.exists()) snap.forEach(ch => { out.push(ch.val()); });
    return out.sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, n || 5);
  } catch (e) { return []; }
}

export function generateRegistrationCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rand = () => {
    let s = "";
    for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  };
  return `LDM-${rand()}-${rand()}`;
}

export async function createRegistrationCode(note = "") {
  if (!db || !isAdminSession()) return null;
  try {
    const code = generateRegistrationCode();
    await set(ref(db, REGISTRATION_CODES_NODE + "/" + code), {
      used: false, createdAt: Date.now(),
      usedBy: "", usedAt: 0, note: String(note).slice(0, 200)
    });
    return code;
  } catch (e) { return null; }
}

export async function getRegistrationCodes() {
  if (!db) return [];
  try {
    const snap = await get(ref(db, REGISTRATION_CODES_NODE));
    const codes = [];
    if (snap.exists()) snap.forEach(ch => codes.push({ code: ch.key, ...ch.val() }));
    return codes;
  } catch (e) { return []; }
}

export async function deleteRegistrationCode(code) {
  if (!db || !isAdminSession()) return false;
  try {
    await remove(ref(db, REGISTRATION_CODES_NODE + "/" + code));
    return true;
  } catch (e) { return false; }
}

export async function validateRegistrationCode(code) {
  if (!db || !code) return { valid: false, reason: "Mã không hợp lệ" };
  try {
    const c = String(code).trim().toUpperCase();
    if (!/^LDM-[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(c)) {
      return { valid: false, reason: "Mã không đúng định dạng (VD: LDM-A7K2M-9XN4Q)" };
    }
    const snap = await get(ref(db, REGISTRATION_CODES_NODE + "/" + c));
    if (!snap.exists()) return { valid: false, reason: "Mã không tồn tại" };
    const v = snap.val();
    if (v.used) return { valid: false, reason: "Mã đã được sử dụng" };
    return { valid: true, code: c };
  } catch (e) {
    return { valid: false, reason: "Lỗi kiểm tra mã: " + e.message };
  }
}

export async function markCodeUsed(code, username) {
  if (!db) return false;
  try {
    const cRef = ref(db, REGISTRATION_CODES_NODE + "/" + code);
    const snap = await get(cRef);
    if (!snap.exists()) return false;
    const v = snap.val();
    if (v.used) return false;
    await set(cRef, {
      used: true, createdAt: v.createdAt || Date.now(),
      usedBy: String(username || "").slice(0, 100),
      usedAt: Date.now(), note: v.note || ""
    });
    return true;
  } catch (e) { return false; }
}


/* ══════════════════════════════════════════════════════════════════════
   🚫 SECTION 9 — KIỂM DUYỆT TỪ NGỮ
   ══════════════════════════════════════════════════════════════════════ */
export async function checkProfanitySetting() {
  if (!db) return false;
  try {
    const snap = await get(ref(db, PROFANITY_LOCK_NODE));
    return snap.exists() && snap.val() === true;
  } catch (e) { return false; }
}

export async function setProfanitySetting(enabled) {
  if (!db || !isAdminSession()) return false;
  try {
    await set(ref(db, PROFANITY_LOCK_NODE), !!enabled);
    return true;
  } catch (e) { return false; }
}


/* ══════════════════════════════════════════════════════════════════════
   📢 SECTION 10 — ANNOUNCEMENTS
   ══════════════════════════════════════════════════════════════════════ */
export async function getAnnouncements() {
  if (!db) return [];
  try {
    const snap = await get(ref(db, ANNOUNCEMENTS_NODE));
    const items = [];
    if (snap.exists()) snap.forEach(ch => {
      const v = ch.val();
      if (v && v.title) items.push({ id: ch.key, ...v });
    });
    items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return items;
  } catch (e) { return []; }
}

export async function createAnnouncement(title, content, author = "Admin") {
  if (!db || !isAdminSession()) return null;
  const t = String(title || "").trim();
  const c = String(content || "").trim();
  if (!t || t.length > 200) return null;
  if (!c || c.length > 5000) return null;
  try {
    const newRef = push(ref(db, ANNOUNCEMENTS_NODE));
    await set(newRef, {
      title: t, content: c,
      author: String(author || "Admin").slice(0, 100),
      createdAt: Date.now()
    });
    return newRef.key;
  } catch (e) { return null; }
}

export async function deleteAnnouncement(id) {
  if (!db || !isAdminSession() || !id) return false;
  try {
    await remove(ref(db, ANNOUNCEMENTS_NODE + "/" + id));
    return true;
  } catch (e) { return false; }
}

export async function getLatestAnnouncementTime() {
  if (!db) return 0;
  try {
    const snap = await get(ref(db, ANNOUNCEMENTS_NODE));
    if (!snap.exists()) return 0;
    let latest = 0;
    snap.forEach(ch => {
      const v = ch.val();
      if (v && typeof v.createdAt === "number" && v.createdAt > latest) latest = v.createdAt;
    });
    return latest;
  } catch (e) { return 0; }
}


/* ══════════════════════════════════════════════════════════════════════
   💰 SECTION 11 — LDM CURRENCY & SHOP SYSTEM
   ══════════════════════════════════════════════════════════════════════ */
export const SHOP_ITEMS = {
  pack_fire: {
    id: "pack_fire",
    name: "PACK FIRE",
    description: "Trang bị nền lửa rực cháy cho hồ sơ của bạn.",
    price: 499,
    icon: "🔥"
  },
  pack_sakura: {
    id: "pack_sakura",
    name: "PACK SAKURA",
    description: "Hoa anh đào rơi chầm chậm — chill và thư giãn.",
    price: 599,
    icon: "🌸"
  }
};

async function ensureProfile(username) {
  if (!db || !username) return false;
  try {
    const k = keyOf(username);
    const snap = await get(ref(db, `profiles/${k}`));
    if (snap.exists()) return true;
    await set(ref(db, `profiles/${k}`), {
      avatar: "🐱", avatarImg: "", bio: "", coins: 0,
      totalQuizzes: 0, loginCount: 1, streak: 1, lastLogin: Date.now(),
      bestScores: {}, achievements: {}, achievementDates: {}, recentActivity: [],
      createdAt: Date.now()
    });
    return true;
  } catch (e) { return false; }
}

export async function getUserCoins(username) {
  if (!db || !username) return 0;
  try {
    const k = keyOf(username);
    const snap = await get(ref(db, `profiles/${k}/coins`));
    return snap.exists() ? Number(snap.val()) || 0 : 0;
  } catch (e) { return 0; }
}

/* 🧾 SỔ GIAO DỊCH (txlog) — mọi lần cộng/trừ LDM hoặc Xu đều ghi 1 dòng, chỉ thêm không sửa/xoá được.
   u=key người dùng · c="ldm"|"xu" · d=±số lượng · b=số dư sau giao dịch · k=loại · n=ghi chú · at=thời điểm */
export async function logTx(username, cur, delta, kind, note, bal) {
  try {
    const d = Math.round(Number(delta) || 0);
    if (!db || !username || !d) return;
    await push(ref(db, "txlog"), {
      u: keyOf(username), c: cur === "xu" ? "xu" : "ldm", d,
      b: bal == null ? null : Math.round(Number(bal) || 0),
      k: String(kind || "other").slice(0, 24), n: String(note || "").slice(0, 120), at: Date.now()
    });
  } catch (e) { /* ghi sổ lỗi thì bỏ qua, không chặn giao dịch */ }
}

/* 🧊 ĐÓNG BĂNG (admin bật ở bảng giao dịch): frozen/<key> = {xu, reward}
   xu = khoá Xu · reward = tắt nhận thưởng (không cộng LDM/Xu). Kiểm tra ở máy khách chỉ là lớp 1; lớp thật nằm ở API. */
const _fzCache = {};
export async function getFrozen(username) {
  if (!db || !username) return {};
  const k = keyOf(username), c = _fzCache[k];
  if (c && Date.now() - c.at < 20000) return c.v;
  let v = {};
  try { const snap = await get(ref(db, "frozen/" + k)); v = snap.exists() ? (snap.val() || {}) : {}; } catch (e) { v = {}; }
  _fzCache[k] = { v, at: Date.now() };
  return v;
}
export const FROZEN_MSG = "Tài khoản đang bị tạm khoá nhận thưởng. Hãy liên hệ admin.";

export async function addCoins(username, amount, kind = "other", note = "") {
  if (!db || !username || !amount) return 0;
  if (Number(amount) > 0 && kind !== "admin_give" && !isAdminSession()) {
    const f = await getFrozen(username);
    if (f.reward) return 0;
  }
  await ensureProfile(username);
  try {
    const k = keyOf(username);
    let newVal = 0, before = 0;
    await runTransaction(ref(db, `profiles/${k}/coins`), (cur) => {
      const c = Number(cur) || 0;
      before = c;
      newVal = c + Number(amount);
      if (newVal > 1000000) newVal = 1000000;
      if (newVal < 0) newVal = 0;
      return newVal;
    });
    logTx(username, "ldm", newVal - before, kind, note, newVal);
    return newVal;
  } catch (e) { return 0; }
}

export async function getOwnedPacks(username) {
  if (!db || !username) return [];
  try {
    const k = keyOf(username);
    const snap = await get(ref(db, `profiles/${k}/ownedPacks`));
    if (!snap.exists()) return [];
    const v = snap.val();
    if (Array.isArray(v)) return v.filter(Boolean);
    if (typeof v === "object") return Object.values(v).filter(Boolean);
    return [];
  } catch (e) { return []; }
}

export async function buyPack(username, packId) {
  const item = SHOP_ITEMS[packId];
  if (!item) return { ok: false, reason: "Pack không tồn tại" };
  if (!db || !username) return { ok: false, reason: "Chưa đăng nhập" };
  await ensureProfile(username);
  try {
    const k = keyOf(username);
    const owned = await getOwnedPacks(username);
    if (owned.includes(packId)) {
      return { ok: false, reason: "Bạn đã sở hữu pack này rồi" };
    }
    let paid = false, reason = "";
    await runTransaction(ref(db, `profiles/${k}/coins`), (cur) => {
      const c = Number(cur) || 0;
      if (c < item.price) {
        reason = `Bạn cần thêm ${item.price - c} LDM nữa (hiện có ${c} LDM)`;
        return c;
      }
      paid = true;
      return c - item.price;
    });
    if (!paid) return { ok: false, reason: reason || "Không đủ LDM" };
    const newOwned = [...owned, packId];
    await set(ref(db, `profiles/${k}/ownedPacks`), newOwned);
    logTx(username, "ldm", -item.price, "shop_pack", packId, await getUserCoins(username));
    return { ok: true };
  } catch(e) {
    return { ok: false, reason: "Lỗi: " + e.message };
  }
}

export async function getActiveBackground(username) {
  if (!db || !username) return "default";
  try {
    const k = keyOf(username);
    const snap = await get(ref(db, `profiles/${k}/activeBg`));
    return snap.exists() ? String(snap.val()) : "default";
  } catch(e) { return "default"; }
}

export async function setActiveBackground(username, bgId) {
  if (!db || !username) return false;
  await ensureProfile(username);
  try {
    const k = keyOf(username);
    await set(ref(db, `profiles/${k}/activeBg`), bgId || "default");
    return true;
  } catch(e) { return false; }
}


/* ══════════════════════════════════════════════════════════════════════
   📐 SECTION 11B — MATH TEST PURCHASE
   ══════════════════════════════════════════════════════════════════════ */

/**
 * Đọc giá đề Toán hiện tại từ config/mathPrice.
 * Fallback MATH_PRICE_DEFAULT (75) nếu chưa có trong DB.
 */
export async function getMathPrice() {
  if (!db) return MATH_PRICE_DEFAULT;
  try {
    const snap = await get(ref(db, MATH_PRICE_NODE));
    const v = snap.exists() ? Number(snap.val()) : MATH_PRICE_DEFAULT;
    return Number.isFinite(v) && v >= 0 ? v : MATH_PRICE_DEFAULT;
  } catch (e) {
    return MATH_PRICE_DEFAULT;
  }
}

/**
 * Admin đổi giá đề Toán.
 * @param {number} price - giá mới (0 - 100000)
 */
export async function setMathPrice(price) {
  if (!db || !isAdminSession()) return false;
  const p = Math.max(0, Math.floor(Number(price) || 0));
  if (p > 100000) return false;
  try {
    await set(ref(db, MATH_PRICE_NODE), p);
    return true;
  } catch (e) { return false; }
}

/**
 * Kiểm tra user đã mua đề Toán chưa.
 */
export async function checkMathOwnership(username) {
  if (!db || !username) return false;
  try {
    const k = keyOf(username);
    const snap = await get(ref(db, `profiles/${k}/ownedPacks`));
    if (!snap.exists()) return false;
    const v = snap.val();
    const arr = Array.isArray(v) ? v : Object.values(v || {});
    return arr.includes(MATH_PACK_ID);
  } catch (e) {
    return false;
  }
}

/**
 * Mua đề Toán.
 * - Kiểm tra đã sở hữu chưa
 * - Trừ LDM theo giá hiện tại (runTransaction → an toàn race condition)
 * - Thêm MATH_PACK_ID vào ownedPacks
 */
export async function buyMathTest(username) {
  if (!db || !username) return { ok: false, reason: "Chưa đăng nhập" };

  await ensureProfile(username);

  try {
    const price = await getMathPrice();
    if (!Number.isFinite(price) || price < 0) {
      return { ok: false, reason: "Giá chưa được cấu hình đúng" };
    }

    const k = keyOf(username);
    const owned = await getOwnedPacks(username);

    if (owned.includes(MATH_PACK_ID)) {
      return { ok: false, reason: "Bạn đã mở khoá đề Toán rồi" };
    }

    let paid = false;
    let reason = "";
    await runTransaction(ref(db, `profiles/${k}/coins`), (cur) => {
      const c = Number(cur) || 0;
      if (c < price) {
        const gap = price - c;
        reason = `Cần thêm ${gap.toLocaleString("vi-VN")} LDM nữa (hiện có ${c.toLocaleString("vi-VN")} LDM)`;
        return c;
      }
      paid = true;
      return c - price;
    });

    if (!paid) {
      return { ok: false, reason: reason || "Không đủ LDM" };
    }

    const newOwned = [...owned, MATH_PACK_ID];
    await set(ref(db, `profiles/${k}/ownedPacks`), newOwned);
    logTx(username, "ldm", -price, "shop_math", MATH_PACK_ID, await getUserCoins(username));

    return { ok: true, price };
  } catch (e) {
    return { ok: false, reason: "Lỗi: " + e.message };
  }
}


/* ✅ ĐIỂM DANH THEO CHUỖI (streak) — Admin cũng được
   Đăng nhập mỗi ngày (giờ Việt Nam) để giữ chuỗi: ngày 1→7 thưởng tăng dần, ngày 7 là quà lớn; sau ngày 7 quay lại ngày 1.
   Bỏ lỡ 1 ngày → chuỗi về ngày 1. Dữ liệu: profiles/<key>/loginStreak = {n: tổng ngày liên tiếp, day: ô 1..7, last: "YYYY-MM-DD", best}
   (hằng số + hàm thuần để inline ở đây, không import thêm từ config.js — tránh crash khi trình duyệt còn cache config.js cũ) */
export const DAILY_STREAK_REWARDS = [15, 20, 25, 30, 40, 50, 80];
export const vnDay = (t = Date.now()) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);

/* Hàm thuần: cur = loginStreak hiện có (hoặc null). Trả null nếu hôm nay đã điểm danh, ngược lại trả trạng thái mới. */
export function nextDaily(cur, today, yesterday) {
  if (cur && cur.last === today) return null;
  const n0 = Math.max(0, Math.floor(Number(cur && cur.n) || 0)), d0 = Math.max(0, Math.floor(Number(cur && cur.day) || 0));
  const cont = !!cur && cur.last === yesterday;
  const n = cont ? n0 + 1 : 1;
  const day = cont ? (d0 >= DAILY_STREAK_REWARDS.length || d0 < 1 ? 1 : d0 + 1) : 1;
  return { n, day, last: today, best: Math.max(Math.floor(Number(cur && cur.best) || 0), n) };
}

/* Trạng thái để vẽ bảng 7 ô: day = ô đã đạt hôm nay (0 nếu chuỗi đã đứt), nextDay = ô sẽ nhận lần điểm danh kế tiếp */
export async function getDailyStatus(username) {
  const today = vnDay(), yesterday = vnDay(Date.now() - 86400e3);
  const off = !(await (await import("/js/settings.js")).getSettings()).daily;
  let cur = null;
  if (db && username) { try { const snap = await get(ref(db, `profiles/${keyOf(username)}/loginStreak`)); cur = snap.exists() ? snap.val() : null; } catch (e) {} }
  const claimedToday = !!cur && cur.last === today, alive = claimedToday || (!!cur && cur.last === yesterday);
  const L = DAILY_STREAK_REWARDS.length, day = alive ? Math.min(L, Math.max(1, Number(cur.day) || 1)) : 0;
  const nextDay = claimedToday ? (day >= L ? 1 : day + 1) : (alive ? (day >= L ? 1 : day + 1) : 1);
  return { off, claimedToday, alive, n: alive ? (Number(cur.n) || 0) : 0, day, nextDay, best: Math.max(Number(cur && cur.best) || 0, alive ? Number(cur.n) || 0 : 0), rewards: DAILY_STREAK_REWARDS };
}

/* Điểm danh hôm nay. Trả {claimed:false} nếu đã nhận rồi, hoặc {claimed:true, day, n, amount}. Chạy trong transaction nên mở 2 tab cũng chỉ nhận 1 lần. */
export async function claimDailyStreak(username) {
  if (!db || !username || !(await (await import("/js/settings.js")).getSettings()).daily) return { claimed: false };
  await ensureProfile(username);
  try {
    const k = keyOf(username), today = vnDay(), yesterday = vnDay(Date.now() - 86400e3);
    const legacy = await get(ref(db, `profiles/${k}/lastDailyBonus`));
    let state = null;
    const tr = await runTransaction(ref(db, `profiles/${k}/loginStreak`), (cur) => {
      state = nextDaily(cur, today, yesterday);
      return state ? state : cur;                    // đã điểm danh hôm nay → không đổi (không trả undefined: lần chạy đầu có thể nhận null)
    });
    if (!state || !tr.committed) return { claimed: false };
    await set(ref(db, `profiles/${k}/lastDailyBonus`), today);
    /* Đã nhận +15 hôm nay bằng bản cũ (trước khi có chuỗi): ghi nhận chuỗi nhưng không thưởng lần nữa */
    if (legacy.exists() && String(legacy.val()) === today && state.n === 1) return { claimed: false, migrated: true };
    const amount = DAILY_STREAK_REWARDS[state.day - 1] || DAILY_STREAK_REWARDS[0];
    await addCoins(username, amount, "daily", `Điểm danh ngày ${state.day}/${DAILY_STREAK_REWARDS.length} · chuỗi ${state.n} ngày`);
    return { claimed: true, day: state.day, n: state.n, amount, best: state.best };
  } catch (e) { console.warn("[daily]", e); return { claimed: false }; }
}

/* Giữ tên cũ cho chỗ nào còn gọi: trả true nếu vừa nhận thưởng */
export async function checkAndAwardDaily(username) {
  return !!(await claimDailyStreak(username)).claimed;
}


/* ══════════════════════════════════════════════════════════════════════
   🪙 SECTION 12 — REWARD SYSTEM
   ══════════════════════════════════════════════════════════════════════ */
const QUIZ_BASE_REWARD     = 10;
const QUIZ_PERFECT_BONUS   = 40;
const TOWER_PER_FLOOR      = 3;

/**
 * Cộng LDM khi hoàn thành quiz (Admin cũng nhận)
 */
export async function awardQuizCoins(username, score, info = {}) {
  if (!db || !username) return { earned: 0, balance: 0 };

  const sc = Number(score) || 0;
  if (sc < 0) return { earned: 0, balance: 0 };

  try {
    const m = await import("/js/api.js");
    if (!m.hasToken()) { rewardNote("Hãy đăng xuất rồi đăng nhập lại để nhận thưởng làm bài."); return { earned: 0, balance: 0 }; }
    const r = await m.api("xu", { action: "quiz", score: sc });
    if (!r.ok) { rewardNote("Chưa cộng được thưởng: " + r.err); return { earned: 0, balance: 0 }; }
    if (!r.earned) { rewardNote(r.reason); return { earned: 0, balance: 0 }; }
    rewardNote("+" + r.earned + " LDM · hôm nay đã nhận " + r.used + "/" + r.cap + " lần");
    await sendMail(username, "🎁 Phần thưởng làm bài",
      "Hello " + (info.name || username) + "!\nChúng tôi thấy bạn vừa làm bài " + (info.subject || "trắc nghiệm")
      + " và đạt " + String(sc).replace(".", ",") + "/10 điểm.\nGửi tặng bạn " + r.earned + " LDM (đã cộng vào tài khoản).\nBy LuyenDeMaster!");
    return { earned: r.earned, balance: r.balance };
  } catch (e) {
    console.warn("[reward] awardQuizCoins:", e);
    return { earned: 0, balance: 0 };
  }
}

function rewardNote(text) {
  if (typeof document === "undefined" || !text) return;
  const d = document.createElement("div");
  d.textContent = "🪙 " + text;
  d.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);top:calc(12px + env(safe-area-inset-top,0px));z-index:9500;max-width:90vw;padding:10px 16px;border-radius:12px;background:#1e293b;color:#fff;font:600 .9rem system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)";
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 5000);
}

/* 📬 HÒM THƯ — profiles/<key>/mail/<id> = {title, body, at, read}. Giữ tối đa 30 thư mới nhất. */
const MAIL_MAX = 30;

export async function getMail(username) {
  if (!db || !username) return [];
  try {
    const snap = await get(ref(db, `profiles/${keyOf(username)}/mail`));
    const v = snap.exists() ? snap.val() : {};
    return Object.entries(v).map(([id, m]) => ({ ...m, id })).sort((a, b) => b.at - a.at);
  } catch (e) { return []; }
}

export async function sendMail(username, title, body) {
  if (!db || !username) return false;
  try {
    const base = `profiles/${keyOf(username)}/mail`;
    const sent = await push(ref(db, base), { title, body, at: Date.now(), read: false });
    import("/js/api.js").then(a => a.hasToken() && a.api("push", { action: "mail", id: sent.key })).catch(() => {});   // 🔔 báo về máy
    const old = (await getMail(username)).slice(MAIL_MAX);
    await Promise.all(old.map((m) => set(ref(db, `${base}/${m.id}`), null)));
    return true;
  } catch (e) { console.warn("[mail]", e); return false; }
}

export async function markMailRead(username, ids) {
  if (!db || !username) return;
  try {
    await Promise.all(ids.map((id) => set(ref(db, `profiles/${keyOf(username)}/mail/${id}/read`), true)));
  } catch (e) {}
}

/**
 * Cộng LDM khi chơi Tower (Admin cũng nhận)
 */
export async function awardTowerCoins(username, floors) {
  if (!db || !username) return { earned: 0, balance: 0 };

  const f = Math.max(0, Math.floor(Number(floors) || 0));
  if (f <= 0) return { earned: 0, balance: 0 };

  const earned = f * TOWER_PER_FLOOR;

  try {
    const newBal = await addCoins(username, earned, "tower", f + " tầng");
    return { earned, balance: newBal };
  } catch (e) {
    console.warn("[reward] awardTowerCoins:", e);
    return { earned: 0, balance: 0 };
  }
}


/* ══════════════════════════════════════════════════════════════════════
   🎁 SECTION 13 — GIFT CODES
   ══════════════════════════════════════════════════════════════════════ */
export async function createGiftCode(code, amount, maxUses = 1, note = "") {
  if (!db || !isAdminSession()) return { ok: false, reason: "Chưa đăng nhập admin" };

  const c = String(code || "").trim().toUpperCase();
  if (!c) return { ok: false, reason: "Mã không được rỗng" };
  if (!/^[A-Z0-9_-]{3,30}$/.test(c)) {
    return { ok: false, reason: "Mã chỉ gồm A-Z, 0-9, gạch dưới, 3-30 ký tự" };
  }

  const amt = Number(amount);
  if (!amt || amt <= 0) return { ok: false, reason: "Số LDM phải > 0" };
  if (amt > 100000) return { ok: false, reason: "Tối đa 100.000 LDM/mã" };

  const mx = Math.max(0, Math.floor(Number(maxUses) || 0));
  if (mx > 1000) return { ok: false, reason: "Tối đa 1000 người/mã" };

  try {
    const codeRef = ref(db, `${GIFT_CODES_NODE}/${c}`);
    const snap = await get(codeRef);
    if (snap.exists()) return { ok: false, reason: "Mã đã tồn tại" };

    await set(codeRef, {
      amount: amt, maxUses: mx, useCount: 0, used: false,
      createdAt: Date.now(),
      createdBy: (_session && _session.username) || "admin",
      note: String(note || "").slice(0, 200),
      redeemedBy: {}
    });

    return { ok: true, code: c };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

export async function getGiftCodes() {
  if (!db) return [];
  try {
    const snap = await get(ref(db, GIFT_CODES_NODE));
    if (!snap.exists()) return [];
    const codes = [];
    snap.forEach(ch => {
      const v = ch.val() || {};
      codes.push({ code: ch.key, ...v });
    });
    codes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return codes;
  } catch (e) { return []; }
}

export async function deleteGiftCode(code) {
  if (!db || !isAdminSession()) return false;
  const c = String(code || "").trim().toUpperCase();
  if (!c) return false;
  try {
    await remove(ref(db, `${GIFT_CODES_NODE}/${c}`));
    return true;
  } catch (e) { return false; }
}

export async function redeemGiftCode(code, username) {
  if (!db || !username) return { ok: false, reason: "Chưa đăng nhập" };

  const c = String(code || "").trim().toUpperCase();
  if (!c) return { ok: false, reason: "Vui lòng nhập mã" };
  if ((await getFrozen(username)).reward) return { ok: false, reason: FROZEN_MSG };

  await ensureProfile(username);

  try {
    const codeRef = ref(db, `${GIFT_CODES_NODE}/${c}`);
    let result = { ok: false, reason: "Lỗi không xác định" };
    let amount = 0;

    await runTransaction(codeRef, (current) => {
      if (current === null) {
        result = { ok: false, reason: "Mã không tồn tại" };
        return current;
      }

      const v = current || {};
      const useCount = Number(v.useCount) || 0;
      const maxUses  = Number(v.maxUses)  || 0;
      const isUnlimited = maxUses === 0;

      if (!isUnlimited && useCount >= maxUses) {
        result = { ok: false, reason: "Mã đã hết lượt sử dụng" };
        return current;
      }

      const k = keyOf(username);
      const redeemedBy = v.redeemedBy || {};
      if (redeemedBy[k]) {
        result = { ok: false, reason: "Bạn đã sử dụng mã này rồi" };
        return current;
      }

      const newUseCount = useCount + 1;
      amount = Number(v.amount) || 0;
      result = { ok: true, amount };

      return {
        ...v,
        useCount: newUseCount,
        used: !isUnlimited && newUseCount >= maxUses,
        redeemedBy: { ...redeemedBy, [k]: Date.now() }
      };
    });

    if (result.ok && amount > 0) {
      await addCoins(username, amount, "giftcode", c);
    }
    return result;
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}


/* ══════════════════════════════════════════════════════════════════════
   🧹 SECTION 14 — CLEANUP LEGACY STORAGE
   ══════════════════════════════════════════════════════════════════════ */
(function _cleanupLegacyStorage() {
  try {
    const oldKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k === "banned_ip_sim" ||
          (k.startsWith("ban_") && !k.startsWith(BAN_PREFIX)) ||
          (k.startsWith("banned_") && !k.startsWith(BAN_PREFIX)) ||
          (k.startsWith("violations_") && !k.startsWith(BAN_PREFIX))) {
        oldKeys.push(k);
      }
    }
    oldKeys.forEach(x => { try { localStorage.removeItem(x); } catch (e) {} });

    // Xoá mọi ban local còn sót lại từ thời auto-ban (chạy 1 lần)
    if (localStorage.getItem("qp_noautoban_v1") !== "done") {
      clearAllLocalBans();
      localStorage.setItem("qp_noautoban_v1", "done");
    }

    if (localStorage.getItem("qp_unban_v1") !== "done") {
      const banKeys = [];
      for (let a = 0; a < localStorage.length; a++) {
        const kk = localStorage.key(a);
        if (kk && kk.startsWith(BAN_PREFIX)) banKeys.push(kk);
      }
      banKeys.forEach(x => { try { localStorage.removeItem(x); } catch (e) {} });
      localStorage.setItem("qp_unban_v1", "done");
    }
  } catch (e) {}
})();

/* báo danh thiết bị (và thoát nếu bị đăng xuất từ xa) */
if (typeof document !== "undefined") import("/js/device.js").catch(() => {});
