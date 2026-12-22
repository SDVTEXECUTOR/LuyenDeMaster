/* Admin → Cài đặt: bật/tắt tính năng. Ghi qua /api/admin. */
import { api } from "/js/api.js";
import { getSettings } from "/js/settings.js";
const ITEMS = [["requireCode", "🎁 Bắt buộc mã mời khi đăng ký"], ["quizReward", "🪙 Thưởng LDM khi làm bài"], ["daily", "📅 Điểm danh hằng ngày"], ["masta", "🤖 Masta AI"]];
export async function initSettings({ $, showToast }) {
  const box = $("setList"), s = await getSettings();
  box.innerHTML = ITEMS.map(([k, label]) => `<div class="top" style="padding:10px 0"><b>${label}</b><label class="switch green"><input type="checkbox" data-set="${k}" ${s[k] ? "checked" : ""}><span class="slider"></span></label></div>`).join("");
  const list = $("plusList");
  async function load() {
    const r = await api("admin", { action: "plus_list" });
    list.textContent = r.ok ? "" : r.err;
    for (const c of r.codes || []) {
      const row = document.createElement("div"), del = document.createElement("button");
      row.className = "top"; row.style.padding = "8px 0";
      row.append(c.code + (c.forUser ? " · cho @" + c.forUser : "") + (c.usedBy ? " · đã dùng: @" + c.usedBy : " · chưa dùng"), del);
      del.className = "sm g"; del.type = "button"; del.textContent = c.usedBy ? "Thu hồi Plus" : "Xoá";
      del.onclick = async () => { if (confirm(del.textContent + " " + c.code + "?")) { await api("admin", { action: "plus_delete", code: c.code }); load(); } };
      list.append(row);
    }
  }
  $("plusNew").onclick = async () => {
    const r = await api("admin", { action: "plus_create", forUser: $("plusFor").value });
    if (r.ok) { showToast("Đã tạo " + r.code); load(); } else showToast(r.err || "Lỗi", true);
  };
  load();
  const show = (r) => { $("aiKeyState").textContent = !r.ok ? r.err : r.last4 ? "✅ Đang dùng key ••••" + r.last4 : "⛔ Chưa có key, Masta đang ẩn."; };
  const saveKey = async (key) => {
    const r = await api("admin", { action: "aikey_set", key });
    if (!r.ok) { showToast(r.err || "Lỗi", true); return; }
    $("aiKey").value = ""; show(r); showToast(key ? "Đã lưu key" : "Đã xoá key");
  };
  $("aiKeySave").onclick = () => { const k = $("aiKey").value.trim(); if (k) saveKey(k); else showToast("Chưa dán key", true); };
  $("aiKeyDel").onclick = () => { if (confirm("Xoá key? Masta sẽ ẩn với mọi người.")) saveKey(""); };
  api("admin", { action: "aikey_status" }).then(show);
  box.onchange = async (e) => {
    const c = e.target, r = await api("admin", { action: "settings_set", key: c.dataset.set, value: c.checked });
    if (r.ok) showToast(c.checked ? "Đã bật" : "Đã tắt");
    else { c.checked = !c.checked; showToast(r.err || "Lỗi", true); }
  };
}
