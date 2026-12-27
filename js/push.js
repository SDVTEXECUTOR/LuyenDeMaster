/* js/push.js — 🔔 thông báo đẩy về máy. Đã cho phép → tự đăng ký lại; chưa đăng nhập → huỷ đăng ký. */
import { api, hasToken } from "/js/api.js";

const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const canAskPush = () => supported && hasToken() && Notification.permission === "default";

function device() {
  let id = localStorage.getItem("ldm_device");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("ldm_device", id); }
  return id;
}
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function subscribe() {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const reg = await navigator.serviceWorker.ready;
  const k = await api("push", { action: "key" });
  if (!k.ok) return false;
  const key = bytes(k.key);
  let sub = await reg.pushManager.getSubscription();
  /* khoá máy chủ đã đổi (đổi SESSION_SECRET) → đăng ký lại */
  if (sub && sub.options.applicationServerKey && String(new Uint8Array(sub.options.applicationServerKey)) !== String(key)) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  return (await api("push", { action: "subscribe", device: device(), sub: sub.toJSON() })).ok;
}

/* Phải gọi từ 1 cú bấm của người dùng (trình duyệt yêu cầu). */
export async function enablePush() {
  if (!supported || !hasToken()) return false;
  try { return (await Notification.requestPermission()) === "granted" && await subscribe(); }
  catch (e) { console.warn("[push]", e); return false; }
}

function banner() {
  if (localStorage.getItem("ldm_push_later") || document.getElementById("pushAsk")) return;
  const d = document.createElement("div");
  d.id = "pushAsk";
  d.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));margin:auto;max-width:420px;z-index:1100;display:flex;gap:10px;align-items:center;padding:12px 14px;border-radius:16px;background:#1e293b;color:#fff;font:600 .88rem system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.35)";
  d.innerHTML = '<span style="flex:1">🔔 Bật thông báo để biết ngay khi có tin nhắn và thư mới</span>';
  const btn = (text, bg, fn) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = text;
    b.style.cssText = "flex:none;width:auto;margin:0;padding:8px 12px;border:0;border-radius:10px;font:inherit;cursor:pointer;color:#fff;box-shadow:none;background:" + bg;
    b.onclick = () => { d.remove(); fn(); };
    d.appendChild(b);
  };
  btn("Để sau", "transparent", () => localStorage.setItem("ldm_push_later", "1"));
  btn("Bật", "#4f46e5", enablePush);
  document.body.appendChild(d);
}

(async () => {
  try {
    if (supported) {
      if (!hasToken()) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg && await reg.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
      } else if (Notification.permission === "granted") await subscribe();
      else if (Notification.permission === "default" && !/login/.test(location.pathname)) setTimeout(banner, 2500);
    }
    /* bấm vào thông báo admin → mở bảng tin (chờ trang chủ nạp xong) */
    if (new URLSearchParams(location.search).get("news") === "1" && hasToken()) {
      let n = 0;
      const t = setInterval(() => {
        if (window.__openNews) { clearInterval(t); history.replaceState(null, "", location.pathname); window.__openNews(); }
        else if (++n > 40) clearInterval(t);
      }, 250);
    }
    /* bấm vào thông báo thư → mở thẳng hòm thư */
    if (new URLSearchParams(location.search).get("mail") === "1" && hasToken()) {
      const { loadSession } = await import("/js/core.js");
      const s = loadSession();
      if (s) { history.replaceState(null, "", location.pathname); (await import("/js/mailbox.js")).openMail(s.username); }
    }
  } catch (e) { console.warn("[push]", e); }
})();
