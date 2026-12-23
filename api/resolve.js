/* POST /api/resolve (token) {url} → {url}. Mở link rút gọn TikTok để lấy link đầy đủ.
   Chỉ đi theo chuyển hướng trong các tên miền TikTok (tránh bị lợi dụng gọi địa chỉ khác). */
import { handler, httpErr, authenticate } from "./_lib.js";

const HOSTS = new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"]);
const safe = (s, base) => {
  let u; try { u = new URL(s, base); } catch (e) { return null; }
  return u.protocol === "https:" && HOSTS.has(u.hostname) && !u.port && !u.username ? u : null;
};

export default handler(async (req, body, db) => {
  await authenticate(req, db);
  let u = safe(String(body.url || "").slice(0, 300));
  for (let i = 0; u && i < 4; i++) {
    if (/\/(video|photo)\/\d{8,25}/.test(u.pathname)) return { url: u.origin + u.pathname };
    const r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(6000) }).catch(() => null);
    const next = r && r.headers.get("location");
    u = next ? safe(next, u) : null;
  }
  throw httpErr(400, "Không đọc được link TikTok này. Hãy sao chép link đầy đủ.");
});
