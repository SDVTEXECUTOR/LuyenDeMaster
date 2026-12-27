/* js/mailbox.js — 📬 Hòm thư trên trang chủ. Thư nằm ở profiles/<key>/mail (core.awardQuizCoins ghi vào). */
import { getMail, markMailRead } from "/js/core.js";

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (id) => document.getElementById(id);

function setDot(n) {
  window.__mailUnread = n > 0;
  const d = $("drMailDot"); if (d) d.classList.toggle("hide", !n);
  const m = $("menuDot"), news = $("newsBadge");
  if (m) m.classList.toggle("hide", !n && !(news && !news.classList.contains("hide")));
}

export async function refreshMail(username) {
  const list = await getMail(username);
  let pending = 0;
  try {
    const { api } = await import("/js/api.js");
    const r = await api("account", { action: "pw_inbox" });
    if (r.req && r.req.status === "pending") pending = 1;
  } catch (e) {}
  setDot(list.filter((x) => !x.read).length + pending);
  return list;
}

/* ─── giao diện: danh sách chỉ hiện tiêu đề → bấm vào mở popup nội dung ─── */
const CSS = `
.mbx-mask{position:fixed;inset:0;z-index:1200;display:grid;place-items:center;padding:16px;background:rgba(2,6,23,.6);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:mbxFade .2s both}
.mbx-mask.read{z-index:1201}
.mbx{box-sizing:border-box;width:100%;max-width:460px;max-height:84vh;max-height:84dvh;display:flex;flex-direction:column;overflow:hidden;border-radius:24px;background:var(--bg,#fff);color:var(--fg,#0f172a);border:1px solid rgba(148,163,184,.3);box-shadow:0 30px 70px rgba(2,6,23,.45);animation:mbxUp .32s cubic-bezier(.2,1.25,.4,1) both}
.mbx *{box-sizing:border-box}
.mbx-head{padding:18px 18px 14px;color:#fff;background:linear-gradient(135deg,#4f46e5,#7c3aed 55%,#db2777)}
.mbx-row{display:flex;align-items:center;gap:10px}
.mbx-row h3{flex:1;margin:0;font-size:1.2rem;font-weight:800;color:#fff}
.mbx button{font:inherit;cursor:pointer;margin:0;width:auto;box-shadow:none}
.mbx .mbx-x{width:36px;height:36px;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.2);color:#fff}
.mbx-tabs{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.mbx .mbx-tab{padding:6px 14px;border-radius:99px;border:1px solid rgba(255,255,255,.35);background:transparent;color:#fff;font-size:.82rem;font-weight:700}
.mbx .mbx-tab.on{background:#fff;color:#4f46e5}
.mbx .mbx-all{margin-left:auto;padding:6px 4px;border:0;background:transparent;color:#fff;font-size:.82rem;text-decoration:underline}
.mbx-list{overflow:auto;padding:10px;min-height:180px}
.mbx .mbx-item{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 8px;padding:12px;text-align:left;border-radius:16px;border:1px solid rgba(148,163,184,.25);background:transparent;color:inherit;transition:transform .15s,border-color .15s;animation:mbxUp .3s both}
.mbx .mbx-item:hover,.mbx .mbx-item:focus-visible{transform:translateY(-2px);border-color:#7c3aed}
.mbx .mbx-item.new{background:rgba(124,58,237,.1);border-color:rgba(124,58,237,.45)}
.mbx-ic{flex:none;width:44px;height:44px;display:grid;place-items:center;border-radius:14px;font-size:1.35rem;background:linear-gradient(135deg,rgba(79,70,229,.18),rgba(219,39,119,.18))}
.mbx-tx{flex:1;min-width:0}
.mbx-t{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mbx-item.new .mbx-t{font-weight:800}
.mbx-time{display:block;margin-top:3px;font-size:.74rem;opacity:.6}
.mbx-dot{flex:none;width:10px;height:10px;border-radius:50%;background:#ec4899;box-shadow:0 0 10px #ec4899}
.mbx-empty{text-align:center;padding:40px 16px;opacity:.65}
.mbx-empty b{display:block;font-size:3rem}
.mbx-hero{position:relative;text-align:center;padding:26px 20px 18px;color:#fff;background:linear-gradient(135deg,#4f46e5,#7c3aed 55%,#db2777)}
.mbx-hero .mbx-x{position:absolute;top:12px;right:12px}
.mbx-big{width:72px;height:72px;margin:0 auto 12px;display:grid;place-items:center;font-size:2.3rem;border-radius:22px;background:rgba(255,255,255,.2)}
.mbx-hero h3{margin:0;color:#fff;font-size:1.15rem;line-height:1.45;overflow-wrap:anywhere}
.mbx-hero small{display:block;margin-top:8px;opacity:.85}
.mbx-body{overflow:auto;padding:20px;white-space:pre-line;line-height:1.7;overflow-wrap:anywhere;user-select:text}
.mbx-foot{display:flex;gap:10px;padding:0 18px 18px}
.mbx .mbx-btn{flex:1;padding:12px;border:0;border-radius:14px;font-weight:800;color:#fff;background:linear-gradient(135deg,#4f46e5,#7c3aed)}
.mbx .mbx-btn.alt{color:inherit;background:rgba(148,163,184,.18)}
@keyframes mbxFade{from{opacity:0}}@keyframes mbxUp{from{opacity:0;transform:translateY(18px) scale(.96)}}
@media (prefers-reduced-motion:reduce){.mbx-mask,.mbx,.mbx .mbx-item{animation:none;transition:none}}`;

