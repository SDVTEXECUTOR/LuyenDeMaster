/* sw.js — service worker tối giản cho bản cài đặt (PWA).
   - Chỉ xử lý request cùng domain, method GET. Firebase / CDN đi thẳng mạng.
   - Network-first: luôn lấy bản mới nhất khi có mạng, mất mạng mới dùng bản đã lưu.
   - Không lưu /adminpanel. */
const VER = "ldm-pwa-v4";
const SHELL = ["/download", "/icons/icon-192.png", "/icons/icon-512.png", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VER).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/adminpanel") || u.pathname === "/sw.js") return;
  e.respondWith((async () => {
    try {
      const res = await fetch(r);
      if (res && res.ok && res.type === "basic") { const c = await caches.open(VER); c.put(r, res.clone()).catch(() => {}); }
      return res;
    } catch (err) {
      const hit = await caches.match(r, { ignoreSearch: true });
      if (hit) return hit;
      if (r.mode === "navigate") {
        const home = (await caches.match("/")) || (await caches.match("/download"));
        if (home) return home;
        return new Response("<meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><body style='font-family:system-ui;background:#0b1120;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center'><div><div style='font-size:3rem'>📡</div><h2>Bạn đang offline</h2><p>Kết nối mạng rồi mở lại Luyện Đề Master nhé.</p></div>", { headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      return new Response("", { status: 504 });
    }
  })());
});

/* 🔔 thông báo đẩy */
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch (err) {}
  e.waitUntil((async () => {
    const url = new URL(d.url || "/", location.origin);
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    /* đang mở đúng cuộc trò chuyện đó thì không báo nữa */
    if (url.pathname.startsWith("/messenger/") && wins.some((w) => w.focused && new URL(w.url).pathname === url.pathname)) return;
    await self.registration.showNotification(d.title || "Luyện Đề Master", {
      body: d.body || "", icon: "/icons/icon-192.png", badge: "/icons/favicon-48.png",
      tag: d.tag, renotify: !!d.tag, data: { url: url.href }
    });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const same = wins.find((w) => w.url === url);
    if (same) return same.focus();
    return self.clients.openWindow(url);
  })());
});
