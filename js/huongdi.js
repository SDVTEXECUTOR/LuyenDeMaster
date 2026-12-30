/* /js/huongdi.js — mục "Chọn - Hướng đi" (trong Luyện tập). AI hỏi qua /api/huongdi đến khi đủ cơ sở kết luận.
   Tiến độ lưu trên máy theo tài khoản để thoát ra vào lại không mất. Mọi chữ từ AI chèn bằng textContent. */
import { api } from "/js/api.js";
import { SESSION_KEY } from "/js/config.js";

const DISCLAIMER = "⚠️ Kết quả dựa trên những phân tích của trí tuệ nhân tạo nên có thể không chính xác. Chỉ dùng để tham khảo, hãy trao đổi thêm với thầy cô và gia đình trước khi quyết định.";
const box = document.getElementById("hdBody");

function user() { try { return (JSON.parse(localStorage.getItem(SESSION_KEY) || "null") || {}).username || ""; } catch (e) { return ""; } }
const storeKey = () => "ldm_huongdi2_" + user().toLowerCase();
const blank = () => ({ answers: [], current: null });
let state = blank(), owner = null, busy = false, run = 0;

function load() {
  owner = storeKey(); state = blank();
  try { const s = JSON.parse(localStorage.getItem(owner) || "null"); if (s && Array.isArray(s.answers)) state = s; } catch (e) {}
}
function save() { try { localStorage.setItem(owner, JSON.stringify(state)); } catch (e) {} }

function el(tag, text, attrs) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  Object.assign(n, attrs || {});
  return n;
}
const card = (...kids) => { const c = el("div", "", { className: "card" }); c.append(...kids); return c; };
const btn = (text, onclick, className = "p") => el("button", text, { type: "button", className, onclick });
const warn = () => el("div", DISCLAIMER, { style: "background:var(--warns);border-left:3px solid var(--warn);border-radius:8px;padding:10px 14px;font-size:.9rem;font-weight:600;margin:12px 0" });
const gap = "display:block;width:100%;text-align:left;margin-top:10px";

function restart() {
  if (state.answers.length && !confirm("Làm lại từ đầu? Các câu đã trả lời sẽ bị xoá.")) return;
  run++; busy = false; state = blank(); save(); draw();
}

async function ask() {
  if (busy) return;
  busy = true; const mine = ++run;
  box.replaceChildren(card(el("p", "🤖 AI đang suy nghĩ…", { className: "mut" })));
  const r = await api("huongdi", { answers: state.answers });
  if (mine !== run) return;   // người dùng đã làm lại / đổi tài khoản trong lúc chờ
  busy = false;
  if (!r.ok) {
    box.replaceChildren(card(el("p", r.err || "Có lỗi xảy ra."), btn("Thử lại", ask), " ", btn("Làm lại từ đầu", restart, "g")));
    return;
  }
  state.current = r; save(); draw();
}

function answer(text) {
  const a = String(text || "").trim();
  if (!a || busy || !state.current) return;
  const q = state.current;
  state.answers.push({ q: q.question + (q.options.length ? " [Lựa chọn: " + q.options.join(" | ") + "]" : ""), a: a.slice(0, 500), c: q.category, g: q.group });
  state.current = null; save(); ask();
}

function drawIntro() {
  const started = state.answers.length > 0;
  box.replaceChildren(card(
    el("h2", "Bạn hợp hướng đi nào?"),
    el("p", "AI sẽ phỏng vấn bạn về môn học yêu thích, hỏi sở thích theo 6 nhóm Holland và cho bạn làm thử vài việc nhỏ. Thường cần ít nhất 13 câu, nhiều nhất 40: AI hỏi đến khi đủ cơ sở mới kết luận. Cứ trả lời thật, càng cụ thể càng tốt."),
    el("p", "Câu trả lời được gửi tới AI để phân tích, nên đừng ghi họ tên, số điện thoại hay chuyện riêng tư.", { className: "mut" }),
    warn(),
    btn(started ? "Làm tiếp (đã trả lời " + state.answers.length + " câu)" : "Bắt đầu", ask),
    ...(started ? [" ", btn("Làm lại từ đầu", restart, "g")] : [])
  ));
}

function drawQuestion(q) {
  const other = el("textarea", "", { className: "txt-input", maxLength: 500, placeholder: q.options.length ? "Hoặc tự viết câu trả lời của bạn…" : "Viết câu trả lời của bạn…", style: "margin-top:14px;min-height:70px" });
  box.replaceChildren(card(
    el("div", "Câu " + (state.answers.length + 1) + (q.category ? " · " + q.category : ""), { className: "tag" }),
    el("div", q.question, { className: "q", style: "white-space:pre-wrap" }),
    ...q.options.map((o) => Object.assign(btn(o, () => answer(o), "g"), { style: gap })),
    other,
    Object.assign(btn("Gửi câu trả lời", () => answer(other.value)), { style: "margin-top:10px" }),
    " ", btn("Làm lại từ đầu", restart, "g")
  ));
}

function drawResult(r) {
  const listOf = (title, items) => {
    if (!items.length) return [];
    const ul = el("ul"); ul.append(...items.map((x) => el("li", x)));
    return [el("b", title, { style: "display:block;margin-top:10px" }), ul];
  };
  box.replaceChildren(
    card(el("h2", "Kết quả của bạn"), warn(), el("p", r.summary),
      el("p", "Độ chắc chắn (AI tự đánh giá): " + r.confidence + " · dựa trên " + state.answers.length + " câu trả lời", { className: "mut" }),
      ...listOf("Điểm mạnh", r.strengths),
      el("b", "6 nhóm sở thích (Holland)", { style: "display:block;margin-top:14px" }),
      ...r.scores.flatMap((s) => {
        const bar = el("div", "", { className: "bar" }); bar.append(el("i", "", { style: "width:" + s.score * 20 + "%" }));
        bar.style.marginTop = "2px";
        return [el("div", s.name + ": " + s.score + "/5", { className: "mut", style: "margin-top:8px" }), bar];
      })),
    ...r.directions.map((d, i) => card(
      ...(i === 0 ? [el("div", "⭐ Phù hợp nhất", { className: "tag" })] : []), el("h2", (i + 1) + ". " + d.name), el("p", d.why),
      ...listOf("Nghề nghiệp gợi ý", d.careers), ...listOf("Môn nên chú trọng", d.subjects), ...listOf("Việc nên làm tiếp", d.steps))),
    card(warn(), btn("Làm lại từ đầu", restart, "g"))
  );
}

function draw() {
  const c = state.current;
  if (!c) return drawIntro();
  if (c.type === "question") return drawQuestion(c);
  if (c.type === "result") return drawResult(c);
  box.replaceChildren(card(el("h2", "Mình muốn hỏi thăm bạn 💙"), el("p", c.message), btn("Làm lại từ đầu", restart, "g")));
}

/* vẽ mỗi khi mở mục; đổi tài khoản thì nạp lại tiến độ của tài khoản đó */
const tab = document.getElementById("tab-huongdi");
new MutationObserver(() => {
  if (tab.classList.contains("hide")) return;
  if (owner !== storeKey()) { run++; busy = false; load(); }
  if (!busy) draw();
}).observe(tab, { attributes: true, attributeFilter: ["class"] });
