/* /messenger/data.js — LỚP DỮ LIỆU CỦA MESSENGER (bạn bè, chat, quà Xu tình bạn)
   Firebase:
     friends/<me>/<peer>        {n, at}                    danh sách bạn bè (ghi 2 phía)
     freqs/<to>/<from>          {n, at}                    lời mời kết bạn
     inbox/<me>/<peer>          {n, l, at, u, m, p}        hộp thư: tên, tin cuối, chưa đọc, tắt thông báo, p=in|out|ok
     chats/<pair>/meta          {a,b,na,nb,ok,dec}         ok = hai bên đã đồng ý nhắn tin
     chats/<pair>/msgs/<id>     {f,t,at,x?,r?}             tin nhắn (tự xoá sau 24h)
     chats/<pair>/typing/<me>   ts
     gifts/<pair>               {day,target,n,s,c}         quà Xu tình bạn trong ngày (target ngẫu nhiên 1..20)
     friendCoins/<me>           number                     số dư Xu tình bạn
     chatBlocks/<me>/<peer>     true
     chatReports/<id>           {by,against,t,at,pair}
     streaks/<pair>             {last,n}                   chuỗi ngày nhận quà (thưởng thêm tối đa +5 xu)
     challenges/<pair>/<id>     {id,at,a:{key,n,s,ms},b,res}  thách đấu cùng đề (thắng +10 xu, hoà mỗi người +3)
     presence/<me>              {show,doing,at}            "đang làm đề gì" (mặc định TẮT)
     friendShop/<me>            {owned:{id:true},bubble,badge}  đồ mua bằng Xu tình bạn
   pair = hai key đã sắp xếp nối bằng "|".  Không có Auth thật: danh tính lấy từ session trên máy. */
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, get, set, remove, push, update, runTransaction, onValue, query, limitToLast }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { FIREBASE_CONFIG, SESSION_KEY, SESSION_KEY_KHTN } from "/js/config.js";

export const TTL = 24 * 3600 * 1000;       // tin tự xoá sau 24 giờ
export const MAX_LEN = 300;
export const GIFT_COINS = 5;
export const GIFT_MAX = 20;
export const REACTIONS = ["👍", "❤️", "😂"];

const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
export const db = getDatabase(app);

export const keyOf = (u) => encodeURIComponent(String(u).trim().toLowerCase()).replace(/[.#$\[\]]/g, "_");
export const pairId = (a, b) => [a, b].sort().join("|");
export const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const R = (p) => ref(db, p);

export function me() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY_KHTN) || localStorage.getItem(SESSION_KEY) || "null");
    if (!s || !s.username) return null;
    return { key: s.key || keyOf(s.username), username: s.username, name: s.name || s.username, cls: s.cls || "" };
  } catch (e) { return null; }
}

/* ─── theo dõi realtime ─── */
const watch = (path, cb, q) => onValue(q ? q(R(path)) : R(path), (s) => cb(s.val()), () => cb(null));
export const watchInbox = (k, cb) => watch("inbox/" + k, cb);
export const watchReqs = (k, cb) => watch("freqs/" + k, cb);
export const watchFriends = (k, cb) => watch("friends/" + k, cb);
export const watchCoins = (k, cb) => watch("friendCoins/" + k, (v) => cb(Number(v) || 0));
export const watchMeta = (pair, cb) => watch("chats/" + pair + "/meta", cb);
export const watchMsgs = (pair, cb) => watch("chats/" + pair + "/msgs", cb, (r) => query(r, limitToLast(150)));
export const watchTyping = (pair, cb) => watch("chats/" + pair + "/typing", cb);
export const watchGift = (pair, cb) => watch("gifts/" + pair, cb);
export const watchBlocks = (k, cb) => watch("chatBlocks/" + k, cb);

