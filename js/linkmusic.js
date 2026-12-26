/* js/linkmusic.js — 🔗 Nghe nhạc từ link: YouTube, TikTok, SoundCloud, Spotify, Vimeo, Facebook (trình phát nhúng chính thức)
   và link file nhạc/video trực tiếp (mp3, m4a, ogg, wav, mp4, webm…).
   Không tải/tách âm thanh, không chặn quảng cáo (trái điều khoản của YouTube/TikTok).
   Nút "Ẩn" thu trình phát thành icon 🎶, nhạc vẫn chạy. Lưu ý: điều khoản YouTube yêu cầu trình phát hiển thị.
   Danh sách link lưu trên máy này (localStorage). Link rút gọn TikTok được giải qua /api/resolve. */
import { api } from "/js/api.js";

const KEY = "ldm_linkmusic", MAX = 20;

/* ─── đọc link ─── trả {type:"yt",id,list} | {type:"tt",id} | {type:"short",url} | {type:"sc"|"sp"|"vm"|"fb"|"file",url} | null */
export function parseLink(input) {
  let s = String(input || "").trim();
  const m = s.match(/https?:\/\/\S+/i);           // app TikTok hay chia sẻ kèm chữ
  if (m) s = m[0]; else if (/^[\w.-]+\.(com|be)\//i.test(s)) s = "https://" + s;
  let u; try { u = new URL(s); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  if (u.protocol === "http:" && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) u.protocol = "https:";   // trang https không phát được link http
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
  if (h === "soundcloud.com" || h === "on.soundcloud.com") return p[0] ? { type: "sc", url: u.href } : null;
  if (h === "open.spotify.com") {
    const i = p.findIndex((x) => ["track", "album", "playlist", "episode", "show", "artist"].includes(x));
    return i >= 0 && /^\w+$/.test(p[i + 1] || "") ? { type: "sp", url: "https://open.spotify.com/embed/" + p[i] + "/" + p[i + 1] } : null;
  }
  if (h === "vimeo.com" || h === "player.vimeo.com") {
    const id = p.find((x) => /^\d{6,12}$/.test(x));
    return id ? { type: "vm", url: "https://player.vimeo.com/video/" + id } : null;
  }
  if (h === "facebook.com" || h === "fb.watch") return p.length ? { type: "fb", url: u.href } : null;
  if (h === "dropbox.com") { u.searchParams.delete("dl"); u.searchParams.set("raw", "1"); }
  return { type: "file", url: u.href };          // còn lại: thử phát như file nhạc/video
}
const TYPES = ["yt", "tt", "sc", "sp", "vm", "fb", "file"];

/* ─── trạng thái ─── */
let items = [];
try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
items = items.filter((x) => x && TYPES.includes(x.type)).slice(0, MAX);
let loopOne = true;                               // 🔂 lặp lại bài đang nghe (tắt = 🔁 lặp cả danh sách)
try { loopOne = localStorage.getItem(KEY + "_loop") !== "all"; } catch (e) {}
let media = null, scApi = null;
let cur = -1, yt = null, tt = null, ytApi = null, box = null, seq = 0;

const $ = (id) => document.getElementById(id);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} };
const say = (t) => { $("lmMsg").textContent = t || ""; };
const LABEL = { sc: "SoundCloud", sp: "Spotify", vm: "Vimeo", fb: "Facebook", file: "Link" };
const fileName = (s) => { const n = s.split(/[?#]/)[0].split("/").filter(Boolean).pop() || s; try { return decodeURIComponent(n); } catch (e) { return n; } };
const nameOf = (x) => x.title || (x.url ? LABEL[x.type] + " · " + fileName(x.url) : x.type === "tt" ? "TikTok " + x.id.slice(-6) : x.id ? "YouTube " + x.id : "Danh sách YouTube");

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

function clearPlayer() {
  seq++;
  if (yt) { try { yt.destroy(); } catch (e) {} yt = null; }
  tt = null;
  if (media) { media.pause(); media.removeAttribute("src"); media.load(); media = null; }
  if (box) { $("lmStage").innerHTML = ""; $("lmStage").style.display = "none"; }
}

function frame(stage, src, title, height) {
  const f = document.createElement("iframe");
  f.src = src; f.title = title;
  f.allow = "autoplay; encrypted-media; fullscreen";
  f.style.cssText = "width:100%;height:" + height + ";border:0;display:block";
  stage.appendChild(f);
  return f;
}

function loadScApi() {
  if (scApi) return scApi;
  scApi = new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://w.soundcloud.com/player/api.js";
    s.onload = () => ok();
    s.onerror = () => { scApi = null; s.remove(); fail(new Error("sc")); };
    document.head.appendChild(s);
  });
  return scApi;
}

/* hết bài: lặp lại bài này, hoặc sang bài kế (danh sách quay vòng) */
function ended(restart) { if (loopOne || items.length < 2) restart(); else play(cur + 1); }

function playFile(it, stage) {
  const v = document.createElement("video");
  v.controls = true; v.autoplay = true; v.playsInline = true; v.muted = false; v.volume = 1;
  v.style.cssText = "width:100%;max-height:200px;display:block";
  v.src = it.url;
  v.onloadedmetadata = () => { if (!v.videoWidth) v.style.height = "54px"; };
  v.onended = () => ended(() => { v.currentTime = 0; v.play().catch(() => {}); });
  v.onerror = () => { if (media === v) say("Link này không phát được. Cần link file nhạc/video trực tiếp hoặc link YouTube, TikTok, SoundCloud, Spotify, Vimeo, Facebook."); };
  stage.appendChild(v); media = v;
  v.play().catch(() => { if (media === v && !v.error) say("Trình duyệt chặn tự phát. Bấm ▶ trên trình phát."); });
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
    tt = frame(stage, "https://www.tiktok.com/player/v1/" + it.id + "?autoplay=1&music_info=1&description=0&rel=0", "TikTok", "min(360px,48vh)");
    return;
  }
  if (it.type === "file") return playFile(it, stage);
  if (it.type === "sp") { frame(stage, it.url, "Spotify", "152px"); return say("Spotify: bấm ▶ trên trình phát (Spotify không cho tự lặp từ web ngoài)."); }
  if (it.type === "vm") { frame(stage, it.url + "?autoplay=1&loop=1&muted=0", "Vimeo", "200px"); return; }
  if (it.type === "fb") { frame(stage, "https://www.facebook.com/plugins/video.php?autoplay=true&show_text=false&href=" + encodeURIComponent(it.url), "Facebook", "220px"); return say("Facebook: nếu chưa có tiếng, bấm vào video để bật (Facebook không cho tự lặp)."); }
  if (it.type === "sc") {
    const f = frame(stage, "https://w.soundcloud.com/player/?auto_play=true&visual=false&url=" + encodeURIComponent(it.url), "SoundCloud", "166px");
    const my0 = seq;
    try { await loadScApi(); } catch (e) { return; }
    if (my0 !== seq) return;
    const w = window.SC.Widget(f);
    media = null;
    w.bind(window.SC.Widget.Events.READY, () => { if (my0 === seq) { w.setVolume(100); w.play(); } });
    w.bind(window.SC.Widget.Events.FINISH, () => { if (my0 === seq) ended(() => { w.seekTo(0); w.play(); }); });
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
      onReady: (e) => { if (my === seq) { e.target.unMute(); e.target.setVolume(100); e.target.playVideo(); } },
      onStateChange: (e) => {
        if (my !== seq) return;
        const d = e.target.getVideoData ? e.target.getVideoData() : null;
        if (d && d.title && !it.list && it.title !== d.title) { it.title = d.title; save(); render(); }
        if (e.data !== 0) return;
        const l = it.list && e.target.getPlaylist ? e.target.getPlaylist() : null;
        const t = e.target;
        if (l && t.getPlaylistIndex() < l.length - 1) return;          // playlist còn bài kế
        ended(() => { if (l) t.playVideoAt(0); else { t.seekTo(0, true); t.playVideo(); } });
      },
      onError: () => { if (my === seq) say("Video này không cho phát trên web khác (hoặc đã bị xoá). Thử link khác."); }
    }
  };
  if (it.id) opts.videoId = it.id;
  yt = new window.YT.Player(holder, opts);
}

