/* POST /api/report (token học sinh) {kind, messages:[{q,a}]}
   Masta gửi đoạn chat bị cảnh báo nhiều lần cho admin. Ghi vào aiReports/<key>: luật Firebase mặc định chặn đọc/ghi,
   nên chỉ máy chủ đụng được. Mỗi tài khoản 1 hồ sơ (gửi lại thì cập nhật). */
import { handler, httpErr, authenticate } from "./_lib.js";

const KINDS = ["18+", "CACUOC", "LUADAO"];
const cut = (s, n) => String(s == null ? "" : s).slice(0, n);

export default handler(async (req, body, db) => {
  const me = await authenticate(req, db);
  if (me.isAdmin) return {};
  const kind = KINDS.includes(body.kind) ? body.kind : null;
  const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-10)
    .map((m) => ({ q: cut(m && m.q, 500), a: cut(m && m.a, 500), at: Number(m && m.at) || Date.now() }));
  if (!kind || !messages.length) throw httpErr(400, "Thiếu nội dung.");
  await db.ref("aiReports/" + me.key).transaction((c) => ({
    username: cut(me.username, 60), name: cut(me.name, 60), kind, at: Date.now(), count: (Number(c && c.count) || 0) + 1, messages
  }));
  return { sent: true };
});