/* ─── tìm người ─── */
let _acc = null, _accAt = 0;
export async function allUsers() {
  if (_acc && Date.now() - _accAt < 120000) return _acc;
  const s = await get(R("accounts")), out = [];
  if (s.exists()) s.forEach((c) => { const v = c.val(); if (v && v.username) out.push({ key: c.key, username: v.username, name: v.name || v.username, cls: v.cls || "" }); });
  _acc = out; _accAt = Date.now(); return out;
}
export async function findUsers(q, selfKey) {
  q = String(q || "").trim().toLowerCase(); if (!q) return [];
  const us = await allUsers();
  return us.filter((u) => u.key !== selfKey && (u.username.toLowerCase().includes(q) || u.name.toLowerCase().includes(q))).slice(0, 20);
}
/* /messenger/<tên>: khớp username trước, sau đó tên hiển thị */
export async function resolveUser(text) {
  const t = decodeURIComponent(String(text || "")).trim(); if (!t) return null;
  const us = await allUsers(), k = keyOf(t), low = t.toLowerCase();
  return us.find((u) => u.key === k) || us.find((u) => u.name.toLowerCase() === low) || null;
}

/* ─── bạn bè ─── */
export async function isFriend(a, b) { return (await get(R(`friends/${a}/${b}`))).exists(); }
export async function sendFriendReq(m, peer) {
  if (await isFriend(m.key, peer.key)) return "already";
  if ((await get(R(`freqs/${m.key}/${peer.key}`))).exists()) return acceptFriend(m, peer);   // họ đã mời mình -> thành bạn luôn
  await set(R(`freqs/${peer.key}/${m.key}`), { n: m.name, at: Date.now() });
  return "sent";
}
export async function acceptFriend(m, peer) {
  const at = Date.now();
  await set(R(`friends/${m.key}/${peer.key}`), { n: peer.name, at });
  await set(R(`friends/${peer.key}/${m.key}`), { n: m.name, at });
  await remove(R(`freqs/${m.key}/${peer.key}`)); await remove(R(`freqs/${peer.key}/${m.key}`));
  await acceptChat(m, peer);                     // bạn bè thì chat thoải mái
  return "friends";
}
export const declineFriend = (m, peer) => remove(R(`freqs/${m.key}/${peer.key}`));
export const cancelFriendReq = (m, peer) => remove(R(`freqs/${peer.key}/${m.key}`));
export async function unfriend(m, peer) { await remove(R(`friends/${m.key}/${peer.key}`)); await remove(R(`friends/${peer.key}/${m.key}`)); }

/* ─── chặn / báo cáo ─── */
export async function blockUser(m, peer) {
  await set(R(`chatBlocks/${m.key}/${peer.key}`), true);
  await unfriend(m, peer); await remove(R(`inbox/${m.key}/${peer.key}`)); await remove(R(`freqs/${m.key}/${peer.key}`));
}
export const unblockUser = (m, peer) => remove(R(`chatBlocks/${m.key}/${peer.key}`));
export async function reportUser(m, peer, text) {
  await push(R("chatReports"), { by: m.key, against: peer.key, t: String(text || "").slice(0, 300), at: Date.now(), pair: pairId(m.key, peer.key) });
}

/* ─── cuộc trò chuyện ─── */
export async function acceptChat(m, peer) {
  const pair = pairId(m.key, peer.key), [a, b] = [m.key, peer.key].sort();
  const names = { [m.key]: m.name, [peer.key]: peer.name };
  await update(R(`chats/${pair}/meta`), { a, b, na: names[a], nb: names[b], ok: true, dec: null });
  await update(R(`inbox/${m.key}/${peer.key}`), { n: peer.name, p: "ok" }).catch(() => {});
  await update(R(`inbox/${peer.key}/${m.key}`), { n: m.name, p: "ok" }).catch(() => {});
}
export async function declineChat(m, peer) {
  await update(R(`chats/${pairId(m.key, peer.key)}/meta`), { dec: true });
  await remove(R(`inbox/${m.key}/${peer.key}`));
}
export const markRead = async (m, peerKey) => { try { const s = await get(R(`inbox/${m.key}/${peerKey}/u`)); if (Number(s.val()) > 0) await set(R(`inbox/${m.key}/${peerKey}/u`), 0); } catch (e) {} };
export const setMuted = (m, peerKey, v) => update(R(`inbox/${m.key}/${peerKey}`), { m: !!v });

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|vn|io|gg|me|xyz|tk|ly|app|link)\b)/i;
let _lastSend = 0, _core = null;
async function badWords(t) { try { _core = _core || await import("/js/core.js"); return _core.checkProfanity(t); } catch (e) { return false; } }

