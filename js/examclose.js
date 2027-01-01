/* examclose.js — ĐẾM NGƯỢC ĐÓNG CÁC MÔN + hiệu ứng đóng.
   Giờ đóng: CLOSE_AT trong featurelock.js. Xem thử hiệu ứng (đếm 10 giây, không khoá gì): thêm ?thudong vào URL. */
import { CLOSE_AT, SUBJECTS, serverNow, fmtCountdown } from "/js/featurelock.js";

const SEEN = "ldm_closed_seen";
const CSS = `
#ecBanner{margin-bottom:16px;padding:16px;border-radius:18px;text-align:center;color:#fff;background:linear-gradient(135deg,#7f1d1d,#dc2626 55%,#ea580c);box-shadow:0 12px 32px rgba(220,38,38,.3)}
#ecBanner b{display:block;font-size:1.9rem;font-variant-numeric:tabular-nums;margin-top:4px}
#ecPill{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:2147481000;padding:7px 14px;border-radius:99px;background:#dc2626;color:#fff;font:700 .8rem system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none}
#ecFx{position:fixed;inset:0;z-index:2147482500;overflow:auto;display:flex;padding:20px;background:rgba(3,6,15,.96);color:#fff;font-family:system-ui,sans-serif;text-align:center;animation:ecIn .4s both}
#ecFx .wrap{margin:auto;width:min(560px,100%)}
#ecFx .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
#ecFx .t{position:relative;padding:14px 6px;border-radius:14px;background:#1e293b;border:2px solid #334155;font-size:.78rem;font-weight:700;overflow:hidden;transition:border-color .2s}
#ecFx .t span{position:relative;z-index:1}
#ecFx .t i{display:block;font-size:1.8rem;font-style:normal;margin-bottom:4px}
#ecFx .t.shut{border-color:#ef4444;animation:ecShake .35s}
#ecFx .t.shut::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(#450a0a 0 9px,#7f1d1d 9px 11px);animation:ecDrop .28s cubic-bezier(.5,0,1,1) both}
#ecFx .t.shut::after{content:"🔒";position:absolute;left:0;right:0;top:10px;height:44px;display:grid;place-items:center;font-size:2rem;animation:ecStamp .3s .22s both}
#ecFx .end{visibility:hidden;margin-top:22px}
#ecFx .end.on{visibility:visible;animation:ecStamp .5s both}
#ecFx h1{margin:0 0 6px;font-size:1.6rem;color:#f87171}
#ecFx button{margin-top:14px;padding:12px 28px;border:0;border-radius:12px;background:#dc2626;color:#fff;font:700 1rem system-ui;cursor:pointer}
@keyframes ecIn{from{opacity:0}}
@keyframes ecDrop{from{transform:translateY(-100%)}}
@keyframes ecStamp{from{opacity:0;transform:scale(2.6)}}
@keyframes ecShake{25%{transform:translate(-5px,3px)}50%{transform:translate(5px,-2px)}75%{transform:translate(-3px,1px)}}
@media (prefers-reduced-motion:reduce){#ecFx,#ecFx *,#ecFx *::before,#ecFx *::after{animation:none!important}}`;

function playFx() {
  if (document.getElementById("ecFx")) return;
  /* màn hình năm mới đang che => đợi tắt rồi mới diễn */
  if (document.getElementById("nyBox") || document.hidden) { setTimeout(playFx, 500); return; }
  const el = document.createElement("div"); el.id = "ecFx";
  el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Đã đóng tất cả các môn");
  el.innerHTML = '<div class="wrap"><div class="grid">' +
    SUBJECTS.map((s) => '<div class="t"><i>' + s.icon + "</i><span>" + s.label + "</span></div>").join("") +
    '</div><div class="end"><h1>⛔ ĐÃ ĐÓNG TẤT CẢ CÁC MÔN</h1><div>Đợt ôn thi đã kết thúc.</div><button type="button">Về trang chủ</button></div></div>';
  document.body.appendChild(el);
  el.querySelector("button").onclick = () => el.remove();
  const tiles = el.querySelectorAll(".t");
  tiles.forEach((t, i) => setTimeout(() => { t.classList.add("shut"); if (navigator.vibrate) navigator.vibrate(40); }, 600 + i * 330));
  setTimeout(() => el.querySelector(".end").classList.add("on"), 900 + tiles.length * 330);
}

let started = false;
export function startExamClose(opts) {
  if (started) return; started = true;
  const demo = new URLSearchParams(location.search).has("thudong");
  const target = demo ? serverNow() + 10000 : CLOSE_AT;
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

  const banner = document.createElement("div"); banner.id = "ecBanner";
  const grid = document.querySelector(".subjgrid"); if (grid) grid.before(banner);
  const pill = document.createElement("div"); pill.id = "ecPill"; pill.hidden = true; document.body.appendChild(pill);

  let timer = null, done = false;
  const tick = () => {
    const left = target - serverNow(), quiz = document.getElementById("quiz");
    if (left > 0) {
      const cd = fmtCountdown(left);
      banner.innerHTML = "⏳ Web đóng tất cả các môn lúc 13:00 Thứ Bảy 02/01<b>" + cd + "</b>";
      pill.textContent = "⏳ Đóng môn sau " + cd;
      pill.hidden = !(quiz && !quiz.classList.contains("hide"));
      return;
    }
    if (done) return; done = true;
    clearInterval(timer); pill.remove();
    banner.innerHTML = "🔒 Đã đóng tất cả các môn";
    if (demo) { playFx(); return; }
    opts.onClose();
    let seen = null; try { seen = localStorage.getItem(SEEN); localStorage.setItem(SEEN, String(CLOSE_AT)); } catch (e) {}
    if (seen !== String(CLOSE_AT)) playFx();
  };
  timer = setInterval(tick, 500); tick();
}
