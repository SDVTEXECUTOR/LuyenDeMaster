/* 🎉 Màn chúc mừng lên Plus — hiện 1 lần cho mỗi lần được duyệt, trên mỗi máy */
export function celebratePlus(user, at) {
  const seen = "ldm_plusfx_" + user;
  try { if (localStorage.getItem(seen) === String(at)) return; localStorage.setItem(seen, String(at)); } catch (e) { return; }
  const o = document.createElement("div");
  o.setAttribute("role", "dialog");
  let bits = "";
  for (let i = 0; i < 60; i++) bits += `<i style="left:${Math.random() * 100}%;animation-delay:${Math.random() * 1.2}s;background:${["#fcd34d", "#e879f9", "#a78bfa", "#fff"][i % 4]}"></i>`;
  o.innerHTML = `<style>
.pfx{position:fixed;inset:0;z-index:9600;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle,#6d28d9ee,#1e0b3bf5);overflow:hidden;font-family:system-ui,sans-serif;color:#fff;text-align:center;animation:pfxIn .4s}
.pfx i{position:absolute;top:-12px;width:8px;height:14px;border-radius:2px;animation:pfxFall 2.8s linear infinite}
.pfx .c{position:relative;padding:24px;animation:pfxPop .7s cubic-bezier(.2,1.6,.4,1) both}
.pfx .d{font-size:96px;filter:drop-shadow(0 0 28px #e879f9)}
.pfx h2{font-size:1.9rem;margin:8px 0;color:#fcd34d}
.pfx button{margin-top:14px;padding:12px 28px;border:0;border-radius:999px;background:#fff;color:#6d28d9;font-weight:800;font-size:1rem;cursor:pointer}
@keyframes pfxIn{from{opacity:0}}@keyframes pfxPop{from{transform:scale(.3) rotate(-8deg);opacity:0}}
@keyframes pfxFall{to{transform:translateY(105vh) rotate(540deg)}}
@media (prefers-reduced-motion:reduce){.pfx,.pfx .c{animation:none}.pfx i{display:none}}
</style><div class="pfx">${bits}<div class="c"><div class="d">💎</div><h2>Kích hoạt Plus thành công!</h2><p>Tài khoản của bạn đã được admin duyệt.</p><button type="button">Tuyệt vời</button></div></div>`;
  o.querySelector("button").onclick = () => o.remove();
  document.body.appendChild(o);
}
