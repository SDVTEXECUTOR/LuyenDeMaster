import { initXuCodes } from "/js/admin/xucodes.js";
import { initLedger } from "/js/admin/ledger.js";
import { initInvites } from "/js/admin/invites.js";
import { initTerms } from "/js/admin/terms.js";
import { initAiReports } from "/js/admin/aireports.js";
import { initSettings } from "/js/admin/settings.js";
import { api } from "/js/api.js";
import { NEWS_DEST, newsHtml, newsToken } from "/js/news-links.js";

function showFatalError(msg) {
  try {
    const boot = document.getElementById('boot');
    if (boot) boot.style.display = 'none';
    const err = document.getElementById('errorScreen');
    const errMsg = document.getElementById('errorMsg');
    const panel = document.getElementById('panel');
    const denied = document.getElementById('denied');
    if (panel) panel.classList.add('hide');
    if (denied) denied.classList.add('hide');
    if (err && errMsg) { errMsg.textContent = msg; err.classList.remove('hide'); }
  } catch(e) {}
}
window.addEventListener('error', (e) => {
  console.error('[adminpanel] Uncaught:', e.error || e.message);
  showFatalError((e.error && e.error.stack) || e.message || 'Lỗi không xác định');
});
window.addEventListener('unhandledrejection', (e) => {
  console.error('[adminpanel] Unhandled:', e.reason);
  showFatalError((e.reason && (e.reason.stack || e.reason.message)) || String(e.reason) || 'Promise bị reject');
});

let core, utils, config, firebase;
const BUILD_V = Date.now();
try {
  core     = await import(`/js/core.js`);
  utils    = await import(`/js/utils.js`);
  config   = await import(`/js/config.js`);
  firebase = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js");
} catch (e) {
  console.error('Import failed:', e);
  showFatalError('Không tải được module:\n' + e.message);
  throw e;
}

const { ref, get, set, remove, serverTimestamp } = firebase;
const $ = id => document.getElementById(id);

const requiredExports = [
  'db','loadSession','saveSession','isAdminSession','isAdminUsername','clearAllLocalBans','keyOf',
  'checkRegistrationLock','setRegistrationLock','createRegistrationCode','getRegistrationCodes','deleteRegistrationCode',
  'checkProfanitySetting','setProfanitySetting',
  'createGiftCode','getGiftCodes','deleteGiftCode','redeemGiftCode','addCoins',
  'getMathPrice','setMathPrice'
];
const missing = requiredExports.filter(k => typeof core[k] === 'undefined');
if (missing.length) {
  showFatalError('Thiếu export trong core:\n\n' + missing.join('\n'));
  throw new Error('Missing exports');
}

const {
  db, loadSession, saveSession, isAdminSession, isAdminUsername,
  clearAllLocalBans, keyOf,
  getMathPrice, setMathPrice
} = core;
const { esc, fmtMsShort, fmtDate } = utils;
const { ADMIN_USER, ADMIN_PROFILE, UNBAN_NODE, UNBAN_LOCAL_KEY } = config;

const ANN_NODE = "config/announcements";

async function safeGetAnnouncements() {
  if (typeof core.getAnnouncements === "function") {
    try { return await core.getAnnouncements(); }
    catch(e) { console.warn("[ann] failed:", e.message); }
  }
  try {
    if (!db) return [];
    const snap = await get(ref(db, ANN_NODE));
    const items = [];
    if (snap.exists()) snap.forEach(ch => {
      const v = ch.val();
      if (v && v.title) items.push({ id: ch.key, ...v });
    });
    items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return items;
  } catch(e) { return []; }
}

async function safeCreateAnnouncement(title, content, author) {
  if (typeof core.createAnnouncement === "function") {
    try { return await core.createAnnouncement(title, content, author); }
    catch(e) { console.warn("[ann] failed:", e.message); }
  }
  try {
    if (!db) return null;
    const t = String(title || "").trim();
    const c = String(content || "").trim();
    if (!t || t.length > 200 || !c || c.length > 5000) return null;
    const newRef = firebase.push(ref(db, ANN_NODE));
    await set(newRef, {
      title: t, content: c,
      author: String(author || "Admin").slice(0, 100),
      createdAt: Date.now()
    });
    return newRef.key;
  } catch(e) { return null; }
}

async function safeDeleteAnnouncement(id) {
  if (typeof core.deleteAnnouncement === "function") {
    try { return await core.deleteAnnouncement(id); }
    catch(e) { console.warn("[ann] failed:", e.message); }
  }
  try {
    if (!db || !id) return false;
    await remove(ref(db, ANN_NODE + "/" + id));
    return true;
  } catch(e) { return false; }
}

function ovOn(t) { $("ovtxt").textContent = t || "Đang xử lý…"; $("ov").classList.remove("hide"); }
function ovOff() { $("ov").classList.add("hide"); }
function showToast(msg, isErr) {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast show" + (isErr ? " error" : "");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove("show"), 3500);
}
function confirmBox(title, body, onConfirm, danger = true) {
  $("cfTitle").textContent = title;
  $("cfBody").innerHTML = body;
  $("cfYes").className = danger ? "danger" : "success";
  $("cfYes").textContent = "Xác nhận";
  $("confirmMask").classList.add("on");
  const cleanup = () => {
    $("cfYes").onclick = null;
    $("cfNo").onclick = null;
    $("confirmMask").classList.remove("on");
  };
  $("cfNo").onclick = cleanup;
  $("cfYes").onclick = async () => { cleanup(); await onConfirm(); };
}

let allAccounts = [];
let filterMode = "all";
let searchQuery = "";
let currentAdmin = null;
let showAllCodes = false;

function tickClock() {
  const now = new Date();
  const days = ["CN","T2","T3","T4","T5","T6","T7"];
  const el = $("liveClock");
  if (el) el.textContent = `📅 ${days[now.getDay()]}, ${now.toLocaleDateString("vi-VN")} · ⏰ ${now.toLocaleTimeString("vi-VN")}`;
}
setInterval(tickClock, 1000);
tickClock();

function checkAccess() {
  const s = loadSession();
  if (!s || !s.isAdmin || !isAdminUsername(s.username)) return false;
  saveSession(s);
  if (!isAdminSession()) return false;
  currentAdmin = s;
  $("admName").textContent = s.name || ADMIN_PROFILE.name;
  $("admUser").textContent = "@" + (s.username || ADMIN_PROFILE.username);
  return true;
}

async function loadLockStatus() {
  try {
    const isLocked = await core.checkRegistrationLock();
    $("lockCheckbox").checked = isLocked;
    $("lockStatus").innerHTML = isLocked
      ? '<span style="color:var(--bad);font-weight:700">🔒 ĐANG KHÓA</span> — Học sinh cần mã đăng ký'
      : '<span style="color:var(--ok);font-weight:700">🔓 ĐANG MỞ</span> — Ai cũng có thể đăng ký';
  } catch (e) { $("lockStatus").textContent = "Lỗi: " + e.message; }
}

async function toggleLock() {
  const newState = $("lockCheckbox").checked;
  if (!confirm(newState ? "🔒 Bật KHÓA đăng ký?" : "🔓 MỞ khóa đăng ký?")) {
    $("lockCheckbox").checked = !newState; return;
  }
  try {
    ovOn("Đang cập nhật…");
    const ok = await core.setRegistrationLock(newState);
    ovOff();
    if (ok) { showToast(newState ? "🔒 Đã khóa" : "🔓 Đã mở"); loadLockStatus(); }
    else { showToast("Không thể cập nhật.", true); $("lockCheckbox").checked = !newState; }
  } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); $("lockCheckbox").checked = !newState; }
}

async function loadProfanityStatus() {
  try {
    const isEnabled = await core.checkProfanitySetting();
    $("profanityCheckbox").checked = isEnabled;
    $("profanityStatus").innerHTML = isEnabled
      ? '<span style="color:var(--bad);font-weight:700">🚫 ĐANG BẬT</span>'
      : '<span style="color:var(--ok);font-weight:700">✅ ĐANG TẮT</span>';
  } catch (e) { $("profanityStatus").textContent = "Lỗi: " + e.message; }
}

async function toggleProfanity() {
  const newState = $("profanityCheckbox").checked;
  if (!confirm(newState ? "🚫 Bật kiểm duyệt?" : "✅ Tắt kiểm duyệt?")) {
    $("profanityCheckbox").checked = !newState; return;
  }
  try {
    ovOn("Đang cập nhật…");
    const ok = await core.setProfanitySetting(newState);
    ovOff();
    if (ok) { showToast(newState ? "🚫 Đã bật" : "✅ Đã tắt"); loadProfanityStatus(); }
    else { showToast("Không thể cập nhật.", true); $("profanityCheckbox").checked = !newState; }
  } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); $("profanityCheckbox").checked = !newState; }
}

