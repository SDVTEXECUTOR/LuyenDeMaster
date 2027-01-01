/* js/app/06-community.js — phần 6/9 của trang chủ (Cộng đồng, bảng xếp hạng, đổi tên/mật khẩu).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
let allCommunityUsers = [];
let communityLoaded = false;

async function loadCommunity(forceReload = false) {
  if (communityLoaded && !forceReload) return;
  $("communityGrid").innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  $("communityCount").textContent = "Đang tải...";
  try {
    const [accSnap, profSnap] = await Promise.all([
      get(ref(db, "accounts")),
      get(ref(db, "profiles"))
    ]);
    const profiles = {};
    if (profSnap.exists()) profSnap.forEach(ch => { profiles[ch.key] = ch.val(); });

    const users = [];
    if (accSnap.exists()) {
      accSnap.forEach(ch => {
        const v = ch.val();
        const prof = profiles[ch.key] || {};
        users.push({
          key: ch.key,
          username: v.username || "",
          name: v.name || "",
          cls: v.cls || "",
          createdAt: v.createdAt || 0,
          avatar: prof.avatar || "🐱",
          avatarImg: prof.avatarImg || ""
        });
      });
    }
    users.sort((a, b) =>
      String(a.name || a.username).localeCompare(String(b.name || b.username), "vi")
    );
    allCommunityUsers = users;
    communityLoaded = true;
    $("communityCount").textContent = `👤 ${users.length} học sinh`;
    renderCommunity();
  } catch (e) {
    console.error("[community] load failed:", e);
    $("communityGrid").innerHTML =
      '<div class="mut" style="text-align:center;padding:20px;color:var(--bad)">Không tải được danh sách: ' + esc(e.message) + '</div>';
    $("communityCount").textContent = "";
  }
}

function renderCommunity() {
  const q = ($("communitySearch")?.value || "").trim().toLowerCase();
  let list = allCommunityUsers.slice();
  if (q) {
    list = list.filter(u =>
      u.username.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      u.cls.toLowerCase().includes(q)
    );
  }
  if (!list.length) {
    $("communityGrid").innerHTML =
      '<div class="mut" style="text-align:center;padding:30px">Không có ai phù hợp.</div>';
    return;
  }
  const meUsername = session?.username ? session.username.toLowerCase() : "";
  $("communityGrid").innerHTML = '<div class="user-grid">' + list.map(u => {
    const isMe = meUsername && u.username.toLowerCase() === meUsername;
    const avatarEl = u.avatarImg
      ? `<img src="${u.avatarImg}" alt="avatar">`
      : esc(u.avatar || "🐱");
    const href = `/profile_${encodeURIComponent(u.username.toLowerCase())}`;
    return `<a href="${href}" class="user-card${isMe ? ' me' : ''}">
      <div class="user-avatar">${avatarEl}</div>
      <div class="user-info">
        <div class="user-name">${esc(u.name || u.username)}${isMe ? ' <span style="font-size:0.7rem;color:var(--ok);font-weight:800">(bạn)</span>' : ''}</div>
        <div class="user-meta">@${esc(u.username)}${u.cls ? ' · Lớp ' + esc(u.cls) : ''}</div>
      </div>
      <div class="user-action">Xem →</div>
    </a>`;
  }).join('') + '</div>';
}

$("btnRefreshCommunity").onclick = () => { communityLoaded = false; loadCommunity(true); };
let _csT = 0;
$("communitySearch").oninput = () => { clearTimeout(_csT); _csT = setTimeout(renderCommunity, 140); };   // debounce: gõ mượt khi danh sách dài

$("rfMain").onclick = function() {
window.__lbCache = {};
const a = document.querySelector("#lbPillsMain .pill.active");
renderLeaderboard("lbMain", a ? a.dataset.f : "all");
};
$("rfResult").onclick = function() {
const a = document.querySelector("#lbPillsResult .pill.active");
renderLeaderboard("lbResult", a ? a.dataset.f : currentSubject);
};

let currentExam = null;
let currentSubject, Q = null, order, opt, ans, cur, t0, tick;
let currentMode = 'choice', maskMode = "submit";
let autoSubmitTriggered = false, allAtOnce = false, isShuffled = false, _loadingQuiz = false;

$("startTinhoc").onclick = () => startQuiz("tinhoc", "choice");
$("startLichsu").onclick = () => startQuiz("lichsu", "choice");
$("startGdcd").onclick = () => startQuiz("gdcd", "choice");
$("startGddp").onclick = () => startQuiz("gddp", "choice");
$("startDialyKhoanh").onclick = () => startQuiz("diali", "choice");
$("startDialyViet").onclick = () => startQuiz("diali", "manual");
$("startDialyNho").onclick = () => startQuiz("diali", "memory");
$("startCongnghe").onclick = () => startQuiz("congnghe", "choice");

async function startQuiz(subjectKey, mode = 'choice', examId = null) {
if (_loadingQuiz) return;
if (lockedQuizBlock(subjectKey, examId)) return;
if (restMod.enforce()) return;
_loadingQuiz = true;
ovOn("Đang tải câu hỏi…");
try {
const exam = (subjectKey === "english") ? examById(examId) : null;
if (subjectKey === "english" && !exam) throw new Error("Không tìm thấy mã đề.");
currentExam = exam;
const data = await loadSubjectData(subjectKey, exam ? exam.file : null);
currentSubject = subjectKey;
currentMode = mode;
Q = data.questions;
allAtOnce = !!SUBJECTS_META[subjectKey].allAtOnce;
ENGLISH_SECTIONS = (subjectKey === 'english' && data.sections) ? data.sections : [];
ENGLISH_QMETA    = (subjectKey === 'english' && data.meta)    ? data.meta    : [];
isShuffled = $("sq").checked && $("sa").checked;
order = Q.map((_, i) => i);
if ($("sq").checked && !allAtOnce) shuffle(order);
opt = Q.map(q => {
if (q[2] === "match") { /* nối cột: xáo thứ tự cột B */
const r = q[3].right.map((_, i) => i);
if ($("sa").checked) shuffle(r);
return r;
}
if (typeof q[2] === "string") return [];
const o = q[1].map((_, i) => i);
if ($("sa").checked) shuffle(o);
return o;
});
ans = Q.map(() => []);
picks = Q.map(q => q[2] === "match" ? q[1].map(() => -1) : null);
matchSel = null;
cur = 0;
t0 = Date.now();
autoSubmitTriggered = false;
let modeLabel = "";
if (currentMode === 'manual') modeLabel = " (Ghi)";
else if (currentMode === 'memory') modeLabel = " (Ghi nhớ)";
$("who").textContent = session.name + (session.cls ? " – " + session.cls : "") + " · " + SUBJECTS_META[subjectKey].icon + " " + SUBJECTS_META[subjectKey].label + (exam ? " · " + exam.id : "") + modeLabel;
clearInterval(tick);
tick = setInterval(() => { $("tm").textContent = fmtMs(Date.now() - t0); }, 30);
show("quiz");
restMod.track(exam ? exam.id : subjectKey);
setDoing(exam ? exam.id : subjectKey);
if (allAtOnce) drawAll(); else draw();
} catch (e) {
console.error("startQuiz error:", e);
showToast("Không tải được câu hỏi: " + e.message, true);
} finally {
ovOff();
_loadingQuiz = false;
}
}

