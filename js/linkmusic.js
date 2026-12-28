/* js/linkmusic.js — 🔗 Nghe nhạc từ link YouTube / TikTok bằng TRÌNH PHÁT NHÚNG CHÍNH THỨC.
   Không tải/tách âm thanh, không chặn quảng cáo (trái điều khoản của YouTube/TikTok).
   Nút "Ẩn" đưa trình phát ra ngoài màn hình, chỉ còn nút 🎶 kéo được (lưu ý: YouTube yêu cầu trình phát hiển thị ≥ 200×200).
   Bài đang phát tự lặp lại; ⏮ ⏭ để đổi bài.
   Danh sách link lưu trên máy này (localStorage). Link rút gọn TikTok được giải qua /api/resolve. */
import { api } from "/js/api.js";

const KEY = "ldm_linkmusic", MAX = 20;

/* ─── đọc link ─── trả {type:"yt",id,list} | {type:"tt",id} | {type:"short",url} | null */
export function parseLink(input) {
  let s = String(input || "").trim();
  const m = s.match(/https?:\/\/\S+/i);           // app TikTok hay chia sẻ kèm chữ
  if (m) s = m[0]; else if (/^[\w.-]+\.(com|be)\//i.test(s)) s = "https://" + s;
  let u; try { u = new URL(s); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const h = u.hostname.toLowerCase().replace(/^(www|m|music)\./, ""), p = u.pathname.split("/").filter(Boolean);
  if (h === "youtube.com" || h === "youtu.be" || h === "youtube-nocookie.com") {
    let id = h === "youtu.be" ? p[0] : ["shorts", "embed", "live", "v"].includes(p[0]) ? p[1] : u.searchParams.get("v");
    let list = u.searchParams.get("list");
    id = /^[\w-]{11}$/.test(id || "") ? id : null;
    list = /^[\w-]{10,64}$/.test(list || "") ? list : null;
    return id || list ? { type: "yt", id, list } : null;
  }
  if (h === "tiktok.com") {
    const i = p.findIndex((x) => x === "video" || x === "photo" || x === "v1");
    const id = i >= 0 ? (p[i + 1] || "").replace(/\.html$/, "") : "";
    if (/^\d{8,25}$/.test(id)) return { type: "tt", id };
    return p[0] === "t" && p[1] ? { type: "short", url: u.href } : null;
  }
  if (h === "vm.tiktok.com" || h === "vt.tiktok.com") return p[0] ? { type: "short", url: u.href } : null;
  return null;
}

/* ─── trạng thái ─── */
let items = [];
try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
items = items.filter((x) => x && (x.type === "yt" || x.type === "tt")).slice(0, MAX);
let cur = -1, yt = null, tt = null, ytApi = null, box = null, seq = 0;

const $ = (id) => document.getElementById(id);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} };
const say = (t) => { $("lmMsg").textContent = t || ""; };
const nameOf = (x) => x.title || (x.type === "tt" ? "TikTok " + x.id.slice(-6) : x.id ? "YouTube " + x.id : "Danh sách YouTube");

function loadYtApi() {
  if (ytApi) return ytApi;
  ytApi = new Promise((ok, fail) => {
    if (window.YT && window.YT.Player) return ok();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); ok(); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { ytApi = null; s.remove(); fail(new Error("yt")); };
    document.head.appendChild(s);
  });
  return ytApi;
}

/* 🔊 bật tiếng + phát tiếp */
function wake() {
  if (yt && yt.playVideo) { if (yt.unMute) yt.unMute(); yt.playVideo(); }
  ttSend("unMute"); ttSend("play");
}

/* 🎶 nút nhỏ khi ẩn: kéo đi đâu cũng được, chạm để hiện lại */
const POS = "ldm_linkmusic_pos";
let bubble = null;
function place(x, y) {
  const max = (v, size) => Math.max(4, Math.min(v, size - 52));
  bubble.style.left = max(x, window.innerWidth) + "px";
  bubble.style.top = max(y, window.innerHeight) + "px";
}
function hideBox() {
  if (!bubble) makeBubble();
  box.classList.add("lm-hide");
  bubble.style.display = "block";
  let p = null;
  try { p = JSON.parse(localStorage.getItem(POS)); } catch (e) {}
  place(p ? p.x : window.innerWidth - 60, p ? p.y : window.innerHeight - 140);
}
function showBox() {
  box.classList.remove("lm-hide");
  if (bubble) bubble.style.display = "none";
}
function makeBubble() {
  bubble = document.createElement("button");
  bubble.type = "button"; bubble.id = "lmBubble"; bubble.textContent = "🎶";
  bubble.setAttribute("aria-label", "Hiện trình phát nhạc");
  let start = null, moved = false;
  bubble.addEventListener("pointerdown", (e) => {
    start = { x: e.clientX, y: e.clientY, left: bubble.offsetLeft, top: bubble.offsetTop };
    moved = false;
    bubble.setPointerCapture(e.pointerId);
  });
  bubble.addEventListener("pointermove", (e) => {
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
    if (moved) place(start.left + dx, start.top + dy);
  });
  const end = () => {
    if (start && moved) { try { localStorage.setItem(POS, JSON.stringify({ x: bubble.offsetLeft, y: bubble.offsetTop })); } catch (e) {} }
    start = null;
  };
  bubble.addEventListener("pointerup", end);
  bubble.addEventListener("pointercancel", end);
  bubble.onclick = () => { if (moved) { moved = false; return; } showBox(); wake(); };
  window.addEventListener("resize", () => { if (bubble.style.display !== "none") place(bubble.offsetLeft, bubble.offsetTop); });
  document.body.appendChild(bubble);
}