async function loadNoelStatus() {
  try {
    const sn = await get(ref(db, "config/noelEnabled"));
    const on = !sn.exists() || sn.val() !== false;
    $("noelCheckbox").checked = on;
    $("noelStatus").innerHTML = on ? '<span style="color:var(--ok);font-weight:700">🎄 ĐANG BẬT</span>' : '<span style="color:var(--bad);font-weight:700">⛔ ĐANG TẮT</span>';
  } catch (e) { $("noelStatus").textContent = "Lỗi: " + e.message; }
}
async function toggleNoel() {
  const on = $("noelCheckbox").checked;
  if (!isAdminSession()) { $("noelCheckbox").checked = !on; return; }
  if (!confirm(on ? "🎄 Bật sự kiện Noel?" : "⛔ Tắt sự kiện Noel? (mục Noel sẽ biến mất với học sinh)")) { $("noelCheckbox").checked = !on; return; }
  try {
    await set(ref(db, "config/noelEnabled"), on);
    showToast(on ? "🎄 Đã bật Noel" : "⛔ Đã tắt Noel"); loadNoelStatus();
  } catch (e) { showToast("Lỗi: " + e.message, true); $("noelCheckbox").checked = !on; }
}

async function loadAnnouncements() {
  $("annList").innerHTML = '<div class="skel"></div><div class="skel"></div>';
  try {
    const items = await safeGetAnnouncements();
    if (!items.length) {
      $("annList").innerHTML = '<div class="mut" style="padding:20px;text-align:center">Chưa có thông báo nào.</div>';
      return;
    }
    $("annList").innerHTML = items.map(n => `
      <div class="news-list-item">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
          <div style="flex:1;min-width:0">
            <h4>${esc(n.title || '')}</h4>
            <div class="news-meta">👤 ${esc(n.author || 'Admin')} · 🕐 ${fmtDate(n.createdAt)}</div>
            <div class="news-body">${newsHtml(n.content || '')}</div>
          </div>
          <button class="sm danger" onclick="window.__deleteAnn('${esc(n.id)}')">🗑️</button>
        </div>
      </div>
    `).join("");
  } catch (e) {
    $("annList").innerHTML = '<div class="mut" style="padding:20px;color:var(--bad)">Lỗi: ' + esc(e.message) + '</div>';
  }
}

async function deleteAnn(id) {
  confirmBox("🗑️ Xoá thông báo?", "Bạn có chắc muốn xoá?", async () => {
    ovOn("Đang xoá...");
    try {
      const ok = await safeDeleteAnnouncement(id);
      ovOff();
      if (ok) { showToast("✅ Đã xoá"); loadAnnouncements(); }
      else showToast("Không thể xoá.", true);
    } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
  }, true);
}
window.__deleteAnn = deleteAnn;

$("btnCreateAnn").onclick = async () => {
  const title = $("annTitle").value.trim();
  const content = $("annContent").value.trim();
  if (!title) { showToast("Vui lòng nhập tiêu đề!", true); return; }
  if (!content) { showToast("Vui lòng nhập nội dung!", true); return; }
  ovOn("Đang đăng...");
  try {
    const id = await safeCreateAnnouncement(title, content, currentAdmin?.name || "Admin");
    ovOff();
    if (!id) { showToast("Không thể đăng.", true); return; }
    api("push", { action: "news", id });   // 🔔 báo tới máy mọi người
    $("annTitle").value = "";
    $("annContent").value = "";
    showToast("✅ Đã đăng!");
    loadAnnouncements();
  } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
};

