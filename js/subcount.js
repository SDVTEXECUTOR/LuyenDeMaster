/* /js/subcount.js — bộ đếm số lượt nộp bài: submitCounts/{môn}. Mỗi lần nộp máy chủ Firebase tự cộng 1,
   trang chủ chỉ đọc vài con số này (không phải tải toàn bộ kết quả). Rules chỉ cho tạo mới hoặc cộng đúng 1. */
import { FIREBASE_CONFIG } from "/js/config.js";

export const countKeys = (s) => s.startsWith("diali") ? ["diali"] : s.startsWith("english_") ? ["english", s] : s === "english" ? [] : [s];

export function bump(subject) {
  return Promise.all(countKeys(String(subject)).map((k) =>
    fetch(FIREBASE_CONFIG.databaseURL + "/submitCounts/" + k + ".json", { method: "PUT", keepalive: true, body: '{".sv":{"increment":1}}' }).catch(() => {})));
}
