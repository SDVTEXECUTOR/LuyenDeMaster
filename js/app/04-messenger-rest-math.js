/* js/app/04-messenger-rest-math.js — phần 4/9 của trang chủ (Messenger (chấm đỏ, gửi kết quả, thách đấu), nhắc nghỉ, Toán 9).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
/* ══════════ 💬 MESSENGER: chấm đỏ, gửi kết quả, mở đề từ lời thách đấu ══════════ */
let _msgrOn = false, _msgrD = null;
function setDoing(id) { try { if (localStorage.getItem("ldm_presence") !== "1") return; (_msgrD ? Promise.resolve(_msgrD) : import("/messenger/data.js").then(d => (_msgrD = d))).then(D => D.setDoing(D.me(), id)); } catch (e) {} }
async function startMessengerDot() {
  if (_msgrOn) return; _msgrOn = true;
  try {
    const D = await import("/messenger/data.js"), m = D.me(); if (!m) return;
    let ib = {}, rq = {};
    const upd = () => {
      const n = Object.values(ib).reduce((a, x) => a + (x && !x.m ? (Number(x.u) || 0) : 0), 0) + Object.keys(rq).length;
      ["tabBtnMessenger"].forEach(id => { const b = $(id); if (b) { b.classList.toggle("has-dot", n > 0); b.dataset.n = n > 9 ? "9+" : n; } });
      document.querySelectorAll('#drawer .dr-item[data-go="messenger"]').forEach(b => { b.classList.toggle("has-dot", n > 0); b.dataset.n = n > 9 ? "9+" : n; });
    };
    D.watchInbox(m.key, v => { ib = v || {}; upd(); });
    D.watchReqs(m.key, v => { rq = v || {}; upd(); });
  } catch (e) { /* không có messenger cũng không sao */ }
}
async function pickFriend(mode) {
  const r = window.__lastRes; if (!r || !r.id) return;
  let D; try { D = await import("/messenger/data.js"); } catch (e) { showToast("Không mở được Messenger.", true); return; }
  const m = D.me(); if (!m) return;
  const snap = await get(ref(db, "friends/" + m.key)), fr = [];
  if (snap.exists()) snap.forEach(c => fr.push({ key: c.key, name: c.val().n || c.key }));
  const old = document.getElementById("shareMask"); if (old) old.remove();
  const mk = document.createElement("div"); mk.id = "shareMask";
  mk.style.cssText = "position:fixed;inset:0;z-index:9000;background:rgba(2,6,23,.55);display:grid;place-items:center;padding:20px";
  mk.innerHTML = '<div class="card" style="width:min(380px,100%);max-height:80vh;overflow:auto;margin:0"><h2 style="margin:0 0 4px">' + (mode === "ch" ? "⚔️ Thách đấu " : "📤 Gửi kết quả ") + esc(r.id) + ': ' + r.s + ' điểm</h2><div class="mut" style="margin-bottom:10px;font-size:.88rem">' + (mode === "ch" ? "Bạn kia làm đúng đề này; điểm cao hơn (hoặc nhanh hơn khi hoà) thắng và nhận 10 🪙 Xu tình bạn." : "Chọn bạn bè để gửi kết quả.") + '</div>'
    + (fr.length ? fr.map(f => '<button class="g" style="width:100%;text-align:left;margin-bottom:6px" data-f="' + esc(f.key) + '" data-n="' + esc(f.name) + '">💛 ' + esc(f.name) + '</button>').join("") : '<div class="mut">Bạn chưa có bạn bè. Vào <a href="/messenger">Messenger</a> để kết bạn nhé!</div>')
    + '<button class="g" style="width:100%;margin-top:8px" id="shareClose">Đóng</button></div>';
  document.body.appendChild(mk);
  mk.onclick = async (e) => {
    if (e.target === mk || e.target.id === "shareClose") { mk.remove(); return; }
    const b = e.target.closest("[data-f]"); if (!b) return; b.disabled = true;
    const res = mode === "ch" ? await D.createChallenge(m, { key: b.dataset.f, name: b.dataset.n }, r) : await D.shareExam(m, { key: b.dataset.f, name: b.dataset.n }, r);
    if (res.err) { showToast(res.err, true); b.disabled = false; return; }
    mk.remove(); showToast((mode === "ch" ? "⚔️ Đã thách đấu " : "✅ Đã gửi cho ") + b.dataset.n);
  };
}
$("shareRes").onclick = () => pickFriend("share");
$("challengeRes").onclick = () => pickFriend("ch");
/* làm bài từ lời thách đấu → nộp kết quả, so với người thách */
async function submitPendingChallenge() {
  const ref = window.__chRef, exId = window.__chExam;
  if (!ref || !currentExam || currentExam.id !== exId) return;
  window.__chRef = null;
  try {
    const D = await import("/messenger/data.js"), m = D.me(), r = window.__lastRes;
    const out = await D.submitChallenge(m, ref, { id: r.id, s: r.s, ms: r.ms });
    if (!out) { showToast("Lời thách đấu này đã hết hạn hoặc đã có người làm.", true); return; }
    showToast(out.res === "win" ? "🏆 Bạn thắng thách đấu! +10 🪙" : out.res === "tie" ? "🤝 Hoà! +3 🪙" : "😅 Lần này thua rồi, thử lại nhé!");
  } catch (e) { /* bỏ qua */ }
}
/* /english?exam=TA-SS1 → mở thẳng đề đó (từ thẻ thách đấu trong chat) */
function openExamFromUrl() {
  try {
    const q = new URLSearchParams(location.search), id = q.get("exam"); if (!id) return;
    if (q.get("ch")) { window.__chRef = q.get("ch"); window.__chExam = id; }
    history.replaceState(null, "", location.pathname);
    if (examById(id)) setTimeout(() => startQuiz("english", "choice", id), 400);
  } catch (e) {}
}

