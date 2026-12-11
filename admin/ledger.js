/* /js/admin/ledger.js — Admin: BẢNG KIỂM SOÁT TOÀN BỘ GIAO DỊCH (sổ txlog)
   txlog/<id> {u, c:"ldm"|"xu", d:±số, b:số dư sau, k:loại, n:ghi chú, at}
   - Lọc theo tiền tệ / loại / thời gian / chiều / người dùng, xem trực tiếp, xuất CSV
   - Cảnh báo: người có quá nhiều giao dịch trong 1 giờ, hoặc giao dịch lớn bất thường
   - Tra số dư hiện tại của 1 người và so với tổng sổ */
import { api, hasToken } from "/js/api.js";
const KIND = {
  quiz: ["📝", "Làm bài quiz"], tower: ["🗼", "Tower"], daily: ["📅", "Điểm danh"], giftcode: ["🎁", "Mã quà tặng"],
  admin_give: ["🛡️", "Admin tặng"], shop_pack: ["🛒", "Mua pack (shop)"], shop_math: ["📐", "Mua đề Toán"], noel: ["🎄", "Noel"],
  friend_gift: ["💛", "Quà bạn bè"], friend_code: ["🎟️", "Mã Xu tình bạn"], challenge: ["⚔️", "Thách đấu"], shop_xu: ["🪙", "Shop Xu"], other: ["•", "Khác"]
};
const BIG = { ldm: 500, xu: 100 };        // giao dịch từ mức này trở lên bị đánh dấu ⚠️
const BURST = 25;                          // ≥ 25 giao dịch / 1 giờ của cùng 1 người => cảnh báo
const PAGE = 100;

