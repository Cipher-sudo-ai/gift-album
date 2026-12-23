/* 电子礼物相册 · Cloudflare Worker 后端
   职责：微信扫码登录（开放平台网站应用）、会话 Cookie、照片元数据（KV）、照片文件（R2）。
   接口与前端 assets/js/core/photoApi.js 的 http 实现一一对应。
   部署前：wrangler.toml 里填 WECHAT_APPID，并用 wrangler secret put WECHAT_SECRET。
   注意：本文件是 ES Module（export default），由 Cloudflare Worker 直接加载。 */

const SESSION_COOKIE = "album_session";
const SESSION_TTL = 60 * 60 * 24 * 30; // 会话 30 天
const PLACEHOLDER_RE = /^<[^>]*>$/; // 形如 <xxx> 视为未配置的占位符

function now() { return Date.now(); }

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}

function err(message, status) {
  return json({ error: message }, status || 500);
}

/* ---------- 可单独测试的纯函数 ---------- */

export function parseCookie(header, name) {
  if (!header) return null;
  var parts = String(header).split(";");
  for (var i = 0; i < parts.length; i++) {
    var kv = parts[i].split("=");
    if (kv.length >= 2 && kv[0].trim() === name) {
      return decodeURIComponent(kv.slice(1).join("=").trim());
    }
  }
  return null;
}

export function makeSessionToken() {
  var buf = new Uint8Array(32);
  crypto.getRandomValues(buf);
  var s = "";
  for (var i = 0; i < buf.length; i++) s += ("0" + buf[i].toString(16)).slice(-2);
  return s;
}

export function photoKey(openid, id) {
  return String(openid) + "/" + String(id);
}

export function buildLoginUrl(appid, redirectUri, state) {
  if (!appid || PLACEHOLDER_RE.test(String(appid))) return null;
  var q = new URLSearchParams({
    appid: String(appid),
    redirect_uri: String(redirectUri),
    response_type: "code",
    scope: "snsapi_login",
    state: String(state || "")
  });
  return "https://open.weixin.qq.com/connect/qrconnect?" + q.toString() + "#wechat_redirect";
}

