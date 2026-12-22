/* /js/admin/aireports.js — Admin: đoạn chat Masta gửi lên, xử lý tài khoản (khoá / xoá / bỏ qua). Mọi thao tác qua /api/admin. */
import { api, hasToken } from "/js/api.js";
const KIND = { "18+": "Nội dung 18+", CACUOC: "Cá cược", LUADAO: "Lừa đảo" };
export function initAiReports(c) {
  const { $, esc, showToast, ovOn, ovOff, confirmBox, fmtDate } = c;
  async function run(body, done) {
    ovOn("Đang xử lý…");
    const r = await api("admin", body);
    ovOff();
    if (!r.ok) { showToast(r.err || "Lỗi", true); return; }
    showToast(done); await load(); if (c.reload) await c.reload();
  }
  async function load() {
    const box = $("aiReports");
    if (!hasToken()) { box.textContent = "Hãy đăng xuất rồi đăng nhập admin lại để xem."; return; }
    const r = await api("admin", { action: "reports_list" });
    if (!r.ok) { box.textContent = "Không đọc được: " + r.err; return; }
    box.innerHTML = r.reports.length ? r.reports.map((x) => `<div style="padding:12px 0;border-bottom:1px solid var(--ln)">
      <div><b>${esc(x.name)}</b> <span class="mut">@${esc(x.username)} · ${esc(KIND[x.kind] || x.kind)} · ${Number(x.count) || 1} lần gửi · ${fmtDate(x.at)}${x.unverified ? " · ⚠️ gửi dự phòng, chưa xác thực" : ""}</span></div>
      <details style="margin:6px 0"><summary>Xem đoạn chat</summary>${(x.messages || []).map((m) => `<p style="margin:8px 0;white-space:pre-wrap;word-break:break-word"><b>Học sinh:</b> ${esc(m.q)}<br><span class="mut"><b>Masta:</b> ${esc(m.a)}</span></p>`).join("")}</details>
      <div style="display:flex;gap:8px;flex-wrap:wrap" data-key="${esc(x.key)}" data-name="${esc(x.username)}">
        <button class="sm" data-ai="ban">🚫 Ban</button><button class="sm danger" data-ai="delete">🗑️ Xoá tài khoản</button><button class="sm g" data-ai="dismiss">Bỏ qua</button>
      </div></div>`).join("") : '<div class="mut" style="padding:14px;text-align:center">Chưa có báo cáo nào.</div>';
  }
  $("aiReports").onclick = (e) => {
    const b = e.target.closest("[data-ai]"); if (!b) return;
    const { key, name } = b.parentElement.dataset, act = b.dataset.ai, who = "<b>@" + esc(name) + "</b>";
    if (act === "ban") confirmBox("🚫 Ban?", "Ban " + who + "?", () => run({ action: "ban", key }, "Đã ban"), true);
    else if (act === "delete") confirmBox("🗑️ Xoá tài khoản?", "Xoá vĩnh viễn " + who + " và mọi dữ liệu liên quan. Không thể hoàn tác!", () => run({ action: "delete_account", key }, "Đã xoá tài khoản"), true);
    else confirmBox("Bỏ qua báo cáo?", "Xoá báo cáo của " + who + ", giữ nguyên tài khoản.", () => run({ action: "report_dismiss", key }, "Đã bỏ qua"), false);
  };
  $("aiReload").onclick = load;
  load();
  return { load };
}
