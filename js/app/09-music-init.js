/* js/app/09-music-init.js — phần 9/9 của trang chủ (Nhạc nền, đồng hồ, khởi tạo ứng dụng).
   Nạp TUẦN TỰ bởi js/app/boot.js; các file 01→09 dùng chung phạm vi toàn cục (như một file duy nhất trước đây). */
"use strict";
const music = createMusicPlayer({
audio: $("bgMusic"),
onLabelChange: (html) => { $("currentSongLabel").innerHTML = html; },
onToggle: (on) => {
$("musicCheck").checked = on;
$("musicSelectionArea").classList.toggle("hide", !on);
if (on) { $("musicCheck").checked = true; }
else { $("musicCheck").checked = false; }
}
});
$("musicCheck").onchange = function() {
const isChecked = this.checked;
music.setOn(isChecked);
if (!isChecked) { $("bgMusic").pause(); }
};
$("btnChangeMusic").onclick = () => {
$("mModeRandom").checked = music.mode === "random";
$("mModePlaylist").checked = music.mode === "playlist";
$("songListContainer").innerHTML = music.SONGS.map(s =>
`<label class="song-item"><input type="checkbox" value="${s.id}" ${music.sel.includes(s.id) ? 'checked' : ''}><span>${s.title}</span></label>`
).join("");
toggleSongCheckboxes();
$("musicMask").classList.add("on");
};
function toggleSongCheckboxes() {
const isPlaylist = $("mModePlaylist").checked;
$("songListContainer").style.opacity = isPlaylist ? "1" : "0.5";
$("songListContainer").style.pointerEvents = isPlaylist ? "auto" : "none";
}
$("mModeRandom").onchange = toggleSongCheckboxes;
$("mModePlaylist").onchange = toggleSongCheckboxes;
$("btnCancelMusic").onclick = () => $("musicMask").classList.remove("on");
$("btnSaveMusic").onclick = () => {
const m = $("mModeRandom").checked ? "random" : "playlist";
const ids = Array.from($("songListContainer").querySelectorAll("input[type=checkbox]:checked")).map(cb => cb.value);
if (m === "playlist" && ids.length === 0) { showToast("Vui lòng chọn ít nhất 1 bài hát!", true); return; }
music.setMode(m, ids);
$("musicMask").classList.remove("on");
};

function updateClock() {
const now = new Date();
const days = ["Chủ Nhật","Thứ Hai","Thứ Ba","Thứ Tư","Thứ Năm","Thứ Sáu","Thứ Bảy"];
const el = $("liveClock");
if (el) el.textContent = ` ${days[now.getDay()]}, ${now.toLocaleDateString("vi-VN")} · ⏰ ${now.toLocaleTimeString("vi-VN")}`;
}
setInterval(updateClock, 1000);
updateClock();

let musicWasPlaying = false;
let trianTimer = null;
let lastTrianOpen = 0;
let trianAutoTriggered = false;

function spawnHearts() {
  const container = $("trianHearts");
  if (!container) return;
  container.innerHTML = "";
  const emojis = ["❤️","💖","💕","💗","💝","🩷","💓","💞"];
  const N = 32;
  for (let i = 0; i < N; i++) {
    const s = document.createElement("span");
    s.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    s.style.left = (Math.random() * 100) + "%";
    s.style.fontSize = (1.2 + Math.random() * 2.2) + "rem";
    s.style.animationDuration = (3.5 + Math.random() * 3) + "s";
    s.style.animationDelay = (Math.random() * 2) + "s";
    container.appendChild(s);
  }
}

