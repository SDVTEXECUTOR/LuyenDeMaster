/* /js/summon.js — Summon UCI-01 (bản DEMO: chỉ admin quay, không lưu). Kết quả "đúng tỉ lệ" do api/summon.js quay. */
"use strict";
/* ═════════ dữ liệu hạng ═════════ */
const TIERS = [
  { id: "mortal",     name: "Mortal",     dot: "⚪", c: "#dfe6f5", pct: "55%" },
  { id: "spirit",     name: "Spirit",     dot: "🟢", c: "#3dff9a", pct: "27%" },
  { id: "arcane",     name: "Arcane",     dot: "🔵", c: "#35b4ff", pct: "12%" },
  { id: "mystic",     name: "Mystic",     dot: "🟣", c: "#b85cff", pct: "4,5%" },
  { id: "ethereal",   name: "Ethereal",   dot: "🟡", c: "#ffd23d", pct: "1,3%" },
  { id: "immortal",   name: "Immortal",   dot: "🔴", c: "#ff3b4e", pct: "0,199%" },
  { id: "primordial", name: "Primordial", dot: "🌈", c: "#ff7be5", pct: "0,001%" }
];
const THEMES = [
  ["Làng Sớm", "Trời Chiều", "Giấy Cổ"], ["Đom Đóm", "Rừng Sương", "Suối Linh"], ["Trận Pháp", "Thư Viện Phép", "Pha Lê Xanh"],
  ["Foxfire", "Trăng Máu", "Đền Anh Đào"], ["Galaxy", "Cực Quang", "Cung Trăng"], ["Phượng Hoàng Niết Bàn", "Long Cung", "Thiên Môn"],
  ["Hỗn Độn Sơ Khai", "Sáng Thế Long"]
];
let me = null, result = null, rolling = false;
const RAINBOW = ["#ff4d6d", "#ffb13d", "#fff36b", "#3dff9a", "#35b4ff", "#b85cff"];
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2, rnd = (a = 1, b = 0) => b + Math.random() * (a - b), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - clamp(k), 3), easeIn = (k) => Math.pow(clamp(k), 3);
const hash = (i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };

/* ═════════ 10 cấp đồ hoạ ═════════
   s: tỉ lệ độ phân giải · dpr/max: trần độ nét · fx: hệ số hạt · bloom/blur: hậu kỳ · rays/flare/orbit/grain/trail: VFX cấp cao */
const LEVELS = [
  { name: "Low",             s: .4, dpr: 1,    max: 960,  fx: .2,  bloom: 0,    blur: 0, fps: 30 },
  { name: "Low+",            s: .5, dpr: 1,    max: 960,  fx: .3,  bloom: 0,    blur: 0, fps: 30 },
  { name: "Thấp vừa",        s: .6, dpr: 1,    max: 960,  fx: .45, bloom: .5,   blur: 0 },
  { name: "Medium",          s: .7, dpr: 1,    max: 960,  fx: .6,  bloom: .6,   blur: 1 },
  { name: "Medium+",         s: .8, dpr: 1,    max: 960,  fx: .8,  bloom: .7,   blur: 1 },
  { name: "High",            s: 1,  dpr: 1,    max: 960,  fx: 1,   bloom: .7,   blur: 1 },
  { name: "High+",           s: 1,  dpr: 1.25, max: 1200, fx: 1.3, bloom: .8,   blur: 1 },
  { name: "Very High",       s: 1,  dpr: 1.5,  max: 1400, fx: 1.6, bloom: .85,  blur: 1, rays: .5 },
  { name: "Ultra",           s: 1,  dpr: 2,    max: 1800, fx: 2.1, bloom: .9,   blur: 1, rays: .7, flare: .6, orbit: 1 },
  { name: "ULTRA VFX SUPER", s: 1,  dpr: 2.5,  max: 2400, fx: 2.8, bloom: 1,    blur: 1, rays: 1,  flare: 1,  orbit: 2, grain: 1, trail: 1 }
];
const PREF = "ldm_summon_gfx";
let cfg = { level: 6, auto: true, muted: false, soft: matchMedia("(prefers-reduced-motion: reduce)").matches };
try { Object.assign(cfg, JSON.parse(localStorage.getItem(PREF) || "{}")); } catch (e) {}
cfg.level = Math.min(10, Math.max(1, Math.round(Number(cfg.level)) || 6));
let Q = LEVELS[cfg.level - 1];
const num = (n) => Math.max(1, Math.round(n * Q.fx));
function savePrefs() { try { localStorage.setItem(PREF, JSON.stringify(cfg)); } catch (e) {} }

