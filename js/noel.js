/* noel.js — module dùng chung cho sự kiện Noel (hub + 4 game).
   Dữ liệu người chơi: profiles/<user>/noel = { rescued, pts, up:{...}, best:{catch,snow}, u }
   Cây thông: profiles/<user>/noelTree (chuỗi JSON). Tim: noel_hearts/<chủ cây>/<người thả>.
   Bật/tắt sự kiện: config/noelEnabled (mặc định BẬT nếu chưa có). */
import { db, loadSession, saveSession, keyOf, isAdminSession } from "/js/core.js";
import { ref, get, set, update, remove, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

export { db, keyOf, isAdminSession };
export const REINDEER = [
  { n: "Dasher", c: "#f59e0b" }, { n: "Dancer", c: "#a78bfa" }, { n: "Prancer", c: "#38bdf8" },
  { n: "Vixen", c: "#f472b6" }, { n: "Comet", c: "#34d399" }, { n: "Cupid", c: "#fb7185" },
  { n: "Donner", c: "#fbbf24" }, { n: "Blitzen", c: "#60a5fa" }, { n: "Rudolph", c: "#ef4444" }
];
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmt = (n) => Number(n || 0).toLocaleString("vi-VN");

/* ── phiên đăng nhập ── */
export function requireSession() {
  const s = loadSession();
  if (!s || !s.username) { location.replace("/login"); throw new Error("NO_SESSION"); }
  saveSession(s);                    // để isAdminSession() hoạt động
  return s;
}

/* ── bật/tắt sự kiện ── */
export async function isNoelOn() {
  if (!db) return true;
  try { const sn = await get(ref(db, "config/noelEnabled")); return !sn.exists() || sn.val() !== false; }
  catch (e) { return true; }
}
export async function setNoelOn(on) {
  if (!db || !isAdminSession()) return false;
  try { await set(ref(db, "config/noelEnabled"), !!on); return true; } catch (e) { return false; }
}
/* gọi ở đầu mỗi trang Noel: tắt sự kiện thì chỉ admin vào được */
export async function gate(session) {
  const on = await isNoelOn();
  if (on || isAdminSession()) return { on, admin: isAdminSession() };
  document.body.innerHTML = '<div style="min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px;background:#0b1020;color:#fff;font-family:Inter,system-ui,sans-serif"><div><div style="font-size:4rem">🎄</div><h2>Sự kiện Noel đã kết thúc</h2><p style="opacity:.7">Hẹn gặp lại mùa Giáng sinh sau!</p><a href="/" style="color:#7dd3fc">← Về trang chủ</a></div></div>';
  throw new Error("NOEL_OFF");
}

/* ── dữ liệu người chơi ── */
const base = () => ({ rescued: 0, pts: 0, up: {}, best: { catch: 0, snow: 0 } });
function norm(v) {
  const o = base(); if (!v) return o;
  o.rescued = Math.max(0, Math.min(9, Number(v.rescued) || 0));
  o.pts = Math.max(0, Number(v.pts) || 0);
  o.up = Object.assign({}, v.up || {});
  o.best = Object.assign({ catch: 0, snow: 0 }, v.best || {});
  return o;
}
const nref = (user) => ref(db, `profiles/${keyOf(user)}/noel`);

async function ensureProfile(user) {
  const k = keyOf(user), r = ref(db, `profiles/${k}`);
  const sn = await get(r); if (sn.exists()) return;
  await set(r, { avatar: "🐱", avatarImg: "", bio: "", coins: 0, totalQuizzes: 0, loginCount: 1, streak: 1, lastLogin: Date.now(), createdAt: Date.now() });
}
export async function loadNoel(user) {
  try { const sn = await get(nref(user)); return norm(sn.exists() ? sn.val() : null); } catch (e) { return base(); }
}
async function tx(user, fn) {
  await ensureProfile(user);
  let out = null;
  await runTransaction(nref(user), (cur) => {
    const n = norm(cur); const r = fn(n); out = n;
    /* cur === null có thể chỉ là cache rỗng: trả về giá trị mặc định để server so sánh và chạy lại với dữ liệu thật (không abort) */
    if (r === false) return cur === null ? n : undefined;
    n.u = Date.now(); return n;
  });
  return out;
}
export const addPts = (user, add) => tx(user, n => { n.pts += Math.max(0, Math.floor(add)); });
export const setBest = (user, game, score) => tx(user, n => { if (score <= (n.best[game] || 0)) return false; n.best[game] = Math.floor(score); });
export const rescueReindeer = (user, level) => tx(user, n => { if (n.rescued !== level - 1) return false; n.rescued = level; });
export async function buyUpgrade(user, key, cost, maxLv) {
  let ok = false;
  const r = await tx(user, n => {
    ok = false;
    const lv = Number(n.up[key]) || 0;
    if (n.pts < cost || lv >= maxLv) return false;
    n.pts -= cost; n.up[key] = lv + 1; ok = true;
  });
  return { ok, noel: r };
}

/* ── cây thông ── */
export async function loadTree(user) {
  try { const sn = await get(ref(db, `profiles/${keyOf(user)}/noelTree`)); return sn.exists() ? parseTree(sn.val()) : null; } catch (e) { return null; }
}
export const parseTree = (s) => { try { const t = JSON.parse(s); return t && Array.isArray(t.items) ? t : null; } catch (e) { return null; } };
export async function saveTree(user, tree) {
  await ensureProfile(user);
  const s = JSON.stringify({ v: 1, items: tree.items.slice(0, 60), t: Date.now() });
  await set(ref(db, `profiles/${keyOf(user)}/noelTree`), s);
}
export async function toggleHeart(ownerKey, myKey, on) {
  const r = ref(db, `noel_hearts/${ownerKey}/${myKey}`);
  if (on) await set(r, Date.now()); else await remove(r);
}
export async function loadHearts() {
  try { const sn = await get(ref(db, "noel_hearts")); return sn.exists() ? sn.val() : {}; } catch (e) { return {}; }
}

/* vẽ cây (SVG). items: [kind, x, y] với x,y trong 0..300 / 0..400 */
export const TREE_KINDS = {
  b1: "#ef4444", b2: "#3b82f6", b3: "#facc15", b4: "#a855f7", b5: "#f472b6", b6: "#22d3ee",
  l: "💡", s: "⭐", g1: "🎁", g2: "🎀", c: "🍬", k: "🔔", f: "❄️", o: "🧦"
};
export function treeSVG(items, opts) {
  opts = opts || {};
  const parts = items.map((it, i) => {
    const [k, x, y] = it; const col = TREE_KINDS[k];
    const sel = opts.sel === i ? ' stroke="#fff" stroke-width="2" stroke-dasharray="3"' : "";
    if (k[0] === "b") return `<g data-i="${i}"><circle cx="${x}" cy="${y}" r="11" fill="${col}"${sel}/><circle cx="${x - 3.5}" cy="${y - 4}" r="3" fill="#fff" opacity=".55"/></g>`;
    if (k === "s") return `<g data-i="${i}"><text x="${x}" y="${y}" font-size="34" text-anchor="middle" dominant-baseline="central"${sel}>⭐</text></g>`;
    return `<g data-i="${i}"><text x="${x}" y="${y}" font-size="22" text-anchor="middle" dominant-baseline="central">${col}</text>${opts.sel === i ? `<circle cx="${x}" cy="${y}" r="16" fill="none" stroke="#fff" stroke-dasharray="3"/>` : ""}</g>`;
  }).join("");
  return `<svg viewBox="0 0 300 400" class="treesvg" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="tg${opts.id || 0}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22c55e"/><stop offset="1" stop-color="#15803d"/></linearGradient></defs>
<rect x="132" y="330" width="36" height="46" rx="4" fill="#92400e"/>
<polygon points="150,40 70,170 230,170" fill="url(#tg${opts.id || 0})"/>
<polygon points="150,100 52,240 248,240" fill="url(#tg${opts.id || 0})"/>
<polygon points="150,170 30,330 270,330" fill="url(#tg${opts.id || 0})"/>
${parts}</svg>`;
}

/* ── hiệu ứng tuyết rơi ── */
export function startSnow(canvas, count) {
  const c = canvas.getContext("2d"); let W, H, fl = [], run = true;
  const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function size() { const d = Math.min(devicePixelRatio || 1, 2); W = canvas.width = innerWidth * d; H = canvas.height = innerHeight * d; fl = Array.from({ length: count || 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: (.8 + Math.random() * 2.2) * d, v: (.3 + Math.random()) * d, p: Math.random() * 6.28 })); }
  size(); addEventListener("resize", size);
  (function f(t) {
    if (!run) return; c.clearRect(0, 0, W, H); c.fillStyle = "rgba(255,255,255,.8)";
    for (const s of fl) { if (!rm) { s.y += s.v; s.x += Math.sin(t / 900 + s.p) * .4; } if (s.y > H + 5) { s.y = -5; s.x = Math.random() * W; } c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.2832); c.fill(); }
    requestAnimationFrame(f);
  })(0);
  return () => { run = false; };
}

export function daysToXmas() {
  const n = new Date(), y = n.getFullYear(); let t = new Date(y, 11, 25, 0, 0, 0);
  if (n > new Date(y, 11, 26)) t = new Date(y + 1, 11, 25);
  return { ms: t - n, isDay: n.getMonth() === 11 && n.getDate() === 25 };
}

/* toast */
export function toast(msg) {
  let t = document.getElementById("nToast");
  if (!t) { t = document.createElement("div"); t.id = "nToast"; t.className = "ntoast"; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2400);
}
