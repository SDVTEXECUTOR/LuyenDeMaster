/* js/app/03-featurelock.js — phần 3/9 của trang chủ (Khoá môn / mã đề / tính năng (featurelock)).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
/* ══════════ 🔒 KHOÁ MÔN / MÃ ĐỀ / TÍNH NĂNG (featurelock.js) ══════════ */
let LOCKS = flMod.cachedLocks() || {};
let curTab = "practice";
const fl = (kind, key) => flMod.resolveLock(LOCKS, kind, key);

/* ══════════ 🎬 CUTSCENE MỞ KHOÁ MÔN (js/unlock-cutscene.js) ══════════
   - Còn ≤ 30s tới giờ mở: hiện màn hình đếm ngược 30s → búa giáng xuống đập khoá → "chiếu" tới thẻ môn đó.
   - Admin mở tay lúc học sinh đang xem: diễn thẳng cảnh đập khoá (không đếm ngược).
   - Không chạy khi đang làm bài, tab bị ẩn, hoặc là admin. Bấm "Bỏ qua" thì môn vẫn tự mở đúng giờ, không diễn lại. */
let _csInst = null, _flLive = false;
const _csSkipped = {}, _prevEff = {}, _prevUntil = {}, _csPending = [];
(function () { const st = document.createElement("style"); st.textContent = "@keyframes flkRev{0%{box-shadow:0 0 0 0 rgba(96,165,250,.85)}70%{box-shadow:0 0 0 24px rgba(96,165,250,0)}100%{box-shadow:0 0 0 0 rgba(96,165,250,0)}}.flk-reveal{animation:flkRev 1.2s ease-out 3;outline:2px solid #60a5fa;outline-offset:3px;border-radius:18px}"; document.head.appendChild(st); })();
/* Ai CHƯA xem cảnh mở khoá (đang offline / đang làm bài / tab ẩn lúc đó) thì lần vào sau bị bắt xem lại. Lưu theo tài khoản trên máy (localStorage), chỉ xét sự kiện trong 3 ngày gần đây. */
const CS_WINDOW = 3 * 864e5;
let _csDead = false;
function _seenKey() { try { const s = getSession(); return "ldm_cs_seen_" + ((s && s.username) || "_"); } catch (e) { return "ldm_cs_seen__"; } }
function seenGet() { try { return JSON.parse(localStorage.getItem(_seenKey()) || "{}") || {}; } catch (e) { return {}; } }
function seenAdd(id) { try { const m = seenGet(); m[id] = Date.now(); const ks = Object.keys(m).sort((a, b) => m[b] - m[a]).slice(0, 40), o = {}; ks.forEach(k => { o[k] = m[k]; }); localStorage.setItem(_seenKey(), JSON.stringify(o)); } catch (e) {} }
function unlockEvt(key) {
  const rec = LOCKS.subject && LOCKS.subject[key]; if (!rec) return null;
  const now = Date.now(); let t = 0;
  if (rec.state === "locked" || rec.state === "soon") { if (rec.until && now >= Number(rec.until)) t = Number(rec.until); }
  else t = Number(rec.at) || 0;
  return t && now - t < CS_WINDOW ? { id: key + "|" + t, t } : null;
}
function checkUnseenCs() {
  if (!_flLive || _csDead || csBusy()) return;
  const seen = seenGet(), list = [];
  flMod.SUBJECTS.forEach(m => {
    if (!m.content || fl("subject", m.key).state !== "open") return;
    const e = unlockEvt(m.key); if (!e || seen[e.id]) return;
    if (_csSkipped[e.id]) { seenAdd(e.id); return; }
    list.push({ k: m.key, t: e.t });
  });
  /* mỗi ĐỢT mở khoá chiếu riêng: chỉ lấy đợt cũ nhất chưa xem (các môn mở cách nhau < 60s coi là cùng đợt), đợt sau chiếu tiếp sau đó */
  if (list.length) { const t0 = Math.min(...list.map(x => x.t)); playSubjectCs(list.filter(x => x.t - t0 < 60000).map(x => x.k), 0, true); }
}
function csBusy() { const q = $("quiz"); return !!(_csInst || isAdminSession() || document.hidden || (q && !q.classList.contains("hide"))); }
function revealSubject(key) {
  try {
    if (curTab !== "practice" && curTab !== "english" && typeof switchTab === "function") switchTab("practice");
    const card = document.querySelector('[data-subj="' + key + '"]'); if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.add("flk-reveal"); setTimeout(() => card.classList.remove("flk-reveal"), 3800);
  } catch (e) {}
}
function playSubjectCs(keys, until, skipCountdown) {
  if (_csInst) { if (skipCountdown) _csInst.release(); return; }
  const metas = keys.map(k => flMod.SUBJECTS.find(x => x.key === k)).filter(Boolean);
  if (!metas.length) return;
  const name = metas.map(m => m.label).join(" · "), icon = metas.length === 1 ? metas[0].icon : "🔓";
  _csInst = { release() {}, stop() {}, pending: true };           // giữ chỗ trong lúc nạp module
  import("/js/unlock-cutscene.js").then(m => {
    _csInst = m.playUnlock({ kind: "subject", name, icon, until, skipCountdown, onDone: (why) => {
      _csInst = null;
      if (why === "skip") { keys.forEach(k => { _csSkipped[k + "|" + until] = 1; seenAdd(k + "|" + until); }); return; }
      keys.forEach(k => { const e = unlockEvt(k); if (e) seenAdd(e.id); });
      applyAllLocks(); revealSubject(keys[0]);
    } });
  }).catch(() => { _csInst = null; _csDead = true; });
}
function checkSubjectCs() {
  checkUnseenCs();
  if (csBusy()) return;
  const now = Date.now(); let due = [], t0 = 0;
  flMod.SUBJECTS.forEach(m => {
    if (!m.content) return;
    const r = fl("subject", m.key); if (r.state === "open" || !r.until) return;
    const left = r.until - now;
    if (left > 0 && left <= 30000 && !_csSkipped[m.key + "|" + r.until]) { due.push({ k: m.key, u: r.until }); if (!t0 || r.until < t0) t0 = r.until; }
  });
  due = due.filter(x => Math.abs(x.u - t0) < 1500);
  if (due.length) playSubjectCs(due.map(x => x.k), t0, false);
}
const SUBJ_OPEN = {
  english: { desc: "Nhiều mã đề · Cuối kì I · Giữa kì II · Cuối kì II", btn: "Chọn mã đề" },
  toan:    { desc: 'Mua một lần, làm bài và xem đề gốc<b id="mathCardPrice" class="hide">75</b>', btn: "📐 Làm bài" },
  khtn:    { desc: "Đề Khoa học tự nhiên 9", btn: "🧪 Vào làm bài" },
  congnghe: { desc: "Đề cương Cuối kì I · 29 câu trắc nghiệm", btn: "Làm bài" }
};
function lockMsgHtml(r, kind) {
  let h = "";
  if (r.reason) h += '<div class="flk-why"><b>Lý do:</b> ' + esc(r.reason) + '</div>';
  if (r.until) h += '<div class="mut" style="font-size:.85rem">' + (r.state === "soon" ? "Dự kiến mở: " : "Mở lại: ") + '<b>' + esc(new Date(r.until).toLocaleString("vi-VN")) + '</b> · còn <span class="flk-cd" data-cd="' + r.until + '">…</span></div>';
  return h;
}
function applySubjectCards() {
  const adm = isAdminSession();
  document.querySelectorAll("[data-subj]").forEach(card => {
    const key = card.dataset.subj, meta = flMod.SUBJECTS.find(x => x.key === key) || {};
    const desc = card.querySelector(".mut"), btn = card.querySelector("button"), h2 = card.querySelector("h2");
    if (!desc || !btn) return;
    if (card.dataset.d0 === undefined) { card.dataset.d0 = desc.innerHTML; card.dataset.b0 = btn.textContent; }
    const r = fl("subject", key);
    const hasContent = !!meta.content;
    let eff = r.state;
    if (eff === "open" && !hasContent) eff = "soon";
    const prevE = _prevEff[key], prevU = _prevUntil[key]; _prevEff[key] = eff; _prevUntil[key] = r.until;
    if (_flLive && prevE && prevE !== "open" && eff === "open" && hasContent && !_csSkipped[key + "|" + prevU]) _csPending.push(key);
    const old = card.querySelector(".subj-badge"); if (old) old.remove();
    if (eff === "open" || (adm && hasContent)) {
      const o = SUBJ_OPEN[key];
      desc.innerHTML = (o ? o.desc : card.dataset.d0);
      if (adm && eff !== "open") { const b = document.createElement("span"); b.className = "subj-badge badge-adm"; b.textContent = " 🛡 Admin vẫn vào được"; h2.appendChild(b); desc.innerHTML += lockMsgHtml(r); }
      if (key !== "toan") { btn.disabled = false; btn.className = "p"; btn.style.width = "100%"; btn.textContent = o ? o.btn : btn.textContent; }
      if (key === "khtn") btn.onclick = () => { location.href = "/khoahoctunhien9"; };
      if (key === "toan") refreshMathCard();
    } else {
      const locked = eff === "locked";
      const b = document.createElement("span"); b.className = "subj-badge " + (locked ? "badge-lock" : "badge-soon"); b.textContent = locked ? " 🔒 Tạm khoá" : " 🚧 Coming soon"; h2.appendChild(b);
      desc.innerHTML = (locked ? "Môn này đang tạm khoá." : (r.hasRecord || hasContent ? "Sắp có đề mới." : "Chưa có đề — sắp cập nhật.")) + lockMsgHtml(r);
      btn.disabled = true; btn.className = "g"; btn.style.width = "100%"; btn.textContent = locked ? "🔒 Tạm khoá" : "🚧 Coming soon"; btn.onclick = null;
      if (key === "toan") { const t = $("mathLockTag"); if (t) t.style.display = "none"; }
    }
  });
  if (_csPending.length) { const ks = _csPending.splice(0); if (!csBusy()) playSubjectCs(ks, 0, true); }
  tickCountdowns();
}
function tickCountdowns() {
  checkSubjectCs();
  let expired = false;
  document.querySelectorAll("[data-cd]").forEach(el => {
    const left = Number(el.dataset.cd) - Date.now();
    if (left <= 0) expired = true; else el.textContent = flMod.fmtCountdown(left);
  });
  if (expired) applyAllLocks();
}
setInterval(tickCountdowns, 1000);

