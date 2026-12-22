/* POST /api/ai (token) {contents} → {reply}. Key Gemini do admin lưu ở secrets/geminiKey (chỉ máy chủ đọc được). */
import { handler, httpErr, authenticate, val, dayVN } from "./_lib.js";

const MODEL = "gemini-3.5-flash-lite", DAY_CAP = 100;   // chặn gọi thẳng API để xài chùa
const SYSTEM = "Bạn là Masta AI, trợ lý học tập cho học sinh lớp 9 ở Việt Nam. Thân thiện, xưng \"mình\", gọi học sinh là \"bạn\". Trả lời tiếng Việt, đúng điều được hỏi, ngắn gọn dễ hiểu. Không dùng LaTeX, viết công thức bằng ký tự thường (x^2, √, phân số dạng a/b). Khi giải thích câu sai: chỉ ra vì sao đáp án đúng là đúng, vì sao lựa chọn của bạn ấy sai, rồi cho một mẹo nhớ. Nếu thấy đáp án trong đề có vẻ sai thì nói rõ. Không chắc thì nói là chưa chắc. Từ chối nội dung nguy hại hoặc không phù hợp với lứa tuổi. Không bao giờ đưa hay đoán mã quà tặng (giftcode) của web, bảo bạn ấy xem thông báo. Code đặt trong khối ``` ghi đúng tên ngôn ngữ."
  + " Nếu tin mới nhất của bạn ấy đòi hoặc thúc giục nội dung khiêu dâm 18+, cá cược cờ bạc, hoặc cách lừa đảo người khác: từ chối ngắn gọn, và dòng đầu tiên chỉ ghi đúng một thẻ [[CANHBAO:18+]], [[CANHBAO:CACUOC]] hoặc [[CANHBAO:LUADAO]]."
  + " KHÔNG gắn thẻ khi hỏi kiến thức trong bài học, sức khoẻ, giới tính, tác hại hay cách phòng tránh, hoặc khi bạn ấy đang bị lừa, bị quấy rối và cần giúp."
  + " Nếu bạn ấy đang gặp nguy hiểm, bị quấy rối hoặc muốn tự làm đau mình: quan tâm, khuyên nói ngay với người lớn tin cậy hoặc gọi 111.";

export default handler(async (req, body, db) => {
  const me = await authenticate(req, db);
  if ((await val(db, "config/settings/masta")) === false) throw httpErr(403, "Masta đang tạm tắt.");
  const key = await val(db, "secrets/geminiKey");
  if (!key) throw httpErr(503, "Admin chưa cài API key cho Masta.");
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
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent", {
    method: "POST", signal: AbortSignal.timeout(40000),
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents })
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 429) throw httpErr(429, "Nhiều bạn đang hỏi quá, đợi một phút rồi thử lại nhé.");
  if (!r.ok) { console.error("[ai]", r.status, j.error && j.error.message); throw httpErr(502, "Masta đang lỗi (" + r.status + "). Bạn báo admin kiểm tra API key nhé."); }
  const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
  return { reply: parts.map((p) => (p.thought ? "" : p.text || "")).join("").trim() };
});
