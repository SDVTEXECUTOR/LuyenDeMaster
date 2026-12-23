/* POST /api/summon  (Authorization: Bearer <token>)
   action "me"    lấy mã riêng (lần đầu vào sẽ được cấp mã)
   action "roll"  triệu hồi UCI-01.
   OPEN = false (đang demo): chỉ admin quay, quay bao nhiêu lần cũng được và KHÔNG lưu → khi mở thật chưa ai mất lượt.
   OPEN = true: mỗi tài khoản 1 lần, lưu tại summons/<key>/uci01 (trình duyệt không ghi được). */
import crypto from "node:crypto";
import { handler, httpErr, authenticate, val } from "./_lib.js";

/* Tỉ lệ theo phần 100.000 (tổng đúng 100.000). Khớp bảng TIERS ở js/summon.js */
export const OPEN = false;
export const ODDS = [
  ["mortal", 55000, ["Làng Sớm", "Trời Chiều", "Giấy Cổ"]],
  ["spirit", 27000, ["Đom Đóm", "Rừng Sương", "Suối Linh"]],
  ["arcane", 12000, ["Trận Pháp", "Thư Viện Phép", "Pha Lê Xanh"]],
  ["mystic", 4500, ["Foxfire", "Trăng Máu", "Đền Anh Đào"]],
  ["ethereal", 1300, ["Galaxy", "Cực Quang", "Cung Trăng"]],
  ["immortal", 199, ["Phượng Hoàng Niết Bàn", "Long Cung", "Thiên Môn"]],
  ["primordial", 1, ["Hỗn Độn Sơ Khai", "Sáng Thế Long"]]
];
export function roll(n = crypto.randomInt(100000), pick = (k) => crypto.randomInt(k)) {
  for (const [tier, w, themes] of ODDS) {
    if (n < w) return { tier, theme: themes[pick(themes.length)] };
    n -= w;
  }
  throw new Error("ODDS");
}

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 8 }, () => ABC[crypto.randomInt(ABC.length)]).join("");

async function ensureRecord(db, key) {
  const path = `summons/${key}/uci01`;
  const old = await val(db, path);
  if (old && old.code) return old;
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    let mine = false;
    await db.ref("summonCodes/" + code).transaction((cur) => { mine = !cur; return cur || { u: key, at: Date.now() }; });
    if (!mine) continue;                                       // trùng mã → sinh mã khác
    const tr = await db.ref(path).transaction((cur) => cur || { code, createdAt: Date.now() });
    const rec = tr.snapshot.val();
    if (rec.code !== code) await db.ref("summonCodes/" + code).remove();   // tab khác tạo trước
    return rec;
  }
  throw httpErr(503, "Chưa cấp được mã, hãy thử lại.");
}

export default handler(async (req, body, db) => {
  const me = await authenticate(req, db);
  const action = String(body.action || "me");
  if (action !== "me" && action !== "roll") throw httpErr(400, "Yêu cầu không hợp lệ.");
  if (action === "roll" && !OPEN && !me.isAdmin) throw httpErr(403, "Sự kiện chưa mở.");
  let rec = await ensureRecord(db, me.key), demo = null;
  if (action === "roll" && !OPEN) demo = roll();               // demo: không lưu
  else if (action === "roll" && !rec.tier) {
    const got = roll();
    const tr = await db.ref(`summons/${me.key}/uci01`).transaction((cur) => (cur && cur.tier) ? cur : Object.assign({}, cur || rec, got, { at: Date.now() }));
    rec = tr.snapshot.val();
  }
  const prof = (await val(db, "profiles/" + me.key)) || {};
  return {
    code: rec.code,
    result: demo || (OPEN && rec.tier ? { tier: rec.tier, theme: rec.theme, at: rec.at } : null),
    user: { name: me.name, username: me.username, avatar: prof.avatar || "🧑‍🎓", avatarImg: prof.avatarImg || "" },
    isAdmin: !!me.isAdmin
  };
});
