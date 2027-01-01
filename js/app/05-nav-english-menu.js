/* js/app/05-nav-english-menu.js — phần 5/9 của trang chủ (Điều hướng (drawer + thanh dưới), Noel, menu chọn đề tiếng Anh).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
/* ===== NAV MỚI (☰ drawer + bottom bar) — không đụng logic tab cũ ===== */
const _drawer = $("drawer"), _mask = $("drawerMask");
function openDrawer() { if (session) refreshDrawerAccount(); _drawer.classList.add("open"); _mask.classList.add("open"); document.body.style.overflow = "hidden"; }
function closeDrawer() { _drawer.classList.remove("open"); _mask.classList.remove("open"); document.body.style.overflow = ""; }
function fillDrawer() {
  if (!session) return;
  $("drName").textContent = session.name || session.username;
  $("drSub").textContent = "@" + session.username + (session.cls ? " · Lớp " + session.cls : "");
  $("drAva").textContent = String(session.name || session.username || "?").trim().charAt(0).toUpperCase();
  $("drAdmin").hidden = !isAdminSession();
  refreshNoelNav();
  refreshDrawerAccount();
  import("/js/mailbox.js").then(m => m.refreshMail(session.username)).catch(() => {});
}
/* Ảnh đại diện + loại tài khoản (Plus / Thường) trên menu ☰ */
async function refreshDrawerAccount() {
  const k = keyOf(session.username), sub = "@" + session.username + (session.cls ? " · Lớp " + session.cls : "");
  try {
    const [p, plus] = await Promise.all([get(ref(db, "profiles/" + k)), get(ref(db, "config/plus/" + k))]);
    const v = p.val() || {}, box = $("drAva");
    if (/^(data:image\/|https:\/\/)/.test(v.avatarImg || "")) {
      const img = new Image(); img.src = v.avatarImg; img.alt = "";
      img.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:inherit";
      box.textContent = ""; box.appendChild(img);
    } else if (v.avatar) box.textContent = v.avatar;
    $("drawer").classList.toggle("plus", plus.exists());
    if (plus.exists()) import("/js/plusfx.js").then((m) => m.celebratePlus(k, plus.val().at)).catch(() => {});
    $("drSub").textContent = sub + (plus.exists() ? " · 💎 Plus" : " · Thường");
  } catch (e) { console.warn("[drawer]", e); }
}
/* Tab Noel: hiện khi config/noelEnabled không bị tắt (admin luôn thấy). Mặc định BẬT. */
async function refreshNoelNav() {
  let on = true;
  try { const sn = await get(ref(db, "config/noelEnabled")); on = !sn.exists() || sn.val() !== false; } catch (e) {}
  const show = on || isAdminSession();
  const a = $("drNoel"), b = $("bbNoel"); if (a) a.hidden = !show; if (b) b.hidden = !show;
}
function syncNav(name) {
  const navName = name === "english" || name === "huongdi" ? "practice" : name;
  document.querySelectorAll("#drawer .dr-item[data-go], #bottomBar .bb-item[data-go]").forEach(b => b.classList.toggle("active", b.dataset.go === navName));
  const bbMore = $("bbMore"); if (bbMore) bbMore.classList.toggle("active", ["dev","admin"].includes(name));
  const el = $("tab-" + name);
  if (el) { el.classList.remove("tab-anim"); void el.offsetWidth; el.classList.add("tab-anim"); }
}
const _goMap = {
  mail: () => { if (session) import("/js/mailbox.js").then(m => m.openMail(session.username)); },
  practice: () => switchTab("practice"), leaderboard: () => switchTab("leaderboard"),
  community: () => switchTab("community"), gameplay: () => switchTab("gameplay"), dev: () => switchTab("dev"),
  noel: () => goFeature("gameplay", "/noel"), rich: () => goFeature("rich", "/richorpool"), shop: () => goFeature("shop", "/shop"), download: () => goFeature("download", "/download"), codes: () => goFeature("codes", "/codes"), messenger: () => goFeature("messenger", "/messenger"), invite: () => goFeature("invite", "/invites"),
  profile: () => { location.href = "/profile"; }, news: () => openNewsModal(),
  admin: () => { if (isAdminSession()) switchTab("admin"); }, logout: () => $("logout").onclick()
};
/* gọi thẳng (không .click()) vì anticheat chặn mọi cú bấm do code tạo ra */
window.__go = (k) => { const f = _goMap[k]; if (f) { f(); window.scrollTo(0, 0); } };
document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => {
  if (b.dataset.go === "profile") { location.assign("/profile"); return; }   // chuyển trang ngay, không chờ đóng menu
  closeDrawer(); const f = _goMap[b.dataset.go]; if (f) f(); window.scrollTo(0, 0);
}));
$("btnMenu").onclick = openDrawer; $("bbMore").onclick = openDrawer; _mask.onclick = closeDrawer;
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
(function swipeClose() { let x0 = null; _drawer.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
  _drawer.addEventListener("touchend", e => { if (x0 !== null && e.changedTouches[0].clientX - x0 < -60) closeDrawer(); x0 = null; }, { passive: true }); })();
