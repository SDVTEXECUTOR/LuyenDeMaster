/* js/tet.js — khung đếm ngược Tết âm lịch + hiệu ứng khi đến giờ (TETCUTSCENE.html).
   - Còn 15 giây: tự mở hiệu ứng, drone đếm 10 → 1 rồi bung màn Tết.
   - Ai chưa xem: lần vào web sau sẽ được chiếu (tới hết rằm tháng Giêng). Nhớ theo từng máy/trình duyệt.
   - Xem thử trước Tết: mở web kèm ?thutet ở cuối địa chỉ (đếm ngược 14 giây, không tính là đã xem). */
(function () {
  "use strict";
  var TET = Date.parse("2027-02-06T00:00:00+07:00");     // mùng 1 Tết Đinh Mùi
  var UNTIL = Date.parse("2027-02-21T00:00:00+07:00");   // qua rằm tháng Giêng: thôi chiếu, ẩn khung
  var KEY = "ldm_tet2027_seen";
  var test = /[?&]thutet\b/.test(location.search);
  var at = test ? Date.now() + 14000 : TET, until = test ? at + 86400000 : UNTIL;
  var box = document.getElementById("tetBox");
  if (Date.now() >= until) return;
  var seen = false, offered = false, watched = 0, overlay = null, shown = "", cells = [];
  try { seen = !test && localStorage.getItem(KEY) === "1"; } catch (e) {}
  function markSeen() { if (test) return; seen = true; try { localStorage.setItem(KEY, "1"); } catch (e) {} }

  var css = document.createElement("style");
  css.textContent =
    ".tet-card{position:relative;overflow:hidden;margin:0 0 16px;padding:18px 14px 16px;border-radius:18px;text-align:center;color:#fff;border:2px solid #f7c948;" +
    "background:radial-gradient(circle at 50% -30%,#ff6a3d 0,#c8101f 45%,#7a0613 100%);box-shadow:0 10px 30px rgba(200,16,31,.35),inset 0 0 0 4px rgba(247,201,72,.22)}" +
    ".tet-card::after{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 40%,rgba(255,240,180,.28) 50%,transparent 60%);transform:translateX(-100%);animation:tetShine 4.5s ease-in-out infinite;pointer-events:none}" +
    ".tet-title{font-weight:900;font-size:1.08rem;color:#ffe89a;text-shadow:0 2px 8px rgba(0,0,0,.45)}" +
    ".tet-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-width:360px;margin:12px auto 10px}" +
    ".tet-grid div{padding:9px 2px 7px;border-radius:12px;background:rgba(60,0,8,.5);border:1px solid rgba(247,201,72,.55)}" +
    ".tet-grid b{display:block;font-size:1.65rem;line-height:1.1;font-variant-numeric:tabular-nums;color:#ffd75a;text-shadow:0 0 14px rgba(255,190,60,.75)}" +
    ".tet-grid span{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;opacity:.9}" +
    ".tet-sub{font-size:.84rem;font-weight:600;opacity:.95}" +
    ".tet-card .tet-deco{position:absolute;top:-4px;font-size:1.7rem;transform-origin:50% 0;animation:tetSwing 2.6s ease-in-out infinite alternate}" +
    ".tet-card button{position:relative;z-index:1;margin-top:12px;padding:10px 22px;border-radius:99px;border:0;font:800 .95rem system-ui,sans-serif;color:#7a0613;background:linear-gradient(180deg,#fff0a8,#f7b928);box-shadow:0 4px 14px rgba(0,0,0,.3);cursor:pointer}" +
    "@keyframes tetShine{55%,100%{transform:translateX(100%)}}@keyframes tetSwing{from{transform:rotate(-9deg)}to{transform:rotate(9deg)}}" +
    "@media (prefers-reduced-motion:reduce){.tet-card::after,.tet-card .tet-deco{animation:none}}";
  document.head.appendChild(css);

  function render(left) {
    if (!box) return;
    var mode = left > 0 ? "count" : "done";
    if (mode !== shown) {
      shown = mode;
      box.innerHTML = '<div class="tet-card"><span class="tet-deco" style="left:10px">🏮</span><span class="tet-deco" style="right:10px">🏮</span>' +
        (mode === "count"
          ? '<div class="tet-title">Đếm ngược Tết Đinh Mùi</div><div class="tet-grid">' +
            ["Ngày", "Giờ", "Phút", "Giây"].map(function (n) { return "<div><b>00</b><span>" + n + "</span></div>"; }).join("") +
            '</div><div class="tet-sub">🌸 Mùng 1 Tết: Thứ Bảy, 06/02/2027 🌸</div>'
          : '<div class="tet-title">🎆 Chúc mừng năm mới! 🎆</div><div class="tet-sub">Xuân Đinh Mùi 2027 · An khang thịnh vượng, học hành tấn tới 🧧</div><button type="button">▶ Xem lại hiệu ứng</button>') +
        "</div>";
      cells = box.querySelectorAll(".tet-grid b");
      var again = box.querySelector("button"); if (again) again.onclick = open;
    }
    if (mode !== "count") return;
    var s = Math.ceil(left / 1000);
    [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].forEach(function (v, i) {
      var t = (v < 10 ? "0" : "") + v; if (cells[i].textContent !== t) cells[i].textContent = t;
    });
  }

  function open() {
    if (overlay) return;
    offered = true; watched = 0;
    var wrap = document.createElement("div"), f = document.createElement("iframe"), b = document.createElement("button");
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483600;background:#16040a;transition:opacity .6s";
    f.src = "/TETCUTSCENE.html?at=" + at; f.title = "Chúc mừng năm mới Đinh Mùi";
    f.style.cssText = "width:100%;height:100%;border:0;display:block";
    b.type = "button"; b.textContent = "Vào web ➜";
    b.style.cssText = "position:absolute;left:50%;transform:translateX(-50%);bottom:calc(4vh + env(safe-area-inset-bottom,0px));padding:13px 34px;border:1.5px solid #f7c948;border-radius:99px;background:rgba(110,6,18,.85);color:#ffe89a;font:800 1rem system-ui,sans-serif;cursor:pointer;white-space:nowrap";
    b.onclick = function () {
      if (Date.now() >= at) markSeen();
      wrap.style.opacity = "0"; overlay = null; setTimeout(function () { wrap.remove(); }, 650);
    };
    wrap.appendChild(f); wrap.appendChild(b); document.body.appendChild(wrap);
    overlay = wrap;
  }

  var timer;
  function tick() {
    var now = Date.now(), left = at - now;
    if (now >= until) { clearInterval(timer); if (box) box.innerHTML = ""; return; }
    render(left);
    if (!offered && !seen && left <= 15000) open();
    /* đã xem đủ 8 giây sau giao thừa (màn hình đang bật) thì coi như đã xem */
    if (overlay && left <= 0 && !document.hidden && !seen) { watched += .25; if (watched >= 8) markSeen(); }
  }
  timer = setInterval(tick, 250); tick();
})();
