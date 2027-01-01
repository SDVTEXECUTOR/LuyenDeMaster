/* js/app/00-intro.js — cutscene mở đầu (tách từ index.html). */
/* Cutscene mở đầu: drone cất cánh → xếp logo mũ cử nhân → xếp chữ LUYỆN ĐỀ MASTER. */
(function () {
  function run() {
    var box = document.createElement("div"), cv = document.createElement("canvas"), skip = document.createElement("button");
    box.style.cssText = "position:fixed;inset:0;z-index:100000;background:#030616;transition:opacity .8s";
    cv.style.cssText = "width:100%;height:100%;display:block";
    skip.type = "button"; skip.textContent = "Bỏ qua ›";
    skip.style.cssText = "position:absolute;right:16px;top:calc(env(safe-area-inset-top,0px) + 12px);padding:8px 16px;border-radius:99px;border:1px solid #ffffff55;background:#ffffff14;color:#fff;font:600 .9rem system-ui;cursor:pointer";
    box.append(cv, skip); document.body.appendChild(box);
    var over = document.body.style.overflow; document.body.style.overflow = "hidden";

    var W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio || 1, 2), c = cv.getContext("2d");
    cv.width = W * d; cv.height = H * d; c.scale(d, d);
    var N = W < 600 ? 1500 : 2400;
    var still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* Vẽ hình mẫu ra canvas phụ rồi lấy N điểm, mỗi điểm giữ màu */
    function sample(draw) {
      var o = document.createElement("canvas"); o.width = W; o.height = H;
      var x = o.getContext("2d", { willReadFrequently: true });
      draw(x);
      var img = x.getImageData(0, 0, o.width, o.height).data, all = [], w = o.width;
      for (var j = 0; j < o.height; j += 2) for (var i = 0; i < w; i += 2) {
        var k = (j * w + i) * 4;
        if (img[k + 3] > 150) all.push([i, j, "rgb(" + img[k] + "," + img[k + 1] + "," + img[k + 2] + ")"]);
      }
      var out = [], step = all.length / N;
      for (var n = 0; n < N; n++) out.push(all[Math.floor(n * step)] || [W / 2, H / 2, "#fff"]);
      return out;
    }
    function cap(x, cx, cy, s) { /* logo mũ cử nhân, khung 100×70 */
      x.save(); x.translate(cx - 50 * s, cy - 35 * s); x.scale(s, s);
      x.lineWidth = 5; x.lineJoin = x.lineCap = "round";
      var g = x.createLinearGradient(0, 0, 100, 70); g.addColorStop(0, "#5eb8ff"); g.addColorStop(.5, "#b58bff"); g.addColorStop(1, "#ff5fb0");
      x.strokeStyle = g;
      x.beginPath(); x.moveTo(50, 5); x.lineTo(95, 25); x.lineTo(50, 45); x.lineTo(5, 25); x.closePath(); x.stroke();
      x.beginPath(); x.moveTo(23, 35); x.lineTo(23, 55); x.bezierCurveTo(35, 69, 65, 69, 77, 55); x.lineTo(77, 35); x.stroke();
      x.beginPath(); x.moveTo(91, 28); x.lineTo(91, 51); x.stroke();
      x.fillStyle = "#ffd23f"; x.beginPath(); x.arc(91, 57, 6, 0, 7); x.fill();
      x.restore();
    }
    var logo = sample(function (x) { cap(x, W / 2, H * .42, Math.min(W * .85, H * .6, 620) / 100); });
    var text = sample(function (x) {
      x.textAlign = "center"; x.textBaseline = "middle";
      x.font = "900 100px system-ui, sans-serif";
      var fs = Math.min(W * .9 / x.measureText("LUYỆN  ĐỀ").width * 100, H * .17, 170);
      x.font = "900 " + fs + "px system-ui, sans-serif";
      var g = x.createLinearGradient(W * .15, 0, W * .85, 0); g.addColorStop(0, "#5eb8ff"); g.addColorStop(.5, "#c79bff"); g.addColorStop(1, "#ff5fb0");
      x.fillStyle = g; x.fillText("LUYỆN  ĐỀ", W / 2, H * .43);
      x.fillStyle = "#ffd23f"; x.fillText("MASTER", W / 2, H * .43 + fs * 1.18);
    });

    /* Bãi đáp: lưới drone trên mặt đất */
    var cols = Math.ceil(Math.sqrt(N * 4)), pad = [];
    for (var i = 0; i < N; i++) pad.push([W * .08 + (i % cols) / cols * W * .84, H * .82 + Math.floor(i / cols) * (H * .12 / Math.ceil(N / cols)), "#7fd8ff"]);
    var seed = pad.map(function () { return Math.random(); });
    var stars = []; for (var s = 0; s < 120; s++) stars.push([Math.random() * W, Math.random() * H * .7, Math.random()]);
    var towers = []; for (var tx = 0; tx < W;) { var tw = 24 + Math.random() * 40; towers.push([tx, tw, H * (.03 + Math.random() * .09)]); tx += tw + 3; }

    function ease(v) { v = Math.max(0, Math.min(1, v)); return v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; }
    var t0 = performance.now(), raf, done = false;
    function frame(now) {
      var t = still ? 8 : (now - t0) / 1000;
      var bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#02040f"); bg.addColorStop(1, "#1a1245");
      c.globalCompositeOperation = "source-over"; c.fillStyle = bg; c.fillRect(0, 0, W, H);
      c.fillStyle = "#fff";
      stars.forEach(function (p) { c.globalAlpha = .25 + .35 * Math.abs(Math.sin(t + p[2] * 9)); c.fillRect(p[0], p[1], 1.3, 1.3); });
      c.globalAlpha = 1; c.fillStyle = "#070a1c";
      towers.forEach(function (b) { c.fillRect(b[0], H - b[2], b[1], b[2]); });
      c.globalCompositeOperation = "lighter";
      for (var i = 0; i < N; i++) {
        var a = pad[i], b = logo[i], e = text[i], r = seed[i];
        var k1 = ease((t - .6 - r * .8) / 1.8), k2 = ease((t - 4.4 - r * .5) / 1.6);
        var x = a[0] + (b[0] - a[0]) * k1, y = a[1] + (b[1] - a[1]) * k1;
        x += (e[0] - b[0]) * k2; y += (e[1] - b[1]) * k2;
        x += Math.sin(t * 2 + r * 20) * .3; y += Math.cos(t * 1.7 + r * 31) * .3;
        var col = k2 > .5 ? e[2] : k1 > .5 ? b[2] : "#7fd8ff";
        var wave = t > 6.6 ? Math.max(0, 1 - Math.abs(x - (t - 6.6) * W * .8) / 60) : 0; /* vệt sáng quét ngang */
        if (wave > .3) col = "#fff";
        c.fillStyle = col;
        c.globalAlpha = .16; c.beginPath(); c.arc(x, y, 2.6 + wave, 0, 7); c.fill();
        c.globalAlpha = .75 + .25 * Math.sin(t * 6 + r * 40); c.beginPath(); c.arc(x, y, 1.1 + wave * .3, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
      if (!still && t < 9) raf = requestAnimationFrame(frame);
    }
    function close() {
      if (done) return; done = true; cancelAnimationFrame(raf); box.style.opacity = "0";
      document.removeEventListener("keydown", key); document.body.style.overflow = over;
      setTimeout(function () { box.remove(); }, 850);
    }
    function key(e) { if (e.key === "Escape") close(); }
    skip.onclick = close; document.addEventListener("keydown", key);
    raf = requestAnimationFrame(frame);
    setTimeout(close, still ? 2500 : 9000);
  }
  /* Chờ màn hình năm mới (nếu đang hiện) đóng xong rồi mới bay */
  (function wait() { if (document.getElementById("nyBox")) setTimeout(wait, 200); else run(); })();
})();
