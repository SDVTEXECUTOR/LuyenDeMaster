/* POST /api/admin  (token admin)
   freeze            {key, xu, reward}                 đóng băng / gỡ đóng băng tài khoản
   friendcode_create {code, coins, maxUses}            tạo mã Xu tình bạn
   friendcode_delete {code}                            xoá mã Xu tình bạn
   terms_publish     {note, lu}                          New Rules: bắt học sinh đồng ý điều khoản lại
   reports_list / report_dismiss {key}                 đoạn chat Masta gửi lên
   ban {key} · delete_account {key}                    khoá / xoá sạch 1 tài khoản
   reset_password    {key, newPassword}                admin đặt lại mật khẩu cho 1 tài khoản (không cần biết mật khẩu cũ) */
import crypto from "node:crypto";
import { handler, httpErr, authenticate, val, keyOf } from "./_lib.js";
import { purgeAccount } from "./_purge.js";
import { ADMIN_LIST } from "../js/config.js";

const sha256 = (s) => crypto.createHash("sha256").update(String(s), "utf8").digest("hex");
const codeKey = (c) => String(c || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);

/* khoá người dùng hợp lệ; mặc định không đụng được tài khoản admin (allowAdmin: chỉ dùng cho Plus) */
function target(raw, allowAdmin) {
  const key = String(raw || "");
  if (!key || key.length > 120 || /[.#$\[\]\/]/.test(key)) throw httpErr(400, "Thiếu người dùng.");
  if (!allowAdmin && ADMIN_LIST.some((a) => key === keyOf(a.user) || key === keyOf(a.profile.username))) throw httpErr(403, "Không thể xử lý tài khoản admin.");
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
      const lu = typeof body.lu === "string" ? body.lu.trim().slice(0, 5000) : null;   /* không gửi = giữ nội dung cũ */
      const tr = await db.ref("config/terms").transaction((c) => ({ v: (Number(c && c.v) || 0) + 1, at: Date.now(), note, lu: lu === null ? String((c && c.lu) || "") : lu }));
      return { v: tr.snapshot.val().v };
    }
    case "settings_set": {
      if (!["requireCode", "quizReward", "daily", "masta"].includes(body.key)) throw httpErr(400, "Cài đặt không hợp lệ.");
      await db.ref("config/settings/" + body.key).set(body.value === true);
      return {};
    }
    case "plus_create": {   /* admin tự đặt tên (tự thêm PLUS-), để trống thì tạo ngẫu nhiên */
      const name = String(body.name || "").trim().toUpperCase().replace(/^PLUS-/, "") || crypto.randomBytes(5).toString("hex").toUpperCase();
      if (!/^[A-Z0-9_-]{3,20}$/.test(name)) throw httpErr(400, "Tên code từ 3 đến 20 ký tự: chữ không dấu, số, - hoặc _.");
      const code = "PLUS-" + name;
      if (await val(db, "plusCodes/" + code)) throw httpErr(409, "Code này đã có.");
      await db.ref("plusCodes/" + code).set({ createdAt: Date.now() });
      return { code };
    }
    case "plus_list": {
      const list = async (p) => Object.entries((await val(db, p)) || {}).map(([id, v]) => Object.assign({ id }, v));
      return { codes: await list("plusCodes"), reqs: await list("plusReqs"), users: await list("config/plus") };
    }
    case "plus_delete": {   /* xoá code + các yêu cầu đang chờ của code đó; ai đã được duyệt vẫn giữ Plus */
      const code = String(body.code || "");
      if (!/^PLUS-[A-Z0-9_-]{3,20}$/.test(code)) throw httpErr(400, "Code không hợp lệ.");
      for (const [k, v] of Object.entries((await val(db, "plusReqs")) || {})) if (v.code === code) await db.ref("plusReqs/" + k).remove();
      await db.ref("plusCodes/" + code).remove();
      return {};
    }
    case "plus_approve": {
      const key = target(body.key, true), req = await val(db, "plusReqs/" + key);
      if (!req) throw httpErr(404, "Không còn yêu cầu này.");
      await db.ref("config/plus/" + key).set({ at: Date.now(), code: req.code });
      await db.ref("plusReqs/" + key).remove();
      return {};
    }
    case "plus_reject": await db.ref("plusReqs/" + target(body.key, true)).remove(); return {};
    case "plus_revoke": await db.ref("config/plus/" + target(body.key, true)).remove(); return {};
    case "aikey_status": {
      const all = (await val(db, "secrets/geminiKeys")) || {}, bad = (await val(db, "secrets/aiKeyStatus")) || {};
      const old = await val(db, "secrets/geminiKey"); if (!Object.keys(all).length && old) all.k1 = old;
      return { slots: Array.from({ length: 10 }, (_, i) => { const id = "k" + (i + 1); return { n: i + 1, last4: all[id] ? String(all[id]).slice(-4) : "", error: all[id] && bad[id] ? bad[id] : null }; }) };
    }
    case "aikey_set": {   /* slot 1..10; key trống = xoá ô đó */
      const n = Number(body.slot), k = String(body.key || "").trim();
      if (!Number.isInteger(n) || n < 1 || n > 10) throw httpErr(400, "Ô key không hợp lệ.");
      if (k) {
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite", { headers: { "x-goog-api-key": k }, signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw httpErr(400, "Key không dùng được (Google trả lỗi " + r.status + ").");
      }
      const old = await val(db, "secrets/geminiKey");   /* chuyển key bản trước sang ô 1 */
      if (old) { if (!(await val(db, "secrets/geminiKeys/k1"))) await db.ref("secrets/geminiKeys/k1").set(old); await db.ref("secrets/geminiKey").remove(); }
      if (k) await db.ref("secrets/geminiKeys/k" + n).set(k); else await db.ref("secrets/geminiKeys/k" + n).remove();
      await db.ref("secrets/aiKeyStatus/k" + n).remove();
      await db.ref("config/settings/aiReady").set(Object.values((await val(db, "secrets/geminiKeys")) || {}).some(Boolean));
      return {};
    }
    case "reports_list": {
      const all = Object.assign({}, (await val(db, "aiReports")) || {});
      /* hộp thư dự phòng: học sinh tự ghi nên chưa được máy chủ xác thực */
      for (const [key, v] of Object.entries((await val(db, "aiInbox")) || {})) {
        if (all[key] && (all[key].at || 0) >= (v.at || 0)) continue;
        const acc = await val(db, "accounts/" + key);
        all[key] = { username: String((acc && acc.username) || key), name: String((acc && acc.name) || key), kind: String(v.kind || ""), at: Number(v.at) || 0, count: 1, unverified: true,
          messages: Object.values(v.messages || {}).slice(-10).map((m) => ({ q: String((m && m.q) || "").slice(0, 500), a: String((m && m.a) || "").slice(0, 500) })) };
      }
      return { reports: Object.entries(all).map(([key, v]) => Object.assign({ key }, v)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 100) };
    }
    case "report_dismiss": {
      const key = String(body.key || "");   /* bỏ qua được cả báo cáo thử của admin */
      if (!key || key.length > 120 || /[.#$\[\]\/]/.test(key)) throw httpErr(400, "Thiếu người dùng.");
      await db.ref("aiReports/" + key).remove(); await db.ref("aiInbox/" + key).remove();
      return {};
    }
    case "reset_password": {
      const key = target(body.key), acc = await val(db, "accounts/" + key);
      if (!acc) throw httpErr(404, "Không tìm thấy tài khoản.");
      const pw = String(body.newPassword || "");
      if (pw.length < 6 || pw.length > 200) throw httpErr(400, "Mật khẩu cần từ 6 ký tự.");
      await db.ref("accounts/" + key + "/passHash").set(sha256(pw));
      return { username: acc.username };
    }
    case "ban": {
      const key = target(body.key), acc = await val(db, "accounts/" + key);
      if (!acc) throw httpErr(404, "Không còn tài khoản này.");
      await db.ref("bans/" + encodeURIComponent(String(acc.username).toLowerCase()))
        .transaction((c) => ({ isBanned: true, violations: (Number(c && c.violations) || 0) + 1, timestamp: Date.now() }));
      await db.ref("aiReports/" + key).remove(); await db.ref("aiInbox/" + key).remove();
      return {};
    }
    case "delete_account": return purgeAccount(db, target(body.key));
    default: throw httpErr(400, "Hành động không hợp lệ.");
  }
});