/* emoji đầu tiêu đề làm biểu tượng thư */
function splitTitle(title) {
  const s = String(title || "Thư"), m = s.match(/^((?:\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*))\s*/u);
  return m ? { icon: m[1], text: s.slice(m[0].length) || s } : { icon: "✉️", text: s };
}
function ago(at) {
  const t = Number(at) || 0, s = (Date.now() - t) / 1000;
  if (!t) return "";
  if (s < 60) return "Vừa xong";
  if (s < 3600) return Math.floor(s / 60) + " phút trước";
  if (s < 86400) return Math.floor(s / 3600) + " giờ trước";
  if (s < 7 * 86400) return Math.floor(s / 86400) + " ngày trước";
  return new Date(t).toLocaleDateString("vi-VN");
}
/* thư xác nhận đổi mật khẩu: dựng từ dữ liệu máy chủ, không lấy từ profiles/ (ai cũng ghi được vào đó) */
function requestMail(req) {
  const head = "Thiết bị: " + req.name + "\nLúc: " + new Date(req.at).toLocaleString("vi-VN") + "\n\n";
  const text = {
    pending: ["🔐 Cho phép đổi mật khẩu?", "Bạn có đồng ý cho thiết bị này đổi mật khẩu tài khoản không?\n\nNếu không phải bạn, hãy bấm Từ chối rồi báo admin, vì người gửi yêu cầu đang biết mật khẩu của bạn."],
    approved: ["✅ Đã đồng ý đổi mật khẩu", "Quay lại màn hình đổi mật khẩu để đặt mật khẩu mới."],
    denied: ["✋ Đã từ chối đổi mật khẩu", "Nếu yêu cầu này không phải của bạn, hãy báo admin ngay."]
  }[req.status];
  return { title: text[0], body: head + text[1], at: req.at, read: true, req };
}
function popup(id, cls, label, html) {
  const el = document.createElement("div");
  el.id = id; el.className = "mbx-mask " + cls;
  el.innerHTML = '<div class="mbx" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
  document.body.appendChild(el);
  return el;
}

