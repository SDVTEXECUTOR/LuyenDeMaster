/* /js/admin/invites.js — Admin: xem hệ thống MỜI BẠN BÈ
   Đọc inviteLog (nhật ký công khai, KHÔNG chứa mã nào còn dùng được; mã thật nằm ở invites/ + inviteCodes/ chỉ máy chủ đọc được).
   inviteLog/<id> = {o: key người mời, on: tên người mời, i: key người được mời, in: tên, at, seq, pi: đã trả thưởng cho người được mời, po: đã trả cho người mời, pat} */
import { INVITE_MAX } from "/js/config.js";
export function initInvites(c) {
  const { $, esc, db, ref, get, fmtDate, firebase } = c;

  async function load() {
    const box = $("invSummary"), body = $("invBody");
    if (!box) return;
    try {
      const snap = await get(firebase.query(ref(db, "inviteLog"), firebase.limitToLast(1000))), rows = [];
      if (snap.exists()) snap.forEach((s) => rows.push({ id: s.key, ...s.val() }));
      rows.sort((a, b) => (b.at || 0) - (a.at || 0));

      /* gom theo người mời: đã mời bao nhiêu trên INVITE_MAX */
      const by = new Map();
      for (const r of rows) {
        const g = by.get(r.o) || { key: r.o, name: r.on || r.o, n: 0, paid: 0, last: 0 };
        g.n++; if (r.po) g.paid++; g.last = Math.max(g.last, r.at || 0); by.set(r.o, g);
      }
      const groups = [...by.values()].sort((a, b) => b.n - a.n || b.last - a.last);
      const paidBoth = rows.filter((r) => r.pi && r.po).length;

      $("invStTotal").textContent = rows.length;
      $("invStInviters").textContent = groups.length;
      $("invStPaid").textContent = paidBoth;
      $("invStPending").textContent = rows.length - paidBoth;

      box.innerHTML = groups.length ? groups.map((g) => {
        const pct = Math.min(100, Math.round(g.n / INVITE_MAX * 100));
        return `<div style="display:grid;grid-template-columns:minmax(90px,1.2fr) 2fr auto;gap:10px;align-items:center;padding:7px 0;border-bottom:1px solid var(--ln)">
          <b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(g.key)}">${esc(g.name)}</b>
          <div style="height:7px;border-radius:7px;background:var(--ln);overflow:hidden"><div style="height:100%;width:${pct}%;background:${g.n >= INVITE_MAX ? "var(--ok,#16a34a)" : "var(--ac)"}"></div></div>
          <span class="mut" style="font-size:.82rem;white-space:nowrap"><b style="color:var(--ink,inherit)">${g.n}/${INVITE_MAX}</b> · ${g.paid} đã nhận thưởng</span></div>`;
      }).join("") : '<div class="mut" style="padding:14px;text-align:center">Chưa có ai được mời.</div>';

      body.innerHTML = rows.length ? rows.slice(0, 300).map((r) => {
        const st = r.pi && r.po ? '<span class="badge ok">Đã trả cả 2</span>'
          : (r.pi || r.po) ? `<span class="badge" style="background:#f59e0b;color:#fff">Trả 1 phần (${r.po ? "người mời" : "người được mời"})</span>`
          : '<span class="badge" style="background:#64748b;color:#fff">Chờ làm đề đầu</span>';
        return `<tr><td>${fmtDate(r.at)}</td><td><b>${esc(r.on || r.o)}</b> <span class="mut">@${esc(r.o)}</span></td><td><b>${esc(r.in || r.i)}</b> <span class="mut">@${esc(r.i)}</span></td><td>${st}</td><td class="mut">${r.pat ? fmtDate(r.pat) : "—"}</td></tr>`;
      }).join("") : '<tr><td colspan="5" class="mut">Chưa có lượt mời nào.</td></tr>';
    } catch (e) {
      box.innerHTML = '<div class="mut" style="color:var(--bad);padding:12px">Lỗi: ' + esc(e.message) + "</div>";
    }
  }

  $("invRefresh").onclick = load;
  return { load };
}