function clearPlayer() {
  seq++;
  if (yt) { try { yt.destroy(); } catch (e) {} yt = null; }
  tt = null;
  if (box) { $("lmStage").innerHTML = ""; $("lmStage").style.display = "none"; }
}

function stopBuiltIn() {
  const c = $("musicCheck");
  if (c && c.checked) { c.checked = false; c.dispatchEvent(new Event("change")); }
}

async function play(i) {
  if (!items.length) { cur = -1; clearPlayer(); return render(); }
  cur = (i + items.length) % items.length;
  const it = items[cur];
  clearPlayer(); stopBuiltIn(); say(""); render();
  const my = seq, stage = $("lmStage");
  stage.style.display = "block";
  if (it.type === "tt") {
    const f = document.createElement("iframe");
    f.src = "https://www.tiktok.com/player/v1/" + it.id + "?autoplay=1&music_info=1&description=0&rel=0";
    f.allow = "autoplay; encrypted-media; fullscreen";
    f.title = "TikTok";
    f.style.cssText = "width:100%;height:min(360px,48vh);border:0;display:block";
    stage.appendChild(f); tt = f;
    return;
  }
  const holder = document.createElement("div");
  stage.appendChild(holder);
  try { await loadYtApi(); } catch (e) { if (my === seq) say("Không tải được YouTube. Kiểm tra mạng rồi thử lại."); return; }
  if (my !== seq) return;                          // đã chuyển bài khác trong lúc chờ
  const vars = { autoplay: 1, playsinline: 1, rel: 0 };
  if (it.list) { vars.listType = "playlist"; vars.list = it.list; }
  const opts = {
    width: "100%", height: "200", playerVars: vars,
    events: {
      onReady: (e) => { if (my === seq) { e.target.unMute(); e.target.playVideo(); } },
      onStateChange: (e) => {
        if (my !== seq) return;
        const d = e.target.getVideoData ? e.target.getVideoData() : null;
        if (d && d.title && !it.list && it.title !== d.title) { it.title = d.title; save(); render(); }
        if (e.data !== 0) return;
        const l = it.list && e.target.getPlaylist ? e.target.getPlaylist() : null;
        /* 🔁 video lẻ: phát lại; danh sách phát: hết bài cuối thì quay về bài đầu */
        if (!l) { e.target.seekTo(0); e.target.playVideo(); }
        else if (e.target.getPlaylistIndex() >= l.length - 1) e.target.playVideoAt(0);
      },
      onError: () => { if (my === seq) say("Video này không cho phát trên web khác (hoặc đã bị xoá). Thử link khác."); }
    }
  };
  if (it.id) opts.videoId = it.id;
  yt = new window.YT.Player(holder, opts);
}

function ttSend(type, value) { if (tt) tt.contentWindow.postMessage({ "x-tiktok-player": true, type, value }, "https://www.tiktok.com"); }
function pause() { if (yt && yt.pauseVideo) yt.pauseVideo(); ttSend("pause"); }

window.addEventListener("message", (e) => {
  if (e.origin !== "https://www.tiktok.com" || !tt || e.source !== tt.contentWindow) return;
  const d = e.data;
  if (!d || !d["x-tiktok-player"]) return;
  if (d.type === "onPlayerReady") { ttSend("unMute"); ttSend("play"); }
  if (d.type === "onStateChange" && d.value === 0) { ttSend("seekTo", 0); ttSend("play"); }   /* 🔁 lặp lại */
});

async function add() {
  const input = $("lmInput"), p = parseLink(input.value);
  if (!p) return say("Link không hợp lệ. Hãy dán link video YouTube hoặc TikTok.");
  let it = p;
  if (p.type === "short") {
    say("Đang đọc link TikTok…");
    const r = await api("resolve", { url: p.url });
    it = r.ok ? parseLink(r.url) : null;
    if (!it || it.type !== "tt") return say(r.err || "Không đọc được link rút gọn. Mở video rồi sao chép link đầy đủ.");
  }
  let i = items.findIndex((x) => x.type === it.type && x.id === it.id && x.list === it.list);
  if (i < 0) {
    if (items.length >= MAX) return say("Danh sách đã đủ " + MAX + " link. Xoá bớt rồi thêm.");
    i = items.push(it) - 1; save();
  }
  input.value = "";
  play(i);
}

