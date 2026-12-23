# 电子礼物相册

一份可以在浏览器里打开的礼物：点开礼盒，翻开一本只属于 TA 的相册。

- 完全本地运行：双击 `index.html` 或通过任意静态服务器访问即可
- 数据保存在当前浏览器（IndexedDB），不联网、不上传
- 无构建、无依赖、无框架：纯 HTML / CSS / JavaScript

## 怎么用

1. 双击 `index.html`（推荐），或在本目录运行 `python -m http.server` 后访问 `http://127.0.0.1:8000`
2. 点击礼盒（或「跳过动画」）进入翻页书
3. 翻页方式：
   - 点击页面左右两侧的三角符号（◀ ▶）翻页
   - 拖动书页左右平移翻页（轻量过渡，不做写实 3D）
   - 键盘 ← / → 键
4. 照片保持原比例完整展示，不会裁切；书页下方有丝带连接两侧照片
5. 右下角「＋」导入自己的照片（自动压缩到最长边 1600px，存进当前浏览器的 IndexedDB）
6. 工具栏「管理」可删除导入的照片（打包的礼物照片不可删）
7. 窄屏（<1100px）自动切换为单页模式

## 准备一份属于自己的礼物

1. 把你的照片按顺序命名为 `photo-01.jpg`、`photo-02.jpg`…（或 svg/png/webp），放进 `images/` 目录
2. 编辑 `images/manifest.json`，把 `file` 字段改成实际文件名；顺序即相册顺序
3. 打开 `index.html`，打包照片自动成为相册内容；使用者的导入照片会追加在最后

## 目录结构

```
index.html            入口页面
assets/css/           样式（tokens/base/gift/book/importer）
assets/js/core/       核心：util / store(IndexedDB) / catalog(页模型) / compress(图片压缩)
assets/js/pages/      页面：gift(礼盒) / book(翻页书) / importer(导入弹窗)
assets/js/app.js      应用入口与视图切换
images/manifest.json  打包照片清单
tests/                自动化测试（Edge headless + 本地 HTTP 服务）
PRD.md                产品需求文档
DEV_PLAN.md           开发计划
```

## 运行测试

需要 Windows 与 Edge（Chromium）：

```
python tests\run_tests.py
```

也可以只跑某个文件，例如 `python tests\run_tests.py tests\book.test.html`。
测试在临时目录启动 Edge headless，不依赖 Node 或任何第三方库。

## 数据与隐私

- 导入的照片压缩后以 Blob 存入 IndexedDB（库名 `gift-album`）
- 打包照片始终从 `images/` 目录读取，与使用者导入的数据物理分离
- 第一版不提供导出/备份；清空浏览器站点数据会同时清掉导入的照片（打包照片不受影响）

## 许可

MIT License，见 [LICENSE](LICENSE)。
