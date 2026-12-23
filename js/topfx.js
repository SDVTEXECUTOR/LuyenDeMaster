/* js/topfx.js — 🏆 Màn ăn mừng khi lọt Top 3: tia sáng, pháo hoa, mưa giấy, cúp. Không dùng thư viện. */
const TIERS = [
  { title: "TOP 1 · QUÁN QUÂN", icon: "👑", c: "#fbbf24", c2: "#fff3b0" },
  { title: "TOP 2 · Á QUÂN", icon: "🥈", c: "#cbd5e1", c2: "#ffffff" },
  { title: "TOP 3 · XUẤT SẮC", icon: "🥉", c: "#f59e6b", c2: "#ffe0c7" }
];

export function celebrateTop({ rank, name, score, time, stillHere }) {
  if (document.getElementById("topFx")) return;
  /* chờ hiệu ứng nhận LDM chạy xong rồi mới hiện */
  if (document.getElementById("collectOverlay")) return void setTimeout(() => celebrateTop({ rank, name, score, time, stillHere }), 400);
  if (stillHere && !stillHere()) return;
  const t = TIERS[rank - 1]; if (!t) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const box = document.createElement("div");
  box.id = "topFx"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", t.title);
  box.style.cssText = `--c:${t.c};--c2:${t.c2}`;
  box.innerHTML = `<style>
#topFx{position:fixed;inset:0;z-index:6000;display:grid;place-items:center;overflow:hidden;background:radial-gradient(circle,rgba(30,27,75,.92),rgba(2,6,23,.97));animation:tfIn .4s both}
#topFx canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#topFx .rays{position:absolute;left:50%;top:50%;width:220vmax;height:220vmax;margin:-110vmax 0 0 -110vmax;background:repeating-conic-gradient(var(--c) 0 6deg,transparent 6deg 18deg);opacity:.13;-webkit-mask:radial-gradient(circle,#000,transparent 55%);mask:radial-gradient(circle,#000,transparent 55%);animation:tfSpin 24s linear infinite}
#topFx .cd{box-sizing:border-box;position:relative;text-align:center;color:#fff;padding:28px 24px;width:min(340px,88vw);border-radius:24px;border:2px solid var(--c);background:rgba(15,23,42,.72);box-shadow:0 0 30px var(--c),0 0 90px -20px var(--c);animation:tfPop .8s .15s cubic-bezier(.2,1.6,.4,1) both}
#topFx .ic{font-size:5rem;line-height:1.1;filter:drop-shadow(0 0 18px var(--c));animation:tfFloat 2.4s ease-in-out infinite}
#topFx h2{margin:8px 0;font-size:1.55rem;font-weight:900;background:linear-gradient(100deg,var(--c) 30%,var(--c2) 50%,var(--c) 70%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:tfShine 2s linear infinite}
#topFx .nm{font-size:1.2rem;font-weight:800;overflow-wrap:anywhere}
#topFx .sc{font-size:3rem;font-weight:900;color:var(--c);margin:6px 0}
#topFx button{box-sizing:border-box;margin-top:14px;width:100%;padding:12px;border:0;border-radius:12px;background:var(--c);color:#111827;font-weight:800;font-size:1rem;cursor:pointer}
@keyframes tfIn{from{opacity:0}}@keyframes tfSpin{to{transform:rotate(360deg)}}@keyframes tfPop{from{opacity:0;transform:scale(.3) translateY(60px)}}
@keyframes tfFloat{50%{transform:translateY(-10px) rotate(4deg)}}@keyframes tfShine{to{background-position:-250% 0}}
@media (prefers-reduced-motion:reduce){#topFx,#topFx *{animation:none!important}}
</style><div class="rays"></div><canvas></canvas>
<div class="cd"><div class="ic">${t.icon}</div><h2>${t.title}</h2><div class="nm"></div><div class="sc"></div><div class="tm"></div><button type="button">Tuyệt vời! 🎉</button></div>`;
  box.querySelector(".nm").textContent = name;
  box.querySelector(".sc").textContent = score + "đ";
  box.querySelector(".tm").textContent = "⏱ " + time;
  document.body.appendChild(box);

  let alive = true, raf = 0;
  const close = () => { if (!alive) return; alive = false; cancelAnimationFrame(raf); clearTimeout(auto); removeEventListener("keydown", esc); box.remove(); };
  const esc = (e) => { if (e.key === "Escape") close(); };
  const auto = setTimeout(close, 12000);
  addEventListener("keydown", esc);
  const btn = box.querySelector("button"); btn.onclick = close; btn.focus();
  if (calm) return;

  const cv = box.querySelector("canvas"), g = cv.getContext("2d");
  const d = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
  cv.width = W * d; cv.height = H * d; g.scale(d, d);
  const colors = [t.c, t.c2, "#f43f5e", "#22d3ee", "#a855f7", "#4ade80"], pick = () => colors[(Math.random() * colors.length) | 0];
  const sparks = [], paper = Array.from({ length: rank === 1 ? 140 : 80 }, () => ({ x: Math.random() * W, y: -Math.random() * H, vy: 1.5 + Math.random() * 2.5, w: 5 + Math.random() * 6, a: Math.random() * 6.28, c: pick() }));
  const boom = () => {
    const x = W * (.12 + Math.random() * .76), y = H * (.1 + Math.random() * .4), c = pick();
    for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, v = 1.5 + Math.random() * 4; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c }); }
  };
  let last = 0;
  const frame = (now) => {
    if (!alive) return;
    if (now - last > (rank === 1 ? 450 : 750)) { last = now; boom(); }
    g.clearRect(0, 0, W, H);
    for (const p of paper) {
      p.y += p.vy; p.a += .08; p.x += Math.sin(p.a) * .8; if (p.y > H + 10) { p.y = -10; p.x = Math.random() * W; }
      g.fillStyle = p.c; g.fillRect(p.x, p.y, p.w, p.w * .55 * Math.abs(Math.cos(p.a)) + 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.x += s.vx; s.y += s.vy; s.vx *= .97; s.vy = s.vy * .97 + .05; s.life -= .016;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      g.globalAlpha = s.life; g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, 2.4, 0, 6.283); g.fill(); g.globalAlpha = 1;
    }
    raf = requestAnimationFrame(frame);
  };
  boom(); raf = requestAnimationFrame(frame);
}