function openShakeVideo() {
  const overlay = $("shake-overlay");
  const v = $("shakeVideo");

  clearTimeout(trianTimer);
  musicWasPlaying = !$("bgMusic").paused;
  $("bgMusic").pause();

  v.pause();
  v.removeAttribute("src");
  v.load();
  v.classList.remove("loaded");

  overlay.classList.remove("hide");
  overlay.classList.remove("red-pulse");
  overlay.classList.remove("video-playing");
  void overlay.offsetWidth;
  overlay.classList.add("red-pulse");

  spawnHearts();

  trianTimer = setTimeout(() => {
    const heartsBox = $("trianHearts");
    if (heartsBox) {
      heartsBox.querySelectorAll("span").forEach(s => {
        s.style.transition = "opacity 0.5s ease";
        s.style.opacity = "0";
      });
      setTimeout(() => { if (heartsBox) heartsBox.innerHTML = ""; }, 600);
    }

    v.src = TRIAN_VIDEO_SRC;
    v.classList.add("loaded");
    overlay.classList.remove("red-pulse");
    overlay.classList.add("video-playing");
    v.play().catch(() => {});
  }, TRIAN_RED_DURATION_MS);
}

function closeShakeVideo() {
  clearTimeout(trianTimer);
  trianTimer = null;
  const overlay = $("shake-overlay");
  const v = $("shakeVideo");
  v.pause();
  v.removeAttribute("src");
  v.load();
  v.classList.remove("loaded");
  overlay.classList.add("hide");
  overlay.classList.remove("red-pulse");
  overlay.classList.remove("video-playing");
  const heartsBox = $("trianHearts");
  if (heartsBox) heartsBox.innerHTML = "";
  if (musicWasPlaying && music.isOn) $("bgMusic").play().catch(() => {});
  musicWasPlaying = false;
}

$("btnShake").onclick = function() {
  lastTrianOpen = Date.now();
  openShakeVideo();
};
$("btnShakeClose").onclick = closeShakeVideo;

$("btnShakeSkip").onclick = closeShakeVideo;

$("shakeVideo").addEventListener("ended", () => {
  closeShakeVideo();
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("shake-overlay").classList.contains("hide")) closeShakeVideo();
});

function openFrameOverlay(src) {
$("video-frame").src = src;
$("iframe-overlay").classList.remove("hide");
}
document.querySelectorAll('.play-video').forEach(btn => {
btn.onclick = function() { openFrameOverlay(this.dataset.src); };
});
$("btnBack").onclick = function() {
$("iframe-overlay").classList.add("hide");
$("video-frame").src = "";
};
$("btnProfile").onclick = () => {
  location.href = "/profile";
};
$("btnInvite").onclick = () => goFeature("invite", "/invites");

let tabSwitchCount = 0;
installAntiCheat({
blockCopyPaste: false,
blockSelection: false,
detectIframe: true,
onTabSwitch: () => {
if ($("quiz").classList.contains("hide")) return;
tabSwitchCount++;
if (tabSwitchCount >= TAB_SWITCH_WARN) {
showToast("⚠️ Cảnh báo: Chuyển tab/ứng dụng khi đang làm bài!", true);
const s = getSession();
if (s) recordViolation(s.name, s.username);
}
},
onDevtoolsOpen: () => {
console.log("%c🛑 STOP!", "color:#ef4444;font-size:24px;font-weight:900");
console.log("%cĐây là vùng cấm. Mọi hành vi can thiệp đều bị ghi nhận.", "color:#f59e0b;font-size:14px");
}
});

document.addEventListener("visibilitychange", function() {
if (document.hidden || !session) return;
const tb = $("tab-leaderboard");
if (tb && !tb.classList.contains("hide") && !$("app").classList.contains("hide")) {
const a = document.querySelector("#lbPillsMain .pill.active");
renderLeaderboard("lbMain", a ? a.dataset.f : "all");
}
});

(async function init() {
try {
await syncUnbanEpoch();
try { PROFANITY_ON = await checkProfanitySetting(); } catch(e) { PROFANITY_ON = false; }
const existing = loadSession();
if (existing) {
if (existing.isAdmin === true && isAdminUsername(existing.username)) {
_syncSession(existing);
await enterApp();
} else {
const isBanned = await checkFirebaseBan(existing.username);
if (isBanned) {
_syncSession(null);
showBanScreen(existing.name);
} else {
_syncSession(existing);
await enterApp();
}
}
} else {
location.replace("/login");
}
} catch(e) {
console.error('Init failed:', e);
window.__showFatalError('Lỗi khởi tạo: ' + (e.message || e));
}
})();
