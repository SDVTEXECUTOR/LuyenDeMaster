/* js/terms.js — Điều khoản sử dụng: nội dung, bảng xem, và bắt đồng ý lại khi admin bấm "New Rules".
   - Sửa chữ điều khoản ở SECTIONS + UPDATED, deploy, rồi vào Admin Panel bấm New Rules.
   - Phiên bản đang áp dụng: Firebase config/terms = {v, at, note} (chỉ máy chủ ghi, qua /api/admin).
   - Đã đồng ý: lưu ở trình duyệt theo tài khoản (đổi máy sẽ được hỏi lại). */
import { FIREBASE_CONFIG, SESSION_KEY, SESSION_KEY_KHTN } from "/js/config.js";

export const UPDATED = "22/12/2026";
export const SECTIONS = [
  ["Chấp nhận điều khoản", ["Khi tạo tài khoản hoặc sử dụng Luyện Đề Master, bạn đồng ý với các điều khoản dưới đây.", "Nếu bạn chưa đủ 18 tuổi, hãy cùng cha mẹ hoặc người giám hộ đọc và được đồng ý trước khi dùng."]],
  ["Tài khoản", ["Giữ kín mật khẩu và không dùng tài khoản của người khác.", "Không dùng mật khẩu trùng với email, ngân hàng hay mạng xã hội.", "Tên hiển thị, ảnh đại diện và giới thiệu phải phù hợp với học sinh."]],
  ["Hành vi không được phép", ["Gian lận khi làm bài hoặc can thiệp vào điểm, LDM, xu, lượt chat, bảng xếp hạng.", "Xúc phạm, bắt nạt, quấy rối hoặc đăng nội dung không phù hợp.", "Phá hoại web, dò lỗi để trục lợi hoặc truy cập dữ liệu của người khác."]],
  ["Đề thi và nội dung trên web", ["Đề, đáp án và lời giải trên web dùng để tự học.", "Không sao chép hàng loạt, đăng lại hoặc bán nội dung của web khi chưa được admin cho phép.", "Đáp án có thể còn sai sót. Nếu thấy sai, hãy báo admin."]],
  ["Messenger và bạn bè", ["Chỉ kết bạn, nhắn tin lịch sự; không gửi quảng cáo hay tin rác.", "Không hẹn gặp hoặc đưa thông tin riêng cho người lạ. Thấy ai làm bạn khó chịu, hãy chặn, báo cáo và nói với người lớn.", "Tin nhắn không được bảo đảm riêng tư; admin có thể xem khi xử lý báo cáo."]],
  ["LDM, xu và lượt chat", ["Đây là điểm thưởng trong web, không phải tiền và không đổi được thành tiền.", "Mỗi tin nhắn AI tốn 10 LDM hoặc 1 lượt chat. Nếu Masta không trả lời được, web sẽ hoàn lại."]],
  ["Sự kiện và mã quà tặng", ["Sự kiện, phần thưởng và mã quà có thời hạn hoặc số lượt, có thể thay đổi.", "Phần thưởng nhận do lỗi hoặc gian lận có thể bị thu hồi."]],
  ["Trợ lý Masta AI", ["Masta dùng Gemini API của Google. Nội dung bạn nhắn, kèm câu hỏi bạn nhờ giải thích, được gửi đến Google để tạo câu trả lời.", "Masta có thể trả lời sai. Hãy đối chiếu với sách giáo khoa hoặc hỏi thầy cô.", "Đừng gửi mật khẩu, số điện thoại, địa chỉ hay thông tin riêng tư cho Masta.", "Masta được quyền từ chối nội dung 18+, cá cược, lừa đảo hoặc nội dung nguy hại.", "Nếu bạn liên tục yêu cầu các nội dung đó (3 lần trong 24 giờ), Masta ngừng trả lời và gửi đoạn chat bị cảnh báo cho admin. Admin có quyền xem và xử lý tài khoản, gồm khoá hoặc xoá.", "Web lưu tối đa 5 cuộc trò chuyện gần nhất trên trình duyệt đang dùng; cuộc cũ nhất tự xoá. Máy dùng chung thì nên xoá khi dùng xong."]],
  ["Giờ học và nghỉ ngơi", ["Web có thể nhắc nghỉ hoặc tạm khoá khi bạn dùng quá lâu.", "Đừng dùng web trong giờ học hoặc giờ kiểm tra nếu chưa được thầy cô cho phép."]],
  ["Dữ liệu của bạn", ["Web lưu trên Firebase những thông tin cần để hoạt động, như tên, lớp, tên đăng nhập, mật khẩu đã mã hoá, hồ sơ, kết quả làm bài, tin nhắn và thời gian sử dụng.", "Tên, lớp, điểm và thứ hạng có thể hiển thị cho người khác.", "Muốn sửa hoặc xoá dữ liệu, hãy liên hệ Support account PhamGiaBao-admin.", "Khi tài khoản bị xoá, dữ liệu liên quan trên máy chủ của web cũng bị xoá và không khôi phục được."]],
  ["Bảo trì và gián đoạn", ["Web có thể tạm đóng để bảo trì hoặc sửa lỗi; một số tính năng có thể thay đổi hoặc ngừng."]],
  ["Xử lý vi phạm và thay đổi", ["Admin có thể cảnh báo, đóng băng xu, khoá hoặc xoá tài khoản vi phạm. Nếu cho rằng bị xử lý nhầm, hãy liên hệ admin.", "Khi điều khoản đổi, web sẽ hiện bảng mới để bạn đọc và đồng ý."]],
  ["Bên B – Nhà phát triển web", ["Bên B là LuyenDeMaster Group, phát triển và vận hành kỹ thuật của web. Bên A là người dùng. Liên hệ: Support account PhamGiaBao-admin.", "Bên B duy trì web, sửa lỗi trong khả năng, chỉ dùng dữ liệu của Bên A để vận hành, hỗ trợ và bảo vệ web, và không bán dữ liệu.", "Bên B cố gắng bảo vệ tài khoản, dữ liệu và thông báo cho người bị ảnh hưởng khi phát hiện lộ dữ liệu.", "Bên B tiếp nhận báo lỗi, khiếu nại, yêu cầu sửa hoặc xoá dữ liệu và phản hồi trong thời gian sớm nhất.", "Bên B được cập nhật, tạm ngừng tính năng, khoá web để bảo trì, xử lý tài khoản vi phạm và giữ quyền với mã nguồn, giao diện, nội dung do mình tạo ra.", "Bên B không bảo đảm web không bao giờ lỗi hoặc mọi đề, đáp án, câu trả lời của Masta đều đúng. Điều này không loại bỏ trách nhiệm mà pháp luật buộc Bên B phải chịu."]]
];

