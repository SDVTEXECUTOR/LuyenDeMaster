/* js/app/03-featurelock.js — phần 3/9 của trang chủ (Khoá môn / mã đề / tính năng (featurelock)).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
/* ══════════ 🔒 KHOÁ MÔN / MÃ ĐỀ / TÍNH NĂNG (featurelock.js) ══════════ */
let LOCKS = flMod.cachedLocks() || {};
let curTab = "practice";
const fl = (kind, key) => flMod.resolveLock(LOCKS, kind, key);
const SUBJ_OPEN = {
  english: { desc: "Nhiều mã đề · Cuối kì I · Giữa kì II · Cuối kì II", btn: "Chọn mã đề" },
  toan:    { desc: 'Mua một lần, làm bài và xem đề gốc<b id="mathCardPrice" class="hide">75</b>', btn: "📐 Làm bài" },
  khtn:    { desc: "Đề Khoa học tự nhiên 9", btn: "🧪 Vào làm bài" }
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
  tickCountdowns();
}
function tickCountdowns() {
  let expired = false;
  document.querySelectorAll("[data-cd]").forEach(el => {
    const left = Number(el.dataset.cd) - Date.now();
    if (left <= 0) expired = true; else el.textContent = flMod.fmtCountdown(left);
  });
  if (expired) applyAllLocks();
}
setInterval(tickCountdowns, 1000);

const TAB_FEATURE = { leaderboard: "leaderboard", community: "community", gameplay: "gameplay" };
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
  const map = { leaderboard: "leaderboard", community: "community", gameplay: "gameplay", noel: "gameplay", shop: "shop", rich: "rich", download: "download", codes: "codes", messenger: "messenger" };
  document.querySelectorAll("#drawer .dr-item[data-go], #bottomBar .bb-item[data-go]").forEach(b => {
    const f = map[b.dataset.go]; b.classList.toggle("flk-lk", !!f && !adm && fl("feature", f).state !== "open");
  });
  [["tabBtnLeaderboard", "leaderboard"], ["tabBtnCommunity", "community"], ["tabBtnGameplay", "gameplay"], ["tabBtnRich", "rich"], ["tabBtnDownload", "download"], ["tabBtnCode", "codes"], ["tabBtnMessenger", "messenger"]].forEach(([id, f]) => {
    const b = $(id); if (b) b.classList.toggle("flk-lk", !adm && fl("feature", f).state !== "open");
  });
}
function applyAllLocks() {
  applySubjectCards(); markNavLocks(); applyTabLock(curTab);
  if (!$("tab-english").classList.contains("hide")) renderEnglishMenu();
}
let _flSub = false;
function startLocks() { if (_flSub) return; _flSub = true; applyAllLocks(); flMod.subscribe(d => { LOCKS = d || {}; applyAllLocks(); }); }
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
