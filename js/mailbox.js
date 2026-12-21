/* js/mailbox.js — 📬 Hòm thư trên trang chủ. Thư nằm ở profiles/<key>/mail (core.awardQuizCoins ghi vào). */
import { getMail, markMailRead } from "/js/core.js";

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (id) => document.getElementById(id);

function setDot(n) {
  window.__mailUnread = n > 0;
  const d = $("drMailDot"); if (d) d.classList.toggle("hide", !n);
  const m = $("menuDot"), news = $("newsBadge");
  if (m) m.classList.toggle("hide", !n && !(news && !news.classList.contains("hide")));
}

export async function refreshMail(username) {
  const list = await getMail(username);
  setDot(list.filter((x) => !x.read).length);
  return list;
}

export async function openMail(username) {
  const old = $("mailBox"); if (old) old.remove();
  const box = document.createElement("div");
  box.id = "mailBox";
  box.style.cssText = "position:fixed;inset:0;z-index:1200;background:rgba(15,23,42,.65);display:grid;place-items:center;padding:16px";
  box.innerHTML = '<div class="card" style="width:100%;max-width:480px;max-height:80vh;overflow:auto;margin:0">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><strong>📬 Hòm thư</strong><button class="g" id="mailClose" type="button">✕ Đóng</button></div>'
    + '<div id="mailList" class="mut" style="margin-top:12px">Đang tải…</div></div>';
  document.body.appendChild(box);
  box.onclick = (e) => { if (e.target === box) box.remove(); };
  $("mailClose").onclick = () => box.remove();

  const list = await refreshMail(username);
  if (!box.isConnected) return;
  $("mailList").innerHTML = list.length ? list.map((m) =>
    '<div style="border:1px solid var(--ln);border-radius:12px;padding:12px;margin:8px 0;color:var(--fg)">'
    + '<div style="font-weight:700">' + (m.read ? "" : "🔴 ") + esc(m.title) + '</div>'
    + '<div style="white-space:pre-line;margin-top:6px">' + esc(m.body) + '</div>'
    + '<div class="mut" style="font-size:.75rem;margin-top:6px">' + esc(new Date(m.at).toLocaleString("vi-VN")) + '</div></div>').join("")
    : "Chưa có thư nào.";
  await markMailRead(username, list.filter((x) => !x.read).map((x) => x.id));
  setDot(0);
}
