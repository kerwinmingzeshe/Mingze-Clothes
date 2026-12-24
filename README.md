# Mingze-Clothes（衣橱管家）

打开：https://kerwinmingzeshe.github.io/Mingze-Clothes/

按气温和保暖分，从干净的衣服里搭配一整套，并画出穿着效果。纯静态网页，不需要服务器。

- 数据只存在使用者自己的浏览器里，不会上传。
- 天气来自 [Open-Meteo](https://open-meteo.com/)，查询时会发送所填的城市名。
- 测试：`node dev/test.js`；完整流程：`node dev/e2e.js <截图文件夹>`（需要 Playwright）。
