/* POST /api/admin  (token admin)
   freeze            {key, xu, reward}                 đóng băng / gỡ đóng băng tài khoản
   friendcode_create {code, coins, maxUses}            tạo mã Xu tình bạn
   friendcode_delete {code}                            xoá mã Xu tình bạn */
import { handler, httpErr, authenticate, val } from "./_lib.js";

const codeKey = (c) => String(c || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);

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
    default: throw httpErr(400, "Hành động không hợp lệ.");
  }
});
