/* POST /api/xu  (Authorization: Bearer <token>)
   action "gift"      {peer}                  nhận quà Xu tình bạn hôm nay với 1 người bạn
   action "code"      {peer, code}            nhập mã Xu tình bạn (/use) — cả hai cùng nhận
   action "challenge" {ref, id, s, ms}        nộp kết quả thách đấu (ref = "pair~id")
   Mọi lần cộng Xu đều chạy ở đây bằng quyền admin của Firebase; trình duyệt không còn được tự cộng. */
/* LƯU Ý transaction Firebase: lần chạy đầu hàm cập nhật có thể nhận null (chưa có cache); trả undefined khi đó sẽ HUỶ NGAY không hỏi máy chủ,
   và hàm có thể chạy lại với dữ liệu thật → mọi cờ phải đặt lại ở đầu mỗi lần chạy, "không đổi" thì trả lại đúng `cur`. */
import { handler, httpErr, authenticate, val, pairId, dayVN, dayStartVN, dayOffsetVN, giveXu, logTx, frozenOf, blockedGain, FROZEN_MSG } from "./_lib.js";

const GIFT_COINS = 5, GIFT_MAX = 20, MAX_CODE_COINS = 500, CH_WIN = 10, CH_TIE = 3, TTL = 24 * 3600e3;
const CH_DAY_CAP = 10;                              // tối đa 10 lần nhận thưởng thách đấu / người / ngày
const CH_PAIR_CAP = 3;                              // tối đa 3 lần / cặp bạn / ngày (chặn lập 2 nick tự đấu nhau)
const codeKey = (c) => String(c || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);
const streakBonus = (n) => Math.max(0, Math.min(5, (n || 1) - 1));
/* Mốc chuỗi: chạm đúng ngày thứ N thì mỗi người nhận thêm số xu này (khớp FRIEND_STREAK_MILESTONES ở messenger/data.js) */
export const FRIEND_STREAK_MILESTONES = { 7: 20, 14: 40, 30: 100 };
export const streakMilestone = (n) => FRIEND_STREAK_MILESTONES[n] || 0;

/* Mục tiêu số tin nhắn trong ngày của 1 cặp: cố định theo (cặp, ngày) để máy chủ tự tính, khách không sửa được. Khớp giftTarget() ở messenger/data.js */
export function giftTarget(pair, day) {
  let h = 2166136261; const s = pair + "|" + day;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return 1 + (h % GIFT_MAX);
}

async function areFriends(db, a, b) { return !!(await val(db, `friends/${a}/${b}`)) && !!(await val(db, `friends/${b}/${a}`)); }
const needPeer = (p, me) => { p = String(p || ""); if (!p || p === me || p.length > 80) throw httpErr(400, "Thiếu người bạn."); return p; };

async function gift(db, m, body) {
  const peer = needPeer(body.peer, m.key);
  if (blockedGain(await frozenOf(db, m.key))) throw httpErr(403, FROZEN_MSG);
  if (!(await areFriends(db, m.key, peer))) throw httpErr(403, "Chỉ nhận quà với bạn bè.");
  const pair = pairId(m.key, peer), day = dayVN(), target = giftTarget(pair, day);
  /* đếm tin THẬT trong ngày (không tính tin hệ thống) — hai bên phải cùng nhắn */
  const msgs = (await val(db, `chats/${pair}/msgs`)) || {}, since = dayStartVN(), by = {}; let n = 0;
  for (const x of Object.values(msgs)) if (x && !x.sys && x.at >= since) { n++; by[x.f] = (by[x.f] || 0) + 1; }
  if (!(n >= target && by[m.key] >= 1 && by[peer] >= 1)) return { coins: 0, streak: 0, bonus: 0, notReady: true };
  let first = false;
  await db.ref(`giftClaims/${pair}/${m.key}`).transaction((cur) => { first = false; if (cur === day) return cur; first = true; return day; });
  if (!first) return { coins: 0, streak: 0, bonus: 0 };
  db.ref(`gifts/${pair}`).once("value").then((s) => { const g = s.val(); if (g && g.day === day) return db.ref(`gifts/${pair}/c/${m.key}`).set(true); }).catch(() => {});
  let st = 1;
  await db.ref("streaks/" + pair).transaction((cur) => {
    cur = cur || { n: 0, last: "" };
    if (cur.last === day) { st = cur.n; return cur; }
    st = cur.last === dayOffsetVN(-1) ? (cur.n || 0) + 1 : 1; return { last: day, n: st };
  });
  const bonus = streakBonus(st), milestone = streakMilestone(st), coins = GIFT_COINS + bonus + milestone;
  await giveXu(db, m.key, coins, "friend_gift", "Quà bạn bè, chuỗi " + st + " ngày" + (milestone ? " (mốc +" + milestone + ")" : "") + " · với " + peer);
  return { coins, streak: st, bonus, milestone };
}

