/* POST /api/invite — hệ thống mời bạn bè.
   Không cần token:
     check    {code}                                  xem mã mời / mã admin còn dùng được không (trả tên người mời)
     register {username,password,name,cls,code}       đăng ký có mã (mã mời hoặc mã admin LDM-XXXXX-XXXXX) — ĐÂY là nơi bắt buộc mã thật sự
   Cần token (Authorization: Bearer …):
     me       {}                                      link mời hiện tại + tiến độ x/10 + danh sách đã mời
     claim    {}                                      gọi sau khi làm xong 1 đề: trả thưởng LDM cho cả 2 bên (chỉ 1 lần, tự chống trùng)

   Firebase:
     invites/<chủ>            {cur, seq, used, name, username, list:{<keyNgườiĐược mời>:{n,at,paid}}}   ← cur là mã CÒN DÙNG ĐƯỢC, chỉ máy chủ đọc/ghi
     inviteCodes/<mã>         {owner, seq}                                                                ← tra mã → chủ, chỉ máy chủ
     invitedBy/<người được mời> {by, byName, log, at, paidInvitee, paidInviter}                            ← chỉ máy chủ
     inviteLog/<id>           {o,on,i,in,at,seq,pi,po,pat}   ← nhật ký cho admin xem, KHÔNG chứa mã nào còn dùng được */
import crypto from "node:crypto";
import { handler, httpErr, authenticate, val, keyOf, findAdmin, signToken, logTx, frozenOf } from "./_lib.js";
import { INVITE_MAX, INVITE_REWARD_INVITER, INVITE_REWARD_INVITEE, REGISTRATION_CODES_NODE } from "../js/config.js";

