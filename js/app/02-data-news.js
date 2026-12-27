/* js/app/02-data-news.js — phần 2/9 của trang chủ (Tải đề, cache dữ liệu, bảng tin).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
const _dataCache = Object.create(null);
let ENGLISH_SECTIONS = [];
let ENGLISH_QMETA = [];
async function loadSubjectData(key, examFile) {
const ck = examFile ? key + "/" + examFile : key;
if (_dataCache[ck]) return _dataCache[ck];
const url = examFile ? `/js/data/${key}/${examFile}.js` : `/js/data/${key}.js`;
const mod = await import(url);
_dataCache[ck] = mod.default;
return _dataCache[ck];
}

let session = null;
let PROFANITY_ON = false;
/* Lấy token đăng nhập từ /api/login (cần cho Mời bạn, nhận thưởng…). Lỗi/API chưa bật → trả nguyên session, không chặn đăng nhập. */
async function _withToken(u, p, s) {
try {
const m = await import("/js/api.js");
const r = await m.loginViaApi(u, p);
if (r.ok && r.token) return Object.assign({}, s, { token: r.token });
} catch (e) {}
return s;
}
function _syncSession(s) {
if (s) { saveSession(s); session = s; }
else { clearSession(); session = null; }
}

let authMode = "login";
$("atLogin").onclick = function() {
authMode = "login";
$("atLogin").classList.add("active"); $("atRegister").classList.remove("active");
$("regExtra").classList.add("hide"); $("auGo").textContent = "Đăng nhập"; $("auErr").textContent = "";
};
$("atRegister").onclick = function() {
authMode = "register";
$("atRegister").classList.add("active"); $("atLogin").classList.remove("active");
$("regExtra").classList.remove("hide"); $("auGo").textContent = "Đăng kí"; $("auErr").textContent = "";
};

async function doRegister(u, p, name, cls) {
if (!db) throw new Error("Chưa kết nối được máy chủ.");
if (findAdmin(u)) throw new Error("Tên đăng nhập đã tồn tại.");
if (PROFANITY_ON && (checkProfanity(u) || checkProfanity(name))) {
throw new Error("Tên đăng nhập / tên hiển thị chứa từ không phù hợp. Vui lòng chọn tên khác.");
}
const key = keyOf(u);
const passHash = await sha256Hex(p);
ovOn("Đang tạo tài khoản…");
let result;
try {
result = await runTransaction(ref(db, "accounts/" + key), function(cur) {
if (cur === null) return { username: u, passHash, name, cls: cls || "", createdAt: Date.now() };
return;
});
} finally { ovOff(); }
if (!result.committed) throw new Error("Tên đăng nhập đã tồn tại.");
_syncSession(await _withToken(u, p, { key, username: u, name, cls: cls || "" }));
}

async function doLogin(u, p) {
const adminEntry = findAdmin(u);
if (adminEntry) {
const h = await sha256Hex(p);
if (h !== adminEntry.passHash) throw new Error("Sai mật khẩu.");
_syncSession(await _withToken(u, p, { key: keyOf(adminEntry.profile.username), username: adminEntry.profile.username,
name: adminEntry.profile.name, cls: adminEntry.profile.cls, isAdmin: true }));
return;
}
if (!db) throw new Error("Chưa kết nối được máy chủ.");
const key = keyOf(u);
ovOn("Đang đăng nhập…");
let snap;
try { snap = await get(ref(db, "accounts/" + key)); } finally { ovOff(); }
if (!snap.exists()) throw new Error("Tài khoản không tồn tại.");
const acc = snap.val();
const isBanned = await checkFirebaseBan(acc.username);
if (isBanned) {
clearSession();
showBanScreen(acc.name);
throw new Error("Tài khoản đã bị khóa.");
}
const passHash = await sha256Hex(p);
if (acc.passHash !== passHash) throw new Error("Sai mật khẩu.");
_syncSession(await _withToken(u, p, { key, username: acc.username, name: acc.name, cls: acc.cls || "" }));
}