async function useCode(db, m, body) {
  const peer = needPeer(body.peer, m.key), code = codeKey(body.code);
  if (!code) return { err: "Hãy nhập mã. Ví dụ: /use tinhbandieuki" };
  if (blockedGain(await frozenOf(db, m.key))) return { err: FROZEN_MSG };
  if (blockedGain(await frozenOf(db, peer))) return { err: "Bạn của bạn đang bị tạm khoá nhận thưởng, chưa dùng mã được." };
  if (!(await areFriends(db, m.key, peer))) return { err: "Chỉ dùng được mã với bạn bè. Hãy kết bạn trước nhé." };
  const c = await val(db, "friendCodes/" + code);
  if (!c) return { err: "Mã “" + code + "” không tồn tại hoặc đã bị xoá." };
  const coins = Math.max(0, Math.min(MAX_CODE_COINS, Number(c.coins) || 0));
  if (!coins) return { err: "Mã này chưa có phần thưởng." };
  const pair = pairId(m.key, peer);
  if (await val(db, `friendCodeUsed/${code}/${pair}`)) return { err: "Hai bạn đã dùng mã này rồi." };
  let slot = false;
  await db.ref("friendCodes/" + code).transaction((cur) => {
    slot = false;
    if (!cur) return cur;
    const max = Number(cur.maxUses) || 0, n = Number(cur.useCount) || 0;
    if (max > 0 && n >= max) return cur;
    cur.useCount = n + 1; slot = true; return cur;
  });
  if (!slot) return { err: "Mã này đã hết lượt dùng." };
  let first = false;
  await db.ref(`friendCodeUsed/${code}/${pair}`).transaction((cur) => { first = false; if (cur) return cur; first = true; return { at: Date.now(), by: m.key }; });
  if (!first) {
    await db.ref("friendCodes/" + code).transaction((cur) => { if (cur) cur.useCount = Math.max(0, (Number(cur.useCount) || 1) - 1); return cur; }).catch(() => {});
    return { err: "Hai bạn đã dùng mã này rồi." };
  }
  await giveXu(db, m.key, coins, "friend_code", code + " · cùng " + peer);
  await giveXu(db, peer, coins, "friend_code", code + " · cùng " + m.key);
  return { ok: true, coins, code };
}

