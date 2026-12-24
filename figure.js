// 试穿插画：按身高、体重、体型画人物，再按颜色和款式一层层穿上。
(function (g) {
  const W = g.W, T = W.TYPES, R = n => Math.round(n * 10) / 10;
  const SKIN = ['#f6d9c4', '#ecc3a3', '#d9a47e', '#a9714c', '#6d4530'];
  W.SKIN = SKIN;

  const shade = (hex, k) => { const v = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); return `rgb(${f(v >> 16)},${f(v >> 8 & 255)},${f(v & 255)})`; };
  const shade6 = hex => '#' + [1, 3, 5].map(k => Math.round(parseInt(hex.slice(k, k + 2), 16) * .72).toString(16).padStart(2, '0')).join('');
  const dark = hex => W.lab(hex).L < .45;
  const edge = hex => dark(hex) ? shade(hex, .26) : shade(hex, -.24);   // 缝线、轮廓
  const soft = hex => dark(hex) ? shade(hex, .13) : shade(hex, -.11);   // 褶皱

  // 沿中心线生成粗细变化的管状路径：pts = [[x,y,宽],...]
  function tube(pts) {
    const L = [], Q = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, h = p[2] / 2;
      L.push([p[0] - dy / n * h, p[1] + dx / n * h]); Q.push([p[0] + dy / n * h, p[1] - dx / n * h]);
    });
    return 'M' + L[0].map(R) + curve(L) + 'L' + Q[Q.length - 1].map(R) + curve(Q.reverse()) + 'Z';
  }
  function curve(P) {
    let s = '';
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
      s += `C${R(b[0] + (c[0] - a[0]) / 6)} ${R(b[1] + (c[1] - a[1]) / 6)} ${R(c[0] - (d[0] - b[0]) / 6)} ${R(c[1] - (d[1] - b[1]) / 6)} ${R(c[0])} ${R(c[1])}`;
    }
    return s;
  }
  const poly = P => 'M' + P[0].map(R) + curve(P) + 'Z';
  const line = (d, c, w = 1.6, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  // 条纹、格纹：画某一件时临时生效，领子和口袋保持纯色
  let PAT = '', FOOT = SKIN[1];
  const draw = (G, i, o) => {
    if (!i.pat || !i.color2) return D[i.type](G, i.color, o);
    PAT = `pt-${i.pat}-${i.color2.slice(1)}`;
    const def = i.pat === 'stripe' ? `<pattern id="${PAT}" width="40" height="26" patternUnits="userSpaceOnUse"><rect width="40" height="8" fill="${i.color2}"/></pattern>`
      : `<pattern id="${PAT}" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 4H22M4 0V22" stroke="${i.color2}" stroke-width="7" opacity=".6"/><path d="M0 15H22M15 0V22" stroke="${i.color2}" stroke-width="1.6" opacity=".8"/></pattern>`;
    const s = `<defs>${def}</defs>` + D[i.type](G, i.color, o); PAT = ''; return s;
  };
  // 布料：底色 + 体积光 + 细轮廓
  const cloth = (d, c, sh = 'shT') => `<path d="${d}" fill="${c}" stroke="${edge(c)}" stroke-width="1.1" stroke-linejoin="round"/>${PAT && sh !== 'shV' ? `<path d="${d}" fill="url(#${PAT})"/>` : ''}<path d="${d}" fill="url(#${sh})"/>`;

  W.DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="shT" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".2"/><stop offset=".24" stop-color="#000" stop-opacity=".03"/><stop offset=".42" stop-color="#fff" stop-opacity=".09"/><stop offset=".7" stop-color="#000" stop-opacity=".03"/><stop offset="1" stop-color="#000" stop-opacity=".24"/></linearGradient>
    <linearGradient id="shL" x1="0" x2="1" y1="0" y2=".08"><stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset=".4" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
    <linearGradient id="shV" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
  </defs></svg>`;

  function geom(p) {
    const m = p.body === 'm', f = p.body === 'f';
    const h = 800 + Math.max(-45, Math.min(45, (p.height - 175) * 1.6)), top = 862 - h;
    const hc = 7.45 + (p.height - 170) / 42 * .55, hd = h / hc;
    const k = Math.max(.86, Math.min(1.4, Math.sqrt(p.weight / (p.height / 100) ** 2 / 22)));
    const y = q => top + q * h, cx = 200;
    return {
      p, m, f, h, top, hd, k, y, cx, u: h / 840,
      hw: hd * .36, chin: top + hd, neck: hd * (m ? .235 : f ? .175 : .205) * (.6 + .4 * k),
      S: h * (m ? .121 : f ? .1 : .11) * (.55 + .45 * k), Wa: h * (m ? .082 : f ? .066 : .074) * k, Hp: h * (m ? .09 : f ? .096 : .092) * (.35 + .65 * k),
      arm: h * (m ? .05 : f ? .039 : .044) * k, leg: h * (m ? .088 : f ? .086 : .086) * (.4 + .6 * k),
      sy: y(.176), crotch: y(.505), knee: y(.73), ankle: y(.945),
    };
  }
  // 手臂中心线；s=±1；to 为袖口位置 0~1；ease 为宽松量
  function arm(G, s, to = 1, ease = 0, cuff = 0) {
    const P = [[G.S - G.arm * .62, .188, .5], [G.S - G.arm * .3, .222, .98], [G.S + G.arm * .06, .345, .8], [G.S + G.arm * .14, .42, .66], [G.S + G.arm * .1, .49, .47]];
    const e = .19 + .3 * to, out = P.filter(q => q[1] < e - .012);
    const j = P.findIndex(q => q[1] >= e - .0001), a = P[Math.max(0, j - 1)], b = P[j < 0 ? 4 : j], t = Math.min(1, (e - a[1]) / (b[1] - a[1] || 1));
    out.push(a[1] === b[1] ? b : a.map((v, i) => v + (b[i] - v) * t));
    return out.map((q, i) => [G.cx + s * (q[0] + (i > 1 ? ease * .2 : i ? -ease * .02 : -ease * .2)), G.y(q[1]), G.arm * q[2] + ease * (i === 0 ? .2 : i === 1 ? .8 : 1) - (i === out.length - 1 ? cuff : 0)]);
  }
  // 躯干外轮廓
  function torso(G, o) {
    const { cx, y } = G, e = o.ease, S = G.S + (o.drop || 0), nw = G.neck + (o.neck || 3), ny = y(.158) - (o.up || 0), hy = y(o.hem);
    const ay = y(.262), wa = Math.max(G.Wa + e, (o.box || 0) * S), hw = Math.max(G.Hp + e * .75, (o.box || 0) * S) + (o.flare || 0), ax = S - G.arm * .42 + e * .3;
    const side = s => [[cx + s * S, G.sy + 21], [cx + s * ax, ay], [cx + s * wa, y(.385)], [cx + s * hw, Math.min(hy, y(.5))], ...(o.hem > .53 ? [[cx + s * (hw + (o.flare || 0)), hy]] : [])];
    const r = side(1), l = side(-1);
    if (o.hem <= .53) { r[r.length - 1][1] = hy; l[l.length - 1][1] = hy; }
    const sh = s => `${R(cx + s * (nw + 12))} ${R(ny + 9)} ${R(cx + s * (S - 13))} ${R(G.sy - 5)}`;
    return {
      nw, ny, hy, S, hw: r[r.length - 1][0] - cx, r, l,
      d: `M${R(cx - nw)} ${R(ny)}C${sh(-1)} ${l[0].map(R).join(' ')}${curve(l)}Q${cx} ${R(hy + (o.dip ?? 9))} ${R(r[r.length - 1][0])} ${R(hy)}${curve(r.slice().reverse())}C${R(cx + S - 13)} ${R(G.sy - 5)} ${R(cx + nw + 12)} ${R(ny + 9)} ${R(cx + nw)} ${R(ny)}Q${cx} ${R(ny + (o.scoop ?? 26) * 2)} ${R(cx - nw)} ${R(ny)}Z`,
    };
  }
  // 敞开的外套前片
  function panel(G, t, s, a, b) {
    const { cx } = G, side = s > 0 ? t.r : t.l, x = v => R(cx + s * v);
    return `M${x(t.nw)} ${R(t.ny)}C${x(t.nw + 12)} ${R(t.ny + 9)} ${x(t.S - 13)} ${R(G.sy - 5)} ${side[0].map(R).join(' ')}${curve(side)}Q${x((t.hw + b) / 2)} ${R(t.hy + 7)} ${x(b)} ${R(t.hy + 3)}C${x(b - 2)} ${R(G.y(.42))} ${x(a + 2)} ${R(G.y(.3))} ${x(a)} ${R(G.y(.215))}Z`;
  }
  const folds = (G, c, o) => {
    const { cx, y } = G, w = G.Wa + (o || 0), col = soft(c);
    return line(`M${R(cx - w + 6)} ${R(y(.36))}q18 10 30 5M${R(cx + w - 6)} ${R(y(.375))}q-18 12 -34 6M${R(cx - w + 4)} ${R(y(.42))}q14 9 24 5M${R(cx + w - 5)} ${R(y(.44))}q-15 9 -26 4`, col, 2)
      + line(`M${R(cx - G.S + G.arm * .55)} ${R(y(.235))}q9 20 5 40M${R(cx + G.S - G.arm * .55)} ${R(y(.235))}q-9 20 -5 40`, col, 2);
  };
  const sleeves = (G, c, to, ease, cuff, extra) => [-1, 1].map(s => {
    const P = arm(G, s, to, ease, cuff), e = P[P.length - 1];
    let o = cloth(tube(P), c, 'shL');
    if (to > .7) { const q = P[2]; o += line(`M${R(q[0] - s * q[2] * .42)} ${R(q[1] - 6)}q${s * 12} 9 ${s * 22} 5M${R(q[0] - s * q[2] * .4)} ${R(q[1] + 14)}q${s * 10} 7 ${s * 18} 2`, soft(c), 2); }
    return o + (extra ? extra(s, e, P) : '');
  }).join('');
  const band = (e, h, c, w = 1) => `<rect x="${R(e[0] - e[2] * w / 2)}" y="${R(e[1] - h)}" width="${R(e[2] * w)}" height="${h}" rx="4" fill="${c}"/>`;

  /* ---------- 每种衣物 ---------- */
  const D = {
    tee(G, c) {
      const t = torso(G, { ease: 13, hem: .525, neck: 6, scoop: 13 });
      return sleeves(G, c, .36, 13, -3, (s, e) => line(`M${R(e[0] - e[2] * .46)} ${R(e[1] - 8)}L${R(e[0] + e[2] * .46)} ${R(e[1] - 8 + s * 3)}`, soft(c))) + cloth(t.d, c) + folds(G, c, 12)
        + line(`M${R(G.cx - t.nw)} ${R(t.ny)}Q${G.cx} ${R(t.ny + 26)} ${R(G.cx + t.nw)} ${R(t.ny)}`, edge(c), 5) + line(`M${R(G.cx - t.hw + 3)} ${R(t.hy - 8)}Q${G.cx} ${R(t.hy + 1)} ${R(G.cx + t.hw - 3)} ${R(t.hy - 8)}`, soft(c));
    },
    _polo(G, c, to) {
      const { cx, y } = G, t = torso(G, { ease: 12, hem: .525, neck: 5, scoop: 15 }), k = t.ny;
      return sleeves(G, c, to, to < .5 ? 12 : 10, to < .5 ? -1 : 3, (s, e) => band(e, 9, soft(c))) + cloth(t.d, c) + folds(G, c, 11)
        + cloth(`M${cx - 8} ${R(k + 24)}H${cx + 8}V${R(y(.27))}H${cx - 8}Z`, c, 'shV') + [.222, .248].map(q => `<circle cx="${cx}" cy="${R(y(q))}" r="2.3" fill="${dark(c) ? '#e4e4e6' : shade(c, -.28)}"/>`).join('') + W._collar(G, c, t.nw, k);
    },
    polo(G, c) { return D._polo(G, c, .38); },
    longpolo(G, c) { return D._polo(G, c, .98); },
    tank(G, c) {
      const t = torso(G, { ease: 7, hem: .52, neck: 11, scoop: 27, drop: -G.arm * .62 });
      return cloth(t.d, c) + folds(G, c, 6) + line(`M${R(G.cx - t.nw)} ${R(t.ny)}Q${G.cx} ${R(t.ny + 54)} ${R(G.cx + t.nw)} ${R(t.ny)}`, edge(c), 3.4);
    },
    shortshirt(G, c) { return D.shirt(G, c, .42); },
    _collarUp(G, c, t, h) { const { cx } = G, n = t.nw, k = t.ny; return cloth(`M${R(cx - n - 3)} ${R(k + 6)}L${R(cx - n + 1)} ${R(k - h)}Q${cx} ${R(k - h + 24)} ${R(cx + n - 1)} ${R(k - h)}L${R(cx + n + 3)} ${R(k + 6)}Q${cx} ${R(k + 44)} ${R(cx - n - 3)} ${R(k + 6)}Z`, c, 'shV'); },
    _zipped(G, c, to) {
      const { cx, y } = G, t = torso(G, { ease: 18, hem: .525, neck: 6, scoop: 13, drop: 4, box: .78, dip: 6 }), e = to ? y(to) : t.hy + 2;
      return sleeves(G, c, 1, 17, 7, (s, q) => band(q, 13, soft(c))) + cloth(t.d, c) + folds(G, c, 16) + line(`M${R(cx - t.hw + 2)} ${R(t.hy - 13)}Q${cx} ${R(t.hy - 6)} ${R(cx + t.hw - 2)} ${R(t.hy - 13)}`, edge(c), 1.6)
        + D._collarUp(G, c, t, 11) + line(`M${cx} ${R(t.ny + 13)}V${R(e)}`, edge(c), 5) + line(`M${cx} ${R(t.ny + 13)}V${R(e)}`, '#c9ccd1', 2.2, 'stroke-dasharray="2 2"') + (to ? `<rect x="${cx - 2.5}" y="${R(e - 2)}" width="5" height="11" rx="2" fill="#c9ccd1"/>` : line(`M${R(cx - 62)} ${R(y(.43))}l-9 34M${R(cx + 62)} ${R(y(.43))}l9 34`, edge(c), 2.6));
    },
    zip(G, c) { return D._zipped(G, c, 0); },
    halfzip(G, c) { return D._zipped(G, c, .285); },
    ziphoodie(G, c) { return D._hood(G, c, { e: 19, s: 44, zip: true }); },
    cardigan(G, c) {
      const { cx, y } = G, t = torso(G, { ease: 16, hem: .525, neck: 9, scoop: 46, drop: 4, box: .76, dip: 6 });
      return sleeves(G, c, 1, 16, 7, (s, e) => band(e, 15, soft(c))) + cloth(t.d, c) + folds(G, c, 14) + line(`M${R(cx - t.nw)} ${R(t.ny)}Q${cx} ${R(t.ny + 92)} ${R(cx + t.nw)} ${R(t.ny)}`, soft(c), 9)
        + line(`M${cx} ${R(t.ny + 48)}V${R(t.hy + 2)}`, edge(c), 1.8) + [.29, .34, .39, .44, .49].map(q => `<circle cx="${cx + 6}" cy="${R(y(q))}" r="3" fill="${dark(c) ? '#8a8a8e' : shade(c, -.4)}"/>`).join('');
    },
    shell(G, c) {
      const t = torso(G, { ease: 22, hem: .515, neck: 7 }), { cx } = G, k = t.ny, n = t.nw;
      return cloth(`M${R(cx - n - 24)} ${R(k + 22)}Q${R(cx - n - 20)} ${R(k - 22)} ${cx} ${R(k - 24)}Q${R(cx + n + 20)} ${R(k - 22)} ${R(cx + n + 24)} ${R(k + 22)}Q${cx} ${R(k + 40)} ${R(cx - n - 24)} ${R(k + 22)}Z`, shade6(c), 'shV') + D.jacket(G, c);
    },
    gilet(G, c) { return D._puff(G, c, { e: 22, g: .055, bare: true }); },
    longtee(G, c) {
      const t = torso(G, { ease: 9, hem: .52, neck: 5, scoop: 12 });
      return sleeves(G, c, .98, 9, 2, (s, e) => band(e, 9, soft(c))) + cloth(t.d, c) + folds(G, c, 8)
        + line(`M${R(G.cx - t.nw)} ${R(t.ny)}Q${G.cx} ${R(t.ny + 24)} ${R(G.cx + t.nw)} ${R(t.ny)}`, edge(c), 5) + line(`M${R(G.cx - t.hw + 3)} ${R(t.hy - 8)}Q${G.cx} ${R(t.hy + 1)} ${R(G.cx + t.hw - 3)} ${R(t.hy - 8)}`, soft(c));
    },
    shirt(G, c, to) {
      to = typeof to === 'number' ? to : 1;
      const { cx, y } = G, t = torso(G, { ease: 14, hem: .535, neck: 5, scoop: 16, dip: 20 }), n = t.nw, k = t.ny;
      let btn = ''; for (let q = .235; q < .52; q += .056) btn += `<circle cx="${cx}" cy="${R(y(q))}" r="2.6" fill="${dark(c) ? '#e9e9ea' : shade(c, -.2)}"/>`;
      return sleeves(G, c, to, 14, to < .5 ? -3 : 6, (s, e) => to < .5 ? '' : band(e, 17, c) + line(`M${R(e[0] - e[2] * .5)} ${R(e[1] - 17)}h${R(e[2])}`, edge(c))) + cloth(t.d, c) + folds(G, c, 13)
        + line(`M${cx - 7} ${R(k + 26)}V${R(t.hy + 8)}M${cx + 7} ${R(k + 26)}V${R(t.hy + 8)}`, soft(c), 1.3) + btn
        + line(`M${R(cx + 24)} ${R(y(.262))}h38v36q-19 10 -38 0z`, soft(c), 1.6) + W._collar(G, c, n, k);
    },
    dress(G, c) {
      const t = torso(G, { ease: 6, hem: .7, flare: 13, neck: 8, scoop: 17, dip: 16 }), { cx, y } = G;
      return sleeves(G, c, .3, 10, -3) + cloth(t.d, c) + line(`M${R(cx - G.Wa - 5)} ${R(y(.39))}Q${cx} ${R(y(.4))} ${R(cx + G.Wa + 5)} ${R(y(.39))}`, edge(c), 2)
        + line([-.6, -.2, .25, .65].map(q => `M${R(cx + q * G.Wa)} ${R(y(.42))}Q${R(cx + q * G.Hp * 1.3)} ${R(y(.56))} ${R(cx + q * G.Hp * 1.4)} ${R(y(.69))}`).join(''), soft(c), 2);
    },
    _hood(G, c, o) {
      const { cx, y } = G, t = torso(G, { ease: o.e, hem: .53, neck: 8, scoop: 14, drop: o.e * .3, box: .8, dip: 6 }), n = t.nw, k = t.ny;
      return sleeves(G, c, 1, o.e + 3, 7, (s, e) => band(e, 15, soft(c)))
        + cloth(t.d, c) + folds(G, c, o.e) + `<path d="M${R(cx - t.hw)} ${R(t.hy - 15)}Q${cx} ${R(t.hy - 8)} ${R(cx + t.hw)} ${R(t.hy - 15)}L${R(cx + t.hw - 1)} ${R(t.hy)}Q${cx} ${R(t.hy + 6)} ${R(cx - t.hw + 1)} ${R(t.hy)}Z" fill="${soft(c)}"/>`
        + (o.zip ? line(`M${cx} ${R(k + 40)}V${R(t.hy + 3)}`, edge(c), 5) + line(`M${cx} ${R(k + 40)}V${R(t.hy + 3)}`, '#c9ccd1', 2.2, 'stroke-dasharray="2 2"') + line(`M${R(cx - 60)} ${R(y(.43))}l-10 36M${R(cx + 60)} ${R(y(.43))}l10 36`, edge(c), 2.6) : cloth(`M${R(cx - 44)} ${R(y(.425))}H${R(cx + 44)}L${R(cx + 60)} ${R(y(.485))}V${R(t.hy - 15)}H${R(cx - 60)}V${R(y(.485))}Z`, c, 'shV'))
        + cloth(`M${R(cx - n - 7)} ${R(k - 9)}C${R(cx - n - 30)} ${R(k + 14)} ${R(cx - 38)} ${R(k + 40)} ${cx} ${R(k + 48)}C${R(cx + 38)} ${R(k + 40)} ${R(cx + n + 30)} ${R(k + 14)} ${R(cx + n + 7)} ${R(k - 9)}C${R(cx + n + 2)} ${R(k + 14)} ${R(cx + 15)} ${R(k + 25)} ${cx} ${R(k + 27)}C${R(cx - 15)} ${R(k + 25)} ${R(cx - n - 2)} ${R(k + 14)} ${R(cx - n - 7)} ${R(k - 9)}Z`, c)
        + line(`M${cx - 14} ${R(k + 40)}q-3 26 0 ${o.s}M${cx + 14} ${R(k + 40)}q4 24 1 ${o.s + 8}`, dark(c) ? '#d8d8da' : shade(c, -.35), 2.6);
    },
    thinhoodie(G, c) { return D._hood(G, c, { e: 15, s: 46 }); },
    hoodie(G, c) { return D._hood(G, c, { e: 21, s: 52 }); },
    knit(G, c) {
      const { cx, y } = G, t = torso(G, { ease: 16, hem: .525, neck: 6, scoop: 13, drop: 4, box: .76, dip: 6 });
      let rib = ''; for (let q = -.92; q < .95; q += .092) rib += `M${R(cx + q * t.hw)} ${R(t.hy - 17)}v18`;
      let kn = ''; for (let q = -3; q <= 3; q++) kn += `M${R(cx + q * 21)} ${R(y(.235))}V${R(t.hy - 20)}`;
      return sleeves(G, c, 1, 17, 7, (s, e) => band(e, 17, soft(c))) + cloth(t.d, c) + line(kn, soft(c), 1.4, 'stroke-dasharray="5 6" opacity=".75"') + folds(G, c, 15) + line(rib, soft(c), 2)
        + line(`M${R(cx - t.nw)} ${R(t.ny)}Q${cx} ${R(t.ny + 26)} ${R(cx + t.nw)} ${R(t.ny)}`, soft(c), 11) + line(`M${R(cx - t.nw - 4)} ${R(t.ny + 4)}Q${cx} ${R(t.ny + 38)} ${R(cx + t.nw + 4)} ${R(t.ny + 4)}`, edge(c), 1.2);
    },
    jacket(G, c) {
      const { cx, y } = G, t = torso(G, { ease: 22, hem: .515, neck: 7, drop: 5, box: .82 });
      return sleeves(G, c, 1, 20, 7, (s, e) => band(e, 15, soft(c)))
        + [-1, 1].map(s => cloth(panel(G, t, s, 26, 34), c, 'shL') + line(`M${R(cx + s * 34)} ${R(t.hy - 14)}L${R(cx + s * (t.hw - 1))} ${R(t.hy - 16)}`, edge(c), 1.6) + line(`M${R(cx + s * 64)} ${R(y(.4))}l${s * 9} 36`, edge(c), 3) + line(`M${R(cx + s * 27)} ${R(y(.225))}Q${R(cx + s * 30)} ${R(y(.36))} ${R(cx + s * 35)} ${R(t.hy)}`, '#c9ccd1', 2.2, 'stroke-dasharray="2 2"')
          + cloth(`M${R(cx + s * t.nw)} ${R(t.ny - 9)}C${R(cx + s * (t.nw + 26))} ${R(t.ny + 6)} ${R(cx + s * 50)} ${R(t.ny + 32)} ${R(cx + s * 47)} ${R(t.ny + 50)}L${R(cx + s * 24)} ${R(t.ny + 52)}Q${R(cx + s * 24)} ${R(t.ny + 20)} ${R(cx + s * t.nw)} ${R(t.ny - 9)}Z`, c, 'shV')).join('');
    },
    blazer(G, c) {
      const { cx, y } = G, t = torso(G, { ease: 18, hem: .545, neck: 6, drop: 4, flare: 3 });
      return sleeves(G, c, .97, 16, 3, (s, e) => `<circle cx="${R(e[0] + s * e[2] * .3)}" cy="${R(e[1] - 9)}" r="2" fill="${edge(c)}"/><circle cx="${R(e[0] + s * e[2] * .3)}" cy="${R(e[1] - 17)}" r="2" fill="${edge(c)}"/>`)
        + [-1, 1].map(s => cloth(panel(G, t, s, 22, 26), c, 'shL') + line(`M${R(cx + s * 52)} ${R(y(.43))}l${s * 36} 3`, edge(c), 3) + W._lapel(G, c, t, s, .36, 58)).join('') + `<circle cx="${cx + 31}" cy="${R(y(.385))}" r="3.4" fill="${edge(c)}"/>`;
    },
    coat(G, c) {
      const { cx, y } = G, t = torso(G, { ease: 24, hem: .72, neck: 7, drop: 6, flare: 4, box: .8 });
      return sleeves(G, c, 1.02, 21, 4, (s, e) => line(`M${R(e[0] - e[2] * .5)} ${R(e[1] - 22)}h${R(e[2])}`, edge(c)))
        + [-1, 1].map(s => cloth(panel(G, t, s, 24, 36), c, 'shL') + line(`M${R(cx + s * 62)} ${R(y(.45))}l${s * 12} 38`, edge(c), 3.4) + line(`M${R(cx + s * 70)} ${R(y(.53))}Q${R(cx + s * 74)} ${R(y(.62))} ${R(cx + s * 72)} ${R(y(.7))}`, soft(c), 2.2) + W._lapel(G, c, t, s, .37, 68)).join('')
        + [.4, .455].map(q => `<circle cx="${cx + 44}" cy="${R(y(q))}" r="4.2" fill="${edge(c)}"/>`).join('');
    },
    _puff(G, c, o) {
      const { cx, y } = G, t = torso(G, { ease: o.e, hem: o.hem || .545, neck: 9, up: 6, drop: o.bare ? -G.arm * .1 : o.e * .34, box: .9 });
      const q = []; for (let v = .235; v < (o.hem || .545) - .015; v += o.g) q.push(v);
      return (o.bare ? '' : sleeves(G, c, 1, o.e * .9, 9, (s, e, P) => {
        let r = ''; for (let i = 0; i < P.length - 1; i++) for (const f of [.35, .85]) { const a = P[i], b = P[i + 1], x = a[0] + (b[0] - a[0]) * f, yy = a[1] + (b[1] - a[1]) * f, w = (a[2] + (b[2] - a[2]) * f) * .47; r += `M${R(x - w)} ${R(yy)}Q${R(x)} ${R(yy + 9)} ${R(x + w)} ${R(yy)}`; }
        return line(r, edge(c), 1.8);
      })) + [-1, 1].map(s => cloth(panel(G, t, s, 25, 31), c, 'shL')
        + line(q.map(v => `M${R(cx + s * (26 + (v - .22) * 16))} ${R(y(v))}Q${R(cx + s * 70)} ${R(y(v) + 13)} ${R(cx + s * (v > .45 ? t.hw - 2 : t.S - (v < .27 ? 10 : 6)))} ${R(y(v) - 2)}`).join(''), edge(c), 1.9)
        + line(q.map(v => `M${R(cx + s * 38)} ${R(y(v) + 13)}Q${R(cx + s * 66)} ${R(y(v) + 21)} ${R(cx + s * (t.S - 24))} ${R(y(v) + 11)}`).join(''), shade(c, dark(c) ? .2 : .4), 3.4, 'opacity=".5"')
        + cloth(`M${R(cx + s * (t.nw - 4))} ${R(t.ny - 24)}C${R(cx + s * (t.nw + 22))} ${R(t.ny - 18)} ${R(cx + s * (t.nw + 28))} ${R(t.ny + 14)} ${R(cx + s * 44)} ${R(t.ny + 46)}Q${R(cx + s * 32)} ${R(t.ny + 52)} ${R(cx + s * 24)} ${R(t.ny + 46)}Q${R(cx + s * 26)} ${R(t.ny + 8)} ${R(cx + s * (t.nw - 4))} ${R(t.ny - 24)}Z`, c, 'shV')).join('');
    },
    puffer(G, c) { return D._puff(G, c, { e: 36, g: .062 }); },
    longpuffer(G, c) { return D._puff(G, c, { e: 34, g: .062, hem: .7 }); },
    lightpuffer(G, c) { return D._puff(G, c, { e: 20, g: .037 }); },

    _legs(G, c, o) {
      const { cx, y } = G, top = y(.402), w = G.Wa + 6, hp = G.Hp + o.e * .6, end = y(o.to), cr = G.crotch + (o.low || 6);
      return [-1, 1].map(s => {
        const x = v => cx + s * v, kn = Math.min(o.to - .01, .73);
        const out = [[x(w), top], [x(hp + 2), y(.475)], [x(hp + o.k), y(.59)], ...(o.to > .74 ? [[x(hp + o.k * 1.2 - 2 + o.w * .2), y(kn)]] : []), [x(o.out(G)), end]];
        const inn = [[x(o.inn(G)), end + 2], ...(o.to > .74 ? [[x(13 - o.w * .1), y(kn)]] : []), [x(4), cr]];
        const d = `M${R(cx)} ${R(top + 5)}Q${R(x(w * .5))} ${R(top + 5)} ${out[0].map(R).join(' ')}${curve(out)}Q${R((out[out.length - 1][0] + inn[0][0]) / 2)} ${R(end + 8)} ${inn[0].map(R).join(' ')}${curve(inn)}L${R(cx)} ${R(cr - 4)}Z`;
        return cloth(d, c, 'shL') + (o.extra ? o.extra(s, x, out, inn, end) : '');
      }).join('') + line(`M${cx} ${R(top + 6)}V${R(cr - 2)}`, edge(c), 1.6) + (o.over || '');
    },
    jeans(G, c) {
      const { y } = G;
      return D._legs(G, c, { e: 8, k: -4, w: 0, to: .952, out: G => G.Hp * .98 + 3, inn: () => 17, extra: (s, x, o, i, e) => line(`M${R(x(G.Hp - 4))} ${R(y(.43))}q${-s * 16} 22 ${-s * 32} 14`, edge(c)) + line(`M${R(o[4][0] - s * 2)} ${R(e - 13)}L${R(i[0][0] + s * 2)} ${R(e - 11)}`, edge(c)) + line(`M${R(x(24))} ${R(y(.72))}q${s * 16} 8 ${s * 30} 1M${R(x(22))} ${R(y(.745))}q${s * 14} 7 ${s * 26} 2`, soft(c), 2.2) + `<ellipse cx="${R(x(47))}" cy="${R(y(.62))}" rx="17" ry="58" fill="#fff" opacity=".09"/>` });
    },
    chinos(G, c) {
      const { y } = G;
      return D._legs(G, c, { e: 11, k: 5, w: 9, to: .955, low: 9, out: G => G.Hp + 1, inn: () => 17, extra: (s, x, o, i, e) => line(`M${R(x(60))} ${R(y(.42))}l${s * 6} 46`, edge(c), 1.7) + line(`M${R(o[4][0] - s * 2)} ${R(e - 12)}L${R(i[0][0] + s * 2)} ${R(e - 10)}`, soft(c), 1.6) + line(`M${R(x(26))} ${R(y(.72))}q${s * 18} 8 ${s * 32} 1`, soft(c), 2) });
    },
    trousers(G, c) {
      const { y } = G;
      return D._legs(G, c, { e: 13, k: 3, w: 12, to: .965, low: 12, out: G => G.Hp + 17, inn: () => 13, extra: (s, x) => line(`M${R(x(42))} ${R(y(.425))}Q${R(x(56))} ${R(y(.68))} ${R(x(58))} ${R(y(.958))}`, edge(c), 1.7) + line(`M${R(x(60))} ${R(y(.42))}l${s * 5} 46M${R(x(24))} ${R(y(.56))}Q${R(x(28))} ${R(y(.75))} ${R(x(26))} ${R(y(.9))}`, soft(c), 2) });
    },
    sweatpants(G, c) {
      const { y } = G;
      return D._legs(G, c, { e: 12, k: -1, w: 2, to: .935, low: 12, out: G => G.Hp * .78, inn: () => 22, extra: (s, x, o, i, e) => `<path d="M${R(o[4][0])} ${R(e - 13)}L${R(i[0][0])} ${R(e - 11)}v15L${R(o[4][0])} ${R(e + 4)}z" fill="${soft(c)}"/>` + line(`M${R(x(26))} ${R(y(.72))}q${s * 18} 9 ${s * 34} 1M${R(x(28))} ${R(y(.86))}q${s * 14} 8 ${s * 26} 2`, soft(c), 2.2) });
    },
    shorts(G, c) {
      const { y } = G;
      return D._legs(G, c, { e: 13, k: 6, w: 10, to: .685, low: 8, out: G => G.Hp + 16, inn: () => 12, extra: (s, x, o, i, e) => line(`M${R(o[3][0] - s * 2)} ${R(e - 10)}Q${R(x(50))} ${R(e - 3)} ${R(i[0][0] + s * 2)} ${R(e - 8)}`, edge(c)) + line(`M${R(x(G.Hp - 2))} ${R(y(.45))}l${s * -9} 38`, edge(c), 2) });
    },
    longjohns(G, c) { return D._legs(G, c, { e: 0, k: -8, w: -4, to: .935, out: G => G.Hp * .68, inn: () => 24, extra: (s, x, o, i, e) => line(`M${R(o[4][0])} ${R(e - 12)}L${R(i[0][0])} ${R(e - 10)}`, edge(c)) }); },
    skirt(G, c) {
      const { cx, y } = G, w = G.Wa + 5, h = G.Hp + 34, e = y(.7);
      return cloth(`M${R(cx - w)} ${R(y(.4))}C${R(cx - G.Hp - 10)} ${R(y(.47))} ${R(cx - h + 4)} ${R(y(.6))} ${R(cx - h)} ${R(e)}Q${cx} ${R(e + 20)} ${R(cx + h)} ${R(e)}C${R(cx + h - 4)} ${R(y(.6))} ${R(cx + G.Hp + 10)} ${R(y(.47))} ${R(cx + w)} ${R(y(.4))}Q${cx} ${R(y(.41))} ${R(cx - w)} ${R(y(.4))}Z`, c)
        + line([-.7, -.35, 0, .35, .7].map(q => `M${R(cx + q * w)} ${R(y(.42))}L${R(cx + q * h)} ${R(e + 6)}`).join(''), soft(c), 2);
    },

    _shoe(G, c, o) {
      return [-1, 1].map(s => {
        const x = G.cx + s * (G.Hp * .5 + 8), y = G.y(1) - 2, X = v => R(x + s * v * 1.22);
        const up = `M${X(-14)} ${R(y - o.h)}C${X(-17)} ${R(y - 26)} ${X(-20)} ${R(y - 16)} ${X(-18)} ${R(y - 5)}Q${X(4)} ${R(y + 3)} ${X(30)} ${R(y - 5)}C${X(31)} ${R(y - 20)} ${X(20)} ${R(y - 27)} ${X(15)} ${R(y - o.h)}Z`;
        return `<path d="M${X(-20)} ${R(y - 8)}Q${X(5)} ${R(y - 2)} ${X(32)} ${R(y - 8)}L${X(32)} ${R(y)}Q${X(5)} ${R(y + 6)} ${X(-20)} ${R(y)}Z" fill="${o.sole}" stroke="${edge(o.sole)}" stroke-width=".8"/>` + cloth(up, c, 'shL') + (o.x ? o.x(X, y, s) : '');
      }).join('');
    },
    sneakers(G, c) { return D._shoe(G, c, { h: 44, sole: '#f1f1ef', x: (X, y) => line([0, 1, 2].map(i => `M${X(-7)} ${R(y - 37 + i * 7)}L${X(11 + i)} ${R(y - 36 + i * 7)}`).join(''), dark(c) ? '#e8e8ea' : shade(c, -.3), 2.4) + line(`M${X(-16)} ${R(y - 14)}Q${X(5)} ${R(y - 20)} ${X(27)} ${R(y - 14)}`, edge(c), 1.3) }); },
    leather(G, c) { return D._shoe(G, c, { h: 40, sole: '#2a2320', x: (X, y) => line(`M${X(-16)} ${R(y - 15)}Q${X(6)} ${R(y - 24)} ${X(27)} ${R(y - 14)}`, edge(c), 1.5) + `<ellipse cx="${X(12)}" cy="${R(y - 13)}" rx="7" ry="2.6" fill="#fff" opacity=".22"/>` }); },
    boots(G, c) { return D._shoe(G, c, { h: 88, sole: '#2a2320', x: (X, y) => line([0, 1, 2, 3, 4].map(i => `M${X(-6)} ${R(y - 72 + i * 11)}L${X(9)} ${R(y - 70 + i * 11)}`).join(''), edge(c), 2.2) }); },

    slides(G, c) {
      return [-1, 1].map(s => {
        const x = G.cx + s * (G.Hp * .5 + 8), y = G.y(1) - 2, X = v => R(x + s * v * 1.22);
        const st = (a, b) => cloth(`M${X(a)} ${R(y - 7)}Q${X(a + 1)} ${R(y - 27)} ${X((a + b) / 2)} ${R(y - 28)}Q${X(b + 1)} ${R(y - 25)} ${X(b + 2)} ${R(y - 7)}Z`, c, 'shL') + `<rect x="${R(x + s * (a + b) * .61 - 3)}" y="${R(y - 21)}" width="6" height="6" rx="1.5" fill="none" stroke="#c9ccd1" stroke-width="1.8"/>`;
        return `<path d="M${X(-13)} ${R(y - 34)}C${X(-19)} ${R(y - 22)} ${X(-18)} ${R(y - 10)} ${X(-15)} ${R(y - 6)}H${X(28)}C${X(31)} ${R(y - 16)} ${X(20)} ${R(y - 20)} ${X(13)} ${R(y - 34)}Z" fill="${FOOT}"/><path d="M${X(-20)} ${R(y - 9)}Q${X(5)} ${R(y - 4)} ${X(32)} ${R(y - 9)}L${X(32)} ${R(y)}Q${X(5)} ${R(y + 6)} ${X(-20)} ${R(y)}Z" fill="#8a6a48"/>` + st(-4, 8) + st(11, 22);
      }).join('');
    },
    belt(G, c) {
      const { cx, y } = G, w = G.Wa + 7, t = y(.404);
      return cloth(`M${R(cx - w)} ${R(t)}Q${cx} ${R(t + 9)} ${R(cx + w)} ${R(t)}V${R(t + 13)}Q${cx} ${R(t + 22)} ${R(cx - w)} ${R(t + 13)}Z`, c) + `<rect x="${cx - 11}" y="${R(t + 1)}" width="22" height="18" rx="3" fill="none" stroke="#c9ccd1" stroke-width="3.2"/>`;
    },
    socks(G, c) {
      return [-1, 1].map(s => { const y = G.y(1) - 2, X = v => R(G.cx + s * (G.Hp * .5 + 8 + v)); return cloth(`M${X(-13)} ${R(y - 104)}H${X(13)}L${X(13)} ${R(y - 38)}C${X(18)} ${R(y - 24)} ${X(40)} ${R(y - 24)} ${X(39)} ${R(y - 8)}Q${X(37)} ${R(y)} ${X(24)} ${R(y)}H${X(-6)}Q${X(-17)} ${R(y - 2)} ${X(-15)} ${R(y - 22)}Z`, c, 'shL') + line(`M${X(-12)} ${R(y - 90)}H${X(12)}M${X(-14)} ${R(y - 20)}Q${X(-4)} ${R(y - 20)} ${X(-3)} ${R(y - 2)}`, edge(c), 1.6); }).join('');
    },
    necklace(G, c) {
      const { cx, y } = G, n = G.neck, k = y(.158), m = dark(c) ? c : shade(c, -.12);
      return line(`M${R(cx - n - 3)} ${R(k)}C${R(cx - n + 2)} ${R(k + 34)} ${cx - 12} ${R(k + 52)} ${cx} ${R(k + 56)}C${cx + 12} ${R(k + 52)} ${R(cx + n - 2)} ${R(k + 34)} ${R(cx + n + 3)} ${R(k)}`, 'rgba(0,0,0,.28)', 4) + line(`M${R(cx - n - 3)} ${R(k)}C${R(cx - n + 2)} ${R(k + 34)} ${cx - 12} ${R(k + 52)} ${cx} ${R(k + 56)}C${cx + 12} ${R(k + 52)} ${R(cx + n - 2)} ${R(k + 34)} ${R(cx + n + 3)} ${R(k)}`, c, 2.6, 'stroke-dasharray="4 1.4"')
        + `<circle cx="${cx}" cy="${R(k + 62)}" r="6" fill="${c}" stroke="${shade(m, -.35)}" stroke-width="1.2"/><circle cx="${cx - 2}" cy="${R(k + 60)}" r="1.7" fill="#fff" opacity=".85"/>`;
    },
    tie(G, c) {
      const { cx, y } = G, k = y(.158) + 25;
      return cloth(`M${cx - 9} ${R(k - 4)}H${cx + 9}L${cx + 6} ${R(k + 14)}L${cx + 14} ${R(y(.43))}L${cx} ${R(y(.455))}L${cx - 14} ${R(y(.43))}L${cx - 6} ${R(k + 14)}Z`, c, 'shL') + line(`M${cx - 6} ${R(k + 14)}H${cx + 6}`, edge(c), 1.6) + line(`M${cx - 8} ${R(y(.3))}l17 14M${cx - 10} ${R(y(.35))}l20 16`, soft(c), 2);
    },
    scarf(G, c) {
      const { cx, y } = G, k = y(.15), n = G.neck + 15;
      const f = q => `M${cx + q - 16} ${R(y(.425))}` + [0, 6, 12, 18, 24, 30].map(i => `v11M${cx + q - 16 + i} ${R(y(.425))}`).join('') + 'v11';
      return cloth(`M${cx + 6} ${R(k + 22)}L${cx + 38} ${R(k + 20)}L${cx + 40} ${R(y(.425))}H${cx + 8}Z`, c, 'shL') + line(f(24), edge(c), 2.2)
        + cloth(`M${R(cx - n)} ${R(k - 8)}C${R(cx - n - 10)} ${R(k + 16)} ${R(cx - 26)} ${R(k + 44)} ${cx + 4} ${R(k + 44)}C${R(cx + 34)} ${R(k + 44)} ${R(cx + n + 9)} ${R(k + 14)} ${R(cx + n)} ${R(k - 8)}Q${cx} ${R(k + 22)} ${R(cx - n)} ${R(k - 8)}Z`, c) + line(`M${R(cx - n + 2)} ${R(k + 8)}Q${cx} ${R(k + 40)} ${R(cx + n - 4)} ${R(k + 4)}`, edge(c), 1.7);
    },
    crossbody(G, c, o) {
      const { cx, y } = G, x = cx + G.Hp + (o?.bulk || 14) - 34, t = y(.445);
      return line(`M${R(cx - G.S * .62)} ${R(y(.18))}Q${cx - 6} ${R(y(.31))} ${R(x + 22)} ${R(t + 8)}`, shade(c, dark(c) ? .16 : -.16), 7) + line(`M${R(cx - G.S * .62)} ${R(y(.18))}Q${cx - 6} ${R(y(.31))} ${R(x + 22)} ${R(t + 8)}`, c, 4.6)
        + cloth(`M${R(x)} ${R(t + 6)}Q${R(x)} ${R(t)} ${R(x + 7)} ${R(t)}H${R(x + 65)}Q${R(x + 72)} ${R(t)} ${R(x + 72)} ${R(t + 6)}L${R(x + 70)} ${R(t + 50)}Q${R(x + 36)} ${R(t + 58)} ${R(x + 2)} ${R(t + 50)}Z`, c, 'shV') + line(`M${R(x + 1)} ${R(t + 22)}Q${R(x + 36)} ${R(t + 34)} ${R(x + 71)} ${R(t + 22)}`, edge(c), 1.7) + `<rect x="${R(x + 31)}" y="${R(t + 23)}" width="10" height="7" rx="2" fill="#c9ccd1"/>`;
    },
    tote(G, c) {
      const P = arm(G, 1, 1), e = P[P.length - 1], x = e[0] + 4, t = e[1] + 58;
      return line(`M${R(x - 22)} ${R(t + 6)}Q${R(x - 14)} ${R(t - 46)} ${R(x)} ${R(t - 42)}Q${R(x + 14)} ${R(t - 46)} ${R(x + 22)} ${R(t + 6)}`, edge(c), 6) + line(`M${R(x - 22)} ${R(t + 6)}Q${R(x - 14)} ${R(t - 46)} ${R(x)} ${R(t - 42)}Q${R(x + 14)} ${R(t - 46)} ${R(x + 22)} ${R(t + 6)}`, c, 4)
        + cloth(`M${R(x - 40)} ${R(t)}H${R(x + 40)}L${R(x + 44)} ${R(t + 98)}Q${R(x)} ${R(t + 106)} ${R(x - 44)} ${R(t + 98)}Z`, c, 'shL') + line(`M${R(x - 38)} ${R(t + 11)}H${R(x + 39)}M${R(x - 20)} ${R(t + 34)}q8 26 2 50M${R(x + 24)} ${R(t + 40)}q-6 22 0 42`, soft(c), 1.8);
    },
    backpack(G, c, o) {
      const { cx, y } = G;
      return [-1, 1].map(s => { const d = `M${R(cx + s * G.S * .5)} ${R(y(.172))}C${R(cx + s * G.S * .52)} ${R(y(.24))} ${R(cx + s * G.S * .6)} ${R(y(.3))} ${R(cx + s * (G.Wa + (o?.bulk || 14)))} ${R(y(.36))}`; return line(d, edge(c), 14) + line(d, c, 12); }).join('');
    },
    _pack(G, c) { const { cx, y } = G, w = G.S * .9; return cloth(`M${R(cx - w)} ${R(y(.2))}Q${R(cx - w)} ${R(y(.135))} ${R(cx - w * .5)} ${R(y(.135))}H${R(cx + w * .5)}Q${R(cx + w)} ${R(y(.135))} ${R(cx + w)} ${R(y(.2))}V${R(y(.42))}Q${cx} ${R(y(.44))} ${R(cx - w)} ${R(y(.42))}Z`, c); },
    watch(G, c) {
      const P = arm(G, -1, 1), e = P[P.length - 1], w = e[2] + 5;
      return `<g transform="translate(${R(e[0])} ${R(e[1] + 5)})"><rect x="${R(-w / 2)}" y="-5" width="${R(w)}" height="10" rx="3" fill="${c}" stroke="${edge(c)}"/><rect x="-8.5" y="-9.5" width="17" height="19" rx="5" fill="#1b1b1d" stroke="${c}" stroke-width="2.4"/><path d="M0-4V0L4 2" stroke="#fff" stroke-width="1.4" fill="none"/></g>`;
    },
    glasses(G, c) {
      const y = G.top + G.hd * .535, w = G.hw * .4, x = G.hw * .47, k = dark(c) ? c : shade(c, -.3);
      return [-1, 1].map(s => `<rect x="${R(G.cx + s * x - w)}" y="${R(y - w * .68)}" width="${R(w * 2)}" height="${R(w * 1.55)}" rx="${R(w * .62)}" fill="#fff" fill-opacity=".16" stroke="${k}" stroke-width="2.3"/>`).join('') + line(`M${R(G.cx - x + w)} ${R(y - 1)}Q${G.cx} ${R(y - 5)} ${R(G.cx + x - w)} ${R(y - 1)}M${R(G.cx - x - w)} ${R(y - 3)}L${R(G.cx - G.hw)} ${R(y - 5)}M${R(G.cx + x + w)} ${R(y - 3)}L${R(G.cx + G.hw)} ${R(y - 5)}`, k, 2.2);
    },
    headphones(G, c) {
      const { cx } = G, w = G.hw + 5, y = G.top + G.hd * .56, t = G.top - 9;
      const d = `M${R(cx - w)} ${R(y - 12)}C${R(cx - w - 4)} ${R(t + 12)} ${R(cx - w * .62)} ${R(t)} ${cx} ${R(t)}C${R(cx + w * .62)} ${R(t)} ${R(cx + w + 4)} ${R(t + 12)} ${R(cx + w)} ${R(y - 12)}`;
      return line(d, edge(c), 7.6) + line(d, c, 5.6) + [-1, 1].map(s => cloth(`M${R(cx + s * (w - 7))} ${R(y - 19)}Q${R(cx + s * (w + 13))} ${R(y - 21)} ${R(cx + s * (w + 13))} ${R(y)}Q${R(cx + s * (w + 13))} ${R(y + 21)} ${R(cx + s * (w - 7))} ${R(y + 19)}Z`, c, 'shV') + `<rect x="${R(cx + s * (w - 6) - 3.5)}" y="${R(y - 18)}" width="7" height="36" rx="3.5" fill="${shade(c, -.45)}"/>`).join('');
    },
    cap(G, c) {
      const { cx } = G, w = G.hw + 5, y = G.top + G.hd * .3, t = G.top - 8;
      return cloth(`M${R(cx - w)} ${R(y + 2)}C${R(cx - w)} ${R(t + 6)} ${R(cx - w * .5)} ${R(t)} ${cx} ${R(t)}C${R(cx + w * .5)} ${R(t)} ${R(cx + w)} ${R(t + 6)} ${R(cx + w)} ${R(y + 2)}Q${cx} ${R(y - 9)} ${R(cx - w)} ${R(y + 2)}Z`, c) + line(`M${cx} ${R(t)}V${R(y - 5)}M${R(cx - w * .52)} ${R(t + 6)}Q${R(cx - w * .62)} ${R(y - 14)} ${R(cx - w * .56)} ${R(y - 3)}M${R(cx + w * .52)} ${R(t + 6)}Q${R(cx + w * .62)} ${R(y - 14)} ${R(cx + w * .56)} ${R(y - 3)}`, soft(c), 1.6)
        + cloth(`M${R(cx - w + 2)} ${R(y)}Q${cx} ${R(y - 13)} ${R(cx + w - 2)} ${R(y)}Q${R(cx + w + 3)} ${R(y + 12)} ${R(cx + w * .7)} ${R(y + 11)}Q${cx} ${R(y + 1)} ${R(cx - w * .7)} ${R(y + 11)}Q${R(cx - w - 3)} ${R(y + 12)} ${R(cx - w + 2)} ${R(y)}Z`, soft(c), 'shV');
    },
  };
  W._collar = (G, c, n, k) => [-1, 1].map(s => { const x = v => R(G.cx + s * v); return cloth(`M${x(n - 1)} ${R(k - 13)}Q${x(n + 9)} ${R(k + 3)} ${x(n + 7)} ${R(k + 20)}L${x(24)} ${R(k + 43)}L${x(2)} ${R(k + 25)}Q${x(n - 8)} ${R(k + 11)} ${x(n - 1)} ${R(k - 13)}Z`, c, 'shV'); }).join('');
  W._lapel = (G, c, t, s, to, w) => { const x = v => R(G.cx + s * v), k = t.ny; return cloth(`M${x(t.nw - 1)} ${R(k - 11)}C${x(t.nw + 16)} ${R(k + 4)} ${x(w - 12)} ${R(k + 26)} ${x(w - 9)} ${R(k + 42)}L${x(w - 16)} ${R(k + 52)}L${x(w)} ${R(k + 60)}Q${x(46)} ${R(G.y(.32))} ${x(23)} ${R(G.y(to))}Q${x(19)} ${R(G.y(.24))} ${x(t.nw - 1)} ${R(k - 11)}Z`, c, 'shV'); };

  function skin(G, c, bare, sock) {
    const { cx, y } = G, l = shade(c, -.14);
    const hand = s => { const P = arm(G, s, 1), e = P[4], X = v => R(e[0] + s * v), Y = v => R(e[1] + v), w = e[2] / 2; return `<path d="M${X(-w)} ${Y(-3)}C${X(-w - 4)} ${Y(12)} ${X(-w - 7)} ${Y(20)} ${X(-w - 5)} ${Y(33)}Q${X(-w - 2)} ${Y(39)} ${X(-w + 2)} ${Y(30)}C${X(-w + 2)} ${Y(42)} ${X(-w + 3)} ${Y(53)} ${X(0)} ${Y(56)}C${X(w - 1)} ${Y(57)} ${X(w + 5)} ${Y(42)} ${X(w + 3)} ${Y(24)}Q${X(w + 1)} ${Y(8)} ${X(w)} ${Y(-3)}Z" fill="${c}"/>` + line(`M${X(-1)} ${Y(36)}L${X(0)} ${Y(52)}M${X(4)} ${Y(34)}L${X(5)} ${Y(48)}`, l, 1.3); };
    let o = [-1, 1].map(s => `<path d="${tube(arm(G, s, 1))}" fill="${c}"/>` + hand(s)).join('');
    o += [-1, 1].map(s => { const x = G.Hp * .5; return `<path d="${tube([[cx + s * x, y(.45), G.leg * 1.02], [cx + s * (x + 2), y(.56), G.leg * .98], [cx + s * (x + 5), y(.66), G.leg * .8], [cx + s * (x + 6), y(.73), G.leg * .62], [cx + s * (x + 7), y(.8), G.leg * .62], [cx + s * (x + 8), y(.9), G.leg * .4], [cx + s * (x + 9), y(.975), G.leg * .36]])}" fill="${c}"/>` + (bare ? line(`M${R(cx + s * (x - 9))} ${R(y(.735))}q${s * 14} 9 ${s * 27} 1`, l, 2) + `<path d="${tube([[cx + s * (x + 7.6), y(.905), G.leg * .44], [cx + s * (x + 9), y(.975), G.leg * .42]])}" fill="${sock}"/>`.repeat(sock ? 1 : 0) : ''); }).join('');
    return o;
  }
  function head(G, c, hat) {
    const { cx, hw: w, hd: h, top: t } = G, l = shade(c, -.17), hair = '#1d1a1a', k = G.y(.16), n = G.neck, Y = q => R(t + h * q), X = q => R(cx + w * q);
    const face = `M${X(-.93)} ${Y(.4)}C${X(-.95)} ${Y(.62)} ${X(-.84)} ${Y(.8)} ${X(-.5)} ${Y(.93)}Q${X(-.2)} ${Y(1.005)} ${cx} ${Y(1.005)}Q${X(.2)} ${Y(1.005)} ${X(.5)} ${Y(.93)}C${X(.84)} ${Y(.8)} ${X(.95)} ${Y(.62)} ${X(.93)} ${Y(.4)}C${X(.9)} ${Y(.1)} ${X(-.9)} ${Y(.1)} ${X(-.93)} ${Y(.4)}Z`;
    const long = G.f ? `<path d="M${X(-1.08)} ${Y(.42)}C${X(-1.3)} ${Y(-.02)} ${X(-.6)} ${Y(-.07)} ${cx} ${Y(-.05)}C${X(.6)} ${Y(-.07)} ${X(1.3)} ${Y(-.02)} ${X(1.08)} ${Y(.42)}C${X(1.12)} ${Y(.8)} ${X(1.3)} ${Y(1.05)} ${X(1.1)} ${Y(1.26)}Q${cx} ${Y(1.38)} ${X(-1.1)} ${Y(1.26)}C${X(-1.3)} ${Y(1.05)} ${X(-1.12)} ${Y(.8)} ${X(-1.08)} ${Y(.42)}Z" fill="${hair}"/>` : '';
    const crop = G.f ? `<path d="M${X(-1.02)} ${Y(.55)}C${X(-1.12)} ${Y(.05)} ${X(-.6)} ${Y(-.05)} ${cx} ${Y(-.045)}C${X(.6)} ${Y(-.05)} ${X(1.12)} ${Y(.05)} ${X(1.02)} ${Y(.55)}C${X(.9)} ${Y(.42)} ${X(.72)} ${Y(.25)} ${X(.1)} ${Y(.16)}C${X(-.35)} ${Y(.24)} ${X(-.85)} ${Y(.36)} ${X(-1.02)} ${Y(.55)}Z" fill="${hair}"/>`
      : `<path d="M${X(-.97)} ${Y(.47)}C${X(-1.08)} ${Y(.3)} ${X(-1.1)} ${Y(.06)} ${X(-.62)} ${Y(-.015)}C${X(-.4)} ${Y(-.07)} ${X(-.1)} ${Y(-.075)} ${X(.15)} ${Y(-.06)}C${X(.62)} ${Y(-.06)} ${X(1.12)} ${Y(.06)} ${X(.97)} ${Y(.47)}C${X(.9)} ${Y(.4)} ${X(.9)} ${Y(.3)} ${X(.78)} ${Y(.245)}C${X(.5)} ${Y(.2)} ${X(.3)} ${Y(.27)} ${X(.05)} ${Y(.215)}C${X(-.25)} ${Y(.28)} ${X(-.55)} ${Y(.21)} ${X(-.78)} ${Y(.255)}C${X(-.9)} ${Y(.3)} ${X(-.9)} ${Y(.4)} ${X(-.97)} ${Y(.47)}Z" fill="${hair}"/>` + line(`M${X(-.5)} ${Y(.08)}q8 -9 20 -9M${X(.2)} ${Y(.03)}q14 1 22 12`, '#4b4646', 1.8);
    const neck = `<path d="M${R(cx - n)} ${Y(.8)}V${R(k - 8)}Q${R(cx - n - 4)} ${R(k + 2)} ${R(cx - n - 30)} ${R(k + 14)}Q${cx} ${R(k + 74)} ${R(cx + n + 30)} ${R(k + 14)}Q${R(cx + n + 4)} ${R(k + 2)} ${R(cx + n)} ${R(k - 8)}V${Y(.8)}Z" fill="${c}"/><path d="M${R(cx - n)} ${Y(.92)}Q${cx} ${Y(1.19)} ${R(cx + n)} ${Y(.92)}V${Y(.8)}H${R(cx - n)}Z" fill="${l}"/>`;
    const eye = s => `<ellipse cx="${X(s * .42)}" cy="${Y(.525)}" rx="3.7" ry="3.3" fill="#231d1c"/><circle cx="${R(cx + w * s * .42 + 1.2)}" cy="${R(t + h * .525 - 1.1)}" r="1" fill="#fff"/>` + line(`M${R(cx + w * s * .42 - 7)} ${Y(.503)}q7 -4.5 14 .2`, '#231d1c', 1.7) + line(`M${R(cx + w * s * .42 - 9)} ${Y(s < 0 ? .43 : .423)}q9 -4.5 18 ${s < 0 ? -1 : 1}`, hair, G.f ? 2.4 : 3.8);
    return { back: long, neck, face: [-1, 1].map(s => `<ellipse cx="${X(s * .97)}" cy="${Y(.55)}" rx="6.5" ry="11" fill="${l}"/>`).join('') + `<path d="${face}" fill="${c}"/><path d="${face}" fill="url(#shL)" opacity=".4"/>` + (hat ? '' : crop) + (hat && G.f ? '' : '') + eye(-1) + eye(1) + line(`M${X(.03)} ${Y(.55)}q3 12 4 14q-3 4 -8 2`, l, 2) + line(`M${X(-.24)} ${Y(.815)}Q${cx} ${Y(.845)} ${X(.26)} ${Y(.808)}`, '#a5564b', 2.3) + (hat ? line(`M${X(-.95)} ${Y(.33)}V${Y(.46)}M${X(.95)} ${Y(.33)}V${Y(.46)}`, hair, 6) : '') };
  }

  /* ---------- 组合 ---------- */
  W.figure = (list, p, o = {}) => {
    const G = geom(p), c = SKIN[p.skin] || SKIN[1], by = t => list.find(i => i.type === t), slot = s => list.find(i => T[i.type].slot === s);
    const base = slot('base'), mid = slot('mid'), outer = slot('outer'), bot = slot('bottom'), inner = slot('inner'), shoes = slot('shoes');
    const full = base && T[base.type].full, H = head(G, c, by('cap')), dr = i => i ? draw(G, i) : '';
    FOOT = c;
    const bulk = outer ? ({ puffer: 34, longpuffer: 32, coat: 26, lightpuffer: 22, gilet: 20 }[outer.type] || 20) : mid ? 18 : 12;
    let s = by('backpack') ? D._pack(G, by('backpack').color) : '';
    s += H.back + skin(G, c, !bot || ['shorts', 'skirt'].includes(bot.type), by('socks')?.color || (shoes?.type === 'slides' ? '' : '#f1f1ef')) + H.neck;
    if (inner && (!bot || bot.type === 'shorts')) s += dr(inner);
    s += dr(shoes) + dr(bot);
    if (!bot && !full && !inner) s += D.shorts(G, '#c3c5c8');
    if (!base && !mid) s += `<path d="${torso(G, { ease: 2, hem: .45, neck: 10, scoop: 20 }).d}" fill="#e4e5e7"/>`;
    s += dr(by('belt')) + dr(base);
    if (by('necklace') && !mid) s += dr(by('necklace'));
    if (by('tie')) s += dr(by('tie'));
    s += dr(mid);
    if (mid && base && ['shirt', 'polo', 'longpolo'].includes(base.type)) { const t = torso(G, { ease: 14, hem: .535, neck: 5, scoop: 16 }); s += (['knit', 'cardigan'].includes(mid.type) ? W._collar(G, base.color, t.nw, t.ny - 3) : ''); }
    if (by('necklace') && mid) s += dr(by('necklace'));
    s += dr(outer);
    if (by('scarf')) s += dr(by('scarf'));
    if (by('backpack')) s += D.backpack(G, by('backpack').color, { bulk });
    if (by('crossbody')) s += D.crossbody(G, by('crossbody').color, { bulk });
    s += dr(by('watch')) + H.face + dr(by('glasses')) + dr(by('cap')) + dr(by('headphones')) + dr(by('tote'));
    const [x, y, w, h] = o.crop || [24, 10, 352, 866];
    return `<svg viewBox="${x} ${y} ${w} ${h}" class="${o.cls || 'fig'}" role="img" aria-label="${o.label || '穿着效果插画'}">${o.shadow === false ? '' : `<ellipse cx="200" cy="862" rx="118" ry="9" fill="#000" opacity=".13"/>`}${s}</svg>`;
  };

  // 单品小图：同一套画法，只画这一件并裁切
  const P0 = { height: 180, weight: 72, body: 'n', skin: 1 };
  const BOX = { base: [70, 150, 260, 350], mid: [60, 150, 280, 350], outer: [52, 140, 296, 370], bottom: [90, 370, 220, 490], inner: [90, 370, 220, 490], shoes: [100, 780, 200, 95] };
  const XBOX = { longpuffer: [40, 130, 320, 510], coat: [40, 140, 320, 510], dress: [50, 150, 300, 510], shorts: [85, 365, 230, 250], skirt: [70, 365, 260, 260], boots: [100, 745, 200, 140], headphones: [135, 40, 130, 105], cap: [138, 42, 124, 70], glasses: [150, 85, 100, 40], necklace: [150, 168, 100, 90], tie: [130, 180, 140, 250], scarf: [125, 150, 150, 260], crossbody: [120, 180, 210, 280], tote: [225, 465, 130, 175], watch: [79, 421, 60, 60], backpack: [95, 150, 210, 260], belt: [115, 340, 170, 80], socks: [90, 745, 220, 130], chinos: [90, 370, 220, 490] };
  W.icon = i => {
    const G = geom(P0), b = XBOX[i.type] || BOX[T[i.type].slot];
    const s = i.type === 'backpack' ? D._pack(G, i.color) + D.backpack(G, i.color) : (T[i.type].slot === 'outer' ? `<path d="${torso(G, { ease: 14, hem: ['coat', 'longpuffer'].includes(i.type) ? .69 : .5, neck: 8, scoop: 6 }).d}" fill="${shade(i.color, -.42)}"/>` : '') + draw(G, i);
    return `<svg viewBox="${b.join(' ')}" class="ico" aria-hidden="true">${s}</svg>`;
  };
})(globalThis);
