/* /js/shop-history.js — LỊCH SỬ GIAO DỊCH của chính người chơi (trang /shop)
   Đọc sổ txlog (đã lọc theo người dùng bằng index "u"), cập nhật trực tiếp, gom theo ngày.
   Dùng: import("/js/shop-history.js").then(m => m.initShopHistory({ db, session, keyOf, SHOP_ITEMS })) */
import { ref, query, orderByChild, equalTo, limitToLast, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const KIND = {
  quiz: ["📝", "Làm bài quiz"], tower: ["🗼", "Chơi Tower"], daily: ["📅", "Điểm danh hằng ngày"], giftcode: ["🎁", "Nhập mã quà tặng"],
  admin_give: ["🛡️", "Admin tặng"], shop_pack: ["🛒", "Mua trong Shop"], shop_math: ["📐", "Mở khoá đề Toán"], noel: ["🎄", "Cứu tuần lộc"],
  friend_gift: ["💛", "Quà tình bạn"], friend_code: ["🎟️", "Mã Xu tình bạn"], challenge: ["⚔️", "Thách đấu"], shop_xu: ["🪙", "Mua đồ bằng Xu"], other: ["•", "Giao dịch khác"]
};
const CSS = `
#txHist .th-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
#txHist .th-head h2{margin:0;flex:1;font-size:1.15rem}
#txHist .th-sum{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 12px}
#txHist .th-sum div{padding:10px 12px;border-radius:12px;background:var(--acs,rgba(37,99,235,.08));font-size:.8rem;color:var(--mut,#64748b);font-weight:600}
#txHist .th-sum b{display:block;font-size:1.15rem;margin-top:2px}
#txHist .th-sum .in b{color:#059669}#txHist .th-sum .out b{color:#dc2626}
#txHist .th-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
#txHist .th-chips button{padding:6px 12px;font-size:.8rem;border-radius:99px;background:transparent;color:var(--fg,#0f172a);border:1.5px solid var(--ln,#e2e8f0);box-shadow:none;font-weight:700}
#txHist .th-chips button.on{background:var(--ac,#2563eb);border-color:var(--ac,#2563eb);color:#fff}
#txHist .th-day{font-size:.72rem;font-weight:800;color:var(--mut,#64748b);text-transform:uppercase;letter-spacing:.04em;margin:14px 0 4px}
#txHist .th-row{display:flex;align-items:center;gap:11px;padding:9px 0;border-bottom:1px dashed var(--ln,#e2e8f0)}
#txHist .th-ic{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;font-size:1.2rem;background:var(--acs,rgba(37,99,235,.1));flex:none}
#txHist .th-mid{flex:1;min-width:0}
#txHist .th-mid b{display:block;font-size:.92rem}
#txHist .th-mid small{display:block;color:var(--mut,#64748b);font-size:.78rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#txHist .th-amt{text-align:right;flex:none;font-weight:800;font-size:.98rem}
#txHist .th-amt small{display:block;color:var(--mut,#64748b);font-weight:600;font-size:.72rem}
#txHist .pos{color:#059669}#txHist .neg{color:#dc2626}
#txHist .th-empty{padding:22px 8px;text-align:center;color:var(--mut,#64748b)}
#txHist .th-more{display:block;margin:12px auto 0}
`;
const nf = (n) => Number(n || 0).toLocaleString("vi-VN");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ymd = (t) => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
function dayLabel(t) {
  const n = ymd(Date.now()), v = ymd(t), y = ymd(Date.now() - 864e5);
  if (v === n) return "Hôm nay"; if (v === y) return "Hôm qua";
  return new Date(t).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
}
const hhmm = (t) => new Date(t).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false });