function applyTheme(dark) {
  document.documentElement.toggleAttribute("data-theme", false);
  if (dark) document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
  try { localStorage.setItem("ldm_theme", dark ? "dark" : "light"); } catch (e) {}
  $("drThemeTxt").textContent = dark ? "Chế độ sáng" : "Chế độ tối";
}
$("drTheme").onclick = () => applyTheme(document.documentElement.getAttribute("data-theme") !== "dark");
$("drThemeTxt").textContent = document.documentElement.getAttribute("data-theme") === "dark" ? "Chế độ sáng" : "Chế độ tối";
(function mirrorNewsBadge() { const nb = $("newsBadge"); if (!nb) return;
  const upd = () => { const on = !nb.classList.contains("hide"); $("menuDot").classList.toggle("hide", !on && !window.__mailUnread); $("drNewsDot").classList.toggle("hide", !on); };
  new MutationObserver(upd).observe(nb, { attributes: true, attributeFilter: ["class"] }); upd(); })();


/* ===== 🇬🇧 TIẾNG ANH — MENU CHỌN MÃ ĐỀ (/english) ===== */
function examBtnHtml(e) {
const r = fl("exam", e.id), adm = isAdminSession();
if (r.state === "open") return '<button class="p" style="width:100%" data-exam="' + esc(e.id) + '">Làm bài</button>';
const lk = r.state === "locked";
return '<button class="' + (adm ? "p" : "g") + '" style="width:100%"' + (adm ? ' data-exam="' + esc(e.id) + '"' : " disabled") + '>' + (lk ? "🔒 Tạm khoá" : "🚧 Coming soon") + (adm ? " (admin)" : "") + '</button>'
+ '<div style="margin-top:8px;font-size:.82rem">' + lockMsgHtml(r) + '</div>';
}
function renderEnglishMenu() {
const box = $("enList");
let h = "";
EN_TERMS.forEach(t => {
const list = EN_EXAMS.filter(e => e.term === t.id);
h += '<div class="card" style="margin-top:14px"><strong>' + esc(t.label) + '</strong>';
if (!list.length) {
h += '<div class="mut" style="margin-top:10px">Sắp có đề…</div>';
} else {
h += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:12px">';
list.forEach(e => {
h += '<div class="card link" style="text-align:center;margin:0">'
+ '<div style="font-size:1.8rem;margin-bottom:6px">📝</div>'
+ '<h2 style="margin:0">' + esc(e.id) + '</h2>'
+ '<div style="font-weight:700;margin-top:2px">' + esc(e.title) + '</div>'
+ '<div class="mut" style="margin:8px 0 14px;font-size:0.85rem">' + esc(e.desc) + '</div>'
+ (_subCounts ? '<div style="font-size:.85rem;margin-bottom:10px;color:var(--ac)">' + countTag(_subCounts[e.subject]) + '</div>' : '')
+ examBtnHtml(e)
+ '<button class="g sm" style="width:100%;margin-top:8px" data-lb="' + esc(e.subject) + '">🏆 Xếp hạng</button></div>';
});
h += '</div>';
}
h += '</div>';
});
box.innerHTML = h;
box.querySelectorAll("[data-exam]").forEach(b => b.onclick = () => startQuiz("english", "choice", b.dataset.exam));
box.querySelectorAll("[data-lb]").forEach(b => b.onclick = () => {
switchTab("leaderboard");
wirePills("lbPillsMain", "lbMain", b.dataset.lb);
});
}
window.__goNoel = () => goFeature("gameplay", "/noel");
function openEnglishTab() {
switchTab("english");
if (location.pathname !== "/english") history.pushState(null, "", "/english");
}
$("startEnglish").onclick = openEnglishTab;
$("enBack").onclick = () => { switchTab("practice"); };
$("startHuongDi").onclick = () => { switchTab("huongdi"); window.scrollTo(0, 0); };
$("hdBack").onclick = () => { switchTab("practice"); };
window.addEventListener("popstate", () => {
if ($("app").classList.contains("hide")) return;
switchTab(location.pathname === "/english" ? "english" : "practice");
});

