/* /js/invite-ref.js — nhớ mã mời giữa trang /invite/<tên>/<mã> và trang /register.
   Mã được CHE (đảo chuỗi + base64) để không hiện rõ trong localStorage / thanh địa chỉ. Đây chỉ là che mắt, không phải mã hoá bảo mật:
   mã mời vốn là link công khai dùng 1 lần, chặn thật nằm ở máy chủ (api/invite.js). */
import { INVITE_REF_KEY } from "/js/config.js";

const TTL = 7 * 24 * 3600e3;
const hide = (s) => btoa(String(s).split("").reverse().join(""));
const show = (s) => atob(s).split("").reverse().join("");

export function saveRef(code, name) {
  try { localStorage.setItem(INVITE_REF_KEY, JSON.stringify({ c: hide(code), n: hide(name || ""), t: Date.now() })); return true; } catch (e) { return false; }
}
export function loadRef() {
  try {
    const o = JSON.parse(localStorage.getItem(INVITE_REF_KEY) || "null");
    if (!o || !o.c || Date.now() - (o.t || 0) > TTL) return null;
    return { code: show(o.c), name: o.n ? show(o.n) : "" };
  } catch (e) { return null; }
}
export function clearRef() { try { localStorage.removeItem(INVITE_REF_KEY); } catch (e) {} }

/* Lấy mã từ link /invite/<tên>/<mã>; trả null nếu không đúng dạng */
export function codeFromPath(path) {
  const m = /^\/invite\/([^/]+)\/([^/?#]+)\/?$/.exec(path || "");
  if (!m) return null;
  let name = m[1], code = m[2];
  try { name = decodeURIComponent(name); code = decodeURIComponent(code); } catch (e) {}
  return /^\d{1,2}_[a-z0-9]{8}$/i.test(code) ? { code: code.toLowerCase(), name } : null;
}

/* Người dùng có thể dán link đầy đủ hoặc chỉ mã. Trả {kind:"invite"|"admin", code} hoặc null (khớp parseCode ở api/invite.js) */
export function parseCodeInput(raw) {
  let s = String(raw || "").trim();
  if (!s || s.length > 300) return null;
  if (s.includes("/")) s = s.split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop();
  try { s = decodeURIComponent(s); } catch (e) {}
  if (/^LDM-[A-Z0-9]{5}-[A-Z0-9]{5}$/i.test(s)) return { kind: "admin", code: s.toUpperCase() };
  if (/^\d{1,2}_[a-z0-9]{8}$/i.test(s)) return { kind: "invite", code: s.toLowerCase() };
  return null;
}