/* Gửi tin. Trả về {ok:true} hoặc {err:"..."} */
export async function sendMessage(m, peer, text, extra) {
  text = String(text || "").trim();
  if (!text) return { err: "Hãy nhập nội dung." };
  if (text.length > MAX_LEN) return { err: "Tối đa " + MAX_LEN + " ký tự." };
  if (Date.now() - _lastSend < 1100) return { err: "Bạn gửi hơi nhanh, chậm lại một chút nhé." };
  if (!extra && URL_RE.test(text)) return { err: "Chưa cho gửi link. Hãy nhập chữ thôi nhé." };
  if (!extra && await badWords(text)) return { err: "Tin nhắn chứa từ không phù hợp." };
  const pair = pairId(m.key, peer.key), now = Date.now();
  if ((await get(R(`chatBlocks/${peer.key}/${m.key}`))).exists()) return { err: "Bạn không thể nhắn tin cho người này." };
  if ((await get(R(`chatBlocks/${m.key}/${peer.key}`))).exists()) return { err: "Bạn đang chặn người này. Hãy bỏ chặn trước." };
  const friend = await isFriend(m.key, peer.key);
  let meta = (await get(R(`chats/${pair}/meta`))).val();
  if (!meta) { const [a, b] = [m.key, peer.key].sort(), nm = { [m.key]: m.name, [peer.key]: peer.name }; meta = { a, b, na: nm[a], nb: nm[b], ok: false }; await set(R(`chats/${pair}/meta`), meta); }
  if (friend && !meta.ok) { await update(R(`chats/${pair}/meta`), { ok: true, dec: null }); meta.ok = true; }
  if (!meta.ok) {
    if (meta.dec) return { err: "Người này đã từ chối nhận tin nhắn." };
    const ms = (await get(R(`chats/${pair}/msgs`))).val() || {};
    const mine = Object.values(ms).filter((x) => x.f === m.key && x.at > now - TTL).length;
    if (mine >= 1) return { err: "Chưa là bạn nên chỉ gửi được 1 tin nhắn chờ. Hãy đợi họ đồng ý." };
  }
  _lastSend = now;
  const msg = { f: m.key, t: text, at: now }; if (extra && extra.x) msg.x = extra.x;
  await push(R(`chats/${pair}/msgs`), msg);
  const preview = text.slice(0, 80);
  await update(R(`inbox/${m.key}/${peer.key}`), { n: peer.name, l: preview, at: now, u: 0, p: meta.ok ? "ok" : "out" });
  await runTransaction(R(`inbox/${peer.key}/${m.key}`), (cur) => {
    cur = cur || {}; return { n: m.name, l: preview, at: now, u: (cur.u || 0) + 1, m: cur.m || false, p: meta.ok ? "ok" : "in" };
  });
  set(R(`chats/${pair}/typing/${m.key}`), 0).catch(() => {});
  if (friend) bumpGift(pair, m.key).catch(() => {});
  return { ok: true };
}

/* Gửi thẻ kết quả đề thi */
export const shareExam = (m, peer, ex) => sendMessage(m, peer, `📊 ${ex.id}: ${ex.s} điểm — thử thách cậu!`, { x: { id: String(ex.id).slice(0, 40), s: Number(ex.s) || 0 } });

let _typ = 0;
export function setTyping(m, peerKey) { const n = Date.now(); if (n - _typ < 2500) return; _typ = n; set(R(`chats/${pairId(m.key, peerKey)}/typing/${m.key}`), n).catch(() => {}); }
export function setReaction(m, pair, id, emoji, cur) { return emoji === cur ? remove(R(`chats/${pair}/msgs/${id}/r/${m.key}`)) : set(R(`chats/${pair}/msgs/${id}/r/${m.key}`), emoji); }