const ALPHA = "abcdefghijklmnopqrstuvwxyz0123456789";
const rand8 = () => Array.from({ length: 8 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join("");
export const newCode = (seq) => seq + "_" + rand8();
const INVITE_RE = /^\d{1,2}_[a-z0-9]{8}$/, ADMIN_RE = /^LDM-[A-Z0-9]{5}-[A-Z0-9]{5}$/;
const sha256 = (s) => crypto.createHash("sha256").update(String(s), "utf8").digest("hex");
const clean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);

/* Chấp nhận dán nguyên link (…/invite/ten/0_abcd1234) hoặc chỉ mã. Trả {kind:"invite"|"admin", code} hoặc null */
export function parseCode(raw) {
  let s = String(raw || "").trim();
  if (!s || s.length > 300) return null;
  if (s.includes("/")) s = s.split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop();
  try { s = decodeURIComponent(s); } catch (e) {}
  const up = s.toUpperCase();
  if (ADMIN_RE.test(up)) return { kind: "admin", code: up };
  const lo = s.toLowerCase();
  if (INVITE_RE.test(lo)) return { kind: "invite", code: lo };
  return null;
}

/* chống dò mã / spam đăng ký: theo IP, trong bộ nhớ từng instance */
const hits = new Map();
function limit(req, tag, max) {
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "?", id = tag + "|" + ip, now = Date.now();
  const r = hits.get(id) || { n: 0, at: now };
  if (now - r.at > 600000) { r.n = 0; r.at = now; }
  r.n++; hits.set(id, r);
  if (r.n > max) throw httpErr(429, "Thử quá nhiều lần. Hãy đợi vài phút rồi thử lại.");
}

/* LƯU Ý transaction của Firebase: lần chạy đầu hàm cập nhật có thể nhận null (chưa có dữ liệu trong bộ nhớ đệm).
   Trả undefined ở lần đó sẽ HỦY NGAY mà không hỏi máy chủ → muốn "không đổi" thì trả lại đúng `cur`;
   mọi cờ (ok…) phải đặt lại ở đầu MỖI lần chạy vì hàm có thể chạy lại với dữ liệu thật. */

/* ─── invites/<key>: tạo nếu chưa có, tự chữa lành nếu mất bản tra mã ─── */
async function ensureInvite(db, me) {
  await db.ref("invites/" + me.key).transaction((cur) => cur ? undefined : {
    cur: newCode(0), seq: 0, used: 0, name: me.name, username: me.username, createdAt: Date.now()
  });
  const rec = await val(db, "invites/" + me.key);
  if (rec.cur && !(await val(db, "inviteCodes/" + rec.cur)))
    await db.ref("inviteCodes/" + rec.cur).set({ owner: me.key, seq: Number(rec.seq) || 0 });
  return rec;
}

async function ensureProfile(db, key) {
  const now = Date.now();
  await db.ref("profiles/" + key).transaction((cur) => cur || {
    avatar: "🐱", avatarImg: "", bio: "", coins: 0, totalQuizzes: 0, loginCount: 1, streak: 1, lastLogin: now,
    bestScores: {}, achievements: {}, achievementDates: {}, recentActivity: [], createdAt: now
  });
}
export async function giveLdm(db, key, n, kind, note) {
  await ensureProfile(db, key);
  let before = 0;
  const tr = await db.ref(`profiles/${key}/coins`).transaction((c) => { before = Number(c) || 0; return Math.max(0, Math.min(1000000, before + n)); });
  const after = Number(tr.snapshot.val()) || 0;
  await logTx(db, key, "ldm", after - before, kind, note, after);
  return after;
}

/* ─── check ─── */
async function check(db, body) {
  const pc = parseCode(body.code);
  if (!pc) throw httpErr(400, "Mã không đúng định dạng.");
  if (pc.kind === "admin") {
    const c = await val(db, REGISTRATION_CODES_NODE + "/" + pc.code);
    if (!c) throw httpErr(404, "Mã không tồn tại.");
    if (c.used) throw httpErr(409, "Mã đã được sử dụng.");
    return { kind: "admin" };
  }
  const idx = await val(db, "inviteCodes/" + pc.code);
  const inv = idx && (await val(db, "invites/" + idx.owner));
  if (!inv || inv.cur !== pc.code) throw httpErr(409, "Link mời đã được dùng hoặc không còn hiệu lực.");
  return { kind: "invite", by: inv.name || inv.username || "một người bạn" };
}

/* ─── register ─── */
async function register(req, db, body) {
  limit(req, "reg", 20);
  const username = clean(body.username, 60), name = clean(body.name, 60), cls = clean(body.cls, 40), password = String(body.password || "");
  if (!username || !name || !password) throw httpErr(400, "Vui lòng nhập đầy đủ họ tên, tên đăng nhập và mật khẩu.");
  if (password.length < 6 || password.length > 200) throw httpErr(400, "Mật khẩu cần từ 6 ký tự.");
  if (findAdmin(username)) throw httpErr(409, "Tên đăng nhập đã tồn tại.");
  const key = keyOf(username);
  if (!key || key.length > 120) throw httpErr(400, "Tên đăng nhập không hợp lệ.");
  const pc = parseCode(body.code);
  if (!pc) throw httpErr(400, "Cần mã mời hoặc mã đăng ký hợp lệ.");

  /* kiểm tra mã trước để báo lỗi sớm (chưa tạo gì) */
  let owner = null, inv = null;
  if (pc.kind === "invite") {
    const idx = await val(db, "inviteCodes/" + pc.code);
    inv = idx && (await val(db, "invites/" + idx.owner));
    if (!inv || inv.cur !== pc.code) throw httpErr(409, "Link mời đã được dùng hoặc không còn hiệu lực.");
    owner = idx.owner;
    if (owner === key) throw httpErr(400, "Không thể tự dùng link mời của chính mình.");
  } else {
    const c = await val(db, REGISTRATION_CODES_NODE + "/" + pc.code);
    if (!c) throw httpErr(404, "Mã không tồn tại.");
    if (c.used) throw httpErr(409, "Mã đã được sử dụng.");
  }

  /* 1) giữ chỗ tên đăng nhập (nguyên tử) */
  const createdAt = Date.now(), passHash = sha256(password);
  const acc = { username, passHash, name, cls, createdAt };
  const made = await db.ref("accounts/" + key).transaction((cur) => cur === null ? acc : undefined);
  if (!made.committed) throw httpErr(409, "Tên đăng nhập đã tồn tại.");
  const rollback = () => db.ref("accounts/" + key).transaction((cur) => cur && cur.createdAt === createdAt && cur.passHash === passHash ? null : cur).catch(() => {});

  try {
    /* 2) dùng mã (nguyên tử): mã mời chỉ dùng được đúng 1 lần, xong tự đổi sang mã kế tiếp */
    if (pc.kind === "admin") {
      let ok = false;
      await db.ref(REGISTRATION_CODES_NODE + "/" + pc.code).transaction((cur) => {
        ok = false;
        if (!cur || cur.used) return cur;
        ok = true; return Object.assign({}, cur, { used: true, usedBy: username.slice(0, 100), usedAt: Date.now() });
      });
      if (!ok) throw httpErr(409, "Mã đã được sử dụng.");
    } else {
      let nextCode = null, seqUsed = 0, ok = false;
      await db.ref("invites/" + owner).transaction((cur) => {
        nextCode = null; ok = false;
        if (!cur || cur.cur !== pc.code || (Number(cur.used) || 0) >= INVITE_MAX) return cur;
        const used = (Number(cur.used) || 0) + 1, seq = (Number(cur.seq) || 0) + 1;
        seqUsed = Number(cur.seq) || 0; ok = true;
        const list = Object.assign({}, cur.list); list[key] = { n: name, at: Date.now(), paid: false };
        nextCode = used >= INVITE_MAX ? null : newCode(seq);
        return Object.assign({}, cur, { used, seq, cur: nextCode, list });
      });
      if (!ok) throw httpErr(409, "Link mời đã được dùng hoặc không còn hiệu lực.");
      if (nextCode) await db.ref("inviteCodes/" + nextCode).set({ owner, seq: seqUsed + 1 });
      const logRef = db.ref("inviteLog").push();
      await logRef.set({ o: owner, on: inv.name || inv.username || owner, i: key, in: name, at: Date.now(), seq: seqUsed, pi: false, po: false });
      await db.ref("invitedBy/" + key).set({ by: owner, byName: inv.name || inv.username || owner, log: logRef.key, at: Date.now(), paidInvitee: false, paidInviter: false });
    }
  } catch (e) { await rollback(); throw e; }

  const session = { key, username, name, cls };
  return { session, token: signToken({ k: key, u: username, n: name, h: passHash.slice(0, 12) }), invited: pc.kind === "invite" };
}

/* ─── me ─── */
async function me(db, who) {
  const rec = await ensureInvite(db, who), used = Number(rec.used) || 0;
  const list = Object.values(rec.list || {}).sort((a, b) => (a.at || 0) - (b.at || 0)).map((x) => ({ n: x.n, at: x.at, paid: !!x.paid }));
  const by = await val(db, "invitedBy/" + who.key);
  return {
    code: rec.cur || null, name: encodeURIComponent(who.username), used, max: INVITE_MAX, list,
    rewards: { inviter: INVITE_REWARD_INVITER, invitee: INVITE_REWARD_INVITEE },
    invitedBy: by ? { name: by.byName, paid: !!by.paidInvitee } : null
  };
}

/* ─── claim: người được mời làm xong đề đầu tiên → trả thưởng 1 lần ─── */
async function claim(db, who) {
  const by = await val(db, "invitedBy/" + who.key);
  if (!by) return { none: true };
  if (by.paidInvitee && by.paidInviter) return { done: true };
  const out = { done: false, invitee: 0, inviter: 0 };
  const flag = async (field) => { let ok = false; await db.ref(`invitedBy/${who.key}/${field}`).transaction((c) => { if (c === true) { ok = false; return c; } ok = true; return true; }); return ok; };
  const patchLog = (p) => by.log ? db.ref("inviteLog/" + by.log).update(p).catch(() => {}) : null;

  if (!by.paidInvitee && !(await frozenOf(db, who.key)).reward && (await flag("paidInvitee"))) {
    await giveLdm(db, who.key, INVITE_REWARD_INVITEE, "invite", "Được mời bởi " + by.byName);
    out.invitee = INVITE_REWARD_INVITEE; await patchLog({ pi: true, pat: Date.now() });
  }
  if (!by.paidInviter && !(await frozenOf(db, by.by)).reward && (await flag("paidInviter"))) {
    await giveLdm(db, by.by, INVITE_REWARD_INVITER, "invite", "Mời " + (who.name || who.username));
    out.inviter = INVITE_REWARD_INVITER; await patchLog({ po: true, pat: Date.now() });
    await db.ref(`invites/${by.by}/list/${who.key}/paid`).set(true).catch(() => {});
  }
  const now = await val(db, "invitedBy/" + who.key);
  out.done = !!(now && now.paidInvitee && now.paidInviter);
  return out;
}

export default handler(async (req, body, db) => {
  switch (body.action) {
    case "check": limit(req, "chk", 60); return check(db, body);
    case "register": return register(req, db, body);
    case "me": return me(db, await authenticate(req, db));
    case "claim": return claim(db, await authenticate(req, db));
    default: throw httpErr(400, "Hành động không hợp lệ.");
  }
});