export async function openMail(username, opts = {}) {
  if (!$("mbxCss")) { const st = document.createElement("style"); st.id = "mbxCss"; st.textContent = CSS; document.head.appendChild(st); }
  if ($("mailBox")) $("mailBox").close();

  const box = popup("mailBox", "", "Hòm thư",
    '<div class="mbx-head"><div class="mbx-row"><h3>📬 Hòm thư</h3><button type="button" class="mbx-x" aria-label="Đóng">✕</button></div>'
    + '<div class="mbx-tabs"><button type="button" class="mbx-tab on" data-f="all">Tất cả</button><button type="button" class="mbx-tab" data-f="new">Chưa đọc</button>'
    + '<button type="button" class="mbx-all">Đọc tất cả</button></div>'
    + '<button type="button" class="mbx-tab mbx-push" hidden style="margin-top:10px">🔔 Bật thông báo trên máy này</button></div>'
    + '<div class="mbx-list"><div class="mbx-empty">Đang tải…</div></div>');
  let mails = [], filter = "all", reader = null;
  const listEl = box.querySelector(".mbx-list");
  const closeReader = () => { if (!reader) return; const back = reader.from; reader.el.remove(); reader = null; const b = listEl.querySelector('[data-k="' + back + '"]'); if (b) b.focus(); };
  const onKey = (e) => { if (e.key === "Escape") reader ? closeReader() : box.close(); };
  box.close = () => { closeReader(); box.remove(); document.removeEventListener("keydown", onKey); };
  document.addEventListener("keydown", onKey);
  box.onclick = (e) => { if (e.target === box) box.close(); };
  box.querySelector(".mbx-x").onclick = box.close;

  const unread = () => mails.filter((m) => !m.read).length;
  function render() {
    const n = unread();
    box.querySelector('[data-f="new"]').textContent = "Chưa đọc" + (n ? " (" + n + ")" : "");
    box.querySelector(".mbx-all").hidden = !n;
    const shown = mails.map((m, k) => ({ m, k })).filter((x) => filter === "all" || !x.m.read);
    listEl.innerHTML = shown.length ? shown.map(({ m, k }, i) => {
      const t = splitTitle(m.title);
      return '<button type="button" class="mbx-item' + (m.read ? "" : " new") + '" data-k="' + k + '" style="animation-delay:' + Math.min(i, 8) * 35 + 'ms">'
        + '<span class="mbx-ic">' + esc(t.icon) + '</span><span class="mbx-tx"><span class="mbx-t">' + esc(t.text) + '</span><span class="mbx-time">' + esc(ago(m.at)) + '</span></span>'
        + (m.read ? '<span aria-hidden="true">›</span>' : '<span class="mbx-dot" aria-label="Chưa đọc"></span>') + '</button>';
    }).join("") : '<div class="mbx-empty"><b>📭</b>' + (filter === "new" ? "Bạn đã đọc hết thư." : "Chưa có thư nào.") + '</div>';
  }
  function markRead(arr) {
    const fresh = arr.filter((m) => !m.read);
    if (!fresh.length) return;
    fresh.forEach((m) => { m.read = true; });
    setDot(unread());
    markMailRead(username, fresh.map((m) => m.id)).catch(() => {});
    render();
  }
  function openOne(k) {
    const m = mails[k], t = splitTitle(m.title);
    closeReader();
    const el = popup("mailRead", "read", t.text,
      '<div class="mbx-hero"><button type="button" class="mbx-x" aria-label="Đóng">✕</button><div class="mbx-big">' + esc(t.icon) + '</div><h3>' + esc(t.text) + '</h3>'
      + '<small>' + esc(m.at ? new Date(m.at).toLocaleString("vi-VN") : "") + '</small></div>'
      + '<div class="mbx-body">' + esc(m.body) + '</div>'
      + '<div class="mbx-foot">' + (m.req && m.req.status === "pending"
        ? '<button type="button" class="mbx-btn alt" data-answer="0">✋ Từ chối</button><button type="button" class="mbx-btn" data-answer="1">✅ Đồng ý</button>'
        : '<button type="button" class="mbx-btn" data-ok>Đã hiểu</button>') + '</div>');
    reader = { el, from: k };
    el.onclick = (e) => { if (e.target === el) closeReader(); };
    el.querySelector(".mbx-x").onclick = closeReader;
    const ok = el.querySelector("[data-ok]");
    if (ok) { ok.onclick = closeReader; ok.focus(); }
    el.querySelectorAll("[data-answer]").forEach((btn) => btn.onclick = async () => {
      const approve = btn.dataset.answer === "1";
      el.querySelectorAll("[data-answer]").forEach((x) => { x.disabled = true; });
      const { api } = await import("/js/api.js");
      const r = await api("account", { action: "pw_answer", id: m.req.id, approve });
      if (!r.ok) { el.querySelector(".mbx-body").textContent = r.err; return; }
      Object.assign(m, requestMail({ ...m.req, status: r.status }));
      setDot(unread());
      render(); closeReader();
      if (opts.onAnswer) opts.onAnswer(r.status, box);
    });
    markRead([m]);
  }
  listEl.onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) openOne(+b.dataset.k); };
  box.querySelectorAll(".mbx-tab[data-f]").forEach((tab) => tab.onclick = () => {
    filter = tab.dataset.f;
    box.querySelectorAll(".mbx-tab[data-f]").forEach((x) => x.classList.toggle("on", x === tab));
    render();
  });
  box.querySelector(".mbx-all").onclick = () => markRead(mails);
  import("/js/push.js").then((p) => {
    const b = box.querySelector(".mbx-push");
    b.hidden = !p.canAskPush();
    b.onclick = async () => { b.textContent = (await p.enablePush()) ? "✅ Đã bật thông báo" : "Chưa bật được. Hãy kiểm tra quyền thông báo."; };
  }).catch(() => {});

  const list = await refreshMail(username);
  if (!box.isConnected) return;
  const { api } = await import("/js/api.js");
  const c = await api("account", { action: "pw_inbox" });
  if (!box.isConnected) return;
  mails = c.req ? [requestMail(c.req), ...list] : list;
  render();
  if (c.req && c.req.status === "pending") openOne(0);
}