/* ─── quà Xu tình bạn ─── */
async function bumpGift(pair, from) {
  await runTransaction(R("gifts/" + pair), (cur) => {
    if (!cur || cur.day !== today()) cur = { day: today(), target: 1 + Math.floor(Math.random() * GIFT_MAX), n: 0, s: {}, c: {} };
    cur.n = (cur.n || 0) + 1; cur.s = cur.s || {}; cur.s[from] = (cur.s[from] || 0) + 1; return cur;
  });
}
export function giftReady(g, a, b) { return !!g && g.day === today() && g.n >= g.target && (g.s && g.s[a] >= 1) && (g.s && g.s[b] >= 1); }
const dayStr = (off) => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
export const watchStreak = (pair, cb) => watch("streaks/" + pair, cb);
export const streakBonus = (n) => Math.max(0, Math.min(5, (n || 1) - 1));
export const addXu = (key, n) => runTransaction(R("friendCoins/" + key), (c) => Math.max(0, Math.min(1000000, (Number(c) || 0) + n)));
export async function claimGift(m, peerKey) {
  const pair = pairId(m.key, peerKey); let won = false;
  await runTransaction(R("gifts/" + pair), (cur) => {
    if (!giftReady(cur, m.key, peerKey) || (cur.c && cur.c[m.key])) return;   // abort
    cur.c = cur.c || {}; cur.c[m.key] = true; won = true; return cur;
  });
  if (!won) return { coins: 0, streak: 0, bonus: 0 };
  let n = 1;
  await runTransaction(R("streaks/" + pair), (cur) => {
    cur = cur || { n: 0, last: "" };
    if (cur.last === today()) { n = cur.n; return cur; }
    n = cur.last === dayStr(-1) ? (cur.n || 0) + 1 : 1; return { last: today(), n };
  });
  const bonus = streakBonus(n), coins = GIFT_COINS + bonus;
  await addXu(m.key, coins);
  return { coins, streak: n, bonus };
}

/* ─── thách đấu cùng đề ─── */
export const CH_WIN = 10, CH_TIE = 3;
export async function createChallenge(m, peer, ex) {
  const pair = pairId(m.key, peer.key), r = push(R("challenges/" + pair)), id = r.key;
  await set(r, { id: String(ex.id).slice(0, 40), at: Date.now(), a: { key: m.key, n: m.name, s: Number(ex.s) || 0, ms: Number(ex.ms) || 0 } });
  return sendMessage(m, peer, `⚔️ Thách đấu ${ex.id}: ${ex.s} điểm — dám đấu không?`, { x: { id: String(ex.id).slice(0, 40), s: Number(ex.s) || 0, ch: pair + "~" + id } });
}
/* ref = "pair~id". Trả về {res:'win'|'lose'|'tie', a, b} hoặc null nếu không áp dụng */
export async function submitChallenge(m, ref, ex) {
  const [pair, id] = String(ref || "").split("~"); if (!pair || !id) return null;
  let out = null;
  const tr = await runTransaction(R(`challenges/${pair}/${id}`), (cur) => {
    if (!cur || cur.b || !cur.a || cur.a.key === m.key || cur.id !== ex.id || Date.now() - cur.at > 2 * TTL) return;
    const b = { key: m.key, n: m.name, s: Number(ex.s) || 0, ms: Number(ex.ms) || 0 };
    cur.b = b; cur.res = (b.s === cur.a.s && b.ms === cur.a.ms) ? "tie" : (b.s > cur.a.s || (b.s === cur.a.s && b.ms < cur.a.ms) ? "b" : "a");
    out = cur; return cur;
  });
  if (!tr.committed || !out) return null;
  if (out.res === "tie") { await addXu(out.a.key, CH_TIE); await addXu(out.b.key, CH_TIE); }
  else await addXu(out.res === "a" ? out.a.key : out.b.key, CH_WIN);
  const w = out.res === "tie" ? null : out[out.res], fmt = (x) => x.s + " điểm/" + Math.round(x.ms / 1000) + "s";
  const txt = out.res === "tie" ? `🤝 ${out.b.n} hoà ${out.a.n} ở ${out.id} (${fmt(out.a)}). Mỗi người +${CH_TIE} 🪙` : `🏆 ${w.n} thắng thách đấu ${out.id}! ${out.a.n} ${fmt(out.a)} — ${out.b.n} ${fmt(out.b)}. +${CH_WIN} 🪙`;
  setTimeout(() => sendMessage(m, { key: out.a.key, name: out.a.n }, txt).catch(() => {}), 1200);
  return { res: out.res === "tie" ? "tie" : (out.res === "b" ? "win" : "lose"), a: out.a, b: out.b };
}