const session = () => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY_KHTN) || localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
};
const seenKey = (user) => "ldm_terms_" + String(user).trim().toLowerCase();
let current = null;                                  /* {v, at, note} mới nhất từ Firebase */
export function markAccepted(user, v) {
  try { localStorage.setItem(seenKey(user), String(v == null ? (current && current.v) || 0 : v)); } catch (e) {}
}
const acceptedV = (user) => { try { return Number(localStorage.getItem(seenKey(user))) || 0; } catch (e) { return 0; } };

function el(tag, props, ...kids) {
  const e = Object.assign(document.createElement(tag), props || {});
  e.append(...kids); return e;
}
const CSS = `
.tm-wrap{position:fixed;inset:0;z-index:2147482000;background:rgba(2,6,23,.6);display:flex;justify-content:center;font-family:Inter,system-ui,sans-serif}
.tm-box{width:min(640px,100%);height:100%;display:flex;flex-direction:column;background:#fff;color:#161823;text-align:left}
.tm-bar{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #e3e3e4;font-weight:700}
.tm-bar button{all:unset;cursor:pointer;font-size:1.3rem;padding:0 6px}
.tm-body{flex:1;overflow-y:auto;padding:20px;line-height:1.65;overscroll-behavior:contain}
.tm-body h1{font-size:1.7rem;margin:0 0 4px;color:#161823}.tm-body h2{font-size:1.05rem;margin:26px 0 8px;color:#161823}
.tm-body .tm-date{color:#75767b;font-size:.85rem}.tm-body ul{margin:0;padding-left:1.2em}
.tm-toc{margin:18px 0 0;padding:14px 16px;background:#f1f1f2;border-radius:8px}
.tm-toc button{all:unset;cursor:pointer;display:block;padding:3px 0;font-size:.92rem;text-decoration:underline}
.tm-note{margin:16px 0 0;padding:12px 14px;border-radius:8px;background:#fff4e5;white-space:pre-wrap}
.tm-foot{padding:12px 16px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid #e3e3e4}
.tm-foot label{display:flex;gap:10px;align-items:flex-start;font-size:.9rem;cursor:pointer}
.tm-foot input{width:20px;height:20px;margin:0;flex:none}
.tm-foot button{width:100%;margin:10px 0 0;padding:12px;border:0;border-radius:8px;background:#fe2c55;color:#fff;font:700 1rem Inter,system-ui,sans-serif;cursor:pointer}
.tm-foot button:disabled{opacity:.4;cursor:default}
.tm-foot .tm-out{background:none;color:#75767b;font-weight:600;font-size:.85rem;padding:6px}`;

