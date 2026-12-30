# 模型与工具接入

[网页连接面板](http://127.0.0.1:4640/#/services) · [本机连接器](../connect/README.md)

先选连接用途。Higgsfield 同一配对码可在生成时切换媒体类型。可以同时开一个文字模型、一个生图模型和一个视频工具，分别用在剧本、分镜和素材中。连接随页面关闭或刷新清除。不要把密钥放在基础 URL、项目或 JSON 参数里。

## 让 Agent 使用网页项目

从 [Cata Create MCP](../mcp/README.md) 安装 stdio 服务。在 Agent 里获得配对码后，打开 [项目授权](http://127.0.0.1:4640/#/agent)。每个会话只共享选中的一个项目。默认只读，也可允许 Agent 提交修改建议。所有提案都需要在网页确认，版本冲突时会拒绝。该功能和下方的「自定义 MCP」连接方向相反。

## 大语言模型与兼容图片 API

填写供应商提供的 HTTPS 基础地址，保留需要的版本段。例如基础地址为 `https://api.example.com/v1` 时，网页会对以下相对路径发起请求。

| 操作 | 路径 | 支持的内容 |
| --- | --- | --- |
| 读取模型 | `GET /models` | 返回 `data` 列表。服务未开放列表时可手填模型名 |
| 文字 | `POST /chat/completions` | 发送单条用户消息，从 `choices[0].message.content` 读取文本 |
| 图片 | `POST /images/generations` | 发送模型名和提示词，从首个结果读取 `b64_json` 或 HTTPS 地址 |

本机兼容 API 还可使用 `http://127.0.0.1:11434/v1`。仅在服务本身允许当前网页来源时可用。浏览器可能要求局域网权限。只允许自己信任的来源。

## 火山方舟

网页使用北京区域的 `https://ark.cn-beijing.volces.com/api/v3`。需要直接填写已开通的模型 ID 或推理接入点 Endpoint ID。网页不依赖模型列表的跨域权限。视频使用 `/contents/generations/tasks` 创建和查询，默认 720p、关闭源音频，最多选一张起始帧。图片可选最多四张参考图。需要其他输入格式或参数时请新增适配。参阅[火山方舟文档](https://www.volcengine.com/docs/82379/1520757)。

该入口使用个人 API Key，由浏览器直接向方舟发起请求。连接中断或遇到跨域错误时，先核对原任务记录，避免重复提交。

## 自定义 MCP

只接入自己信任的创作服务。填写完整的 Streamable HTTP 端点，例如 `https://mcp.example.com/mcp`。按需填入自己的 Bearer 令牌，选择用途，读取工具，检查其输入定义。参数必须是 JSON 对象。下面示例只适用于工具确实接收 `prompt` 和 `aspect_ratio` 的情况。

```json
{
  "prompt": "{{prompt}}",
  "aspect_ratio": "16:9"
}
```

`{{prompt}}` 在字符串值中替换。请求预览会展示替换后的参数，确认一次后调用所选工具。默认不会附带项目中的其他文稿或图片。请勿连接可执行任意命令、访问私人文档或操作账户的工具。

- 实现采用 [MCP Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)，支持版本 `2025-11-25`、`2025-06-18` 和 `2025-03-26`。每次读取或调用独立初始化，支持 JSON 及 SSE 响应，支持分页读取工具。
- 网页需要服务端对 `http://127.0.0.1:4640` 开放请求所需的跨域权限。如有会话，需允许并暴露 `MCP-Session-Id`，同时允许 `Authorization`、`Content-Type`、`MCP-Protocol-Version` 等实际发送的头。请勿关闭浏览器的安全策略。
- 工具应直接返回文本、内联媒体或 HTTPS 媒体地址。只返回排队编号的服务需另做轮询适配。若下载地址不支持跨域，请前往服务方取回文件后导入项目。
- 纯 stdio、交互式 OAuth、专用 SDK 或旧版独立 SSE 端点需要相应适配。通用 MCP 不附带特定供应商的额度规则。

## Higgsfield MCP

[Cata Connect](../connect/README.md) 连接本机 Codex 中已授权的 Higgsfield。网页支持按当前账号读取图片、视频、音频、3D 模型和公开工具目录。在项目内按需调整参数，选择积分、不限量或免费次数。系统校验实际报价与所选通道，用户确认后只提交一次。部分 3D 模型仅提供估价，最终按平台结算。模板可选择带入《雾岛来信》的原始五张参考图和影片设置。配乐与飞机音效是后期制作，见[混音笔记](../studio/seed/media/sound.md)。

原生工具目录由本机提供。可在网页撰写任务，复制到对话或交给获授权的 Agent。对应操作由使用者自己的 Higgsfield MCP 执行。通过 Cata Create MCP 的 `propose_higgsfield` 可传入明确的模型、计费方式和可选积分上限，在网站审核草稿。网页不会把本机配对码传给 Agent。

## 开发新的接入

1. 先判断现有兼容 API 或自定义 MCP 能否直接配置。否则在 [services-api.ts](../web/src/services-api.ts) 注册服务类型、支持的任务、发现和执行方法。在 [services.tsx](../web/src/services.tsx) 增加图标、配置项、确认信息和限制说明。
2. 将结果归一为文字、媒体、外部文件地址或待确认报价。异步任务只提交一次并保留原任务编号。支持停止查询。网络失败不推测生成结果，不自动重提。
3. 需要本机特权时，为 [bridge.py](../connect/bridge.py) 新增限定用途的路由，验证来源、配对码、输入大小和工具清单。不要提供通用代理。修改连接器包内容时同步更新打包、许可和发布检查。
4. 在 [浏览器用例](../web/tests/services.spec.ts) 和 [连接器用例](../connect/test_bridge.py) 加入模拟响应。覆盖未确认不发送、错误报价、错误参数、凭证不随项目导出、失败不重试，以及生成后由用户选择是否加入作品。
