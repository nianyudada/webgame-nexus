/**
 * 把 dist 构建产物打包成一个可双击打开的单文件 HTML。
 *
 * 原理：file:// 协议下浏览器会以 CORS / module 安全策略拦截外部
 * <script type="module" src=...> 和图片请求。因此把 JS、CSS、图片
 * 全部内联进 HTML：
 *   - JS 作为普通 <script>（bundle 为自包含 IIFE，无 import/export）
 *   - CSS 内联进 <style>
 *   - /portraits/*.webp 替换为 base64 data URI
 *   - favicon 也换成 data URI
 *
 * 用法：node build-standalone.cjs [输出文件名]
 */
const fs = require('fs');
const path = require('path');

const distDir = path.resolve(__dirname, 'dist');
const outName = process.argv[2] || '御衡-单文件版.html';
const outPath = path.resolve(__dirname, outName);

function read(p) {
  return fs.readFileSync(p);
}
function readText(p) {
  return fs.readFileSync(p, 'utf8');
}
function toDataUri(file, mime) {
  return `data:${mime};base64,${read(file).toString('base64')}`;
}

// 1. 定位构建产物
const html = readText(path.join(distDir, 'index.html'));
const jsFile = html.match(/src="\/(assets\/index-[^"]+\.js)"/)[1];
const cssFile = html.match(/href="\/(assets\/index-[^"]+\.css)"/)[1];
let js = readText(path.join(distDir, jsFile));
const css = readText(path.join(distDir, cssFile));

// 关键：JS 字符串里若含字面量 </script，会被 HTML 解析器当成 script 闭合标签，
// 导致内联脚本被截断、后面代码裸露成文本而报语法错误。统一转义为 <\/script。
js = js.replace(/<\/script/gi, '<\\/script');

// 2. 把 /portraits/*.webp 替换为 base64 data URI
const portraitsDir = path.join(distDir, 'portraits');
const images = fs.readdirSync(portraitsDir).filter((f) => f.endsWith('.webp'));
let replaced = 0;
for (const img of images) {
  const ref = `/portraits/${img}`;
  // JS 中可能以单引号或双引号包裹，统一替换裸路径字符串
  if (js.includes(ref)) {
    const uri = toDataUri(path.join(portraitsDir, img), 'image/webp');
    js = js.split(ref).join(uri);
    replaced++;
  }
}

// 3. favicon 内联
const faviconUri = toDataUri(path.join(distDir, 'favicon.ico'), 'image/x-icon');

// 4. 组装单文件 HTML
let out = html;
// 必须用函数形式替换：bundle 内含大量 $ 符号（模板字符串），
// 若作为替换字符串传入，$_ / $& / $` 会被当作特殊替换模式，导致内容错乱重复插入。
// CSS 可留在 head；但 JS 必须放到 body 末尾，保证执行时 #root 已被解析。
out = out
  .replace(/<link rel="preconnect"[^>]*>/g, '')
  .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '')
  .replace(/<script type="module" crossorigin src="\/assets\/index-[^"]+\.js"><\/script>/, '')
  .replace(/<link rel="stylesheet" crossorigin href="\/assets\/index-[^"]+\.css">/, () => `<style>${css}<\/style>`);

// favicon 内联（函数形式）
out = out.replace('</head>', () => `<link rel="icon" href="${faviconUri}" /></head>`);

// 把 JS 放到 body 结束前执行：此时 #root 已存在于 DOM 中，避免 React #299
out = out.replace('</body>', () => `<script>${js}<\/script>\n  </body>`);

fs.writeFileSync(outPath, out, 'utf8');

const sizeMb = (Buffer.byteLength(out, 'utf8') / 1024 / 1024).toFixed(2);
console.log(`✓ 已生成: ${outPath}`);
console.log(`  内联图片: ${replaced}/${images.length} 张`);
console.log(`  文件大小: ${sizeMb} MB`);
console.log(`  直接双击该 HTML 文件即可运行《御衡》。`);
