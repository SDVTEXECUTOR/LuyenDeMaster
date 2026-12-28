/* js/app/07-quiz-render.js — phần 7/9 của trang chủ (Làm bài: vẽ câu hỏi, chấm, nút bóng đèn).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
function drawAll() {
let h = '<div class="exam-hint"> Đề thi hiển thị đầy đủ — hãy cuộn xuống để làm tất cả ' + Q.length + ' câu hỏi</div>';
ENGLISH_SECTIONS.forEach((block) => {
if (block.title) h += '<div class="sec-title">' + block.title + '</div>';
if (block.passage) h += '<div class="passage">' + block.passage + '</div>';
block.questions.forEach((q, qi) => {
const flatIdx = block.startIdx + qi;
h += renderQItem(flatIdx, q);
});
});
$("qc").innerHTML = h;
attachAllHandlers();
updateNavAndCount();
}

function renderQItem(flatIdx, q) {
const isText = (typeof q[2] === "string");
let h = '<div class="q-item" id="q-' + flatIdx + '">';
h += '<span class="tag">Câu ' + (flatIdx + 1) + '/' + Q.length + (isText ? ' · Viết câu trả lời' : '') + '</span>';
h += '<div class="q">' + q[0] + '</div>';
if (isText) {
if (currentSubject === "english") {
const meta = ENGLISH_QMETA[flatIdx];
if (meta) {
const block = ENGLISH_SECTIONS[meta.blockIdx];
if (block.passage) {
h += '<div class="passage" style="font-size:0.85rem; margin-bottom:12px; max-height:150px; overflow-y:auto; user-select:text;">' + block.passage + '</div>';
}
}
}
h += '<textarea id="txt-' + flatIdx + '" class="txt-input" placeholder="Nhập đáp án..."></textarea>';
h += '<div class="mut" style="font-size:0.8rem;margin-top:6px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">';
h += '<span>Không phân biệt chữ hoa/thường. (Chống gian lận: Không Copy/Paste)</span>';
h += '<button type="button" class="g sm" style="padding:4px 10px;font-size:0.8rem;border-color:var(--ac);color:var(--ac)" onclick="window.fillSelectedText(' + flatIdx + ', event)">📥 Điền đoạn bôi đen</button>';
h += '</div>';
} else {
const multi = q[2].length > 1;
opt[flatIdx].forEach((oi, k) => {
const s = ans[flatIdx].indexOf(oi) > -1;
h += '<label class="opt' + (s ? ' sel' : '') + '"><input type="' + (multi ? 'checkbox' : 'radio') + '" name="q-' + flatIdx + '" data-v="' + oi + '"' + (s ? ' checked' : '') + '><b>' + L[k] + '</b><span>' + q[1][oi] + '</span></label>';
});
}
h += '</div>';
return h;
}

window.fillSelectedText = function(flatIdx, event) {
if (!event || !event.isTrusted) {
showToast("⚠️ Hành động không hợp lệ (Auto-fill)! Thao tác bị bỏ qua.", true);
recordViolation(session.name, session.username);
return;
}
const sel = window.getSelection().toString().trim();
if (!sel) { showToast("️ Vui lòng bôi đen đoạn văn bản ở trên trước!", true); return; }
const cleanText = sel.replace(/\s+/g, ' ');
const ta = document.getElementById("txt-" + flatIdx);
if (ta) { ta.value = cleanText; ta.dispatchEvent(new Event('input', { isTrusted: true })); showToast("✅ Đã điền đáp án!"); }
};

function attachAllHandlers() {
Q.forEach((q, flatIdx) => {
const isText = (typeof q[2] === "string");
if (isText) {
const ta = $("txt-" + flatIdx);
if (!ta) return;
ta.value = ans[flatIdx][0] || "";
ta.oninput = () => { const v = ta.value.trim(); ans[flatIdx] = v ? [ta.value] : []; updateNavAndCount(); checkAutoSubmit(); };
ta.onpaste = (e) => { e.preventDefault(); showToast("⚠️ Không được phép dán!", true); };
ta.oncontextmenu = (e) => { e.preventDefault(); showToast("⚠️ Không được phép chuột phải!", true); };
ta.ondrop = (e) => { e.preventDefault(); showToast("⚠️ Không được phép kéo thả!", true); };
ta.ondragover = (e) => { e.preventDefault(); };
ta.addEventListener('keydown', (e) => {
if ((e.ctrlKey || e.metaKey) && ['v','V','c','C','x','X'].includes(e.key)) {
e.preventDefault(); showToast("⚠️ Không được phép sao chép/dán!", true);
}
});
} else {
const container = $("q-" + flatIdx);
if (!container) return;
container.querySelectorAll("input").forEach(el => {
el.onchange = function(e) {
if (!e.isTrusted) { showToast("⚠️ Phát hiện công cụ tự động chọn!", true); recordViolation(session.name, session.username); return; }
const v = +el.dataset.v;
const multi = q[2].length > 1;
if (multi) {
const p = ans[flatIdx].indexOf(v);
p > -1 ? ans[flatIdx].splice(p,1) : ans[flatIdx].push(v);
el.closest(".opt").classList.toggle("sel", el.checked);
} else {
ans[flatIdx] = [v];
container.querySelectorAll(".opt").forEach(o => o.classList.remove("sel"));
el.closest(".opt").classList.add("sel");
}
updateNavAndCount();
checkAutoSubmit(multi ? undefined : flatIdx);
};
});
}
});
}

/* 🔗 NỐI HAI CỘT (không vẽ dây cho đỡ rối): mỗi ý cột A có một ô trống, chạm đáp án cột B để điền vào ô đang chọn.
   picks[qi][i] = chỉ số gốc ở cột B đã nối với ý i cột A (-1 = chưa nối).
   ans[qi] chỉ có giá trị khi nối ĐỦ, để thanh tiến độ / tự nộp bài tính đúng. */
