/* Thiết bị đăng nhập: báo danh khi mở trang, bị đăng xuất từ xa thì thoát phiên. */
import { api, hasToken } from "/js/api.js";
import { SESSION_KEY, SESSION_KEY_KHTN } from "/js/config.js";
import { loadSession } from "/js/core.js";

export function deviceId() {
  let id = localStorage.getItem("ldm_device");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("ldm_device", id); }
  return id;
}
export function deviceName() {
  const u = navigator.userAgent;
  const os = /iPhone|iPad/.test(u) ? "iPhone/iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "Mac" : "Khác";
  const br = /Edg\//.test(u) ? "Edge" : /Chrome|CriOS/.test(u) ? "Chrome" : /Firefox/.test(u) ? "Firefox" : /Safari/.test(u) ? "Safari" : "Trình duyệt";
  return br + " · " + os;
}
export async function ping() {
  const s = loadSession();
  if (!s || s.isAdmin || !hasToken()) return;
  const r = await api("account", { action: "device_ping", id: deviceId(), name: deviceName() });
  if (r.ok && r.revoked) {
    localStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY_KHTN);
    location.replace("/login");
  }
}
export async function openDevices() {
  await ping();
  const mask = document.createElement("div");
  mask.style.cssText = "position:fixed;inset:0;z-index:1200;background:rgba(15,23,42,.65);display:grid;place-items:center;padding:16px";
  mask.innerHTML = '<div class="card" style="width:100%;max-width:440px;max-height:80vh;overflow:auto;margin:0"><strong>📱 Thiết bị đăng nhập</strong><div class="list mut">Đang tải…</div><button type="button" class="g x">Đóng</button></div>';
  mask.querySelector(".x").onclick = () => mask.remove();
  document.body.appendChild(mask);
  const list = mask.querySelector(".list"), r = await api("account", { action: "devices" });
  list.textContent = r.ok ? "" : r.err;
  (r.devices || []).forEach((d) => {
    const row = document.createElement("div"), text = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;align-items:center;justify-content:space-between;border:1px solid var(--ln);border-radius:12px;padding:10px;margin:8px 0;color:var(--fg)";
    text.textContent = d.name + (d.id === deviceId() ? " (máy này)" : "") + " · hoạt động " + new Date(d.last).toLocaleString("vi-VN");
    row.append(text);
    if (d.id !== deviceId()) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "g"; b.textContent = "Đăng xuất"; b.style.width = "auto";
      b.onclick = async () => { const x = await api("account", { action: "device_remove", id: d.id }); if (x.ok) row.remove(); };
      row.append(b);
    }
    list.append(row);
  });
}
ping().catch(() => {});
