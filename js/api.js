/* /js/api.js — gọi API nhỏ trên Vercel (/api/*) kèm token đăng nhập (lưu trong session cùng chỗ với tên đăng nhập).
   Trả về {ok:true,...} hoặc {ok:false, err, status?, offline?}. Không bao giờ ném lỗi.
   Không import core.js để messenger/data.js dùng được nhẹ. */
import { SESSION_KEY, SESSION_KEY_KHTN } from "/js/config.js";

/* Có thể có 2 phiên (trang chính + KHTN). Ưu tiên phiên CÓ token để không bị "mất token" vì phiên kia cũ hơn. */
function readSession() {
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const a = get(SESSION_KEY_KHTN), b = get(SESSION_KEY);
  return (a && a.token) ? a : (b && b.token) ? b : (a || b || null);
}
export const getToken = () => { const s = readSession(); return (s && s.token) || ""; };
export const hasToken = () => !!getToken();

async function call(path, body, token) {
  try {
    const r = await fetch("/api/" + path, {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}),
      body: JSON.stringify(body || {})
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return Object.assign({ ok: false, err: j.err || ("Lỗi máy chủ " + r.status), status: r.status, fallback: r.status === 404 || r.status >= 500 }, j, { ok: false });
    return Object.assign({ ok: true }, j);
  } catch (e) { return { ok: false, err: "Không kết nối được máy chủ.", offline: true, fallback: true }; }
}
export const api = (path, body) => call(path, body, getToken());

/* Đăng nhập qua máy chủ: trả {ok, session, token}. API chưa bật (404/500/offline) → r.fallback = true để dùng cách cũ. */
export const loginViaApi = (username, password) => call("login", { username, password }, "");

/* Gọi API không cần đăng nhập (đăng ký bằng mã, kiểm tra mã mời). */
export const apiPublic = (path, body) => call(path, body, "");
