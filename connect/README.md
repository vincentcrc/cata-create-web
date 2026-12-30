# Cata Connect · Higgsfield MCP / Seedance API

此版本只接受来自 `http://127.0.0.1:4640` 的配对。地址不匹配时，请使用自己站点构建并提供的配套下载包。请勿向他人提供配对码。

This build accepts only `http://127.0.0.1:4640`. Use the companion packaged by your own trusted deployment. Keep the pairing code private.

[Cata Create 模型连接](http://127.0.0.1:4640/#/services) 可调用自己电脑上的 [Higgsfield MCP](https://higgsfield.ai/mcp)。写剧本、排分镜和试剪无需安装。火山方舟直接用 API Key。希望 Coding Agent 调用项目，请使用 [Cata Create MCP](http://127.0.0.1:4640/#/agent)。

## 连接

1. 使用 Python 3.9 或更新版本，以及已登录的 Codex CLI。先在 Codex 中授权 Higgsfield MCP。使用自己的账号，无需把供应商令牌填到网站。
2. 解压完整的 Cata Connect。更新时请先关掉旧连接器。在新目录运行 `python3 -B bridge.py`。Windows 可用 `py -3 -B bridge.py`。无需 pip。从源码运行时请保留相邻的 `studio` 目录。
3. 在同一台电脑访问 `http://127.0.0.1:4640/#/services`，选择 Higgsfield，按用途读取模型和额度。配对码只填在连接器所列的站点上。检查浏览器是否允许本站访问本机网络。选择模型后点击「本页使用」。刷新后需重新连接。
4. 在项目素材中选择图片、视频、音频或 3D。点「读取模型和额度」可以切换同类模型，按目录调整画质、时长等参数。可使用的通道包括积分、不限量或免费次数，取决于模型和账号。只想用特定权益时选对应通道。没有权益或估价不一致时会停止。
5. 授权询价将向服务商发送选中的参考素材和提示词。素材可能会保留在服务商的媒体库里。确认报价只提交一次。已锁定的报价四分钟内或服务商失效前有效。部分 3D 模型只能提供估价，无法强制执行积分上限。此时会在提交前复查参数和费用，用量仍以服务商实际结算为准。
6. 结果可下载。网页支持的图片、视频和音频可加入项目。3D 文件通过原件链接取回。停止等待不会取消服务商任务。网络中断后先查原任务，避免重复扣费。按 Ctrl+C 关闭连接器，清除配对码、报价和可查任务。
7. 特定模型的复杂输入、预设、画布、素材管理等，可展开「更多 Higgsfield 工具」，读取可用的公开工具名。选择操作，复制给已授权的本机 Agent，或在配对页核对任务并同步。请 Agent 调用 `get_project` 查看任务，再用自己的 Higgsfield MCP 处理。确认上传、修改、通道和费用后再操作。

## Seedance 文生视频

在 [Seedance 比价](http://127.0.0.1:4640/#/pricing/seedance-2.6/api) 展开对应的 API 行，点「连接此模型」。火山方舟（北京）与 BytePlus ModelArk（新加坡）为浏览器直连，密钥不通用。另三种方式使用这份连接器，不需要 Codex 或 Higgsfield 登录。

1. 退出旧版连接器，解压新包，在此目录打开终端。安装 Python 3.9 或更新版本。按下表运行对应命令，Windows 可用 `py -3` 替代 `python3`。
2. 在终端输入自己的平台密钥，输入时不回显。也可事先在当前进程环境中配置表内变量。不要把密钥放进命令行、网页配对框或生成提示词。
3. 将终端最后显示的配对码填到正式站，点「检查配对」。此步骤只确认本机配置，不验证平台余额或生成权限。点「本页使用」后在项目中选择「生成视频」。
4. 文字提示生成 16:9 无声视频。选择实际支持的分辨率和时长，预览后单独确认。公开价格只是估算，服务商可按实际用量结算。查看任务编号、取回文件或打开原件下载。中断后先查原任务，避免重复付费。

| 平台 | 仅启用此平台的命令 | 可选环境变量 | 官方文档 |
| --- | --- | --- | --- |
| fal.ai | `python3 -B bridge.py --seedance fal` | `FAL_KEY` | [异步队列](https://fal.ai/docs/documentation/model-apis/inference/queue) |
| Replicate | `python3 -B bridge.py --seedance replicate` | `REPLICATE_API_TOKEN` | [官方模型调用](https://replicate.com/docs/topics/predictions/create-a-prediction) |
| Runway | `python3 -B bridge.py --seedance runway` | `RUNWAYML_API_SECRET` | [开发者 API](https://docs.dev.runwayml.com/api/) |

可用 `python3 -B bridge.py --seedance fal replicate runway` 在同一个进程中启用三个平台。无需输入密钥给没有启用的平台。直接双击原启动文件只提供 Higgsfield MCP。配对码只填入 `http://127.0.0.1:4640`，关闭连接器后失效。

## 访问范围

只监听 `127.0.0.1:4639`，限定指定来源和本次配对码。协议 2 支持 `/models`、`/tools`、`/quote`、`/generate` 和 `/result`。Seedance 另有 /seedance/check、/seedance/create 和 /seedance/result，只能使用明确启用的平台、内置模型及本次会话的任务。工具目录只展示说明，网页没有开放任意命令、通用 MCP 调用或按本机路径读取文件的接口。配对码与供应商密钥均不进入项目。不要把连接器部署到公网。

默认 Codex MCP 服务名为 `codex_apps`，前缀为 `higgsfield.`。独立的兼容服务可在本机设置 `CATA_MCP_SERVER` 和 `CATA_MCP_PREFIX`。

## English

For fal.ai, Replicate or Runway, use the matching command above and enter your API key privately at the terminal prompt. These Seedance routes use Python 3.9+ without Codex. Paste only the session pairing code into the configured site. Pairing verifies local configuration only. Choose a version and supported resolution, review the silent 16:9 text request and confirm once. Published estimates are not locked prices. Check existing jobs before retrying. BytePlus ModelArk and mainland Ark connect directly with separate keys.

### Higgsfield MCP

Use Python 3.9+ and a signed-in Codex CLI with Higgsfield MCP access. Close any older connector. Extract the full folder and run `python3 -B bridge.py` or `py -3 -B bridge.py`. Open [Connections](http://127.0.0.1:4640/#/services), select Higgsfield and enter the terminal code only on the configured site. Allow local network access and read the catalog. Save the connection for this tab.

Pick image, video, audio or 3D, then a model and an eligible billing channel. A quote sends your prompt and selected reference files to your provider. Confirm each job once. A changed or unavailable billing route stops the request. Some 3D estimates are checked again before submission but cannot enforce a cap. Check the provider's actual bill. Download 3D originals using the provider link. Import compatible images, audio or video into your project. Check provider history after any interrupted submission.

For additional capabilities, open the native tool directory and send the reviewed request to your own authorized agent. Only that agent can run the chosen native tools. Never share the pairing code or expose the service publicly. Ctrl+C clears the session.
