/* scripts/build.mjs — NÉN (minify) JS + CSS khi deploy. Chạy trên Vercel: "node scripts/build.mjs" → thư mục dist/.
   - Mã nguồn trong repo GIỮ NGUYÊN, dễ đọc, dễ sửa. Chỉ bản deploy bị nén.
   - Nén: *.js, *.css, và <script>/<style> viết thẳng trong *.html. File nào lỗi khi nén thì giữ nguyên bản gốc (không làm hỏng web).
   - Không đổi tên biến toàn cục (onclick="..." trong HTML vẫn chạy). Chỉ bỏ khoảng trắng, chú thích, rút gọn cú pháp.
   Chạy thử trên máy: npm i && npm run build */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const esbuild = require(process.env.ESBUILD_PATH || "esbuild");

const ROOT = process.cwd(), OUT = path.join(ROOT, "dist");
const SKIP = new Set(["node_modules", "dist", ".git", ".vercel", "scripts", "api", "package.json", "package-lock.json", "firebase-rules.json", "firebase-rules.locked.json", "README.md", "DOT9.md", "_lk_test.html"]);
const stat = { files: 0, before: 0, after: 0, kept: 0, inline: 0 };

/* File là ES module thật (có import/export ở đầu dòng) thì đổi tên biến nội bộ cũng an toàn → nhỏ hơn nhiều.
   Script thường / khối inline: KHÔNG đổi tên biến toàn cục (onclick="..." còn dùng được). */
const isModule = (code) => /^\s*(import\s[\s\S]*?from\s*["']|import\s*["']|export\s)/m.test(code);
function min(code, loader, asModule = false) {
  try {
    const mod = loader === "js" && asModule && isModule(code);
    const r = esbuild.transformSync(code, { loader, minify: false, minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: mod, format: mod ? "esm" : undefined, legalComments: "none", target: "esnext", charset: "utf8" });
    return r.code;
  } catch (e) { return null; }
}

/* <script> không src (JS thường / module) và <style> bên trong HTML */
function minHtml(html) {
  return html
    .replace(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi, (m, attrs = "", body) => {
      if (/\bsrc\s*=/i.test(attrs) || !body.trim()) return m;
      const t = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
      if (t && !/^(module|text\/javascript|application\/javascript)$/i.test(t)) return m;   // JSON-LD, importmap… giữ nguyên
      const out = min(body, "js", /module/i.test(t || ""));
      if (out == null) { stat.kept++; return m; }
      stat.inline++; return `<script${attrs}>${out}</script>`;
    })
    .replace(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/gi, (m, attrs = "", body) => {
      if (!body.trim()) return m;
      const out = min(body, "css");
      if (out == null) { stat.kept++; return m; }
      stat.inline++; return `<style${attrs}>${out}</style>`;
    });
}

function walk(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (src === ROOT && SKIP.has(name)) continue;
    const s = path.join(src, name), d = path.join(dst, name), st = fs.statSync(s);
    if (st.isDirectory()) { walk(s, d); continue; }
    const ext = path.extname(name).toLowerCase();
    const loader = ext === ".js" || ext === ".mjs" ? "js" : ext === ".css" ? "css" : ext === ".html" ? "html" : null;
    if (!loader) { fs.copyFileSync(s, d); continue; }
    const src0 = fs.readFileSync(s, "utf8");
    let out = loader === "html" ? minHtml(src0) : min(src0, loader, true);
    if (out == null) { out = src0; stat.kept++; console.warn("  ! giữ nguyên (không nén được):", path.relative(ROOT, s)); }
    if (Buffer.byteLength(out) > Buffer.byteLength(src0)) out = src0;
    fs.writeFileSync(d, out);
    stat.files++; stat.before += Buffer.byteLength(src0); stat.after += Buffer.byteLength(out);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
walk(ROOT, OUT);
const kb = (n) => (n / 1024).toFixed(0) + " KB", pct = (1 - stat.after / stat.before) * 100;
console.log(`✔ Đã nén ${stat.files} file (+${stat.inline} khối inline): ${kb(stat.before)} → ${kb(stat.after)} (−${pct.toFixed(0)}%)`);
if (stat.kept) console.log(`  ${stat.kept} mục giữ nguyên bản gốc.`);
