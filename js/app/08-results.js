/* js/app/08-results.js — phần 8/9 của trang chủ (Trang kết quả).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
async function showResults() {
clearInterval(tick);
const ms = Date.now() - t0;
let pts = 0, full = 0, h = "";
order.forEach((qi, i) => {
const q = Q[qi];
const isText = (typeof q[2] === "string");
if (currentSubject === "english" && ENGLISH_QMETA[qi] && ENGLISH_QMETA[qi].qIdx === 0) {
const block = ENGLISH_SECTIONS[ENGLISH_QMETA[qi].blockIdx];
if (block.title) h += '<div class="sec-title">' + block.title + '</div>';
if (block.passage) h += '<div class="passage">' + block.passage + '</div>';
}
if (q[2] === "match") {
const m = matchReview(qi, i + 1);
pts += m.score;
if (m.ok) full++;
h += m.html;
} else if (isText) {
const userAns = (ans[qi][0] || "").trim();
let ok = false, modelAns = "";
if (q[2] === "keys") { modelAns = q[3] || ""; ok = checkTextAnswer(userAns, null, q[1]); }
else { modelAns = q[1][0]; ok = checkTextAnswer(userAns, q[1]); }
pts += ok ? 1 : 0;
full += ok ? 1 : 0;
const status = ok ? 'Đúng' : (!userAns ? 'Chưa làm' : 'Chưa đúng');
h += '<div class="card rv ' + (ok ? 'ok' : 'bad') + '">'
+ '<span class="res" style="color:var(--' + (ok ? 'ok' : 'bad') + ');font-weight:700">Câu ' + (i+1) + ' · ' + status + '</span>'
+ '<div class="q">' + q[0] + '</div>'
+ '<div class="ans-box ' + (ok ? 'ok' : 'bad') + '">'
+ '<span class="lbl">Đáp án của bạn:</span>' + (userAns ? esc(userAns) : '<em class="mut">(chưa làm)</em>')
+ '<span class="lbl" style="margin-top:12px">Đáp án đúng:</span><span class="correct-ans">' + esc(modelAns) + '</span>'
+ '</div></div>';
} else if (currentMode === 'memory' || currentMode === 'manual') {
const userAns = (ans[qi][0] || "").trim();
const cIdx = q[2][0];
const correctLetter = L[cIdx], correctText = q[1][cIdx];
const ok = checkTextAnswer(userAns, [correctText]);
pts += ok ? 1 : 0;
full += ok ? 1 : 0;
const status = ok ? 'Đúng' : (!userAns ? 'Chưa làm' : 'Chưa đúng');
h += '<div class="card rv ' + (ok ? 'ok' : 'bad') + '">'
+ '<span class="res" style="color:var(--' + (ok ? 'ok' : 'bad') + ');font-weight:700">Câu ' + (i+1) + ' · ' + status + '</span>'
+ '<div class="q">' + q[0] + '</div>'
+ '<div class="ans-box ' + (ok ? 'ok' : 'bad') + '">'
+ '<span class="lbl">Đáp án của bạn:</span>' + (userAns ? esc(userAns) : '<em class="mut">(chưa làm)</em>')
+ '<span class="lbl" style="margin-top:12px">Đáp án đúng (' + correctLetter + '):</span><span class="correct-ans">' + esc(correctText) + '</span>'
+ '</div>' + bulbHtml(q, ok) + '</div>';
} else {
const c = q[2], a = ans[qi];
const r = a.filter(x => c.indexOf(x) > -1).length;
const w = a.length - r;
const p = c.length > 1 ? Math.max(0, (r - w) / c.length) : ((a.length === 1 && r === 1) ? 1 : 0);
const ok = (r === c.length && w === 0);
pts += p;
if (ok) full++;
let status = ok ? 'Đúng' : (!a.length ? 'Chưa làm' : (c.length > 1 ? 'Chưa đúng (một phần)' : 'Chưa đúng'));
h += '<div class="card rv ' + (ok ? 'ok' : 'bad') + '">'
+ '<span class="res" style="color:var(--' + (ok ? 'ok' : 'bad') + ');font-weight:700">Câu ' + (i+1) + ' · ' + status + '</span>'
+ '<div class="q">' + q[0] + '</div>';
opt[qi].forEach((oi, k) => {
const isC = c.indexOf(oi) > -1, isA = a.indexOf(oi) > -1;
const cl = isC ? 'ok' : (isA ? 'bad' : '');
const icon = isC && isA ? '✓' : (isC && !isA ? '✓' : (!isC && isA ? '✗' : L[k]));
const note = isC && isA ? ' <em class="mut">(bạn chọn – đúng)</em>' : (isC && !isA ? ' <em class="mut" style="color:var(--ok)">(đúng – chưa chọn)</em>' : (!isC && isA ? ' <em class="mut">(bạn chọn – sai)</em>' : ''));
h += '<div class="opt rev ' + cl + '"><b>' + icon + '</b><span>' + L[k] + '. ' + q[1][oi] + note + '</span></div>';
});
h += bulbHtml(q, ok);
h += '</div>';
}
});

const sc = Math.round(pts / Q.length * 1000) / 100;

if (sc >= 10 && ms < SUSPICIOUS_TIME_MS && !isAdminSession()) {
// Chỉ ghi nhận để admin xem xét — KHÔNG tự ban, bài vẫn được nộp bình thường.
recordViolation(session.name, session.username);
}

// 🪙 NHẬN LDM TRƯỚC — Mọi người (kể cả admin) đều được nhận
try {
  const subjName = currentSubject === "english" ? "Tiếng Anh" : currentSubject === "diali" ? "Địa lí" : currentSubject === "gdcd" ? "GDCD" : currentSubject === "tinhoc" ? "Tin học" : currentSubject === "congnghe" ? "Công nghệ" : "trắc nghiệm";
  await awardQuizCoins(session.username, sc, { name: session.name, subject: subjName });
} catch(e) { console.warn("[reward]", e); }

// 🎁 Mời bạn bè: làm xong đề đầu tiên → máy chủ trả +200 (người được mời) / +300 (người mời). Gọi lặp lại vô hại (chỉ trả 1 lần).
try {
  const _ik = "ldm_inv_done_" + String(session.username || "").toLowerCase();
  if (localStorage.getItem(_ik) !== "1") {
    import("/js/api.js").then(async (m) => {
      if (!m.hasToken()) return;
      const r = await m.api("invite", { action: "claim" });
      if (!r.ok) return;
      if (r.none || r.done) { try { localStorage.setItem(_ik, "1"); } catch (e) {} }
      if (r.invitee > 0) showToast("🎁 Cảm ơn lời mời của bạn bè! +" + r.invitee + " LDM");
    }).catch(() => {});
  }
} catch(e) { console.warn("[invite]", e); }

$("sc").textContent = fmtScore(sc);
window.__lastRes = { id: currentExam ? currentExam.id : null, s: Number(String(fmtScore(sc)).replace(",", ".")) || 0, ms };
try { if (currentSubject === "english" && currentExam && window.__lastRes && window.__lastRes.id) localStorage.setItem("ldm_lastres", JSON.stringify({ id: window.__lastRes.id, s: window.__lastRes.s, ms: window.__lastRes.ms, at: Date.now() })); } catch (e) {}
$("shareRes").classList.toggle("hide", !(currentSubject === "english" && currentExam));
$("challengeRes").classList.toggle("hide", !(currentSubject === "english" && currentExam));
submitPendingChallenge();
$("rc").textContent = full + "/" + Q.length;
$("rw").textContent = (Q.length - full) + "";
$("rt").textContent = fmtMs(ms);

let modeLabel = "";
if (currentMode === 'manual') modeLabel = " (Ghi)";
else if (currentMode === 'memory') modeLabel = " (Ghi nhớ)";
$("rwho").textContent = session.name + (session.cls ? " – Lớp " + session.cls : "") + " · " + SUBJECTS_META[currentSubject].icon + " " + SUBJECTS_META[currentSubject].label + (currentExam ? " · " + currentExam.id : "") + modeLabel;

if (currentSubject === 'english') {
const keyParts = [];
order.forEach((qi, i) => {
const q = Q[qi];
if (typeof q[2] !== "string") {
const dIdx = opt[qi].indexOf(q[2][0]);
keyParts.push(`${i+1}. ${"ABCD"[dIdx]}`);
}
});
const grouped = [];
for (let i = 0; i < keyParts.length; i += 5) grouped.push(keyParts.slice(i, i + 5).join(", "));
h = `<div class="card" style="margin-bottom:16px; font-family:monospace; font-size:1.05rem; text-align:center; line-height:1.8; background:var(--acs); border-color:var(--ac);">
<div style="margin-top:12px; color:var(--ac); font-weight:800;">📝 Đáp án tham khảo:<br>${grouped.join("<br>")}</div>
</div>` + h;
}

$("rv").innerHTML = h;

const resultCard = $("resultCard"), lowScoreMsg = $("lowScoreMsg");
resultCard.classList.remove("punch-low-score");
lowScoreMsg.innerHTML = "";
if (sc < 5) {
setTimeout(() => resultCard.classList.add("punch-low-score"), 300);
const msgs = ["⚠️ Đây là điểm của bạn","⚠️ Cần cố gắng hơn!","⚠️ Đừng nản lòng!"];
lowScoreMsg.innerHTML = '<div class="low-score-badge">' + msgs[Math.floor(Math.random() * msgs.length)] + '</div>';
}

const sponsorBlock = `
<div class="card" style="text-align:center; margin-top:24px; border: 2px dashed var(--ac); background: var(--acs);">
<div style="font-size:0.9rem; color:var(--mut); margin-bottom:4px;">Cảm ơn mọi người đã sử dụng web luyendemaster</div>
<div style="font-size:1.8rem; font-weight:900; color:var(--ac); letter-spacing:2px; margin-bottom:16px;">Please Donate</div>
<button class="p" id="closeResultBtn" style="width:100%; max-width:300px;">Đóng</button>
</div>`;
$("rv").innerHTML += sponsorBlock;
$("closeResultBtn").onclick = function() { show("app"); switchTab("practice"); restMod.safePoint(); };

show("result");
restMod.track(null); setDoing(null);
setTimeout(() => restMod.safePoint(), 1500);

let finalSubject = currentSubject;
if (currentSubject === 'diali') {
if (currentMode === 'manual') finalSubject = 'diali_manual';
else if (currentMode === 'memory') finalSubject = 'diali_memory';
else finalSubject = 'diali_choice';
} else if (currentSubject === 'english' && currentExam) {
finalSubject = currentExam.subject;
}
wirePills("lbPillsResult", "lbResult", finalSubject);
saveAndRefresh({ subject: finalSubject, username: session.username, name: session.name, cls: session.cls, score: sc, correct: full, total: Q.length, duration: ms, isShuffled });

if (sc < TRIAN_LOW_SCORE_THRESHOLD && !isAdminSession() && !trianAutoTriggered) {
  trianAutoTriggered = true;
  setTimeout(() => {
    if ($("result").classList.contains("hide")) return;
    if (!$("shake-overlay").classList.contains("hide")) return;
    if (document.getElementById("topFx")) return;
    if (Date.now() - lastTrianOpen < 5000) return;
    lastTrianOpen = Date.now();
    openShakeVideo();
  }, TRIAN_LOW_SCORE_DELAY_MS);
}
}

async function saveAndRefresh(res) {
if (!db) { $("lbResult").innerHTML = '<div class="mut">Chưa kết nối được máy chủ, kết quả chưa được lưu.</div>'; return; }
if (PROFANITY_ON && checkProfanity(res.name)) { ovOff(); showToast("Tên chứa từ không phù hợp nên kết quả không được lưu.", true); return; }
try {
ovOn("Đang lưu kết quả…");
const r = push(ref(db, "results"));
await set(r, {
type: "quiz_result", time: serverTimestamp(), subject: res.subject,
username: res.username, name: res.name, cls: res.cls || "",
score: res.score, correct: res.correct, total: res.total, duration: res.duration,
isShuffled: res.isShuffled || false
});
ovOff();
} catch (e) {
ovOff();
$("lbResult").innerHTML = '<div class="mut">Không lưu được kết quả: ' + esc(e.message) + '</div>';
return;
}

if (window.__lbCache) delete window.__lbCache.results;
const list = await renderLeaderboard("lbResult", res.subject);
celebrateIfTop(list, res);
}

/* 🏆 Lượt vừa nộp đưa mình vào Top 3 (chỉ tính khi bật xáo trộn, điểm ≥ 5) → màn ăn mừng */
async function celebrateIfTop(list, res) {
  if (!list || !res.isShuffled || res.score < 5) return;
  const me = String(res.username || "").toLowerCase();
  const i = list.findIndex(v => String(v.username || "").toLowerCase() === me);
  if (i < 0 || i > 2 || !list[i].isShuffled || list[i].score !== res.score || list[i].duration !== res.duration) return;
  try {
    const { celebrateTop } = await import("/js/topfx.js");
    celebrateTop({ rank: i + 1, name: res.name, score: fmtScore(res.score), time: fmtMs(res.duration), stillHere: () => !$("result").classList.contains("hide") });
  } catch (e) { console.warn("[topfx]", e); }
}

$("again").onclick = () => startQuiz(currentSubject, currentMode, currentExam ? currentExam.id : null);
$("home").onclick = () => { show("app"); switchTab("practice"); restMod.safePoint(); };
