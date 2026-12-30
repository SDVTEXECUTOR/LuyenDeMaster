/* js/lukari.js — Masta AI: bong bóng chat nổi + nút "Hỏi Masta" ở các câu làm sai.
   Chỉ cần <script src="/js/lukari.js" defer></script> trong trang. Không phải sửa code vẽ đề.
   - Mỗi tin nhắn trừ PRICE LDM (không ghi sổ giao dịch). AI không trả lời được thì hoàn lại.
   - Hết LDM: đổi Xu tình bạn lấy lượt chat (TIERS). Lượt lưu ở lukariTurns/<key> (cần luật Firebase). Có lượt thì dùng lượt trước.
   - Giữ MAX_CHATS cuộc trò chuyện gần nhất cho mỗi tài khoản (localStorage, chỉ trên máy đang dùng); cũ nhất tự xoá.
   - "Mình muốn đến shop" → tự chuyển trang; hỏi code quà → trả lời sẵn. Hai việc này không tốn LDM.
   - Đang làm bài thì bong bóng tự ẩn (tránh hỏi đáp án khi thi lấy LDM / xếp hạng).
   - ⚠️ Key Gemini do admin nhập ở Admin → Cài đặt, gọi qua /api/ai. Chưa có key thì Masta tự ẩn. */
