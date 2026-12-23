/* Admin → Cài đặt: bật/tắt tính năng. Ghi qua /api/admin. */
import { api } from "/js/api.js";
import { getSettings } from "/js/settings.js";
const ITEMS = [["requireCode", "🎁 Bắt buộc mã mời khi đăng ký"], ["quizReward", "🪙 Thưởng LDM khi làm bài"], ["daily", "📅 Điểm danh hằng ngày"], ["masta", "🤖 Masta AI"]];
export async function initSettings({ $, showToast }) {
  const box = $("setList"), s = await getSettings();
  box.innerHTML = ITEMS.map(([k, label]) => `<div class="top" style="padding:10px 0"><b>${label}</b><label class="switch green"><input type="checkbox" data-set="${k}" ${s[k] ? "checked" : ""}><span class="slider"></span></label></div>`).join("");
  const list = $("plusList");
  const act = async (body) => { const r = await api("admin", body); if (!r.ok) showToast(r.err || "Lỗi", true); load(); };
  function section(title, items, empty, render) {
    const h = document.createElement("h3"); h.textContent = title + " (" + items.length + ")"; list.append(h);
    if (!items.length) { const p = document.createElement("div"); p.className = "mut"; p.textContent = empty; list.append(p); }
    items.forEach((x) => {
      const [text, buttons] = render(x), row = document.createElement("div"), label = document.createElement("span"), group = document.createElement("div");
      row.className = "set-row"; label.textContent = text;
      buttons.forEach(([name, cls, body, ask]) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "sm " + cls; b.textContent = name;
        b.onclick = () => {
          if (body.copy) { navigator.clipboard.writeText(body.copy).then(() => showToast("Đã chép " + body.copy), () => showToast("Không chép được", true)); return; }
          if (!ask || confirm(ask)) act(body);
        };
        group.append(b);
      });
      row.append(label, group); list.append(row);
    });
  }
  async function load() {
    const r = await api("admin", { action: "plus_list" });
    list.textContent = r.ok ? "" : r.err;
    if (!r.ok) return;
    section("⏳ Chờ duyệt", r.reqs, "Chưa có ai chờ.", (x) => [x.name + " (@" + x.username + ") · " + x.code, [
      ["Duyệt", "", { action: "plus_approve", key: x.id }], ["Từ chối", "g", { action: "plus_reject", key: x.id }]]]);
    section("🎟️ Code", r.codes, "Chưa có code.", (x) => [x.id, [["📋 Sao chép", "", { copy: x.id }], ["Xoá", "g", { action: "plus_delete", code: x.id }, "Xoá code " + x.id + "?"]]]);
    section("💎 Tài khoản Plus", r.users, "Chưa có.", (x) => ["@" + decodeURIComponent(x.id) + " · " + x.code, [
      ["Thu hồi", "g", { action: "plus_revoke", key: x.id }, "Thu hồi Plus của @" + decodeURIComponent(x.id) + "?"]]]);
  }
  $("plusNew").onclick = async () => {
    const r = await api("admin", { action: "plus_create", name: $("plusName").value });
    if (r.ok) { $("plusName").value = ""; showToast("Đã tạo " + r.code); load(); } else showToast(r.err || "Lỗi", true);
  };
  $("plusReload").onclick = load;
  load();
  async function keys() {
    const r = await api("admin", { action: "aikey_status" }), wrap = $("aiKeys");
    if (!r.ok) { wrap.textContent = r.err; return; }
    wrap.textContent = "";
    r.slots.forEach((s) => {
      const el = (tag, props) => Object.assign(document.createElement(tag), props);
      const row = el("div", { className: "set-form" });
      const state = el("b", { textContent: "Key " + s.n + " · " + (s.error ? "⚠️ lỗi " + s.error.status + " lúc " + new Date(s.error.at).toLocaleString("vi-VN") : s.last4 ? "✅ ••••" + s.last4 : "trống") });
      state.style.cssText = "flex:1 1 100%;font-size:.85rem";
      const input = el("input", { type: "text", autocomplete: "off", spellcheck: false, placeholder: s.last4 ? "Dán key mới để thay" : "Dán API key" });
      input.style.webkitTextSecurity = "disc";
      const save = async (key) => {
        const x = await api("admin", { action: "aikey_set", slot: s.n, key });
        if (!x.ok) { showToast(x.err || "Lỗi", true); return; }
        showToast(key ? "Đã lưu key " + s.n : "Đã xoá key " + s.n); keys();
      };
      const ok = el("button", { type: "button", textContent: "Lưu", onclick: () => { const k = input.value.trim(); if (k) save(k); else showToast("Chưa dán key", true); } });
      row.append(state, input, ok);
      if (s.last4) row.append(el("button", { type: "button", className: "g", textContent: "Xoá", onclick: () => { if (confirm("Xoá key " + s.n + "?")) save(""); } }));
      wrap.append(row);
    });
  }
  keys();
  box.onchange = async (e) => {
    const c = e.target, r = await api("admin", { action: "settings_set", key: c.dataset.set, value: c.checked });
    if (r.ok) showToast(c.checked ? "Đã bật" : "Đã tắt");
    else { c.checked = !c.checked; showToast(r.err || "Lỗi", true); }
  };
}
