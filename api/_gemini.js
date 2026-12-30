/* api/_gemini.js — gọi Gemini với danh sách key của admin (tự đổi key khi lỗi). Dùng chung cho /api/ai và /api/huongdi. */
import { httpErr, val, keyOf } from "./_lib.js";
import { pushTo } from "./_push.js";
import { ADMIN_LIST } from "../js/config.js";

const MODEL = "gemini-3.5-flash-lite";
const REST = 10 * 60 * 1000;
export async function loadKeys(db) {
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

/* trả về phần chữ của câu trả lời (bỏ phần "suy nghĩ"); lỗi thì ném httpErr */
export async function generate(req, db, keys, { system, contents, generationConfig }) {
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
        body: JSON.stringify(Object.assign({ systemInstruction: { parts: [{ text: system }] }, contents }, generationConfig ? { generationConfig } : {}))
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
  return parts.map((p) => (p.thought ? "" : p.text || "")).join("").trim();
}
