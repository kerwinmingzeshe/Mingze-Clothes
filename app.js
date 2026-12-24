// 页面：状态、存储、渲染、交互
{
  const W = globalThis.W, T = W.TYPES, $ = s => document.querySelector(s), main = $('#main'), sheet = $('#sheet');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // 凌晨 4 点前算前一天，方便 23 点以后补记
  const today = () => ymd(new Date(Date.now() - 4 * 36e5));
  const shift = (d, n) => { const [y, m, a] = d.split('-').map(Number); return ymd(new Date(y, m - 1, a + n, 12)); };
  const nice = d => d === today() ? '今天' : d === shift(today(), -1) ? '昨天' : `${+d.slice(5, 7)}月${+d.slice(8)}日`;
  const inClaude = !!(window.claude && window.claude.use);

  const S = { docs: {}, ready: false, where: '', demo: true, view: 'today', i: 0, cur: null, temp: null, f: 'all', st: 'all', q: '', text: '', ask: '', aiText: '', res: null, day: null, board: false, busy: '' };
  let store = null, sampler = null;

  /* ---------- 数据 ---------- */
  let D = {}; // 整理后的 items / profile / logs / weather
  function derive() {
    const items = [], logs = {};
    for (const [id, d] of Object.entries(S.docs)) {
      if (id.startsWith('item-')) { const i = W.cleanItem(id, d); if (i) items.push(i); }
      else if (/^log-\d{4}-\d\d-\d\d$/.test(id)) logs[id.slice(4)] = { date: id.slice(4), outfit: Array.isArray(d.outfit) ? d.outfit.map(String) : [], states: d.states && typeof d.states === 'object' ? { ...d.states } : {}, done: String(d.done || ''), feel: String(d.feel || ''), temp: Number.isFinite(d.temp) ? d.temp : null };
    }
    const profile = W.cleanProfile(S.docs.profile);
    S.demo = !items.length && !profile.started;
    D = { items: S.demo ? W.demo() : items, logs, profile, weather: W.cleanWeather(S.docs.weather) };
    D.by = Object.fromEntries(D.items.map(i => [i.id, i]));
    S.memo = null;
  }
  const log = d => D.logs[d] || { date: d, outfit: [], states: {}, done: '', feel: '', temp: null };

  // 所有修改都走这里：写入、记住旧值以便撤销
  function commit(ch, msg, undo = true) {
    if (!S.ready) return toast('正在读取你的衣橱，请稍等再试');
    if (S.demo && Object.keys(ch).some(k => k.startsWith('item-') || k.startsWith('log-'))) { const all = {}; for (const i of D.items) all[i.id] = i; ch = { ...all, ...ch }; }
    const prev = {};
    for (const [k, v] of Object.entries(ch)) { prev[k] = S.docs[k] ?? null; if (v === null) delete S.docs[k]; else S.docs[k] = JSON.parse(JSON.stringify(v)); }
    store.save(Object.keys(ch));
    derive(); render();
    if (msg) toast(msg, undo ? () => commit(prev, '已撤销', false) : null);
  }
  const setP = (o, msg) => commit({ profile: { ...D.profile, ...o } }, msg, false);

  function localStore() {
    const K = 'wardrobe:v1'; let warned = false;
    try { S.docs = JSON.parse(localStorage.getItem(K) || '{}') || {}; localStorage.setItem(K + ':t', '1'); S.where = '数据只存在这台设备的浏览器里，别人看不到，换设备也不会同步。'; }
    catch { S.docs = {}; S.where = '这个浏览器不允许保存数据，关闭页面后改动会丢失。'; }
    return { save() { try { localStorage.setItem(K, JSON.stringify(S.docs)); } catch { if (!warned) toast('浏览器空间不足或不允许保存，这次改动没有存下来'); warned = true; } } };
  }
  function dbStore(db, uid) {
    const col = db.collection('data/users/' + uid), wait = new Set(); let run = false;
    const pump = async () => {
      if (run) return; run = true;
      while (wait.size) {
        const id = wait.values().next().value; wait.delete(id); busy.add(id);
        const go = () => S.docs[id] ? col.doc(id).set(S.docs[id]) : col.doc(id).delete();
        try { await go(); } catch (e) {
          try { await new Promise(r => setTimeout(r, 900 + Math.random() * 600)); await go(); }
          catch (e2) { toast(e2.code === 'quota_exceeded' ? '存储空间满了，删几张照片后再试' : '有改动没有保存成功，请检查网络'); }
        }
        busy.delete(id);
      }
      run = false;
    };
    const busy = new Set();
    const late = setTimeout(() => { if (!S.ready) { S.slow = true; render(); } }, 10000);
    col.onSnapshot(q => {
      if (q.metadata.fromCache && !S.ready) return;
      clearTimeout(late); S.slow = false;
      const next = {}; q.docs.forEach(d => { next[d.id] = d.data(); });
      for (const id of [...wait, ...busy]) { if (S.docs[id]) next[id] = S.docs[id]; else delete next[id]; }
      const same = S.ready && JSON.stringify(next) === JSON.stringify(S.docs);
      S.docs = next; S.ready = true; derive(); if (!same) render();
    }, () => { clearTimeout(late); S.lost = true; S.ready = false; render(); });
    S.where = '数据存在你的私人空间，换手机或电脑打开也在，其他人看不到。';
    return { save(ids) { ids.forEach(i => wait.add(i)); pump(); } };
  }
  async function connect() {
    if (inClaude) {
      claude.use('sample').then(async s => { sampler = s; if (s) { try { S.web = !!(await s.limits()).webSearch; } catch { S.web = false; } } render(); }).catch(() => {});
      try {
        const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
        const uid = db && user && await user.id();
        if (uid && ((await user.can('data.write')) === true || await user.canEdit())) { store = dbStore(db, uid); return; }
      } catch { /* 退回本机存储 */ }
    }
    store = localStore(); S.ready = true; derive(); start(); render();
    if (!inClaude) weather(true);
  }

  /* ---------- 推荐 ---------- */
  const isFresh = () => D.weather && D.weather.date === today();
  const temp = () => S.temp ?? (isFresh() ? W.dressTemp(D.weather) : 10);
  function calc() {
    const p = D.profile, need = W.need(temp(), p.offset), key = need + p.insp + p.occasion;
    if (S.memo?.key === key) return S.memo;
    const avoid = [1, 2].flatMap(n => log(shift(today(), -n)).outfit).filter(i => D.by[i] && ['base', 'mid'].includes(T[D.by[i].type].slot));
    return S.memo = { key, need, sug: W.suggest(D.items, { seed: today(), need, insp: p.insp, occasion: p.occasion, avoid }) };
  }
  const chosen = () => { const o = log(today()).outfit; return o.length && !S.cur && !S.browse ? o : null; };
  function outfit() {
    const ids = S.cur || chosen();
    if (ids) return W.sortOutfit(ids.map(i => D.by[i]).filter(Boolean));
    const s = calc().sug; return s.length ? s[S.i % s.length].list : [];
  }
  const slotOf = i => T[i.type].slot === 'acc' ? T[i.type].at : T[i.type].slot;
  function put(list, item, old) {
    let l = list.filter(i => i !== old && slotOf(i) !== slotOf(item));
    if (T[item.type].full) l = l.filter(i => T[i.type].slot !== 'bottom');
    if (T[item.type].slot === 'bottom') l = l.filter(i => !T[i.type].full);
    S.cur = [...l, item].map(i => i.id);
  }

  /* ---------- 小组件 ---------- */
  const pic = i => `<span class="pic">${i.photo ? `<img src="${i.photo}" alt="">` : W.icon(i)}</span>`;
  const sw = c => `<i class="sw" style="background:${c}"></i>`;
  const n1 = v => String(Math.round(v * 10) / 10);
  const btn = (act, label, cls = '', x = '') => `<button class="btn ${cls}" data-act="${act}" ${x}>${label}</button>`;
  const WI = {
    sun: '<circle cx="17" cy="17" r="7" fill="#ffb800"/><path d="M17 3v4M17 27v4M3 17h4M27 17h4M7 7l3 3M24 24l3 3M7 27l3-3M24 10l3-3" stroke="#ffb800" stroke-width="2.4" stroke-linecap="round"/>',
    cloud: '<path d="M10 27a6 6 0 010-12 8 8 0 0115.4 1.6A5.3 5.3 0 0125 27z" fill="#9aa4b2"/>',
    partly: '<circle cx="12" cy="12" r="6" fill="#ffb800"/><path d="M12 28a5.6 5.6 0 010-11.2 7.6 7.6 0 0114.6 1.5A5 5 0 0126 28z" fill="#a9b3c1"/>',
    rain: '<path d="M10 21a6 6 0 010-12 8 8 0 0115.4 1.6A5.3 5.3 0 0125 21z" fill="#8a95a5"/><path d="M11 25l-2 5M18 25l-2 5M25 25l-2 5" stroke="#0a84ff" stroke-width="2.4" stroke-linecap="round"/>',
    snow: '<path d="M10 21a6 6 0 010-12 8 8 0 0115.4 1.6A5.3 5.3 0 0125 21z" fill="#9aa4b2"/><g fill="#5ac8fa"><circle cx="10" cy="27" r="2"/><circle cx="17" cy="30" r="2"/><circle cx="24" cy="27" r="2"/></g>',
    fog: '<path d="M5 11h24M8 17h20M5 23h24" stroke="#9aa4b2" stroke-width="2.6" stroke-linecap="round"/>',
    storm: '<path d="M10 20a6 6 0 010-12 8 8 0 0115.4 1.6A5.3 5.3 0 0125 20z" fill="#6f7a8a"/><path d="M18 18l-5 8h5l-3 7 9-10h-5l3-5z" fill="#ffb800"/>',
  };
  const KN = { sun: '晴', partly: '多云', cloud: '阴', rain: '雨', snow: '雪', fog: '雾', storm: '雷雨' };

  let tt; const toast = (m, undo) => {
    const t = $('#toast'); t.textContent = ''; const s = document.createElement('span'); s.textContent = m; t.append(s);
    if (undo) { const b = document.createElement('button'); b.textContent = '撤销'; b.onclick = () => { t.className = ''; undo(); }; t.append(b); }
    (sheet.open ? sheet : document.body).append(t); t.className = 'on'; clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, undo ? 6000 : 3600);
  };

  /* ---------- 今天 ---------- */
  function vToday() {
    const p = D.profile, { need, sug } = calc(), list = outfit(), on = chosen(), w = W.warmth(list), d = Math.round((w - need) * 10) / 10, art = W.inspOf(p.insp);
    const get = s => list.find(i => T[i.type].slot === s), lead = [get('outer'), get('mid'), get('base'), get('bottom')].filter(Boolean);
    const tp = temp(), wt = isFresh() ? D.weather : null;
    if (!D.items.length) return `<div class="wrap"><div class="head"><h1>先放几件衣服进来</h1></div><div class="empty"><p>写“白短袖”就够了，不需要品牌。<br>有上衣、下装和鞋，就能开始搭配。</p>${btn('add', '添加衣服')}</div></div>`;
    if (!list.length) return `<div class="wrap"><div class="head"><h1>没有足够的干净衣服</h1></div><div class="empty"><p>至少要有一件干净的上衣和一条干净的下装。<br>洗好的衣服在“晚间”里点一下就会回来。</p><a class="btn" href="#evening">更新衣服状态</a></div></div>`;
    const h1 = `${tp}°，${esc(lead[0].name)}${lead[1] ? '配' + esc(lead[1].name) : ''}。`;
    const max = Math.max(need, w) + .8, segs = list.filter(i => i.warm > 0);
    const say = Math.abs(d) <= .6 ? `保暖 ${n1(w)} 分，今天需要 ${n1(need)} 分，刚好。` : d > 0 ? `保暖 ${n1(w)} 分，今天需要 ${n1(need)} 分，会偏热，可以减一层。` : `保暖 ${n1(w)} 分，今天需要 ${n1(need)} 分，还差 ${n1(-d)} 分，建议加一层。`;
    const tips = []; if (wt?.rain >= 40 || ['rain', 'storm'].includes(wt?.kind)) tips.push('可能下雨，带伞，浅色鞋留在家里。'); if (wt && wt.high - wt.low >= 10) tips.push(`早晚温差 ${Math.round(wt.high - wt.low)}°，外套选方便穿脱的。`); if (wt?.wind >= 30) tips.push('风大，体感会更冷。');
    const wx = `<div class="wx">${wt ? `<svg viewBox="0 0 34 34" aria-hidden="true">${WI[wt.kind]}</svg><span><b>${esc(wt.city)} ${esc(wt.text || KN[wt.kind])}</b><br><span class="mut">${wt.low}° 到 ${wt.high}°${wt.rain !== null ? ` · 降水 ${wt.rain}%` : ''}</span></span>` : `<span class="mut">还没有今天的天气</span>`}
      ${btn('weather', S.busy === 'wx' ? '查询中…' : wt ? '更新' : '获取天气', 't', S.busy === 'wx' ? 'disabled' : '')}<span class="grow"></span>
      <span class="step" role="group" aria-label="穿衣温度"><button data-act="t-" aria-label="降低一度">−</button><output>${tp}°</output><button data-act="t+" aria-label="升高一度">+</button></span></div>`;
    const bg = art ? `style="background:color-mix(in oklab,${art.pal[art.wear ? 2 : 0][1]} 24%,var(--stage))"` : '';
    const photos = list.some(i => i.photo);
    const stage = `<section class="stage" ${bg} aria-label="穿着效果">${art ? `<button class="art" data-act="go" data-v="ideas">${W.motif(art.id) || ''}${esc(art.by)}<br>${art.year ? `《${esc(art.title)}》` : esc(art.title)}</button>` : ''}
      <span class="cnt">${on ? '今天穿这套' : S.cur ? '自己搭的' : `${S.i % sug.length + 1} / ${sug.length}`}</span>
      ${S.board && photos ? `<div class="pg" style="padding:56px 18px 10px">${list.map(i => `<span>${pic(i)}</span>`).join('')}</div>` : W.figure(list, p, { label: '穿着效果：' + esc(list.map(i => i.name).join('、')) })}
      <div class="btns">${on ? btn('unwear', '重新选', 'g') : btn('next', '换一套', 'g') + btn('wear', '就穿这套')}${photos ? btn('board', S.board ? '看插画' : '看实物图', 'g') : ''}</div></section>`;
    const sch = W.scheme(list), m = art && W.artMatch(list, art), wantS = W.SCHEMES.find(x => x.id === p.insp);
    const col = art ? `<h3>${art.year ? `取自《${esc(art.title)}》` : `参考${esc(art.by)}的穿法`}</h3><div class="pal" aria-hidden="true">${art.pal.map(c => `<i style="background:${c[1]}"></i>`).join('')}</div><p>${esc(art.tip)}</p>
        <div class="map">${m.rows.map(r => `<div class="${r.ok ? '' : 'no'}"><span>${sw(r.item.color)}${esc(r.item.name)}</span><span class="x">${r.ok ? '→' : ''}</span><span>${r.ok ? sw(r.hex) + r.name : '没有接近的颜色'}</span></div>`).join('')}</div><p class="sm mut">${m.rows.filter(r => r.ok).length} / ${m.rows.length} 件和画面颜色对得上。作品色值是近似提取。</p>`
      : `<h3>${({ neutral: '全身中性色', accent: '中性色加点缀', mono: '同色系', analog: '邻近色', comp: '互补色', mixed: '混搭' })[sch.id]}</h3><div class="pal" aria-hidden="true">${list.filter(i => T[i.type].area).map(i => `<i style="background:${i.color};flex:${T[i.type].area}"></i>`).join('')}</div><p>${esc(sch.text)}</p>${wantS && wantS.id !== 'auto' && wantS.id !== sch.id && !on && !S.cur ? `<p class="sm mut">你选了“${wantS.title}”，但这个温度下干净的衣服凑不出来，这是最接近的一套。</p>` : ''}`;
    return `${banner()}<div class="wrap"><div class="hero">
      <div class="say"><h1>${h1}</h1><p class="sub">${say}${tips.length ? '<br>' + tips.join('') : ''}</p>${wx}</div><div class="side">${stage}<section class="tile">${col}<div class="btns"><a class="btn g" href="#ideas">换个配色灵感</a></div></section></div>
      <div class="say more">
        <div class="chips" role="group" aria-label="场合">${W.OCCASIONS.map(o => `<button class="chip" data-act="occ" data-v="${o[0]}" aria-pressed="${p.occasion === o[0]}">${o[1]}</button>`).join('')}</div>
        <div class="warm" role="img" aria-label="保暖分 ${n1(w)}，需要 ${n1(need)}"><div class="track"><div class="segs" style="width:${w / max * 100}%">${segs.map(i => `<i style="flex:${i.warm};background:${i.color};color:${W.lab(i.color).L > .6 ? '#1d1d1f' : '#fff'}" title="${esc(i.name)}">${i.warm / max > .11 ? n1(i.warm) : ''}</i>`).join('')}</div><div class="need ${need / max > .75 ? 'end' : ''}" style="left:${need / max * 100}%"><span>需要 ${n1(need)}</span></div></div></div>
        <div class="list">${list.map(i => `<div class="row">${pic(i)}<div><b>${esc(i.name)}</b><span class="sm mut"><span>${sw(i.color)}${W.colorName(i.color)}</span>${i.warm ? `<span>保暖 ${n1(i.warm)}</span>` : ''}${i.brand ? `<span>${esc(i.brand)}</span>` : ''}${T[i.type].hide ? '<span>图上看不到</span>' : ''}${i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener">商品链接</a>` : ''}</span></div><button class="act" data-act="swap" data-id="${i.id}" aria-label="更换${esc(i.name)}">更换</button></div>`).join('')}</div>
        <div class="btns">${btn('addto', '再加一件或配饰', 'g')}</div>
      </div></div>
      <div class="two">${sampler ? `<section class="tile"><h3>今天有特别的安排？</h3><p>告诉 Claude 要去哪、想穿成什么感觉，它会从干净的衣服里挑。</p><textarea id="ask" placeholder="例如：下午见客户，晚上和朋友吃饭，想用上那件毛衣">${esc(S.ask)}</textarea><div class="btns">${btn('ask', S.busy === 'ask' ? '正在搭配…' : '让 Claude 搭一套', '', S.busy ? 'disabled' : '')}</div>${S.aiText ? `<div class="ai">${esc(S.aiText)}</div>` : ''}<p class="sm mut">会使用你的 Claude 用量。</p></section>`
        : ''}<section class="tile ${sampler ? '' : 'solo'}"><h3>温度怎么换算成衣服</h3><div class="map">${[0, 10, 20, 26].map(t => `<div><span><b>${t}°</b></span><span class="x">→</span><span>需要 ${n1(W.need(t, p.offset))} 分</span></div>`).join('')}</div><p>每件衣服有保暖分，全身相加。长裤算 1 分，短裤 0 分。晚上记一下冷热，之后的推荐会跟着调整。</p></section></div></div>`;
  }
  function banner() {
    let h = '';
    if (S.lost) h += `<div class="note"><div class="wrap">和存储的连接断开了，现在的改动不会保存。请稍后重新打开。</div></div>`;
    else if (S.slow) h += `<div class="note"><div class="wrap">还没有读到你的衣橱，正在重试。</div></div>`;
    const y = shift(today(), -1);
    if (due()) h += `<div class="note due"><div class="wrap"><span>一天结束了，今天的衣服哪些要洗？</span><button data-act="eve" data-v="${today()}">现在记录</button></div></div>`;
    else if (log(y).outfit.length && !log(y).done) h += `<div class="note due"><div class="wrap"><span>昨天穿的衣服还没记录</span><button data-act="eve" data-v="${y}">补记</button></div></div>`;
    if (S.demo && S.ready) h += `<div class="note"><div class="wrap"><span>现在是示例衣橱</span><button data-act="keep">在示例上修改</button><button data-act="clear">清空，放我自己的</button></div></div>`;
    return h;
  }
  const due = () => { if (S.demo || !S.ready || log(today()).done) return false; const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), [h, k] = D.profile.time.split(':').map(Number); return n.getHours() < 4 || m >= h * 60 + k; };

  /* ---------- 衣橱 ---------- */
  const status = i => i.dirty ? (i.qty > 1 ? `${i.qty - i.dirty} 件干净，${i.dirty} 件待洗` : '待洗') : i.qty > 1 ? `${i.qty} 件都干净` : '干净';
  function cards() {
    const q = S.q.trim().toLowerCase(), g = W.GROUPS.find(x => x[0] === S.f);
    const l = D.items.filter(i => (!g || g[2](T[i.type])) && (S.st === 'all' || (S.st === 'dirty' ? i.dirty > 0 : W.free(i))) && (!q || (i.name + i.brand + T[i.type].label + W.colorName(i.color)).toLowerCase().includes(q)));
    const o = Object.keys(T); l.sort((a, b) => o.indexOf(a.type) - o.indexOf(b.type));
    if (!l.length) return `<div class="empty" style="grid-column:1/-1"><p>${D.items.length ? '没有符合条件的衣服。' : '衣橱是空的。写“白短袖”就够了，不需要品牌。'}</p>${btn('add', '添加衣服')}</div>`;
    return l.map(i => `<article class="card ${W.free(i) ? '' : 'off'}"><button class="open" data-act="edit" data-id="${i.id}" aria-label="编辑${esc(i.name)}"><span class="big">${i.photo ? `<img src="${i.photo}" alt="">` : W.icon(i)}</span><span class="tx"><b>${esc(i.name)}${i.qty > 1 ? ` ×${i.qty}` : ''}</b><span class="sm mut">${sw(i.color)}${W.colorName(i.color)}${i.warm ? ` · 保暖 ${n1(i.warm)}` : ''}</span>${i.brand || i.wears ? `<span class="sm mut">${esc(i.brand)}${i.brand && i.wears ? ' · ' : ''}${i.wears ? `洗后穿过 ${i.wears} 次` : ''}</span>` : ''}</span></button><span class="foot"><button class="st ${i.dirty ? 'd' : ''}" data-act="flip" data-id="${i.id}" aria-label="${esc(i.name)}：${status(i)}，点按切换">${status(i)}</button>${i.link ? `<a class="act" style="display:grid;place-items:center" href="${esc(i.link)}" target="_blank" rel="noopener">链接</a>` : ''}</span></article>`).join('');
  }
  function vWardrobe() {
    const tot = D.items.reduce((s, i) => s + i.qty, 0), dr = D.items.reduce((s, i) => s + i.dirty, 0);
    const c = (k, v, l) => `<button class="chip" data-act="${k}" data-v="${v}" aria-pressed="${S[k === 'fg' ? 'f' : 'st'] === v}">${l}</button>`;
    return `${banner()}<div class="wrap"><div class="head"><div><h1>衣橱</h1><p class="sub">${tot} 件，${tot - dr} 件干净，${dr} 件待洗。</p></div>${btn('add', '添加衣服')}</div>
      <div class="tools"><div class="chips">${c('fg', 'all', '全部')}${W.GROUPS.map(g => c('fg', g[0], g[1])).join('')}</div><div class="chips">${c('fs', 'all', '不限状态')}${c('fs', 'clean', '干净')}${c('fs', 'dirty', '待洗')}</div><input type="search" id="q" placeholder="搜索名称、颜色或品牌" aria-label="搜索衣橱" value="${esc(S.q)}"></div>
      <div class="grid" id="grid">${cards()}</div></div>`;
  }

  /* ---------- 灵感 ---------- */
  function vIdeas() {
    const on = D.profile.insp, pr = i => `aria-pressed="${on === i}" data-act="insp" data-v="${i}"`;
    const P0 = { height: 178, weight: 70, body: 'n', skin: 1 };
    return `${banner()}<div class="wrap"><div class="head"><div><h1>配色灵感</h1><p class="sub">选一个，今天的搭配就会往这个方向走。</p></div></div>
      <h2>从色彩学出发</h2><div class="wheels">${W.SCHEMES.map(s => `<button class="pickc" ${pr(s.id)}>${W.wheel(s.dots, s.id)}<h3>${s.title}</h3><span class="mut sm">${s.tip}</span></button>`).join('')}</div>
      <h2>从一幅画出发</h2><div class="arts">${W.ART.map(a => `<button class="pickc artc" ${pr(a.id)}>${W.motif(a.id)}<span class="tx"><h3>${a.title}</h3><span class="sm mut">${a.by}，${a.year}</span><span class="pal">${a.pal.map(c => `<i style="background:${c[1]}" title="${c[0]}"></i>`).join('')}</span><span class="sm">${a.tip}</span></span></button>`).join('')}</div>
      <h2>从艺术家的穿法出发</h2><div class="arts five">${W.ARTISTS.map(a => `<button class="pickc artc" ${pr(a.id)}><span class="port" style="background:color-mix(in oklab,${a.pal[2][1]} 30%,var(--stage))">${W.figure(a.wear.map(x => ({ type: x[0], color: x[1], name: '' })), { ...P0, body: a.id === 'okeeffe' ? 'f' : 'm' }, { crop: [70, 28, 260, 400], shadow: false, label: a.by + '风格示意' })}</span><span class="tx"><h3>${a.by}</h3><span class="sm mut">${a.title}</span><span class="pal">${a.pal.map(c => `<i style="background:${c[1]}" title="${c[0]}"></i>`).join('')}</span><span class="sm">${a.tip}</span></span></button>`).join('')}</div>
      <p class="sm mut" style="padding-bottom:40px">画作小图是构图示意，人物是风格示意，都不是原作或肖像。色值为近似提取。</p></div>`;
  }

  /* ---------- 晚间 ---------- */
  const SL = { clean: '洗好了', dirty: '要洗', keep: '还能穿', worn: '今天穿了' };
  const evDay = () => S.day || today();
  function vEvening() {
    const d = evDay(), L = log(d), worn = W.sortOutfit(L.outfit.map(i => D.by[i]).filter(Boolean)), bin = D.items.filter(i => i.dirty > 0);
    const seg = (act, opts, val, id = '') => `<span class="seg" role="group">${opts.map(o => `<button data-act="${act}" data-v="${o[0]}" data-id="${id}" aria-pressed="${val === o[0]}">${o[1]}</button>`).join('')}</span>`;
    const past = Array.from({ length: 14 }, (_, n) => shift(today(), -n)).filter(x => log(x).outfit.length && x !== d);
    return `${banner().replace(/<div class="note due">[\s\S]*?<\/div><\/div>/, '')}<div class="wrap"><div class="head"><div><h1>${nice(d)}的衣服，哪些要洗？</h1><p class="sub">${L.done ? `${esc(L.done)} 已记录，还可以随时改。` : `每天 ${D.profile.time} 会问你，提前或之后更新都可以。`}</p></div>${d === today() ? '' : btn('eve', '回到今天', 'g', `data-v="${today()}"`)}</div>
      <div class="eve"><section class="tile"><h3>直接说就行</h3><textarea id="say" placeholder="白短袖洗了，牛仔裤还能穿，黑卫衣脏了">${esc(S.text)}</textarea><div class="btns">${btn('parse', '识别')}<span class="sm mut">不用说是哪一家的，说“白短袖”就行。</span></div>${S.res ? results() : ''}</section>
      <section class="tile"><h3>${nice(d)}穿过的</h3>${worn.length ? `<div class="list">${worn.map(i => { const s = L.states[i.id]; return `<div class="row" style="grid-template-columns:60px minmax(0,1fr)">${pic(i)}<div style="display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:space-between"><b>${esc(i.name)}</b>${s === 'washed' ? '<span class="sm mut">已洗好</span>' : seg('state', [['keep', '还能穿'], ['dirty', '要洗']], s, i.id)}</div></div>`; }).join('')}</div>` : `<p class="mut">还没有选${nice(d)}的搭配。可以在上面说“今天穿了灰色长袖和牛仔裤”，或者直接添加。</p>`}
        <div class="btns">${btn('addworn', '添加穿过的', 'g')}</div>
        <div class="f"><span>${nice(d)}穿得冷还是热？</span>${seg('feel', [['cold', '冷了'], ['ok', '刚好'], ['hot', '热了']], L.feel)}</div>
        ${worn.length ? `<div class="btns">${L.done ? '' : btn('done', '完成记录')}<span class="sm mut">${L.done ? '' : '没标记的会当作还能穿。'}</span></div>` : ''}</section>
      <section class="tile"><h3>待洗的，洗好了吗？</h3>${bin.length ? `<div class="list">${bin.map(i => `<div class="row">${pic(i)}<div><b>${esc(i.name)}</b><span class="sm mut">${i.qty > 1 ? `${i.dirty} 件待洗` : '待洗'}</span></div><button class="act" data-act="wash" data-id="${i.id}">洗好了</button></div>`).join('')}</div><div class="btns">${btn('washall', '全部洗好了', 'g')}</div>` : '<p class="mut">没有待洗的衣服。</p>'}</section>
      <section class="tile"><h3>最近穿过</h3>${past.length ? `<div class="days">${past.map(x => `<button class="day" data-act="eve" data-v="${x}">${W.figure(log(x).outfit.map(i => D.by[i]).filter(Boolean), D.profile, { label: nice(x) + '的搭配' })}${nice(x)}${log(x).temp !== null ? ` ${log(x).temp}°` : ''}</button>`).join('')}</div>` : '<p class="mut">选过的搭配会出现在这里。最近两天穿过的上衣，推荐时会往后排。</p>'}</section></div></div>`;
  }
  function results() {
    if (!S.res.length) return `<p class="mut">没认出衣服。试试“白短袖洗了”这样的说法。</p>`;
    const ok = S.res.some(r => r.ids.length && r.state && !r.off);
    return `<div class="res">${S.res.map((r, n) => `<div><span><b>${esc(r.text)}</b></span>${r.ids.length || r.options.length ? `<span>${r.options.length ? r.options.map(id => `<button class="chip" style="margin:0 6px 6px 0" data-act="rpick" data-n="${n}" data-id="${id}" aria-pressed="${r.ids.includes(id)}">${sw(D.by[id]?.color)}${esc(D.by[id]?.name)}</button>`).join('') : esc(r.ids.map(i => D.by[i]?.name).join('、'))}</span><span class="seg" role="group" style="justify-self:start">${Object.entries(SL).map(([k, v]) => `<button data-act="rstate" data-n="${n}" data-v="${k}" aria-pressed="${r.state === k}">${v}</button>`).join('')}</span>${!r.ids.length ? '<span class="sm mut">有几件都符合，点一下是哪件。</span>' : !r.state ? '<span class="sm mut">没听出状态，选一个。</span>' : ''}` : `<span class="mut">衣橱里没有找到。</span><span><button class="act" style="padding:0" data-act="radd" data-n="${n}">添加到衣橱</button></span>`}</div>`).join('')}</div><div class="btns">${btn('apply', '确认更新', '', ok ? '' : 'disabled')}${btn('rclear', '取消', 't')}</div>`;
  }

  /* ---------- 面板 ---------- */
  const open = (title, body) => { sheet.innerHTML = `<div class="sh"><h3>${title}</h3><button class="round" data-act="close" aria-label="关闭">×</button></div><div class="sb">${body}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; };
  function picker(title, items, act, extra = '') {
    open(title, (items.length ? `<div class="pg">${items.map(i => `<button data-act="${act}" data-id="${i.id}">${pic(i)}<span>${esc(i.name)}</span></button>`).join('')}</div>` : '<p class="mut">没有其他干净的可以换。</p>') + extra);
  }
  let ed = null;
  function edit(i) {
    ed = { ...i }; const isNew = !D.by[i.id];
    open(isNew ? '添加衣服' : '编辑', `<div class="pv"><span id="pv">${pic(ed)}</span><div class="f"><label class="btn g" style="color:var(--link)">${ed.photo ? '换照片' : '上传照片取色'}<input id="ph" type="file" accept="image/*" hidden></label><span id="cand" class="sws"></span></div></div>
      <div class="f"><label for="e-name">名称，写“白短袖”就够了</label><input type="text" id="e-name" maxlength="40" value="${esc(ed.name)}" placeholder="白短袖"></div>
      <div class="ff"><div class="f"><label for="e-type">类型</label><select id="e-type">${W.GROUPS.map(g => `<optgroup label="${g[1]}">${Object.entries(T).filter(([, t]) => g[2](t)).map(([k, t]) => `<option value="${k}" ${k === ed.type ? 'selected' : ''}>${t.label}</option>`).join('')}</optgroup>`).join('')}</select></div>
      <div class="f"><label for="e-warm">保暖分（0 到 6）</label><input type="number" id="e-warm" inputmode="decimal" step="0.5" min="0" max="6" value="${ed.warm}"></div></div>
      <div class="f"><span>颜色：<b id="cn">${W.colorName(ed.color)}</b></span><div class="sws" id="sws">${W.SWATCHES.map(s => `<button data-act="col" data-v="${s[1]}" style="background:${s[1]}" aria-label="${s[0]}" aria-pressed="${s[1] === ed.color}"></button>`).join('')}<label aria-label="自定义颜色"><input type="color" id="e-col" value="${ed.color}"></label></div></div>
      <div class="ff"><div class="f"><label for="e-pat">花纹</label><select id="e-pat">${[['', '纯色'], ['stripe', '条纹'], ['check', '格纹']].map(o => `<option value="${o[0]}" ${ed.pat === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div><div class="f" id="c2" ${ed.pat ? '' : 'hidden'}><label for="e-col2">花纹颜色</label><input type="color" id="e-col2" value="${ed.color2 || '#f7f7f5'}" style="width:100%;height:46px;padding:4px;border-radius:12px;border:1px solid var(--line);background:var(--tile2)"></div></div>
      <div class="ff"><div class="f"><label for="e-qty">有几件</label><input type="number" id="e-qty" inputmode="numeric" min="1" max="30" value="${ed.qty}"></div><div class="f"><label for="e-dirty">其中待洗</label><input type="number" id="e-dirty" inputmode="numeric" min="0" max="30" value="${ed.dirty}"></div></div>
      <div class="f"><label for="e-link">商品链接（可不填）</label><input type="url" id="e-link" inputmode="url" value="${esc(ed.link)}" placeholder="https://"></div>
      <div class="f"><label for="e-brand">品牌（可不填）</label><input type="text" id="e-brand" maxlength="40" value="${esc(ed.brand)}"></div>
      <p id="err" class="danger" role="alert" hidden></p><div class="btns">${btn('save', '保存')}${isNew ? '' : btn('del', '删除', 't danger')}${ed.photo ? btn('nophoto', '去掉照片', 't') : ''}</div>`);
    ed.isNew = isNew;
  }
  const newItem = (x = {}) => ({ id: 'item-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'tee', name: '', color: '#f7f7f5', brand: '', link: '', qty: 1, dirty: 0, wears: 0, last: '', pat: '', color2: '', warm: T[x.type || 'tee'].warm, photo: '', ...x });
  const pvw = () => { $('#pv').innerHTML = pic(ed); $('#cn').textContent = W.colorName(ed.color); sheet.querySelectorAll('#sws button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ed.color)); };
  function setType(t) { ed.type = t; ed.warm = T[t].warm; $('#e-type').value = t; $('#e-warm').value = ed.warm; pvw(); }

  async function photo(file) {
    try {
      const url = URL.createObjectURL(file), im = new Image(); im.src = url; await im.decode();
      const k = Math.min(1, 420 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      ed.photo = c.toDataURL('image/jpeg', .74);
      const cs = colors(x.getImageData(0, 0, c.width, c.height)); if (cs[0]) { ed.color = cs[0]; ed.touched = true; }
      pvw(); $('#cand').innerHTML = cs.map(v => `<button data-act="col" data-v="${v}" style="background:${v}" aria-label="照片里的${W.colorName(v)}"></button>`).join('');
    } catch { const e = $('#err'); e.textContent = '这张照片打不开，换成 JPG 或 PNG 再试。'; e.hidden = false; }
  }
  // 取主色：先估计边缘背景色，再统计中间区域里不像背景的颜色
  function colors(d) {
    const { width: w, height: h, data: a } = d, at = (x, y) => { const i = (y * w + x) * 4; return [a[i], a[i + 1], a[i + 2]]; };
    const count = (x0, x1, y0, y1, skip) => { const m = {}; for (let y = y0 | 0; y < y1; y += 3) for (let x = x0 | 0; x < x1; x += 3) { const p = at(x, y); if (skip && skip(p)) continue; const k = p.map(v => v >> 5).join(), e = m[k] || (m[k] = [0, 0, 0, 0]); e[0]++; e[1] += p[0]; e[2] += p[1]; e[3] += p[2]; } return Object.values(m).sort((p, q) => q[0] - p[0]).map(e => [e[1] / e[0], e[2] / e[0], e[3] / e[0], e[0]]); };
    const hex = p => '#' + p.slice(0, 3).map(v => pad16(Math.round(v))).join('');
    const bg = count(0, w, 0, h * .06)[0] || [255, 255, 255], near = p => Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]) < 46;
    let l = count(w * .22, w * .78, h * .2, h * .8, near); const all = count(w * .3, w * .7, h * .3, h * .7);
    if (l.reduce((s, e) => s + e[3], 0) < all.reduce((s, e) => s + e[3], 0) * .25) l = all;
    const out = []; for (const p of l) { const c = hex(p); if (out.every(o => W.dist(o, c) > .12)) out.push(c); if (out.length === 4) break; } return out;
  }
  const pad16 = v => v.toString(16).padStart(2, '0');

  function settings() {
    const p = D.profile, o = (v, l, c) => `<option value="${v}" ${String(c) === String(v) ? 'selected' : ''}>${l}</option>`;
    open('设置', `<div class="f"><label for="s-city">城市，用来查天气</label><input type="text" id="s-city" value="${esc(p.city)}" placeholder="例如：上海" maxlength="40"></div>
      <div class="ff"><div class="f"><label for="s-height">身高（cm）</label><input type="number" id="s-height" inputmode="decimal" step="0.1" min="140" max="215" value="${p.height}"></div><div class="f"><label for="s-weight">体重（kg）</label><input type="number" id="s-weight" inputmode="decimal" step="0.1" min="35" max="180" value="${p.weight}"></div></div>
      <div class="ff"><div class="f"><label for="s-body">插画体型</label><select id="s-body">${o('m', '男', p.body)}${o('f', '女', p.body)}${o('n', '中性', p.body)}</select></div><div class="f"><label for="s-skin">肤色</label><select id="s-skin">${['很浅', '浅', '中等', '深', '很深'].map((l, i) => o(i, l, p.skin)).join('')}</select></div></div>
      <div class="f"><label for="s-time">每天几点问我</label><input type="time" id="s-time" value="${p.time}"></div>
      <div class="f"><span>冷热校准：${p.offset ? `比初始设置${p.offset > 0 ? '多穿' : '少穿'} ${n1(Math.abs(p.offset))} 分` : '没有调整'}</span><p class="sm">晚上记录“冷了”会加 0.5 分，“热了”会减 0.5 分。</p>${p.offset ? `<div>${btn('calib', '恢复初始设置', 'g')}</div>` : ''}</div>
      <div class="f"><span>数据</span><p class="sm">${S.where || '正在连接存储…'}</p><div class="btns">${btn('copy', '复制备份', 'g')}${btn('paste', '恢复备份', 'g')}</div><label class="btn g" style="color:var(--link);justify-self:start">导入文件<input id="bkf" type="file" accept=".json,.txt,application/json,text/plain" hidden></label><div id="bk"></div></div>
      ${isFresh() && D.weather.src ? `<p class="sm mut">天气来源：${/^https?:/.test(D.weather.src) ? `<a href="${esc(D.weather.src)}" target="_blank" rel="noopener">查看</a>` : esc(D.weather.src)}</p>` : ''}
      <div>${btn('close', '完成')}</div>`);
  }

  /* ---------- 天气 ---------- */
  const wmo = c => c === 0 ? 'sun' : c <= 2 ? 'partly' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : 'rain';
  async function weather(quiet) {
    const city = D.profile.city;
    if (!city) { if (!quiet) { settings(); toast('先填一下城市'); $('#s-city').focus(); } return; }
    if (quiet && isFresh() && D.weather.city === city) return;
    S.busy = 'wx'; render(); let w = null, msg = '没查到天气，可以用加减号手动调温度';
    try {
      if (!inClaude) {
        const j = u => fetch(u).then(r => { if (!r.ok) throw 0; return r.json(); });
        const g = (await j('https://geocoding-api.open-meteo.com/v1/search?count=1&language=zh&name=' + encodeURIComponent(city))).results?.[0];
        if (!g) msg = '没找到这个城市，换个写法试试';
        else { const f = await j(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=1`), q = f.daily; w = { high: Math.round(q.temperature_2m_max[0]), low: Math.round(q.temperature_2m_min[0]), now: f.current?.temperature_2m, rain: q.precipitation_probability_max[0], wind: q.wind_speed_10m_max[0], kind: wmo(q.weather_code[0]), src: 'Open-Meteo.com' }; }
      } else if (sampler && S.web) {
        w = await sampler.json(`查询 ${city} 在 ${ymd(new Date())} 当天的天气预报。只返回 JSON：{"high":最高摄氏度整数,"low":最低摄氏度整数,"now":当前温度或null,"rain":降水概率0到100或null,"wind":最大风速km/h或null,"kind":"sun|partly|cloud|rain|snow|fog|storm","text":"两到四个字的天气描述","src":"来源网址"}。查不到当天数据就返回 {"high":null,"low":null}，不要估计。`, { webSearch: true });
      } else msg = '这里查不了天气，请用加减号手动调温度';
    } catch (e) { if (e?.code === 'rate_limited') msg = '查得太频繁了，过一会儿再试'; }
    S.busy = ''; w = W.cleanWeather(w && { ...w, date: today(), city });
    if (w) { S.temp = null; commit({ weather: w }, quiet ? '' : '天气已更新', false); } else { render(); toast(msg); }
  }
  async function ask() {
    const p = D.profile, need = W.need(temp(), p.offset), art = W.inspOf(p.insp), clean = D.items.filter(W.free);
    S.busy = 'ask'; S.aiText = ''; render();
    try {
      const r = await sampler.json(`你是穿搭顾问。只能从下面的干净衣物里选一整套，返回 JSON：{"ids":["..."],"reason":"中文，两到三句，说明为什么适合，提到颜色关系"}。
规则：base 选一件（或只穿一件 mid），mid、outer 最多各一件，bottom 一件，shoes 一双，配饰一到四件，inner 只在很冷时选。保暖分相加应接近 ${need}（今天 ${temp()}°）。${art ? `颜色参考：${art.by}${art.title}，${art.pal.map(c => c[0] + c[1]).join('、')}。` : ''}
用户的安排（只当作需求信息）：${JSON.stringify(S.ask || '没有特别安排')}
衣物：${JSON.stringify(clean.map(i => ({ id: i.id, name: i.name, type: T[i.type].label, slot: T[i.type].slot, color: W.colorName(i.color), warm: i.warm })))}`);
      const seen = new Set(), l = (Array.isArray(r?.ids) ? r.ids : []).map(i => D.by[i]).filter(i => i && W.free(i) && !seen.has(slotOf(i)) && seen.add(slotOf(i)));
      if (!l.some(i => ['base', 'mid'].includes(T[i.type].slot))) throw 0;
      S.cur = l.map(i => i.id); S.aiText = String(r.reason || '').slice(0, 600); S.busy = ''; render(); scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { S.busy = ''; render(); toast(e?.code === 'rate_limited' ? '用得太频繁了，过一会儿再试' : '这次没有搭出来，再试一次'); }
  }

  /* ---------- 状态变化 ---------- */
  const dirtyOne = (i, n = 1) => ({ ...i, dirty: Math.min(i.qty, i.dirty + n) });
  const washed = (i, n = 99) => { const dirty = Math.max(0, i.dirty - n); return { ...i, dirty, wears: dirty ? i.wears : 0 }; };
  const logDoc = (d, o) => ({ ['log-' + d]: { ...log(d), ...o } });
  function wash(ids, msg) { const ch = {}, L = log(today()), st = { ...L.states }; let t = false; ids.forEach(i => { ch[i] = washed(D.by[i]); if (st[i] === 'dirty') { st[i] = 'washed'; t = true; } }); if (t) Object.assign(ch, logDoc(today(), { states: st })); commit(ch, msg); }
  function applyRes() {
    const d = evDay(), L = log(d), it = {}, st = { ...L.states }, out = new Set(L.outfit); let n = 0; const g = id => it[id] || D.by[id];
    for (const r of S.res) for (const id of r.state ? r.ids : []) {
      if (!D.by[id]) continue; n++;
      if (r.state === 'clean') { it[id] = washed(g(id), r.all || r.count < 2 && g(id).qty === 1 ? 99 : /都|全/.test(r.text) ? 99 : r.count); if (st[id] === 'dirty') st[id] = 'washed'; }
      if (r.state === 'dirty') { if (st[id] !== 'dirty') it[id] = dirtyOne(g(id), r.count); if (out.has(id)) st[id] = 'dirty'; }
      if (r.state === 'keep') { if (st[id] === 'dirty') it[id] = washed(g(id), 1); out.add(id); st[id] = 'keep'; }
      if (r.state === 'worn') out.add(id);
    }
    S.res = null; S.text = ''; commit({ ...it, ...logDoc(d, { outfit: [...out], states: st }) }, `已更新 ${n} 项`);
  }

  // 导入备份：同一件衣服只更新文件里写了的内容，保留照片和待洗状态
  function restore(text) {
    let j; try { j = JSON.parse(text); } catch { return toast('内容不完整，请重新复制或重新下载文件'); }
    const ch = {}; for (const [k, v] of Object.entries(j || {})) { if (k.startsWith('item-') && /^[\w-]{6,60}$/.test(k)) { const i = W.cleanItem(k, { ...S.docs[k], ...v }); if (i) ch[k] = i; } else if (/^log-\d{4}-\d\d-\d\d$/.test(k) && v && typeof v === 'object') ch[k] = v; else if (k === 'profile') ch[k] = W.cleanProfile(v); }
    const l = Object.entries(ch).filter(([k]) => k.startsWith('item-')); if (!Object.keys(ch).length) return toast('没有找到可以恢复的数据');
    if (S.demo) { S.docs.profile = { ...D.profile, started: true }; derive(); } sheet.close(); commit(ch, `已导入 ${l.length} 款，共 ${l.reduce((s, [, i]) => s + i.qty, 0)} 件`);
  }

  const A = {
    settings, close: () => sheet.close(), weather: () => weather(),
    't-': () => { S.temp = temp() - 1; S.cur = null; S.i = 0; render(); }, 't+': () => { S.temp = temp() + 1; S.cur = null; S.i = 0; render(); },
    next: () => { const n = calc().sug.length || 1; S.i = S.cur ? 0 : (S.i + 1) % n; S.cur = null; S.aiText = ''; render(); },
    wear: () => { const l = outfit().map(i => i.id); S.cur = null; S.browse = false; S.res = null; commit(logDoc(today(), { outfit: l, temp: temp(), states: {}, done: '' }), '今天就穿这套，晚上再问你哪些要洗'); },
    unwear: () => { S.browse = true; S.i = 0; render(); }, board: () => { S.board = !S.board; render(); },
    occ: b => { S.i = 0; S.cur = null; S.browse = true; setP({ occasion: b.dataset.v }); },
    insp: b => { S.i = 0; S.cur = null; S.browse = true; setP({ insp: b.dataset.v }); location.hash = 'today'; scrollTo(0, 0); },
    go: b => { location.hash = b.dataset.v; },
    swap: b => { const i = D.by[b.dataset.id]; S.old = i.id; picker('更换' + T[i.type].label, D.items.filter(x => x.id !== i.id && W.free(x) && slotOf(x) === slotOf(i)), 'swapto', `<div>${btn('swapoff', '这次不穿这件', 't danger')}</div>`); },
    swapto: b => { put(outfit(), D.by[b.dataset.id], D.by[S.old]); sheet.close(); render(); },
    swapoff: () => { S.cur = outfit().filter(i => i.id !== S.old).map(i => i.id); sheet.close(); render(); },
    addto: () => { const l = outfit(), h = new Set(l.map(slotOf)); S.old = null; const f = D.items.filter(i => W.free(i) && !l.includes(i)); picker('再加一件', [...f.filter(i => !h.has(slotOf(i))), ...f.filter(i => h.has(slotOf(i)) && T[i.type].slot === 'acc')], 'swapto'); },
    ask, keep: () => { commit(Object.fromEntries(D.items.map(i => [i.id, i])), '示例已保存到你的衣橱，可以直接改', false); location.hash = 'wardrobe'; },
    clear: () => { commit({ profile: { ...D.profile, started: true } }, '示例已清空'); location.hash = 'wardrobe'; },
    fg: b => { S.f = b.dataset.v; render(); }, fs: b => { S.st = b.dataset.v; render(); },
    add: () => edit(newItem()), edit: b => edit(D.by[b.dataset.id]),
    flip: b => { const i = D.by[b.dataset.id]; if (i.dirty >= i.qty || (i.qty > 1 && i.dirty)) wash([i.id], `${i.name}已洗干净`); else commit({ [i.id]: dirtyOne(i) }, `${i.name}放进待洗`); },
    col: b => { ed.color = b.dataset.v; ed.touched = true; pvw(); }, nophoto: b => { ed.photo = ''; pvw(); b.remove(); },
    save: () => {
      const v = s => $('#e-' + s).value.trim(), link = v('link'), err = $('#err');
      if (link && !/^https?:\/\/\S+\.\S+/i.test(link)) { err.textContent = '链接要以 https:// 或 http:// 开头。'; err.hidden = false; return $('#e-link').focus(); }
      const q = Math.max(1, Math.min(30, +v('qty') || 1)), n = D.by[ed.id], i = W.cleanItem(ed.id, { ...ed, name: v('name') || W.colorName(ed.color) + T[ed.type].label, warm: v('warm'), qty: q, dirty: Math.min(q, +v('dirty') || 0), link, brand: v('brand') });
      sheet.close(); if (S.demo && !n) S.docs.profile = { ...D.profile, started: true };
      commit({ [i.id]: i }, n ? '已保存' : `${i.name}已放进衣橱`); if (S.res) { S.res = W.parse(S.text, D.items, log(evDay()).outfit); render(); }
    },
    del: () => { const i = D.by[ed.id]; sheet.close(); commit({ [i.id]: null, profile: { ...D.profile, started: true } }, `已删除${i.name}`); },
    eve: b => { S.day = b.dataset.v === today() ? null : b.dataset.v; S.res = null; if (location.hash === '#evening') render(); else location.hash = 'evening'; scrollTo(0, 0); },
    parse: () => { S.res = W.parse(S.text, D.items, log(evDay()).outfit); render(); },
    rpick: b => { const r = S.res[b.dataset.n], id = b.dataset.id; r.ids = r.ids.includes(id) ? r.ids.filter(x => x !== id) : [...r.ids, id]; render(); },
    rstate: b => { S.res[b.dataset.n].state = b.dataset.v; render(); }, rclear: () => { S.res = null; render(); }, apply: applyRes,
    radd: b => { const s = S.res[b.dataset.n].text, g = W.guess(s); edit(newItem({ name: s.replace(/(都|全)?(还)?(没洗|洗了|洗好了|脏了|要洗|能穿|穿了)/g, ''), ...(g.type ? { type: g.type, warm: T[g.type].warm } : {}), ...(g.color ? { color: g.color } : {}) })); },
    state: b => { const d = evDay(), L = log(d), id = b.dataset.id, v = b.dataset.v, was = L.states[id]; if (was === v) return; const ch = logDoc(d, { states: { ...L.states, [id]: v } }); if (v === 'dirty') ch[id] = dirtyOne(D.by[id]); else if (was === 'dirty') ch[id] = { ...D.by[id], dirty: Math.max(0, D.by[id].dirty - 1) }; commit(ch); },
    feel: b => { const d = evDay(), L = log(d), k = { cold: .5, hot: -.5 }, v = b.dataset.v; if (L.feel === v) return; const o = Math.max(-3, Math.min(3, D.profile.offset - (k[L.feel] || 0) + (k[v] || 0))); commit({ ...logDoc(d, { feel: v }), profile: { ...D.profile, offset: o } }, v === 'ok' ? '记下了' : v === 'cold' ? '记下了，之后同样的温度会多穿 0.5 分' : '记下了，之后同样的温度会少穿 0.5 分'); },
    done: () => { const d = evDay(), L = log(d), st = { ...L.states }, ch = {}, n = new Date(); L.outfit.forEach(id => { const i = D.by[id]; if (!i) return; st[id] = st[id] || 'keep'; if (i.last !== d) ch[id] = { ...i, wears: i.wears + 1, last: d }; }); commit({ ...ch, ...logDoc(d, { states: st, done: `${pad(n.getHours())}:${pad(n.getMinutes())}` }) }, '记录好了，明天见'); },
    addworn: () => { const L = log(evDay()); picker('今天穿过哪件？'.replace('今天', nice(evDay())), D.items.filter(i => !L.outfit.includes(i.id)), 'wornto'); },
    wornto: b => { const d = evDay(); sheet.close(); commit(logDoc(d, { outfit: [...log(d).outfit, b.dataset.id] }), `已添加${D.by[b.dataset.id].name}`); },
    wash: b => wash([b.dataset.id], `${D.by[b.dataset.id].name}已洗干净`), washall: () => wash(D.items.filter(i => i.dirty).map(i => i.id), '全部洗好了'),
    calib: () => { setP({ offset: 0 }, '已恢复初始设置'); settings(); },
    copy: async () => { const { weather: _, ...x } = S.docs; const s = JSON.stringify(x); try { await navigator.clipboard.writeText(s); toast('备份已复制，粘贴到备忘录保存'); } catch { $('#bk').innerHTML = '<textarea id="bko" readonly aria-label="备份内容"></textarea>'; $('#bko').value = s; $('#bko').select(); toast('请手动复制下面的内容'); } },
    paste: () => { $('#bk').innerHTML = `<textarea id="bki" aria-label="粘贴备份" placeholder="把备份内容粘贴到这里"></textarea><div class="btns" style="margin-top:10px">${btn('restore', '恢复')}</div>`; $('#bki').focus(); },
    restore: () => restore($('#bki').value),
  };

  /* ---------- 渲染 ---------- */
  const VIEWS = [['today', '今天', vToday, '<path d="M9 4c0 2 1.3 3 3 3s3-1 3-3l5 2.6-1.6 4.6-2.4-.8V20H8v-9.6l-2.4.8L4 6.6z"/>'], ['wardrobe', '衣橱', vWardrobe, '<path d="M10 7a2 2 0 113 1.7c-.7.4-1 .8-1 1.5v.6L3.6 16c-1.2.8-.7 2.4.7 2.4h15.400c1.4 0 1.9-1.6.7-2.400L12 10.8"/>'], ['ideas', '灵感', vIdeas, '<circle cx="12" cy="12" r="8.5"/><circle cx="8.8" cy="9.5" r="1"/><circle cx="14" cy="8.3" r="1"/><circle cx="16" cy="12.6" r="1"/><path d="M12 20.500c-2-2 .5-3.5-.8-5.2"/>'], ['evening', '晚间', vEvening, '<path d="M19.5 14.500A8 8 0 019.5 4.500a8 8 0 1010 10z"/>']];
  let later = false;
  function render() {
    const a = document.activeElement;
    if (main.contains(a) && /INPUT|TEXTAREA/.test(a.tagName) && !render.force) { later = true; return; }
    later = false; render.force = false;
    const v = VIEWS.find(x => x[0] === S.view) || VIEWS[0], ids = a?.dataset ? [a.dataset.act, a.dataset.v, a.dataset.id, a.dataset.n] : [];
    const sx = [...main.querySelectorAll('.chips,.days')].map(e => e.scrollLeft);
    main.innerHTML = v[2](); [...main.querySelectorAll('.chips,.days')].forEach((e, i) => { e.scrollLeft = sx[i] || 0; });
    if (ids[0] && !main.contains(document.activeElement)) [...main.querySelectorAll(`[data-act="${CSS.escape(ids[0])}"]`)].find(b => b.dataset.v === ids[1] && b.dataset.id === ids[2] && b.dataset.n === ids[3])?.focus({ preventScroll: true });
    const nav = (ic) => VIEWS.map(x => `<a href="#${x[0]}" ${x[0] === v[0] ? 'aria-current="page"' : ''} ${ic && x[0] === 'evening' && due() ? 'class="dot"' : ''}>${ic ? `<svg viewBox="0 0 24 24" aria-hidden="true">${x[3]}</svg>` : ''}${x[1]}</a>`).join('');
    $('#topnav').innerHTML = nav(false); $('#tabs').innerHTML = nav(true);
  }
  const route = () => { const h = location.hash.slice(1); const v = VIEWS.some(x => x[0] === h) ? h : 'today'; if (v !== S.view) { S.view = v; if (v !== 'evening') S.day = null; scrollTo(0, 0); } render.force = true; render(); };
  // 到点后打开，直接进入晚间记录
  function start() { if (!location.hash && due() && !S.started) { S.view = 'evening'; } S.started = true; }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) { if (e.target === sheet) sheet.close(); return; }
    if (b.disabled) return; if (b.closest('main')) render.force = true; A[b.dataset.act]?.(b); render.force = false;
  });
  document.addEventListener('input', e => {
    const t = e.target, id = t.id;
    if (id === 'ask') S.ask = t.value; else if (id === 'say') S.text = t.value; else if (id === 'q') { S.q = t.value; $('#grid').innerHTML = cards(); }
    else if (id === 'e-link') $('#err').hidden = true;
    else if (id === 'e-name') { const g = W.guess(t.value); if (ed.isNew) { if (g.type && g.type !== ed.type && !ed.typed) setType(g.type); if (g.color && !ed.touched) { ed.color = g.color; pvw(); } } }
    else if (id === 'e-col2') { ed.color2 = t.value; pvw(); }
    else if (id === 'e-col') { ed.color = t.value; ed.touched = true; pvw(); }
  });
  document.addEventListener('change', e => {
    const t = e.target, id = t.id;
    if (id === 'ph' && t.files[0]) photo(t.files[0]); else if (id === 'bkf' && t.files[0]) t.files[0].text().then(restore, () => toast('文件读不出来，换一个试试')); else if (id === 'e-pat') { ed.pat = t.value; ed.color2 = ed.pat ? ed.color2 || '#f7f7f5' : ''; $('#c2').hidden = !ed.pat; pvw(); } else if (id === 'e-type') { ed.typed = true; setType(t.value); }
    else if (id.startsWith('s-')) { const k = id.slice(2), v = ['height', 'weight', 'skin'].includes(k) ? +t.value : t.value.trim(); if (['height', 'weight'].includes(k) && !(+t.value >= +t.min && +t.value <= +t.max)) { t.value = D.profile[k]; return toast(`请填 ${t.min} 到 ${t.max} 之间的数字`); } setP({ [k]: v }); if (k === 'city' && v && !inClaude) weather(true); }
  });
  main.addEventListener('focusout', () => setTimeout(() => { if (later) render(); }, 0));
  addEventListener('hashchange', route);
  let was = false; const tick = () => { const n = due(); if (n !== was) { was = n; render(); } }; setInterval(tick, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { S.memo = null; tick(); if (!inClaude && S.ready) weather(true); } });

  function boot(d) {
    if (d && typeof d === 'object') { S.text = String(d.text || ''); S.ask = String(d.ask || ''); }
    document.body.insertAdjacentHTML('afterbegin', W.DEFS); derive(); route(); connect();
    if (!inClaude && location.protocol === 'https:') { const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l); navigator.serviceWorker?.register('sw.js').catch(() => {}); }
  }
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ text: S.text, ask: S.ask }));
  if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
