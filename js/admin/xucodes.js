/* /js/admin/xucodes.js — Admin: tạo / xoá MÃ XU TÌNH BẠN (khớp lệnh /use trong Messenger)
   Firebase: friendCodes/<mã> {coins,maxUses,useCount,createdAt,createdBy} · friendCodeUsed/<mã>/<pair> {at,by} */
import { api, hasToken } from "/js/api.js";
export function initXuCodes(c) {
  const { $, esc, showToast, ovOn, ovOff, confirmBox, db, ref, get, set, remove, fmtDate } = c;
  const keyOfCode = (x) => String(x || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);

  async function load() {
    try {
      const snap = await get(ref(db, "friendCodes")), rows = [];
      if (snap.exists()) snap.forEach((s) => rows.push({ code: s.key, ...s.val() }));
      rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      $("xuCodeList").innerHTML = rows.length ? rows.map((r) => {
        const max = Number(r.maxUses) || 0, n = Number(r.useCount) || 0, full = max > 0 && n >= max;
        return `<div class="code-row" style="grid-template-columns:1fr auto"><div>
          <div class="code-value" style="color:${full ? "var(--mut)" : "var(--ac)"}">${esc(r.code)} ${full ? '<span class="badge bad" style="margin-left:8px;font-size:0.7rem">HẾT LƯỢT</span>' : ""}</div>
          <div class="code-meta">🪙 <b style="color:var(--gold)">+${Number(r.coins) || 0} xu/người</b> · ${max ? n + "/" + max + " cặp đã dùng" : n + " cặp đã dùng (♾️)"} · 📅 ${fmtDate(r.createdAt)}${r.createdBy ? " · 👤 " + esc(r.createdBy) : ""}</div>
          <div class="code-meta">Lệnh: <b style="font-family:monospace">/use ${esc(r.code)}</b></div>
        </div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="sm" style="background:var(--ac)" data-xucopy="${esc(r.code)}">📋</button><button class="sm danger" data-xudel="${esc(r.code)}">🗑️</button></div></div>`;
      }).join("") : '<div class="mut" style="padding:16px;text-align:center">Chưa có mã nào. Tạo mã đầu tiên!</div>';
    } catch (e) { $("xuCodeList").innerHTML = '<div class="mut" style="color:var(--bad);padding:12px">Lỗi: ' + esc(e.message) + "</div>"; }
  }

  $("xuCodeCreate").onclick = async () => {
    if (!c.isAdminSession()) { showToast("Chỉ admin mới tạo được.", true); return; }
    const code = keyOfCode($("xuCodeName").value), coins = Math.floor(Number($("xuCodeCoins").value)), max = Math.max(0, Math.floor(Number($("xuCodeMax").value) || 0));
    if (!code) { showToast("Tên mã chỉ dùng chữ không dấu, số, - và _", true); return; }
    if (!(coins >= 1 && coins <= 500)) { showToast("Xu mỗi người phải từ 1 đến 500", true); return; }
    ovOn("Đang tạo mã…");
    try {
      let viaApi = false;
      if (hasToken()) {
        const r = await api("admin", { action: "friendcode_create", code, coins, maxUses: max });
        if (!r.ok && !r.fallback) { ovOff(); showToast(r.err || "Lỗi tạo mã", true); return; }
        viaApi = r.ok;
      }
      if (!viaApi) {
        if ((await get(ref(db, "friendCodes/" + code))).exists()) { ovOff(); showToast("Mã “" + code + "” đã tồn tại", true); return; }
        await set(ref(db, "friendCodes/" + code), { coins, maxUses: max, useCount: 0, createdAt: Date.now(), createdBy: c.by() });
      }
      ovOff(); showToast("✅ Đã tạo mã " + code + " — mỗi người +" + coins + " xu");
      $("xuCodeName").value = ""; $("xuCodeCoins").value = ""; $("xuCodeMax").value = "0"; load();
    } catch (e) { ovOff(); showToast("Lỗi: " + e.message, true); }
  };

  $("xuCodeList").addEventListener("click", async (e) => {
    const cp = e.target.closest("[data-xucopy]"), dl = e.target.closest("[data-xudel]");
    if (cp) { const t = "/use " + cp.dataset.xucopy; try { await navigator.clipboard.writeText(t); showToast("📋 Đã copy: " + t); } catch (er) { prompt("Copy lệnh này:", t); } }
    if (dl) {
      const code = dl.dataset.xudel;
      confirmBox("🗑️ Xoá mã Xu tình bạn?", `Xoá mã <b style="font-family:monospace;color:var(--ac)">${esc(code)}</b>? Mã sẽ không dùng được nữa (xu đã nhận vẫn giữ).`, async () => {
        ovOn("Đang xoá…");
        try {
          let done = false;
          if (hasToken()) { const r = await api("admin", { action: "friendcode_delete", code }); done = r.ok; if (!r.ok && !r.fallback) throw new Error(r.err); }
          if (!done) { await remove(ref(db, "friendCodes/" + code)); await remove(ref(db, "friendCodeUsed/" + code)); }
          ovOff(); showToast("✅ Đã xoá"); load(); }
        catch (er) { ovOff(); showToast("Lỗi: " + er.message, true); }
      });
    }
  });
  $("xuCodeRefresh").onclick = load;
  return { load };
}
