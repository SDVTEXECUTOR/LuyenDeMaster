/* js/app/01-core-ui.js — phần 1/9 của trang chủ (Khởi động: thông báo thưởng, toast, màn hình, ban, mã đăng ký).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";

const {
db, getSession, saveSession, loadSession, clearSession, isAdminSession, isAdminUsername,
normText, nameHash, checkProfanity, keyOf,
getBanKey, getViolationKey, clearAllLocalBans,
checkFirebaseBan, recordFirebaseViolation, recordViolation,
syncUnbanEpoch, checkDomain, showDomainWarning,
checkRegistrationLock, validateRegistrationCode, markCodeUsed,
checkProfanitySetting,
awardQuizCoins, checkAndAwardDaily, claimDailyStreak, getDailyStatus, getUserCoins,
checkMathOwnership, getMathPrice
} = core;
const { esc, fmtMs, fmtMsShort, fmtDate, shuffle, checkTextAnswer, fmtScore } = utils;
const { createMusicPlayer } = musicMod;
const { TERMS: EN_TERMS, EXAMS: EN_EXAMS, examById, examBySubject } = englishIdx;
const { installAntiCheat } = anticheatMod;
const flMod = window.__flMod, restMod = window.__restMod;
const {
findAdmin,
TAB_SWITCH_WARN, SUSPICIOUS_TIME_MS,
SUBJECTS_META, LEADERBOARD_SUBJECTS_META,
NEWS_LAST_SEEN_KEY
} = configMod;
const { ref, push, set, get, serverTimestamp, runTransaction, remove, update } = firebaseMod;

const __boot = document.getElementById('boot');
if (__boot) __boot.style.display = 'none';


const $ = id => {
  const el = document.getElementById(id);
  if (!el) console.warn(`[Cảnh báo] Không tìm thấy phần tử có id="${id}"`);
  return el;
};
const L = "ABCD";

/* ══════════════════════════════════════════════════════════════════
   🎬 HIỆU ỨNG NHẬN THƯỞNG (IFRAME OVERLAY)
   ══════════════════════════════════════════════════════════════════ */
function showCollectAnim(amount, reason, balance, extra) {
  return new Promise((resolve) => {
    const existing = document.getElementById("collectOverlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "collectOverlay";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:5000;background:#000;opacity:0;transition:opacity 0.25s ease;";

    const iframe = document.createElement("iframe");
    const qs = new URLSearchParams({
      amount: String(amount),
      reason: String(reason || "quiz"),
      balance: String(balance || 0)
    });
    if (extra && extra.label) qs.set("label", String(extra.label));
    if (extra && extra.sub) qs.set("sub", String(extra.sub));
    iframe.src = "/cutscene/hieuungcollect.html?" + qs.toString();
    iframe.style.cssText =
      "width:100%;height:100%;border:0;background:transparent;display:block;";
    iframe.setAttribute("allow", "autoplay");
    iframe.setAttribute("scrolling", "no");

    overlay.appendChild(iframe);
    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = "1"; });

    const cleanup = () => {
      window.removeEventListener("message", handler);
      overlay.style.opacity = "0";
      setTimeout(() => { overlay.remove(); resolve(); }, 250);
    };
    const handler = (e) => {
      if (e.origin !== window.location.origin) return;
      if (e.data && e.data.type === "collect:done") cleanup();
    };
    window.addEventListener("message", handler);

    setTimeout(() => {
      if (document.getElementById("collectOverlay")) cleanup();
    }, 6000);
  });
}

const TRIAN_VIDEO_SRC = "cutscene/trian.mp4";
const TRIAN_RED_DURATION_MS = 1400;
const TRIAN_LOW_SCORE_THRESHOLD = 8;
const TRIAN_LOW_SCORE_DELAY_MS = 3000;

const ANN_NODE = "config/announcements";
const NEWS_LAST_SEEN = NEWS_LAST_SEEN_KEY || "qp_news_last_seen";

async function safeGetAnnouncements() {
  if (typeof core.getAnnouncements === "function") {
    try { return await core.getAnnouncements(); }
    catch(e) { console.warn("[news] core.getAnnouncements failed, fallback:", e.message); }
  }
  try {
    if (!db) return [];
    const snap = await get(ref(db, ANN_NODE));
    const items = [];
    if (snap.exists()) {
      snap.forEach(ch => {
        const v = ch.val();
        if (v && v.title) items.push({ id: ch.key, ...v });
      });
    }
    items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return items;
  } catch(e) {
    console.warn("[news] fallback get failed:", e);
    return [];
  }
}