export function initLedger(c) {
  const { $, esc, showToast, db, ref, get, firebase, keyOf } = c;
  const { query, limitToLast, orderByChild, equalTo, onValue } = firebase;
  let rows = [], shown = PAGE, unsub = null, userMode = "";
  let fz = {};                                  // frozen/<key> = {xu, reward, at, by} — tài khoản đang bị đóng băng
  const nf = (n) => Number(n || 0).toLocaleString("vi-VN");
  const kindOf = (k) => KIND[k] || [ "•", k || "Khác" ];
  const fmtT = (t) => new Date(t).toLocaleString("vi-VN", { hour12: false, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

  $("lgKind").innerHTML = '<option value="">Tất cả loại</option>' + Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v[0]} ${v[1]}</option>`).join("");

  function fromSnap(snap) {
    const out = []; if (snap && snap.exists()) snap.forEach((s) => { const v = s.val(); if (v && typeof v.d === "number") out.push({ id: s.key, ...v }); });
    out.sort((a, b) => (b.at || 0) - (a.at || 0)); return out;
  }
  const limit = () => Number($("lgLimit").value) || 1000;

  /* 🧊 ĐÓNG BĂNG: xu = khoá Xu (không cộng/trừ Xu) · reward = tắt nhận thưởng (không cộng LDM/Xu). Cả hai tắt => gỡ khỏi danh sách. */
  const fzOf = (u) => fz[u] || {};
  const isFz = (u) => { const f = fzOf(u); return !!(f.xu || f.reward); };
  async function saveFreeze(u, flags) {
    const f = { xu: !!flags.xu, reward: !!flags.reward };
    if (hasToken()) {                           // có API: để máy chủ ghi (an toàn hơn)
      const r = await api("admin", { action: "freeze", key: u, xu: f.xu, reward: f.reward });
      if (r.ok) return true;
      if (!r.fallback) { showToast(r.err || "Không đóng băng được.", true); return false; }
    }
    try {
      if (!f.xu && !f.reward) await remove(ref(db, "frozen/" + u));
      else await set(ref(db, "frozen/" + u), Object.assign(f, { at: Date.now(), by: String(c.by ? c.by() : "admin").slice(0, 60) }));
      return true;
    } catch (e) { showToast("Không đóng băng được: " + e.message, true); return false; }
  }
  async function toggleFreeze(u, which) {
    const f = Object.assign({ xu: false, reward: false }, fzOf(u)); f[which] = !f[which];
    if (await saveFreeze(u, f)) showToast((f[which] ? "Đã bật " : "Đã gỡ ") + (which === "xu" ? "khoá Xu" : "tắt nhận thưởng") + " cho @" + decodeURIComponent(u));
  }
  async function quickFreeze(u) {               // nút 🧊 nhanh ở dòng ⚠️: khoá Xu + tắt thưởng cùng lúc
    if (await saveFreeze(u, { xu: true, reward: true })) showToast("🧊 Đã đóng băng @" + decodeURIComponent(u));
  }
  try { firebase.onValue(ref(db, "frozen"), (s) => { fz = s.val() || {}; if (rows.length) renderAll(); if (userMode) loadBalance(userMode); }); } catch (e) {}

  function stopLive() { if (unsub) { try { unsub(); } catch (e) {} unsub = null; } }
  async function load() {
    stopLive(); $("lgStatus").textContent = "Đang tải…";
    try {
      if (userMode) {
        rows = fromSnap(await get(query(ref(db, "txlog"), orderByChild("u"), equalTo(userMode), limitToLast(limit()))));
        $("lgLive").checked = false; renderAll(); loadBalance(userMode);
      } else if ($("lgLive").checked) {
        $("lgBal").classList.add("hide");
        unsub = onValue(query(ref(db, "txlog"), limitToLast(limit())), (s) => { rows = fromSnap(s); renderAll(); }, (e) => { $("lgStatus").textContent = "Lỗi: " + e.message; });
      } else {
        $("lgBal").classList.add("hide");
        rows = fromSnap(await get(query(ref(db, "txlog"), limitToLast(limit())))); renderAll();
      }
    } catch (e) { $("lgStatus").textContent = ""; $("lgBody").innerHTML = `<tr><td colspan="6" style="color:var(--bad)">Lỗi: ${esc(e.message)}</td></tr>`; }
  }

  function filtered() {
    const cur = $("lgCur").value, kind = $("lgKind").value, dir = $("lgDir").value, hrs = Number($("lgTime").value) || 0;
    const since = hrs ? Date.now() - hrs * 3600e3 : 0;
    return rows.filter((r) => (!cur || r.c === cur) && (!kind || r.k === kind) && (!since || r.at >= since)
      && (!dir || (dir === "in" ? r.d > 0 : r.d < 0)));
  }
  const isBig = (r) => Math.abs(r.d) >= (BIG[r.c] || 500);

  function alerts() {
    const hour = Date.now() - 3600e3, per = {}, big = [];
    rows.forEach((r) => { if (r.at >= hour) per[r.u] = (per[r.u] || 0) + 1; if (r.at >= Date.now() - 24 * 3600e3 && isBig(r) && r.k !== "admin_give") big.push(r); });
    const burst = Object.entries(per).filter(([, n]) => n >= BURST).sort((a, b) => b[1] - a[1]);
    let h = "";
    if (burst.length) h += `<div class="lg-alert">⚠️ <b>Nhiều giao dịch bất thường trong 1 giờ qua:</b><br>${burst.map(([u, n]) => `<button class="g sm" data-lgu="${esc(u)}">@${esc(u)} · ${n} giao dịch</button>`).join("")}</div>`;
    if (big.length) h += `<div class="lg-alert">⚠️ <b>Giao dịch lớn (24 giờ qua, không tính admin tặng):</b> ${big.slice(0, 6).map((r) => `<button class="g sm" data-lgu="${esc(r.u)}">@${esc(r.u)} ${r.d > 0 ? "+" : ""}${nf(r.d)} ${r.c === "xu" ? "🪙" : "LDM"}</button>`).join("")}${big.length > 6 ? ` … và ${big.length - 6} giao dịch nữa` : ""}</div>`;
    $("lgAlerts").innerHTML = h;
    const dot = $("nvTxDot"); if (dot) dot.classList.toggle("hide", !(burst.length || big.length));
  }

  function renderAll() {
    const list = filtered(); alerts();
    let lin = 0, lout = 0, xin = 0, xout = 0; const users = new Set();
    list.forEach((r) => { users.add(r.u); if (r.c === "xu") { r.d > 0 ? (xin += r.d) : (xout -= r.d); } else { r.d > 0 ? (lin += r.d) : (lout -= r.d); } });
    $("lgN").textContent = nf(list.length); $("lgLin").textContent = "+" + nf(lin); $("lgLout").textContent = "−" + nf(lout);
    $("lgXin").textContent = "+" + nf(xin); $("lgXout").textContent = "−" + nf(xout); $("lgU").textContent = nf(users.size);
    const burstUsers = new Set(Object.entries(rows.reduce((m, r) => { if (r.at >= Date.now() - 3600e3) m[r.u] = (m[r.u] || 0) + 1; return m; }, {})).filter(([, n]) => n >= BURST).map(([u]) => u));
    $("lgBody").innerHTML = list.length ? list.slice(0, shown).map((r) => {
      const [ic, nm] = kindOf(r.k), warn = isBig(r) && r.k !== "admin_give" || burstUsers.has(r.u);
      return `<tr class="${warn ? "warn" : ""}"><td style="white-space:nowrap">${fmtT(r.at)}</td><td><button class="u" data-lgu="${esc(r.u)}">@${esc(r.u)}</button>${warn ? " ⚠️" : ""}${isFz(r.u) ? ' <span title="Đang bị đóng băng">🧊</span>' : (warn ? ` <button class="g sm" type="button" data-lgz="${esc(r.u)}" title="Đóng băng nhanh: khoá Xu + tắt thưởng">🧊</button>` : "")}</td>
        <td>${ic} ${esc(nm)}</td><td><span class="lg-cur ${r.c === "xu" ? "xu" : "ldm"}">${r.c === "xu" ? "🪙 Xu" : "💰 LDM"}</span> <span class="${r.d > 0 ? "pos" : "neg"}">${r.d > 0 ? "+" : "−"}${nf(Math.abs(r.d))}</span></td>
        <td>${r.b == null ? "—" : nf(r.b)}</td><td class="mut">${esc(r.n || "")}</td></tr>`;
    }).join("") : '<tr><td colspan="6" class="mut" style="text-align:center;padding:18px">Không có giao dịch nào khớp bộ lọc.</td></tr>';
    $("lgMore").classList.toggle("hide", list.length <= shown);
    $("lgStatus").textContent = (userMode ? "Đang xem @" + userMode + " · " : "") + "Tải " + nf(rows.length) + " dòng mới nhất" + ($("lgLive").checked ? " · 🔴 trực tiếp" : "");
  }

  async function loadBalance(u) {
    const box = $("lgBal"); box.classList.remove("hide"); box.textContent = "Đang tra số dư…";
    try {
      const [a, b] = await Promise.all([get(ref(db, `profiles/${u}/coins`)), get(ref(db, `friendCoins/${u}`))]);
      const sum = (cur) => rows.filter((r) => r.c === cur).reduce((s, r) => s + r.d, 0);
      box.innerHTML = `<b>@${esc(u)}</b> · số dư hiện tại: <b>💰 ${nf(a.val())} LDM</b> · <b>🪙 ${nf(b.val())} Xu</b><br><span class="mut">Tổng thay đổi trong sổ (${nf(rows.length)} dòng): LDM ${sum("ldm") >= 0 ? "+" : "−"}${nf(Math.abs(sum("ldm")))} · Xu ${sum("xu") >= 0 ? "+" : "−"}${nf(Math.abs(sum("xu")))}. Số dư có thể lớn hơn tổng sổ vì giao dịch cũ chưa được ghi.</span> <button class="g sm" id="lgClearUser" type="button">✕ Xem tất cả mọi người</button>
        <div class="lg-fz" style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b>🧊 Đóng băng:</b>
        <button class="g sm" id="lgFzXu" type="button">${fzOf(u).xu ? "✅ Đang khoá Xu · bấm để gỡ" : "Khoá Xu"}</button>
        <button class="g sm" id="lgFzRw" type="button">${fzOf(u).reward ? "✅ Đang tắt thưởng · bấm để gỡ" : "Tắt nhận thưởng"}</button></div>`;
      $("lgFzXu").onclick = () => toggleFreeze(u, "xu"); $("lgFzRw").onclick = () => toggleFreeze(u, "reward");
      $("lgClearUser").onclick = () => { userMode = ""; $("lgUser").value = ""; load(); };
    } catch (e) { box.textContent = "Không tra được số dư: " + e.message; }
  }

  function goUser(raw, isKey) {                 // isKey: giá trị lấy từ sổ (đã là key), không mã hoá lại
    const u = isKey ? String(raw || "") : keyOf(String(raw || "").replace(/^@/, "")); if (!u) { showToast("Hãy nhập username.", true); return; }
    userMode = u; $("lgUser").value = isKey ? decodeURIComponent(u) : String(raw).replace(/^@/, ""); shown = PAGE; load();
  }

  ["lgCur", "lgKind", "lgTime", "lgDir"].forEach((id) => { $(id).onchange = () => { shown = PAGE; renderAll(); }; });
  $("lgLimit").onchange = () => load();
  $("lgLive").onchange = () => { if ($("lgLive").checked && userMode) { userMode = ""; $("lgUser").value = ""; } load(); };
  $("lgRefresh").onclick = load;
  $("lgUserGo").onclick = () => goUser($("lgUser").value);
  $("lgUser").addEventListener("keydown", (e) => { if (e.key === "Enter") goUser($("lgUser").value); });
  $("lgUser").addEventListener("input", () => { if (!$("lgUser").value.trim() && userMode) { userMode = ""; load(); } });
  $("lgMore").onclick = () => { shown += PAGE; renderAll(); };
  $("lgCard").addEventListener("click", (e) => {
    const z = e.target.closest("[data-lgz]"); if (z) { quickFreeze(z.dataset.lgz); return; }
    const b = e.target.closest("[data-lgu]"); if (b) goUser(b.dataset.lgu, true);
  });

  $("lgCsv").onclick = () => {
    const list = filtered(); if (!list.length) { showToast("Không có dữ liệu để xuất.", true); return; }
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const csv = "\uFEFF" + ["Thời gian,Người dùng,Tiền tệ,Loại,Số lượng,Số dư sau,Ghi chú"].concat(list.map((r) =>
      [q(new Date(r.at).toISOString()), q(r.u), q(r.c === "xu" ? "Xu" : "LDM"), q(kindOf(r.k)[1]), r.d, r.b == null ? "" : r.b, q(r.n)].join(","))).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "giaodich-" + new Date().toISOString().slice(0, 10) + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return { load };
}
