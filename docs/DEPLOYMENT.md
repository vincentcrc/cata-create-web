# 部署 Cata Create Web

[English](#english) · [返回项目](../README.md)

## 从空目录启动

使用 Node.js 24 和 npm。在仓库根目录运行。

```sh
npm run setup
npm run build
npm run preview
```

打开 [127.0.0.1:4640](http://127.0.0.1:4640/)。开发时换用 `npm run dev`。开发、预览和本地体验包都默认使用 4640 端口，每次启动一种。

构建会核验样片的校验值、整理镜头与音轨、打包两个本机助手和提示词，并检查公开文件清单。素材、字体和第三方许可都随网页发布。普通构建不会触发模型生成。

## 静态托管

将 `web/dist/` 的内容放在站点根目录。路由使用 URL 片段，支持从 `/#/demo-canvas` 直接打开样片。应用使用根路径资源，发布到 `/项目名/` 子目录前要调整资源路径。不要发布源码根目录、项目备份或本机助手的运行目录。

- 使用 HTTPS，配置正确的 MP4、M4A、WebP、Woff2 类型和 HTTP Range 响应。建议将 [响应头](../web/public/_headers) 迁移到托管服务。
- 静态版的快讯使用随包快照并过滤过期条目，价格是有日期的估算。可在自有站点实现同源的 `/.netlify/functions/model-news`，缺少接口时会保留快照。详见[快讯说明](NEWS.md)。
- 使用 Netlify 时，把 Fork 关联到自己的新站点，仓库根目录的 [netlify.toml](../netlify.toml) 会构建网页并部署可选的公开快讯函数。该函数在服务端访问外部公开来源，使用所部署站点自己的存储。纯静态托管只需发布构建结果。
- 不需要配置登录、邮件或模型密钥。公开部署请勿把个人密钥写进构建变量、前端代码或静态文件。

## 让自己的域名配对本机助手

Cata Connect 和项目 MCP 只信任一个来源。默认是 `http://127.0.0.1:4640`。在构建时传入自己的完整 HTTPS 来源，不带路径、参数或通配符。

```sh
CATA_WEB_ORIGIN=https://studio.example.org npm run build
```

Windows PowerShell 可先运行 `$env:CATA_WEB_ORIGIN = "https://studio.example.org"`，再执行 `npm run build`。托管平台可设置同名构建变量。变量只改变下载包中的来源与说明，不改绑定地址，也不会自动启动任何助手。

打开自己部署的「模型连接」，下载对应的 [Cata Connect](../connect/README.md) 或 [项目 MCP](../mcp/README.md)。确认工具标出的来源与地址栏一致，停止旧版再启动。域名变更后需重新构建并更新本机下载包。连接器不应该部署到公网。

## 打包供本机试用

保持默认来源，准备 Python 3.9+。以下命令会生成 `release/Cata-Create-Web.zip` 和 SHA-256 校验文件。

```sh
npm run build
python3 -B scripts/package.py
```

解压后在新文件夹运行 `python3 start.py`。需要在无桌面的环境启动时，加上 `--no-open`。应用只监听本机地址，打开 [本机样片画布](http://127.0.0.1:4640/#/demo-canvas) 即可体验。

## English

Use Node.js 24 and npm. From the repository root run `npm run setup`, then `npm run build` and `npm run preview`. The dev server, preview server and prebuilt ZIP all use port 4640. Start one at a time.

Deploy the contents of **web/dist** at the root of a dedicated HTTPS site. Assets use root-relative paths. Serve byte ranges for media and apply [the header rules](../web/public/_headers) on your host. Hash routes need no fallback rewrite. The static UI uses bundled news if the optional same-origin endpoint is unavailable. The Netlify configuration also builds an optional function for public news using the deployed site's own storage.

To package companions for your site, set `CATA_WEB_ORIGIN` to one exact origin such as `https://studio.example.org` **before** building. Download both tools from that deployment. Check that the address printed by the tool matches the browser origin. Never expose a local companion as a public service or embed credentials in your build.

To build the downloadable local preview, leave the origin at its default, build, then run `python3 -B scripts/package.py`. Extract the ZIP and use `python3 start.py` or `py -3 start.py` on Windows. Use `--no-open` to suppress automatic browser launch.
