/* /messenger/xushop.js — CỬA HÀNG XU TÌNH BẠN (nhúng vào /shop). Mua bong bóng chat & huy hiệu bằng Xu tình bạn. */
import * as D from "/messenger/data.js";
const box = document.getElementById("xuShop"), M = D.me();
if (box && M) {
  let coins = 0, shop = {};
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tip = (t) => { const e = document.getElementById("toast"); if (e) { e.textContent = t; e.classList.add("show"); clearTimeout(tip._t); tip._t = setTimeout(() => e.classList.remove("show"), 2400); } else alert(t); };
  const render = () => {
    const owned = shop.owned || {};
    const row = (it) => {
      const has = !!owned[it.id], on = shop[it.kind] === it.id;
      const prev = it.kind === "bubble" ? `<span style="display:inline-block;padding:4px 12px;border-radius:14px;background:${it.color};color:#fff;font-size:.8rem">Xin chào</span>` : `<span style="font-size:1.6rem">${it.icon}</span>`;
      const btn = !has ? `<button data-buy="${it.id}" ${coins < it.price ? "disabled" : ""}>🪙 ${it.price}</button>` : (on ? `<button class="g" data-eq="${it.kind}" data-id="">Đang dùng · Gỡ</button>` : `<button class="g" data-eq="${it.kind}" data-id="${it.id}">Dùng</button>`);
      return `<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px dashed var(--ln)"><div style="min-width:78px;text-align:center">${prev}</div><div style="flex:1;min-width:0"><b>${esc(it.name)}</b>${has ? ' <small style="color:var(--ok)">✔ đã có</small>' : ""}</div>${btn}</div>`;
    };
    box.innerHTML = `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0;flex:1;font-size:1.15rem">🪙 Cửa hàng Xu tình bạn</h2><span style="padding:5px 12px;border-radius:99px;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#fff;font-weight:800">🪙 ${coins.toLocaleString("vi-VN")}</span></div>
<div style="color:var(--mut);font-size:.88rem;margin:4px 0 6px">Kiếm xu bằng cách trò chuyện với bạn bè mỗi ngày ở <a href="/messenger">Messenger</a>.</div>
<h3 style="margin:12px 0 0;font-size:.8rem;color:var(--mut);text-transform:uppercase">💬 Bong bóng chat</h3>${D.XU_ITEMS.filter((x) => x.kind === "bubble").map(row).join("")}
<h3 style="margin:14px 0 0;font-size:.8rem;color:var(--mut);text-transform:uppercase">🏅 Huy hiệu (hiện cạnh tên)</h3>${D.XU_ITEMS.filter((x) => x.kind === "badge").map(row).join("")}`;
  };
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.buy) { b.disabled = true; const r = await D.buyItem(M, b.dataset.buy); tip(r.err || "🎉 Đã mua!"); }
    else if (b.dataset.eq) { const r = await D.equipItem(M, b.dataset.eq, b.dataset.id || null); tip(r.err || (b.dataset.id ? "Đã dùng!" : "Đã gỡ.")); }
  });
  D.watchCoins(M.key, (v) => { coins = v; render(); });
  D.watchShop(M.key, (v) => { shop = v || {}; render(); });
  render();
}
