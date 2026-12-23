# gift-album-api · 后端部署指南

电子礼物相册的后端：**微信扫码登录 + 照片元数据（KV）+ 照片文件（R2）**，跑在 Cloudflare Worker 上。
前端通过 `ALBUM_API_BASE` 指向本服务的根地址后自动从本地 mock 切换到线上接口（见前端 PRD §12.2）。

## 一、接口一览

| 方法 | 路径 | 说明 | 登录 |
| --- | --- | --- | --- |
| GET | `/api/me` | 当前用户；未登录返回 `{"user":null}` | 否 |
| GET | `/api/login/url?state=页面地址` | 返回微信扫码登录 URL（qrconnect） | 否 |
| GET | `/api/oauth/callback?code=&state=` | 微信回调：换 openid、种会话 Cookie、302 回 `state` | 否 |
| POST | `/api/logout` | 注销会话 | 否 |
| GET | `/api/photos` | 我的照片元数据列表 | 是 |
| POST | `/api/photos` | 上传（multipart：`file` + `meta` JSON） | 是 |
| PATCH | `/api/photos/:id` | 更新（JSON 或 multipart 换文件） | 是 |
| DELETE | `/api/photos/:id` | 删除照片与文件 | 是 |
| GET | `/api/photos/:id/file` | 取照片文件（`<img>` 直接引用，带 Cookie） | 是 |
| GET | `/` | 健康检查 | 否 |

- 会话：`album_session` Cookie，HttpOnly + SameSite=Lax，30 天（KV `session:<token>`，TTL 30 天）。
- 照片元数据：KV `user:<openid>` → JSON 数组（记录字段与前端一致：id/name/width/height/sizeBytes/posX/posY/addedAt/createdAt/updatedAt/url/source）。
- 照片文件：R2，key 为 `openid/照片id`；每个账号互相隔离（按登录 openid 过滤）。
- 未配置 AppID 时 `/api/login/url` 返回 503 和明确提示，绝不发出无效请求。

## 二、部署步骤（一次性）

前置：安装 [wrangler](https://developers.cloudflare.com/workers/wrangler/)（`npm i -g wrangler` 或 `npx wrangler`），并 `wrangler login`。

1. **创建 KV 命名空间**，把 id 填入 `wrangler.toml` 的 `KV_NAMESPACE_ID`：
   `wrangler kv namespace create ALBUM_KV`
2. **创建 R2 桶**，名字保持 `gift-album-photos`（或改 `bucket_name`）：
   `wrangler r2 bucket create gift-album-photos`
3. **微信开放平台**：申请「网站应用」，拿到 AppID/AppSecret。
   - 授权回调域（redirect_uri）填 Worker 域名，即 `https://gift-album-api.<你的账号>.workers.dev/api/oauth/callback`。
4. 修改 `wrangler.toml`：
   - `WECHAT_APPID` 替换占位值；
   - `ALLOWED_ORIGINS` 填前端实际来源（如 `https://cipher-sudo-ai.github.io`）。
5. 设置密钥（不写进文件）：
   `wrangler secret put WECHAT_SECRET`
6. 部署：
   `wrangler deploy`
7. 把前端部署时配置的 `ALBUM_API_BASE` 指向 `https://gift-album-api.<你的账号>.workers.dev`（在部署流程里设置，本地先留空走 mock）。

## 三、部署后冒烟（curl，人工执行）

替换 `https://gift-album-api.<你的账号>.workers.dev` 为真实 Worker 域名：

```bash
BASE=https://gift-album-api.<你的账号>.workers.dev
# 1. 健康检查
curl -s $BASE/ | head -c 200
# 2. 未登录取当前用户：应返回 {"user":null}
curl -s $BASE/api/me
# 3. 取微信登录地址：应返回 {"url":"https://open.weixin.qq.com/connect/qrconnect?..."}
curl -s "$BASE/api/login/url?state=https%3A%2F%2Fexample.com"
# 4. 未登录列照片：应返回 401 {"error":"未登录"}
curl -s -o /dev/null -w "%{http_code}\n" $BASE/api/photos
# 5. 走完微信扫码后（浏览器完成），用浏览器开发者工具看会话 Cookie，再在浏览器里
#    上传一张照片，确认列表与缩略图可读
```

## 四、常见问题

- **登录后前端一直停留在登录弹窗**：检查 `ALLOWED_ORIGINS` 是否包含前端 origin（浏览器控制台看 CORS 报错）。
- **微信回调 502**：`wrangler secret put WECHAT_SECRET` 没设置或 AppID 无效。
- **照片打不开**：图片请求需要登录 Cookie，未登录时前端不会渲染导入照片，属预期。
- **安全说明**：照片只归登录 openid 可见；R2 文件也按 openid 前缀隔离，不配置 R2 公开域名（不绑定 Custom Domain）。