async function loadCodes() {
  $("codesList").innerHTML = '<div class="skel"></div><div class="skel"></div>';
  try {
    const all = await core.getRegistrationCodes();
    all.sort((a, b) => {
      if (a.used !== b.used) return a.used ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    $("stCodes").textContent = all.filter(c => !c.used).length;
    $("btnShowAllCodes").textContent = showAllCodes ? "🔒 Ẩn mã đã dùng" : "👁️ Xem tất cả";
    const codes = showAllCodes ? all : all.filter(c => !c.used);
    if (!codes.length) {
      $("codesList").innerHTML = `<div class="mut" style="padding:20px;text-align:center">${
        showAllCodes ? "Chưa có mã nào." : "Không có mã khả dụng."
      }</div>`;
      return;
    }
    $("codesList").innerHTML = codes.map(c => `
      <div class="code-row ${c.used ? 'used' : ''}">
        <div>
          <div class="code-value ${c.used ? 'used' : ''}">${esc(c.code)}</div>
          <div class="code-meta">
            ${c.used ? `✓ Đã dùng bởi <b>${esc(c.usedBy || '?')}</b> · ${fmtDate(c.usedAt)}` : `📅 Tạo ${fmtDate(c.createdAt)}`}
          </div>
        </div>
        <div>
          ${!c.used ? `<button class="sm" style="background:var(--ac)" onclick="window.__copyCode('${esc(c.code)}')">📋 Copy</button>` : '<div></div>'}
          <button class="sm danger" onclick="window.__deleteCode('${esc(c.code)}')">🗑️</button>
        </div>
      </div>
    `).join("");
  } catch (e) {
    $("codesList").innerHTML = '<div class="mut" style="color:var(--bad);padding:20px">Lỗi: ' + esc(e.message) + '</div>';
  }
}
$("btnShowAllCodes").onclick = () => { showAllCodes = !showAllCodes; loadCodes(); };

async function createCode() {
  try {
    ovOn("Đang tạo mã…");
    const code = await core.createRegistrationCode();
    ovOff();
    if (!code) { showToast("Không thể tạo mã.", true); return; }
    let copied = false;
    try { await navigator.clipboard.writeText(code); copied = true; } catch (e) {}
    showToast(copied ? `✅ Đã tạo & copy: ${code}` : `✅ Đã tạo: ${code}`);
    await loadCodes();
  } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
}
async function copyCode(code) {
  try { await navigator.clipboard.writeText(code); showToast("📋 Đã copy: " + code); }
  catch (e) { prompt("Copy mã này:", code); }
}
async function deleteCode(code) {
  confirmBox("🗑️ Xoá mã?", `Xoá mã <b style="font-family:monospace;color:var(--ac)">${esc(code)}</b>?`,
    async () => {
      try {
        ovOn("Đang xoá…");
        const ok = await core.deleteRegistrationCode(code);
        ovOff();
        if (ok) { showToast("✅ Đã xoá"); loadCodes(); }
        else showToast("Không thể xoá", true);
      } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
    }, true);
}
window.__copyCode = copyCode;
window.__deleteCode = deleteCode;

$("btnResetLeaderboard").onclick = () => {
  const subj = $("resetSubject").value;
  if (!subj) { showToast("Vui lòng chọn bảng!", true); return; }
  const labels = {
    tinhoc:"💻 Tin học", gdcd:"⚖️ GDCD", english:"🇬🇧 Tiếng Anh",
    diali_choice:"🌍 Địa (Khoanh)", diali_manual:"✍️ Địa (Ghi)", diali_memory:"🧠 Địa (Ghi nhớ)",
    khoahoctunhien:"🧪 KHTN", congnghe:"⚙️ Công nghệ", tower:"🏰 Tower"
  };
  confirmBox("🗑️ Reset bảng?", `Xoá TOÀN BỘ kết quả của <b>${labels[subj] || subj}</b>?<br><br><span style="color:var(--bad);font-weight:700">⚠️ Không thể hoàn tác!</span>`,
    async () => {
      ovOn("Đang reset...");
      try {
        const deleteAllChildren = async (nodePath, filterFn = null) => {
          const snap = await get(ref(db, nodePath));
          if (!snap.exists()) return 0;
          const keys = [];
          snap.forEach(ch => {
            const v = ch.val();
            if (!filterFn || filterFn(v)) keys.push(ch.key);
          });
          const results = await Promise.allSettled(keys.map(k => remove(ref(db, nodePath + "/" + k))));
          return results.filter(r => r.status === "fulfilled").length;
        };
        let deleted = 0;
        if (subj === "tower") deleted = await deleteAllChildren("tower");
        else if (subj === "khoahoctunhien") deleted = await deleteAllChildren("results_khtn");
        else deleted = await deleteAllChildren("results", (v) => v && v.subject === subj);
        ovOff();
        showToast(`✅ Đã reset ${deleted} kết quả!`);
        $("resetSubject").value = "";
        await loadData();
      } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
    }, true);
};

/* ══════════════════════════════════════════════════════════════════════
   ✅ loadData — đảm bảo admin luôn có trong accounts
   ══════════════════════════════════════════════════════════════════════ */
async function loadData() {
  if (!db) { showToast("Chưa kết nối được máy chủ.", true); return; }
  $("accountsList").innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  try {
    const [accSnap, banSnap, resSnap, khtnSnap, towerSnap, unbanSnap] = await Promise.all([
      get(ref(db, "accounts")), get(ref(db, "bans")),
      get(ref(db, "results")), get(ref(db, "results_khtn")),
      get(ref(db, "tower")), get(ref(db, UNBAN_NODE))
    ]);

    const bans = {};
    if (banSnap.exists()) banSnap.forEach(ch => { bans[ch.key] = ch.val(); });

    const accounts = [];
    if (accSnap.exists()) accSnap.forEach(ch => {
      const v = ch.val();
      const banKey = encodeURIComponent(String(v.username || ch.key).toLowerCase());
      const banInfo = bans[banKey] || { isBanned: false, violations: 0 };
      accounts.push({
        key: ch.key, username: v.username || "", name: v.name || "",
        cls: v.cls || "", createdAt: v.createdAt || null,
        isBanned: !!banInfo.isBanned, violations: Number(banInfo.violations || 0),
        isAdmin: false
      });
    });

    if (currentAdmin && currentAdmin.username) {
      const admKey = keyOf(currentAdmin.username);
      const admNorm = String(currentAdmin.username).toLowerCase();
      const found = accounts.find(a =>
        a.key === admKey || String(a.username).toLowerCase() === admNorm
      );
      if (found) {
        found.isAdmin = true;
      } else {
        try {
          const accRef = ref(db, "accounts/" + admKey);
          const accSnap2 = await get(accRef);
          if (!accSnap2.exists()) {
            await set(accRef, {
              username: currentAdmin.username,
              passHash: "admin-managed",
              name: currentAdmin.name || "Admin",
              cls: currentAdmin.cls || "Admin",
              createdAt: Date.now()
            });
          }
        } catch(e) {
          console.warn("[adminpanel] ensure admin account:", e);
        }
        accounts.push({
          key: admKey,
          username: currentAdmin.username,
          name: currentAdmin.name || "Admin",
          cls: currentAdmin.cls || "Admin",
          createdAt: Date.now(),
          isBanned: false,
          violations: 0,
          isAdmin: true
        });
      }
    }

    allAccounts = accounts;

    const totalBanned = accounts.filter(a => a.isBanned).length;
    $("stTotal").textContent   = accounts.length;
    $("stActive").textContent  = accounts.length - totalBanned;
    $("stBanned").textContent  = totalBanned;
    $("stVio").textContent     = accounts.reduce((s, a) => s + a.violations, 0);
    $("stResults").textContent = (resSnap.exists() ? resSnap.size : 0) + (khtnSnap.exists() ? khtnSnap.size : 0);
    $("stTower").textContent   = towerSnap.exists() ? towerSnap.size : 0;

    if (unbanSnap.exists()) {
      $("unbanStatus").textContent = "Lần Unban All gần nhất: " + new Date(Number(unbanSnap.val())).toLocaleString("vi-VN");
    } else {
      $("unbanStatus").textContent = "Chưa từng bấm Unban All.";
    }

    renderAccounts();
    populateGiveUsers();
  } catch (e) {
    console.error(e);
    $("accountsList").innerHTML = '<div class="mut" style="padding:20px;text-align:center;color:var(--bad)">Không tải được: ' + esc(e.message) + '</div>';
  }
}

function renderAccounts() {
  let list = allAccounts.slice();
  if (filterMode === "active") list = list.filter(a => !a.isBanned);
  else if (filterMode === "banned") list = list.filter(a => a.isBanned);
  else if (filterMode === "violated") list = list.filter(a => a.violations > 0);

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    list = list.filter(a =>
      (a.username || "").toLowerCase().includes(q) ||
      (a.name || "").toLowerCase().includes(q) ||
      (a.cls || "").toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => {
    if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
    if (a.isBanned !== b.isBanned) return a.isBanned ? -1 : 1;
    if (b.violations !== a.violations) return b.violations - a.violations;
    return String(a.name || a.username).localeCompare(String(b.name || b.username), "vi");
  });

  if (!list.length) {
    $("accountsList").innerHTML = '<div class="mut" style="padding:30px;text-align:center">Không có tài khoản phù hợp.</div>';
    return;
  }

  const rows = list.map(a => {
    const statusBadge = a.isBanned
      ? '<span class="badge bad">🔴 Bị ban</span>'
      : '<span class="badge ok">🟢 Hoạt động</span>';
    const adminBadge = a.isAdmin
      ? '<span class="badge admin" style="margin-left:4px">👑 ADMIN</span>'
      : '';
    const deleteBtn = a.isAdmin
      ? `<button class="sm" style="background:var(--ln);color:var(--mut);cursor:not-allowed" disabled title="Không thể xoá admin">🔒</button>`
      : `<button class="sm danger" onclick="window.__adminDeleteAccount('${esc(a.key)}','${esc(a.username)}','${esc(a.name)}')">🗑️</button>`;
    const resetBtn = a.isAdmin
      ? ``
      : `<button class="sm" style="background:#7c3aed;color:#fff" onclick="window.__adminResetPassword('${esc(a.key)}','${esc(a.username)}','${esc(a.name)}')">🔑</button>`;

    return `
      <tr class="${a.isBanned ? 'banned' : ''} ${a.isAdmin ? 'is-admin-row' : ''}">
        <td>
          <div class="acc-user">@${esc(a.username)}${adminBadge}</div>
          <div class="acc-name">${esc(a.name || "—")}${a.cls ? " · Lớp " + esc(a.cls) : ""}</div>
          <div class="acc-name" style="font-size:0.72rem">📅 ${fmtDate(a.createdAt)}</div>
        </td>
        <td class="center">${statusBadge}</td>
        <td class="center"><span class="vio-count ${a.violations > 0 ? 'has' : ''}">${a.violations}</span></td>
        <td class="actions">
          <button class="sm ${a.isBanned ? 'success' : 'danger'}"
                  onclick="window.__adminToggleBan('${esc(a.username)}','${esc(a.name)}',${a.isBanned})">
            ${a.isBanned ? '✅ Unban' : '🚫 Ban'}
          </button>
          <button class="sm" style="background:var(--ac)"
                  onclick="window.__adminViewResults('${esc(a.username)}','${esc(a.name)}')">📊</button>
          ${resetBtn}
          ${deleteBtn}
        </td>
      </tr>
    `;
  }).join("");

  $("accountsList").innerHTML = `
    <div style="overflow-x:auto">
      <table class="acc-table">
        <thead><tr>
          <th>Tài khoản</th>
          <th class="center">Trạng thái</th>
          <th class="center">Vi phạm</th>
          <th style="text-align:right">Hành động</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

async function toggleBan(username, name, currentlyBanned) {
  confirmBox(currentlyBanned ? "✅ Gỡ ban?" : "🚫 Ban?",
    `Bạn có chắc muốn <b>${currentlyBanned ? "gỡ ban" : "ban"}</b> <b>"${esc(name)}"</b> (@${esc(username)})?`,
    async () => {
      ovOn("Đang xử lý…");
      try {
        const banRef = ref(db, "bans/" + encodeURIComponent(String(username).toLowerCase()));
        if (currentlyBanned) {
          await set(banRef, { isBanned: false, violations: 0, timestamp: serverTimestamp() });
          showToast(`✅ Đã gỡ ban cho ${name}`);
        } else {
          const snap = await get(banRef);
          const cur = snap.exists() ? (snap.val().violations || 0) : 0;
          await set(banRef, { isBanned: true, violations: cur + 1, timestamp: serverTimestamp() });
          showToast(`🚫 Đã ban ${name}`);
        }
        ovOff(); await loadData();
      } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
    }, !currentlyBanned);
}

async function deleteAccount(key, username, name) {
  const target = allAccounts.find(a => a.key === key);
  if (target && target.isAdmin) {
    showToast("🚫 Không thể xoá tài khoản admin!", true);
    return;
  }

  confirmBox("🗑️ Xoá tài khoản?",
    `<div>Xoá vĩnh viễn <b>"${esc(name)}"</b> (@${esc(username)})?<br><span style="color:var(--bad);font-weight:700">Không thể hoàn tác!</span></div>`,
    async () => {
      ovOn("Đang xoá…");
      try {
        const r = await api("admin", { action: "delete_account", key });
        if (!r.ok) throw new Error(r.err);
        ovOff();
        showToast(`✅ Đã xoá "${name}" và dữ liệu liên quan`);
        await loadData();
      } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
    }, true);
}

function resetPassword(key, username, name) {
  $("rpCancel").onclick = () => $("rpMask").classList.remove("on");
  $("rpTitle").innerHTML = `🔑 Đặt lại mật khẩu: <b>${esc(name)}</b> <span class="mut">@${esc(username)}</span>`;
  $("rpPass").value = "";
  $("rpErr").textContent = "";
  $("rpMask").classList.add("on");
  setTimeout(() => $("rpPass").focus(), 50);
  $("rpSave").onclick = async () => {
    const pw = $("rpPass").value;
    if (pw.length < 6) { $("rpErr").textContent = "Mật khẩu cần từ 6 ký tự."; return; }
    confirmBox("🔑 Đặt lại mật khẩu?",
      `Đặt mật khẩu mới cho <b>"${esc(name)}"</b> (@${esc(username)})?<br><span class="mut">Học sinh sẽ bị đăng xuất khỏi các thiết bị đang dùng mật khẩu cũ.</span>`,
      async () => {
        ovOn("Đang đặt lại…");
        try {
          const r = await api("admin", { action: "reset_password", key, newPassword: pw });
          if (!r.ok) throw new Error(r.err);
          ovOff(); $("rpMask").classList.remove("on");
          showToast(`✅ Đã đặt lại mật khẩu cho ${name}`);
        } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
      }, false);
  };
}

async function viewResults(username, name) {
  $("rmTitle").innerHTML = `📊 Kết quả: <b>${esc(name)}</b> <span class="mut">@${esc(username)}</span>`;
  $("rmBody").innerHTML = '<div class="skel"></div><div class="skel"></div>';
  $("resultsMask").classList.add("on");
  try {
    const uNorm = String(username).trim().toLowerCase();
    const [resSnap, khtnSnap, mathSnap, towerSnap] = await Promise.all([
      get(ref(db, "results")), get(ref(db, "results_khtn")),
      get(ref(db, "results_math")), get(ref(db, "tower"))
    ]);
    const filterNode = (snap) => {
      const out = [];
      if (!snap.exists()) return out;
      snap.forEach(ch => {
        const v = ch.val();
        if (v && String(v.username || "").trim().toLowerCase() === uNorm) out.push(v);
      });
      return out;
    };
    const quiz = filterNode(resSnap).sort((a, b) => ((b.time?.seconds || 0) - (a.time?.seconds || 0)));
    const khtn = filterNode(khtnSnap).sort((a, b) => ((b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    const math = filterNode(mathSnap).sort((a, b) => ((b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    const tower = filterNode(towerSnap).sort((a, b) => (b.score || 0) - (a.score || 0));
    const subjectLabel = {
      tinhoc: "💻 Tin học", gdcd: "⚖️ GDCD", english: "🇬🇧 Anh", english_ss1: "🇬🇧 TA-SS1",
      diali_choice: "🌍 Địa (Khoanh)", diali_manual: "✍️ Địa (Ghi)",
      diali_memory: "🧠 Địa (Ghi nhớ)", khoahoctunhien: "🧪 KHTN",
      congnghe: "⚙️ Công nghệ", math: "📐 Toán"
    };
    const renderItem = (v, extraLabel) => `
      <div class="result-item">
        <div>
          <div class="subj">${subjectLabel[v.subject] || v.subject || "?"}${extraLabel ? ' <span class="mut" style="font-size:0.75rem">(' + extraLabel + ')</span>' : ''}</div>
          <div class="time">📅 ${fmtDate(v.time || v.createdAt)}${v.duration ? " · ⏱ " + fmtMsShort(v.duration) : ""}</div>
        </div>
        <div class="score">${v.score != null ? String(v.score).replace(".", ",") + "đ" : "—"}
          <small>${v.correct != null ? v.correct + "/" + v.total + " đúng" : ""}</small>
        </div>
      </div>`;
    let html = "";
    if (quiz.length) html += `<h3 style="margin:16px 0 8px;color:var(--ac)">📝 Luyện tập (${quiz.length})</h3>` + quiz.map(v => renderItem(v)).join("");
    if (khtn.length) html += `<h3 style="margin:16px 0 8px;color:var(--ac)">🧪 KHTN (${khtn.length})</h3>` + khtn.map(v => renderItem(v)).join("");
    if (math.length) html += `<h3 style="margin:16px 0 8px;color:var(--ac)">📐 Toán (${math.length})</h3>` + math.map(v => renderItem(v, v.mode === 'master' ? 'Master' : 'Cơ bản')).join("");
    if (tower.length) html += `<h3 style="margin:16px 0 8px;color:var(--ac)">🏰 Leo tháp (${tower.length})</h3>` +
      tower.slice(0, 20).map(v => `
        <div class="result-item">
          <div><div class="subj">🏰 Tầng ${v.score || 0}</div>
          <div class="time">📅 ${fmtDate(v.timestamp)}${v.isAbandoned ? " · 🏳️ Bỏ cuộc" : ""}</div></div>
          <div class="score">${v.time ? fmtMsShort(v.time) : "—"}<small>thời gian</small></div>
        </div>`).join("");
    if (!html) html = '<div class="mut" style="padding:30px;text-align:center">Chưa có kết quả nào.</div>';
    $("rmBody").innerHTML = html;
  } catch (e) {
    $("rmBody").innerHTML = '<div class="mut" style="padding:20px;text-align:center;color:var(--bad)">Lỗi: ' + esc(e.message) + '</div>';
  }
}

async function unbanAll() {
  confirmBox("🔓 Unban toàn bộ?", `Mở ban cho <b>TẤT CẢ</b> học sinh đang bị ban.`,
    async () => {
      ovOn("Đang mở ban…");
      try {
        const n = clearAllLocalBans();
        if (!db) { ovOff(); showToast(`Đã gỡ ${n} khóa trên máy này`, true); return; }
        // Reset isBanned=false cho toàn bộ tài khoản đang bị ban trên Firebase (giữ nguyên số vi phạm)
        const bansSnap = await get(ref(db, "bans"));
        const jobs = [];
        if (bansSnap.exists()) bansSnap.forEach(ch => {
          const v = ch.val() || {};
          if (v.isBanned === true) jobs.push(set(ref(db, "bans/" + ch.key), {
            isBanned: false, violations: Number(v.violations || 0), timestamp: serverTimestamp()
          }));
        });
        await Promise.all(jobs);
        await set(ref(db, UNBAN_NODE), serverTimestamp());
        const snap = await get(ref(db, UNBAN_NODE));
        localStorage.setItem(UNBAN_LOCAL_KEY, String(snap.val()));
        ovOff(); showToast("✅ Đã Unban All!"); await loadData();
      } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
    }, false);
}

window.__adminToggleBan = toggleBan;
window.__adminDeleteAccount = deleteAccount;
window.__adminViewResults = viewResults;
window.__adminResetPassword = resetPassword;

/* ═══ GIFT CODES ═══ */
async function loadGiftCodes() {
  $("giftCodesList").innerHTML = '<div class="skel"></div><div class="skel"></div>';
  try {
    const codes = await core.getGiftCodes();
    if (!codes.length) {
      $("giftCodesList").innerHTML = '<div class="mut" style="padding:20px;text-align:center">Chưa có mã nào. Tạo mã đầu tiên!</div>';
      return;
    }
    $("giftCodesList").innerHTML = codes.map(c => {
      const useCount = Number(c.useCount) || 0;
      const maxUses = Number(c.maxUses) || 0;
      const isUnlimited = maxUses === 0;
      const isFull = !isUnlimited && useCount >= maxUses;
      const pct = (!isUnlimited && maxUses > 0) ? Math.round(useCount / maxUses * 100) : 0;

      const usesLabel = isUnlimited
        ? `${useCount.toLocaleString("vi-VN")} người đã dùng <span style="color:var(--ok);font-weight:800">(♾️ không giới hạn)</span>`
        : `${useCount}/${maxUses} người đã dùng (${pct}%)`;

      return `
        <div class="code-row" style="grid-template-columns:1fr auto">
          <div>
            <div class="code-value" style="color:${isFull ? 'var(--mut)' : 'var(--ac)'}">
              ${esc(c.code)}
              ${isFull ? '<span class="badge bad" style="margin-left:8px;font-size:0.7rem">HẾT NGƯỜI</span>' : ''}
              ${isUnlimited ? '<span class="badge ok" style="margin-left:8px;font-size:0.7rem">♾️ UNLIMITED</span>' : ''}
            </div>
            <div class="code-meta">
              💰 <b style="color:var(--gold)">${Number(c.amount).toLocaleString("vi-VN")} LDM</b>
              · ${usesLabel}
              · 📅 ${fmtDate(c.createdAt)}
              ${c.createdBy ? ` · 👤 ${esc(c.createdBy)}` : ''}
              ${c.note ? ` · 📝 ${esc(c.note)}` : ''}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${!isFull ? `<button class="sm" style="background:var(--ac)" onclick="window.__copyGiftCode('${esc(c.code)}')">📋</button>` : ''}
            <button class="sm danger" onclick="window.__deleteGiftCode('${esc(c.code)}')">🗑️</button>
          </div>
        </div>
      `;
    }).join("");
  } catch(e) {
    $("giftCodesList").innerHTML = '<div class="mut" style="padding:20px;color:var(--bad)">Lỗi: ' + esc(e.message) + '</div>';
  }
}

$("btnCreateGiftCode").onclick = async () => {
  const code = $("giftCodeInput").value.trim().toUpperCase();
  const amount = Number($("giftAmountInput").value);
  const isUnlimited = $("giftUnlimitedCheckbox").checked;
  const maxUses = isUnlimited ? 0 : (Number($("giftMaxUsesInput").value) || 10);

  if (!code) { showToast("Vui lòng nhập tên mã", true); return; }
  if (!amount || amount <= 0) { showToast("Số LDM phải > 0", true); return; }
  if (!isUnlimited && maxUses < 1) {
    showToast("Số người phải ≥ 1, hoặc tick ♾️ Không giới hạn", true);
    return;
  }

  ovOn("Đang tạo mã…");
  try {
    const r = await core.createGiftCode(code, amount, maxUses);
    ovOff();
    if (r.ok) {
      const desc = isUnlimited
        ? `${amount.toLocaleString("vi-VN")} LDM cho KHÔNG GIỚI HẠN người`
        : `${amount.toLocaleString("vi-VN")} LDM cho ${maxUses} người`;
      showToast(`✅ Đã tạo "${r.code}" — ${desc} (mỗi người 1 lần)`);
      $("giftCodeInput").value = "";
      $("giftAmountInput").value = "";
      $("giftMaxUsesInput").value = "10";
      $("giftMaxUsesInput").disabled = false;
      $("giftMaxUsesInput").style.opacity = "1";
      $("giftUnlimitedCheckbox").checked = false;
      await loadGiftCodes();
    } else {
      showToast("❌ " + r.reason, true);
    }
  } catch(e) { ovOff(); showToast("Lỗi: " + e.message, true); }
};

$("giftUnlimitedCheckbox").onchange = function() {
  const inp = $("giftMaxUsesInput");
  inp.disabled = this.checked;
  inp.style.opacity = this.checked ? "0.4" : "1";
};

async function copyGiftCode(code) {
  try { await navigator.clipboard.writeText(code); showToast("📋 Đã copy: " + code); }
  catch (e) { prompt("Copy mã này:", code); }
}

async function deleteGiftCode(code) {
  confirmBox("🗑️ Xoá mã quà tặng?",
    `Xoá mã <b style="font-family:monospace;color:var(--ac)">${esc(code)}</b>?<br><br>
     <span style="color:var(--bad);font-weight:700">Mã sẽ không dùng được nữa!</span>`,
    async () => {
      ovOn("Đang xoá…");
      try {
        const ok = await core.deleteGiftCode(code);
        ovOff();
        if (ok) { showToast("✅ Đã xoá"); await loadGiftCodes(); }
        else showToast("Không thể xoá", true);
      } catch(e) { ovOff(); showToast("Lỗi: " + e.message, true); }
    }, true);
}

window.__copyGiftCode = copyGiftCode;
window.__deleteGiftCode = deleteGiftCode;
$("btnRefreshGiftCodes").onclick = loadGiftCodes;

/* ═══ GIVE LDM ═══ */
function populateGiveUsers() {
  const sel = $("giveUserSelect");
  if (!sel) return;
  const currentVal = sel.value;
  const opts = ['<option value="">— Chọn người nhận —</option>'];

  if (currentAdmin && currentAdmin.username) {
    const admName = currentAdmin.name || currentAdmin.username;
    opts.push(`<option value="${esc(currentAdmin.username)}">👑 ${esc(admName)} (@${esc(currentAdmin.username)}) — ADMIN</option>`);
  }

  allAccounts
    .filter(a => !a.isAdmin)
    .filter(a => !currentAdmin || a.username.toLowerCase() !== currentAdmin.username.toLowerCase())
    .forEach(a => {
      const label = `${esc(a.name || a.username)} (@${esc(a.username)})${a.cls ? ' · ' + esc(a.cls) : ''}`;
      opts.push(`<option value="${esc(a.username)}">${label}</option>`);
    });

  sel.innerHTML = opts.join("");
  if (currentVal) sel.value = currentVal;
}

$("btnGiveLDM").onclick = () => {
  const target = $("giveUserSelect").value;
  const amount = Number($("giveAmountInput").value);
  if (!target) { showToast("Vui lòng chọn người nhận", true); return; }
  if (!amount || amount <= 0) { showToast("Số LDM phải > 0", true); return; }
  if (amount > 1000000) { showToast("Tối đa 1.000.000 LDM/lần", true); return; }

  const isSelf = currentAdmin && target.toLowerCase() === currentAdmin.username.toLowerCase();

  confirmBox("💰 Tặng LDM?",
    `Tặng <b style="color:var(--gold)">${amount.toLocaleString("vi-VN")} LDM</b> cho <b>${esc(target)}</b>${isSelf ? ' (chính bạn)' : ''}?<br><br>
     <span style="color:var(--warn);font-weight:700">⚠️ Không thể hoàn tác!</span>`,
    async () => {
      ovOn("Đang tặng LDM…");
      try {
        const newBal = await core.addCoins(target, amount, "admin_give", "Admin " + _by() + " tặng" + (isSelf ? " (cho chính mình)" : ""));
        ovOff();
        showToast(`✅ Đã tặng ${amount.toLocaleString("vi-VN")} LDM. Số dư mới: ${newBal.toLocaleString("vi-VN")} LDM`);
        $("giveAmountInput").value = "";
      } catch(e) { ovOff(); showToast("Lỗi: " + e.message, true); }
    }, false);
};

/* ══════════════════════════════════════════════════════════════════════
   📐 MATH PRICE MANAGEMENT
   ══════════════════════════════════════════════════════════════════════ */
async function loadMathPrice() {
  try {
    const price = await getMathPrice();
    $("currentMathPrice").textContent = price.toLocaleString("vi-VN");

    // Chỉ auto-fill input nếu input đang rỗng
    if (!$("mathPriceInput").value) {
      $("mathPriceInput").value = price;
    }
  } catch(e) {
    console.error("[adminpanel] loadMathPrice:", e);
    $("currentMathPrice").textContent = "Lỗi";
  }
}

$("btnSaveMathPrice").onclick = async () => {
  const raw = $("mathPriceInput").value.trim();
  if (!raw) { showToast("Vui lòng nhập giá", true); return; }

  const val = Number(raw);
  if (!Number.isFinite(val) || val < 0) {
    showToast("Giá phải là số ≥ 0", true);
    return;
  }
  if (val > 100000) {
    showToast("Giá tối đa 100.000 LDM", true);
    return;
  }

  const price = Math.floor(val);
  const oldPrice = await getMathPrice().catch(() => null);

  if (oldPrice !== null && oldPrice === price) {
    showToast("Giá không đổi", true);
    return;
  }

  if (!confirm(`Đổi giá đề Toán từ ${oldPrice?.toLocaleString("vi-VN") ?? "?"} → ${price.toLocaleString("vi-VN")} LDM?`)) return;

  ovOn("Đang lưu giá…");
  try {
    const ok = await setMathPrice(price);
    ovOff();
    if (ok) {
      showToast(`✅ Đã cập nhật giá: ${price.toLocaleString("vi-VN")} LDM`);
      await loadMathPrice();
    } else {
      showToast("Không thể lưu (cần quyền admin)", true);
    }
  } catch(e) {
    ovOff();
    showToast("Lỗi: " + e.message, true);
  }
};

$("mathPriceInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    $("btnSaveMathPrice").click();
  }
});


/* ═══ 🛑 KHÓA TOÀN WEB ═══ */
let _siteLock = null;
const _pad = n => String(n).padStart(2, "0");
const _toLocalInput = ms => { const d = new Date(ms); return d.getFullYear() + "-" + _pad(d.getMonth()+1) + "-" + _pad(d.getDate()) + "T" + _pad(d.getHours()) + ":" + _pad(d.getMinutes()); };
function _slActive(d) { return !!(d && d.locked === true && !(d.until && Date.now() > Number(d.until))); }
async function loadSiteLock() {
  try {
    _siteLock = await core.getSiteLock();
    const on = _slActive(_siteLock);
    $("slBadge").textContent = on ? "ĐANG KHÓA" : "ĐANG MỞ";
    $("slBadge").style.background = on ? "var(--bad)" : "var(--ok)";
    $("siteLockCard").style.borderColor = on ? "var(--bad)" : "";
    $("slToggle").textContent = on ? "🔓 Mở khóa web" : "🛑 Khóa web ngay";
    $("slToggle").className = on ? "success" : "danger";
    $("slStatus").textContent = on
      ? "Khóa bởi @" + (_siteLock.by || "?") + " lúc " + new Date(_siteLock.at).toLocaleString("vi-VN") + (_siteLock.until ? " · tự mở " + new Date(_siteLock.until).toLocaleString("vi-VN") : "")
      : "Web đang hoạt động bình thường.";
    if (on) { $("slTitle").value = _siteLock.title || ""; $("slReason").value = _siteLock.reason || ""; if (_siteLock.until) $("slUntil").value = _toLocalInput(_siteLock.until); }
    const log = await core.getSiteLockLog(5);
    $("slLog").innerHTML = log.length ? "<b>Nhật ký gần đây:</b><br>" + log.map(l => (l.locked ? "🔒 Khóa" : "🔓 Mở") + " · @" + esc(l.by || "?") + " · " + new Date(l.at).toLocaleString("vi-VN") + (l.reason ? " · " + esc(l.reason) : "")).join("<br>") : "";
  } catch (e) { $("slStatus").textContent = "Không đọc được trạng thái: " + e.message; }
}
function _slForm() {
  const u = $("slUntil").value ? new Date($("slUntil").value).getTime() : null;
  return { title: $("slTitle").value.trim(), reason: $("slReason").value.trim(), until: u, grace: Number($("slGrace").value) || 0 };
}
document.querySelectorAll("#slPresets button").forEach(b => b.onclick = () => { $("slTitle").value = b.dataset.t; $("slReason").value = b.dataset.r; });
$("slPreview").onclick = async () => {
  window.__LDM_NO_LOCK_AUTORUN = true;
  const m = await import("/js/sitelock.js?v=" + BUILD_V);
  const f = _slForm(); m.showLockScreen({ ...f, reason: f.reason || "(chưa nhập lý do)" }, { preview: true });
};
$("slPreviewCs").onclick = async () => {
  try { const m = await import("/js/unlock-cutscene.js?v=" + BUILD_V); m.playUnlock({ kind: "web", name: "Luyện Đề Master", until: Date.now() + 10500, preview: true }); }
  catch (e) { showToast("Lỗi cutscene: " + e.message, true); console.error(e); }
};
$("slToggle").onclick = async () => {
  if (!isAdminSession()) { showToast("Chỉ admin mới dùng được.", true); return; }
  const turnOn = !_slActive(_siteLock), f = _slForm();
  if (turnOn) {
    if (!f.reason) { showToast("Nhập lý do khóa để học sinh biết nhé.", true); $("slReason").focus(); return; }
    if (f.until && f.until <= Date.now()) { showToast("Giờ mở lại phải ở tương lai.", true); return; }
    if (!confirm("KHÓA toàn bộ web?\nMọi học sinh sẽ không vào được cho tới khi bạn mở lại.")) return;
  }
  ovOn(turnOn ? "Đang khóa web…" : "Đang mở khóa…");
  try {
    const ok = await core.setSiteLock(turnOn, turnOn ? f : { title: "", reason: "", until: null, grace: 0 });
    ovOff();
    if (ok) { showToast(turnOn ? "🔒 Đã khóa web" : "🔓 Đã mở khóa web"); if (!turnOn) { $("slReason").value = ""; $("slTitle").value = ""; $("slUntil").value = ""; } loadSiteLock(); }
    else showToast("Không thể cập nhật (kiểm tra quyền/Firebase rules).", true);
  } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
};

/* ═══ 🧭 ĐIỀU HƯỚNG ═══ */
const _panel = $("panel");
function goSec(n) {
  if (!["tong","khoa","nghi","noidung","hocsinh","kinhte","giaodich","caidat"].includes(n)) n = "tong";
  _panel.dataset.active = n;
  document.querySelectorAll("#admNav .nv").forEach(b => b.classList.toggle("active", b.dataset.go === n));
  try { history.replaceState(null, "", "#" + n); } catch (e) {}
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll("#admNav .nv").forEach(b => b.onclick = () => goSec(b.dataset.go));
$("btnLogout2").onclick = () => $("btnLogout").click();
$("lkGoManage").onclick = () => goSec("khoa");
_panel.dataset.active = (location.hash || "#tong").slice(1);
goSec((location.hash || "#tong").slice(1));

/* ═══ 🧩 BẢNG KHOÁ MÔN · MÃ ĐỀ · TÍNH NĂNG ═══ */
const FL = await import(`/js/featurelock.js`);
const ENG = await import(`/js/data/english/index.js`);
let _flData = {}, _ed = null, _edState = "open";
const _by = () => { const s = loadSession(); return (s && s.username) || "admin"; };
const _fmtT = ms => new Date(ms).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
function flRowHtml(kind, key, icon, name, extra) {
  const r = FL.resolveLock(_flData, kind, key), raw = (_flData[kind] || {})[key];
  let sub = "";
  if (raw && raw.state !== "open") {
    if (raw.reason) sub += raw.reason;
    const t = [];
    if (raw.from && Date.now() < raw.from) t.push("tự khoá lúc " + _fmtT(raw.from));
    if (raw.until) t.push((Date.now() >= raw.until ? "đã tự mở lúc " : "mở lại lúc ") + _fmtT(raw.until));
    if (t.length) sub += (sub ? " · " : "") + t.join(" · ");
  } else if (!raw && r.state !== "open") sub = "Mặc định";
  if (extra) sub = (sub ? sub + " · " : "") + extra;
  const quick = r.state === "open"
    ? `<button class="g sm" data-act="lock" data-k="${esc(kind)}" data-key="${esc(key)}">🔒 Khoá</button>`
    : `<button class="success sm" data-act="open" data-k="${esc(kind)}" data-key="${esc(key)}">✅ Mở ngay</button>`;
  return `<div class="flk-row ${r.state}"><div class="ic">${icon}</div><div class="nm"><b>${esc(name)}</b><small>${esc(sub || (r.state === "open" ? "Học sinh dùng bình thường" : ""))}</small></div>
<div class="acts"><span class="st ${r.state}">${FL.STATE_LABEL[r.state]}</span><div style="display:flex;gap:5px">${quick}<button class="g sm" data-act="edit" data-k="${esc(kind)}" data-key="${esc(key)}">✏️</button></div></div></div>`;
}
function renderFlk() {
  const names = {};
  $("flkSubjects").innerHTML = FL.SUBJECTS.map(s => { names["subject:" + s.key] = s.label; return flRowHtml("subject", s.key, s.icon, s.label, s.content ? "" : "chưa có đề — mở cũng chỉ hiện Coming soon"); }).join("");
  $("flkExams").innerHTML = ENG.EXAMS.map(e => { names["exam:" + e.id] = "Mã đề " + e.id; return flRowHtml("exam", e.id, "📝", e.id + " · " + e.title, e.desc); }).join("") || '<div class="mut">Chưa có mã đề.</div>';
  $("flkFeatures").innerHTML = FL.FEATURES.map(f => { names["feature:" + f.key] = f.label; return flRowHtml("feature", f.key, f.icon, f.label); }).join("");
  window._flkNames = names;
  /* tóm tắt ở Tổng quan */
  const chips = [];
  FL.SUBJECTS.forEach(s => { const r = FL.resolveLock(_flData, "subject", s.key); if (r.state !== "open") chips.push([r.state, s.icon + " " + s.label]); });
  ENG.EXAMS.forEach(e => { const r = FL.resolveLock(_flData, "exam", e.id); if (r.state !== "open") chips.push([r.state, "📝 " + e.id]); });
  FL.FEATURES.forEach(f => { const r = FL.resolveLock(_flData, "feature", f.key); if (r.state !== "open") chips.push([r.state, f.icon + " " + f.label]); });
  $("lkSummary").innerHTML = chips.length ? chips.map(c => `<span class="chip ${c[0]}">${esc(c[1])} · ${c[0] === "locked" ? "Tạm khoá" : "Coming soon"}</span>`).join("") : '<span class="chip open">✅ Mọi mục đang mở</span>';
  $("nvKhoaDot").classList.toggle("hide", !chips.some(c => c[0] === "locked"));
}
async function loadFlk() {
  try {
    const snap = await get(ref(db, FL.NODE)); _flData = snap.exists() ? snap.val() : {};
    renderFlk();
    const lg = await get(firebase.query(ref(db, FL.LOG_NODE), firebase.limitToLast(8)));
    const rows = []; if (lg.exists()) lg.forEach(c => rows.push(c.val()));
    rows.sort((a, b) => (b.at || 0) - (a.at || 0));
    const nm = window._flkNames || {};
    $("flkLog").innerHTML = rows.length ? "<b>Nhật ký khoá gần đây:</b><br>" + rows.map(l =>
      (l.state === "open" ? "✅ Mở" : l.state === "locked" ? "🔒 Khoá" : l.state === "soon" ? "🚧 Coming soon" : "↩ Mặc định") + " · <b>" + esc(nm[l.target] || l.target) + "</b> · @" + esc(l.by || "?") + " · " + _fmtT(l.at) + (l.reason ? " · “" + esc(l.reason) + "”" : "")).join("<br>") : "Chưa có nhật ký.";
  } catch (e) { $("flkSubjects").innerHTML = '<div class="mut">Không đọc được: ' + esc(e.message) + "</div>"; }
}
async function flkWrite(kind, key, d) {
  if (!isAdminSession()) { showToast("Chỉ admin mới dùng được.", true); return false; }
  const target = kind + ":" + key, by = _by(), at = Date.now();
  try {
    if (d === null) {
      await remove(ref(db, FL.NODE + "/" + kind + "/" + key));
      await firebase.push(ref(db, FL.LOG_NODE), { target, state: "default", by, at });
    } else {
      const data = { state: d.state, by, at };
      if (d.reason) data.reason = d.reason.slice(0, 300);
      if (d.from) data.from = d.from;
      if (d.until) data.until = d.until;
      await set(ref(db, FL.NODE + "/" + kind + "/" + key), data);
      const lg = { target, state: d.state, by, at }; if (data.reason) lg.reason = data.reason; if (data.from) lg.from = data.from; if (data.until) lg.until = data.until;
      await firebase.push(ref(db, FL.LOG_NODE), lg);
    }
    return true;
  } catch (e) { showToast("Lỗi ghi: " + e.message + " (kiểm tra Firebase rules)", true); return false; }
}
function openFlkEditor(kind, key, preset) {
  const raw = (_flData[kind] || {})[key] || {}, nm = (window._flkNames || {})[kind + ":" + key] || key;
  _ed = { kind, key };
  _edState = preset || (raw.state === "soon" || raw.state === "locked" ? raw.state : (FL.defaultState(kind, key) !== "open" && !raw.state ? FL.defaultState(kind, key) : "open"));
  $("flkTitle").textContent = "Chỉnh: " + nm;
  $("flkTarget").textContent = ({ subject: "Môn học", exam: "Mã đề", feature: "Tính năng" })[kind];
  $("flkReason").value = raw.reason || ""; $("flkFrom").value = raw.from ? _toLocalInput(raw.from) : ""; $("flkUntil").value = raw.until ? _toLocalInput(raw.until) : "";
  setSeg(_edState); $("flkMask").classList.add("on");
}
function setSeg(v) {
  _edState = v; document.querySelectorAll("#flkSeg button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  $("flkHint").textContent = v === "open" ? "Mở: học sinh dùng bình thường (ghi đè mặc định Coming soon của môn)." : v === "soon" ? "Coming soon: hiện nhãn 🚧, có thể kèm lý do và giờ dự kiến mở (đếm ngược)." : "Tạm khoá: hiện nhãn 🔒 và lý do. Đặt giờ mở lại để tự mở.";
}
document.querySelectorAll("#flkSeg button").forEach(b => b.onclick = () => setSeg(b.dataset.v));
document.querySelectorAll("#flkPresets button").forEach(b => b.onclick = () => { $("flkReason").value = b.dataset.r; });
$("flkClose").onclick = () => $("flkMask").classList.remove("on");
$("flkMask").onclick = e => { if (e.target === $("flkMask")) $("flkMask").classList.remove("on"); };
function flkForm() {
  return { state: _edState, reason: $("flkReason").value.trim(),
    from: $("flkFrom").value ? new Date($("flkFrom").value).getTime() : 0, until: $("flkUntil").value ? new Date($("flkUntil").value).getTime() : 0 };
}
$("flkSave").onclick = async () => {
  const f = flkForm();
  if (f.state !== "open" && !f.reason) { showToast("Nhập lý do để học sinh biết nhé.", true); $("flkReason").focus(); return; }
  if (f.until && f.until <= Date.now()) { showToast("Giờ mở lại phải ở tương lai.", true); return; }
  if (f.from && f.until && f.from >= f.until) { showToast("Giờ bắt đầu phải trước giờ mở lại.", true); return; }
  if (f.state === "open") { f.reason = ""; f.from = 0; f.until = 0; }
  ovOn("Đang lưu…"); const ok = await flkWrite(_ed.kind, _ed.key, f); ovOff();
  if (ok) { showToast("✅ Đã lưu"); $("flkMask").classList.remove("on"); loadFlk(); }
};
$("flkReset").onclick = async () => { ovOn("Đang đặt lại…"); const ok = await flkWrite(_ed.kind, _ed.key, null); ovOff(); if (ok) { showToast("↩ Đã về mặc định"); $("flkMask").classList.remove("on"); loadFlk(); } };
$("flkPrev").onclick = () => {
  const f = flkForm(); if (f.state === "open") { showToast("Trạng thái Mở thì không có màn hình chặn."); return; }
  FL.showBlock({ name: (window._flkNames || {})[_ed.kind + ":" + _ed.key] || _ed.key, state: f.state, reason: f.reason || "(chưa nhập lý do)", until: f.until }, { preview: true });
};
$("flkPrevCs").onclick = async () => {
  try {
    const m = await import("/js/unlock-cutscene.js?v=" + BUILD_V), sj = FL.SUBJECTS.find(x => x.key === (_ed && _ed.key));
    m.playUnlock({ kind: "subject", name: (_ed && (window._flkNames || {})[_ed.kind + ":" + _ed.key]) || (_ed && _ed.key) || "Môn học", icon: sj ? sj.icon : "🔓", until: Date.now() + 10500, preview: true });
  } catch (e) { showToast("Lỗi cutscene: " + e.message, true); console.error(e); }
};
$("flkCard").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const { act, k, key } = b.dataset;
  if (act === "edit") openFlkEditor(k, key);
  else if (act === "lock") openFlkEditor(k, key, "locked");
  else if (act === "open") { ovOn("Đang mở…"); const ok = await flkWrite(k, key, { state: "open" }); ovOff(); if (ok) { showToast("✅ Đã mở"); loadFlk(); } }
});
$("flkRefresh").onclick = loadFlk;

/* ═══ 😴 NHẮC NGHỈ / GIỚI HẠN THỜI GIAN ═══ */
const REST_DEF = { enabled: true, nudgeMin: 45, dayNudgeMin: 120, warnMin: 170, lockMin: 180, lockHours: 5, exempt: {} };
const exKey = u => encodeURIComponent(String(u).trim().toLowerCase()).replace(/[.#$\[\]]/g, "_");
async function loadRest() {
  try {
    const snap = await get(ref(db, "config/restLimit")); const c = { ...REST_DEF, ...(snap.exists() ? snap.val() : {}) };
    $("restEnabled").checked = c.enabled !== false; $("restNudge").value = c.nudgeMin; $("restDayNudge").value = c.dayNudgeMin; $("restWarn").value = c.warnMin; $("restLock").value = c.lockMin; $("restHours").value = c.lockHours;
    $("restExempt").value = Object.keys(c.exempt || {}).join(", ");
    $("restStatus").textContent = c.enabled === false ? "Đang TẮT — không ai bị nhắc hay khoá vì học quá lâu." : "Đang bật · nhắc " + c.nudgeMin + "′/đề · " + c.dayNudgeMin + "′/ngày · cảnh báo " + c.warnMin + "′ · khoá " + c.lockMin + "′ trong " + c.lockHours + " giờ";
  } catch (e) { $("restStatus").textContent = "Không đọc được: " + e.message; }
  loadRestLocked();
}
async function loadRestLocked() {
  try {
    const snap = await get(ref(db, "usage")); const rows = [];
    if (snap.exists()) snap.forEach(c => { const v = c.val(); if (v && v.lockUntil > Date.now()) rows.push({ k: c.key, u: v.lockUntil }); });
    $("restLocked").innerHTML = rows.length ? rows.map(r => `<div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--ln)"><b style="flex:1">@${esc(r.k)}</b><span>mở lại ${_fmtT(r.u)}</span><button class="success sm" data-unrest="${esc(r.k)}">Mở ngay</button></div>`).join("") : "Không có học sinh nào đang nghỉ bắt buộc.";
  } catch (e) { $("restLocked").textContent = "Không đọc được: " + e.message; }
}
$("restLocked").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-unrest]"); if (!b) return;
  try { await firebase.update(ref(db, "usage/" + b.dataset.unrest), { lockUntil: 0 }); showToast("✅ Đã mở khoá luyện đề"); loadRestLocked(); } catch (er) { showToast("Lỗi: " + er.message, true); }
});
$("restRefresh").onclick = loadRestLocked;
$("restSave").onclick = async () => {
  if (!isAdminSession()) { showToast("Chỉ admin mới dùng được.", true); return; }
  const n = Number($("restNudge").value), dn = Number($("restDayNudge").value), w = Number($("restWarn").value), l = Number($("restLock").value), h = Number($("restHours").value);
  if (![n, dn, w, l, h].every(x => x >= 1)) { showToast("Các số phải ≥ 1.", true); return; }
  if (!(w < l)) { showToast("Mốc cảnh báo phải nhỏ hơn mốc khoá.", true); return; }
  const data = { enabled: $("restEnabled").checked, nudgeMin: n, dayNudgeMin: dn, warnMin: w, lockMin: l, lockHours: h, by: _by(), at: Date.now() };
  const ex = {}; $("restExempt").value.split(/[,\s;]+/).filter(Boolean).forEach(u => { ex[exKey(u)] = true; });
  if (Object.keys(ex).length) data.exempt = ex;
  ovOn("Đang lưu…");
  try { await set(ref(db, "config/restLimit"), data); ovOff(); showToast("✅ Đã lưu cài đặt nghỉ ngơi"); loadRest(); } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
};
$("restDefault").onclick = () => { $("restEnabled").checked = true; $("restNudge").value = 45; $("restDayNudge").value = 120; $("restWarn").value = 170; $("restLock").value = 180; $("restHours").value = 5; showToast("Đã điền mặc định — bấm Lưu để áp dụng."); };
$("restEnabled").onchange = () => { /* chỉ đổi khi bấm Lưu */ };

