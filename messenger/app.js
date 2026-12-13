/* /messenger/app.js — GIAO DIỆN MESSENGER */
import * as D from "/messenger/data.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const M = D.me();
if (!M) { location.replace("/login"); throw new Error("no session"); }

let friends = {}, reqs = {}, inbox = {}, myBlocks = {};
let presence = {}, shopMap = {}, streakV = null, presOff = {}, peerShopOff = null;
let peer = null, chatOff = [], metaV = null, msgsV = {}, typingV = {}, giftV = null, outReq = false, openRx = null;
const T = (fn, ms) => setTimeout(fn, ms);

function toast(t) { const e = $("toast"); e.textContent = t; e.classList.remove("hide"); clearTimeout(toast._t); toast._t = T(() => e.classList.add("hide"), 2600); }
const COLORS = ["#2563eb", "#7c3aed", "#db2777", "#ea580c", "#059669", "#0891b2", "#ca8a04"];
const av = (name, key) => { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `<div class="av" style="background:${COLORS[h % COLORS.length]}">${esc(String(name).trim().charAt(0).toUpperCase() || "?")}</div>`; };
const hhmm = (t) => new Date(t).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
const fresh = (at) => at && at > Date.now() - D.TTL;
const asPeer = (key, name) => ({ key, name: name || key });

/* ───────── danh sách bên trái ───────── */
function renderLists() {
  const ib = Object.entries(inbox).map(([k, v]) => ({ k, ...v }));
  const rq = Object.entries(reqs);
  $("secReq").classList.toggle("hide", !rq.length);
  $("listReq").innerHTML = rq.map(([k, v]) => `<div class="row" data-open="${esc(k)}" data-n="${esc(v.n)}">${av(v.n, k)}<div class="tx"><b>${esc(v.n)}</b><small>muốn kết bạn với bạn</small></div>
<div class="btns"><button class="sm ok" data-acc="${esc(k)}" data-n="${esc(v.n)}">✔</button><button class="sm g" data-dec="${esc(k)}">✕</button></div></div>`).join("");
  const wait = ib.filter((x) => x.p === "in").sort((a, b) => b.at - a.at);
  $("secWait").classList.toggle("hide", !wait.length);
  $("listWait").innerHTML = wait.map((x) => rowHtml(x)).join("");
  const chats = ib.filter((x) => x.p !== "in").sort((a, b) => (b.at || 0) - (a.at || 0));
  $("listChat").innerHTML = chats.length ? chats.map((x) => rowHtml(x)).join("") : '<div class="empty">Chưa có cuộc trò chuyện nào.<br>Tìm tên bạn ở ô trên để bắt đầu!</div>';
  const fr = Object.entries(friends).sort((a, b) => String(a[1].n).localeCompare(String(b[1].n)));
  $("listFriends").innerHTML = fr.length ? fr.map(([k, v]) => `<div class="row" data-open="${esc(k)}" data-n="${esc(v.n)}">${av(v.n, k)}<div class="tx"><b>${esc(v.n)} 💛</b><small>${doing(k) ? "📝 đang làm " + esc(doing(k)) : "Bạn bè"}</small></div></div>`).join("") : '<div class="empty">Chưa có bạn bè.</div>';
  document.querySelectorAll("#lists .row").forEach((r) => r.classList.toggle("on", !!peer && r.dataset.open === peer.key));
}
const doing = (k) => D.doingOf(presence[k]);
const badgeOf = (k) => { const b = shopMap[k] && D.itemById(shopMap[k].badge); return b ? " " + b.icon : ""; };
const bubbleOf = (k) => { const b = shopMap[k] && D.itemById(shopMap[k].bubble); return b ? b.color : ""; };
function rowHtml(x) {
  const old = x.l && !fresh(x.at), un = Number(x.u) || 0;
  const sub = old ? "(tin nhắn đã hết hạn)" : (x.p === "out" ? "Đang chờ đồng ý · " : "") + (x.l || "");
  return `<div class="row${un ? " unread" : ""}" data-open="${esc(x.k)}" data-n="${esc(x.n)}">${av(x.n, x.k)}<div class="tx"><b>${esc(x.n)}${friends[x.k] ? " 💛" : ""}${x.m ? " 🔕" : ""}</b><small>${esc(sub)}</small></div>${un && !x.m ? `<div class="badge">${un > 9 ? "9+" : un}</div>` : ""}</div>`;
}
$("lists").addEventListener("click", async (e) => {
  const acc = e.target.closest("[data-acc]"), dec = e.target.closest("[data-dec]");
  if (acc) { e.stopPropagation(); await D.acceptFriend(M, asPeer(acc.dataset.acc, acc.dataset.n)); toast("🎉 Đã thành bạn bè!"); return; }
  if (dec) { e.stopPropagation(); await D.declineFriend(M, asPeer(dec.dataset.dec)); return; }
  const r = e.target.closest("[data-open]"); if (r) openChat(asPeer(r.dataset.open, r.dataset.n));
});

