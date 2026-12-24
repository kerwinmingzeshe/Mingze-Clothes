const { chromium, devices } = require('playwright'), A = require('assert'), http = require('http'), fs = require('fs'), path = require('path'), out = process.argv[2];
const mt = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(__dirname, '..', q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mt[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(8124);
const U = 'http://localhost:8124/', errs = [];
(async () => {
  const b = await chromium.launch();
  const mk = async (o, at, init) => { const c = await b.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 1, timezoneId: 'Asia/Shanghai', ...o }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); if (at) await p.clock.setFixedTime(new Date(at)); if (init) await p.addInitScript(init); return p; };
  const act = (p, a, x = '') => p.click(`[data-act="${a}"]${x}`), docs = p => p.evaluate(() => JSON.parse(localStorage.getItem('wardrobe:v1')));
  const find = (d, n) => Object.values(d).find(i => i.name === n);

  // 1 白天：选一套 -> 23 点提醒 -> 含糊说法 -> 撤销 -> 完成
  let p = await mk({}, '2026-12-24T18:00:00+08:00'); await p.goto(U);
  A(!(await p.$('.note.due'))); await act(p, 'wear'); A.match(await p.textContent('.cnt'), /今天穿这套/);
  let d = await docs(p); A.equal(Object.keys(d).filter(k => k.startsWith('item-')).length, 31); A(d['log-2026-12-24'].outfit.length >= 5);
  await p.clock.setFixedTime(new Date('2026-12-24T23:05:00+08:00')); await p.goto(U); await p.reload(); A.match(await p.textContent('h1'), /哪些要洗/);
  await p.fill('#say', '白短袖洗了，灰色长袖要洗，牛仔裤还能穿，毛衣脏了'); await act(p, 'parse');
  await p.click('.res [data-act="rpick"]:has-text("酒红毛衣")'); await p.screenshot({ path: out + '/e-parse.png', fullPage: true });
  await act(p, 'apply'); d = await docs(p);
  A.equal(find(d, '白短袖').dirty, 0); A.equal(find(d, '灰色长袖 T').dirty, 1); A.equal(find(d, '酒红毛衣').dirty, 1); A.equal(find(d, '牛仔裤').dirty, 0);
  await p.click('#toast button'); d = await docs(p); A.equal(find(d, '灰色长袖 T').dirty, 0); A.equal(find(d, '白短袖').dirty, 1);
  await p.click('[data-act="state"][data-v="dirty"] >> nth=1'); await act(p, 'feel', '[data-v="cold"]'); await act(p, 'done');
  d = await docs(p); A.equal(d.profile.offset, .5); A(d['log-2026-12-24'].done); A.equal(find(d, '牛仔裤').wears, 3);
  A.equal(Object.values(d['log-2026-12-24'].states).filter(s => s === 'dirty').length, 1);
  await p.goto(U + '#today'); await p.waitForTimeout(150); A(!(await p.$('.note.due')));
  // 脏衣服不再被推荐
  const dirty = Object.values(d).filter(i => i.dirty && i.dirty === i.qty).map(i => i.name); await act(p, 'unwear');
  for (let i = 0; i < 7; i++) { const l = await p.$$eval('.list .row b', x => x.map(e => e.textContent)); A(l.length && l.every(n => !dirty.includes(n)), l.join()); await act(p, 'next'); }
  // 2 凌晨 1 点仍算前一天；第二天补记
  p = await mk({}, '2026-12-24T12:00:00+08:00'); await p.goto(U); await act(p, 'wear'); await p.clock.setFixedTime(new Date('2026-12-25T01:00:00+08:00')); await p.goto(U + '#today'); await p.reload(); A.match(await p.textContent('.note.due'), /今天的衣服/);
  await p.clock.setFixedTime(new Date('2026-12-25T09:00:00+08:00')); await p.reload(); A.match(await p.textContent('.note.due'), /昨天/); await act(p, 'eve'); await p.waitForTimeout(150); A.match(await p.textContent('h1'), /昨天的衣服/); await act(p, 'done'); A((await docs(p))['log-2026-12-24'].done);
  // 3 清空、添加（自动识别类型颜色）、链接校验、照片取色
  p = await mk({}); await p.goto(U + '#wardrobe'); await act(p, 'clear'); A.match(await p.textContent('#grid'), /空的/); await act(p, 'add', '.btn >> nth=0');
  await p.fill('#e-name', '酒红毛衣'); A.equal(await p.inputValue('#e-type'), 'knit'); A.equal(await p.textContent('#cn'), '酒红');
  await p.fill('#e-link', 'javascript:alert(1)'); await act(p, 'save'); A(await p.isVisible('#err')); await p.fill('#e-link', 'https://example.com/a?b=1'); await p.fill('#e-brand', '<img src=x onerror=alert(1)>');
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const x = c.getContext('2d'); x.fillStyle = '#eee'; x.fillRect(0, 0, 600, 800); x.fillStyle = '#2458b8'; x.fillRect(150, 150, 300, 500); return c.toDataURL().split(',')[1]; });
  await p.setInputFiles('#ph', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await p.waitForFunction(() => document.querySelector('#cn').textContent === '蓝'); await p.screenshot({ path: out + '/e-edit.png' });
  await act(p, 'save'); d = await docs(p); const it = find(d, '酒红毛衣'); A(it.photo.startsWith('data:image/jpeg') && it.link.startsWith('https://example')); A.equal(await p.locator('.card img').count(), 1); A.equal(await p.locator('.card a').getAttribute('href'), 'https://example.com/a?b=1');
  // 4 灵感、更换、深色
  p = await mk({ colorScheme: 'dark', viewport: { width: 1280, height: 860 }, isMobile: false }); await p.goto(U + '#ideas'); await act(p, 'insp', '[data-v="nighthawks"]'); await p.waitForTimeout(150); await p.waitForTimeout(500); await p.screenshot({ path: out + '/e-dark.png', fullPage: true });
  A.match(await p.textContent('.hero .side'), /件和画面颜色对得上/); const s0 = await p.textContent('.list .row b >> nth=0'); await p.click('[data-act="swap"] >> nth=0'); const nm = await p.textContent('.pg button span:last-child >> nth=0'); await p.click('.pg button >> nth=0'); A(nm !== s0 && (await p.textContent('.list')).includes(nm));
  // 5 独立网站：实时天气
  p = await mk({}); await p.route('**/geocoding-api.open-meteo.com/**', r => r.fulfill({ json: { results: [{ latitude: 1, longitude: 2 }] } })); await p.route('**/api.open-meteo.com/**', r => r.fulfill({ json: { current: { temperature_2m: 3 }, daily: { weather_code: [61], temperature_2m_max: [6], temperature_2m_min: [-9], precipitation_probability_max: [80], wind_speed_10m_max: [35] } } }));
  await p.goto(U); await act(p, 'settings'); await p.fill('#s-city', '北京'); await p.fill('#s-height', '180'); await p.click('dialog .btn:has-text("完成")'); await p.waitForFunction(() => /北京/.test(document.querySelector('.wx').textContent)); A.match(await p.textContent('h1'), /^0°/); A.match(await p.textContent('.sub'), /下雨/); await p.waitForTimeout(300); await p.screenshot({ path: out + '/e-wx.png', fullPage: true });
  // 6 Claude 环境：私人存储 + 天气搜索 + Claude 搭配
  const mock = () => {
    const K = 'mock', rd = () => JSON.parse(localStorage.getItem(K) || '{}'); let cb; const snap = () => ({ metadata: { fromCache: false }, docs: Object.entries(rd()).map(([id, v]) => ({ id, data: () => Object.freeze(v) })) });
    const col = { doc: id => ({ set: async v => { await new Promise(r => setTimeout(r, 4)); const m = rd(); m[id] = v; localStorage.setItem(K, JSON.stringify(m)); cb(snap()); }, delete: async () => { const m = rd(); delete m[id]; localStorage.setItem(K, JSON.stringify(m)); cb(snap()); } }), onSnapshot: f => { cb = f; setTimeout(() => f(snap()), 150); } };
    window.claude = { use: async n => ({ db: { collection: x => { window.colPath = x; return col; } }, user: { id: async () => 'u_1', can: async () => true, canEdit: async () => true }, sample: { limits: async () => ({ webSearch: true }), json: async (q, o) => { window.last = [q, o]; return o ? { high: 24, low: 14, now: null, rain: 10, wind: 8, kind: 'sun', text: '晴', src: 'https://w.example' } : { ids: [/"id":"([^"]+)","name":"运动卫衣"/.exec(q)[1], /"id":"([^"]+)","name":"黑色运动短裤"/.exec(q)[1], 'nope'], reason: '好看' }; } } })[n] || null };
  };
  p = await mk({}, null, mock); await p.goto(U); await p.waitForFunction(() => /示例衣橱/.test(document.body.textContent)); await act(p, 'settings'); await p.fill('#s-city', '杭州'); await p.click('dialog .btn:has-text("完成")'); await act(p, 'weather'); await p.waitForFunction(() => /杭州/.test(document.querySelector('.wx').textContent)); A.match(await p.textContent('h1'), /^20°/);
  await p.fill('#ask', '去打球'); await act(p, 'ask'); await p.waitForSelector('.ai'); A.match(await p.textContent('h1'), /运动卫衣/); A.match(await p.textContent('.sub'), /刚好/); await act(p, 'wear'); await p.waitForTimeout(900);
  A.equal(await p.evaluate(() => window.colPath), 'data/users/u_1'); const m = await p.evaluate(() => JSON.parse(localStorage.getItem('mock'))); A.equal(Object.keys(m).filter(k => k.startsWith('item-')).length, 31); await p.reload(); await p.waitForFunction(() => /今天穿这套/.test(document.body.textContent)); A.equal(await p.evaluate(() => localStorage.getItem('wardrobe:v1')), null);
  for (const v of ['today', 'wardrobe', 'ideas', 'evening']) for (const w of [360, 390, 720, 1024]) { await p.setViewportSize({ width: w, height: 800 }); await p.goto(U + '#' + v); await p.waitForTimeout(60); const s = await p.evaluate(() => document.documentElement.scrollWidth); if (s > w) errs.push(`${v}@${w} -> ${s}`); }
  console.log('OK', errs); await b.close(); srv.close();
})().catch(e => { console.error(e, errs); process.exit(1); });