/* ═══ 💬 MESSENGER: báo cáo + dọn tin ═══ */
async function loadMsgrReports() {
  try {
    const snap = await get(firebase.query(ref(db, "chatReports"), firebase.limitToLast(50))), rows = [];
    if (snap.exists()) snap.forEach(c => rows.push({ id: c.key, ...c.val() }));
    rows.sort((a, b) => (b.at || 0) - (a.at || 0));
    $("msgrReports").innerHTML = rows.length ? rows.map(r => `<div style="padding:10px 0;border-bottom:1px solid var(--ln)"><div><b>@${esc(r.by)}</b> báo cáo <b>@${esc(r.against)}</b> · <span class="mut">${_fmtT(r.at)}</span></div><div style="margin:4px 0">“${esc(r.t)}”</div><button class="g sm" data-rdel="${esc(r.id)}">✔ Đã xử lý</button> <button class="g sm" data-rview="${esc(r.pair || "")}">👁 Xem tin (24h)</button></div>`).join("") : "Chưa có báo cáo nào 🎉";
  } catch (e) { $("msgrReports").textContent = "Không đọc được: " + e.message; }
}
$("msgrReports").addEventListener("click", async (e) => {
  const d = e.target.closest("[data-rdel]"), v = e.target.closest("[data-rview]");
  if (d) { await remove(ref(db, "chatReports/" + d.dataset.rdel)); loadMsgrReports(); }
  if (v && v.dataset.rview) {
    const s = await get(ref(db, "chats/" + v.dataset.rview + "/msgs")), L = [];
    if (s.exists()) s.forEach(c => L.push(c.val())); L.sort((a, b) => a.at - b.at);
    alert(L.length ? L.map(m => _fmtT(m.at) + " @" + m.f + ": " + m.t).join("\n") : "Không còn tin nhắn (đã quá 24h).");
  }
});
$("msgrReload").onclick = loadMsgrReports;
$("msgrClean").onclick = async () => {
  if (!isAdminSession()) return; ovOn("Đang dọn tin cũ…");
  try { const M = await import("/messenger/data.js"); const n = await M.cleanAll(); ovOff(); showToast("🧹 Đã xoá " + n + " tin quá 24 giờ"); } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
};