/* ───────── tìm người ───────── */
let qT = 0;
$("q").addEventListener("input", () => {
  clearTimeout(qT); const v = $("q").value.trim();
  if (!v) { $("results").classList.add("hide"); return; }
  qT = T(async () => {
    let us = []; try { us = await D.findUsers(v, M.key); } catch (e) { toast("Không tìm được, thử lại nhé."); }
    $("results").classList.remove("hide");
    $("results").innerHTML = us.length ? us.map((u) => `<div class="row" data-find="${esc(u.key)}" data-n="${esc(u.name)}">${av(u.name, u.key)}<div class="tx"><b>${esc(u.name)}</b><small>@${esc(u.username)}${u.cls ? " · " + esc(u.cls) : ""}</small></div></div>`).join("") : '<div class="empty">Không thấy ai tên đó.</div>';
  }, 250);
});
$("results").addEventListener("click", (e) => { const r = e.target.closest("[data-find]"); if (!r) return; $("q").value = ""; $("results").classList.add("hide"); openChat(asPeer(r.dataset.find, r.dataset.n)); });
document.addEventListener("click", (e) => { if (!e.target.closest(".search")) $("results").classList.add("hide"); if (!e.target.closest("#menu,#btnMenu")) $("menu").classList.add("hide"); });

/* ───────── mở cuộc trò chuyện ───────── */
function stopChat() { streakV = null; chatOff.forEach((f) => { try { f(); } catch (e) {} }); chatOff = []; metaV = null; msgsV = {}; typingV = {}; giftV = null; outReq = false; }
function openChat(p, replace) {
  if (p.key === M.key) { toast("Đó là bạn mà 😄"); return; }
  stopChat(); peer = p;
  const path = "/messenger/" + encodeURIComponent(p.key);
  if (location.pathname !== path) history[replace ? "replaceState" : "pushState"](null, "", path);
  $("app").classList.add("in-chat"); $("placeholder").classList.add("hide"); $("chatView").classList.remove("hide");
  $("peerName").textContent = p.name; document.title = "💬 " + p.name + " · Messenger";
  const pair = D.pairId(M.key, p.key);
  chatOff.push(D.watchMeta(pair, (v) => { metaV = v; renderChat(); }));
  chatOff.push(D.watchMsgs(pair, (v) => { msgsV = v || {}; renderMsgs(); renderChat(); D.markRead(M, p.key); }));
  chatOff.push(D.watchTyping(pair, (v) => { typingV = v || {}; renderTyping(); }));
  chatOff.push(D.watchGift(pair, (v) => { giftV = v; renderGift(); }));
  chatOff.push(D.watchStreak(pair, (v) => { streakV = v; renderGift(); }));
  chatOff.push(D.watchShop(p.key, (v) => { shopMap[p.key] = v || {}; renderMsgs(); renderChat(); }));
  chatOff.push(D.watchReqs(p.key, (v) => { outReq = !!(v && v[M.key]); renderChat(); }));
  D.cleanPair(pair).catch(() => {}); D.markRead(M, p.key); renderLists(); renderChat();
  setTimeout(() => $("inp").focus(), 50);
}
function closeChat() { stopChat(); peer = null; $("app").classList.remove("in-chat"); $("chatView").classList.add("hide"); $("placeholder").classList.remove("hide"); history.pushState(null, "", "/messenger"); document.title = "💬 Messenger · Luyện Đề Master"; renderLists(); }
$("btnBack").onclick = closeChat;

