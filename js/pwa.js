/* pwa.js — đăng ký service worker + giữ sự kiện "cài đặt" để trang /download dùng.
   Dùng: window.LDM_PWA.{canInstall, installed, install(), onChange(fn)} */
(function () {
  "use strict";
  var deferred = null, subs = [];
  var standalone = function () {
    try { return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches || navigator.standalone === true; } catch (e) { return false; }
  };
  var api = window.LDM_PWA = {
    get canInstall() { return !!deferred; },
    get installed() { return standalone(); },
    get standalone() { return standalone(); },
    onChange: function (fn) { subs.push(fn); },
    install: function () {
      if (!deferred) return Promise.resolve("unavailable");
      var d = deferred; deferred = null; notify();
      d.prompt();
      return d.userChoice.then(function (c) { return c && c.outcome; }).catch(function () { return "error"; });
    }
  };
  function notify() { subs.forEach(function (f) { try { f(); } catch (e) {} }); }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; notify(); });
  window.addEventListener("appinstalled", function () { deferred = null; try { localStorage.setItem("ldm_pwa_installed", "1"); } catch (e) {} notify(); });
  var secure = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if (secure && "serviceWorker" in navigator) {
    addEventListener("load", function () { navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {}); });
  }
})();