/* ═══ 🧩 MODULE TÁCH RIÊNG (js/admin/*.js) ═══ */
const _ctx = { $, esc, showToast, ovOn, ovOff, confirmBox, db, ref, get, set, remove, firebase, fmtDate, keyOf, isAdminSession, by: () => _by() };
const xuCodes = initXuCodes(_ctx);
const ledger = initLedger(_ctx);
const invites = initInvites(Object.assign({}, _ctx));
initTerms(_ctx);
initAiReports(Object.assign({ reload: () => loadData() }, _ctx));
initSettings(_ctx);
const loadXuCodes = xuCodes.load, loadLedger = ledger.load, loadInvites = invites.load;

/* ═══ REFRESH ALL ═══ */
$("btnRefresh").onclick = () => {
  loadData();
  loadCodes();
  loadLockStatus();
  loadSiteLock();
  loadAnnouncements();
  loadProfanityStatus();
  loadNoelStatus();
  loadGiftCodes();
  loadMathPrice();
  loadFlk();
  loadRest();
  loadMsgrReports();
  loadXuCodes();
  loadLedger();
  loadInvites();
};
$("btnUnbanAll").onclick = unbanAll;
$("btnCreateCode").onclick = createCode;
$("lockCheckbox").onchange = toggleLock;
$("profanityCheckbox").onchange = toggleProfanity;
$("noelCheckbox").onchange = toggleNoel;
$("btnLogout").onclick = () => {
  try { localStorage.removeItem("qp_session_v2"); localStorage.removeItem("qp_session_khtn_v1"); } catch (e) {}
  location.href = "/";
};
$("rmClose").onclick = () => $("resultsMask").classList.remove("on");
$("resultsMask").onclick = (e) => { if (e.target === $("resultsMask")) $("resultsMask").classList.remove("on"); };
$("searchBox").oninput = (e) => { searchQuery = e.target.value.trim(); renderAccounts(); };
$("filterPills").onclick = (e) => {
  const btn = e.target.closest(".pill");
  if (!btn) return;
  $("filterPills").querySelectorAll(".pill").forEach(p => p.classList.remove("active"));
  btn.classList.add("active");
  filterMode = btn.dataset.f;
  renderAccounts();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    $("resultsMask").classList.remove("on");
    $("confirmMask").classList.remove("on");
  }
});

(async function init() {
  try {
    const boot = document.getElementById('boot');
    if (boot) boot.style.display = 'none';
    if (!checkAccess()) { $("denied").classList.remove("hide"); return; }
    $("panel").classList.remove("hide");
    await Promise.all([
      loadSiteLock(), loadData(), loadLockStatus(), loadCodes(),
      loadAnnouncements(), loadProfanityStatus(), loadNoelStatus(), loadGiftCodes(),
      loadMathPrice(), loadFlk(), loadRest(), loadMsgrReports(), loadXuCodes(), loadLedger(), loadInvites()
    ]);
  } catch (e) {
    console.error('Init failed:', e);
    showFatalError(e.message || 'Lỗi khởi tạo admin panel');
  }
})();

/* nút chèn vào thông báo: bấm để thêm vào đúng chỗ con trỏ */
for (const [key, [icon, name]] of Object.entries(NEWS_DEST)) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "sm"; b.textContent = "+ " + icon + " " + name;
  b.onclick = () => {
    const t = $("annContent");
    t.setRangeText(newsToken(key), t.selectionStart, t.selectionEnd, "end");
    t.focus();
  };
  $("annButtons").appendChild(b);
}