async function safeGetLatestAnnouncementTime() {
  if (typeof core.getLatestAnnouncementTime === "function") {
    try { return await core.getLatestAnnouncementTime(); }
    catch(e) { console.warn("[news] core.getLatestAnnouncementTime failed:", e.message); }
  }
  try {
    if (!db) return 0;
    const snap = await get(ref(db, ANN_NODE));
    if (!snap.exists()) return 0;
    let latest = 0;
    snap.forEach(ch => {
      const v = ch.val();
      if (v && typeof v.createdAt === "number" && v.createdAt > latest) latest = v.createdAt;
    });
    return latest;
  } catch(e) { return 0; }
}

function showToast(msg, isErr) {
const t = $("toast");
t.textContent = msg;
t.className = "toast show" + (isErr ? " error" : "");
clearTimeout(showToast._t);
showToast._t = setTimeout(() => t.classList.remove("show"), 4000);
}
function ovOn(t) { $("ovtxt").textContent = t || "Đang xử lý…"; $("ov").classList.remove("hide"); }
function ovOff() { $("ov").classList.add("hide"); }
function skeleton(n) { return Array.from({ length: n }, () => '<div class="skel"></div>').join(""); }
async function sha256Hex(str) {
const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function show(id) {
["auth","app","quiz","result"].forEach(s => $(s).classList.toggle("hide", s !== id));
window.scrollTo({ top: 0, behavior: 'smooth' });
}
function showBanScreen(name) {
if (isAdminSession()) return;
document.body.innerHTML =
'<div class="ban-screen">' +
'<h1>🚫 TÀI KHOẢN ĐÃ BỊ KHÓA</h1>' +
'<p>Tài khoản <b>"' + esc(name) + '"</b> đã bị quản trị viên (admin) khóa.<br><br>' +
'Vui lòng liên hệ quản trị nếu có khiếu nại.</p>' +
'<button class="p" style="margin-top:24px" id="banReload">Tải lại trang</button>' +
'</div>';
const b = document.getElementById("banReload");
if (b) b.onclick = () => location.reload();
}

function promptRegistrationCode() {
  return new Promise((resolve) => {
    const mask = $("codeMask"), input = $("codeInput"), status = $("codeStatus"), error = $("codeError"), wrap = $("codeInputWrap"), btnConfirm = $("codeConfirm"), btnCancel = $("codeCancel");
    input.value = ""; status.textContent = ""; error.textContent = ""; wrap.classList.remove("shake");
    btnConfirm.disabled = false; btnConfirm.innerHTML = "✓ Xác nhận";
    input.oninput = () => {
      let v = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (v.startsWith("LDM")) v = v.slice(3);
      if (v.length > 5)  v = v.slice(0, 5)  + "-" + v.slice(5, 10);
      if (v.length > 11) v = v.slice(0, 11);
      v = "LDM-" + v;
      input.value = v;
      if (v.length < 15) { status.textContent = ""; }
      else if (/^LDM-[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(v)) { status.textContent = "✓"; status.style.color = "var(--ok)"; }
      else { status.textContent = "…"; status.style.color = "var(--mut)"; }
    };
    const cleanup = () => {
      mask.classList.remove("on"); input.oninput = null; btnConfirm.onclick = null; btnCancel.onclick = null; input.onkeydown = null; mask.onclick = null;
    };
    const confirm = async () => {
      const code = input.value.trim();
      if (!/^LDM-[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(code)) {
        error.textContent = "❌ Mã không đúng định dạng (LDM-XXXXX-XXXXX)";
        wrap.classList.remove("shake"); void wrap.offsetWidth; wrap.classList.add("shake");
        return;
      }
      btnConfirm.disabled = true; btnConfirm.innerHTML = '<span class="code-loading"></span> Đang kiểm tra…'; error.textContent = "";
      try {
        const check = await validateRegistrationCode(code);
        if (!check.valid) {
          error.textContent = "❌ " + check.reason;
          wrap.classList.remove("shake"); void wrap.offsetWidth; wrap.classList.add("shake");
          btnConfirm.disabled = false; btnConfirm.innerHTML = "✓ Xác nhận";
          return;
        }
        cleanup(); resolve(check.code);
      } catch (e) {
        error.textContent = "❌ Lỗi: " + e.message;
        btnConfirm.disabled = false; btnConfirm.innerHTML = "✓ Xác nhận";
      }
    };
    btnConfirm.onclick = confirm;
    btnCancel.onclick  = () => { cleanup(); resolve(null); };
    input.onkeydown = (e) => {
      if (e.key === "Enter")     { e.preventDefault(); confirm(); }
      else if (e.key === "Escape") { cleanup(); resolve(null); }
    };
    mask.onclick = (e) => { if (e.target === mask) { cleanup(); resolve(null); } };
    mask.classList.add("on");
    setTimeout(() => input.focus(), 150);
  });
}