/* ══════════ 😴 NHẮC NGHỈ / KHOÁ LUYỆN ĐỀ (restguard.js) ══════════ */
let _restInit = false, _restUntil = 0;
function backToMenu() { show("app"); switchTab("practice"); }
function startRest() {
  if (_restInit) return; _restInit = true;
  restMod.init({
    blocking: false, autoShowLock: false,
    onHome: backToMenu, onRest: backToMenu, onDismiss: backToMenu,
    onChange: (l) => { _restUntil = l ? l.until : 0; updateRestNote(); }
  });
}
function updateRestNote() {
  const n = $("restNote"); if (!n) return;
  if (!_restUntil || _restUntil <= Date.now()) { n.classList.add("hide"); return; }
  n.classList.remove("hide");
  n.innerHTML = '😴 <b>Luyện đề đang nghỉ</b> đến ' + esc(new Date(_restUntil).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })) + ' · còn <span class="flk-cd" data-rcd="1"></span><div class="mut" style="font-size:.82rem">Chat, shop và game vẫn dùng được.</div>';
}
setInterval(() => { const e = document.querySelector("[data-rcd]"); if (e) { const left = _restUntil - Date.now(); if (left <= 0) updateRestNote(); else e.textContent = flMod.fmtCountdown(left); } }, 1000);

/* ══════════ 📐 TOÁN 9 — thẻ mở khoá ══════════ */
async function refreshMathCard() {
  const tag = $("mathLockTag"), price = $("mathCardPrice");
  const goBtn = $("startMathMaster"), viewBtn = $("viewMathPaper");
  if (fl("subject", "toan").state !== "open" && !isAdminSession()) return; /* Toán đang Coming soon/khoá */
  if (tag) tag.style.display = "";
  let p = 75;
  try { p = await getMathPrice(); } catch (e) {}
  price.textContent = Number(p).toLocaleString("vi-VN");

  let owned = false;
  if (session && session.username) {
    try { owned = await checkMathOwnership(session.username); } catch (e) {}
  }
  if (owned) {
    tag.textContent = "✅ Đã mở khoá";
    goBtn.textContent = "📐 Làm bài";
    goBtn.disabled = false; goBtn.className = "p"; goBtn.onclick = () => { location.href = "/mathematicmaster"; };
    viewBtn.onclick = () => { location.href = "/Maths"; };
  } else {
    tag.textContent = "🔒 Cần mua";
    goBtn.textContent = "🛒 Mua " + Number(p).toLocaleString("vi-VN") + " LDM";
    goBtn.disabled = false; goBtn.className = "p"; goBtn.onclick = () => { goFeature("shop", "/shop"); };
    viewBtn.onclick = () => { location.href = "/shop"; };
  }
}
$("cardMath").onclick = (e) => { if (e.target.closest("button")) return; $("startMathMaster").click(); };