/* ===== 📝 SỐ LƯỢT ĐÃ NỘP của từng môn / mã đề (tính tất cả mọi người) ===== */
let _subCounts = null, _subCountsAt = 0;
const countTag = (n) => '📝 Đã nộp: <b>' + Number(n || 0).toLocaleString("vi-VN") + '</b> lượt';
function paintCounts() {
if (!_subCounts) return;
document.querySelectorAll("[data-subj]").forEach(card => {
let el = card.querySelector(".subj-count");
if (!el) { el = document.createElement("div"); el.className = "subj-count"; el.style.cssText = "font-size:.85rem;margin:-6px 0 12px;color:var(--ac)"; card.querySelector("button").before(el); }
el.innerHTML = countTag(_subCounts[card.dataset.subj]);
});
}
async function refreshCounts(force) {
if (!db) return;
if (!force && Date.now() - _subCountsAt < 60000) return paintCounts();
_subCountsAt = Date.now();
try {
let c = (await get(ref(db, "submitCounts"))).val() || {};
if (!c._init) c = await initCounts(c);
_subCounts = c;
paintCounts();
if (!$("tab-english").classList.contains("hide")) renderEnglishMenu();
} catch (e) { _subCountsAt = 0; console.warn("[counts]", e); }
}
/* Chạy đúng 1 lần sau khi cập nhật: đếm các bài đã nộp từ trước để bộ đếm không bắt đầu từ 0 */
async function initCounts(have) {
const { countKeys } = await import("/js/subcount.js");
const c = {};
flMod.SUBJECTS.forEach(m => { c[m.key] = 0; });
EN_EXAMS.forEach(e => { c[e.subject] = 0; });
const add = (s) => countKeys(s).forEach(k => { c[k] = (c[k] || 0) + 1; });
const snaps = await Promise.all(["results", "results_khtn", "results_math"].map(p => get(ref(db, p))));
snaps.forEach((snap, i) => snap.forEach(ch => {
const v = ch.val();
if (v && v.type === "quiz_result") add(i === 1 ? "khtn" : i === 2 ? "toan" : String(v.subject || ""));
}));
await Promise.all(Object.keys(c).filter(k => have[k] === undefined).map(k => set(ref(db, "submitCounts/" + k), c[k]).catch(() => {})));
await set(ref(db, "submitCounts/_init"), 1).catch(() => {});
return Object.assign(c, have);
}

function wirePills(pillsId, listId, initial) {
const el = $(pillsId);
const filters = [
{ id: "all", label: "Tất cả" },
{ id: "english", label: "🇬🇧 Tiếng Anh 9" },
{ id: "diali", label: "🌍 Địa lí 9" },
{ id: "lichsu", label: "📜 Lịch sử 9" },
{ id: "gdcd", label: "⚖️ GDCD 9" },
{ id: "gddp", label: "🏡 Giáo dục địa phương 9" },
{ id: "tinhoc", label: "💻 Tin học 9" },
{ id: "congnghe", label: "⚙️ Công nghệ 9" }
];
const isEn = (x) => x === "english" || String(x).startsWith("english_");
if (String(initial).startsWith("diali")) initial = "diali";
if (initial === "english") initial = EN_EXAMS.length ? EN_EXAMS[0].subject : "all";
el.innerHTML = filters.map(f =>
'<button class="pill' + ((f.id === initial || (f.id === "english" && isEn(initial))) ? ' active' : '') + '" data-f="' + f.id + '">' + f.label + '</button>'
).join("");
let sub = document.getElementById(pillsId + "Sub");
if (!sub) { sub = document.createElement("div"); sub.id = pillsId + "Sub"; sub.className = "pills"; el.insertAdjacentElement("afterend", sub); }
const drawSub = (active) => {
if (!isEn(active) || !EN_EXAMS.length) { sub.style.display = "none"; sub.innerHTML = ""; return; }
sub.style.display = "";
sub.innerHTML = EN_EXAMS.map(e =>
'<button class="pill' + (e.subject === active ? ' active' : '') + '" data-s="' + e.subject + '">📝 ' + esc(e.id) + '</button>'
).join("");
sub.querySelectorAll(".pill").forEach(b => {
b.onclick = function() { drawSub(b.dataset.s); renderLeaderboard(listId, b.dataset.s); };
});
};
drawSub(initial);
el.querySelectorAll(".pill").forEach(b => {
b.onclick = function() {
el.querySelectorAll(".pill").forEach(x => x.classList.remove("active"));
b.classList.add("active");
let f = b.dataset.f;
if (f === "english") f = EN_EXAMS.length ? EN_EXAMS[0].subject : "english";
drawSub(f);
renderLeaderboard(listId, f);
};
});
renderLeaderboard(listId, initial);
}