(function () {
  "use strict";
  if (window.Lukari) return;

  var PRICE = 10;
  var GREETING = "Chào bạn, mình là Masta ✨ Bạn muốn hỏi gì nào? Làm xong đề, bạn bấm vào câu sai là mình giải thích cho.";
  var MODEL_NAME = "Gemini 3.5 Flash-Lite";
  var TIERS = [[20, 5], [50, 15], [100, 35], [200, 80]];   /* [xu tình bạn, số lượt chat] */
  var CHIPS = ["/sodu", "/help", "Giải thích giúp mình định luật Ôm", "Lập kế hoạch ôn thi cho mình", "Đố mình 1 câu tiếng Anh"];
  var WRONG = ".card.rv.bad, .review-item.bad, .review-item.partial";
  var ICON = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5c1.6 0 2.4 1.200 3 3l1 3c8 1.500 13 7.500 13 15 0 9-7.600 15-17 15S7 35 7 26c0-7.500 5-13.500 13-15l1-3c.6-1.800 1.4-3 3-3z" fill="#fff"/><rect x="12" y="18" width="24" height="15" rx="7.500" fill="#312e81"/><circle cx="19" cy="25.500" r="2.800" fill="#67e8f9"/><circle cx="29" cy="25.500" r="2.800" fill="#67e8f9"/><path d="M39 4l1.500 4 4 1.500-4 1.500L39 15l-1.500-4-4-1.500 4-1.500z" fill="#fde047"/></svg>';

  var CSS = [
    "#lkFab,#lkBox{font-family:Inter,system-ui,-apple-system,sans-serif;box-sizing:border-box}#lkBox *{box-sizing:border-box}",
    "#lkFab{position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);z-index:850;width:56px;height:56px;padding:5px;border:0;border-radius:50%;background:linear-gradient(135deg,#7c3aed,#2563eb);box-shadow:0 8px 24px rgba(79,70,229,.45);cursor:pointer}",
    "#lkFab svg{width:100%;height:100%;display:block}",
    "#lkBox{position:fixed;left:0;top:0;z-index:9000;width:100%;height:100vh;height:100dvh;display:flex;flex-direction:column;overflow:hidden;background:var(--bg,#fff);color:var(--fg,#0f172a);text-align:left}",
    "#lkFab[hidden],#lkBox[hidden]{display:none}",
    "#lkHead{display:flex;align-items:center;gap:8px;padding:10px 12px;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff}",
    "#lkHead svg{width:32px;height:32px;flex-shrink:0}#lkHead b{flex:1;line-height:1.3}",
    "#lkHead button{width:auto;margin:0;background:rgba(255,255,255,.2);border:0;color:#fff;border-radius:99px;padding:6px 11px;font:600 .8rem system-ui,sans-serif;cursor:pointer;box-shadow:none}",
    "#lkMsgs{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}",
    ".lk-m{max-width:88%;min-width:0;flex-shrink:0;padding:9px 12px;border-radius:14px;font-size:.9rem;line-height:1.5;white-space:pre-wrap;word-break:break-word}",
    ".lk-m.u{align-self:flex-end;background:#2563eb;color:#fff;border-bottom-right-radius:4px}",
    ".lk-m.a{align-self:flex-start;background:rgba(148,163,184,.18);border-bottom-left-radius:4px;white-space:normal}",
    ".lk-m.e{align-self:center;background:rgba(220,38,38,.12);color:#dc2626;font-size:.84rem}.lk-m.t{opacity:.7;font-style:italic}",
    ".lk-m.a p{margin:0 0 .6em;white-space:pre-wrap}.lk-m.a ul,.lk-m.a ol{margin:.2em 0 .6em;padding-left:1.3em}.lk-m.a>:last-child{margin-bottom:0}",
    ".lk-m.a.wide{max-width:100%;width:100%}.lk-m .ic{font:.88em ui-monospace,Menlo,Consolas,monospace;background:rgba(100,116,139,.2);padding:1px 5px;border-radius:5px}",
    ".lk-cb{margin:.4em 0 .7em;border-radius:12px;overflow:hidden;background:#0f172a;color:#e2e8f0}",
    ".lk-cb .h{display:flex;align-items:center;justify-content:space-between;padding:6px 8px 6px 12px;background:#1e293b;font-size:.72rem;color:#94a3b8}",
    ".lk-cb .h button{width:auto;margin:0;border:1px solid #475569;background:transparent;color:#e2e8f0;border-radius:8px;padding:3px 9px;font-size:.74rem;cursor:pointer}",
    ".lk-cb pre{margin:0;padding:12px;overflow:auto;max-height:260px;font:.8rem/1.55 ui-monospace,Menlo,Consolas,monospace}",
    "#lkChips{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 8px;max-height:84px;overflow-y:auto}",
    "#lkChips button,.lk-ask{width:auto;border:1.5px solid #2563eb;background:var(--acs,#dbeafe);color:var(--ac,#2563eb);border-radius:99px;padding:5px 11px;font:700 .8rem system-ui,sans-serif;cursor:pointer;box-shadow:none}",
    "#lkChips button{margin:0}.lk-ask{display:inline-block;margin:10px 0 0;padding:7px 14px}",
    "#lkForm{display:flex;gap:8px;margin:0;padding:10px 12px 12px;border-top:1px solid rgba(148,163,184,.25)}",
    "#lkIn{flex:1;min-width:0;width:auto;margin:0;padding:10px 12px;border-radius:12px;border:1.5px solid rgba(148,163,184,.5);background:transparent;color:inherit;font:inherit;font-size:16px}",
    "#lkSend{width:auto;margin:0;border:0;border-radius:12px;padding:0 16px;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff;font-weight:800;cursor:pointer}#lkSend:disabled{opacity:.5;cursor:default}",
    ".lk-h{display:flex;gap:6px;flex-shrink:0}.lk-h .lk-ask{margin:0}.lk-h .lk-ask:first-child{flex:1;text-align:left;border-radius:12px}",
    "#lkTerms{display:block;padding:0 12px 8px;text-align:center;font-size:.72rem;color:inherit;opacity:.65}",
    /* màn rộng: nội dung gom vào cột giữa cho dễ đọc; điện thoại: chừa tai thỏ và thanh home */
    "#lkHead{padding:calc(10px + env(safe-area-inset-top,0px)) max(12px,calc((100% - 820px)/2)) 10px}",
    "#lkMsgs,#lkChips{padding-left:max(12px,calc((100% - 820px)/2));padding-right:max(12px,calc((100% - 820px)/2))}",
    "#lkForm{padding-left:max(12px,calc((100% - 820px)/2));padding-right:max(12px,calc((100% - 820px)/2))}",
    "#lkTerms{padding-bottom:calc(8px + env(safe-area-inset-bottom,0px))}",
    "#lkHead button[aria-label='Đóng']{min-width:40px;min-height:36px;font-size:1rem}",
    /* V11: mở khung mượt, đầu khung chuyển màu, tin nhắn trượt lên, chấm đang gõ */
    "#lkBox:not([hidden]){animation:lkOpen .28s cubic-bezier(.2,.9,.3,1)}@keyframes lkOpen{from{opacity:0;transform:translateY(24px) scale(.97)}}",
    "#lkHead{background:linear-gradient(120deg,#4f46e5,#7c3aed,#c026d3,#2563eb,#4f46e5);background-size:300% 100%;animation:lkFlow 10s linear infinite;box-shadow:0 4px 18px rgba(124,58,237,.35)}@keyframes lkFlow{to{background-position:300% 0}}",
    ".lk-m{animation:lkUp .25s ease-out}@keyframes lkUp{from{opacity:0;transform:translateY(10px)}}",
    ".lk-m.u{background:linear-gradient(135deg,#2563eb,#7c3aed);box-shadow:0 4px 12px rgba(79,70,229,.3)}",
    ".lk-m.a{background:linear-gradient(135deg,rgba(124,58,237,.09),rgba(37,99,235,.09));border:1px solid rgba(124,58,237,.22)}",
    ".lk-m .lk-copy{display:block;width:auto;margin:6px 0 0 auto;padding:3px 9px;border:0;border-radius:99px;background:rgba(124,58,237,.14);color:inherit;font:600 .72rem system-ui,sans-serif;cursor:pointer;box-shadow:none}",
    ".lk-dots i{display:inline-block;width:6px;height:6px;margin-left:4px;border-radius:50%;background:#7c3aed;animation:lkDot 1s infinite}.lk-dots i:nth-child(2){animation-delay:.15s}.lk-dots i:nth-child(3){animation-delay:.3s}@keyframes lkDot{40%{transform:translateY(-5px)}}",
    "#lkFab:not([hidden]){animation:lkPulse 2.6s ease-out infinite}@keyframes lkPulse{0%{box-shadow:0 0 0 0 rgba(124,58,237,.6)}70%,100%{box-shadow:0 0 0 14px rgba(124,58,237,0)}}",
    "@media (prefers-reduced-motion:reduce){#lkBox,#lkHead,.lk-m,#lkFab,.lk-dots i{animation:none!important}}",
    /* giao diện gọn: đầu khung phẳng, trả lời không khung có ảnh Masta, ô nhập bo tròn, gợi ý vuốt ngang */
    "#lkHead{background:var(--bg,#fff);color:var(--fg,#0f172a);animation:none;box-shadow:none;border-bottom:1px solid rgba(148,163,184,.25)}",
    "#lkHead>svg{padding:4px;border-radius:12px;background:linear-gradient(135deg,#7c3aed,#2563eb);width:36px;height:36px}",
    "#lkHead button{background:rgba(148,163,184,.18);color:inherit}",
    "#lkMsgs{gap:18px;padding-top:18px;padding-bottom:18px}",
    ".lk-m{font-size:.95rem;line-height:1.65}",
    ".lk-m.u{border-radius:22px 22px 6px 22px;padding:10px 16px}",
    ".lk-m.a{position:relative;max-width:100%;background:none;border:0;padding:3px 0 0 42px}",
    ".lk-m.a::before{content:'✦';position:absolute;left:0;top:0;width:30px;height:30px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-style:normal;background:linear-gradient(135deg,#7c3aed,#c026d3)}",
    ".lk-m .lk-copy{margin:8px 0 0;background:transparent;border:1px solid rgba(148,163,184,.4);opacity:.8}",
    "#lkChips{flex-wrap:nowrap;overflow-x:auto;flex-shrink:0;scrollbar-width:none;padding-top:4px}",
    "#lkChips button{flex:0 0 auto;border:1px solid rgba(148,163,184,.45);background:transparent;color:inherit;font-weight:600;padding:8px 14px}",
    "#lkForm{border:0;background:transparent;gap:8px;align-items:center}",
    "#lkForm input,#lkForm textarea{border-radius:99px;padding:13px 18px;margin:0;border:1.5px solid rgba(148,163,184,.4);background:rgba(148,163,184,.1);color:inherit}",
    "#lkForm input:focus,#lkForm textarea:focus{outline:0;border-color:#7c3aed;box-shadow:0 0 0 4px rgba(124,58,237,.18)}",
    "#lkForm button{flex:0 0 46px;width:46px;height:46px;margin:0;padding:0;border-radius:50%;font-size:0;background:linear-gradient(135deg,#7c3aed,#2563eb)}",
    "#lkForm button::after{content:'↑';font:700 1.35rem system-ui,sans-serif;color:#fff}",
    "@media print{#lkFab,#lkBox,.lk-ask{display:none!important}}"
  ].join("\n");

  var hist = [], busy = false, turn = 0, open = false, ui = {};
  var MAX_CHATS = 5, MAX_TURNS = 30, chat = null, listing = false;   /* chat = cuộc đang mở */

  /* ---- lịch sử chat ---- */
  var storeKey = function (user) { return "ldm_masta_chats_" + user; };
  function loadChats(user) {
    try { var v = JSON.parse(localStorage.getItem(storeKey(user))); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function storeChats(user, list) {
    try { localStorage.setItem(storeKey(user), JSON.stringify(list.slice(0, MAX_CHATS))); } catch (e) { console.warn("[masta] không lưu được lịch sử", e); }
  }
  function remember(user, q, label, a) {
    if (!chat || chat.user !== user) chat = { user: user, id: Date.now(), title: (label || q).slice(0, 60), log: [] };
    chat.at = Date.now();
    chat.log = chat.log.concat({ q: q, label: label || "", a: a }).slice(-MAX_TURNS);
    var rest = loadChats(user).filter(function (c) { return c.id !== chat.id; });
    storeChats(user, [{ id: chat.id, at: chat.at, title: chat.title, log: chat.log }].concat(rest));   /* mới dùng nhất lên đầu */
  }
  function render() {
    listing = false; ui.msgs.textContent = "";
    if (!chat) add("a", GREETING);
    else chat.log.forEach(function (t) { add("u", t.label || t.q); rich(t.a, add("a", "")); });
    chips(); ui.msgs.scrollTop = 1e9;
  }
  function openChat(user, c) {
    chat = { user: user, id: c.id, at: c.at, title: c.title, log: c.log };
    hist = [];
    c.log.slice(-3).forEach(function (t) { hist.push({ role: "user", parts: [{ text: t.q }] }, { role: "model", parts: [{ text: t.a }] }); });
    render();
  }
  async function showHistory() {
    if (busy) { add("e", "Mình đang trả lời, chờ chút rồi mở lịch sử nhé."); return; }
    var w = await wallet().catch(function () { return null; });
    if (!w) { add("e", "Bạn đăng nhập thì mới xem được lịch sử nhé."); return; }
    if (busy) return;
    listing = true; ui.msgs.textContent = ""; ui.chips.textContent = "";
    var list = loadChats(w.key);
    add("a", list.length ? "Lịch sử chat trên máy này (tối đa " + MAX_CHATS + " cuộc, cũ nhất tự xoá):" : "Chưa có cuộc trò chuyện nào được lưu.");
    list.forEach(function (c) {
      var row = el("div", { class: "lk-h" });
      var go = el("button", { type: "button", class: "lk-ask" }, c.title + " · " + new Date(c.at).toLocaleDateString("vi-VN"));
      var del = el("button", { type: "button", class: "lk-ask", "aria-label": "Xoá cuộc trò chuyện" }, "🗑");
      go.onclick = function () { openChat(w.key, c); };
      del.onclick = function () {
        storeChats(w.key, loadChats(w.key).filter(function (x) { return x.id !== c.id; }));
        if (chat && chat.id === c.id) { chat = null; hist = []; }
        showHistory();
      };
      row.append(go, del); ui.msgs.append(row);
    });
    var back = el("button", { type: "button", class: "lk-ask" }, "← Quay lại chat");
    back.onclick = render; ui.msgs.append(back); ui.msgs.scrollTop = 0;
  }

  /* ---- cảnh báo: WARN_LIMIT lần trong 24h → Masta ngừng trả lời và gửi đoạn chat cho admin ---- */
  var WARN_LIMIT = 3, DAY = 864e5;
  var flagKey = function (user) { return "ldm_masta_flags_" + user; };
  function flags(user) {
    try { var v = JSON.parse(localStorage.getItem(flagKey(user))); if (v && v.list) {
        v.list = v.list.filter(function (x) { return Date.now() - x.at < DAY; });
        if (v.list.length < WARN_LIMIT) v.sent = false;   /* đợt cũ hết hạn → đợt mới phải gửi lại */
        return v;
      } } catch (e) {}
    return { list: [], sent: false };
  }
  function saveFlags(user, f) { try { localStorage.setItem(flagKey(user), JSON.stringify(f)); } catch (e) {} }
  async function report(user) {
    var f = flags(user);
    if (f.sent || f.list.length < WARN_LIMIT) return f.sent;
    var data = { kind: f.list[f.list.length - 1].kind, messages: f.list.slice(-10) }, ok = false;
    try {
      var m = await import("/js/api.js");
      var r = await m.api("report", data);
      ok = !!(r.ok && r.sent);
      if (!ok) console.warn("[masta] API báo cáo lỗi", r.status, r.err);
    } catch (e) { console.warn("[masta] API báo cáo lỗi", e); }
    if (!ok) try {   /* không có token / máy chủ lỗi → ghi vào hộp thư dự phòng (chỉ ghi, không đọc được) */
      var w = await wallet();
      if (w && w.key === user) {
        await w.fb.set(w.inbox, { kind: data.kind, at: Date.now(), messages: data.messages });
        ok = true;
      }
    } catch (e) { console.warn("[masta] gửi dự phòng lỗi", e); }
    if (ok) { f.sent = true; saveFlags(user, f); }
    return f.sent;
  }
  function lockNotice(sent) {
    add("e", "Masta tạm ngừng trả lời bạn trong 24 giờ vì nhiều lần yêu cầu nội dung 18+, cá cược hoặc lừa đảo."
      + (sent ? " Đoạn chat đã được gửi cho admin." : " Đoạn chat sẽ được gửi cho admin."));
  }

  /* ---- ví LDM ---- */
  function wallet() {
    return Promise.all([import("/js/core.js"), import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js")]).then(function (m) {
      var core = m[0], fb = m[1], s = core.loadSession();
      if (!core.db || !s || !s.username) return null;
      var k = core.keyOf(s.username);
      return { fb: fb, key: k, ref: fb.ref(core.db, "profiles/" + k + "/coins"), xu: fb.ref(core.db, "friendCoins/" + k), turns: fb.ref(core.db, "lukariTurns/" + k), frozen: fb.ref(core.db, "frozen/" + k), inbox: fb.ref(core.db, "aiInbox/" + k) };
    });
  }
  /* delta âm = trừ, dương = hoàn. ok=false khi không đủ LDM (số dư giữ nguyên) */
  async function move(w, delta, ref) {
    var ok = false;
    var res = await w.fb.runTransaction(ref || w.ref, function (cur) {
      var c = Number(cur) || 0;
      ok = c + delta >= 0;
      return ok ? Math.min(c + delta, 1000000) : cur;
    });
    var left = Number(res.snapshot.val()) || 0;
        return { ok: ok && res.committed, left: left };
  }
  var fmt = function (n) { return (Number(n) || 0).toLocaleString("vi-VN"); };
  async function read(w, ref) {
    try { return Number((await w.fb.get(ref)).val()) || 0; } catch (e) { return 0; }
  }
  async function balances(w) {
    var v = await Promise.all([read(w, w.ref), read(w, w.xu), read(w, w.turns)]);
    return { ldm: v[0], xu: v[1], turns: v[2] };
  }
  function balance() {
    wallet().then(async function (w) {
      if (!w) { ui.coins.textContent = ""; return; }
      var b = await balances(w);
      ui.coins.textContent = "· còn " + fmt(b.ldm) + " LDM" + (b.turns ? " · " + fmt(b.turns) + " lượt" : "");
    }).catch(function () {});
  }

  /* tin tự động khi hết số dư (không gọi AI) */
  async function outOfMoney(w) {
    var b = await balances(w);
    var box = add("a", "");
    box.style.whiteSpace = "pre-wrap";
    box.textContent = "Xin chào bạn,\nTôi là Masta AI, sử dụng API của Gemini AI, phiên bản " + MODEL_NAME + ".\n\n"
      + "Hiện giờ bạn đã dùng hết số dư LDM, vì mỗi tin bạn nhắn với tôi bạn mất " + PRICE + " LDM.\n"
      + "Số dư hiện tại: " + fmt(b.ldm) + " LDM · " + fmt(b.xu) + " xu tình bạn\n\n"
      + "Bạn có thể dùng xu tình bạn để đổi lượt chat với tôi. Nếu muốn, hãy ấn nút đổi nhé!\n";
    TIERS.forEach(function (t) {
      var btn = el("button", { type: "button", class: "lk-ask" }, "Đổi " + t[0] + " xu → " + t[1] + " lượt");
      btn.style.marginRight = "6px";
      btn.onclick = function () { exchange(t[0], t[1]); };
      box.append(btn);
    });
    box.append(el("div", { style: "margin-top:10px" }, "Thanks You\n____ By LuyenDeMaster ____"));
    ui.msgs.scrollTop = box.offsetTop - ui.msgs.offsetTop - 8;
  }

  var swapping = false;
  async function exchange(cost, turns) {
    if (swapping) return;
    swapping = true;
    try {
      var w = await wallet();
      if (!w) { add("e", "Bạn đăng nhập rồi mới đổi được nhé."); return; }
      var fz = (await w.fb.get(w.frozen)).val();
      if (fz && fz.xu) { add("e", "Xu của tài khoản đang bị tạm khoá. Hãy liên hệ admin."); return; }
      await w.fb.get(w.turns);                      /* chưa có luật Firebase thì lỗi ở đây, chưa mất xu */
      var pay = await move(w, -cost, w.xu);
      if (!pay.ok) { add("e", "Không đủ xu: cần " + cost + ", bạn có " + fmt(pay.left) + " xu."); return; }
      try {
        var got = await move(w, turns, w.turns);
        if (!got.ok) throw new Error("không cộng được lượt");
        add("a", "Đã đổi " + cost + " xu thành " + turns + " lượt chat ✨ Bạn đang có " + fmt(got.left) + " lượt, nhắn tiếp đi!");
        balance();
      } catch (e) { await move(w, cost, w.xu); throw e; }
    } catch (e) { console.warn("[lukari] đổi xu", e); add("e", "Chưa đổi được. Bạn thử lại hoặc báo admin nhé."); }
    finally { swapping = false; }
  }

  /* ---- trả lời sẵn, không tốn LDM ---- */
  var PAGES = [
    ["shop|cua hang", "/shop", "Shop"], ["messenger|nhan tin", "/messenger", "Messenger"],
    ["profile|ho so|trang ca nhan", "/profile", "Hồ sơ"], ["khtn|khoa hoc tu nhien", "/khoahoctunhien9", "Khoa học tự nhiên 9"],
    ["lam (de|bai) toan|master toan", "/mathematicmaster", "Làm bài Toán"], ["de toan|toan", "/Maths", "Đề Toán"],
    ["nhap (ma|code)|codes?", "/codes", "Nhập mã quà tặng"], ["huong dan|tro giup", "/help_list", "Hướng dẫn"],
    ["noel", "/noel", "Sự kiện Noel"], ["tai (app|ung dung)|download", "/download", "Tải ứng dụng"],
    ["moi ban( be)?", "/invite", "Mời bạn bè"], ["dai gia", "/richorpool", "Đại Gia"],
    ["trang chu|tieng anh|dia li|gdcd|giao duc dia phuong|luyen de", "/", "Trang chủ"]
  ];
  var plain = function (t) { return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim(); };
  function pageFor(msg) {
    var m = plain(msg);
    for (var i = 0; i < PAGES.length; i++) {
      var re = new RegExp("^(?:(?:toi|minh|em|to) )?(?:(?:muon|can) )?(?:dua (?:toi|minh|em) )?(?:den|toi|di|vao|mo|qua|sang|tp|chuyen (?:den|sang|toi|qua))(?: den| toi)?(?: trang| muc| phan)? (?:" + PAGES[i][0] + ")(?: di| nhe| nha| voi| a)?[.!]?$");
      if (re.test(m)) return PAGES[i];
    }
    return null;
  }
  function asksGiftCode(msg) {
    var m = plain(msg);
    if (/python|java|html|css|c\+\+|pascal|scratch|lap trinh|chuong trinh/.test(m)) return false;
    return /\bgift ?code\b|\bcode (qua|nhan|doi|ldm|xu|free|moi)\b|\bma (qua|gift|giftcode|nhan qua|nhan do)\b|\bxin (ma )?code\b|^(cho|co) (minh |toi |em )?code( khong| ko| di| voi| nhe)?\??$/.test(m);
  }
  /* ---- lệnh miễn phí: trả lời bằng dữ liệu của web, không gọi AI, không tốn LDM ---- */
  var COMMANDS = [
    ["/sodu", "xem LDM, xu, lượt chat", /^(\/sodu|(kiem tra |xem |check )?so du( cua (minh|toi|em))?|(minh |toi |em )?con bao nhieu (ldm|xu|luot( chat)?|tien)( vay| a| the)?)\??$/],
    ["/thuong", "số lần thưởng làm bài còn lại hôm nay", /^\/thuong$/],
    ["/diemdanh", "xem chuỗi điểm danh", /^\/diemdanh$/],
    ["/doi", "đổi xu lấy lượt chat", /^\/doi$/],
    ["/lichsu", "mở lịch sử chat", /^\/lichsu$/],
    ["/moi", "mở cuộc trò chuyện mới", /^\/moi$/],
    ["/help", "xem các lệnh", /^\/(help|lenh)$/]
  ];
  function commandFor(msg) {
    var m = plain(msg);
    /* hỏi số dư kiểu tự nhiên. Có chữ số / "chia" là bài toán (số dư phép chia) → để AI trả lời */
    if (m.length <= 60 && !/\d|chia|ngan hang|la gi|lam sao|cach /.test(m)
      && (/^(vd |cho (minh |toi |em )?(hoi |xem )?)?so du\b/.test(m) || /\b(so du|bao nhieu|con|het|kiem tra|xem|check)\b.*\b(ldm|xu|luot( chat)?)\b/.test(m)
        || /\bso du\b.*\b(cua (minh|toi|em)|tai khoan)\b|\b(ldm|xu|luot)\b.*\bbao nhieu\b/.test(m))) return "/sodu";
    for (var i = 0; i < COMMANDS.length; i++) if (COMMANDS[i][2].test(m)) return COMMANDS[i][0];
    return m.charAt(0) === "/" ? "/help" : null;
  }
  function tierButtons(box) {
    TIERS.forEach(function (t) {
      var btn = el("button", { type: "button", class: "lk-ask" }, "Đổi " + t[0] + " xu → " + t[1] + " lượt");
      btn.style.marginRight = "6px"; btn.onclick = function () { exchange(t[0], t[1]); };
      box.append(btn);
    });
  }
  async function command(cmd) {
    if (cmd === "/moi") return reset();
    if (cmd === "/lichsu") return showHistory();
    var box = add("a", ""); box.style.whiteSpace = "pre-wrap";
    if (cmd === "/help") {
      box.textContent = "Các lệnh miễn phí:\n" + COMMANDS.map(function (c) { return c[0] + " — " + c[1]; }).join("\n")
        + "\n\nGõ “mở shop”, “đến hồ sơ”… để chuyển trang.";
      return;
    }
    box.textContent = "Đang xem…";
    try {
      var w = await wallet();
      if (!w) { box.textContent = "Bạn đăng nhập thì mình mới xem được nhé."; return; }
      if (cmd === "/sodu") {
        var b = await balances(w);
        box.textContent = "💰 Số dư của bạn\nLDM: " + fmt(b.ldm) + "\nXu tình bạn: " + fmt(b.xu) + "\nLượt chat: " + fmt(b.turns);
      } else if (cmd === "/doi") {
        box.textContent = "Chọn mức muốn đổi:\n"; tierButtons(box);
      } else if (cmd === "/diemdanh") {
        var st = await (await import("/js/core.js")).getDailyStatus(w.key);
        box.textContent = "📅 Chuỗi hiện tại: " + st.n + " ngày.\n" + (st.claimedToday ? "Hôm nay bạn đã nhận rồi." : "Hôm nay chưa nhận. Ra trang chủ bấm 📅 rồi bấm Nhận nhé.");
      } else {
        var r = await (await import("/js/api.js")).api("xu", { action: "quiz_status" });
        box.textContent = r.ok ? "📝 Hôm nay đã nhận thưởng làm bài " + r.used + "/" + r.cap + " lần, còn " + Math.max(0, r.cap - r.used) + " lần." : "Chưa xem được: " + r.err;
      }
    } catch (e) { console.warn("[masta] lệnh", e); box.textContent = "Chưa xem được, bạn thử lại nhé."; }
  }

  function freeReply(msg) {
    var cmd = commandFor(msg);
    if (cmd) { ui.input.value = ""; ui.chips.textContent = ""; if (cmd !== "/moi" && cmd !== "/lichsu") add("u", msg); command(cmd); return true; }
    var page = pageFor(msg), code = !page && asksGiftCode(msg);
    if (!page && !code) return false;
    ui.input.value = ""; ui.chips.textContent = "";
    add("u", msg);
    if (code) add("a", "Xin chào bạn >>>> Hiện tại tôi không được web cho phép công khai các code nhận đồ. Bạn có thể xem thông báo của web nhé.");
    else { add("a", "Ok, mình đưa bạn đến " + page[2] + " nhé…"); setTimeout(function () { location.assign(page[1]); }, 1200); }
    return true;
  }

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }

  /* ---- hiển thị câu trả lời (không dùng innerHTML với chữ từ AI) ---- */
  function inline(s, parent) {
    var re = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g, i = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > i) parent.append(s.slice(i, m.index));
      var t = m[0], bold = t[0] === "*";
      parent.append(el(bold ? "strong" : "code", bold ? {} : { class: "ic" }, bold ? t.slice(2, -2) : t.slice(1, -1)));
      i = m.index + t.length;
    }
    if (i < s.length) parent.append(s.slice(i));
  }
  function codeBlock(lang, code) {
    var w = el("div", { class: "lk-cb" }), h = el("div", { class: "h" });
    var b = el("button", { type: "button" }, "Sao chép"), pre = el("pre");
    pre.append(el("code", {}, code));
    b.onclick = function () {
      navigator.clipboard.writeText(code).then(function () { b.textContent = "Đã chép ✓"; }, function () { b.textContent = "Không chép được"; });
    };
    h.append(el("span", {}, lang || "code"), b); w.append(h, pre); return w;
  }
  function rich(text, root) {
    var lines = String(text).split("\n"), i = 0, para = [], list = null;
    function flush() { if (para.length) { var p = el("p"); inline(para.join("\n"), p); root.append(p); para = []; } }
    while (i < lines.length) {
      var ln = lines[i], f = ln.match(/^\s*```\s*([\w+#.-]*)\s*$/);
      if (f) {
        flush(); list = null; var code = []; i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i++]);
        i++; root.append(codeBlock(f[1], code.join("\n"))); root.classList.add("wide"); continue;
      }
      var li = ln.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
      if (li) {
        flush(); var tag = li[1] ? "OL" : "UL";
        if (!list || list.tagName !== tag) { list = el(tag.toLowerCase(), li[1] ? { start: li[1] } : {}); root.append(list); }
        var item = el("li"); inline(li[2], item); list.append(item); i++; continue;
      }
      list = null;
      if (!ln.trim()) { flush(); i++; continue; }
      para.push(ln.replace(/^\s*#{1,6}\s+/, "")); i++;
    }
    flush();
  }

  /* ---- đọc nội dung 1 thẻ câu sai thành chữ để gửi cho AI ---- */
  function textOf(node) {
    if (node.nodeType === 3) return node.nodeValue.replace(/\s+/g, " ");
    if (node.nodeType !== 1 || node.matches("button, script, style, .lk-ask")) return "";
    var s = Array.prototype.map.call(node.childNodes, textOf).join(""), t = node.tagName;
    if (t === "BR") return "\n";
    if (t === "SUP") return "^" + s;
    if (t === "SUB") return "_" + s;
    if (t === "U") return "[gạch chân: " + s + "]";
    return /^(DIV|P|LI|TR)$/.test(t) || node.classList.contains("lbl") ? "\n" + s + "\n" : s;
  }
  var clean = function (s) { return s.replace(/[ \t]*\n\s*/g, "\n").trim(); };

  function cardTitle(card) {
    var h = card.querySelector(".res, .review-head") || card.querySelector("span");
    var m = h && h.textContent.match(/Câu\s*[\w.]+/);
    return m ? m[0] : "câu này";
  }

  function askCard(card) {
    var passage = "";
    for (var p = card.previousElementSibling; p; p = p.previousElementSibling) {   /* bài đọc tiếng Anh nằm trước thẻ */
      if (p.classList.contains("passage")) { passage = clean(textOf(p)); break; }
      if (p.classList.contains("sec-title")) break;
    }
    var extra = card.getAttribute("data-lk-ctx") || "";
    var q = "Mình làm sai câu này, giải thích giúp mình nhé.\n\n"
      + (passage ? "Đoạn văn của đề:\n" + passage.slice(0, 4000) + "\n\n" : "")
      + (extra ? "Thông tin đi kèm câu hỏi:\n" + extra + "\n\n" : "")
      + clean(textOf(card)).slice(0, 4000);
    show(true);
    send(q, "Giải thích giúp mình " + cardTitle(card) + " (mình làm sai)");
  }

  /* gắn nút vào mọi thẻ câu sai, kể cả thẻ được vẽ sau này */
  function decorate() {
    if (ui.off) return;
    document.querySelectorAll(WRONG).forEach(function (card) {
      if (card.querySelector(":scope > .lk-ask")) return;
      var b = el("button", { type: "button", class: "lk-ask" }, "✨ Hỏi Masta câu này (−" + PRICE + " LDM)");
      b.onclick = function () { askCard(card); };
      card.append(b);
    });
  }

  /* ---- khung chat ---- */
  function add(cls, text) {
    var d = el("div", { class: "lk-m " + cls }, text);
    ui.msgs.append(d); ui.msgs.scrollTop = 1e9; return d;
  }
  function chips() {
    ui.chips.textContent = "";
    var wrong = Array.prototype.filter.call(document.querySelectorAll(WRONG), function (c) { return !c.closest(".hide"); });
    var list = wrong.length
      ? wrong.map(function (c) { return ["❓ " + cardTitle(c), function () { askCard(c); }]; })
      : hist.length ? [] : CHIPS.map(function (q) { return [q, function () { send(q); }]; });
    list.forEach(function (x) { var b = el("button", { type: "button" }, x[0]); b.onclick = x[1]; ui.chips.append(b); });
  }
  function reset() {
    if (busy) { add("e", "Mình đang trả lời, chờ chút rồi mở chat mới nhé."); return; }
    turn++; hist = []; chat = null; ui.send.disabled = false;
    render();
  }
  function show(v) {
    open = v; ui.box.hidden = !v; ui.fab.hidden = v; fit();
    if (v) { balance(); chips(); ui.msgs.scrollTop = 1e9; }
  }

  /* khung đang mở: khoá cuộn trang phía sau và co theo vùng nhìn thấy (bàn phím điện thoại) */
  var lockedScroll = null;
  function fit() {
    var on = !ui.box.hidden && ui.box.isConnected, root = document.documentElement, v = window.visualViewport;
    if (on && lockedScroll === null) { lockedScroll = root.style.overflow; root.style.overflow = "hidden"; }
    if (!on && lockedScroll !== null) { root.style.overflow = lockedScroll; lockedScroll = null; }
    var use = on && v && v.scale === 1;   /* đang phóng to bằng 2 ngón thì giữ nguyên */
    ui.box.style.height = use ? v.height + "px" : "";
    ui.box.style.top = use ? v.offsetTop + "px" : "";
  }

  async function send(msg, label) {
    if (busy) { add("e", "Mình đang trả lời câu trước, chờ chút nhé."); return; }
    if (listing) render();
    if (!label && freeReply(msg)) return;
    busy = true; var mine = ++turn;
    ui.send.disabled = true; ui.chips.textContent = "";
    if (!label) ui.input.value = "";
    add("u", label || msg);
    var typing = add("a t", "Masta đang suy nghĩ");
    typing.append(el("span", { class: "lk-dots" }));
    typing.lastChild.innerHTML = "<i></i><i></i><i></i>";
    var reply = "", err = "", ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 45000);
    var w = null, paid = false, source = null, empty = false;
    try {
      w = await wallet();
      if (!w) err = "Bạn đăng nhập rồi mới chat với Masta được nhé.";
      else if (flags(w.key).list.length >= WARN_LIMIT) {
        var sent = await report(w.key).catch(function () { return false; });
        if (mine !== turn) return;
        typing.remove(); lockNotice(sent); clearTimeout(timer); busy = false; ui.send.disabled = false; return;
      }
      else {
        if (await read(w, w.turns) > 0 && (await move(w, -1, w.turns)).ok) { paid = true; source = "turns"; }
        else {
          paid = (await move(w, -PRICE)).ok;
          if (paid) source = "ldm"; else empty = true;
        }
      }
    } catch (e) { err = "Chưa trừ được LDM, kiểm tra mạng rồi thử lại."; }
    if (paid) try {
      var m = await import("/js/api.js");
      var r = await m.api("ai", { contents: hist.slice(-6).concat({ role: "user", parts: [{ text: msg }] }) });
      if (!r.ok) err = r.err || "Masta đang trục trặc.";
      else { reply = r.reply || ""; if (!reply) err = "Masta chưa trả lời được, thử lại nhé."; }
    } catch (e) { err = "Không kết nối được. Kiểm tra mạng rồi thử lại."; }
    clearTimeout(timer);
    if (paid && err) await (source === "turns" ? move(w, 1, w.turns) : move(w, PRICE)).catch(function (e) { console.warn("[lukari] hoàn lại lỗi", e); });
    if (mine !== turn) return;
    typing.remove();
    balance();
    if (empty) {
      if (!label) ui.input.value = msg;
      await outOfMoney(w).catch(function () { add("e", "Bạn đã hết LDM."); });
    } else if (err) {
      var box = add("e", err + " ");
      var again = el("button", { type: "button", class: "lk-ask" }, "Thử lại");
      again.onclick = function () { box.remove(); send(msg, label); };
      box.append(again); ui.msgs.scrollTop = 1e9;
    } else {
      var tag = reply.match(/\[\[CANHBAO:(18\+|CACUOC|LUADAO)\]\]/);
      reply = reply.replace(/\[\[CANHBAO:[^\]]*\]\]/g, "").trim() || "Mình không giúp được nội dung này.";
      var a = add("a", ""); rich(reply, a);
      var copy = el("button", { type: "button", class: "lk-copy" }, "📋 Sao chép"), full = reply;
      copy.onclick = function () {
        navigator.clipboard.writeText(full).then(function () { copy.textContent = "✅ Đã chép"; }, function () { copy.textContent = "Không chép được"; })
          .then(function () { setTimeout(function () { copy.textContent = "📋 Sao chép"; }, 1500); });
      };
      a.append(copy);
      ui.msgs.scrollTop = a.offsetTop - ui.msgs.offsetTop - 8;   /* câu dài: hiện từ đầu */
      remember(w.key, msg, label, reply);
      hist.push({ role: "user", parts: [{ text: msg }] }, { role: "model", parts: [{ text: reply }] });
      if (tag) {
        var f = flags(w.key);
        f.list.push({ q: msg.slice(0, 500), a: reply.slice(0, 500), at: Date.now(), kind: tag[1] });
        saveFlags(w.key, f);
        if (f.list.length < WARN_LIMIT) add("e", "Cảnh báo " + f.list.length + "/" + WARN_LIMIT + ": nếu tiếp tục, Masta sẽ ngừng trả lời và gửi đoạn chat cho admin.");
        else lockNotice(await report(w.key).catch(function () { return false; }));
      }
    }
    busy = false; ui.send.disabled = false;
  }

  /* đang làm bài = khung #quiz (trang chủ, KHTN) hoặc #exam (Toán) đang hiện */
  function inExam() {
    return ["quiz", "exam"].some(function (id) { var e = document.getElementById(id); return e && !e.classList.contains("hide"); });
  }
  function sync() {
    var exam = inExam();
    if (exam) { ui.box.hidden = true; ui.fab.hidden = true; }
    else { ui.box.hidden = !open; ui.fab.hidden = open; decorate(); }
    fit();
  }

  function init() {
    document.head.append(el("style", {}, CSS));
    ui.fab = el("button", { type: "button", id: "lkFab", title: "Hỏi Masta AI", "aria-label": "Hỏi Masta AI" });
    ui.fab.innerHTML = ICON;
    ui.box = el("div", { id: "lkBox", role: "dialog", "aria-label": "Masta AI" });
    var head = el("div", { id: "lkHead" }); head.innerHTML = ICON;
    var past = el("button", { type: "button", "aria-label": "Lịch sử chat", title: "Lịch sử chat" }, "🕘");
    past.onclick = showHistory;
    var neu = el("button", { type: "button" }, "Chat mới"), close = el("button", { type: "button", "aria-label": "Đóng" }, "✕");
    var title = el("b", {}, "Masta AI"), info = el("small", { style: "display:block;font-weight:400;opacity:.85" }, PRICE + " LDM/tin ");
    ui.coins = el("span"); info.append(ui.coins); title.append(info);
    head.append(title, past, neu, close);
    ui.msgs = el("div", { id: "lkMsgs" }); ui.chips = el("div", { id: "lkChips" });
    var form = el("form", { id: "lkForm" });
    ui.input = el("input", { id: "lkIn", maxlength: "400", placeholder: "Nhắn gì đó cho Masta…", autocomplete: "off" });
    ui.send = el("button", { type: "submit", id: "lkSend" }, "Gửi");
    form.append(ui.input, ui.send);
    var terms = el("a", { id: "lkTerms", href: "/dieukhoan", target: "_blank", rel: "noopener" }, "Điều luật LDM · Masta có thể trả lời sai");
    ui.box.append(head, ui.msgs, ui.chips, form, terms);
    ui.box.hidden = true;
    document.body.append(ui.fab, ui.box);
    import("/js/settings.js").then(function (m) { return m.getSettings(); }).then(function (s) {
      if (!s.masta || !s.aiReady) { ui.off = true; open = false; document.querySelectorAll("button.lk-ask").forEach(function (b) { b.remove(); }); ui.fab.remove(); ui.box.remove(); fit(); }
    }).catch(function () {});
    ui.fab.onclick = function () { show(true); };
    close.onclick = function () { show(false); };
    neu.onclick = reset;
    form.onsubmit = function (e) { e.preventDefault(); var v = ui.input.value.trim(); if (v && !busy) send(v); };
    /* phím gõ trong khung chat không kích hoạt phím tắt của trang */
    ui.box.addEventListener("keydown", function (e) { if (e.key === "Escape") show(false); e.stopPropagation(); });
    if (window.visualViewport) ["resize", "scroll"].forEach(function (n) { window.visualViewport.addEventListener(n, fit); });
    reset(); sync();
    /* lần trước gửi chưa được thì thử lại khi mở trang */
    wallet().then(function (w) { if (w && flags(w.key).list.length >= WARN_LIMIT) return report(w.key); }).catch(function () {});
    var queued = false;
    new MutationObserver(function (muts) {
      if (queued || muts.every(function (m) { return ui.box.contains(m.target) || m.target === ui.fab; })) return;
      queued = true; setTimeout(function () { queued = false; sync(); }, 60);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  }

  window.Lukari = { open: function () { if (ui.box) show(true); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
