/* POST /api/account (token): đổi mật khẩu có xác nhận trong hòm thư + quản lý thiết bị. Dữ liệu ở secrets/ (chỉ máy chủ đọc được). */
import crypto from "node:crypto";
import { handler, httpErr, authenticate, val, signToken, verifyToken } from "./_lib.js";
import { pushTo } from "./_push.js";

const sha = (s) => crypto.createHash("sha256").update(String(s), "utf8").digest("hex");
const TEN_MIN = 10 * 60 * 1000;

export default handler(async (req, body, db) => {
  const me = await authenticate(req, db);
  if (me.isAdmin) throw httpErr(400, "Tài khoản admin không dùng chức năng này.");
  const token = verifyToken(String(req.headers.authorization || "").slice(7));
  const reqRef = "secrets/pwReq/" + me.key, failRef = "secrets/pwFail/" + me.key, devRef = "secrets/devices/" + me.key;
  const fresh = (r) => r && Date.now() - r.at < TEN_MIN;
  switch (body.action) {
    case "pw_request": {                                   // bước 1: đúng mật khẩu cũ → gửi yêu cầu xác nhận vào hòm thư
      const f = (await val(db, failRef)) || { n: 0, at: 0 };
      const recent = Date.now() - f.at < TEN_MIN;
      if (recent && f.n >= 5) throw httpErr(429, "Sai quá nhiều lần. Hãy thử lại sau 10 phút.");
      const acc = await val(db, "accounts/" + me.key);
      if (acc.passHash !== sha(body.old)) {
        await db.ref(failRef).set({ n: recent ? f.n + 1 : 1, at: Date.now() });
        throw httpErr(400, "Mật khẩu hiện tại không đúng.");
      }
      await db.ref(failRef).remove();
      const old = await val(db, reqRef);
      if (old && Date.now() - old.at < 30000) throw httpErr(429, "Đợi 30 giây rồi gửi lại.");
      const id = crypto.randomUUID(), ticket = crypto.randomBytes(24).toString("base64url");
      const name = String(body.name || "Thiết bị lạ").slice(0, 60);
      await db.ref(reqRef).set({ id, ticket, name, at: Date.now(), status: "pending", h: acc.passHash.slice(0, 12) });
      await pushTo(req, db, me.key, { title: "🔐 Xác nhận đổi mật khẩu", body: name + " muốn đổi mật khẩu. Bạn có đồng ý không?", url: "/?mail=1", tag: "pw" });
      return { id, ticket };
    }
    case "pw_inbox": {                                     // hòm thư đọc yêu cầu đang có (không trả ticket)
      const r = await val(db, reqRef);
      return fresh(r) ? { req: { id: r.id, name: r.name, at: r.at, status: r.status } } : {};
    }
    case "pw_answer": {
      const r = await val(db, reqRef);
      if (!fresh(r) || r.id !== body.id || r.status !== "pending") throw httpErr(400, "Yêu cầu đã hết hạn hoặc đã được trả lời.");
      const status = body.approve === true ? "approved" : "denied";
      await db.ref(reqRef + "/status").set(status);
      return { status };
    }
    case "pw_status": {
      const r = await val(db, reqRef);
      return { status: fresh(r) && r.ticket === body.ticket ? r.status : "expired" };
    }
    case "pw_change": {                                    // bước 2: chỉ nơi gửi yêu cầu (giữ ticket) mới đặt được mật khẩu mới
      const next = String(body.next || "");
      if (next.length < 4 || next.length > 200) throw httpErr(400, "Mật khẩu mới phải từ 4 ký tự.");
      const r = await val(db, reqRef);
      const acc = await val(db, "accounts/" + me.key);
      if (!fresh(r) || r.ticket !== body.ticket || r.h !== acc.passHash.slice(0, 12)) throw httpErr(400, "Yêu cầu đã hết hạn, hãy gửi lại.");
      if (r.status !== "approved") throw httpErr(403, "Bạn chưa đồng ý trong hòm thư.");
      const passHash = sha(next);
      if (passHash === acc.passHash) throw httpErr(400, "Mật khẩu mới phải khác mật khẩu cũ.");
      await db.ref("accounts/" + me.key + "/passHash").set(passHash);
      await db.ref(reqRef).remove();
      await db.ref("profiles/" + me.key + "/mail").push({ title: "🔐 Mật khẩu vừa được đổi", body: "Nếu không phải bạn, hãy báo admin ngay.", at: Date.now(), read: false });
      await pushTo(req, db, me.key, { title: "🔐 Mật khẩu vừa được đổi", body: "Nếu không phải bạn, hãy báo admin ngay.", url: "/?mail=1", tag: "pw" });
      /* các máy khác bị đăng xuất vì token cũ → gỡ luôn đăng ký thông báo của chúng */
      for (const d of Object.keys((await val(db, "secrets/push/" + me.key)) || {}))
        if (d !== body.device) await db.ref(`secrets/push/${me.key}/${d}`).remove();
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
      await db.ref(`secrets/push/${me.key}/${id}`).remove();
      return {};
    }
    default: throw httpErr(400, "Yêu cầu không hợp lệ.");
  }
});
function signTTL() { const t = verifyToken(signToken({})); return t.exp - Date.now(); }