let picks = [], matchSel = null; /* matchSel = ô cột A đang chọn */
const MATCH_LETTERS = "ABCDEFGH";

function drawMatch(qi) {
const q = Q[qi], right = q[3].right, p = picks[qi];
if (matchSel === null) { const first = p.indexOf(-1); matchSel = first > -1 ? first : null; }
const letter = (b) => MATCH_LETTERS[opt[qi].indexOf(b)];
let h = '<span class="tag">Câu ' + (cur+1) + '/' + Q.length + ' · 🔗 Nối cột</span><div class="q">' + q[0] + '</div>';
h += '<div class="mut mt-help">Chạm đáp án bên dưới để điền vào ô đang sáng. Muốn sửa thì chạm vào ô đó.</div>';
h += q[1].map((t, i) => '<button type="button" class="mt-row' + (matchSel === i ? ' pick' : '') + '" data-a="' + i + '">'
+ '<span class="mt-q"><b>' + (i + 1) + '</b><span>' + t + '</span></span>'
+ (p[i] > -1 ? '<span class="mt-slot full"><b>' + letter(p[i]) + '</b><span>' + right[p[i]] + '</span></span>'
: '<span class="mt-slot">' + (matchSel === i ? 'Chọn đáp án…' : 'Chưa nối') + '</span>')
+ '</button>').join("");
h += '<div class="mt-bank">' + opt[qi].map((oi, k) => {
const at = p.indexOf(oi);
return '<button type="button" class="mt-chip' + (at > -1 ? ' used' : '') + '" data-b="' + oi + '"><b>' + MATCH_LETTERS[k] + '</b><span>' + right[oi] + '</span>' + (at > -1 ? '<small>ô ' + (at + 1) + '</small>' : '') + '</button>';
}).join("") + '</div>';
h += '<div class="mt-bar"><span class="mut">Đã nối ' + p.filter(x => x > -1).length + '/' + p.length + '</span><button type="button" class="g sm" id="mtReset">↺ Làm lại câu này</button></div>';
h += '<div class="row"><button class="g" id="pv"' + (cur ? '' : ' disabled') + '>← Trước</button><button class="p" id="nx"' + (cur < Q.length-1 ? '' : ' disabled') + '>Sau →</button></div>';
$("qc").innerHTML = h;

const save = () => {
ans[qi] = p.every(x => x > -1) ? p.slice() : [];
drawMatch(qi);
updateNavAndCount();
checkAutoSubmit(ans[qi].length ? qi : undefined);
};
const trusted = (e) => {
if (e.isTrusted) return true;
showToast("⚠️ Phát hiện công cụ tự động chọn!", true); recordViolation(session.name, session.username);
return false;
};
$("qc").querySelectorAll(".mt-row").forEach(el => {
el.onclick = (e) => {
if (!trusted(e)) return;
const a = +el.dataset.a;
p[a] = -1; matchSel = a; save();
};
});
$("qc").querySelectorAll(".mt-chip").forEach(el => {
el.onclick = (e) => {
if (!trusted(e) || matchSel === null) { if (e.isTrusted) showToast("Chạm vào ô muốn đổi trước nhé."); return; }
const b = +el.dataset.b, old = p.indexOf(b);
if (old > -1) p[old] = -1; /* mỗi ý cột B chỉ dùng một lần */
p[matchSel] = b;
matchSel = null; /* tự nhảy sang ô trống tiếp theo */
save();
};
});
$("mtReset").onclick = () => { p.fill(-1); matchSel = null; save(); };
$("pv").onclick = () => { matchSel = null; cur--; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
$("nx").onclick = () => { matchSel = null; cur++; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
updateNavAndCount();
}

/* Kết quả câu nối: mỗi cặp đúng được tính một phần điểm */
function matchReview(qi, num) {
const q = Q[qi], p = picks[qi], right = q[3].right, key = q[3].key;
const letter = (b) => MATCH_LETTERS[opt[qi].indexOf(b)];
const good = key.filter((b, a) => p[a] === b).length, ok = good === key.length;
const status = ok ? 'Đúng' : (p.every(x => x < 0) ? 'Chưa làm' : 'Đúng ' + good + '/' + key.length + ' cặp');
let h = '<div class="card rv ' + (ok ? 'ok' : 'bad') + '">'
+ '<span class="res" style="color:var(--' + (ok ? 'ok' : 'bad') + ');font-weight:700">Câu ' + num + ' · ' + status + '</span>'
+ '<div class="q">' + q[0] + '</div>';
q[1].forEach((t, a) => {
const right1 = p[a] === key[a];
h += '<div class="ans-box ' + (right1 ? 'ok' : 'bad') + '"><span class="lbl">' + (right1 ? '✓ ' : '✗ ') + (a + 1) + '. ' + t + '</span>'
+ 'Bạn nối: ' + (p[a] > -1 ? letter(p[a]) + '. ' + right[p[a]] : '<em class="mut">(chưa nối)</em>')
+ (right1 ? '' : '<br>Đáp án đúng: <span class="correct-ans">' + letter(key[a]) + '. ' + right[key[a]] + '</span>')
+ '</div>';
});
if (!ok && q[3].explain) h += '<button type="button" class="bulb-btn" data-bulb="1" aria-expanded="false"><span class="ic">💡</span><span class="tx">Giải thích</span></button>'
+ '<div class="exp-box hide"><span class="exp-h">💡 Vì sao câu này chưa đúng?</span>' + q[3].explain + '</div>';
return { html: h + '</div>', score: good / key.length, ok };
}

function updateNavAndCount() {
let done = 0, n = "";
order.forEach((x, i) => {
const d = ans[x].length > 0;
if (d) done++;
const isCur = !allAtOnce && i === cur;
n += '<button class="' + (d ? 'd' : '') + (isCur ? ' c' : '') + '" data-i="' + i + '">' + (i+1) + '</button>';
});
$("nv").innerHTML = n;
$("nv").querySelectorAll("button").forEach(b => {
b.onclick = function() {
if (allAtOnce) {
const target = $("q-" + (+b.dataset.i));
if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
} else {
cur = +b.dataset.i; draw(); window.scrollTo({ top: 0, behavior: 'smooth' });
}
};
});
$("pb").style.width = (done / Q.length * 100) + "%";
$("cnt").textContent = "Đã làm " + done + "/" + Q.length + " câu";
}

/* ⚡ AUTO SPEED: chọn xong thì tự sang câu chưa làm, làm đủ thì nộp luôn. Nhớ lựa chọn trên máy này. */
let speedTimer = null;
try { $("speedCheck").checked = localStorage.getItem("ldm_speed") === "1"; } catch (e) {}
$("speedCheck").onchange = () => {
if ($("speedCheck").checked && !confirm("⚠️ CẢNH BÁO: BẬT AUTO SPEED\n\n• Chọn đáp án xong là tự chuyển câu sau 0,1 giây.\n• Làm đủ câu là NỘP BÀI NGAY, không hỏi lại.\n• Bấm nhầm ở câu cuối sẽ không sửa được.\n\nBạn có chắc muốn bật?")) $("speedCheck").checked = false;
try { localStorage.setItem("ldm_speed", $("speedCheck").checked ? "1" : "0"); } catch (e) {} };

function speedStep(qi) {
clearTimeout(speedTimer);
const run = t0, at = cur;
speedTimer = setTimeout(() => {
/* bỏ qua nếu đã thoát / nộp / sang đề khác / tự bấm chuyển câu trong lúc chờ */
if (t0 !== run || $("quiz").classList.contains("hide") || $("mk").classList.contains("on") || (!allAtOnce && cur !== at)) return;
if (ans.every(a => a.length > 0)) { autoSubmitTriggered = true; finish(); return; }
const from = order.indexOf(qi);
const next = order.map((_, k) => (from + 1 + k) % order.length).find(i => !ans[order[i]].length);
if (next === undefined) return;
if (allAtOnce) { const el = $("q-" + order[next]); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }
else { matchSel = null; cur = next; draw(); window.scrollTo({ top: 0, behavior: "smooth" }); }
}, 100);
}

/* pickedQi: chỉ truyền khi vừa chọn xong một câu (không truyền với câu gõ chữ / câu nhiều đáp án) */
function checkAutoSubmit(pickedQi) {
if (pickedQi !== undefined && $("speedCheck").checked) { speedStep(pickedQi); return; }
const done = ans.filter(a => a.length > 0).length;
if (done === Q.length && !autoSubmitTriggered) {
autoSubmitTriggered = true;
showToast("🎉 Đã hoàn thành 100% câu hỏi!");
setTimeout(() => {
maskMode = "submit";
$("mkTitle").textContent = "🎯 Hoàn thành xuất sắc!";
$("mt").innerHTML = "Bạn đã làm đủ <b>" + Q.length + "</b> câu hỏi.<br>Hệ thống đã sẵn sàng nộp bài.";
$("yes").textContent = "Nộp bài ngay";
$("yes").style.background = "var(--ok)";
$("mk").classList.add("on");
}, 1200);
}
}

document.addEventListener("keydown", function(e) {
if (e.key !== "Enter") return;
if ($("quiz").classList.contains("hide")) return;
if (allAtOnce) return;
if ($("mk").classList.contains("on")) return;
if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT")) return;
e.preventDefault();
if (cur < Q.length - 1) { cur++; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});

$("sub").onclick = finish;
$("exitQuiz").onclick = function() {
maskMode = "exit";
$("mkTitle").textContent = "Thoát bài làm?";
$("mt").textContent = "Tiến trình làm bài hiện tại sẽ không được lưu. Bạn có chắc muốn thoát?";
$("yes").textContent = "Thoát";
$("yes").style.background = "var(--bad)";
$("no").textContent = "Hủy";
$("mk").classList.add("on");
};
$("no").onclick = () => $("mk").classList.remove("on");
$("yes").onclick = function() {
$("mk").classList.remove("on");
if (maskMode === "submit") showResults();
else if (maskMode === "exit") { clearInterval(tick); restMod.track(null); setDoing(null); show("app"); switchTab("practice"); setTimeout(() => restMod.safePoint(), 300); }
};

function finish() { clearInterval(tick); showResults(); }

/* 💡 Nút bóng đèn: giải thích vì sao câu sai (lấy từ phần tử thứ 4 của câu hỏi: q[3]) */
function bulbHtml(q, ok) {
  const ex = (!ok && Array.isArray(q[2]) && typeof q[3] === "string") ? q[3] : "";
  if (!ex) return "";
  return '<button type="button" class="bulb-btn" data-bulb="1" aria-expanded="false"><span class="ic">💡</span><span class="tx">Giải thích</span></button>'
    + '<div class="exp-box hide"><span class="exp-h">💡 Vì sao câu này chưa đúng?</span>' + ex + '</div>';
}
document.addEventListener("click", function (e) {
  const b = e.target.closest && e.target.closest("[data-bulb]"); if (!b) return;
  const box = b.nextElementSibling; if (!box || !box.classList.contains("exp-box")) return;
  const open = box.classList.toggle("hide") === false;
  b.classList.toggle("on", open); b.setAttribute("aria-expanded", open ? "true" : "false");
  b.querySelector(".tx").textContent = open ? "Ẩn giải thích" : "Giải thích";
});