/* ───────── trạng thái khung chat ───────── */
function liveMsgs() { return Object.entries(msgsV).filter(([, m]) => m && fresh(m.at)).sort((a, b) => a[1].at - b[1].at); }
function chatState() {
  const ent = inbox[peer.key] || {}, ok = !!(metaV && metaV.ok) || ent.p === "ok" || !!friends[peer.key];
  const ms = liveMsgs(), mine = ms.filter(([, m]) => m.f === M.key).length, theirs = ms.filter(([, m]) => m.f === peer.key).length;
  return { ok, mine, theirs, blocked: !!myBlocks[peer.key], dec: !!(metaV && metaV.dec) };
}
function renderChat() {
  if (!peer) return;
  const s = chatState(), isF = !!friends[peer.key], ban = $("banner"), inp = $("inp"), send = $("btnSend");
  $("peerName").textContent = peer.name + badgeOf(peer.key);
  $("peerSub").textContent = (isF ? "💛 Bạn bè" : (s.ok ? "Đã đồng ý nhắn tin" : "Chưa là bạn bè")) + (isF && doing(peer.key) ? " · 📝 đang làm " + doing(peer.key) : "");
  const bf = $("btnFriend");
  if (isF) { bf.textContent = "💛 Bạn bè"; bf.className = "sm g"; bf.disabled = true; }
  else if (reqs[peer.key]) { bf.textContent = "✔ Chấp nhận kết bạn"; bf.className = "sm ok"; bf.disabled = false; bf.onclick = async () => { await D.acceptFriend(M, peer); toast("🎉 Đã thành bạn bè!"); }; }
  else if (outReq) { bf.textContent = "⏳ Đã gửi lời mời"; bf.className = "sm g"; bf.disabled = false; bf.onclick = async () => { await D.cancelFriendReq(M, peer); toast("Đã huỷ lời mời."); }; }
  else { bf.textContent = "➕ Kết bạn"; bf.className = "sm"; bf.disabled = s.blocked; bf.onclick = async () => { const r = await D.sendFriendReq(M, peer); toast(r === "friends" ? "🎉 Đã thành bạn bè!" : "Đã gửi lời mời kết bạn."); }; }
  let html = "", canType = true;
  if (s.blocked) { html = `<span>🚫 Bạn đã chặn ${esc(peer.name)}.</span><button class="sm" data-b="unblock">Bỏ chặn</button>`; canType = false; }
  else if (!s.ok && s.dec && s.mine) { html = `<span>${esc(peer.name)} đã từ chối nhận tin nhắn.</span>`; canType = false; }
  else if (!s.ok && s.theirs) {
    html = `<span><b>${esc(peer.name)}</b> muốn nhắn tin với bạn. Đồng ý để cùng trò chuyện (chưa phải kết bạn).</span><button class="sm ok" data-b="accept">Đồng ý nhắn tin</button><button class="sm g" data-b="decline">Từ chối</button><button class="sm bad" data-b="block">Chặn</button>`;
    canType = s.mine < 1;
  } else if (!s.ok && s.mine) { html = `<span>✉️ Đã gửi tin nhắn chờ. Đợi ${esc(peer.name)} đồng ý rồi hai bạn nhắn thoải mái nhé.</span>`; canType = false; }
  else if (!s.ok) html = `<span>Chưa là bạn nên bạn chỉ gửi được <b>1 tin nhắn chờ</b>. Hãy viết thật hay nhé!</span>`;
  ban.innerHTML = html; ban.classList.toggle("hide", !html);
  inp.disabled = !canType; send.disabled = !canType;
  inp.placeholder = canType ? "Nhập tin nhắn…" : "Chưa thể nhắn tin";
  renderGift();
}
$("banner").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-b]"); if (!b) return; const a = b.dataset.b;
  if (a === "accept") { await D.acceptChat(M, peer); toast("Đã đồng ý nhắn tin."); }
  else if (a === "decline") { await D.declineChat(M, peer); toast("Đã từ chối."); closeChat(); }
  else if (a === "block") await doBlock();
  else if (a === "unblock") { await D.unblockUser(M, peer); toast("Đã bỏ chặn."); }
});
const ymd = (off) => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const giftToast = (r) => r.milestone
  ? `🏆 Mốc chuỗi ${r.streak} ngày ${D.streakTier(r.streak)}! +${r.coins} 🪙 Xu tình bạn (thưởng mốc +${r.milestone})`
  : `🎉 +${r.coins} 🪙 Xu tình bạn!${r.bonus ? " (chuỗi " + r.streak + " ngày +" + r.bonus + ")" : ""}`;
