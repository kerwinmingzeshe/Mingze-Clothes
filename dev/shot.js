const { chromium, devices } = require('playwright'), out = process.argv[2];
const http = require('http'), fs = require('fs'), path = require('path');
const mt = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
(async () => {
  const s = http.createServer((q, r) => { const f = path.join(__dirname, '..', q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mt[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(8123);
  const b = await chromium.launch(), errs = [];
  const mk = async (o) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); return p; };
  const d = await mk({ viewport: { width: 1280, height: 860 } });
  for (const v of ['today', 'wardrobe', 'ideas', 'evening']) { await d.goto('http://localhost:8123/#' + v); await d.waitForTimeout(250); await d.screenshot({ path: `${out}/d-${v}.png`, fullPage: v !== 'wardrobe' }); }
  const m = await mk({ ...devices['iPhone 14'], deviceScaleFactor: 1 });
  for (const v of ['today', 'wardrobe', 'ideas', 'evening']) { await m.goto('http://localhost:8123/#' + v); await m.waitForTimeout(250); const w = await m.evaluate(() => document.documentElement.scrollWidth); if (w > 390) errs.push(v + ' overflow ' + w); await m.screenshot({ path: `${out}/m-${v}.png` }); }
  console.log('errors:', errs); await b.close(); s.close();
})();
