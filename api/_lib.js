/* api/_lib.js — phần dùng chung của các API (Vercel Node functions).
   Biến môi trường cần đặt trên Vercel (Settings → Environment Variables):
     SESSION_SECRET            chuỗi ngẫu nhiên ≥ 32 ký tự (ký token đăng nhập)
     FIREBASE_SERVICE_ACCOUNT  nội dung file JSON service account của Firebase (dán nguyên JSON, hoặc base64 của nó) */
import crypto from "node:crypto";
import { FIREBASE_CONFIG, ADMIN_LIST } from "../js/config.js";

export const TOKEN_TTL = 30 * 24 * 3600 * 1000;      // token sống 30 ngày
export const httpErr = (status, err) => Object.assign(new Error(err), { status });

/* ─── firebase-admin (khởi tạo lười; test có thể gắn globalThis.__LDM_DB__) ─── */
let _db = null;
export async function getDb() {
  if (globalThis.__LDM_DB__) return globalThis.__LDM_DB__;
  if (_db) return _db;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw httpErr(500, "Máy chủ chưa cấu hình FIREBASE_SERVICE_ACCOUNT.");
  let sa;
  try { sa = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")); }
  catch (e) { throw httpErr(500, "FIREBASE_SERVICE_ACCOUNT không phải JSON hợp lệ."); }
  const admin = (await import("firebase-admin")).default;
  if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(sa), databaseURL: FIREBASE_CONFIG.databaseURL });
  return (_db = admin.database());
}
export const val = async (db, path) => (await db.ref(path).once("value")).val();

/* ─── token đăng nhập: base64url(payload).HMAC ─── */
const b64u = (x) => Buffer.from(x).toString("base64url");
function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 24) throw httpErr(500, "Máy chủ chưa cấu hình SESSION_SECRET (≥ 24 ký tự).");
  return s;
}
const mac = (body) => crypto.createHmac("sha256", secret()).update(body).digest("base64url");
export function signToken(p) {
  const body = b64u(JSON.stringify(Object.assign({}, p, { exp: Date.now() + TOKEN_TTL })));
  return body + "." + mac(body);
}
export function verifyToken(t) {
  if (typeof t !== "string" || t.length > 2000) return null;
  const [body, sig] = t.split(".");
  if (!body || !sig) return null;
  const want = mac(body);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try { const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); return p && p.exp > Date.now() ? p : null; } catch (e) { return null; }
}

/* ─── danh tính ─── */
export const keyOf = (u) => encodeURIComponent(String(u).trim().toLowerCase()).replace(/[.#$\[\]]/g, "_");
export const pairId = (a, b) => [a, b].sort().join("|");
export const findAdmin = (u) => ADMIN_LIST.find((a) => a.user === String(u || "").trim().toLowerCase()) || null;

/* Xác thực 1 request: token hợp lệ + tài khoản còn tồn tại, chưa bị khoá, chưa đổi mật khẩu kể từ lúc cấp token.
   Trả {key, username, name, isAdmin} */
export async function authenticate(req, db) {
  const h = String(req.headers.authorization || "");
  const p = verifyToken(h.startsWith("Bearer ") ? h.slice(7) : "");
  if (!p) throw httpErr(401, "Phiên đăng nhập chưa có hoặc đã hết hạn. Hãy đăng xuất rồi đăng nhập lại.");
  if (p.a) {
    const ad = findAdmin(p.u);
    if (!ad || ad.passHash.slice(0, 12) !== p.h) throw httpErr(401, "Phiên admin không còn hợp lệ.");
    return { key: p.k, username: p.u, name: p.n, isAdmin: true };
  }
  const acc = await val(db, "accounts/" + p.k);
  if (!acc || String(acc.passHash || "").slice(0, 12) !== p.h) throw httpErr(401, "Phiên đăng nhập không còn hợp lệ. Hãy đăng nhập lại.");
  const ban = await val(db, "bans/" + encodeURIComponent(String(acc.username).toLowerCase()));
  if (ban && ban.isBanned === true) throw httpErr(403, "Tài khoản đã bị khóa.");
  return { key: p.k, username: acc.username, name: acc.name || acc.username, isAdmin: false };
}

/* ─── chống spam API: mỗi IP tối đa 600 yêu cầu/phút và body ≤ 200.000 ký tự. Đếm theo từng instance.
   Đây KHÔNG thay cho chống DDoS (phần đó do tường lửa Vercel lo). Mức cao để cả lớp dùng chung 1 mạng không bị chặn. ─── */
const RATE_MAX = 600, RATE_WINDOW = 60000, BODY_MAX = 200000, hits = new Map();
export function rateLimited(ip, now = Date.now()) {
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.at >= RATE_WINDOW) hits.delete(k);
  if (hits.size > 20000) hits.clear();                          // không để bộ nhớ phình vô hạn
  let r = hits.get(ip);
  if (!r || now - r.at >= RATE_WINDOW) hits.set(ip, r = { n: 0, at: now });
  return ++r.n > RATE_MAX;
}

/* ─── gói request/response ─── */
export function handler(fn) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      if (req.method !== "POST") throw httpErr(405, "Chỉ nhận POST.");
      const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "?";
      if (rateLimited(ip)) { res.setHeader("Retry-After", "60"); throw httpErr(429, "Bạn thao tác quá nhanh. Hãy thử lại sau 1 phút."); }
      if ((typeof req.body === "string" ? req.body : JSON.stringify(req.body || {})).length > BODY_MAX) throw httpErr(413, "Dữ liệu gửi lên quá lớn.");
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const out = await fn(req, body, await getDb());
      res.status(200).json(out || {});
    } catch (e) {
      const status = e && e.status ? e.status : 500;
      if (status >= 500) console.error("[api]", e);
      res.status(status).json({ err: status >= 500 && !e.status ? "Lỗi máy chủ." : e.message, dbg: status >= 500 && !e.status ? String((e && (e.code || e.name)) || "").slice(0, 60) : undefined });
    }
  };
}

/* ─── ngày theo giờ Việt Nam (UTC+7) ─── */
export const dayVN = (t = Date.now()) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);
export const dayStartVN = (t = Date.now()) => Date.parse(dayVN(t) + "T00:00:00+07:00");
export const dayOffsetVN = (off) => dayVN(Date.now() + off * 86400e3);

/* ─── sổ giao dịch + cộng Xu ─── */
export async function logTx(db, key, cur, delta, kind, note, bal) {
  const d = Math.round(Number(delta) || 0); if (!d || !key) return;
  try { await db.ref("txlog").push({ u: key, c: cur, d, b: bal == null ? null : Math.round(Number(bal) || 0), k: String(kind || "other").slice(0, 24), n: String(note || "").slice(0, 120), at: Date.now() }); } catch (e) {}
}
export async function frozenOf(db, key) { return (await val(db, "frozen/" + key)) || {}; }
export const blockedGain = (f) => !!(f && (f.xu || f.reward));
export const FROZEN_MSG = "Tài khoản đang bị tạm khoá nhận thưởng. Hãy liên hệ admin.";

/* Cộng Xu tình bạn cho key (n > 0). Bỏ qua (trả null) nếu đang bị đóng băng. */
export async function giveXu(db, key, n, kind, note) {
  if (blockedGain(await frozenOf(db, key))) return null;
  let before = 0;
  const tr = await db.ref("friendCoins/" + key).transaction((c) => { before = Number(c) || 0; return Math.max(0, Math.min(1000000, before + n)); });
  const after = Number(tr.snapshot.val()) || 0;
  await logTx(db, key, "xu", after - before, kind, note, after);
  return after;
}