export function initShopHistory({ db, session, keyOf, SHOP_ITEMS = {} }) {
  const root = document.getElementById("txHist"); if (!root) return null;
  if (!document.getElementById("txHistCss")) { const st = document.createElement("style"); st.id = "txHistCss"; st.textContent = CSS; document.head.appendChild(st); }
  if (!session || !session.username || !db) { root.innerHTML = '<div class="th-empty">Đăng nhập để xem lịch sử giao dịch của bạn.</div>'; return null; }

  let rows = [], filter = "all", shown = 30, unsub = null;
  const key = keyOf(session.username);

  const pass = (r) => filter === "all" || (filter === "ldm" && r.c !== "xu") || (filter === "xu" && r.c === "xu") || (filter === "in" && r.d > 0) || (filter === "out" && r.d < 0);
  function noteOf(r) {
    if (r.k === "shop_pack") return (SHOP_ITEMS[r.n] && SHOP_ITEMS[r.n].name) || (r.n === "fire" ? "PACK FIRE" : r.n);
    if (r.k === "shop_math") return "Đề Toán 9";
    if (r.k === "giftcode") return "Mã " + r.n;
    return r.n || "";
  }
  function render() {
    const list = rows.filter(pass);
    let tin = 0, tout = 0; list.forEach((r) => { r.d > 0 ? (tin += r.d) : (tout -= r.d); });
    const cur = filter === "xu" ? "🪙" : filter === "ldm" ? "LDM" : "";
    let html = `<div class="th-head"><h2>🧾 Lịch sử giao dịch</h2></div>
      <div class="th-chips">${[["all", "Tất cả"], ["ldm", "💰 LDM"], ["xu", "🪙 Xu"], ["in", "⬆️ Nhận"], ["out", "⬇️ Chi"]].map(([k, t]) => `<button type="button" data-f="${k}" class="${filter === k ? "on" : ""}">${t}</button>`).join("")}</div>
      <div class="th-sum"><div class="in">Đã nhận<b>+${nf(tin)} ${cur}</b></div><div class="out">Đã chi<b>−${nf(tout)} ${cur}</b></div></div>`;
    if (!list.length) html += '<div class="th-empty">Chưa có giao dịch nào.<br><small>Làm bài, điểm danh hoặc nhận quà để xu xuất hiện ở đây nhé!</small></div>';
    else {
      let last = "";
      list.slice(0, shown).forEach((r) => {
        const lb = dayLabel(r.at); if (lb !== last) { html += `<div class="th-day">${esc(lb)}</div>`; last = lb; }
        const [ic, nm] = KIND[r.k] || KIND.other, note = noteOf(r), unit = r.c === "xu" ? "🪙" : "LDM";
        html += `<div class="th-row"><div class="th-ic">${ic}</div><div class="th-mid"><b>${esc(nm)}</b><small>${esc(hhmm(r.at))}${note ? " · " + esc(note) : ""}</small></div>
          <div class="th-amt ${r.d > 0 ? "pos" : "neg"}">${r.d > 0 ? "+" : "−"}${nf(Math.abs(r.d))} ${unit}${r.b == null ? "" : `<small>Còn ${nf(r.b)}</small>`}</div></div>`;
      });
      if (list.length > shown) html += '<button type="button" class="g sm th-more" data-more>Xem thêm</button>';
    }
    root.innerHTML = html;
  }

  root.addEventListener("click", (e) => {
    const f = e.target.closest("[data-f]"); if (f) { filter = f.dataset.f; shown = 30; render(); return; }
    if (e.target.closest("[data-more]")) { shown += 30; render(); }
  });
  unsub = onValue(query(ref(db, "txlog"), orderByChild("u"), equalTo(key), limitToLast(300)), (snap) => {
    const out = []; snap.forEach((s) => { const v = s.val(); if (v && typeof v.d === "number") out.push(v); });
    out.sort((a, b) => b.at - a.at); rows = out; render();
  }, () => { root.innerHTML = '<div class="th-empty">Không tải được lịch sử. Thử tải lại trang nhé.</div>'; });
  addEventListener("pagehide", () => { try { unsub && unsub(); } catch (e) {} });
  root.innerHTML = '<div class="th-empty">Đang tải lịch sử…</div>';
  return { reload: render };
}