/* ═════════ canvas: vẽ cảnh 2D → hậu kỳ WebGL ═════════ */
const out = $("out");
const scene = document.createElement("canvas"), g = scene.getContext("2d");
const small = document.createElement("canvas"), sg = small.getContext("2d");
let gl = out.getContext("webgl", { antialias: false, alpha: false }), prog, U = {}, tex = [], flat = null;
let W = 0, H = 0, K = 1, slowTime = 0, backdrop = null, hills = null;
function resize() {
  W = innerWidth; H = innerHeight; K = Math.min(devicePixelRatio || 1, Q.dpr, Q.max / Math.max(W, H)) * Q.s;
  for (const c of [scene, out]) { c.width = Math.round(W * K); c.height = Math.round(H * K); }
  backdrop = null; small.width = Math.max(2, scene.width >> 3); small.height = Math.max(2, scene.height >> 3);
  if (gl) gl.viewport(0, 0, out.width, out.height);
}
function initGL() {
  const vs = "attribute vec2 p; varying vec2 v; void main(){ v = p*.5+.5; gl_Position = vec4(p,0.,1.); }";
  const fs = `precision mediump float; varying vec2 v;
  uniform sampler2D s, b; uniform vec2 shake, asp, px; uniform float ca, zoom, ring, ringA, impact, flash, bloom, rays, flare, grain, time;
  void main(){
    vec2 uv = v + shake;
    vec2 d = (uv - .5) * asp; float r = length(d);
    float w = exp(-pow((r - ring) * 14., 2.)) * ringA;          // sóng xung kích bẻ cong hình
    uv -= normalize(d + 1e-4) / asp * w * .07;
    vec2 dir = uv - .5;
    vec3 c = vec3(0.);
    if (ca + zoom > .002) {                                      // chỉ nhoè + tách màu lúc cần
      for (int i = 0; i < 4; i++) {
        float t = float(i) / 3.; vec2 q = .5 + dir * (1. - zoom * t);
        c.r += texture2D(s, q + dir * ca).r; c.g += texture2D(s, q).g; c.b += texture2D(s, q - dir * ca).b;
      }
      c /= 4.;
    } else c = texture2D(s, uv).rgb;
    vec3 bl = vec3(0.);                                          // bloom
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 1.5708 + .6; vec2 o = vec2(cos(a), sin(a));
      bl += texture2D(b, uv + o * px).rgb + texture2D(b, uv - o.yx * px * 2.4).rgb;
    }
    bl /= 8.;
    c += max(bl - .3, 0.) * bloom + w * .2;
    if (rays > 0.) {                                             // tia sáng toả từ tâm
      vec3 ry = vec3(0.); vec2 q = uv, dq = (vec2(.5,.55) - uv) / 14.;
      for (int i = 0; i < 12; i++) { q += dq; ry += max(texture2D(b, q).rgb - .45, 0.) * (1. - float(i) / 12.); }
      c += ry * .16 * rays;
    }
    if (flare > 0.) {                                            // vệt loé ngang kiểu điện ảnh
      vec3 fl = vec3(0.);
      for (int i = 1; i <= 6; i++) { float o = float(i) * px.x * 5.; fl += (max(texture2D(b, uv + vec2(o, 0.)).rgb - .6, 0.) + max(texture2D(b, uv - vec2(o, 0.)).rgb - .6, 0.)) / float(i); }
      c += fl * vec3(.35,.55,1.) * .45 * flare;
    }
    c += (fract(sin(dot(v + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .06 * grain;
    float l = dot(c, vec3(.3,.59,.11));
    c = mix(c, vec3(step(l, .35)), impact);                     // khung hình va chạm đen trắng
    c *= 1. - .55 * smoothstep(.45, 1.05, length(v - .5) * 1.35);
    gl_FragColor = vec4(mix(c, vec3(1.), flash), 1.);
  }`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  for (const n of ["s", "b", "shake", "asp", "px", "ca", "zoom", "ring", "ringA", "impact", "flash", "bloom", "rays", "flare", "grain", "time"]) U[n] = gl.getUniformLocation(prog, n);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  tex = [0, 1].map((i) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    return t;
  });
  gl.uniform1i(U.s, 0); gl.uniform1i(U.b, 1);
}
if (gl) { try { initGL(); } catch (e) { console.warn(e); gl = null; } }
if (!gl) {                                  // máy không có WebGL: hiện thẳng cảnh 2D
  flat = document.createElement("canvas"); flat.id = "out"; out.replaceWith(flat); flat.getContext("2d");
}
addEventListener("resize", resize); resize();

const post = { ca: 0, zoom: 0, ring: 0, ringA: 0, impact: 0, flash: 0, shake: 0 };
let soft = cfg.soft;
function present() {
  const amp = soft ? 0 : post.shake, flashV = soft ? post.flash * .25 : post.flash, imp = soft ? 0 : post.impact;
  if (!gl) {
    const f = flat || out; f.width = scene.width; f.height = scene.height;
    const c = f.getContext("2d"); c.drawImage(scene, rnd(amp, -amp) * 300, rnd(amp, -amp) * 300);
    c.globalAlpha = flashV; c.fillStyle = "#fff"; c.fillRect(0, 0, f.width, f.height); c.globalAlpha = 1; return;
  }
  if (Q.bloom) sg.drawImage(scene, 0, 0, small.width, small.height);
  (Q.bloom ? [scene, small] : [scene]).forEach((src, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); });
  const m = Math.min(W, H);
  gl.uniform2f(U.shake, rnd(amp, -amp), rnd(amp, -amp));
  gl.uniform2f(U.asp, W / m, H / m); gl.uniform2f(U.px, 9 / W, 9 / H);
  gl.uniform1f(U.ca, soft || !Q.blur ? 0 : post.ca); gl.uniform1f(U.zoom, soft || !Q.blur ? 0 : post.zoom);
  gl.uniform1f(U.ring, post.ring); gl.uniform1f(U.ringA, soft ? 0 : post.ringA);
  gl.uniform1f(U.impact, imp); gl.uniform1f(U.flash, flashV);
  gl.uniform1f(U.bloom, Q.bloom); gl.uniform1f(U.rays, Q.rays || 0); gl.uniform1f(U.flare, Q.flare || 0); gl.uniform1f(U.grain, Q.grain || 0); gl.uniform1f(U.time, clock % 10);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/* ═════════ âm thanh tự tổng hợp ═════════ */
let ac = null, master = null, muted = cfg.muted, noiseBuf = null;
function audio() {
  if (muted) return null;
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
    ac = new A(); master = ac.createDynamicsCompressor(); master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === "suspended") ac.resume();
  return ac;
}
function env(node, vol, dur, attack = .01) {
  const gn = ac.createGain(), t = ac.currentTime;
  gn.gain.setValueAtTime(.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + attack); gn.gain.exponentialRampToValueAtTime(.0001, t + dur);
  node.connect(gn); gn.connect(master);
}
function tone(f0, f1, dur, vol = .2, type = "sine", attack) {
  if (!audio()) return;
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, ac.currentTime); o.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur);
  env(o, vol, dur, attack); o.start(); o.stop(ac.currentTime + dur);
}
function noise(f0, f1, dur, vol = .2, attack, type = "bandpass") {
  if (!audio()) return;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noiseBuf; s.loop = true; f.type = type;
  f.frequency.setValueAtTime(f0, ac.currentTime); f.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur);
  s.connect(f); env(f, vol, dur, attack); s.start(); s.stop(ac.currentTime + dur);
}
const boom = (v = 1) => { tone(150, 28, 1.1, .7 * v); noise(2400, 80, .7, .5 * v, .005, "lowpass"); };
const shatterSfx = () => { noise(7000, 2500, .5, .35, .003, "highpass"); for (let i = 0; i < 6; i++) tone(rnd(5200, 1800), rnd(2000, 900), rnd(.5, .15), .05, "triangle"); };
const chime = (rank) => [0, 4, 7, 12, 16, 19, 24].slice(0, 3 + Math.ceil(rank / 2) + 1).forEach((n, i) => setTimeout(() => { const f = 440 * Math.pow(2, n / 12); tone(f, f, 1.6, .14, "triangle"); tone(f * 2, f * 2, 1.2, .05); }, i * 75));