const TAB_FEATURE = { leaderboard: "leaderboard", community: "community", gameplay: "gameplay", huongdi: "huongdi" };
const FEATURE_NAME = Object.fromEntries(flMod.FEATURES.map(f => [f.key, f]));
function applyTabLock(name) {
  const f = TAB_FEATURE[name]; if (!f) return;
  const el = $("tab-" + name); if (!el) return;
  let blk = el.querySelector(":scope > .flk-block");
  const r = fl("feature", f), on = r.state !== "open" && !isAdminSession();
  if (!on) { if (blk) blk.remove(); el.classList.remove("flk-on"); return; }
  if (!blk) { blk = document.createElement("div"); blk.className = "card flk-block"; el.prepend(blk); }
  const m = FEATURE_NAME[f];
  blk.innerHTML = '<div class="fi">' + (r.state === "soon" ? "🚧" : "🔒") + '</div><h2>' + esc(m.label) + ' — ' + (r.state === "soon" ? "Coming soon" : "Tạm khoá") + '</h2>' + lockMsgHtml(r);
  el.classList.add("flk-on");
  tickCountdowns();
}
/* Trang con (shop, đại gia, tải app, game…): chặn + hiện lý do trước khi chuyển trang */
function goFeature(key, url) {
  const r = fl("feature", key);
  if (r.state !== "open" && !isAdminSession()) {
    const m = FEATURE_NAME[key];
    flMod.showBlock({ name: m.label, icon: m.icon, state: r.state, reason: r.reason, until: r.until }, { preview: true });
    return;
  }
  location.href = url;
}
function markNavLocks() {
  const adm = isAdminSession();
  const map = { leaderboard: "leaderboard", community: "community", gameplay: "gameplay", noel: "gameplay", shop: "shop", rich: "rich", download: "download", codes: "codes", messenger: "messenger", invite: "invite" };
  document.querySelectorAll("#drawer .dr-item[data-go], #bottomBar .bb-item[data-go]").forEach(b => {
    const f = map[b.dataset.go]; b.classList.toggle("flk-lk", !!f && !adm && fl("feature", f).state !== "open");
  });
  [["tabBtnLeaderboard", "leaderboard"], ["tabBtnCommunity", "community"], ["tabBtnGameplay", "gameplay"], ["tabBtnRich", "rich"], ["tabBtnDownload", "download"], ["tabBtnCode", "codes"], ["tabBtnMessenger", "messenger"], ["tabBtnInvite", "invite"]].forEach(([id, f]) => {
    const b = $(id); if (b) b.classList.toggle("flk-lk", !adm && fl("feature", f).state !== "open");
  });
}
function applyAllLocks() {
  applySubjectCards(); markNavLocks(); applyTabLock(curTab);
  if (!$("tab-english").classList.contains("hide")) renderEnglishMenu();
}
let _flSub = false;
function startExamClose() {
  import("/js/examclose.js").then(m => m.startExamClose({ onClose() {
    const q = $("quiz");
    if (!isAdminSession() && q && !q.classList.contains("hide")) { $("mk").classList.remove("on"); finish(); }   // đang làm dở => tự nộp bài
    applyAllLocks();
  } })).catch(e => console.warn("[examclose]", e));
}
function startLocks() { if (_flSub) return; _flSub = true; startExamClose(); applyAllLocks(); flMod.subscribe(d => { LOCKS = d || {}; applyAllLocks(); _flLive = true; }); }
/* Chặn bắt đầu bài nếu môn / mã đề bị khoá. Trả về true nếu bị chặn. */
function lockedQuizBlock(subjectKey, examId) {
  if (isAdminSession()) return false;
  const sk = subjectKey === "english" ? "english" : subjectKey === "khtn" ? "khtn" : subjectKey;
  let r = fl("subject", sk), name = (flMod.SUBJECTS.find(x => x.key === sk) || {}).label || sk;
  if (r.state === "open" && examId) { r = fl("exam", examId); name = "Mã đề " + examId; }
  if (r.state === "open") return false;
  flMod.showBlock({ name, state: r.state, reason: r.reason, until: r.until }, { preview: true });
  return true;
}
