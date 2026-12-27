/* js/news-links.js — nút bấm trong thông báo admin. Cú pháp trong nội dung: [[codes]] hoặc [[codes|🎁 Nhập code ngay]].
   Chỉ tới được các mục trong NEWS_DEST (không nhận link lạ, vì config/announcements ai cũng ghi được). */
export const NEWS_DEST = {
  codes: ["🎁", "Nhập code"], leaderboard: ["🏆", "Bảng xếp hạng"], practice: ["📚", "Luyện tập"], shop: ["🛍️", "Shop"],
  messenger: ["💬", "Messenger"], gameplay: ["🎮", "GamePlay"], community: ["👥", "Cộng đồng"], rich: ["💎", "Đại gia"],
  invite: ["🤝", "Mời bạn"], noel: ["🎄", "Noel"], profile: ["👤", "Hồ sơ"], mail: ["📬", "Hòm thư"], download: ["📲", "Tải ứng dụng"]
};
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const RE = /\[\[([a-z]+)(?:\|([^\]|\n]{1,40}))?\]\]/g;
const known = (k) => Object.prototype.hasOwnProperty.call(NEWS_DEST, k);
const label = (k, text) => (text && text.trim()) || NEWS_DEST[k].join(" ");

export const newsHtml = (content) => esc(content).replace(RE, (m, k, text) =>
  known(k) ? '<button type="button" class="news-go" data-newsgo="' + k + '">' + (text && text.trim() ? text.trim() : NEWS_DEST[k].join(" ")) + ' ›</button>' : m);
/* chữ thuần cho thông báo đẩy */
export const newsText = (content) => String(content || "").replace(RE, (m, k, text) => known(k) ? label(k, text) : m);
export const newsToken = (k) => "[[" + k + "|" + NEWS_DEST[k].join(" ") + "]]";

if (typeof document !== "undefined") {
  const st = document.createElement("style");
  st.textContent = ".news-go{display:inline-block;width:auto;margin:3px 2px;padding:5px 13px;border:0;border-radius:99px;font:700 .85rem system-ui,sans-serif;line-height:1.4;color:#fff;background:linear-gradient(135deg,#4f46e5,#db2777);box-shadow:0 4px 12px rgba(79,70,229,.3);cursor:pointer;vertical-align:middle}";
  document.head.appendChild(st);
  /* bấm nút → đóng bảng tin rồi chuyển tới đúng mục (window.__go ở trang chủ, vẫn theo khoá tính năng) */
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-newsgo]");
    if (!b || !window.__go || !known(b.dataset.newsgo)) return;
    document.getElementById("newsMask")?.classList.remove("on");
    window.__go(b.dataset.newsgo);
  });
}
