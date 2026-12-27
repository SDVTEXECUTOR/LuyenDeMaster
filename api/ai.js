/* POST /api/ai (token) {contents} → {reply}. Key Gemini do admin lưu ở secrets/geminiKey (chỉ máy chủ đọc được). */
import { handler, httpErr, authenticate, val, dayVN, keyOf } from "./_lib.js";
import { pushTo } from "./_push.js";
import { ADMIN_LIST } from "../js/config.js";

const MODEL = "gemini-3.5-flash-lite", DAY_CAP = 100;   // chặn gọi thẳng API để xài chùa
const SYSTEM = "Bạn là Masta AI, trợ lý học tập cho học sinh lớp 9 ở Việt Nam. Thân thiện, xưng \"mình\", gọi học sinh là \"bạn\". Trả lời tiếng Việt, đúng điều được hỏi, ngắn gọn dễ hiểu. Không dùng LaTeX, viết công thức bằng ký tự thường (x^2, √, phân số dạng a/b). Khi giải thích câu sai: chỉ ra vì sao đáp án đúng là đúng, vì sao lựa chọn của bạn ấy sai, rồi cho một mẹo nhớ. Nếu thấy đáp án trong đề có vẻ sai thì nói rõ. Không chắc thì nói là chưa chắc. Từ chối nội dung nguy hại hoặc không phù hợp với lứa tuổi. Không bao giờ đưa hay đoán mã quà tặng (giftcode) của web, bảo bạn ấy xem thông báo. Code đặt trong khối ``` ghi đúng tên ngôn ngữ."
  + " Nếu tin mới nhất của bạn ấy đòi hoặc thúc giục nội dung khiêu dâm 18+, cá cược cờ bạc, hoặc cách lừa đảo người khác: từ chối ngắn gọn, và dòng đầu tiên chỉ ghi đúng một thẻ [[CANHBAO:18+]], [[CANHBAO:CACUOC]] hoặc [[CANHBAO:LUADAO]]."
  + " KHÔNG gắn thẻ khi hỏi kiến thức trong bài học, sức khoẻ, giới tính, tác hại hay cách phòng tránh, hoặc khi bạn ấy đang bị lừa, bị quấy rối và cần giúp."
  + " Nếu bạn ấy đang gặp nguy hiểm, bị quấy rối hoặc muốn tự làm đau mình: quan tâm, khuyên nói ngay với người lớn tin cậy hoặc gọi 111.";

const REST = 10 * 60 * 1000;
async function loadKeys(db) {
  const all = (await val(db, "secrets/geminiKeys")) || {}, out = [];
  for (let i = 1; i <= 10; i++) if (all["k" + i]) out.push({ id: "k" + i, n: i, key: all["k" + i] });
  if (!out.length) { const old = await val(db, "secrets/geminiKey"); if (old) out.push({ id: "k1", n: 1, key: old }); }   // key lưu từ bản trước
  return out;
}
/* báo vào hòm thư admin, chỉ 1 lần cho tới khi key chạy lại hoặc được thay */
async function tellAdmins(req, db, k, status) {
  const why = status === 429 ? "hết lượt (429)" : "bị Google từ chối (" + status + ")";
  for (const a of ADMIN_LIST) {
    const u = keyOf(a.user);
    if (!(await val(db, "profiles/" + u + "/avatar"))) continue;
    await db.ref("profiles/" + u + "/mail").push({ title: "⚠️ API key số " + k.n + " đang lỗi", body: "Key số " + k.n + " (••••" + String(k.key).slice(-4) + ") " + why + ". Masta đã thử chuyển sang key khác. Vào Admin → Cài đặt để kiểm tra.", at: Date.now(), read: false });
    await pushTo(req, db, u, { title: "⚠️ API key số " + k.n + " đang lỗi", body: "Vào Admin → Cài đặt để kiểm tra.", url: "/?mail=1", tag: "aikey-" + k.n });
  }
}

export default handler(async (req, body, db) => {
  const me = await authenticate(req, db);
  if ((await val(db, "config/settings/masta")) === false) throw httpErr(403, "Masta đang tạm tắt.");
  const keys = await loadKeys(db);
  if (!keys.length) throw httpErr(503, "Admin chưa cài API key cho Masta.");
  const contents = (Array.isArray(body.contents) ? body.contents : []).slice(-8).map((c) => ({
    role: c && c.role === "model" ? "model" : "user",
    parts: [{ text: String((c && c.parts && c.parts[0] && c.parts[0].text) || "").slice(0, 10000) }]
  }));
  if (!contents.length) throw httpErr(400, "Thiếu nội dung.");
  if (!me.isAdmin) {
    const day = dayVN(); let ok = false;
    await db.ref("rewardCaps/ai/" + me.key).transaction((c) => {
      const n = c && c.day === day ? Number(c.n) || 0 : 0; ok = n < DAY_CAP;
      return { day, n: ok ? n + 1 : n };
    });
    if (!ok) throw httpErr(429, "Hôm nay bạn đã hỏi đủ " + DAY_CAP + " tin. Mai hỏi tiếp nhé.");
  }
  const bad = (await val(db, "secrets/aiKeyStatus")) || {};
  const resting = (k) => bad[k.id] && Date.now() - bad[k.id].at < REST ? 1 : 0;   // key vừa lỗi thì xếp cuối
  keys.sort((a, b) => resting(a) - resting(b));
  const start = Date.now(); let j = null, last = 0;
  for (const k of keys) {
    if (Date.now() - start > 35000) break;
    let r, data = {};
    try {
      r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent", {
        method: "POST", signal: AbortSignal.timeout(20000),
        headers: { "content-type": "application/json", "x-goog-api-key": k.key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents })
      });
      data = await r.json().catch(() => ({}));
    } catch (e) { last = 504; continue; }   // mạng chậm: thử key kế, không đánh dấu key hỏng
    if (r.ok) { j = data; if (bad[k.id]) await db.ref("secrets/aiKeyStatus/" + k.id).remove(); break; }
    last = r.status;
    const msg = String((data.error && data.error.message) || "");
    if (r.status === 400 && !/api.?key/i.test(msg)) break;   // lỗi do câu hỏi, đổi key cũng vậy
    if (r.status >= 500) continue;   // lỗi phía Google
    console.error("[ai] key", k.id, r.status, msg);
    await db.ref("secrets/aiKeyStatus/" + k.id).set({ status: r.status, at: Date.now() });
    if (!bad[k.id]) await tellAdmins(req, db, k, r.status);
  }
  if (!j) throw httpErr(last === 429 ? 429 : 502, last === 429 ? "Nhiều bạn đang hỏi quá, đợi một phút rồi thử lại nhé." : "Masta đang lỗi (" + last + "). Bạn báo admin kiểm tra API key nhé.");
  const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
  return { reply: parts.map((p) => (p.thought ? "" : p.text || "")).join("").trim() };
});
