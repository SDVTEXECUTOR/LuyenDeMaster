/* js/app/boot.js — nạp module + khởi chạy ứng dụng trang chủ.
   Trước đây toàn bộ nằm trong 1 <script> dài ~1800 dòng; nay chia thành 9 file js/app/01..09 để trình duyệt tải song song,
   cache từng phần và dễ bảo trì. Thứ tự nạp = thứ tự dưới đây (KHÔNG đảo). */
const CHUNKS = [
  "/js/app/01-core-ui.js", "/js/app/02-data-news.js", "/js/app/03-featurelock.js", "/js/app/04-messenger-rest-math.js",
  "/js/app/05-nav-english-menu.js", "/js/app/06-community.js", "/js/app/07-quiz-render.js", "/js/app/08-results.js", "/js/app/09-music-init.js"
];

/* 1) Tải song song các module dùng chung (trước kia nạp lần lượt từng cái → chậm). URL ổn định để tận dụng cache. */
try {
  const [core, utils, musicMod, anticheatMod, configMod, englishIdx, flMod, restMod, firebaseMod] = await Promise.all([
    import("/js/core.js"), import("/js/utils.js"), import("/js/music.js"), import("/js/anticheat.js"), import("/js/config.js"),
    import("/js/data/english/index.js"), import("/js/featurelock.js"), import("/js/restguard.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js")
  ]);
  /* các file 01–09 là script thường: đọc các biến này như biến toàn cục */
  Object.assign(window, { core, utils, musicMod, anticheatMod, configMod, englishIdx, firebaseMod, __flMod: flMod, __restMod: restMod });
} catch (e) {
  console.error('[index] Import failed:', e);
  window.__showFatalError('Không tải được module:\n' + e.message);
  throw e;
}

/* 2) Ẩn màn hình khởi động + kiểm tra tên miền (giữ đúng như bản cũ) */
const __boot = document.getElementById('boot');
if (__boot) __boot.style.display = 'none';
try {
  if (!window.core.checkDomain()) {
    window.core.showDomainWarning();
    throw new Error("DOMAIN_NOT_ALLOWED");
  }
} catch (e) {
  if (e.message === 'DOMAIN_NOT_ALLOWED') throw e;
}

/* 3) Nạp lần lượt 9 file; nếu 1 file lỗi khi chạy thì dừng, không chạy tiếp (giống khi còn là 1 file) */
let _failed = false;
const _onErr = () => { _failed = true; };
window.addEventListener('error', _onErr);
const loadScript = (src) => new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = src; s.async = false;
  s.onload = () => resolve();
  s.onerror = () => reject(new Error('Không tải được ' + src));
  document.head.appendChild(s);
});
try {
  for (const src of CHUNKS) {
    await loadScript(src);
    if (_failed) break;
  }
} catch (e) {
  console.error('[index] Load chunk failed:', e);
  window.__showFatalError(e.message);
  throw e;
} finally {
  window.removeEventListener('error', _onErr);
}
