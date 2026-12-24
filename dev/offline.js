// 检查：装好离线支持后，断网仍能打开
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const mt = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
// 放在子目录下，和 GitHub Pages 的网址结构一致
const s = http.createServer((q, r) => { const u = q.url.split('?')[0].replace(/^\/wardrobe\//, ''), f = path.join(__dirname, '..', u || 'index.html'); if (!q.url.startsWith('/wardrobe/') || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mt[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(8125);
(async () => {
  const b = await chromium.launch(), c = await b.newContext(), p = await c.newPage(), u = 'http://localhost:8125/wardrobe/';
  await p.goto(u); await p.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); await p.waitForTimeout(500);
  const m = await (await p.request.get(u + 'manifest.webmanifest')).json(); for (const i of m.icons) if (!(await p.request.get(u + i.src)).ok()) throw Error('缺少图标 ' + i.src);
  await p.reload(); s.closeAllConnections(); s.close(); await c.setOffline(true); await p.reload();
  await p.waitForSelector('.fig'); console.log('离线打开正常：', await p.textContent('h1')); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
