<picture>
  <source media="(prefers-color-scheme: dark)" srcset="studio/public/brand/wordmark-dark.svg">
  <img src="studio/public/brand/wordmark-light.svg" alt="Cata Create" width="345">
</picture>

[English](README.en.md) · [在线试用](https://catacreate.com/#/demo-canvas) · [下载体验包](https://github.com/vincentcrc/cata-create-web/releases/latest/download/Cata-Create-Web.zip) · [Fork 到自己的 GitHub](https://github.com/vincentcrc/cata-create-web/fork)

**把剧本、角色、分镜和试剪放在同一张画布上。** Cata Create Web 是一间在浏览器里运行的动画工作室。打开《雾岛来信》，把机械燕子、飞行员和水上飞机连到同一个镜头，改一段运镜，再试剪自己的版本。整个过程无需注册，也不用配置模型。

**[▶ 观看 Cata Create 宣传片《让一封信飞过海》 · 00:30](https://catalystworkslab.com/assets/media/cata-create-trailer.mp4)**

[![点击观看 30 秒宣传片《让一封信飞过海》。机械燕子带着信，与橙色水上飞机并肩飞行。](docs/cata-create-trailer.webp)](https://catalystworkslab.com/assets/media/cata-create-trailer.mp4)

## 先试一个镜头

[![《雾岛来信》的创作画布，角色和道具连到分镜，再送入试剪](docs/canvas.jpg)](https://catacreate.com/#/demo-canvas)

1. 打开[在线样片画布](https://catacreate.com/#/demo-canvas)，或在本地版首页点「样片画布」。选择第三镜「并肩飞行」，查看关联参考图和动作描述。
2. 点「试剪」，拖动镜头调整顺序，缩短一个片段的出点，按播放键听听螺旋桨的声音能不能接上。
3. 点「导出项目」保存可继续编辑的 `.cata` 文件。浏览器支持编码时，也可以导出 720p 视频。样片的[十个镜头、原画、提示词和混音方法](studio/examples/letter-run/README.md)都在仓库里。

![试剪台，左侧是素材，中间是预览，下方是十段视频和同步混音](docs/editor.jpg)

## 在自己的电脑上打开

**只想试用**　下载[编译好的体验包](https://github.com/vincentcrc/cata-create-web/releases/latest)，完整解压。准备 Python 3.9 或更高版本，在解压后的文件夹运行 `python3 start.py`，Windows 用 `py -3 start.py`。浏览器会自动打开。按 Ctrl+C 停止。这一版包含样片，不需要 Node.js。

**想改代码**　准备 Node.js 24、npm 和 Git。用自己的地址克隆 Fork，或直接从本仓库开始。

```sh
git clone --depth 1 https://github.com/vincentcrc/cata-create-web.git
cd cata-create-web
npm run setup
npm run dev
```

打开 [本机工作台](http://127.0.0.1:4640/)。只开发前端时可用 `npm --prefix web ci` 代替 `npm run setup`。开发和预览共用同一地址，切换前先停止上一个进程。

## 可以从哪里改起

| 想尝试的改动 | 对应代码与说明 |
| --- | --- |
| 给角色卡增加信息，调整画布连线 | [画布](web/src/canvas.tsx) · [连线与撤销测试](web/tests/workflow.spec.ts) |
| 按分集管理长篇故事，让多集共用一套角色 | [分集与分段](web/src/episodes.tsx) · [数据结构](web/src/series.ts) |
| 让模型拆镜头，先审阅再追加分镜 | [分镜规划](web/src/planning.tsx) · [接入自己的模型](docs/PROVIDERS.md) |
| 导入素材、调整出入点、导出视频 | [试剪](web/src/cut.tsx) · [导出](web/src/export.ts) · [项目备份](web/src/store.ts) |
| 让本机 Agent 读取选中的项目，或连接自己的生成服务 | [项目 MCP](mcp/README.md) · [Cata Connect](connect/README.md) |
| 维护公开模型快讯、订阅和用量价格比较 | [快讯与比价说明](docs/NEWS.md) · [公开快照](newsroom/editions.json) · [费率](web/src/rates.ts) |

## 部署自己的版本

```sh
npm run build
npm run preview
```

将 **`web/dist`** 部署到独立域名的根路径。只发布这个目录。静态部署可使用随包快讯，仓库还提供可选的 Netlify 快讯函数。若要在自有域名使用本机配对工具，请在构建时设置站点来源，并从自己的站点下载配套工具。详见[部署与自托管](docs/DEPLOYMENT.md)。

## 作品和账号

- 项目按浏览器和站点地址保存在本机。线上演示、本地版和自己的域名各有独立的项目库。更换设备、清除站点数据或退出无痕窗口前请导出备份。
- 这是无需登录的社区版。在线演示由官方站点提供。社区版不包含官方账号系统、反馈收件和运营后台。
- 连接模型和本机 Agent 都是可选操作。使用自己的账号，提交前核对发送内容、目标服务和费用。价格表是带日期的参考快照。请勿把密钥或私人项目提交到仓库。

[参与开发](CONTRIBUTING.md) · [安全说明](SECURITY.md) · [品牌使用](studio/docs/BRAND.md)

代码和文档沿用 [MIT 许可证](LICENSE)。《雾岛来信》由 AI 辅助制作，在贡献者有权授权的范围内按同样条件提供。名称和标志不随软件许可转让商标权。第三方库、模型与服务适用各自条款，构建会生成 `notices.txt`。