/* ═════════ hình vẽ cơ bản ═════════ */
const sprites = {};
function glow(x, y, r, color, a = 1) {
  let s = sprites[color];
  if (!s) {
    s = sprites[color] = document.createElement("canvas"); s.width = s.height = 64;
    const c = s.getContext("2d"), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "#fff"); gr.addColorStop(.18, color); gr.addColorStop(.5, color + "55"); gr.addColorStop(1, color + "00");
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  }
  g.globalAlpha = clamp(a); g.drawImage(s, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}
function circle(c, r, rot, color, a, prog = 1) {          // vòng ma pháp, prog = vẽ dần
  c.save(); c.strokeStyle = color; c.fillStyle = color; c.globalAlpha = a; c.lineWidth = Math.max(1.2, r * .008); c.lineJoin = "round";
  for (const [k, d] of [[1, 1], [.93, -1], [.7, 1], [.36, -1]]) { c.beginPath(); c.arc(0, 0, r * k, rot * d, rot * d + TAU * prog); c.stroke(); }
  for (const [n, k, d, step] of [[3, .93, 1, 1], [3, .93, -1, 1], [8, .7, -.6, 3]]) {
    c.beginPath();
    for (let i = 0; i <= n * prog; i++) { const t = rot * d + i * step * TAU / n + (d === -1 ? Math.PI / 3 : 0); c[i ? "lineTo" : "moveTo"](Math.cos(t) * r * k, Math.sin(t) * r * k); }
    c.stroke();
  }
  for (let i = 0; i < 36 * prog; i++) {                      // chữ rune
    c.save(); c.rotate(-rot + i * TAU / 36); c.translate(r * .815, 0); const u = r * .045, q = (i * 7) % 5;
    c.beginPath(); c.moveTo(-u, -u * .5); c.lineTo(u, q % 2 ? u * .5 : -u * .5); c.moveTo(q > 2 ? -u : u * .2, u * .6); c.lineTo(0, -u * .6); if (q === 4) c.arc(0, 0, u * .5, 0, Math.PI); c.stroke(); c.restore();
  }
  c.restore();
}
const circleCache = {};
function ring(r, rot, color, a, prog = 1) {
  if (prog < 1) return circle(g, r, rot, color, a, prog);
  let s = circleCache[color];
  if (!s) { s = circleCache[color] = document.createElement("canvas"); s.width = s.height = 512; const c = s.getContext("2d"); c.translate(256, 256); circle(c, 250, 0, color, 1); }
  const d = r * 1.024, old = g.globalAlpha;
  g.save(); g.rotate(rot); g.globalAlpha = a; g.drawImage(s, -d, -d, d * 2, d * 2); g.restore(); g.globalAlpha = old;
}
function ground(y, r, rot, color, a, prog) {             // vòng nằm nghiêng dưới đất (giả 3D)
  g.save(); g.translate(W / 2, y); g.scale(1, .3); ring(r, rot, color, a, prog); g.restore();
}
function bolt(x0, y0, x1, y1, color, width) {
  let pts = [[x0, y0], [x1, y1]], d = Math.hypot(x1 - x0, y1 - y0) * .22;
  for (let k = 0; k < 5; k++, d *= .55) { const n = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; n.push([(a[0] + b[0]) / 2 + rnd(d, -d), (a[1] + b[1]) / 2 + rnd(d, -d)], b); } pts = n; }
  for (const [w, col] of [[width * 4, color + "55"], [width, "#ffffff"]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0], p[1])); g.stroke(); }
}
function speedLines(cx, cy, amount, color, inner) {
  const R = Math.hypot(W, H);
  g.fillStyle = color;
  for (let i = 0; i < num(55) * amount; i++) {
    const a = rnd(TAU), r = inner * rnd(1.5, 1), w = rnd(.012, .002);
    g.globalAlpha = rnd(.8, .2); g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R); g.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R); g.fill();
  }
  g.globalAlpha = 1;
}

/* ═════════ hiệu ứng động: hạt, vòng nổ, mảnh vỡ, vết nứt ═════════ */
let sparks = [], rings = [], shards = [], cracks = [];
function burst(x, y, n, color, speed, grav = 120) {
  for (let i = 0; i < num(n * .5) && sparks.length < num(320); i++) {
    const a = rnd(TAU), v = rnd(speed, speed * .08);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1.6, .4), w: rnd(3.4, 1), grav, color: color || RAINBOW[i % 6] });
  }
}
const ringFx = (x, y, color, size = 1, flatY = 1) => rings.push({ x, y, color, size, flatY, t: 0 });
function addCracks(x, y, n) {
  for (let i = 0; i < n; i++) {
    let a = i * TAU / n + rnd(.5, -.5), px = x, py = y; const pts = [[x, y]];
    for (let k = 0; k < 7; k++) { a += rnd(.7, -.7); const l = rnd(W * .14, 18); px += Math.cos(a) * l; py += Math.sin(a) * l; pts.push([px, py]); }
    cracks.push({ pts, t: 0 });
  }
}
function shatter(x, y, color) {
  cracks = [];
  const n = Math.min(18, Math.max(6, num(12))), radii = [0, 60, 150, 280, Math.hypot(W, H)];
  const at = (i, j) => { const a = (i % n) * TAU / n + (hash(j * 31 + (i % n)) - .5) * .25, r = radii[j] * (j && j < 4 ? .8 + hash((i % n) * 7 + j) * .45 : 1); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const pts = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const cx = pts.reduce((s, p) => s + p[0], 0) / 4, cy = pts.reduce((s, p) => s + p[1], 0) / 4, a = Math.atan2(cy - y, cx - x), v = rnd(900, 250);
    shards.push({ pts: pts.map((p) => [p[0] - cx, p[1] - cy]), x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: 0, vr: rnd(7, -7), life: rnd(1.4, .7), color });
  }
}
function drawDebris(dt) {
  for (const c of cracks) {
    c.t += dt; const n = Math.min(c.pts.length, 1 + Math.floor(c.t * 45));
    for (const [w, col] of [[7, "rgba(150,200,255,.28)"], [1.8, "#fff"]]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (let i = 0; i < n; i++) g[i ? "lineTo" : "moveTo"](...c.pts[i]); g.stroke(); }
  }
  for (let i = shards.length - 1; i >= 0; i--) {
    const s = shards[i]; s.life -= dt; if (s.life <= 0) { shards.splice(i, 1); continue; }
    s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 500 * dt; s.rot += s.vr * dt;
    g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.scale(Math.cos(s.rot * 1.7), 1); g.globalAlpha = clamp(s.life);
    g.beginPath(); s.pts.forEach((p, k) => g[k ? "lineTo" : "moveTo"](...p)); g.closePath();
    g.fillStyle = s.color + "30"; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 1.4; g.stroke(); g.restore();
  }
  g.lineCap = "round";
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]; p.life -= dt; if (p.life <= 0) { sparks.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(.12, dt); p.vy = p.vy * Math.pow(.12, dt) + p.grav * dt;
    g.globalAlpha = clamp(p.life); g.strokeStyle = p.color; g.lineWidth = p.w;
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .045, p.y - p.vy * .045 - 1); g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t += dt * 1.5; if (r.t >= 1) { rings.splice(i, 1); continue; }
    g.strokeStyle = r.color; g.globalAlpha = 1 - r.t; g.lineWidth = 26 * (1 - r.t) * r.size;
    g.beginPath(); g.ellipse(r.x, r.y, ease(r.t) * W * .9 * r.size, ease(r.t) * W * .9 * r.size * r.flatY, 0, 0, TAU); g.stroke(); g.globalAlpha = 1;
  }
}