async function challenge(db, m, body) {
  const [pair, id] = String(body.ref || "").split("~");
  if (!pair || !id || pair.length > 170 || id.length > 40 || /[.#$\[\]\/]/.test(id)) return { out: null };
  const keys = pair.split("|");
  if (keys.length !== 2 || !keys.includes(m.key)) throw httpErr(403, "Thách đấu này không phải của bạn.");
  const other = keys.find((k) => k !== m.key);
  if (!(await areFriends(db, m.key, other))) throw httpErr(403, "Chỉ thách đấu với bạn bè.");
  const s = Math.round(Number(body.s)), ms = Math.round(Number(body.ms)), exId = String(body.id || "").slice(0, 40);
  if (!(s >= 0 && s <= 1000) || !(ms >= 0 && ms <= 6 * 3600e3) || !exId) throw httpErr(400, "Kết quả không hợp lệ.");
  let out = null;
  const tr = await db.ref(`challenges/${pair}/${id}`).transaction((cur) => {
    out = null;
    if (!cur || cur.b || !cur.a || cur.a.key === m.key || cur.a.key !== other || cur.id !== exId || Date.now() - cur.at > 2 * TTL) return cur;
    const b = { key: m.key, n: m.name, s, ms };
    cur.b = b; cur.res = (b.s === cur.a.s && b.ms === cur.a.ms) ? "tie" : (b.s > cur.a.s || (b.s === cur.a.s && b.ms < cur.a.ms) ? "b" : "a");
    out = cur; return cur;
  });
  if (!tr.committed || !out) return { out: null };
  /* hạn mức: mỗi người / ngày và mỗi cặp / ngày — vượt thì vẫn ghi kết quả nhưng không có xu */
  const day = dayVN(), allowed = {};
  const take = async (path, cap) => { let ok = false; await db.ref(path).transaction((cur) => { ok = false; cur = cur || { day, n: 0 }; if (cur.day !== day) cur = { day, n: 0 }; if (cur.n >= cap) return cur; cur.n++; ok = true; return cur; }); return ok; };
  const pairOk = await take(`rewardCaps/pair/${pair}`, CH_PAIR_CAP);
  for (const k of [out.a.key, out.b.key]) allowed[k] = pairOk && (await take(`rewardCaps/user/${k}`, CH_DAY_CAP));
  const pay = async (k, n, note) => { if (allowed[k]) await giveXu(db, k, n, "challenge", note); };
  if (out.res === "tie") { await pay(out.a.key, CH_TIE, "Hoà " + out.id); await pay(out.b.key, CH_TIE, "Hoà " + out.id); }
  else await pay(out.res === "a" ? out.a.key : out.b.key, CH_WIN, "Thắng " + out.id);
  return { out: { res: out.res, a: out.a, b: out.b }, capped: !allowed[m.key] };
}

/* 🪙 Thưởng làm bài: từ QUIZ_MIN điểm, tối đa QUIZ_DAY_CAP lần / ngày (giờ VN). Bộ đếm ở rewardCaps/ nên trình duyệt không sửa được. */
const QUIZ_MIN = 2, QUIZ_DAY_CAP = 35;
const quizUsed = (c, day) => (c && c.day === day ? Number(c.n) || 0 : 0);
async function quizStatus(db, m) {
  return { used: quizUsed(await val(db, "rewardCaps/quiz/" + m.key), dayVN()), cap: QUIZ_DAY_CAP };
}
async function quiz(db, m, body) {
  const score = Number(body.score);
  if (!(score >= 0 && score <= 10)) throw httpErr(400, "Điểm không hợp lệ.");
  if (score < QUIZ_MIN) return { earned: 0, reason: "Cần từ " + QUIZ_MIN + " điểm mới được thưởng LDM." };
  if ((await frozenOf(db, m.key)).reward) return { earned: 0, reason: FROZEN_MSG };
  if ((await val(db, "config/settings/quizReward")) === false) return { earned: 0, reason: "Thưởng làm bài đang tạm tắt." };
  const day = dayVN(); let ok = false, used = 0;
  await db.ref("rewardCaps/quiz/" + m.key).transaction((c) => {
    used = quizUsed(c, day); ok = used < QUIZ_DAY_CAP;
    if (ok) used++;
    return { day, n: used };
  });
  if (!ok) return { earned: 0, used, cap: QUIZ_DAY_CAP, reason: "Hôm nay bạn đã nhận đủ " + QUIZ_DAY_CAP + " lần thưởng. Mai làm tiếp nhé!" };
  const earned = score === 10 ? 50 : 10;
  let before = 0;
  const tr = await db.ref(`profiles/${m.key}/coins`).transaction((c) => { before = Number(c) || 0; return Math.min(1000000, before + earned); });
  const balance = Number(tr.snapshot.val()) || 0;
  await logTx(db, m.key, "ldm", balance - before, "quiz", "Điểm " + score + "/10", balance);
  return { earned, balance, used, cap: QUIZ_DAY_CAP };
}

/* 💎 Code Plus: admin tạo riêng, dùng 1 lần. plusCodes/ chỉ máy chủ đọc được; config/plus/<key> trình duyệt chỉ đọc. */
async function plusRedeem(db, m, body) {
  const code = String(body.code || "").trim().toUpperCase();
  if (!/^PLUS-[A-F0-9]{10}$/.test(code)) return { err: "Code Plus có dạng PLUS-XXXXXXXXXX." };
  if (await val(db, "config/plus/" + m.key)) return { err: "Tài khoản của bạn đã là Plus." };
  let ok = false;
  await db.ref("plusCodes/" + code).transaction((c) => {
    ok = false;
    if (!c || c.usedBy || (c.forUser && c.forUser !== m.key)) return c;
    ok = true; return Object.assign({}, c, { usedBy: m.key, usedAt: Date.now() });
  });
  if (!ok) return { err: "Code không đúng, đã dùng, hoặc không dành cho tài khoản này." };
  await db.ref("config/plus/" + m.key).set({ at: Date.now(), code });
  return { plus: true };
}

export default handler(async (req, body, db) => {
  const m = await authenticate(req, db);
  switch (body.action) {
    case "quiz": return quiz(db, m, body);
    case "quiz_status": return quizStatus(db, m);
    case "plus_redeem": return plusRedeem(db, m, body);
    case "gift": return gift(db, m, body);
    case "code": return useCode(db, m, body);
    case "challenge": return challenge(db, m, body);
    default: throw httpErr(400, "Hành động không hợp lệ.");
  }
});