async function enterApp() {
if (!session) { location.replace("/login"); return; }
$("tabBtnAdmin").classList.toggle("hide", !isAdminSession());

$("hiName").textContent = "👋 Xin chào, " + session.name + "!";
$("hiSub").textContent = "@" + session.username + (session.cls ? " · Lớp " + session.cls : "");
fillDrawer();

$("auUser").value = ""; $("auPass").value = "";
show("app"); switchTab(location.pathname === "/english" ? "english" : "practice"); refreshMathCard(); startLocks(); startRest(); startMessengerDot(); openExamFromUrl();

// 🪙 Điểm danh: chưa nhận hôm nay thì mở bảng, bấm "Nhận" mới cộng LDM + chạy hiệu ứng
getDailyStatus(session.username).then((st) => { if (st && !st.claimedToday && !st.off) openDailyModal(); }).catch(e => console.warn("[daily]", e));

$("dailyClaim").onclick = async () => {
  const btn = $("dailyClaim"); btn.disabled = true; btn.textContent = "Đang nhận…";
  const r = await claimDailyStreak(session.username).catch(() => null);
  if (r && r.claimed) {
    $("dailyMask").classList.remove("on");
    const bal = await getUserCoins(session.username).catch(() => 0);
    await showCollectAnim(r.amount, "daily", bal, { label: "Điểm danh · Ngày " + r.day + "/7", sub: "🔥 Chuỗi " + r.n + " ngày liên tiếp" + (r.day === 7 ? " — Quà lớn!" : "") });
  }
  await openDailyModal();
};

// 📅 Bảng điểm danh 7 ngày (nút "📅 Điểm danh" ở đầu trang)
async function openDailyModal() {
  const st = await getDailyStatus(session.username).catch(() => null); if (!st) return;
  const cells = $("dailyCells"); cells.textContent = "";
  st.rewards.forEach((amt, i) => {
    const d = i + 1, c = document.createElement("div");
    const done = st.alive && (st.claimedToday ? d <= st.day : d < st.nextDay), today = !st.claimedToday && d === st.nextDay;
    c.className = "dcell" + (done ? " done" : "") + (today ? " today" : "") + (d === 7 ? " big" : "");
    const a = document.createElement("small"); a.textContent = "Ngày " + d;
    const e = document.createElement("div"); e.className = "dem"; e.textContent = done ? "✅" : (d === 7 ? "🎁" : "🪙");
    const b = document.createElement("b"); b.textContent = "+" + amt;
    c.append(a, e, b); cells.appendChild(c);
  });
  $("dailyTitle").textContent = st.n > 0 ? "🔥 Chuỗi " + st.n + " ngày" : "📅 Điểm danh hằng ngày";
  $("dailyNote").textContent = st.claimedToday
    ? "Hôm nay bạn đã điểm danh. Mai quay lại nhận +" + st.rewards[st.nextDay - 1] + " LDM nhé!"
    : (st.alive ? "Mở web hôm nay để giữ chuỗi — nhận +" + st.rewards[st.nextDay - 1] + " LDM." : "Chuỗi đã đứt — điểm danh hôm nay để bắt đầu lại từ ngày 1.");
  $("dailyBest").textContent = st.best ? "Kỷ lục: " + st.best + " ngày liên tiếp" : "";
  const claim = $("dailyClaim");
  claim.hidden = st.claimedToday || st.off; claim.disabled = false;
  claim.textContent = "🎁 Nhận +" + st.rewards[st.nextDay - 1] + " LDM";
  $("dailyMask").classList.add("on");
}
$("btnDaily").onclick = openDailyModal;
$("dailyClose").onclick = () => $("dailyMask").classList.remove("on");
$("dailyMask").onclick = (e) => { if (e.target === $("dailyMask")) $("dailyMask").classList.remove("on"); };

await checkNewsOnLogin();
}

$("logout").onclick = function() { _syncSession(null); location.replace("/login"); };

let _tabInit = false;
function switchTab(name) {
if (_tabInit && name === curTab && name !== "english" && !$("app").classList.contains("hide")) return;
_tabInit = true;
curTab = name;
$("tabBtnPractice").classList.toggle("active", name === "practice" || name === "english" || name === "huongdi");
$("tabBtnLeaderboard").classList.toggle("active", name === "leaderboard");
$("tabBtnCommunity").classList.toggle("active", name === "community");
$("tabBtnGameplay").classList.toggle("active", name === "gameplay");
$("tabBtnDev").classList.toggle("active", name === "dev");
$("tabBtnAdmin").classList.toggle("active", name === "admin");
$("tab-practice").classList.toggle("hide", name !== "practice");
$("tab-leaderboard").classList.toggle("hide", name !== "leaderboard");
$("tab-community").classList.toggle("hide", name !== "community");
$("tab-gameplay").classList.toggle("hide", name !== "gameplay");
$("tab-dev").classList.toggle("hide", name !== "dev");
$("tab-english").classList.toggle("hide", name !== "english");
$("tab-huongdi").classList.toggle("hide", name !== "huongdi");
if (name === "english") requestAnimationFrame(renderEnglishMenu);
if (name !== "english" && location.pathname === "/english") history.replaceState(null, "", "/");
$("tab-admin").classList.toggle("hide", name !== "admin");
if (name === "leaderboard") requestAnimationFrame(() => wirePills("lbPillsMain", "lbMain", "all"));
if (name === "community") requestAnimationFrame(() => loadCommunity());
syncNav(name);
applyTabLock(name);
if ((name === "practice" || name === "english") && typeof refreshCounts === "function") refreshCounts();
}
$("tabBtnPractice").onclick = () => switchTab("practice");
$("tabBtnLeaderboard").onclick = () => switchTab("leaderboard");
$("tabBtnCommunity").onclick = () => switchTab("community");
$("tabBtnGameplay").onclick = () => switchTab("gameplay");
$("tabBtnDev").onclick = () => switchTab("dev"); $("tabBtnRich").onclick = () => goFeature("rich", "/richorpool"); $("tabBtnDownload").onclick = () => goFeature("download", "/download"); $("tabBtnCode").onclick = () => goFeature("codes", "/codes"); $("tabBtnMessenger").onclick = () => goFeature("messenger", "/messenger"); $("tabBtnInvite").onclick = () => goFeature("invite", "/invites");
$("tabBtnAdmin").onclick = () => { if (isAdminSession()) switchTab("admin"); };