function ttSend(type, value) { if (tt) tt.contentWindow.postMessage({ "x-tiktok-player": true, type, value }, "https://www.tiktok.com"); }
function pause() {
  if (yt && yt.pauseVideo) yt.pauseVideo();
  ttSend("pause");
  if (media) media.pause();
  const f = box && $("lmStage").querySelector("iframe");
  if (!f || f === tt || yt) return;
  const t = items[cur] && items[cur].type;
  if (t === "sc" && window.SC) window.SC.Widget(f).pause();
  else if (t === "vm") f.contentWindow.postMessage({ method: "pause" }, "https://player.vimeo.com");
  else if (t === "sp" || t === "fb") f.src = f.src.replace("autoplay=true", "autoplay=false");   // không có API: nạp lại để dừng
}

window.addEventListener("message", (e) => {
  if (e.origin !== "https://www.tiktok.com" || !tt || e.source !== tt.contentWindow) return;
  const d = e.data;
  if (!d || !d["x-tiktok-player"]) return;
  if (d.type === "onPlayerReady") { ttSend("unMute"); ttSend("play"); }
  if (d.type === "onStateChange" && d.value === 0) ended(() => { ttSend("seekTo", 0); ttSend("play"); });
});

async function add() {
  const input = $("lmInput"), p = parseLink(input.value);
  if (!p) return say("Link không hợp lệ. Hãy dán một link nhạc hoặc video.");
  let it = p;
  if (p.type === "short") {
    say("Đang đọc link TikTok…");
    const r = await api("resolve", { url: p.url });
    it = r.ok ? parseLink(r.url) : null;
    if (!it || it.type !== "tt") return say(r.err || "Không đọc được link rút gọn. Mở video rồi sao chép link đầy đủ.");
  }
  let i = items.findIndex((x) => x.type === it.type && x.id === it.id && x.list === it.list && x.url === it.url);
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
    a.className = "lm-song" + (i === cur ? " on" : ""); a.textContent = (it.type === "tt" || it.type === "vm" || it.type === "fb" ? "🎬 " : "🎵 ") + nameOf(it);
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
    "#lmHead{display:flex;gap:6px;align-items:center}#lmHead b{flex:1;white-space:nowrap}#lmHead button{padding:6px 8px!important}#lmRow{display:flex;gap:6px;margin:8px 0}#lmRow input{flex:1;min-width:0;margin:0;padding:8px;border-radius:8px;border:1px solid rgba(148,163,184,.5);background:transparent;color:inherit;font:inherit;font-size:16px}" +
    "#lmStage{display:none;margin-top:8px;border-radius:10px;overflow:hidden;background:#000}#lmStage iframe{display:block}#lmMsg{font-size:.8rem;color:#d97706}" +
    "#lmList{list-style:none;margin:0;padding:0;max-height:130px;overflow:auto}#lmList li{display:flex;gap:6px;margin-top:6px}#lmBox .lm-song{flex:1;min-width:0;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#lmBox .lm-song.on{border-color:#2563eb;font-weight:700}" +
    /* ẩn: chỉ làm trong suốt (không display:none) để nhạc vẫn chạy */
    "#lmBox.hid{opacity:0;pointer-events:none;visibility:visible;z-index:-1}" +
    "#lmFab{position:fixed;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);z-index:840;width:40px;height:40px;padding:0;margin:0;border-radius:50%;border:1px solid rgba(148,163,184,.5);background:var(--bg,#fff);box-shadow:0 6px 18px rgba(2,6,23,.3);font-size:18px;line-height:1;cursor:pointer;display:none}" +
    "#lmFab.on{display:block}";
  document.head.appendChild(css);
  box = document.createElement("div");
  box.id = "lmBox";
  box.innerHTML =
    '<div id="lmHead"><b>Nhạc</b><button type="button" id="lmPrev" aria-label="Bài trước">⏮</button><button type="button" id="lmNext" aria-label="Bài sau">⏭</button><button type="button" id="lmLoop"></button>' +
    '<button type="button" id="lmMove" aria-label="Đổi vị trí">⇅</button><button type="button" id="lmHide" aria-label="Ẩn trình phát">Ẩn</button><button type="button" id="lmClose" aria-label="Tắt">✕</button></div>' +
    '<div id="lmRow"><input id="lmInput" type="url" placeholder="Dán link nhạc / video bất kì" autocomplete="off"><button type="button" id="lmAdd">Phát</button></div>' +
    '<div id="lmMsg" role="status"></div><div id="lmStage"></div><ul id="lmList"></ul>';
  document.body.appendChild(box);
  const fab = document.createElement("button");
  fab.type = "button"; fab.id = "lmFab"; fab.textContent = "🎶"; fab.setAttribute("aria-label", "Mở trình phát nhạc");
  fab.onclick = open;
  document.body.appendChild(fab);
  const paintLoop = () => {
    $("lmLoop").textContent = loopOne ? "🔂" : "🔁";
    $("lmLoop").title = loopOne ? "Đang lặp 1 bài" : "Đang lặp cả danh sách";
    $("lmLoop").setAttribute("aria-label", $("lmLoop").title);
  };
  $("lmLoop").onclick = () => { loopOne = !loopOne; try { localStorage.setItem(KEY + "_loop", loopOne ? "one" : "all"); } catch (e) {} paintLoop(); say($("lmLoop").title + "."); };
  paintLoop();
  $("lmAdd").onclick = add;
  $("lmInput").addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  $("lmPrev").onclick = () => play(cur - 1);
  $("lmNext").onclick = () => play(cur + 1);
  $("lmMove").onclick = () => box.classList.toggle("top");
  $("lmHide").onclick = () => { box.classList.add("hid"); fab.classList.add("on"); };
  $("lmClose").onclick = () => { clearPlayer(); cur = -1; box.style.display = "none"; fab.classList.remove("on"); };
  render();
}

function open() { if (!box) build(); box.style.display = ""; box.classList.remove("hid"); $("lmFab").classList.remove("on"); }

if (typeof document !== "undefined") {
  const btn = $("btnLinkMusic");
  if (btn) btn.onclick = open;
  const c = $("musicCheck");
  if (c) c.addEventListener("change", () => { if (c.checked) pause(); });
  /* video khác của web mở lên thì tạm dừng */
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#btnShake,.play-video")) pause(); }, true);
}
