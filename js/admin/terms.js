/* /js/admin/terms.js — Admin: nút New Rules (bắt mọi học sinh đọc và đồng ý điều khoản lại) */
import { api, hasToken } from "/js/api.js";
import { openTerms } from "/js/terms.js";
export function initTerms(c) {
  const { $, showToast, ovOn, ovOff, confirmBox, db, ref, get, fmtDate } = c;
  let loaded = false;   /* chưa đọc được nội dung cũ thì không ghi đè bằng ô trống */
  async function load() {
    try {
      const d = (await get(ref(db, "config/terms"))).val();
      $("tmLu").value = (d && d.lu) || "";
      loaded = true;
      $("tmStatus").textContent = d ? "Đang áp dụng bản số " + d.v + " · kích hoạt " + fmtDate(d.at) : "Chưa kích hoạt lần nào.";
    } catch (e) { $("tmStatus").textContent = "Không đọc được: " + e.message; }
  }
  $("tmPreview").onclick = () => openTerms({ note: $("tmNote").value.trim(), lu: $("tmLu").value });
  async function publish(note) {
    ovOn("Đang kích hoạt…");
    try {
      const r = await api("admin", { action: "terms_publish", note, lu: loaded || $("tmLu").value.trim() ? $("tmLu").value : undefined });
      if (!r.ok) throw new Error(r.err);
      showToast("Đã kích hoạt New Rules (bản số " + r.v + ")");
      $("tmNote").value = ""; await load();
    } catch (e) { showToast(e.message, true); }
    ovOff();
  }
  $("tmPublish").onclick = () => {
    if (!c.isAdminSession()) { showToast("Chỉ admin mới làm được.", true); return; }
    if (!hasToken()) { showToast("Hãy đăng xuất rồi đăng nhập admin lại.", true); return; }
    const note = $("tmNote").value.trim();
    confirmBox("📜 Kích hoạt New Rules?", "Mọi học sinh sẽ phải đọc và đồng ý điều khoản lại.", () => publish(note), false);
  };
  load();
  return { load };
}