/* Vẽ toàn văn điều khoản vào root */
export function renderTerms(root, note) {
  root.append(el("h1", { textContent: "Điều luật LDM" }), el("div", { className: "tm-date", textContent: "Luyện Đề Master · Cập nhật lần cuối: " + UPDATED }));
  if (note) root.append(el("div", { className: "tm-note", textContent: "📌 Có gì mới:\n" + note }));
  const toc = el("div", { className: "tm-toc" }), heads = [];
  root.append(toc);
  SECTIONS.forEach(([title, items], i) => {
    const name = (i + 1) + ". " + title, h = el("h2", { textContent: name });
    heads.push(h);
    toc.append(el("button", { type: "button", textContent: name, onclick: () => h.scrollIntoView({ behavior: "smooth" }) }));
    root.append(h, el("ul", null, ...items.map((t) => el("li", { textContent: t }))));
  });
}
function style() {
  if (!document.getElementById("tmCss")) document.head.append(el("style", { id: "tmCss", textContent: CSS }));
}

/* opts.accept: hàm gọi khi đồng ý (bảng bắt buộc, không có nút đóng). Không truyền = chỉ xem. */
export function openTerms(opts = {}) {
  style();
  const old = document.getElementById("tmWrap");
  if (old) { if (old.dataset.must) return; old.remove(); }
  const body = el("div", { className: "tm-body" }), box = el("div", { className: "tm-box" });
  const wrap = el("div", { className: "tm-wrap", id: "tmWrap" }, box);
  const close = () => { wrap.remove(); document.documentElement.style.overflow = ""; };
  const bar = el("div", { className: "tm-bar" }, el("span", { textContent: opts.accept ? "Điều luật LDM mới" : "Điều luật LDM" }));
  if (!opts.accept) bar.append(el("button", { type: "button", textContent: "✕", ariaLabel: "Đóng", onclick: close }));
  renderTerms(body, opts.note);
  box.append(bar, body);
  if (opts.accept) {
    wrap.dataset.must = "1";
    const tick = el("input", { type: "checkbox" });
    const ok = el("button", { type: "button", textContent: "Đồng ý và tiếp tục", disabled: true, onclick: () => { opts.accept(); close(); } });
    tick.onchange = () => { ok.disabled = !tick.checked; };
    const out = el("button", { type: "button", className: "tm-out", textContent: "Không đồng ý, đăng xuất", onclick: () => {
      localStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY_KHTN); location.assign("/login");
    } });
    box.append(el("div", { className: "tm-foot" }, el("label", null, tick, el("span", { textContent: "Khi tick vào ô này, tức là bạn đã đồng ý và chấp thuận Điều luật LDM mà web liệt kê" })), ok, out));
  }
  document.body.append(wrap);
  document.documentElement.style.overflow = "hidden";
}

/* bấm link /dieukhoan ở bất kỳ đâu → hiện bảng ngay tại trang (không mất chữ đang nhập) */
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest('a[href="/dieukhoan"]');
  if (a) { e.preventDefault(); openTerms(); }
});

const inExam = () => ["quiz", "exam"].some((id) => { const x = document.getElementById(id); return x && !x.classList.contains("hide"); });
let timer = null;
function check() {
  clearTimeout(timer);
  const s = session();
  if (!current || !s || !s.username || s.isAdmin === true || acceptedV(s.username) >= current.v) return;
  if (inExam()) { timer = setTimeout(check, 3000); return; }   /* đang làm bài thì đợi nộp xong */
  const v = current.v;
  openTerms({ note: current.note, accept: () => markAccepted(s.username, v) });
}

(async () => {
  try {
    const A = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
    const D = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js");
    const app = A.getApps().length ? A.getApp() : A.initializeApp(FIREBASE_CONFIG);
    D.onValue(D.ref(D.getDatabase(app), "config/terms"), (snap) => {
      const d = snap.val();
      current = d && d.v ? d : null;
      if (current) check();
    }, () => {});
  } catch (e) { /* lỗi mạng: không chặn người dùng */ }
})();