/* 返回 CORS 响应头；来源不在白名单时返回 null（不带 CORS 头，浏览器侧拦截） */
export function corsHeaders(env, origin) {
  var allowed = String((env && env.ALLOWED_ORIGINS) || "")
    .split(",")
    .map(function (s) { return s.trim(); })
    .filter(Boolean);
  if (!origin || allowed.indexOf(origin) === -1) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

/* ---------- 会话 ---------- */

async function currentUser(request, env) {
  var token = parseCookie(request.headers.get("Cookie"), SESSION_COOKIE);
  if (!token) return null;
  try {
    return await env.KV.get("session:" + token, "json");
  } catch (e) {
    return null;
  }
}

export function cookieString(value, maxAge) {
  return SESSION_COOKIE + "=" + encodeURIComponent(value) +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + maxAge +
    "; Secure";
}

/* ---------- 微信 ---------- */

async function wechatUserinfo(appid, secret, code) {
  var atUrl = "https://api.weixin.qq.com/sns/oauth2/access_token?appid=" +
    encodeURIComponent(appid) + "&secret=" + encodeURIComponent(secret) +
    "&code=" + encodeURIComponent(code) + "&grant_type=authorization_code";
  var atRes = await fetch(atUrl);
  var atData = await atRes.json();
  if (!atData || !atData.access_token || !atData.openid) {
    var e = new Error("微信授权失败" + (atData && atData.errcode ? "（errcode " + atData.errcode + " " + (atData.errmsg || "") + "）" : ""));
    e.status = 502;
    throw e;
  }
  var uiUrl = "https://api.weixin.qq.com/sns/userinfo?access_token=" +
    encodeURIComponent(atData.access_token) + "&openid=" +
    encodeURIComponent(atData.openid) + "&lang=zh_CN";
  var uiRes = await fetch(uiUrl);
  var ui = await uiRes.json().catch(function () { return null; });
  return {
    openid: atData.openid,
    nickname: (ui && ui.nickname) || "微信用户",
    avatar: (ui && ui.headimgurl) || ""
  };
}

/* ---------- 照片 ---------- */

async function listPhotos(env, openid) {
  var raw = await env.KV.get("user:" + openid, "json");
  return Array.isArray(raw) ? raw : [];
}

async function savePhotos(env, openid, photos) {
  await env.KV.put("user:" + openid, JSON.stringify(photos));
}

function photoRecord(meta, id, file, origin) {
  var posX = (meta && typeof meta.posX === "number") ? meta.posX : null;
  var posY = (meta && typeof meta.posY === "number") ? meta.posY : null;
  return {
    id: id,
    source: "imported",
    name: (meta && meta.name) || (file && file.name) || "照片",
    width: (meta && typeof meta.width === "number") ? meta.width : null,
    height: (meta && typeof meta.height === "number") ? meta.height : null,
    sizeBytes: file ? file.size : ((meta && typeof meta.sizeBytes === "number") ? meta.sizeBytes : null),
    addedAt: (meta && typeof meta.addedAt === "number") ? meta.addedAt : now(),
    posX: posX,
    posY: posY,
    createdAt: now(),
    updatedAt: now(),
    url: origin + "/api/photos/" + encodeURIComponent(id) + "/file"
  };
}

function newPhotoId() {
  return "p-" + now() + "-" + Math.floor(Math.random() * 1e6);
}

/* ---------- 路由 ---------- */

export async function handleRequest(request, env) {
  var url = new URL(request.url);
  var path = url.pathname;
  var origin = request.headers.get("Origin");
  var cors = corsHeaders(env, origin);

  function withCors(resp) {
    if (!cors) return resp;
    var h = new Headers(resp.headers);
    Object.keys(cors).forEach(function (k) { h.set(k, cors[k]); });
    return new Response(resp.body, { status: resp.status, headers: h });
  }

  if (request.method === "OPTIONS") {
    return withCors(new Response(null, { status: 204 }));
  }

  /* 健康检查/首页 */
  if (path === "/" || path === "/api") {
    return withCors(json({ ok: true, service: "gift-album-api", version: "v2" }));
  }

  /* 会话 */
  if (path === "/api/me") {
    var user = await currentUser(request, env);
    return withCors(json({ user: user }));
  }

  if (path === "/api/login/url") {
    var appid = env.WECHAT_APPID;
    if (!appid || PLACEHOLDER_RE.test(String(appid))) {
      return withCors(err("微信 AppID 未配置：请先替换 Worker 变量 WECHAT_APPID 并设置密钥 WECHAT_SECRET", 503));
    }
    var redirectUri = url.origin + "/api/oauth/callback";
    var loginUrl = buildLoginUrl(appid, redirectUri, url.searchParams.get("state") || "");
    if (!loginUrl) return withCors(err("微信 AppID 未配置", 503));
    return withCors(json({ url: loginUrl }));
  }

  if (path === "/api/oauth/callback") {
    var code = url.searchParams.get("code") || "";
    var state = url.searchParams.get("state") || url.origin + "/";
    if (!code) {
      return new Response("missing code", { status: 400 });
    }
    try {
      var info = await wechatUserinfo(env.WECHAT_APPID, env.WECHAT_SECRET, code);
      var token = makeSessionToken();
      await env.KV.put("session:" + token, JSON.stringify(info), { expirationTtl: SESSION_TTL });
      var resp = new Response(null, {
        status: 302,
        headers: { Location: state }
      });
      /* 某些运行环境（含 Chromium 的 Response 构造器）会丢弃 Set-Cookie 头，改为构造后追加 */
      resp.headers.append("Set-Cookie", cookieString(token, SESSION_TTL));
      return resp;
    } catch (e) {
      return new Response(String(e.message || "微信授权失败"), { status: e.status || 502 });
    }
  }

  if (path === "/api/logout") {
    var t = parseCookie(request.headers.get("Cookie"), SESSION_COOKIE);
    if (t) await env.KV.delete("session:" + t);
    var resp = json({ ok: true });
    resp.headers.append("Set-Cookie", SESSION_COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
    return withCors(resp);
  }

  /* 照片 */
  if (path === "/api/photos" && request.method === "GET") {
    var u1 = await currentUser(request, env);
    if (!u1) return withCors(err("未登录", 401));
    var photos = await listPhotos(env, u1.openid);
    return withCors(json({ photos: photos }));
  }

  if (path === "/api/photos" && request.method === "POST") {
    var u2 = await currentUser(request, env);
    if (!u2) return withCors(err("未登录", 401));
    var fd;
    try { fd = await request.formData(); } catch (e) { return withCors(err("请求体应为 multipart/form-data", 400)); }
    var file = fd.get("file");
    var metaRaw = fd.get("meta");
    if (!file || !metaRaw) return withCors(err("缺少 file 或 meta 字段", 400));
    var meta;
    try { meta = JSON.parse(metaRaw); } catch (e) { return withCors(err("meta 不是合法 JSON", 400)); }
    var id = newPhotoId();
    await env.PHOTOS.put(photoKey(u2.openid, id), file.stream ? file.stream() : file, {
      httpMetadata: { contentType: file.type || "image/jpeg" }
    });
    var rec = photoRecord(meta, id, file, url.origin);
    var all = await listPhotos(env, u2.openid);
    all.push(rec);
    await savePhotos(env, u2.openid, all);
    return withCors(json({ photo: rec }, 201));
  }

  var fileMatch = path.match(/^\/api\/photos\/([^/]+)\/file$/);
  if (fileMatch && request.method === "GET") {
    var u3 = await currentUser(request, env);
    if (!u3) return withCors(err("未登录", 401));
    var fid = decodeURIComponent(fileMatch[1]);
    var obj = await env.PHOTOS.get(photoKey(u3.openid, fid));
    if (!obj) return withCors(err("照片不存在", 404));
    var ct = (obj.httpMetadata && obj.httpMetadata.contentType) || "application/octet-stream";
    return withCors(new Response(obj.body, {
      headers: {
        "Content-Type": ct,
        "Cache-Control": "private, max-age=31536000, immutable"
      }
    }));
  }

  var oneMatch = path.match(/^\/api\/photos\/([^/]+)$/);
  if (oneMatch) {
    var u4 = await currentUser(request, env);
    if (!u4) return withCors(err("未登录", 401));
    var pid = decodeURIComponent(oneMatch[1]);

    if (request.method === "DELETE") {
      var delAll = await listPhotos(env, u4.openid);
      var kept = delAll.filter(function (r) { return r.id !== pid; });
      if (kept.length === delAll.length) return withCors(err("照片不存在", 404));
      await savePhotos(env, u4.openid, kept);
      await env.PHOTOS.delete(photoKey(u4.openid, pid));
      return withCors(json({ ok: true }));
    }

    if (request.method === "PATCH") {
      var patch = {};
      var newFile = null;
      var ct = request.headers.get("Content-Type") || "";
      if (ct.indexOf("multipart/form-data") === 0) {
        var pfd;
        try { pfd = await request.formData(); } catch (e) { return withCors(err("请求体解析失败", 400)); }
        newFile = pfd.get("file") || null;
        var mRaw = pfd.get("meta");
        if (mRaw) {
          try { patch = JSON.parse(mRaw); } catch (e) { return withCors(err("meta 不是合法 JSON", 400)); }
        }
      } else {
        try { patch = await request.json(); } catch (e) { return withCors(err("请求体不是合法 JSON", 400)); }
      }
      var updAll = await listPhotos(env, u4.openid);
      var idx = -1;
      updAll.forEach(function (r, i) { if (r.id === pid) idx = i; });
      if (idx < 0) return withCors(err("照片不存在", 404));
      var rec = updAll[idx];
      ["name", "width", "height", "sizeBytes", "addedAt", "posX", "posY"].forEach(function (k) {
        if (patch && typeof patch[k] !== "undefined") rec[k] = patch[k];
      });
      if (newFile) {
        await env.PHOTOS.put(photoKey(u4.openid, pid), newFile.stream ? newFile.stream() : newFile, {
          httpMetadata: { contentType: newFile.type || "image/jpeg" }
        });
        rec.sizeBytes = newFile.size;
      }
      rec.updatedAt = now();
      updAll[idx] = rec;
      await savePhotos(env, u4.openid, updAll);
      return withCors(json({ photo: rec }));
    }
  }

  return withCors(err("Not Found", 404));
}

export default { fetch: handleRequest };