async function renderLeaderboard(elId, filter) {
const el = $(elId);
if (!db) { el.innerHTML = '<div class="mut">Chưa kết nối được máy chủ.</div>'; return; }
el.innerHTML = skeleton(3);
try {
const rPath = "results";
const _c = (window.__lbCache = window.__lbCache || {})[rPath];
let snap;
if (_c && Date.now() - _c.t < 60000) snap = _c.s; else { snap = await get(ref(db, rPath)); window.__lbCache[rPath] = { t: Date.now(), s: snap }; }
const best = new Map();
const toDelete = [];
snap.forEach(ch => {
const v = ch.val();
if (!v || v.type !== "quiz_result") return;
if (v.subject === "english") return; /* đề cũ (giữa kì I) đã bỏ */
const rawName = v.name || v.username || "";
if (PROFANITY_ON && checkProfanity(rawName)) {
toDelete.push(ch.key);
return;
}
const _sj = String(v.subject || "");
const _isDiali = _sj.startsWith("diali"), _isEn = _sj.startsWith("english_"), _isGdcd = _sj === "gdcd", _isTin = _sj === "tinhoc", _isCn = _sj === "congnghe", _isGddp = _sj === "gddp";
if (_sj !== "lichsu" && !_isDiali && !_isEn && !_isGdcd && !_isTin && !_isCn && !_isGddp) return; /* bảng Tiếng Anh + Địa lí + GDCD + Tin học */
if (filter === "diali") { if (!_isDiali) return; }
else if (filter !== "all" && _sj !== filter) return;
const key = (_isDiali ? "diali" : _sj) + "|" + String(v.username || v.name || "").toLowerCase();
const prev = best.get(key);
if (!prev) { best.set(key, v); return; }
const prevShuf = prev.isShuffled ? 1 : 0, vShuf = v.isShuffled ? 1 : 0;
if (vShuf > prevShuf) best.set(key, v);
else if (vShuf === prevShuf && (v.score > prev.score || (v.score === prev.score && v.duration < prev.duration))) best.set(key, v);
});
toDelete.forEach(k => { try { remove(ref(db, rPath + "/" + k)).catch(() => {}); } catch(e){} });
const list = [...best.values()].sort((a, b) => {
const aS = a.isShuffled ? 1 : 0, bS = b.isShuffled ? 1 : 0;
if (aS !== bS) return bS - aS;
if (b.score !== a.score) return b.score - a.score;
return a.duration - b.duration;
}).slice(0, 20);
if (!list.length) { el.innerHTML = '<div class="mut" style="padding:20px;text-align:center">Chưa có ai nộp bài.</div>'; return; }
el.innerHTML = list.map((v, i) => {
const rawName = v.name || v.username || "?";
const isBanned = PROFANITY_ON && checkProfanity(rawName);
const displayName = isBanned ? "🚫 Vi phạm" : esc(rawName);
const isShuf = v.isShuffled === true && !isBanned;
const medal = isShuf ? (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : (i + 1)) : (i + 1);
const clsTop = isShuf && i < 3 ? " top" + (i + 1) : "";
const _ex = examBySubject(v.subject);
const subj = _ex ? { icon: "🇬🇧", label: "Tiếng Anh · " + _ex.id } : LEADERBOARD_SUBJECTS_META[v.subject];
const badge = filter === "all" && subj ? ' <span class="tag" style="margin-left:6px;font-size:0.7rem">' + subj.icon + ' ' + subj.label + '</span>' : '';
const shufBadge = isShuf ? ' <span title="Đã bật xáo trộn" style="font-size:0.85rem;margin-left:4px">🎲</span>' : '';
const timeStr = fmtDate(v.time || v.createdAt);
const profileLink = (!isBanned && v.username)
  ? `<a href="/profile_${encodeURIComponent(String(v.username).toLowerCase())}" style="color:inherit;text-decoration:none;border-bottom:1px dotted var(--mut);">${displayName}</a>`
  : displayName;
return '<div class="lbrow' + clsTop + '">'
+ '<span class="rk">' + medal + '</span>'
+ '<span class="who2"><b>' + profileLink + shufBadge + '</b><span class="mut" style="font-size:0.8rem">' + (v.cls && !isBanned ? '· ' + esc(v.cls) : '') + badge + '</span></span>'
+ '<span class="pts"><div style="font-weight:800;color:var(--ac);font-variant-numeric:tabular-nums;">'
+ (isBanned ? '-' : fmtScore(v.score) + 'đ') + '</div>'
+ (timeStr && !isBanned ? '<div style="font-size:0.7rem;color:var(--mut);font-weight:500;white-space:nowrap;">📅 ' + timeStr + '</div>' : '')
+ '</span>'
+ '<span class="dur">⏱ ' + (isBanned ? '-' : fmtMsShort(v.duration || 0)) + '</span></div>';
}).join("");
return list;
} catch (e) {
el.innerHTML = '<div class="mut">Không tải được bảng xếp hạng.</div>';
}
}
