# 电子礼物相册

一份可以在浏览器里打开的礼物：点开礼盒，翻开一本只属于 TA 的相册。

- 纯 HTML / CSS / JavaScript，无构建、无框架、无第三方运行时依赖
- 本地模式：双击 `index.html` 即可，数据保存在当前浏览器，不联网、不上传
- v2 云模式：可选接 Cloudflare Worker 后端，微信扫码登录，照片随账号存云端（R2），多账号数据互相隔离

## 怎么用

1. 双击 `index.html`（推荐），或在本目录运行 `python -m http.server` 后访问 `http://127.0.0.1:8000`
2. **点击礼盒**（或向上滑动，或「跳过动画」）进入翻页书
3. 翻页方式（无翻页按钮）：
   - 点击照片**左右两侧**翻页
   - 拖动书页左右平移翻页（轻量过渡，不做写实 3D）
   - 键盘 ← / → 键
4. 照片保持原比例完整展示、不贴边、四周无黑边；书页下方有丝带连接两侧照片
5. 右下角「＋」导入自己的照片（自动压缩到最长边 1600px）
   - 本地模式：存入当前浏览器的 IndexedDB
   - 云模式：未登录时点「＋」先弹微信登录，登录后照片上传云端
6. 管理模式可对导入照片：**拖动调整在书页里的位置**（✥）、**裁剪**（✂）、删除（×，需确认）；打包的礼物照片不可删
7. 全站**行楷字体**（Windows 用系统华文行楷，其他设备用内置开源行书字体，离线可用）；礼盒为**蓝色 3D** 造型 + **银白渐变丝带**，开盒伴随炫光与 🎉 礼花
8. 窄屏（<1100px）自动切换为单页模式

## 准备一份属于自己的礼物

1. 把你的照片按顺序命名为 `photo-01.jpg`、`photo-02.jpg`…（或 svg/png/webp），放进 `images/` 目录
2. 编辑 `images/manifest.json`，把 `file` 字段改成实际文件名；顺序即相册顺序
3. 打开 `index.html`，打包照片自动成为相册内容；使用者的导入照片会追加在最后

## 目录结构

```
index.html                入口页面
assets/css/               样式（tokens/base/gift/book/importer/cropper）
assets/js/core/           核心：util / store(IndexedDB) / catalog(页模型) /
                          compress(图片压缩) / photoApi(账号与照片云接口抽象)
assets/js/pages/          页面：gift(礼盒) / book(翻页书) / importer(导入) /
                          auth(微信登录) / cropper(裁剪)
assets/js/app.js          应用入口与视图切换
images/manifest.json      打包照片清单
backend/                  Cloudflare Worker 后端（微信登录 + 照片云存储，可选）
tests/                    自动化测试（Edge headless + 本地 HTTP 服务）
PRD.md                    产品需求文档
DEV_PLAN.md               开发计划
LICENSE                   MIT 许可
```

## 云模式（微信登录 + 照片云端存储）

默认本地模式（`ALBUM_API_BASE` 未配置时自动走本地 mock）。启用云模式：

1. 按 `backend/README.md` 部署 Worker（需要 Cloudflare 账号与微信开放平台网站应用）
2. 部署前端时把 `index.html` 中的 `window.ALBUM_API_BASE` 设置为 Worker 地址
3. 未登录访客仍可看打包照片；登录后「＋」上传照片，照片按 openid 隔离存储于 R2，登录另一账号互不可见

## 运行测试

需要 Windows 与 Edge（Chromium）：

```
python tests\run_tests.py
```

也可以只跑某个文件，例如 `python tests\run_tests.py tests\book.test.html`。
测试在临时目录启动 Edge headless，不依赖 Node 或任何第三方库。当前共 113 个用例，覆盖点击/滑动开盒与炫光礼花、蓝色 3D 礼盒、行楷字体加载、点击两侧/滑动/键盘翻页（无按钮）、导入压缩、位置调整、裁剪、账号隔离与 Worker 接口契约。

## 数据与隐私

- 本地模式：导入的照片压缩后以 Blob 存入 IndexedDB（库名 `gift-album`）；打包照片始终从 `images/` 目录读取，与使用者导入的数据物理分离
- 云模式：照片元数据在 KV、文件在 R2，按 openid 隔离；会话 Cookie 30 天、HttpOnly
- 第一版不提供导出/备份；清空浏览器站点数据会同时清掉导入的照片（打包照片不受影响）

## 许可

MIT License，见 [LICENSE](LICENSE)。
