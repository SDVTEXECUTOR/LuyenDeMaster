/* POST /api/account (token): đổi mật khẩu có mã xác thực + quản lý thiết bị. Dữ liệu ở secrets/ (chỉ máy chủ đọc được). */
import crypto from "node:crypto";
import { handler, httpErr, authenticate, val, signToken, verifyToken } from "./_lib.js";

const sha = (s) => crypto.createHash("sha256").update(String(s), "utf8").digest("hex");
const TEN_MIN = 10 * 60 * 1000;

export default handler(async (req, body, db) => {
  const me = await authenticate(req, db);
  if (me.isAdmin) throw httpErr(400, "Tài khoản admin không dùng chức năng này.");
  const token = verifyToken(String(req.headers.authorization || "").slice(7));
  const codeRef = "secrets/pwCodes/" + me.key, devRef = "secrets/devices/" + me.key;
  switch (body.action) {
    case "pw_code": {
      const old = await val(db, codeRef);
      if (old && Date.now() - old.at < 60000) throw httpErr(429, "Đợi 1 phút rồi gửi lại.");
      await db.ref(codeRef).set({ code: String(crypto.randomInt(100000, 1000000)), at: Date.now(), tries: 0 });
      return {};
    }
    case "pw_inbox": {
      const c = await val(db, codeRef);
      return c && Date.now() - c.at < TEN_MIN ? { code: c.code, at: c.at } : {};
    }
    case "pw_change": {
      const next = String(body.next || "");
      if (next.length < 4 || next.length > 200) throw httpErr(400, "Mật khẩu mới phải từ 4 ký tự.");
      const c = await val(db, codeRef);
      if (!c || Date.now() - c.at > TEN_MIN || c.tries >= 5) throw httpErr(400, "Mã đã hết hạn, hãy gửi mã mới.");
      const acc = await val(db, "accounts/" + me.key);
      if (acc.passHash !== sha(body.old) || c.code !== String(body.code || "").trim()) {
        await db.ref(codeRef + "/tries").set((c.tries || 0) + 1);
        throw httpErr(400, "Mật khẩu hiện tại hoặc mã xác thực không đúng.");
      }
      const passHash = sha(next);
      await db.ref("accounts/" + me.key + "/passHash").set(passHash);
      await db.ref(codeRef).remove();
      await db.ref("profiles/" + me.key + "/mail").push({ title: "🔐 Mật khẩu vừa được đổi", body: "Nếu không phải bạn, hãy báo admin ngay.", at: Date.now(), read: false });
      return { token: signToken({ k: me.key, u: token.u, n: token.n, h: passHash.slice(0, 12) }) };
    }
    case "device_ping": {
      const id = String(body.id || "");
      if (!/^[a-z0-9-]{8,40}$/i.test(id)) throw httpErr(400, "Thiết bị không hợp lệ.");
      const d = await val(db, devRef + "/" + id), issued = token.exp - (signTTL());
      if (d && d.revokedAt && issued <= d.revokedAt) return { revoked: true };
      await db.ref(devRef + "/" + id).set({ name: String(body.name || "Thiết bị").slice(0, 60), first: (d && d.first) || Date.now(), last: Date.now() });
      return {};
    }
    case "devices":
      return { devices: Object.entries((await val(db, devRef)) || {}).filter(([, d]) => !d.revokedAt).map(([id, d]) => ({ id, name: d.name, first: d.first, last: d.last })).sort((a, b) => b.last - a.last) };
    case "device_remove": {
      const id = String(body.id || "");
      if (!/^[a-z0-9-]{8,40}$/i.test(id)) throw httpErr(400, "Thiết bị không hợp lệ.");
      await db.ref(devRef + "/" + id + "/revokedAt").set(Date.now());
      return {};
    }
    default: throw httpErr(400, "Yêu cầu không hợp lệ.");
  }
});
function signTTL() { const t = verifyToken(signToken({})); return t.exp - Date.now(); }
