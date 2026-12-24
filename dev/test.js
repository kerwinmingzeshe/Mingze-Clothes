require('../data.js'); require('../logic.js');
const W = globalThis.W, A = require('assert'), D = W.demo(), id = n => D.find(i => i.name === n);
const w = (...n) => W.warmth(n.map(id));
// 你的三个穿衣习惯必须正好吻合
A.equal(W.need(10), w('厚羽绒服', '灰色长袖 T', '牛仔裤'));
A.equal(W.need(0), w('厚羽绒服', '灰色长袖 T', '牛仔裤', '薄卫衣', '薄秋裤'));
A.equal(W.need(20), w('运动卫衣', '黑色运动短裤'));
A.equal(W.need(20), w('薄长袖', '牛仔裤'));
for (let t = -14; t < 40; t++) A(W.need(t) >= W.need(t + 1), 'monotone ' + t);
// 只用干净的衣服，每个部位不重复
for (const t of [-8, 0, 5, 10, 15, 20, 28, 35]) for (const insp of ['auto', 'mono', 'comp', 'starry', 'warhol']) for (const occasion of ['daily', 'formal', 'sport']) {
  const s = W.suggest(D, { need: W.need(t), insp, occasion });
  A(s.length >= 3, `${t} ${insp} ${occasion} ${s.length}`);
  for (const o of s) { A(o.list.every(W.free)); const sl = o.list.filter(i => W.TYPES[i.type].slot !== 'acc').map(i => W.TYPES[i.type].slot); A.equal(new Set(sl).size, sl.length); }
}
for (const t of [0, 5, 10, 15, 20, 28]) { const s = W.suggest(D, { need: W.need(t), insp: 'auto', occasion: 'daily' })[0]; console.log(t, W.need(t), s.w, s.list.map(i => i.name).join(' + ')); }
for (const a of [...W.ART, ...W.ARTISTS]) { const s = W.suggest(D, { need: 6, insp: a.id, occasion: 'daily' })[0]; const m = W.artMatch(s.list, a); console.log(a.title, m.rows.filter(r => r.ok).length + '/' + m.rows.length, s.w, s.list.map(i => i.name).join(' + ')); }
// 含糊说法
const P = (t, worn = []) => W.parse(t, D, worn.map(n => id(n).id)).map(r => [r.state, r.ids.map(x => D.find(i => i.id === x).name).join('|'), r.options.length]);
const eq = (t, e, worn) => { try { A.deepEqual(P(t, worn), e); } catch (x) { console.log('FAIL', t, JSON.stringify(P(t, worn))); process.exitCode = 1; } };
eq('白短袖洗了，牛仔裤还能穿，黑卫衣脏了', [['clean', '白短袖', 0], ['keep', '牛仔裤', 0], ['dirty', '黑卫衣', 0]]);
eq('白T洗了', [['clean', '白短袖', 0]]);
eq('白色的t恤和黑卫衣都洗了', [['clean', '白短袖', 0], ['clean', '黑卫衣', 0]]);
eq('洗了白短袖、黑卫衣，没洗牛仔裤', [['clean', '白短袖', 0], ['clean', '黑卫衣', 0], ['dirty', '牛仔裤', 0]]);
eq('牛仔裤和灰西裤没洗', [['dirty', '牛仔裤', 0], ['dirty', '灰西裤', 0]]);
eq('卫衣洗了', [['clean', '黑卫衣', 0]]);
eq('毛衣脏了', [['dirty', '', 2]]);
eq('毛衣脏了', [['dirty', '酒红毛衣', 0]], ['酒红毛衣']);
eq('全部洗好了', [['clean', '白短袖|黑短袖|黑卫衣', 0]]);
eq('今天穿了绿色卫衣，不用洗', [['worn', '运动卫衣', 0]]);
eq('红色连衣裙洗了', [['clean', '', 0]]);
eq('黑裤子要洗', [['dirty', '', 2]]);
console.log('done');
