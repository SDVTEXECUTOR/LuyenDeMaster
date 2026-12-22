/* POST /api/admin  (token admin)
   freeze            {key, xu, reward}                 đóng băng / gỡ đóng băng tài khoản
   friendcode_create {code, coins, maxUses}            tạo mã Xu tình bạn
   friendcode_delete {code}                            xoá mã Xu tình bạn
   terms_publish     {note}                            New Rules: bắt học sinh đồng ý điều khoản lại
   reports_list / report_dismiss {key}                 đoạn chat Masta gửi lên
   ban {key} · delete_account {key}                    khoá / xoá sạch 1 tài khoản */
import { handler, httpErr, authenticate, val, keyOf } from "./_lib.js";
import { purgeAccount } from "./_purge.js";
import { ADMIN_LIST } from "../js/config.js";

const codeKey = (c) => String(c || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);

/* khoá người dùng hợp lệ và không phải admin */
function target(raw) {
  const key = String(raw || "");
  if (!key || key.length > 120 || /[.#$\[\]\/]/.test(key)) throw httpErr(400, "Thiếu người dùng.");
  if (ADMIN_LIST.some((a) => key === keyOf(a.user) || key === keyOf(a.profile.username))) throw httpErr(403, "Không thể xử lý tài khoản admin.");
  return key;
}

export default handler(async (req, body, db) => {
  const me = await authenticate(req, db);
  if (!me.isAdmin) throw httpErr(403, "Chỉ admin.");
  switch (body.action) {
    case "freeze": {
      const key = String(body.key || ""); if (!key || key.length > 80 || /[.#$\[\]\/]/.test(key)) throw httpErr(400, "Thiếu người dùng.");
      const xu = body.xu === true, reward = body.reward === true;
      if (!xu && !reward) await db.ref("frozen/" + key).remove();
      else await db.ref("frozen/" + key).set({ xu, reward, at: Date.now(), by: String(me.username).slice(0, 60) });
      return { frozen: { xu, reward } };
    }
    case "friendcode_create": {
      const code = codeKey(body.code), coins = Math.floor(Number(body.coins)), max = Math.max(0, Math.min(100000, Math.floor(Number(body.maxUses) || 0)));
      if (!code) throw httpErr(400, "Tên mã chỉ dùng chữ không dấu, số, - và _");
      if (!(coins >= 1 && coins <= 500)) throw httpErr(400, "Xu mỗi người phải từ 1 đến 500");
      if (await val(db, "friendCodes/" + code)) throw httpErr(409, "Mã “" + code + "” đã tồn tại");
      await db.ref("friendCodes/" + code).set({ coins, maxUses: max, useCount: 0, createdAt: Date.now(), createdBy: String(me.username).slice(0, 60) });
      return { code, coins };
    }
    case "friendcode_delete": {
      const code = codeKey(body.code); if (!code) throw httpErr(400, "Thiếu mã.");
      await db.ref("friendCodes/" + code).remove(); await db.ref("friendCodeUsed/" + code).remove();
      return {};
    }
    case "terms_publish": {
      const note = String(body.note || "").trim().slice(0, 600);
      const tr = await db.ref("config/terms").transaction((c) => ({ v: (Number(c && c.v) || 0) + 1, at: Date.now(), note }));
      return { v: tr.snapshot.val().v };
    }
    case "reports_list": {
      const all = (await val(db, "aiReports")) || {};
      return { reports: Object.entries(all).map(([key, v]) => Object.assign({ key }, v)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 100) };
    }
    case "report_dismiss": await db.ref("aiReports/" + target(body.key)).remove(); return {};
    case "ban": {
      const key = target(body.key), acc = await val(db, "accounts/" + key);
      if (!acc) throw httpErr(404, "Không còn tài khoản này.");
      await db.ref("bans/" + encodeURIComponent(String(acc.username).toLowerCase()))
        .transaction((c) => ({ isBanned: true, violations: (Number(c && c.violations) || 0) + 1, timestamp: Date.now() }));
      await db.ref("aiReports/" + key).remove();
      return {};
    }
    case "delete_account": return purgeAccount(db, target(body.key));
    default: throw httpErr(400, "Hành động không hợp lệ.");
  }
});
