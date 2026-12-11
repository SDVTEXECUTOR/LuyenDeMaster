/* POST /api/login {username, password} → {token, session}
   Máy chủ tự băm mật khẩu và đối chiếu; token ký bằng SESSION_SECRET. Các API khác dùng token này để biết "ai đang gọi". */
import crypto from "node:crypto";
import { handler, httpErr, val, keyOf, findAdmin, signToken } from "./_lib.js";

const sha256 = (s) => crypto.createHash("sha256").update(String(s), "utf8").digest("hex");
const fails = new Map();                       // chống dò mật khẩu: tối đa 8 lần sai / 5 phút / (ip + tên) — theo từng instance
function throttle(id, ok) {
  const now = Date.now(), r = fails.get(id) || { n: 0, at: now };
  if (now - r.at > 300000) { r.n = 0; r.at = now; }
  if (ok) { fails.delete(id); return; }
  r.n++; fails.set(id, r);
}
const blocked = (id) => { const r = fails.get(id); return !!r && r.n >= 8 && Date.now() - r.at <= 300000; };

export default handler(async (req, body, db) => {
  const username = String(body.username || "").trim(), password = String(body.password || "");
  if (!username || !password || username.length > 60 || password.length > 200) throw httpErr(400, "Vui lòng nhập đầy đủ.");
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "?", id = ip + "|" + username.toLowerCase();
  if (blocked(id)) throw httpErr(429, "Sai quá nhiều lần. Hãy thử lại sau vài phút.");
  const h = sha256(password);

  const ad = findAdmin(username);
  if (ad) {
    if (h !== ad.passHash) { throttle(id, false); throw httpErr(401, "Sai mật khẩu."); }
    throttle(id, true);
    const a = ad.profile, key = keyOf(a.username);
    const session = { key, username: a.username, name: a.name, cls: a.cls, isAdmin: true };
    return { session, token: signToken({ k: key, u: ad.user, n: a.name, a: 1, h: ad.passHash.slice(0, 12) }) };
  }

  const key = keyOf(username), acc = await val(db, "accounts/" + key);
  if (!acc) throw httpErr(401, "Tài khoản không tồn tại.");
  const ban = await val(db, "bans/" + encodeURIComponent(String(acc.username).toLowerCase()));
  if (ban && ban.isBanned === true) throw httpErr(403, "Tài khoản đã bị khóa.");
  if (acc.passHash !== h) { throttle(id, false); throw httpErr(401, "Sai mật khẩu."); }
  throttle(id, true);
  const session = { key, username: acc.username, name: acc.name, cls: acc.cls || "" };
  return { session, token: signToken({ k: key, u: acc.username, n: acc.name, h: acc.passHash.slice(0, 12) }) };
});