/* ═════════ cảnh ═════════ */
function layer(paint) { const c = document.createElement("canvas"); c.width = scene.width; c.height = scene.height; const x = c.getContext("2d"); x.setTransform(K, 0, 0, K, 0, 0); paint(x); return c; }
function makeBackdrop() {
  backdrop = layer((x) => {
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#02010a"); gr.addColorStop(.62, "#160d45"); gr.addColorStop(1, "#05030f");
    x.fillStyle = gr; x.fillRect(0, 0, W, H); x.globalCompositeOperation = "lighter";
    for (let i = 0; i < 4; i++) { const cx = W * hash(i + 9), cy = H * (.18 + .15 * i), n = x.createRadialGradient(cx, cy, 0, cx, cy, W * .55); n.addColorStop(0, ["#4a1fb8", "#1255b8", "#a01f7c", "#163c9c"][i] + "55"); n.addColorStop(1, "#00000000"); x.fillStyle = n; x.fillRect(0, 0, W, H); }
    x.fillStyle = "#bcd4ff";
    for (let i = 0; i < num(160); i++) { x.globalAlpha = .25 + hash(i + 7) * .6; x.fillRect(hash(i) * W, hash(i + 400) * H * .75, 1 + hash(i + 800) * 1.4, 1 + hash(i + 800) * 1.4); }
  });
  hills = layer((x) => {
    for (const [base, col, amp] of [[.8, "#0d0826", 46], [.86, "#050312", 26]]) {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, H);
      for (let px = 0, i = 0; px <= W + 30; px += 30, i++) x.lineTo(px, H * base - Math.abs(Math.sin(i * 1.7 + amp)) * amp - hash(i + amp) * 18);
      x.lineTo(W, H); x.fill();
    }
  });
}
const tints = {};
function sky(t, tint, amount) {
  if (!backdrop) makeBackdrop();
  g.drawImage(backdrop, 0, 0, W, H);
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < num(22); i++) glow(hash(i) * W, hash(i + 400) * H * .75, 3 + hash(i + 800) * 4, "#bcd4ff", Math.abs(Math.sin(t * (.4 + hash(i)) + i)));
  if (amount) {
    let s = tints[tint];
    if (!s) { s = tints[tint] = document.createElement("canvas"); s.width = s.height = 128; const x = s.getContext("2d"), a = x.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, tint + "99"); a.addColorStop(1, tint + "00"); x.fillStyle = a; x.fillRect(0, 0, 128, 128); }
    const R = Math.max(W, H) * .75; g.globalAlpha = amount; g.drawImage(s, W / 2 - R, H * .45 - R, R * 2, R * 2); g.globalAlpha = 1;
  }
  g.globalCompositeOperation = "source-over";
  g.drawImage(hills, 0, 0, W, H);
}
function pillar(cx, bottom, width, color, t, a) {
  const gr = g.createLinearGradient(cx - width, 0, cx + width, 0);
  gr.addColorStop(0, color + "00"); gr.addColorStop(.32, color + "99"); gr.addColorStop(.5, "#ffffff"); gr.addColorStop(.68, color + "99"); gr.addColorStop(1, color + "00");
  g.globalAlpha = a; g.fillStyle = gr; g.fillRect(cx - width, 0, width * 2, bottom);
  g.strokeStyle = "#fff"; g.lineWidth = 2;
  for (let i = 0; i < num(26); i++) { const x = cx + (hash(i) - .5) * width * 1.6, y = bottom - ((t * (600 + hash(i + 3) * 900) + i * 173) % (bottom + 200)); g.globalAlpha = a * .7; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 40 - hash(i + 7) * 90); g.stroke(); }
  g.globalAlpha = 1;
  glow(cx, bottom, width * 3, color, a);
}
function serpent(t, k, color, rainbow) {                  // thần long ánh sáng xoắn quanh cột
  const cx = W / 2, bottom = H * .8, amp = Math.min(W * .4, 190);
  const at = (p) => { const a = p * 11 + t * 1.5; return [cx + Math.sin(a) * amp * (.45 + .55 * Math.sin(clamp(p) * Math.PI)), bottom - p * H * .72 + Math.cos(a) * 30]; };
  const head = k * 1.02;
  for (let i = 40; i >= 1; i--) { const p = head - i * .0105; if (p < 0) continue; const [x, y] = at(p), col = rainbow ? RAINBOW[(i >> 2) % 6] : color, s = 1 - i / 47; glow(x, y, 24 * s + 5, col, .5); if (i % 5 === 0) { glow(x - 18 * s, y - 14 * s, 9, col, s); glow(x + 18 * s, y - 14 * s, 9, col, s); } }
  if (head <= 0) return;
  const [x, y] = at(head), [px, py] = at(head - .012);
  g.save(); g.translate(x, y); g.rotate(Math.atan2(y - py, x - px)); g.fillStyle = "#fff"; g.strokeStyle = color; g.lineWidth = 3.5; g.lineCap = "round";
  g.beginPath(); g.moveTo(44, 0); g.lineTo(16, -9); g.lineTo(6, -22); g.lineTo(-8, -11); g.lineTo(-24, -15); g.lineTo(-16, 0); g.lineTo(-24, 15); g.lineTo(-8, 11); g.lineTo(6, 22); g.lineTo(16, 9); g.closePath(); g.fill(); g.stroke();
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-4, s * 13); g.quadraticCurveTo(-28, s * 40, -58, s * 36); g.moveTo(30, s * 7); g.bezierCurveTo(46, s * 40, 4, s * (46 + Math.sin(t * 9) * 12), -36, s * 66); g.stroke(); g.fillStyle = color; g.beginPath(); g.ellipse(12, s * 7, 6, 2.6, s * .35, 0, TAU); g.fill(); }
  g.restore(); glow(x, y, 52, color, .35);
}
function cutIn(t, p, color) {                             // dải cut-in đôi mắt kiểu anime
  const inK = ease(p / .16), outK = easeIn((p - .84) / .16), h = Math.min(H * .25, 190) * inK * (1 - outK), cy = H * .46;
  if (h < 2) return;
  g.save();
  g.beginPath(); g.moveTo(0, cy - h / 2 + 26); g.lineTo(W, cy - h / 2 - 26); g.lineTo(W, cy + h / 2 - 26); g.lineTo(0, cy + h / 2 + 26); g.closePath();
  g.fillStyle = "#06030f"; g.fill(); g.strokeStyle = color; g.lineWidth = 10; g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = 3; g.stroke(); g.clip();
  for (let i = 0; i < num(46); i++) { const y = cy - h * .7 + hash(i) * h * 1.4, len = 60 + hash(i + 1) * 220, x = W - ((t * (1400 + hash(i + 2) * 1600) + i * 211) % (W + len * 2)) + len; g.strokeStyle = i % 3 ? color : "#fff"; g.lineWidth = 1 + hash(i + 3) * 3; g.globalAlpha = .65; g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y - len * .05); g.stroke(); }
  g.globalAlpha = 1;
  const open = ease((p - .28) / .12), s = Math.min(W / 390, 1.35), drift = (p - .5) * 30;
  for (const side of [-1, 1]) {
    g.save(); g.translate(W / 2 + side * 82 * s + drift, cy); g.rotate(-.065); g.scale(side * s, s);
    const eye = () => { g.beginPath(); g.moveTo(-52, 6); g.quadraticCurveTo(-14, -30 * open - 1, 56, -18 * open - 2); g.quadraticCurveTo(26, 24 * open + 1, -30, 16 * open + 3); g.closePath(); };
    eye(); g.fillStyle = "#efeaff"; g.fill();
    g.save(); eye(); g.clip();
    const ir = g.createRadialGradient(0, 0, 2, 0, 0, 25); ir.addColorStop(0, "#fff"); ir.addColorStop(.35, color); ir.addColorStop(1, "#10052a");
    g.fillStyle = ir; g.beginPath(); g.arc(0, -3, 25, 0, TAU); g.fill();
    g.fillStyle = "#04010c"; g.beginPath(); g.ellipse(0, -3, 4, 13, 0, 0, TAU); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(9, -11, 6, 0, TAU); g.arc(-9, 6, 2.5, 0, TAU); g.fill(); g.restore();
    g.strokeStyle = "#000"; g.lineCap = "round"; g.lineWidth = 9; g.beginPath(); g.moveTo(-56, 7); g.quadraticCurveTo(-14, -32 * open - 1, 60, -20 * open - 2); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(40, -20 * open); g.lineTo(68, -30 * open - 4); g.moveTo(-40, -36 - 8 * open); g.quadraticCurveTo(0, -56, 62, -48 - 6 * open); g.stroke();
    g.restore();
    if (open > .5) { g.globalCompositeOperation = "lighter"; const ex = W / 2 + side * 82 * s + drift, ey = cy - 3; glow(ex, ey, 46 * s, color, .75); g.fillStyle = "#fff"; g.globalAlpha = .8 * (1 - clamp((p - .42) / .4)); g.fillRect(ex - 120, ey - 1, 240, 2); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
  }
  g.restore();
}