function renderGift() {
  const g = $("giftBar"); if (!peer || !friends[peer.key]) { g.classList.add("hide"); return; }
  const cur = giftV && giftV.day === D.today() ? giftV : null, ready = D.giftReady(cur, M.key, peer.key), got = cur && cur.c && cur.c[M.key], pg = cur && cur.c && cur.c[peer.key];
  g.classList.remove("hide");
  const stk = streakV && (streakV.last === D.today() || streakV.last === ymd(-1)) ? streakV.n : 0, nm = stk ? D.nextMilestone(stk) : null, fire = stk ? ` <b>${D.streakTier(stk)} ${stk} ngày liên tiếp</b>${D.streakBonus(stk + (streakV.last === D.today() ? 0 : 1)) ? " (thưởng thêm mỗi ngày!)" : ""}${nm ? ` · còn ${nm.left} ngày tới mốc ${nm.at} (+${nm.coins} 🪙)` : ""}.` : "";
  if (ready && !got) g.innerHTML = `<span>🎁 <b>Quà tình bạn đã sẵn sàng!</b> Nhận ${D.GIFT_COINS}+ 🪙 Xu tình bạn.${fire}</span><button class="claim" data-claim="1">🎁 Nhận quà</button>`;
  else if (got) g.innerHTML = `<span>✅ Bạn đã nhận quà hôm nay${pg ? "" : ` · ${esc(peer.name)} chưa nhận`}. Mai quay lại nhé!${fire}</span>`;
  else g.innerHTML = `<span>🎁 Quà may mắn hôm nay: cả hai cùng trò chuyện, quà sẽ xuất hiện sau một số tin <i>ngẫu nhiên</i> (1–20)! Đã nhắn: <b>${cur ? cur.n : 0}</b> tin.${fire}</span>`;
}
$("giftBar").addEventListener("click", async (e) => {
  if (!e.target.closest("[data-claim]")) return;
  const r = await D.claimGift(M, peer.key); toast(r.err ? r.err : r.coins ? giftToast(r) : "Quà này đã nhận rồi.");
});