$("auGo").onclick = async function() {
$("auErr").textContent = "";
const u = $("auUser").value.trim(), p = $("auPass").value;
if (!u || !p) { $("auErr").textContent = "Vui lòng nhập đầy đủ."; return; }
if (p.length < 4) { $("auErr").textContent = "Mật khẩu cần tối thiểu 4 kí tự."; return; }
$("auGo").disabled = true;
try {
if (authMode === "register") {
const name = $("auName").value.trim();
if (!name) {
$("auErr").textContent = "Vui lòng nhập họ và tên.";
$("auGo").disabled = false;
return;
}
let usedCode = null;
try {
if (await checkRegistrationLock()) {
const code = await promptRegistrationCode();
if (!code) {
$("auErr").textContent = "🔒 Đăng ký đang bị khóa. Cần mã đăng ký từ admin.";
$("auGo").disabled = false;
return;
}
const check = await validateRegistrationCode(code);
if (!check.valid) {
$("auErr").textContent = "❌ " + check.reason;
$("auGo").disabled = false;
return;
}
usedCode = check.code;
}
} catch (e) {
console.warn('[register] Lock check error:', e);
}
await doRegister(u, p, name, $("auCls").value.trim());
if (usedCode) await markCodeUsed(usedCode, u);
} else {
await doLogin(u, p);
}
await enterApp();
} catch (e) {
$("auErr").textContent = e.message;
}
$("auGo").disabled = false;
};

function fmtNewsDate(ts) {
  if (!ts) return "";
  return new Date(Number(ts)).toLocaleString("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
}

async function loadNews() {
  const el = $("newsList");
  if (!el) return;
  el.innerHTML = '<div class="skel"></div><div class="skel"></div>';
  const summonCard = `
    <div class="news-item news-summon">
      <h3>🌌 Sự kiện Summon UCI-01</h3>
      <div class="news-content">Bản demo, chưa mở quay. Vào xem cổng triệu hồi và nhận mã riêng của bạn.</div>
      <a class="summon-btn" href="/summonuclchap1">✦ Summon UCI-01</a>
    </div>`;
  try {
    const { newsHtml } = await import("/js/news-links.js");
    const items = await safeGetAnnouncements();
    if (!items.length) {
      el.innerHTML = summonCard + '<div class="mut" style="padding:30px;text-align:center">Chưa có thông báo nào.</div>';
      return;
    }
    const lastSeen = Number(localStorage.getItem(NEWS_LAST_SEEN) || 0);
    el.innerHTML = summonCard + items.map(n => {
      const isNew = Number(n.createdAt || 0) > lastSeen;
      return `
        <div class="news-item ${isNew ? 'unread' : ''}">
          <h3>${esc(n.title)} ${isNew ? '<span class="news-badge-dot">MỚI</span>' : ''}</h3>
          <div class="news-meta">👤 ${esc(n.author || 'Admin')} · 🕐 ${fmtNewsDate(n.createdAt)}</div>
          <div class="news-content">${newsHtml(n.content || '')}</div>
        </div>`;
    }).join("");

    const newest = items[0]?.createdAt || 0;
    if (newest > lastSeen) {
      localStorage.setItem(NEWS_LAST_SEEN, String(newest));
      updateNewsBadge();
    }
  } catch(e) {
    el.innerHTML = summonCard + '<div class="mut" style="padding:20px;color:var(--bad)">Lỗi tải tin: ' + esc(e.message) + '</div>';
  }
}

async function checkNewsOnLogin() {
  try {
    const latest = await safeGetLatestAnnouncementTime();
    const lastSeen = Number(localStorage.getItem(NEWS_LAST_SEEN) || 0);
    if (latest > lastSeen) showNewsBanner();
    updateNewsBadge();
  } catch(e) { console.warn("[news]", e); }
}

async function updateNewsBadge() {
  try {
    const latest = await safeGetLatestAnnouncementTime();
    const lastSeen = Number(localStorage.getItem(NEWS_LAST_SEEN) || 0);
    const badge = $("newsBadge");
    if (badge) badge.classList.toggle("hide", latest <= lastSeen);
  } catch(e) {}
}

function showNewsBanner() {
  const old = document.getElementById("newsBanner");
  if (old) old.remove();
  const banner = document.createElement("div");
  banner.id = "newsBanner";
  banner.className = "news-banner";
  banner.innerHTML = `
    <span>📢 Có tin tức mới! Bạn có thể xem tại 📢</span>
    <button id="newsBannerView">Xem ngay</button>
    <button id="newsBannerClose">✕</button>
  `;
  document.body.appendChild(banner);
  setTimeout(() => {
    const view = document.getElementById("newsBannerView");
    const close = document.getElementById("newsBannerClose");
    if (view) view.onclick = () => { banner.remove(); openNewsModal(); };
    if (close) close.onclick = () => banner.remove();
  }, 100);
}

function openNewsModal() {
  const mask = $("newsMask");
  if (!mask) return;
  mask.classList.add("on");
  loadNews();
}

window.__openNews = openNewsModal;
if ($("btnNews")) $("btnNews").onclick = openNewsModal;
if ($("newsClose")) $("newsClose").onclick = () => $("newsMask").classList.remove("on");
if ($("newsMask")) $("newsMask").onclick = e => { if (e.target === $("newsMask")) $("newsMask").classList.remove("on"); };
