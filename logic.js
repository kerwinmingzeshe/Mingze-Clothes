// 保暖分、配色、搭配、含糊说法识别。纯函数，不碰页面。
(function (g) {
  const W = g.W, T = W.TYPES;

  /* ---------- 颜色 ---------- */
  const lin = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const cache = {};
  W.lab = hex => cache[hex] || (cache[hex] = (() => {
    const v = parseInt(hex.slice(1), 16), r = lin(v >> 16), G = lin(v >> 8 & 255), b = lin(v & 255);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * G + .0514459929 * b);
    const m = Math.cbrt(.2119034982 * r + .6806995451 * G + .1073969566 * b);
    const s = Math.cbrt(.0883024619 * r + .2817188376 * G + .6299787005 * b);
    const L = .2104542553 * l + .793617785 * m - .0040720468 * s;
    const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
    const B = .0259040371 * l + .7827717662 * m - .808675766 * s;
    const C = Math.hypot(a, B);
    return { L, a, b: B, C, H: (Math.atan2(B, a) * 180 / Math.PI + 360) % 360 };
  })());
  W.dist = (x, y) => { const a = W.lab(x), b = W.lab(y); return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b); };
  // 和画作比色时更看重色相，避免把灰当成赭黄
  W.hueDist = (x, y) => { const a = W.lab(x), b = W.lab(y); return Math.hypot(.75 * (a.L - b.L), 1.9 * (a.a - b.a), 1.9 * (a.b - b.b)); };
  // 黑白灰，以及很深的藏青、墨绿这类实际当中性色穿的颜色
  W.neutral = hex => { const c = W.lab(hex); return c.C < .035 || (c.L < .36 && c.C < .062) || (c.L > .86 && c.C < .05); };
  const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  W.colorName = hex => W.SWATCHES.reduce((m, s) => { const d = W.dist(hex, s[1]); return d < m[1] ? [s[0], d] : m; }, ['', 9])[0];

  // 判断一套衣服的配色关系，返回 {id, score, text}
  W.scheme = (list) => {
    const vis = list.filter(i => T[i.type].area > 0);
    const big = vis.filter(i => T[i.type].area >= 1);
    const Ls = big.map(i => W.lab(i.color).L), spread = Ls.length ? Math.max(...Ls) - Math.min(...Ls) : 0;
    const contrast = Math.min(1, spread / .45);
    const col = vis.filter(i => !W.neutral(i.color) && T[i.type].area >= .6);   // 耳机、项链这类小件不参与判断
    const names = col.map(i => i.name);
    if (!col.length) return { id: 'neutral', score: .62 + .2 * contrast, text: '全身中性色，' + (spread > .4 ? '靠明暗对比撑起层次。' : '明度接近，安静低调。') };
    let gap = 0, pair = [col[0], col[0]];
    for (const a of col) for (const b of col) { const d = hueGap(W.lab(a.color).H, W.lab(b.color).H); if (d > gap) { gap = d; pair = [a, b]; } }
    const many = Math.max(0, col.length - 3) * .12;
    if (col.length === 1) return { id: 'accent', score: .85 + .1 * contrast, text: `中性色打底，只有${names[0]}有颜色，视线会先落在它上面。` };
    if (gap <= 28) return { id: 'mono', score: .78 + .2 * contrast - many, text: `${names.slice(0, 3).join('、')}属于同一色系，${spread > .3 ? '深浅拉得开，不闷。' : '深浅接近，看起来很整。'}` };
    if (gap <= 75) return { id: 'analog', score: .8 + .08 * contrast - many, text: `${pair[0].name}和${pair[1].name}在色轮上相邻（相差约 ${Math.round(gap)}°），过渡柔和。` };
    if (gap >= 140) {
      const r = T[pair[0].type].area / T[pair[1].type].area, uneven = Math.abs(Math.log(r)) > .2;
      return { id: 'comp', score: .72 + (uneven ? .12 : 0) - many, text: `${pair[0].name}和${pair[1].name}在色轮上接近相对（相差约 ${Math.round(gap)}°），对比鲜明${uneven ? '，一大一小刚好平衡。' : '。'}` };
    }
    return { id: 'mixed', score: .5 - many, text: `${pair[0].name}和${pair[1].name}相差约 ${Math.round(gap)}°，关系不太明确，算随性的混搭。` };
  };

  W.inspOf = id => W.ART.find(a => a.id === id) || W.ARTISTS.find(a => a.id === id) || null;
  W.near = (hex, pal) => pal.reduce((m, p) => { const d = W.hueDist(hex, p[1]); return d < m.d ? { d, name: p[0], hex: p[1] } : m; }, { d: 9 });
  const NEAR = .12;
  W.artMatch = (list, art) => {
    let s = 0, w = 0; const used = new Set(), rows = [];
    for (const i of list) {
      const t = T[i.type]; if (!t.area) continue;
      const n = W.near(i.color, art.pal), ok = n.d <= NEAR;
      if (ok) used.add(n.hex);
      s += t.area * Math.max(0, 1 - n.d / .26); w += t.area;
      rows.push({ item: i, ok, name: n.name, hex: n.hex });
    }
    const like = art.like ? list.filter(i => art.like.includes(i.type)).length / art.like.length : 0;
    return { score: (w ? s / w : 0) * .6 + Math.min(1, used.size / 3) * .3 + like * .35, rows, used: used.size };
  };

  /* ---------- 保暖分 ---------- */
  // 校准点来自：0° 羽绒服+长袖+薄卫衣+秋裤+长裤=8.5；10° 羽绒服+长袖+长裤=6；20° 卫衣+短裤=2，薄长袖+牛仔裤=2
  W.CURVE = [[-15, 12], [0, 8.5], [10, 6], [20, 2], [26, .5], [45, .5]];
  W.need = (temp, off = 0) => {
    const c = W.CURVE; let v;
    if (temp <= c[0][0]) v = c[0][1];
    else if (temp >= c[c.length - 1][0]) v = c[c.length - 1][1];
    else for (let i = 1; i < c.length; i++) if (temp <= c[i][0]) { const [a, x] = c[i - 1], [b, y] = c[i]; v = x + (y - x) * (temp - a) / (b - a); break; }
    return Math.max(0, Math.round((v + off) * 10) / 10);
  };
  W.warmth = list => Math.round(list.reduce((s, i) => s + (+i.warm || 0), 0) * 10) / 10;
  W.dressTemp = w => Math.round(w.low + .6 * (w.high - w.low));
  W.free = i => i.qty - i.dirty > 0;

  /* ---------- 搭配 ---------- */
  // 正式程度：速干类按运动算
  const F = i => /速干/.test(i.name) ? .2 : T[i.type].form;
  // 同分时的固定打散，避免总是排在前面的几件
  const mix = (a, b, c, d, s) => { let h = Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663) ^ Math.imul(c + 1, 83492791) ^ Math.imul(d + 1, 50331653) ^ s; h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const ORDER = ['outer', 'mid', 'base', 'bottom', 'inner', 'shoes', 'acc'];
  W.sortOutfit = l => l.slice().sort((a, b) => ORDER.indexOf(T[a.type].slot) - ORDER.indexOf(T[b.type].slot));

  W.suggest = (items, o) => {
    // o: {need, insp, occasion, avoid:[id], n}
    const clean = items.filter(W.free), by = s => clean.filter(i => T[i.type].slot === s);
    const art = W.inspOf(o.insp), want = (W.OCCASIONS.find(x => x[0] === o.occasion) || W.OCCASIONS[0])[2];
    const avoid = new Set(o.avoid || []), need = o.need;
    const mids = [null, ...by('mid')], outs = [null, ...by('outer')], inn = by('inner'), bots = by('bottom'), bases = by('base');
    const seed = [...String(o.seed || '')].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) | 0, 7);
    // 每件衣服先算好，组合时只做加法
    const V = i => i && { i, t: T[i.type], k: i.type, w: +i.warm || 0, f: F(i), av: (avoid.has(i.id) ? .7 : 0) + (need < 1 && ['longtee', 'longpolo', 'shirt'].includes(i.type) ? .8 : 0),   // 热天优先短袖
      art: art && T[i.type].area ? T[i.type].area / 9 * Math.max(0, 1 - W.near(i.color, art.pal).d / .26) * 3.6 + ((art.like || []).includes(i.type) ? .5 : 0) : 0 };
    const vb = [...bases, null].map(V), vm = mids.map(V), vu = outs.map(V), vp = bots.map(V), vi = inn.length ? V(inn[0]) : null;
    let pool = [];
    for (const tol of [1.3, 3, 99]) {
      pool = [];
      vb.forEach((b, x) => vm.forEach((m, y) => {
        if (!b && !m) return;
        if (b && m && (b.k === 'shortshirt' || (b.k === 'dress' && !['knit', 'cardigan'].includes(m.k)))) return;
        if (!b && ['zip', 'ziphoodie', 'cardigan'].includes(m.k)) return;   // 拉链衫、开衫里面要有内搭
        vu.forEach((u, z) => {
          if (!b && (u || need > 3.6)) return;                              // 卫衣单穿只在暖和的时候
          if (b && b.k === 'tank' && u && u.k !== 'shell') return;
          if (u && ['puffer', 'longpuffer', 'coat'].includes(u.k) && need < 3.6) return;
          if (u && /防晒/.test(u.i.name) && need > 2.5) return;
          (b && b.t.full ? [null] : vp).forEach((p, q) => {
            if (p && p.k === 'shorts' && (need > 3.6 || (u && !['jacket', 'shell'].includes(u.k)))) return;
            for (const j of vi && need >= 7 && !(p && p.k === 'skirt') ? [null, vi] : [null]) {
              const l = [u, m, b, p, j].filter(Boolean); let w = 0, form = 0, lo = 9, hi = 0, av = 0, ar = 0;
              for (const v of l) { w += v.w; form += Math.abs(v.f - want); if (v.t.slot !== 'inner') { lo = Math.min(lo, v.f); hi = Math.max(hi, v.f); } av += v.av; ar += v.art; }
              const d = w - need; if (Math.abs(d) > tol) continue;
              pool.push({ l, w: Math.round(w * 10) / 10, q: -3 * d * d - 1.3 * form / l.length - 1.2 * Math.max(0, hi - lo - 1) - .12 * l.length - av + ar + .5 * mix(x, y, z, q, seed) });
            }
          });
        });
      }));
      if (pool.length >= 12) break;
    }
    pool.sort((a, b) => b.q - a.q);
    const shoes = by('shoes').filter(i => i.type !== 'slides' || need <= 2.5);
    const full = pool.slice(0, 1200).map(c => {
      const tone = l => { const s = W.scheme(l); return art ? 6 * W.artMatch(l, art).score + .3 * s.score : 2.2 * s.score + (o.insp && o.insp !== 'auto' ? (s.id === o.insp ? 2 : 0) : 0); };
      let list = c.l.map(v => v.i), best = tone(list);
      const add = (cands, must) => {
        let pick = null, top = must ? -99 : best + .001;
        for (const i of cands) { const v = tone([...list, i]) - .5 * Math.abs(F(i) - want); if (v > top) { top = v; pick = i; } }
        if (pick) { list = [...list, pick]; best = tone(list); }
      };
      add(shoes, true);
      return { list, w: c.w, score: c.q + best };
    }).sort((a, b) => b.score - a.score);
    const out = [], key = l => l.filter(i => ['outer', 'mid', 'base', 'bottom'].includes(T[i.type].slot)).map(i => i.id);
    while (out.length < (o.n || 6) && full.length) {
      let bi = 0, bs = -1e9;
      full.forEach((c, i) => {
        let s = c.score;
        for (const p of out) { const a = key(c.list), b = key(p.list), same = a.filter(x => b.includes(x)).length; s -= 1.5 * same / Math.max(a.length, b.length); if (same === a.length && same === b.length) s -= 50; }
        if (s > bs) { bs = s; bi = i; }
      });
      if (bs < -45 && out.length) break;
      out.push(full.splice(bi, 1)[0]);
    }
    for (const c of out) { c.list = W.sortOutfit([...c.list, ...W.accessorize(c.list, clean, { art, want, need, w: c.w, insp: o.insp })]); c.w = W.warmth(c.list); }
    return out;
  };

  W.accessorize = (list, clean, o) => {
    const has = t => list.some(i => i.type === t), pick = (types) => {
      const c = clean.filter(i => types.includes(i.type)); if (!c.length) return null;
      const val = i => (o.art ? 3 * W.artMatch([...list, i], o.art).score : 0) + W.scheme([...list, i]).score + (o.insp === W.scheme([...list, i]).id ? 2 : 0) - .5 * Math.abs(F(i) - o.want);
      return c.reduce((m, i) => val(i) > val(m) ? i : m);
    };
    const out = [], push = i => i && out.push(i);
    if (has('shirt') && !list.some(i => T[i.type].slot === 'mid' && !['knit', 'cardigan'].includes(i.type)) && (o.want >= 1.9 || (o.art && (o.art.like || []).includes('tie')))) push(pick(['tie']));
    if (!out.length && o.need - o.w >= .5) push(pick(['scarf']));
    if (!out.length) push(pick(['necklace']));
    if (o.want < 1.9) push(pick(['headphones']));
    push(pick(['crossbody', 'tote', 'backpack']));
    push(pick(['watch']));
    push(pick(['glasses']));
    if (list.some(i => ['jeans', 'trousers', 'chinos'].includes(i.type))) push(pick(['belt']));
    if (!has('slides')) push(pick(['socks']));
    if (o.want < .6 && !out.some(i => i.type === 'headphones')) push(pick(['cap']));
    return out;
  };

  /* ---------- 含糊说法 ---------- */
  const TW = [ // 长词在前
    ['羽绒背心', ['gilet']], ['羽绒马甲', ['gilet']], ['棉服背心', ['gilet']], ['棉背心', ['gilet']], ['马甲', ['gilet']], ['速干背心', ['tank']], ['背心', ['tank', 'gilet']],
    ['拉链卫衣', ['ziphoodie', 'halfzip']], ['拉链衫', ['zip', 'ziphoodie']], ['1/4', ['halfzip']], ['半拉链', ['halfzip']], ['开衫', ['cardigan']], ['冲锋衣', ['shell']], ['风衣', ['shell', 'coat']], ['防晒', ['shell']],
    ['长袖polo', ['longpolo']], ['polo卫衣', ['hoodie']], ['polo', ['polo', 'longpolo']], ['短袖衬衫', ['shortshirt']], ['亨利', ['longtee']], ['腰带', ['belt']], ['皮带', ['belt']], ['袜', ['socks']], ['拖鞋', ['slides']], ['凉鞋', ['slides']],
    ['板鞋', ['sneakers']], ['皮夹克', ['jacket']], ['弯刀裤', ['chinos']], ['休闲裤', ['chinos']], ['卫裤', ['sweatpants']], ['牛仔短裤', ['shorts']],
    ['运动卫衣', ['hoodie']], ['薄卫衣', ['thinhoodie']], ['卫衣', ['hoodie', 'thinhoodie', 'ziphoodie', 'halfzip']], ['帽衫', ['hoodie', 'thinhoodie']],
    ['薄羽绒服', ['lightpuffer']], ['厚羽绒服', ['puffer']], ['羽绒', ['puffer', 'longpuffer', 'lightpuffer']], ['棉服', ['puffer', 'lightpuffer']],
    ['短袖', ['tee']], ['长袖', ['longtee']], ['连衣裙', ['dress']], ['半身裙', ['skirt']], ['裙', ['skirt', 'dress']],
    ['衬衫', ['shirt', 'shortshirt']], ['衬衣', ['shirt', 'shortshirt']], ['毛衣', ['knit']], ['针织', ['knit', 'cardigan', 'blazer']], ['夹克', ['jacket']], ['西装外套', ['blazer']],
    ['大衣', ['coat']], ['外套', ['jacket', 'shell', 'gilet', 'blazer', 'coat', 'lightpuffer', 'puffer', 'longpuffer']],
    ['牛仔裤', ['jeans']], ['西装裤', ['trousers']], ['西裤', ['trousers']], ['西装', ['blazer']], ['阔腿裤', ['trousers']],
    ['短裤', ['shorts']], ['秋裤', ['longjohns']], ['运动裤', ['sweatpants', 'shorts']], ['运动长裤', ['sweatpants']],
    ['长裤', ['jeans', 'chinos', 'trousers', 'sweatpants']], ['裤', ['jeans', 'chinos', 'trousers', 'sweatpants', 'shorts']],
    ['皮鞋', ['leather']], ['靴', ['boots']], ['球鞋', ['sneakers']], ['运动鞋', ['sneakers']], ['鞋', ['sneakers', 'leather', 'boots', 'slides']],
    ['耳机', ['headphones']], ['项链', ['necklace']], ['领带', ['tie']], ['围巾', ['scarf']], ['帽', ['cap']], ['手表', ['watch']], ['眼镜', ['glasses']],
    ['斜挎包', ['crossbody']], ['双肩包', ['backpack']], ['书包', ['backpack']], ['帆布袋', ['tote']], ['托特', ['tote']], ['包', ['crossbody', 'tote', 'backpack']],
    ['上衣', ['tee', 'polo', 'longpolo', 'shortshirt', 'tank', 'zip', 'ziphoodie', 'halfzip', 'cardigan', 'longtee', 'shirt', 'thinhoodie', 'hoodie', 'knit']], ['t', ['tee', 'longtee']],
  ];
  const c = hex => W.lab(hex), hue = (h, a, b) => a < b ? h >= a && h <= b : h >= a || h <= b;
  const CW = [
    ['米白', x => c(x).L > .84 && c(x).C > .012], ['米', x => c(x).L > .8 && c(x).C > .012 && c(x).C < .07],
    ['白', x => c(x).L > .9 && c(x).C < .035], ['黑', x => c(x).L < .3 && c(x).C < .035], ['银', x => c(x).L > .72 && c(x).C < .02], ['灰', x => c(x).C < .03 && c(x).L >= .3 && c(x).L <= .9],
    ['藏青', x => hue(c(x).H, 230, 290) && c(x).L < .42 && c(x).C > .02], ['藏蓝', x => hue(c(x).H, 230, 290) && c(x).L < .42 && c(x).C > .02],
    ['深蓝', x => hue(c(x).H, 220, 290) && c(x).L < .48 && c(x).C > .02], ['浅蓝', x => hue(c(x).H, 200, 285) && c(x).L > .62 && c(x).C > .025], ['天蓝', x => hue(c(x).H, 200, 270) && c(x).L > .6 && c(x).C > .04], ['蓝', x => hue(c(x).H, 210, 290) && c(x).C > .025],
    ['橄榄', x => hue(c(x).H, 95, 135) && c(x).L < .62 && c(x).C > .025], ['军绿', x => hue(c(x).H, 95, 135) && c(x).L < .6 && c(x).C > .025], ['墨绿', x => hue(c(x).H, 130, 185) && c(x).L < .45 && c(x).C > .025], ['绿', x => hue(c(x).H, 100, 190) && c(x).C > .025],
    ['酒红', x => hue(c(x).H, 340, 35) && c(x).L < .45 && c(x).C > .05], ['粉', x => hue(c(x).H, 330, 30) && c(x).L > .68 && c(x).C > .03], ['红', x => hue(c(x).H, 345, 38) && c(x).C > .08],
    ['深紫', x => hue(c(x).H, 286, 340) && c(x).L < .45 && c(x).C > .03], ['淡紫', x => hue(c(x).H, 280, 335) && c(x).L > .66 && c(x).C > .03], ['浅紫', x => hue(c(x).H, 280, 335) && c(x).L > .66 && c(x).C > .03], ['紫', x => hue(c(x).H, 286, 335) && c(x).C > .03], ['驼', x => hue(c(x).H, 55, 90) && c(x).L > .5 && c(x).C > .05], ['卡其', x => hue(c(x).H, 60, 105) && c(x).L > .55 && c(x).C > .03 && c(x).C < .1],
    ['棕', x => hue(c(x).H, 30, 80) && c(x).L < .55 && c(x).C > .04], ['咖', x => hue(c(x).H, 30, 80) && c(x).L < .55 && c(x).C > .04], ['橙', x => hue(c(x).H, 40, 68) && c(x).C > .11],
    ['黄', x => hue(c(x).H, 68, 112) && c(x).C > .09], ['金', x => hue(c(x).H, 68, 100) && c(x).C > .08],
  ];
  const KEEP = /还能穿|还可以穿|能再穿|接着穿|不用洗|不需要洗|不要洗|没脏|不脏|没弄脏|没穿/;
  const DIRTY = /没有?洗|未洗|待洗|要洗|该洗|需要洗|得洗|想洗|脏|扔洗衣|丢洗衣|进洗衣篮|换下/;
  const CLEAN = /洗了|洗好|洗完|洗过|洗干净|洗掉|干净|烘干|晾|收回来/;
  const WORE = /穿了|穿的|戴了|背了|穿过|今天穿/;
  const NUM = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

  W.stateOf = s => {
    for (const [k, r] of [['keep', KEEP], ['dirty', DIRTY], ['clean', CLEAN], ['worn', WORE]]) { const m = r.exec(s); if (m) return { k, first: m.index <= 2 && !hasWord(s.slice(0, m.index)), word: m[0] }; }
    return null;
  };
  const hasWord = s => TW.some(w => s.toLowerCase().includes(w[0]));

  // 返回 [{text, state, ids, options, count}]；ids 为空而 options 不空表示需要选一下
  W.parse = (text, items, wornToday = []) => {
    const res = [];
    for (const sent of text.split(/[。；;\n!！?？]+/)) {
      const parts = sent.split(/[，,、\s]+|和|跟|还有|以及|但是|但|不过/).map(s => s.trim()).filter(Boolean)
        .map(s => ({ s, st: W.stateOf(s) }));
      parts.forEach((p, i) => {
        if (p.st) { p.k = p.st.k; return; }
        const prev = parts.slice(0, i).reverse().find(x => x.st), next = parts.slice(i + 1).find(x => x.st);
        p.k = (prev && prev.st.first ? prev : next || prev || { st: null }).st?.k || null;
      });
      for (const p of parts) {
        const r = match(p.s, items, p.k, wornToday);
        if (r) res.push({ text: p.s, state: p.k, ...r });
      }
    }
    return res;
  };
  function match(s, items, k, worn) {
    const low = s.toLowerCase().replace(/t\s*恤/g, 't'), all = /都|全|所有/.test(s);
    const m = /([一两二三四五六\d]+)\s*[件条双个顶副]/.exec(s), count = m ? NUM[m[1]] || +m[1] || 1 : 1;
    if (/(全部|所有|都|衣服)/.test(s) && !hasWord(low) && k) {
      const l = items.filter(i => k === 'clean' ? i.dirty > 0 : worn.includes(i.id));
      return { ids: l.map(i => i.id), options: [], all: true, count };
    }
    const named = items.filter(i => (i.brand && low.includes(i.brand.toLowerCase())) || low.replace(/\s/g, '').includes(i.name.toLowerCase().replace(/\s/g, '')));
    const tw = TW.find(w => low.includes(w[0])), cw = CW.find(w => s.includes(w[0]));
    let l = named;
    if (tw) { const f = (named.length ? named : items).filter(i => tw[1].includes(i.type)); l = f.length ? f : items.filter(i => tw[1].includes(i.type)); }
    else if (!named.length) return cw && p1(s) ? { ids: [], options: [], count } : null;
    const exact = named.filter(i => l.includes(i));
    if (exact.length) l = exact; else if (cw) l = l.filter(i => cw[1](i.color));
    if (!l.length) return { ids: [], options: [], count };
    if (l.length > 1 && !exact.length) {   // 说到了名字里的特征，例如“小熊双肩包”，就只留最像的
      const t = low.replace(/\s/g, ''), hit = i => { const n = i.name.toLowerCase().replace(/\s/g, '').replace(/t恤/g, 't'); let k = 0; for (let j = 0; j < n.length - 1; j++) if (t.includes(n.slice(j, j + 2))) k++; return k; };
      const h = l.map(hit), top = Math.max(...h); if (top) l = l.filter((_, j) => h[j] === top);
    }
    if (l.length > 1 && !all) {
      const f = l.filter(i => k === 'clean' ? i.dirty > 0 : k === 'dirty' || k === 'worn' || k === 'keep' ? worn.includes(i.id) : false);
      if (f.length) l = f; else if (k === 'dirty') { const a = l.filter(W.free); if (a.length) l = a; }
    }
    if (l.length === 1 || all) return { ids: l.map(i => i.id), options: [], all, count };
    const plain = l.filter(i => !i.brand);
    return { ids: plain.length === 1 ? [plain[0].id] : [], options: l.map(i => i.id), count };
  }
  // 从一句话猜类型和颜色，用来快速添加
  W.guess = s => {
    const low = s.toLowerCase().replace(/t\s*恤/g, 't'), tw = TW.find(w => low.includes(w[0]));
    const sw = W.SWATCHES.slice().sort((a, b) => b[0].length - a[0].length).find(x => s.includes(x[0]));
    return { type: tw ? tw[1][0] : '', color: sw ? sw[1] : '' };
  };
  const p1 = s => s.length >= 2 && !/^(今天|然后|晚上)/.test(s);

  /* ---------- 数据清洗 ---------- */
  const num = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  W.cleanItem = (id, d) => {
    if (!d || !T[d.type]) return null;
    const qty = Math.round(num(d.qty, 1, 30, 1));
    return { id, type: d.type, name: String(d.name || T[d.type].label).slice(0, 40), color: /^#[0-9a-f]{6}$/i.test(d.color) ? d.color.toLowerCase() : '#85888c',
      brand: String(d.brand || '').slice(0, 40), link: /^https?:\/\//i.test(d.link || '') ? String(d.link).slice(0, 1000) : '', qty, dirty: Math.round(num(d.dirty, 0, qty, 0)),
      wears: Math.round(num(d.wears, 0, 999, 0)), last: /^\d{4}-\d\d-\d\d$/.test(d.last) ? d.last : '', warm: num(d.warm, 0, 6, T[d.type].warm),
      pat: ['stripe', 'check'].includes(d.pat) ? d.pat : '', color2: /^#[0-9a-f]{6}$/i.test(d.color2) ? d.color2.toLowerCase() : '',
      photo: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d.photo || '') ? d.photo : '' };
  };
  W.cleanProfile = d => ({ height: num(d?.height, 140, 215, 172), weight: num(d?.weight, 35, 180, 65), body: ['m', 'f', 'n'].includes(d?.body) ? d.body : 'n', skin: Math.round(num(d?.skin, 0, 4, 1)),
    city: String(d?.city || '').slice(0, 40), time: /^\d\d:\d\d$/.test(d?.time) ? d.time : '23:00', offset: num(d?.offset, -3, 3, 0), insp: String(d?.insp || 'auto').slice(0, 30),
    occasion: W.OCCASIONS.some(o => o[0] === d?.occasion) ? d.occasion : 'daily', started: !!d?.started });
  W.cleanWeather = d => {
    if (!d) return null; const n = k => Number.isFinite(+d[k]) && d[k] !== null && d[k] !== '' ? +d[k] : null;
    if (n('high') === null || n('low') === null || Math.abs(n('high')) > 60 || Math.abs(n('low')) > 60) return null;
    return { date: String(d.date || ''), city: String(d.city || ''), high: Math.max(n('high'), n('low')), low: Math.min(n('high'), n('low')), now: n('now'), rain: n('rain'), wind: n('wind'),
      kind: ['sun', 'partly', 'cloud', 'rain', 'snow', 'fog', 'storm'].includes(d.kind) ? d.kind : 'cloud', text: String(d.text || '').slice(0, 20), src: String(d.src || '').slice(0, 300), at: String(d.at || '') };
  };
})(globalThis);
