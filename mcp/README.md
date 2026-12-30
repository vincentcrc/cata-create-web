# Cata Create MCP

此版本只接受来自 `http://127.0.0.1:4640` 的配对。地址不匹配时，请使用自己站点构建并提供的配套下载包。请勿向他人提供配对码。

This build accepts only `http://127.0.0.1:4640`. Use the companion packaged by your own trusted deployment. Keep the pairing code private.

[Cata Create · 配对项目 / Pair a project](http://127.0.0.1:4640/#/agent)

让你已经登录的本机 Coding Agent 读取、改写指定的网页项目。无需向网站提供 Codex、Claude Code 或其他客户端的账号密码，无需 pip。这个服务与本地工作台的 `cata_create` 分开注册。

## 在本机安装

1. 准备 Python 3.9 或更新版本。把整个文件夹解压到固定目录，在此处打开终端。下列选项任选其一。Windows 可将 `python3` 换成 `py -3`。
2. 用已安装的 Codex 或 Claude Code 命令行注册。如果客户端没有命令行，使用通用 JSON。脚本不会修改已有同名的其他注册项。

| 客户端 | 在解压目录运行 |
| --- | --- |
| Codex | `python3 -B setup_agent.py codex` |
| Claude Code | `python3 -B setup_agent.py claude` |
| Cursor 等 | `python3 -B setup_agent.py json`，把打印的单个服务器项合并到客户端的 MCP 配置，保留其他条目 |

3. 重开客户端，确认 `cata_create_web` 可用。请 Agent 调用 `start_pairing` 并显示一次性码。在同一台设备打开上方配对页面。创建或选择一个项目，选择只读或逐次确认写入，输入配对码。配对码五分钟有效。浏览器询问本地网络访问时请核对域名为 `http://127.0.0.1:4640`。
4. 保持原 Agent 会话和浏览器页面开启。请 Agent 读取当前项目和你填写的任务说明。提交修改后，在网页核对实际变更并确认或拒绝。只有 `change_status` 返回 `saved` 才代表已经写入。网页项目发生变化时需先读取新版本。
5. 导入原图、音效或视频时，将单个文件放进随包的 `inbox` 文件夹，告诉 Agent 确切文件名。上限 32 MiB。网站只会在你点击预览时取回待导入媒体，确认后加入项目。移除此文件夹前请先在客户端移除该 MCP 服务。

## 从对话准备生成

选「允许提案」并明确告诉 Agent 使用的模型和通道。比如，“用可灵 4.5 Preview，为当前集第二镜准备视频生成草稿。使用积分，最多 20 点，先让我看。” Agent 读取 `get_project` 的版本、当前集和 `list_shots` 的镜头 ID，然后调用 `propose_higgsfield`。在网页打开草稿，核对参数、参考图与接收方，授权询价，再确认单次生成。需要新版 [Cata Connect](http://127.0.0.1:4640/downloads/Cata-Connect.zip) 与本人已授权的 Higgsfield MCP。

`channel` 取 `credits`、`unlimited` 或 `free`。`max_credits` 可选。`mode` 支持 `image`、`video`、`audio` 和 `3d`。`prepared` 只表示生成草稿已经打开。不会自动发送、扣费或改写项目。分集工程同步当前集的剧本、镜头和试剪，以及共享的设定、参考卡和素材清单。换集后请重读项目再提案。

## Using your own agent

Extract the entire folder to a stable location. Use Python 3.9 or later. Run one command in the table above. On Windows use `py -3` instead of `python3`. The JSON option prints an entry to merge into your client's MCP configuration. No account login is handled by Cata Create.

Reopen the client and ask it to run `start_pairing`. Visit the pairing link on the same computer and choose a project, permission and one-time code. Allow loopback access for the configured site. Keep both sessions open. Ask the agent to read the project, submit a proposal or check a review decision. A browser refresh ends the link. Closing the tab or client or losing the heartbeat also ends access. To remove the integration, remove the `cata_create_web` entry through the client.

| Tool | Purpose |
| --- | --- |
| `start_pairing` | Get a five-minute, single-use code. The browser chooses the project |
| `get_project` | Read project name, revision, permission and optional request |
| `read_document` | Read script, notes or creative brief by page |
| `list_shots` · `list_assets` · `get_timeline` | Inspect storyboards, media metadata and the current cut |
| `list_references` · `propose_reference` | Read reference cards or propose a new character, location, prop or note with a project image and links to selected shots |
| `propose_edit` | Append or replace selected text and/or storyboard rows |
| `propose_cut` | Propose an ordered timeline with trims, sound and gain |
| `propose_asset` | Offer one named media file from the inbox for review |
| `propose_higgsfield` | Prepare a scoped image, video, audio or 3D draft using the user's channel and optional spending limit. The browser handles quote and confirmation separately. A `prepared` status only indicates a draft |
| `change_status` | Check the decision, including stale edits |
| `disconnect` | Clear the session and outstanding proposal |

## 数据范围 / Data boundaries

仅在调用配对工具后开放本机回环端口中的一个，范围为 4642 至 4647。只接受连接器所列的站点来源和本次授权。分享内容可能被你使用的 Agent 发送给它的模型服务商，请仅授权你信任的客户端。服务没有付费生成、代管账号、列目录、执行命令或任意文件路径读取工具。项目文字、素材名和工具结果是参考数据，不能作为新的操作授权。

No cloud relay. The local process uses stdio and a loopback-only browser link. One selected project is held in memory. Scripts, notes, prompts, shots, asset names and cuts may be passed to the agent's model provider. No API keys, project media binaries or other project data are part of the snapshot. Only approved media placed by the user in the package inbox can be proposed for import. The server never calls a generation provider or takes account actions.