function render() {
  if (!box) return;
  const ul = $("lmList");
  ul.textContent = "";
  items.forEach((it, i) => {
    const li = document.createElement("li"), a = document.createElement("button"), x = document.createElement("button");
    a.type = x.type = "button";
    a.className = "lm-song" + (i === cur ? " on" : ""); a.textContent = (it.type === "tt" ? "🎬 " : "▶️ ") + nameOf(it);
    a.onclick = () => play(i);
    x.textContent = "✕"; x.setAttribute("aria-label", "Xoá link");
    x.onclick = () => {
      items.splice(i, 1); save();
      if (i === cur) { cur = -1; clearPlayer(); } else if (i < cur) cur--;
      render();
    };
    li.append(a, x); ul.appendChild(li);
  });
}

function build() {
  const css = document.createElement("style");
  css.textContent =
    "#lmBox{position:fixed;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);z-index:840;width:min(320px,calc(100vw - 24px));max-height:calc(100vh - 110px);overflow:auto;background:var(--bg,#fff);color:var(--fg,#0f172a);border:1px solid rgba(148,163,184,.4);border-radius:14px;box-shadow:0 12px 36px rgba(2,6,23,.3);padding:10px;text-align:left}" +
    "#lmBox.top{bottom:auto;top:12px}#lmBox button{width:auto;margin:0;padding:6px 10px;border-radius:8px;border:1px solid rgba(148,163,184,.4);background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:.85rem}" +
    "#lmHead{display:flex;gap:6px;align-items:center}#lmHead b{flex:1}#lmRow{display:flex;gap:6px;margin:8px 0}#lmRow input{flex:1;min-width:0;margin:0;padding:8px;border-radius:8px;border:1px solid rgba(148,163,184,.5);background:transparent;color:inherit;font:inherit;font-size:16px}" +
    "#lmStage{display:none;margin-top:8px;border-radius:10px;overflow:hidden;background:#000}#lmStage iframe{display:block}#lmMsg{font-size:.8rem;color:#d97706}" +
    "#lmList{list-style:none;margin:0;padding:0;max-height:130px;overflow:auto}#lmList li{display:flex;gap:6px;margin-top:6px}#lmBox .lm-song{flex:1;min-width:0;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#lmBox .lm-song.on{border-color:#2563eb;font-weight:700}" +
    "#lmBox.mini #lmRow,#lmBox.mini #lmList{display:none}" +
    "#lmBox.lm-hide{left:-9999px}" +
    "#lmBubble{display:none;position:fixed;z-index:2000;width:48px;height:48px;margin:0;padding:0;border-radius:50%;border:1px solid rgba(148,163,184,.5);background:var(--bg,#fff);box-shadow:0 6px 18px rgba(2,6,23,.3);font-size:1.4rem;cursor:grab;touch-action:none;user-select:none}";
  document.head.appendChild(css);
  box = document.createElement("div");
  box.id = "lmBox";
  box.innerHTML =
    '<div id="lmHead"><b>🔗 Nhạc từ link</b><button type="button" id="lmPrev" aria-label="Bài trước">⏮</button><button type="button" id="lmNext" aria-label="Bài sau">⏭</button>' +
    '<button type="button" id="lmMove" aria-label="Đổi vị trí">⇅</button><button type="button" id="lmMini" aria-label="Thu gọn">–</button><button type="button" id="lmHide">Ẩn</button><button type="button" id="lmClose" aria-label="Tắt">✕</button></div>' +
    '<div id="lmRow"><input id="lmInput" type="url" placeholder="Dán link YouTube / TikTok" autocomplete="off"><button type="button" id="lmAdd">Phát</button></div>' +
    '<div id="lmMsg" role="status"></div><div id="lmStage"></div><ul id="lmList"></ul>';
  document.body.appendChild(box);
  $("lmAdd").onclick = add;
  $("lmInput").addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  $("lmPrev").onclick = () => play(cur - 1);
  $("lmNext").onclick = () => play(cur + 1);
  $("lmMove").onclick = () => box.classList.toggle("top");
  $("lmMini").onclick = () => box.classList.toggle("mini");
  $("lmHide").onclick = hideBox;
  $("lmClose").onclick = () => { clearPlayer(); cur = -1; box.style.display = "none"; };
  render();
}

function open() { if (!box) build(); box.style.display = ""; box.classList.remove("mini"); showBox(); }

if (typeof document !== "undefined") {
  const btn = $("btnLinkMusic");
  if (btn) btn.onclick = open;
  const c = $("musicCheck");
  if (c) c.addEventListener("change", () => { if (c.checked) pause(); });
  /* video khác của web mở lên thì tạm dừng */
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".play-video")) pause(); }, true);
}