/* ─── "đang làm đề gì" (mặc định TẮT) ─── */
export const watchPresence = (k, cb) => watch("presence/" + k, cb);
export const presenceOn = () => { try { return localStorage.getItem("ldm_presence") === "1"; } catch (e) { return false; } };
export async function setPresenceEnabled(m, on) {
  try { localStorage.setItem("ldm_presence", on ? "1" : "0"); } catch (e) {}
  if (on) await update(R("presence/" + m.key), { show: true }); else await remove(R("presence/" + m.key));
}
export function setDoing(m, id) { if (!m || !presenceOn()) return; return update(R("presence/" + m.key), { show: true, doing: id || null, at: Date.now() }).catch(() => {}); }
export const doingOf = (p) => (p && p.show && p.doing && Date.now() - p.at < 3 * 3600 * 1000 ? p.doing : "");

/* ─── cửa hàng Xu tình bạn ─── */
export const XU_ITEMS = [
  { id: "b_pink",   kind: "bubble", name: "Bong bóng hồng",    icon: "🌸", price: 20, color: "#ec4899" },
  { id: "b_green",  kind: "bubble", name: "Bong bóng xanh lá", icon: "🍃", price: 20, color: "#16a34a" },
  { id: "b_purple", kind: "bubble", name: "Bong bóng tím",     icon: "🔮", price: 30, color: "#7c3aed" },
  { id: "b_gold",   kind: "bubble", name: "Bong bóng vàng",    icon: "✨", price: 50, color: "#d97706" },
  { id: "k_star",   kind: "badge",  name: "Huy hiệu Ngôi sao", icon: "🌟", price: 30 },
  { id: "k_fire",   kind: "badge",  name: "Huy hiệu Ngọn lửa", icon: "🔥", price: 40 },
  { id: "k_luck",   kind: "badge",  name: "Huy hiệu May mắn",  icon: "🍀", price: 40 },
  { id: "k_crown",  kind: "badge",  name: "Huy hiệu Vương miện", icon: "👑", price: 80 }
];
export const itemById = (id) => XU_ITEMS.find((x) => x.id === id) || null;
export const watchShop = (k, cb) => watch("friendShop/" + k, cb);
export async function buyItem(m, id) {
  const it = itemById(id); if (!it) return { err: "Không có món này." };
  if ((await get(R(`friendShop/${m.key}/owned/${id}`))).exists()) return { err: "Bạn đã sở hữu rồi." };
  let ok = false;
  await runTransaction(R("friendCoins/" + m.key), (c) => { c = Number(c) || 0; if (c < it.price) return; ok = true; return c - it.price; });
  if (!ok) return { err: "Chưa đủ Xu tình bạn." };
  await set(R(`friendShop/${m.key}/owned/${id}`), true);
  return { ok: true };
}
export async function equipItem(m, kind, id) {
  if (id && !(await get(R(`friendShop/${m.key}/owned/${id}`))).exists()) return { err: "Bạn chưa mua món này." };
  await (id ? set(R(`friendShop/${m.key}/${kind}`), id) : remove(R(`friendShop/${m.key}/${kind}`)));
  return { ok: true };
}

/* ─── dọn tin quá 24h ─── */
export async function cleanPair(pair) {
  const s = await get(R(`chats/${pair}/msgs`)); if (!s.exists()) return 0; let n = 0; const cut = Date.now() - TTL, jobs = [];
  s.forEach((c) => { const v = c.val(); if (!v || !(v.at > cut)) { jobs.push(remove(R(`chats/${pair}/msgs/${c.key}`))); n++; } });
  await Promise.all(jobs); return n;
}
export async function cleanMine(m) {
  const s = await get(R("inbox/" + m.key)); if (!s.exists()) return;
  const jobs = []; s.forEach((c) => jobs.push(cleanPair(pairId(m.key, c.key)).catch(() => 0)));
  await Promise.all(jobs);
}
export async function cleanAll() {          // dùng trong Admin Panel
  const s = await get(R("chats")); if (!s.exists()) return 0; let n = 0; const keys = [];
  s.forEach((c) => keys.push(c.key));
  for (const k of keys) n += await cleanPair(k).catch(() => 0);
  return n;
}