/* ───────── tin nhắn ───────── */
function renderMsgs() {
  const box = $("msgs"), near = box.scrollHeight - box.scrollTop - box.clientHeight < 120, ms = liveMsgs();
  let h = '<div class="sys">🕒 Tin nhắn tự xoá sau 24 giờ</div>';
  for (const [id, m] of ms) {
    if (m.sys) { h += `<div class="sys sysmsg" data-id="${id}">${esc(m.t)}</div>`; continue; }
    const mine = m.f === M.key, r = m.r ? Object.values(m.r) : [], my = m.r && m.r[M.key];
    const col = bubbleOf(m.f), bst = col ? ` style="background:${col};color:#fff"` : "";
    const href = m.x ? "/english?exam=" + encodeURIComponent(m.x.id) + (m.x.ch ? "&ch=" + encodeURIComponent(m.x.ch) : "") : "";
    const body = m.x ? `<a class="card-x${m.x.ch ? " ch" : ""}" href="${href}"><b>${m.x.ch ? "⚔️ Thách đấu " : "📊 "}${esc(m.x.id)}</b>${esc(m.x.s)} điểm<small><br>${mine ? (m.x.ch ? "Bạn đã thách đấu — chờ bạn kia làm bài" : "Bạn đã gửi kết quả") : (m.x.ch ? "Làm đúng đề này để so điểm &amp; thời gian! Thắng +10 🪙" : "Bấm để làm đúng đề này!")}</small></a>` : `<div class="bub" data-id="${id}"${bst}>${esc(m.t)}</div>`;
    h += `<div class="m ${mine ? "me" : "you"}" data-id="${id}">${openRx === id ? `<div class="rbar">${D.REACTIONS.map((x) => `<button data-rx="${x}" data-id="${id}" ${my === x ? 'style="background:var(--acs)"' : ""}>${x}</button>`).join("")}</div>` : ""}${body}${r.length ? `<div class="rx">${r.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : ""}<time>${hhmm(m.at)}</time></div>`;
  }
  box.innerHTML = h; if (near || !box._i) { box.scrollTop = box.scrollHeight; box._i = 1; }
}
$("msgs").addEventListener("click", async (e) => {
  const rx = e.target.closest("[data-rx]");
  if (rx) { const id = rx.dataset.id, cur = msgsV[id] && msgsV[id].r && msgsV[id].r[M.key]; openRx = null; await D.setReaction(M, D.pairId(M.key, peer.key), id, rx.dataset.rx, cur); return; }
  const b = e.target.closest(".bub"); openRx = b && openRx !== b.dataset.id ? b.dataset.id : null; renderMsgs();
});
function renderTyping() { const t = peer && typingV[peer.key]; $("typing").classList.toggle("hide", !(t && Date.now() - t < 5000)); }
setInterval(renderTyping, 2000);
/* ───────── lệnh "/" ───────── */
let cmdSel = 0;
function cmdMatches() {
  const v = $("inp").value; if (v[0] !== "/") return null;
  const word = v.split(/\s/)[0].toLowerCase(), hasArg = /\s/.test(v);
  const list = D.COMMANDS.filter((c) => c.cmd.startsWith(word));
  return { word, hasArg, list };
}
function renderCmds() {
  const box = $("cmdBox"), r = cmdMatches();
  if (!r) { box.classList.add("hide"); return; }
  if (r.hasArg) {                                    // đã gõ lệnh + khoảng trắng -> hiện gợi ý tham số
    const c = D.COMMANDS.find((x) => x.cmd === r.word);
    if (!c) { box.classList.add("hide"); return; }
    box.innerHTML = `<div class="cmdhint"><b>${esc(c.cmd)}</b> ${esc(c.args)} — ${esc(c.desc)}${c.cmd === "/use" ? "<br>Ví dụ: <b>/use tinhbandieuki</b> (chỉ dùng với bạn bè, mỗi cặp 1 lần/mã)" : ""}${c.cmd === "/challenge" ? "<br>Ví dụ: <b>/challenge TA-SS1</b> hoặc chỉ <b>/challenge</b> để dùng đề bạn vừa làm xong" : ""}</div>`;
    box.classList.remove("hide"); return;
  }
  if (!r.list.length) { box.innerHTML = '<div class="cmdhint">Không có lệnh nào như vậy. Gõ <b>/help</b> để xem danh sách.</div>'; box.classList.remove("hide"); return; }
  cmdSel = Math.min(cmdSel, r.list.length - 1);
  box.innerHTML = r.list.map((c, i) => `<button type="button" class="cmd${i === cmdSel ? " on" : ""}" data-cmd="${esc(c.cmd)}"><b>${esc(c.cmd)}</b>${c.args ? `<i>${esc(c.args)}</i>` : ""}<small>${esc(c.desc)}</small></button>`).join("");
  box.classList.remove("hide");
}
function pickCmd(cmd) {
  const c = D.COMMANDS.find((x) => x.cmd === cmd); if (!c) return;
  $("inp").value = c.cmd + (c.args ? " " : ""); $("inp").focus(); renderCmds();
  if (!c.args || c.optional) $("composer").requestSubmit();   // lệnh không cần (hoặc không bắt buộc) tham số -> chạy luôn
}
$("cmdBox").addEventListener("mousedown", (e) => e.preventDefault());
$("cmdBox").addEventListener("click", (e) => { const b = e.target.closest("[data-cmd]"); if (b) pickCmd(b.dataset.cmd); });
async function runCommand(text) {
  const [cmd, ...rest] = text.trim().split(/\s+/), arg = rest.join(" ");
  const name = cmd.toLowerCase();
  if (name === "/help") {
    modal(`<h3>⌨️ Lệnh trong chat</h3>${D.COMMANDS.map((c) => `<div style="padding:7px 0;border-bottom:1px dashed var(--ln)"><b style="color:var(--ac);font-family:ui-monospace,monospace">${esc(c.cmd)} ${esc(c.args)}</b><br><small style="color:var(--mut)">${esc(c.desc)}</small></div>`).join("")}<div class="acts"><button data-x>Đóng</button></div>`);
    return;
  }
  if (name === "/gift") {
    if (!friends[peer.key]) { toast("Quà tình bạn chỉ có khi hai bạn là bạn bè."); return; }
    const cur = giftV && giftV.day === D.today() ? giftV : null, ready = D.giftReady(cur, M.key, peer.key), got = cur && cur.c && cur.c[M.key];
    if (got) { toast("✅ Bạn đã nhận quà hôm nay rồi. Mai quay lại nhé!"); return; }
    if (ready) { const r = await D.claimGift(M, peer.key); toast(r.err ? r.err : r.coins ? giftToast(r) : "Quà này đã nhận rồi."); return; }
    const mine = cur && cur.s ? (cur.s[M.key] || 0) : 0, theirs = cur && cur.s ? (cur.s[peer.key] || 0) : 0;
    toast(`🎁 Chưa có quà. Hôm nay đã nhắn ${cur ? cur.n : 0} tin (bạn ${mine} · ${peer.name} ${theirs}). Quà xuất hiện sau một số tin ngẫu nhiên khi cả hai đều đã nhắn!`); return;
  }
  if (name === "/streak") {
    if (!friends[peer.key]) { toast("Chuỗi ngày chỉ tính với bạn bè."); return; }
    const alive = streakV && (streakV.last === D.today() || streakV.last === ymd(-1)), n = alive ? streakV.n : 0;
    if (!n) { toast("🔥 Chưa có chuỗi. Cùng nhận quà tình bạn mỗi ngày để bắt đầu chuỗi!"); return; }
    const next = D.streakBonus(n + (streakV.last === D.today() ? 1 : 1));
    const nm = D.nextMilestone(n);
    toast(`${D.streakTier(n)} Chuỗi ${n} ngày liên tiếp với ${peer.name}. Lần nhận quà kế tiếp thưởng thêm +${next} 🪙${streakV.last === D.today() ? " (nhận từ ngày mai)" : ""}.${nm ? ` Mốc ${nm.at} ngày (+${nm.coins} 🪙) còn ${nm.left} ngày.` : " Bạn đã qua mọi mốc chuỗi!"}`); return;
  }
  if (name === "/challenge") {
    if (!friends[peer.key]) { toast("Chỉ thách đấu được với bạn bè."); return; }
    const r = D.lastResult();
    if (!r) { toast("Bạn chưa có kết quả để thách đấu. Làm xong một đề tiếng Anh rồi gõ lại /challenge nhé."); return; }
    if (arg && arg.toLowerCase() !== String(r.id).toLowerCase()) { toast(`Kết quả gần nhất của bạn là ${r.id}. Hãy làm đề ${arg.toUpperCase()} trước rồi gõ lại nhé.`); return; }
    modal(`<h3>⚔️ Thách đấu ${esc(peer.name)}?</h3><p style="color:var(--mut);font-size:.9rem;margin:0 0 8px">Bạn sẽ gửi thẻ thách đấu đề <b>${esc(r.id)}</b> với kết quả <b>${esc(r.s)} điểm · ${Math.round((Number(r.ms) || 0) / 1000)} giây</b>. ${esc(peer.name)} làm đúng đề này để so điểm &amp; thời gian. Thắng +10 🪙, hoà mỗi người +3 🪙.</p><div class="acts"><button class="g" data-x>Huỷ</button><button id="chGo">⚔️ Gửi thách đấu</button></div>`);
    $("chGo").onclick = async () => {
      $("chGo").disabled = true;
      try { const res = await D.createChallenge(M, peer, { id: r.id, s: r.s, ms: r.ms }); closeModal(); toast(res.err ? res.err : "⚔️ Đã thách đấu " + peer.name + "!"); }
      catch (er) { closeModal(); toast("Lỗi: " + er.message); }
    };
    return;
  }
  if (name === "/mute") {
    const cur = (inbox[peer.key] || {}).m;
    if (!inbox[peer.key]) { toast("Hãy nhắn tin trước đã."); return; }
    await D.setMuted(M, peer.key, !cur); toast(cur ? "🔔 Đã bật thông báo." : "🔕 Đã tắt thông báo."); return;
  }
  if (name === "/xu") { toast("🪙 Bạn đang có " + (await D.coinsOf(M.key)).toLocaleString("vi-VN") + " Xu tình bạn"); return; }
  if (name === "/use") {
    if (!arg) { toast("Cú pháp: /use <mã>  ví dụ /use tinhbandieuki"); return; }
    const r = await D.useFriendCode(M, peer, arg);
    toast(r.err ? r.err : `🎉 Mã ${r.code}: mỗi người +${r.coins} 🪙 Xu tình bạn!`); return;
  }
  toast("Không có lệnh “" + cmd + "”. Gõ /help để xem danh sách.");
}
$("inp").addEventListener("input", () => { const i = $("inp"); i.style.height = "auto"; i.style.height = Math.min(110, i.scrollHeight) + "px"; if (peer && i.value && i.value[0] !== "/") D.setTyping(M, peer.key); cmdSel = 0; renderCmds(); });
$("inp").addEventListener("keydown", (e) => {
  const r = cmdMatches(), open = r && !r.hasArg && r.list.length;
  if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); cmdSel = (cmdSel + (e.key === "ArrowDown" ? 1 : r.list.length - 1)) % r.list.length; renderCmds(); return; }
  if (open && (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && !r.list.some((c) => c.cmd === r.word)))) { e.preventDefault(); pickCmd(r.list[cmdSel].cmd); return; }
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("composer").requestSubmit(); }
});
$("composer").addEventListener("submit", async (e) => {
  e.preventDefault(); if (!peer) return; const v = $("inp").value.trim(); if (!v) return;
  if (v[0] === "/") {                                  // lệnh: không gửi thành tin nhắn
    $("btnSend").disabled = true;
    try { await runCommand(v); $("inp").value = ""; $("inp").style.height = "auto"; } catch (er) { toast("Lỗi: " + er.message); }
    $("cmdBox").classList.add("hide"); $("btnSend").disabled = false; $("inp").focus(); return;
  }
  $("btnSend").disabled = true;
  try { const r = await D.sendMessage(M, peer, v); if (r.err) toast(r.err); else { $("inp").value = ""; $("inp").style.height = "auto"; } }
  catch (er) { toast("Gửi lỗi: " + er.message); }
  $("btnSend").disabled = false; $("inp").focus();
});

/* ───────── menu ⋯ / chặn / báo cáo ───────── */
$("btnMenu").onclick = (e) => {
  e.stopPropagation(); const m = $("menu"), ent = inbox[peer.key] || {};
  m.innerHTML = `<button data-m="mute">${ent.m ? "🔔 Bật thông báo" : "🔕 Tắt thông báo"}</button>${friends[peer.key] ? '<button data-m="unfriend">💔 Huỷ kết bạn</button>' : ""}<button data-m="report" class="d">🚩 Báo cáo</button>${myBlocks[peer.key] ? '<button data-m="unblock">✅ Bỏ chặn</button>' : '<button data-m="block" class="d">🚫 Chặn</button>'}`;
  m.classList.toggle("hide");
};
$("menu").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-m]"); if (!b) return; $("menu").classList.add("hide"); const a = b.dataset.m;
  if (a === "mute") { const cur = (inbox[peer.key] || {}).m; if (!inbox[peer.key]) { toast("Hãy nhắn tin trước đã."); return; } await D.setMuted(M, peer.key, !cur); toast(cur ? "Đã bật thông báo." : "Đã tắt thông báo."); }
  else if (a === "unfriend") { if (confirm("Huỷ kết bạn với " + peer.name + "?")) { await D.unfriend(M, peer); toast("Đã huỷ kết bạn."); } }
  else if (a === "block") await doBlock();
  else if (a === "unblock") { await D.unblockUser(M, peer); toast("Đã bỏ chặn."); }
  else if (a === "report") report();
});
async function doBlock() { if (!confirm("Chặn " + peer.name + "? Hai bạn sẽ không nhắn tin được nữa và bị huỷ kết bạn.")) return; await D.blockUser(M, peer); toast("Đã chặn."); closeChat(); }
function modal(html) { $("modalBox").innerHTML = html; $("modal").classList.remove("hide"); }
const closeModal = () => $("modal").classList.add("hide");
$("modal").addEventListener("click", (e) => { if (e.target === $("modal") || e.target.closest("[data-x]")) closeModal(); });
function report() {
  modal(`<h3>🚩 Báo cáo ${esc(peer.name)}</h3><p style="color:var(--mut);font-size:.88rem;margin:0 0 8px">Admin sẽ xem báo cáo của bạn. Hãy mô tả ngắn gọn chuyện gì đã xảy ra.</p><textarea id="rpT" maxlength="300" placeholder="Ví dụ: nhắn tin nói bậy…"></textarea><div class="acts"><button class="g" data-x>Huỷ</button><button class="bad" id="rpGo">Gửi báo cáo</button></div>`);
  $("rpGo").onclick = async () => { const t = $("rpT").value.trim(); if (!t) { toast("Hãy mô tả vài chữ."); return; } await D.reportUser(M, peer, t); closeModal(); toast("Đã gửi báo cáo cho admin."); };
}

/* ───────── khởi động ───────── */
D.watchInbox(M.key, (v) => { inbox = v || {}; renderLists(); if (peer) { renderChat(); if ((inbox[peer.key] || {}).u) D.markRead(M, peer.key); } });
D.watchReqs(M.key, (v) => { reqs = v || {}; renderLists(); if (peer) renderChat(); });
D.watchFriends(M.key, (v) => {
  friends = v || {};
  Object.keys(friends).forEach((k) => { if (!presOff[k]) { presOff[k] = D.watchPresence(k, (p) => { presence[k] = p; renderLists(); if (peer && peer.key === k) renderChat(); }); } });
  renderLists(); if (peer) renderChat();
});
D.watchShop(M.key, (v) => { shopMap[M.key] = v || {}; if (peer) renderMsgs(); });
D.watchBlocks(M.key, (v) => { myBlocks = v || {}; if (peer) renderChat(); });
D.watchCoins(M.key, (v) => { $("coinVal").textContent = v.toLocaleString("vi-VN"); });
D.cleanMine(M).catch(() => {});

async function route() {
  const name = decodeURIComponent(location.pathname.replace(/^\/messenger\/?/, "").replace(/\/$/, "").replace(/^index\.html$/, ""));
  if (!name) { if (peer) { stopChat(); peer = null; $("app").classList.remove("in-chat"); $("chatView").classList.add("hide"); $("placeholder").classList.remove("hide"); renderLists(); } return; }
  const u = await D.resolveUser(name).catch(() => null);
  if (u) openChat(asPeer(u.key, u.name), true); else { toast("Không tìm thấy “" + name + "”."); history.replaceState(null, "", "/messenger"); }
}
addEventListener("popstate", route);
route().finally(() => $("app").classList.remove("loading"));

/* ───────── ⚙️ cài đặt ───────── */
$("btnSettings").onclick = () => {
  const on = D.presenceOn();
  modal(`<h3>⚙️ Cài đặt Messenger</h3>
<label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0;cursor:pointer"><input type="checkbox" id="stPres" ${on ? "checked" : ""} style="margin-top:4px;width:18px;height:18px"><span><b>Cho bạn bè thấy mình đang làm đề gì</b><br><small style="color:var(--mut)">Mặc định TẮT. Chỉ hiện tên đề khi bạn đang làm bài, tắt đi là biến mất ngay.</small></span></label>
<div style="margin:10px 0;color:var(--mut);font-size:.88rem">🪙 Dùng Xu tình bạn mua bong bóng chat &amp; huy hiệu ở <a href="/shop">Shop</a>.</div>
<div class="acts"><button data-x>Xong</button></div>`);
  $("stPres").onchange = async (e) => { await D.setPresenceEnabled(M, e.target.checked); toast(e.target.checked ? "Bạn bè sẽ thấy khi bạn làm đề." : "Đã tắt chia sẻ trạng thái."); };
};