/* vòng quỹ đạo + bụi sao cầu vồng (cấp 9, 10) */
function orbit(cx, cy, R, t, color) {
  if (!Q.orbit) return;
  for (let k = 0; k < Q.orbit + 1; k++) {
    const tiltA = k * 1.1 + t * .25, rx = R * (1 + k * .14);
    g.save(); g.translate(cx, cy); g.rotate(tiltA); g.strokeStyle = color; g.globalAlpha = .4; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, 0, rx, rx * .28, 0, 0, TAU); g.stroke(); g.globalAlpha = 1;
    for (let i = 0; i < 14 * Q.orbit; i++) { const a = t * (1.2 + k * .4) + i * .11; glow(Math.cos(a) * rx, Math.sin(a) * rx * .28, 3 + i * .5, Q.orbit > 1 ? RAINBOW[(k + i / 5 | 0) % 6] : color, i / (14 * Q.orbit)); }
    g.restore();
  }
}
let ghost = null;                                         // lưu ảnh mờ (cấp 10)
function afterimage() {
  if (!Q.trail || soft || state !== "summon" || S.black) { ghost = null; return; }
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (ghost && ghost.width === scene.width && ghost.height === scene.height) { g.globalCompositeOperation = "lighter"; g.globalAlpha = .22; g.drawImage(ghost, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
  else { ghost = document.createElement("canvas"); ghost.width = scene.width; ghost.height = scene.height; }
  const x = ghost.getContext("2d"); x.clearRect(0, 0, ghost.width, ghost.height); x.drawImage(scene, 0, 0);
  g.setTransform(K, 0, 0, K, 0, 0);
}

/* ═════════ kịch bản triệu hồi ═════════ */
let S = null;               // {T, rank, shown, color, events, phases, hit}
let state = "idle", clock = 0, hold = 0, rank = 0;
const color = () => (S ? (S.shown === 6 ? RAINBOW[Math.floor(clock * 9) % 6] : TIERS[S.shown].c) : "#8f7bff");
function slam(text, sub, c) {
  const el = $("slam"); el.style.setProperty("--c", c); el.replaceChildren();
  const b = document.createElement("b"); b.textContent = text; el.append(b);
  if (sub) { const i = document.createElement("i"); i.textContent = sub; el.append(i); }
}
function impact(power, c) {                               // khựng hình + chớp + rung + sóng
  post.impact = 1; hold = .09 + power * .03; post.shake = .012 + power * .012; post.ca = .03 + power * .012; post.ring = 0; post.ringA = 1; post.flash = .35;
  ringFx(W / 2, H * .45, c, .6 + power * .3); burst(W / 2, H * .45, 60 + power * 45, c, 700 + power * 250);
  boom(.5 + power * .25); if (navigator.vibrate) navigator.vibrate(30 + power * 30);
}
function build(target) {
  const ev = [], at = (t, fn) => ev.push({ t, fn });
  let t = 0;
  const P = { meteor: 0, land: 0, eyes: -9, serpent: -9, charge: 0, boomAt: 0 };
  if (target === 6) {                                     // màn mở riêng của Primordial
    at(0, () => { S.black = true; slam("Hư vô", "trước khi trời đất phân chia", "#8a5cff"); tone(60, 45, 2, .4); });
    at(1.1, () => { addCracks(W / 2, H * .45, 5); shatterSfx(); });
    at(1.7, () => { addCracks(W / 2, H * .45, 9); shatterSfx(); post.shake = .02; });
    at(2.4, () => { S.black = false; shatter(W / 2, H * .45, "#ff7be5"); impact(3, "#ffffff"); shatterSfx(); });
    t = 3;
  }
  at(t, () => { noise(200, 1800, 1.3, .2, .9); tone(70, 260, 1.4, .18, "sawtooth", .8); });
  P.meteor = t + 1.1; P.land = P.meteor + 1;
  at(P.meteor, () => { noise(5000, 300, 1, .35, .7); tone(1500, 180, 1, .09, "triangle", .6); });
  at(P.land, () => { impact(1, TIERS[0].c); ringFx(W / 2, H * .8, "#fff", 1, .3); });
  t = P.land + .8;
  for (let r = 1; r <= target; r++) {                     // nâng bậc từng nấc: nứt trời → vỡ
    const last = r === target;
    at(t, () => { addCracks(W / 2, H * .45, 3 + r); shatterSfx(); post.shake = .006 + r * .002; tone(200 + r * 90, 500 + r * 160, .45, .12, "sawtooth", .3); });
    at(t + .42, () => { S.shown = r; shatter(W / 2, H * .45, TIERS[r].c); impact(1 + r * .28, TIERS[r].c); shatterSfx(); slam(TIERS[r].name, last ? "THỨC TỈNH" : "NÂNG BẬC", TIERS[r].c); });
    t += r >= 4 ? 1.15 : .9;
  }
  if (target >= 3) { P.eyes = t; at(t, () => { noise(300, 6000, .5, .3, .35); }); at(t + .5, () => { boom(.5); tone(1800, 2400, .7, .07, "triangle"); post.ca = .03; }); t += 1.8; }
  if (target >= 5) { P.serpent = t; at(t, () => { tone(90, 340, 1.9, .28, "sawtooth", .7); tone(93, 352, 1.9, .2, "square", .7); noise(150, 900, 1.9, .3, .9); }); t += 2; }
  P.charge = t; at(t, () => { slam("", "", "#fff"); tone(120, 1600, 1.1, .2, "sawtooth", .9); noise(400, 8000, 1.1, .25, 1); });
  P.boomAt = t + 1.35;
  at(P.boomAt, () => reveal());
  return { T: 0, i: 0, rank: target, shown: 0, black: false, events: ev.sort((a, b) => a.t - b.t), P };
}
function reveal() {
  const r = S.rank, info = TIERS[r];
  S.shown = r; S.done = true; S.black = false; state = "result";
  cracks = []; sparks = []; post.flash = 1; post.ring = 0; post.ringA = 1; post.shake = .02; post.ca = .06;
  const c = r === 6 ? null : info.c;
  burst(W / 2, H * .45, 260 + r * 60, c, 1500, 260); ringFx(W / 2, H * .45, info.c, 1.4); ringFx(W / 2, H * .45, "#fff", .8);
  shatter(W / 2, H * .45, info.c); boom(1.2); chime(r);
  if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
  document.body.classList.remove("cine"); $("skip").classList.add("hide"); $("top").classList.remove("hide");
  $("slam").replaceChildren();
  const res = $("result"); res.classList.remove("hide"); res.style.setProperty("--c", info.c);
  $("rank").textContent = info.name; $("theme").textContent = result.theme; $("rate").textContent = "UCI-01 · TỈ LỆ " + info.pct;
  $("stars").replaceChildren(...Array.from({ length: r + 1 }, (_, i) => { const s = document.createElement("span"); s.textContent = "★"; s.style.animationDelay = .55 + i * .12 + "s"; return s; }));
  const card = $("card"); card.style.animation = "none"; void card.offsetWidth; card.style.animation = "";
  const sc = $("sigil").getContext("2d"); sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, 400, 400); sc.translate(200, 200); circle(sc, 190, 0, info.c, .55);
}
async function start() {
  if (!me || !me.isAdmin || rolling || state === "summon") return;   // demo: chỉ admin quay
  audio();                                                  // phải gọi ngay trong lần chạm (iOS)
  const v = $("pick").value;
  let target = Number(v), theme;
  if (v === "odds") {                                       // máy chủ quay đúng tỉ lệ
    rolling = true; say("Đang mở cổng…");
    const r = await request("roll");
    rolling = false;
    if (!r.ok || !r.result) return say(r.err || "Chưa quay được, hãy thử lại.");
    target = TIERS.findIndex((t) => t.id === r.result.tier); theme = r.result.theme; say("CHẠM ĐỂ TRIỆU HỒI");
  } else theme = THEMES[target][Math.floor(Math.random() * THEMES[target].length)];
  result = { theme };
  sparks = []; rings = []; shards = []; cracks = []; hold = 0;
  S = build(target); state = "summon";
  $("gate").classList.add("hide"); $("result").classList.add("hide"); $("top").classList.add("hide"); $("skip").classList.remove("hide"); $("slam").replaceChildren();
  document.body.classList.add("cine"); $("panel").classList.add("hide");
}

/* ═════════ vẽ từng khung ═════════ */
function drawIdle(t) {
  sky(t, "#7a4dff", .22);
  g.globalCompositeOperation = "lighter";
  const gy = H * .76, R = Math.min(W * .47, 280), y = H * .47 + Math.sin(t * 1.4) * 10, c = "#8f7bff";
  ground(gy, R, t * .25, c, .8, 1);
  pillar(W / 2, gy, 26, c, t * .35, .22);
  g.save(); g.translate(W / 2, y); ring(R * .62, -t * .2, "#6fd8ff", .35); g.restore();
  glow(W / 2, y, R * .8, c, .55 + .15 * Math.sin(t * 2));
  const s = R * .26, spin = Math.sin(t * .9);             // pha lê xoay
  for (const [dx, col, a] of [[-1, "#5a46d8", .95], [1, "#a895ff", .95]]) { g.globalCompositeOperation = "source-over"; g.fillStyle = col; g.globalAlpha = a; g.beginPath(); g.moveTo(W / 2, y - s * 1.6); g.lineTo(W / 2 + dx * s * (.75 + dx * spin * .2), y); g.lineTo(W / 2, y + s * 1.6); g.lineTo(W / 2 + spin * s * .3, y); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 1.2; g.stroke(); }
  g.globalAlpha = 1; g.globalCompositeOperation = "lighter";
  glow(W / 2, y, s * 1.3, "#d5c8ff", .6);
  for (let i = 0; i < num(14); i++) { const a = t * (.5 + hash(i) * .6) + i * 2.4, rr = R * (.45 + hash(i + 2) * .5); glow(W / 2 + Math.cos(a) * rr, y + Math.sin(a) * rr * .35 + (hash(i + 5) - .5) * 80, 4 + hash(i + 9) * 7, i % 2 ? "#6fd8ff" : "#ff9ae6", .9); }
  orbit(W / 2, y, R * .8, t * .6, c);
  for (let i = 0; i < num(40); i++) glow(W / 2 + (hash(i + 20) - .5) * R * 2, gy - ((t * (20 + hash(i) * 50) + hash(i + 1) * H) % (H * .5)), 2 + hash(i + 2) * 4, "#b7a4ff", .7);
  g.globalCompositeOperation = "source-over";
}
function drawSummon() {
  const T = S.T, P = S.P, c = color(), gy = H * .8, cy = H * .45, cx = W / 2, R = Math.min(W * .48, 300);
  const intro = S.rank === 6 ? 3 : 0, landed = T >= P.land, charging = T >= P.charge;
  if (S.black) { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; glow(cx, cy, 8 + T * 14, "#b48cff", 1); g.globalCompositeOperation = "source-over"; return; }
  sky(T, c, landed ? .3 + S.shown * .07 : .12);
  g.save();
  const zoom = 1 + .1 * ease((T - intro) / 2.2) + (charging ? .3 * easeIn((T - P.charge) / 1.3) : 0);   // máy quay tiến vào
  g.translate(cx, cy); g.scale(zoom, zoom); g.translate(-cx, -cy);
  g.globalCompositeOperation = "lighter";
  const draw = ease((T - intro) / 1.1);
  ground(gy, R, T * (.5 + S.shown * .25), c, 1, draw);
  ground(gy - 8, R * .6, -T * (1 + S.shown * .3), "#ffffff", .5, draw);
  if (!landed) for (let i = 0; i < num(50); i++) { const p = 1 - ((T * .9 + hash(i)) % 1), a = i * 2.4; glow(cx + Math.cos(a) * p * R * 1.3, gy + Math.sin(a) * p * R * .4 - (1 - p) * 90, 3 + (1 - p) * 7, "#bcaaff", draw); }
  if (T >= P.meteor && !landed) {                           // sao băng
    const k = easeIn((T - P.meteor) / (P.land - P.meteor)), x0 = W * 1.05, y0 = -H * .05, x = x0 + (cx - x0) * k, y = y0 + (gy - y0) * k;
    for (let i = 24; i >= 0; i--) { const q = clamp(k - i * .018), jx = x0 + (cx - x0) * q, jy = y0 + (gy - y0) * q; glow(jx + rnd(5, -5), jy + rnd(5, -5), 46 * (1 - i / 28), i < 4 ? "#ffffff" : "#8fc4ff", 1 - i / 26); }
    glow(x, y, 110, "#dff0ff", 1);
    g.fillStyle = "#fff"; g.fillRect(x - 130, y - 1.5, 260, 3); g.fillRect(x - 1.5, y - 60, 3, 120);
  }
  if (landed) {
    const grow = ease((T - P.land) / .4), w = (18 + S.shown * 3) * grow * (1 + (charging ? (T - P.charge) * .7 : 0)), dragon = P.serpent > 0 && T >= P.serpent;
    pillar(cx, gy, w, c, T, dragon ? .4 : .8);
    if (S.shown === 6) RAINBOW.forEach((col, i) => pillar(cx + Math.sin(T * 2 + i) * W * .34, gy, 6, col, T + i, .35));
    g.lineCap = "round";
    if (S.shown >= 2) for (let i = 0; i < S.shown; i++) if (Math.random() < .3 * Math.min(1.6, Q.fx)) bolt(cx + rnd(30, -30), cy + rnd(120, -160), cx + rnd(W * .55, -W * .55), rnd(gy, H * .1), c, 1.6);
    for (let k = 0; k < Math.min(S.shown, 4); k++) { g.save(); g.translate(cx, cy + 40 - k * 78); g.scale(1, .24); ring(R * (.5 + k * .08) * grow, T * (k % 2 ? -1.4 : 1.4), c, .4); g.restore(); }
  }
  if (T >= P.serpent && P.serpent > 0) serpent(T, clamp((T - P.serpent) / 1.9) + (charging ? (T - P.charge) * .4 : 0), c, S.shown === 6);
  if (charging) {
    const k = (T - P.charge) / 1.35;
    for (let i = 0; i < num(60); i++) { const p = 1 - ((T * (1.2 + k * 2) + hash(i)) % 1), a = i * 2.4 + p * 3; glow(cx + Math.cos(a) * p * R * 2.4, cy + Math.sin(a) * p * R * 2.4, 2 + (1 - p) * 7, c, .8); }
    glow(cx, cy, 20 + easeIn(k) * 130, c, .85);
  }
  if (landed) orbit(cx, cy, R * .85, T, c);
  g.restore();
  g.globalCompositeOperation = "source-over";
  if (charging) speedLines(cx, cy, clamp((T - P.charge) * 1.4), "#ffffff", Math.max(60, R * (1.3 - (T - P.charge))));
  if (T > P.boomAt - .2) { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; glow(cx, cy, 16, c, 1); g.fillStyle = "#fff"; g.fillRect(0, cy - 1, W, 2); g.globalCompositeOperation = "source-over"; }   // lặng 1 nhịp
  const ep = (T - P.eyes) / 1.75;
  if (ep > 0 && ep < 1) cutIn(T, ep, c);
}
function drawResult(t) {
  const c = color(), cx = W / 2, cy = H * .47;
  sky(t, c, .55);
  g.globalCompositeOperation = "lighter";
  g.save(); g.translate(cx, cy); g.rotate(t * .12);
  const R = Math.hypot(W, H), n = 14 + S.rank;
  for (let i = 0; i < n; i++) { g.rotate(TAU / n); g.fillStyle = S.rank === 6 ? RAINBOW[i % 6] : c; g.globalAlpha = .1 + .05 * Math.sin(t * 2 + i); g.beginPath(); g.moveTo(0, 0); g.lineTo(R, -R * .05); g.lineTo(R, R * .05); g.fill(); }
  g.restore(); g.globalAlpha = 1;
  g.save(); g.translate(cx, cy); ring(Math.min(W * .6, 340), t * .18, c, .4); g.restore();
  glow(cx, cy, Math.min(W * .7, 380), c, .5);
  for (let i = 0; i < num(20 + S.rank * 12); i++) { const y = H - ((t * (30 + hash(i) * 90) + hash(i + 1) * H) % H); glow(hash(i + 2) * W + Math.sin(t + i) * 20, y, 2 + hash(i + 3) * (4 + S.rank), S.rank === 6 ? RAINBOW[i % 6] : c, .9); }
  orbit(cx, cy, Math.min(W * .62, 340), t, c);
  if (S.rank >= 5) serpent(t, .15 + ((t * .2) % 1.25), c, S.rank === 6);
  g.globalCompositeOperation = "source-over";
}
let prev = performance.now();
function frame(now) {
  if (Q.fps && now - prev < 1000 / Q.fps - 3) return requestAnimationFrame(frame);
  if (cfg.auto && !document.hidden && now - prev < 250) {
    slowTime = now - prev > (Q.fps ? 45 : 26) ? slowTime + 1 : Math.max(0, slowTime - 1);
    if (slowTime > 30 && cfg.level > 1) { setLevel(cfg.level - 1); slowTime = 0; }
  }
  const dt = Math.min(.05, (now - prev) / 1000); prev = now; clock += dt;
  let step = dt;
  if (hold > 0) { hold -= dt; step = dt * .06; if (hold <= .05) post.impact = 0; } else post.impact = 0;
  if (state === "summon") {
    S.T += step;
    while (state === "summon" && S.i < S.events.length && S.events[S.i].t <= S.T) S.events[S.i++].fn();
  }
  g.setTransform(K, 0, 0, K, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
  if (state === "idle") drawIdle(clock); else if (state === "summon") drawSummon(); else drawResult(clock);
  afterimage();
  g.globalCompositeOperation = "lighter"; drawDebris(step); g.globalCompositeOperation = "source-over";
  const decay = Math.pow(.03, step);
  post.flash *= Math.pow(.004, step); post.shake *= decay; post.ca *= decay;
  post.ring += step * 1.5; post.ringA *= Math.pow(.15, step);
  post.zoom = state === "summon" && !S.black && S.T >= S.P.charge ? clamp((S.T - S.P.charge) * .12, 0, .16) : post.shake * 2;
  present();
  requestAnimationFrame(frame);
}

/* ═════════ điều khiển ═════════ */
$("pick").add(new Option("📊 Quay đúng tỉ lệ", "odds"));
TIERS.forEach((t, i) => $("pick").add(new Option(t.dot + " " + t.name, i)));
$("gate").onclick = start;
$("again").onclick = () => { if ($("pick").value === "odds") { state = "idle"; $("result").classList.add("hide"); $("gate").classList.remove("hide"); } start(); };
$("skip").onclick = () => { if (state === "summon") { shards = []; reveal(); } };
function setLevel(n) {
  cfg.level = n; Q = LEVELS[n - 1]; resize(); savePrefs(); showPrefs();
}
function showPrefs() {
  $("lv").value = cfg.level; $("lvName").textContent = cfg.level + "/10 · " + Q.name;
  $("auto").checked = cfg.auto;
  $("snd").textContent = muted ? "🔇 Âm thanh: tắt" : "🔊 Âm thanh: bật";
  $("soft").textContent = soft ? "⚡ Chớp: giảm" : "⚡ Chớp: đầy đủ";
}
$("gear").onclick = () => $("panel").classList.toggle("hide");
$("close").onclick = () => $("panel").classList.add("hide");
$("lv").oninput = () => { cfg.auto = false; setLevel(Number($("lv").value)); };       // tự chỉnh tay → tắt tự động
$("auto").onchange = () => { cfg.auto = $("auto").checked; slowTime = 0; savePrefs(); };
$("snd").onclick = () => { muted = cfg.muted = !muted; if (ac) { muted ? ac.suspend() : ac.resume(); } savePrefs(); showPrefs(); };
$("soft").onclick = () => { soft = cfg.soft = !soft; savePrefs(); showPrefs(); };
showPrefs();
addEventListener("pointermove", (e) => { if (state === "result") $("tilt").style.transform = `rotateY(${(e.clientX / W - .5) * 26}deg) rotateX(${(.5 - e.clientY / H) * 20}deg)`; });
requestAnimationFrame(frame);

/* ═════════ tài khoản + máy chủ ═════════ */
function say(text) { $("tap").textContent = text; }
async function request(action) {
  try { return await (await import("/js/api.js")).api("summon", { action }); }
  catch (e) { return { ok: false, err: "Không tải được, hãy tải lại trang." }; }
}
async function init() {
  const r = await request("me");
  if (!r.ok) { say(r.err); if (r.status === 401) $("login").classList.remove("hide"); return; }
  me = r;
  history.replaceState(null, "", "/summonuclchap1-" + me.code);   // luôn về đúng mã của chính mình
  $("codeChip").textContent = "#" + me.code; $("codeChip").classList.remove("hide");
  $("who").textContent = me.user.name;
  if (/^(data:image\/|https:\/\/)/.test(me.user.avatarImg || "")) { const img = new Image(); img.alt = ""; img.src = me.user.avatarImg; $("ava").replaceChildren(img); }
  else $("ava").textContent = me.user.avatar || "🧑‍🎓";
  if (me.isAdmin) { $("admin").classList.remove("hide"); $("tap").classList.remove("locked"); say("CHẠM ĐỂ TRIỆU HỒI"); }
  else say("🔒 SẮP MỞ · Bản demo, chưa quay được");
}
init();
