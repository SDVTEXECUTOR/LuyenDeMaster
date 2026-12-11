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
checkAutoSubmit();
};
});
}
});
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

function checkAutoSubmit() {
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
