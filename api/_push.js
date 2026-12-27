/* api/_push.js — gửi thông báo đẩy (Web Push). Khoá VAPID tự suy ra từ SESSION_SECRET nên không cần thêm biến môi trường.
   Đăng ký của từng thiết bị: secrets/push/<key>/<deviceId> = {sub, at} (chỉ máy chủ đọc được). */
import crypto from "node:crypto";
import webpush from "web-push";
import { val, httpErr } from "./_lib.js";

export function vapidKeys() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 24) throw httpErr(500, "Máy chủ chưa cấu hình SESSION_SECRET (≥ 24 ký tự).");
  const priv = crypto.createHmac("sha256", s).update("ldm-vapid-v1").digest();
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.setPrivateKey(priv);
  return { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: priv.toString("base64url") };
}

/* Chỉ chấp nhận máy chủ đẩy của trình duyệt thật, để máy chủ mình không bị lừa gọi tới địa chỉ lạ. */
export function validEndpoint(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.port && /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(u.hostname);
  } catch (e) { return false; }
}

/* Gửi tới mọi thiết bị của 1 người. Lỗi gửi không bao giờ làm hỏng thao tác chính. */
export async function pushTo(req, db, key, data) {
  try {
    const subs = (await val(db, "secrets/push/" + key)) || {};
    const devices = (await val(db, "secrets/devices/" + key)) || {};
    const k = vapidKeys();
    const options = { TTL: 3600, urgency: "high", timeout: 5000, vapidDetails: { subject: "https://" + (req.headers.host || "luyendemaster.vercel.app"), publicKey: k.publicKey, privateKey: k.privateKey } };
    await Promise.all(Object.entries(subs).map(async ([id, x]) => {
      if (!x || !x.sub || (devices[id] && devices[id].revokedAt)) return;
      try { await (globalThis.__LDM_PUSH__ || webpush.sendNotification.bind(webpush))(x.sub, JSON.stringify(data), options); }
      catch (e) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) await db.ref(`secrets/push/${key}/${id}`).remove();
        else console.warn("[push]", e && (e.statusCode || e.message));
      }
    }));
  } catch (e) { console.warn("[push]", e && e.message); }
}