function draw() {
const qi = order[cur], q = Q[qi], multi = q[2].length > 1;
let h = "";
const headerNext = $("headerNext");
if ((currentSubject === 'lichsu' || currentSubject === 'gdcd' || currentSubject === 'gddp' || currentSubject === 'tinhoc' || currentSubject === 'congnghe') && cur < Q.length - 1) {
headerNext.style.display = "block";
headerNext.onclick = () => { cur++; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
} else {
headerNext.style.display = "none";
}

if (q[2] === "match") { drawMatch(qi); return; }

if (currentMode === 'memory') {
h += '<span class="tag">Câu ' + (cur+1) + '/' + Q.length + ' · 🧠 Ghi nhớ</span>';
h += '<div style="background:linear-gradient(135deg, #f59e0b, #ef4444); color:#fff; padding:10px 14px; border-radius:10px; margin-bottom:14px; font-size:0.88rem; font-weight:700; text-align:center;">🔒 CHẾ ĐỘ GHI NHỚ — KHÔNG hiển thị đáp án A/B/C/D</div>';
h += '<div class="q">' + q[0] + '</div>';
h += '<div style="background:var(--acs); color:var(--ac); padding:10px 14px; border-radius:10px; margin-bottom:14px; font-size:0.88rem; font-weight:600; border-left:4px solid var(--ac);">👉 Hãy <b>tự nhớ</b> và gõ <b>nguyên văn nội dung đáp án đúng</b> vào ô bên dưới.<br>⚠️ <b>Nghiêm cấm Copy/Paste!</b></div>';
h += '<textarea id="mem-input" class="txt-input" style="min-height:120px;font-weight:600;font-size:1.05rem;margin-bottom:12px" placeholder="Gõ nguyên văn đáp án bạn nhớ..."></textarea>';
h += '<div class="row"><button class="g" id="pv"' + (cur ? '' : ' disabled') + '>← Trước</button><button class="p" id="nx"' + (cur < Q.length-1 ? '' : ' disabled') + '>Sau →</button></div>';
$("qc").innerHTML = h;
const inp = $("mem-input");
inp.value = ans[qi][0] || "";
inp.oninput = () => { ans[qi] = inp.value.trim() ? [inp.value] : []; updateNavAndCount(); checkAutoSubmit(); };
inp.onpaste = (e) => { e.preventDefault(); showToast("⚠️ Không được phép dán (Paste)!", true); };
inp.oncontextmenu = (e) => { e.preventDefault(); showToast("⚠️ Không được phép chuột phải!", true); };
inp.ondrop = (e) => { e.preventDefault(); showToast("⚠️ Không được phép kéo thả!", true); };
inp.ondragover = (e) => { e.preventDefault(); };
inp.addEventListener('keydown', (e) => {
if ((e.ctrlKey || e.metaKey) && ['v','V','c','C','x','X'].includes(e.key)) {
e.preventDefault(); showToast("⚠️ Không được phép sao chép/dán!", true);
}
});
$("pv").onclick = () => { cur--; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
$("nx").onclick = () => { cur++; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
updateNavAndCount();
return;
}

if (currentMode === 'manual') {
h += '<span class="tag">Câu ' + (cur+1) + '/' + Q.length + ' · ✍️ Ghi thủ công</span><div class="q">' + q[0] + '</div>';
h += '<div style="margin-bottom:12px; font-size:0.95rem;">';
q[1].forEach((txt, k) => {
h += '<div style="margin:4px 0; padding:8px 12px; background:rgba(255,255,255,0.4); border-radius:8px; border:1px solid var(--ln);"><b>' + L[k] + '.</b> ' + txt + '</div>';
});
h += '</div>';
h += '<div style="background:var(--acs); color:var(--ac); padding:8px 12px; border-radius:8px; margin-bottom:12px; font-size:0.85rem; font-weight:600;">👉 Hãy gõ <b>nguyên văn nội dung</b> của đáp án đúng. <br>⚠️ <b>Nghiêm cấm Copy/Paste!</b></div>';
h += '<input type="text" id="man-input" class="txt-input" style="margin-bottom:12px;font-weight:600;font-size:1.1rem" placeholder="Nhập nguyên văn nội dung đáp án..." value="' + esc(ans[qi][0] || "") + '">';
h += '<div class="row"><button class="g" id="pv"' + (cur ? '' : ' disabled') + '>← Trước</button><button class="p" id="nx"' + (cur < Q.length-1 ? '' : ' disabled') + '>Sau →</button></div>';
$("qc").innerHTML = h;
const inp = $("man-input");
inp.oninput = () => { ans[qi] = inp.value.trim() ? [inp.value.trim()] : []; updateNavAndCount(); checkAutoSubmit(); };
inp.onpaste = (e) => { e.preventDefault(); showToast("⚠️ Không được phép dán!", true); };
inp.oncontextmenu = (e) => { e.preventDefault(); showToast("⚠️ Không được phép chuột phải!", true); };
inp.ondrop = (e) => { e.preventDefault(); showToast("⚠️ Không được phép kéo thả!", true); };
inp.ondragover = (e) => { e.preventDefault(); };
inp.addEventListener('keydown', (e) => {
if ((e.ctrlKey || e.metaKey) && ['v','V','c','C','x','X'].includes(e.key)) {
e.preventDefault(); showToast("⚠️ Không được phép sao chép/dán!", true);
}
});
$("pv").onclick = () => { cur--; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
$("nx").onclick = () => { cur++; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
updateNavAndCount();
return;
}

h += '<span class="tag">Câu ' + (cur+1) + '/' + Q.length + (multi ? ' · Chọn tất cả đáp án đúng' : '') + '</span><div class="q">' + q[0] + '</div>';
opt[qi].forEach((oi, k) => {
const s = ans[qi].indexOf(oi) > -1;
h += '<label class="opt' + (s ? ' sel' : '') + '"><input type="' + (multi ? 'checkbox' : 'radio') + '" name="o" data-v="' + oi + '"' + (s ? ' checked' : '') + '><b>' + L[k] + '</b><span>' + q[1][oi] + '</span></label>';
});
h += '<div class="row"><button class="g" id="pv"' + (cur ? '' : ' disabled') + '>← Trước</button><button class="p" id="nx"' + (cur < Q.length-1 ? '' : ' disabled') + '>Sau →</button></div>';
$("qc").innerHTML = h;
$("qc").querySelectorAll("input").forEach(el => {
el.onchange = function(e) {
if (!e.isTrusted) {
showToast("️ Phát hiện công cụ tự động chọn! Thao tác bị bỏ qua.", true);
recordViolation(session.name, session.username);
return;
}
const v = +el.dataset.v, a = ans[qi];
if (multi) { const p = a.indexOf(v); p > -1 ? a.splice(p,1) : a.push(v); }
else ans[qi] = [v];
draw();
checkAutoSubmit(multi ? undefined : qi);
};
});
$("pv").onclick = () => { cur--; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
$("nx").onclick = () => { cur++; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
updateNavAndCount();
}
