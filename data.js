// 衣物类型、艺术参考、示例衣橱。所有文件把内容挂在全局 W 上，方便浏览器和测试共用。
(function (g) {
  const W = g.W = g.W || {};

  // slot: base 内搭 / mid 中层 / outer 外套 / bottom 下装 / inner 打底裤 / shoes 鞋 / acc 配饰
  // warm: 保暖分   form: 0 运动 1 休闲 2 正式   area: 在整套里的配色面积
  W.TYPES = {
    tee:        { label: '短袖',       slot: 'base',   warm: 0.5, form: 0.8, area: 3 },
    longtee:    { label: '长袖 T',     slot: 'base',   warm: 1,   form: 0.9, area: 3 },
    shirt:      { label: '衬衫',       slot: 'base',   warm: 1,   form: 1.7, area: 3 },
    dress:      { label: '连衣裙',     slot: 'base',   warm: 1,   form: 1.4, area: 5, full: true },
    thinhoodie: { label: '薄卫衣',     slot: 'mid',    warm: 1.5, form: 0.7, area: 3 },
    hoodie:     { label: '运动卫衣',   slot: 'mid',    warm: 2,   form: 0.3, area: 3 },
    knit:       { label: '毛衣',       slot: 'mid',    warm: 2,   form: 1.4, area: 3 },
    jacket:     { label: '夹克',       slot: 'outer',  warm: 1.5, form: 1,   area: 3 },
    blazer:     { label: '西装外套',   slot: 'outer',  warm: 1.5, form: 2,   area: 3 },
    lightpuffer:{ label: '薄羽绒服',   slot: 'outer',  warm: 2.5, form: 0.8, area: 3 },
    coat:       { label: '大衣',       slot: 'outer',  warm: 3,   form: 1.7, area: 4 },
    puffer:     { label: '厚羽绒服',   slot: 'outer',  warm: 4,   form: 0.8, area: 4 },
    jeans:      { label: '牛仔裤',     slot: 'bottom', warm: 1,   form: 1,   area: 3 },
    trousers:   { label: '西裤',       slot: 'bottom', warm: 1,   form: 1.8, area: 3 },
    sweatpants: { label: '运动长裤',   slot: 'bottom', warm: 1,   form: 0.2, area: 3 },
    shorts:     { label: '短裤',       slot: 'bottom', warm: 0,   form: 0.5, area: 2 },
    skirt:      { label: '半身裙',     slot: 'bottom', warm: 0.5, form: 1.3, area: 3 },
    longjohns:  { label: '秋裤',       slot: 'inner',  warm: 1,   form: 1,   area: 0 },
    sneakers:   { label: '运动鞋',     slot: 'shoes',  warm: 0,   form: 0.6, area: 1 },
    leather:    { label: '皮鞋',       slot: 'shoes',  warm: 0,   form: 2,   area: 1 },
    boots:      { label: '靴子',       slot: 'shoes',  warm: 0,   form: 1.2, area: 1 },
    headphones: { label: '耳机',       slot: 'acc',    warm: 0,   form: 0.8, area: 0.5, at: 'ear' },
    necklace:   { label: '项链',       slot: 'acc',    warm: 0,   form: 1.2, area: 0.3, at: 'neck' },
    tie:        { label: '领带',       slot: 'acc',    warm: 0,   form: 2,   area: 0.6, at: 'neck' },
    scarf:      { label: '围巾',       slot: 'acc',    warm: 0.5, form: 1.3, area: 0.8, at: 'neck' },
    crossbody:  { label: '斜挎包',     slot: 'acc',    warm: 0,   form: 1,   area: 0.7, at: 'bag' },
    tote:       { label: '托特包',     slot: 'acc',    warm: 0,   form: 1.2, area: 0.8, at: 'bag' },
    backpack:   { label: '双肩包',     slot: 'acc',    warm: 0,   form: 0.6, area: 0.8, at: 'bag' },
    watch:      { label: '手表',       slot: 'acc',    warm: 0,   form: 1.4, area: 0.2, at: 'wrist' },
    glasses:    { label: '眼镜',       slot: 'acc',    warm: 0,   form: 1.2, area: 0.2, at: 'eye' },
    cap:        { label: '棒球帽',     slot: 'acc',    warm: 0,   form: 0.4, area: 0.6, at: 'hat' },
  };
  W.GROUPS = [
    ['top', '上衣', t => ['base', 'mid'].includes(t.slot)],
    ['outer', '外套', t => t.slot === 'outer'],
    ['bottom', '下装', t => ['bottom', 'inner'].includes(t.slot)],
    ['shoes', '鞋', t => t.slot === 'shoes'],
    ['acc', '配饰', t => t.slot === 'acc'],
  ];

  W.SWATCHES = [
    ['白', '#f7f7f5'], ['米白', '#ece3d0'], ['浅灰', '#c3c5c8'], ['灰', '#85888c'], ['深灰', '#4a4c50'], ['黑', '#1b1b1d'],
    ['藏青', '#23304d'], ['牛仔蓝', '#4c6a92'], ['雾蓝', '#8fabc4'], ['天蓝', '#5aa7d6'], ['蓝', '#2458b8'], ['墨绿', '#264a3c'],
    ['军绿', '#5d6447'], ['绿', '#4a9a62'], ['驼', '#b98f5e'], ['卡其', '#c0ab82'], ['棕', '#6b4630'], ['芥末黄', '#d0a02f'],
    ['黄', '#f2c81b'], ['橙', '#e0762f'], ['红', '#c52b2f'], ['酒红', '#6f2233'], ['粉', '#e3aab5'], ['紫', '#7d68a8'], ['深紫', '#43294a'], ['银', '#c9ccd1'], ['金', '#c9a13b'],
  ];

  // 作品色值为肉眼近似，不是官方色卡
  W.ART = [
    { id: 'kanagawa', by: '葛饰北斋', title: '神奈川冲浪里', year: '约 1831', tip: '大面积深蓝，配米白，再用一点土黄收尾。',
      pal: [['浪的普鲁士蓝', '#1f3a5f'], ['浪尖浅蓝', '#7ea3b8'], ['浪沫米白', '#efe6d0'], ['天空灰褐', '#c9b99a'], ['船身土黄', '#d0a55a']] },
    { id: 'starry', by: '梵高', title: '星月夜', year: '1889', tip: '蓝色做底，只让一件黄色发光。',
      pal: [['夜空钴蓝', '#27407a'], ['旋涡浅蓝', '#7fa6c9'], ['星月黄', '#e0b93a'], ['柏树墨绿', '#23302a'], ['村庄灰蓝', '#4a5c74']] },
    { id: 'pearl', by: '维米尔', title: '戴珍珠耳环的少女', year: '约 1665', tip: '近黑的底，蓝黄对照，珍珠或银饰做高光。', like: ['necklace'],
      pal: [['背景近黑', '#16181a'], ['头巾群青', '#3f62a0'], ['头巾黄', '#d9b45a'], ['外衣赭黄', '#8f7238'], ['衣领白', '#ece8de']] },
    { id: 'mondrian', by: '蒙德里安', title: '红、蓝、黄的构成', year: '1930', tip: '黑白打底，一块纯色就够。',
      pal: [['格子白', '#f4f2ec'], ['线条黑', '#141414'], ['红', '#c8102e'], ['蓝', '#1c3f94'], ['黄', '#f2c81b']] },
    { id: 'qianli', by: '王希孟', title: '千里江山图', year: '1113', tip: '青绿配绢本的赭黄，冷暖都偏沉稳。',
      pal: [['石青', '#2b6a8e'], ['石绿', '#4f9a84'], ['绢本赭黄', '#b08a4f'], ['墨', '#2c2a26'], ['绢色', '#d9c39a']] },
    { id: 'nighthawks', by: '霍珀', title: '夜游者', year: '1942', tip: '深绿和夜色做主体，一件红或木色当主角。',
      pal: [['夜色', '#1d2a2c'], ['店面深绿', '#2f4a40'], ['灯光黄', '#e3cf7a'], ['红裙', '#b0392f'], ['吧台木色', '#8b4a2b']] },
    { id: 'lilies', by: '莫奈', title: '睡莲', year: '1906', tip: '低对比的蓝紫绿，明度接近，边界柔和。',
      pal: [['水面蓝', '#5577a8'], ['倒影紫', '#8c7fae'], ['水草绿', '#5d8a7a'], ['睡莲粉', '#dba6b4'], ['深处墨绿', '#2f4f43']] },
    { id: 'interior', by: '哈默修伊', title: '室内（系列）', year: '约 1900', tip: '全是灰调，靠深浅和材质分层。',
      pal: [['墙面灰', '#8d8f8c'], ['窗光暖白', '#dcd9d0'], ['黑裙', '#25252a'], ['家具木色', '#7a6250'], ['阴影灰蓝', '#6f7d88']] },
  ];
  W.ARTISTS = [
    { id: 'hockney', by: '大卫·霍克尼', title: '撞色针织', tip: '鲜艳针织配衬衫，圆框眼镜，颜色不必成套。', like: ['knit', 'shirt', 'glasses', 'tie'],
      pal: [['明黄', '#e9b92c'], ['泳池蓝', '#5aa7d6'], ['红', '#d3402f'], ['草绿', '#4f9d5b'], ['米白', '#f0ead8']],
      wear: [['shirt', '#5aa7d6'], ['knit', '#e9b92c'], ['trousers', '#f0ead8'], ['glasses', '#1b1b1d'], ['leather', '#6b4630']] },
    { id: 'warhol', by: '安迪·沃霍尔', title: '西装配牛仔裤', tip: '上身正式，下身牛仔，全身只留黑、蓝、银。', like: ['blazer', 'jeans', 'shirt', 'tie', 'glasses'],
      pal: [['黑', '#161616'], ['牛仔蓝', '#4c6a92'], ['白', '#f3f3f1'], ['银', '#c9ccd1']],
      wear: [['shirt', '#f3f3f1'], ['blazer', '#161616'], ['jeans', '#4c6a92'], ['tie', '#161616'], ['glasses', '#c9ccd1'], ['boots', '#161616']] },
    { id: 'picasso', by: '毕加索', title: '海边画室', tip: '海军蓝和白的长袖，配宽松浅色裤子。', like: ['longtee', 'trousers', 'shorts'],
      pal: [['白', '#f3f1ea'], ['海军蓝', '#1f2f52'], ['沙色', '#c0ab82']],
      wear: [['longtee', '#1f2f52'], ['trousers', '#c0ab82'], ['leather', '#6b4630']] },
    { id: 'okeeffe', by: '乔治亚·欧姬芙', title: '黑与白', tip: '只用黑白，靠轮廓和一件首饰说话。', like: ['shirt', 'coat', 'trousers', 'necklace'],
      pal: [['黑', '#17171a'], ['白', '#f2f0ea'], ['骨色', '#dcd3c2']],
      wear: [['shirt', '#f2f0ea'], ['coat', '#17171a'], ['trousers', '#17171a'], ['necklace', '#c9ccd1'], ['leather', '#17171a']] },
    { id: 'basquiat', by: '巴斯奎特', title: '宽松西装', tip: '西装穿得随意：里面配 T 恤，脚下放松。', like: ['blazer', 'trousers', 'tee', 'sneakers'],
      pal: [['西装灰', '#6d6f73'], ['白', '#f3f1ea'], ['墨黑', '#1a1a1c'], ['颜料蓝', '#2f5fae'], ['颜料红', '#c0392b']],
      wear: [['tee', '#f3f1ea'], ['blazer', '#6d6f73'], ['trousers', '#6d6f73'], ['sneakers', '#f3f1ea']] },
  ];
  W.SCHEMES = [
    { id: 'auto', title: '自动', tip: '每套都用最合适的配色关系，由衣橱决定。', dots: [20, 80, 200, 300] },
    { id: 'accent', title: '中性色加点缀', tip: '黑白灰做底，全身只有一处颜色。最不容易出错。', dots: [25] },
    { id: 'mono', title: '同色系', tip: '同一个色相，拉开深浅。显高，也显整齐。', dots: [235, 250] },
    { id: 'analog', title: '邻近色', tip: '色轮上相邻的颜色，例如蓝配绿，柔和有层次。', dots: [195, 245] },
    { id: 'comp', title: '互补色', tip: '色轮上相对的颜色，例如蓝配橙黄。一大一小才好看。', dots: [70, 250] },
  ];
  W.OCCASIONS = [['daily', '日常', 0.9], ['work', '上班', 1.5], ['formal', '正式', 1.95], ['sport', '运动', 0.35]];

  let n = 0;
  const it = (type, name, color, x) => Object.assign({ id: 'item-s' + (++n), type, name, color, brand: '', link: '', qty: 1, dirty: 0, wears: 0, last: '', warm: W.TYPES[type].warm, photo: '' }, x);
  W.demo = () => { n = 0; return [
    it('tee', '白短袖', '#f7f7f5', { qty: 3, dirty: 1 }),
    it('tee', '黑短袖', '#1b1b1d', { dirty: 1 }),
    it('longtee', '灰色长袖 T', '#85888c'),
    it('longtee', '薄长袖', '#23304d', { wears: 1 }),
    it('shirt', '白衬衫', '#f7f7f5'),
    it('shirt', '雾蓝衬衫', '#8fabc4'),
    it('thinhoodie', '薄卫衣', '#c3c5c8'),
    it('hoodie', '运动卫衣', '#264a3c'),
    it('hoodie', '黑卫衣', '#1b1b1d', { dirty: 1 }),
    it('knit', '芥末黄毛衣', '#d0a02f'),
    it('knit', '酒红毛衣', '#6f2233'),
    it('jacket', '军绿夹克', '#5d6447'),
    it('blazer', '黑色西装外套', '#1b1b1d'),
    it('coat', '驼色大衣', '#b98f5e'),
    it('puffer', '厚羽绒服', '#23304d'),
    it('jeans', '牛仔裤', '#4c6a92', { wears: 2 }),
    it('trousers', '黑色阔腿裤', '#1b1b1d'),
    it('trousers', '灰西裤', '#85888c'),
    it('shorts', '黑色运动短裤', '#1b1b1d'),
    it('shorts', '卡其短裤', '#c0ab82'),
    it('longjohns', '薄秋裤', '#4a4c50', { qty: 2 }),
    it('sneakers', '白球鞋', '#f7f7f5'),
    it('leather', '黑皮鞋', '#1b1b1d'),
    it('headphones', '银色头戴耳机', '#c9ccd1'),
    it('necklace', '银项链', '#c9ccd1'),
    it('tie', '深紫领带', '#43294a'),
    it('scarf', '灰围巾', '#85888c'),
    it('crossbody', '黑色斜挎包', '#1b1b1d'),
    it('tote', '米色帆布袋', '#ece3d0'),
    it('watch', '银色手表', '#c9ccd1'),
    it('cap', '藏青棒球帽', '#23304d'),
  ]; };
})(globalThis);
