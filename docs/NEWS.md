# 模型新闻与最新订阅优惠

首页的「各模型与平台订阅比价」展示同一规格的成本示例。点击「全部比价」可查看各模型与会员档位的完整费用。

本地开发和静态部署可读取仓库中的[公开快讯快照](../newsroom/editions.json)。使用 Netlify 部署时可启用同一站点下的只读接口 `/.netlify/functions/model-news`。以下更新说明适用于启用该接口的站点。

## 什么时候更新

北京时间每天 10 点进入新一轮。正在前台显示的创作首页会请求更新，后台标签页恢复可见时再查。没有访客时，下一次访问触发更新。快讯保存在站点共享缓存，个人项目和模型账号没有参与。

同一轮只有一名请求者负责刷新。其他访问者可以先看上一版，核验中会再次读取。上游暂时不可用时保留最近一次有效核验时间，半小时后允许重试。健康检查成功但没有新增会显示「暂无新增」和日期。上游部分可用会在「全部动态」注明。站点使用已有 Netlify 资源，未接入付费 X 搜索。公开索引、作者名单、可识别的语言与网络状态都会影响覆盖范围。

## 收录标准

- 采集入口在 [catalog.mjs](../newsroom/catalog.mjs)。[Launch Archive](https://launcharchive.ai/launches/this-week)、[Latent Space](https://latent.space/feed) 和 [Techmeme](https://www.techmeme.com/) 只能提供候选链接。每轮最多核对 24 个新候选，优先创作模型和视频平台。
- 只认批准的发布者及可解析的 X 原帖。通过 [X oEmbed](https://publish.x.com/) 核对作者、原帖编号、正文。收录时不引用第三方标题，不渲染外部 HTML，不在访客浏览器加载 X 的脚本。点开消息到 X 阅读原文。
- 自动识别带有明确发布措辞的模型更新、折扣、赠送积分和限时不限量。活动需有能可靠解释的日期。条件不清、不匹配、抽奖、推荐返佣和猜测消息跳过。指定视频平台发布的模型上线帖若明确注明立即生效的百分比折扣和 1 至 30 天的持续时间，按原帖发布时间估算展示期限。平台并未承诺精确截止时刻。按注册、试用或续费时间单独起算的活动不套用该规则。人工核验过的首版明细见 [editions.json](../newsroom/editions.json)。未经确认的账号不可用相似名称替代。
- 起算时间取原帖编号中的时间戳，按编号和标题去重。满 30 天移除。优惠到期或达到 30 天，以较早的为准。自动收录只有结束日期、缺少具体时区时，保守地在该日北京时间零点下架。人工核验后仍无结束日的短期优惠最多保留 48 小时，同时提示用户核对结算页。页面和服务端都执行期限过滤。
- 滚动消息与价格表各自独立。活动不能自动修改常规单价。

## 手动检查候选链接

使用独立的公开素材文件，内容为 `{"items":[{"url":"https://x.com/…/status/…"}]}` 或 `{"links":[…]}`。只输入可以公开的 X 地址。`links.mjs` 仅输出通过站点名单与时效检查的链接，最多 16 个，不传送标题、私信内容或文件路径。

```sh
node newsroom/links.mjs /path/to/public-inbox.json > /tmp/cata-news-links.json
cat /tmp/cata-news-links.json
```

确认输出及 Netlify 站点后，管理员可在已关联站点的目录替换本批候选。站点不提供公开投稿或写入接口。请勿上传原始收件箱。

```sh
netlify status
netlify blobs:set cata-public-news-v1 tips --input /tmp/cata-news-links.json
```

文件有变化会在下次进入函数时重新核验，边缘缓存最长五分钟。所有候选仍需通过相同的原文与时效检查。该入口仅做单次交接，不会触发机器人例行任务或个人通知。

## 比价口径

[价格表源码](../web/src/rates.ts) 记录核验日期、官方入口、价格和计算说明。请在发布前核对来源及扣点基准，再更新核验日。表内有 USD 和 CNY，不套用汇率或混合排序。只在规格、时长和结算币种相同的情况下横向比较。

| 计费方式 | 换算方法 | 核验入口 |
| --- | --- | --- |
| 按秒、按开发者点数 | 单价乘时长。平台使用积分时，先按官方费率换算 | [Runway](https://docs.dev.runwayml.com/guides/pricing/) · [MiniMax](https://platform.minimax.io/docs/guides/pricing-paygo) · [Higgsfield API](https://open.higgsfield.ai/pricing) |
| 按视频 tokens | 标明画幅、输入条件和样例，最终以实际用量为准 | [火山方舟](https://docs.volcengine.com/docs/ark/model-pricing?lang=zh&redirect=1) · [fal](https://fal.ai/models/bytedance/seedance-2.6/text-to-video) |
| 会员积分 | 月费乘以每条所需积分，再除以月额度。年付使用年费的月均值，不代表可按月购买 | [Higgsfield](https://higgsfield.ai/pricing.md) · [YouArt](https://youart.ai/zh/pricing) · [用量说明](https://youart.ai/release_log) · [Pika](https://pika.art/pricing) · [Runway](https://runwayml.com/pricing) |
| 会员可用时长 | 月费乘以单条秒数，再除以官方列出的每月可用秒数 | [LibTV](https://www.libtv.com/) 的「开通会员 → 连续包月」与各档对比表 |

Higgsfield 会员扣点来自无参考素材、16∶9 的单次 MCP 询价。会员均摊假设用完月度额度，不能当作单独购买一条视频的价格。超额度、充值包、税费、首购和限时权益另计。核对免费与不限量权益时，以用户自己账号返回的报价为准。

### Seedance

2026-12-30 核验。[版本和报价数据](../web/src/seedance.ts)与[会员表](../web/src/rates.ts)分别维护。5 秒、16:9、无输入视频，选择 720p、1080p 或 4K，按平台实际公开规格展示。核价时使用公开常规价，保留原币种，按完整单价乘条数后再舍入。空档不借用其他版本或分辨率。示例均为估算，不包含临时折扣和账号专属权益。

| 渠道 | 5 秒 1080p 常规价核对方式 |
| --- | --- |
| [BytePlus ModelArk](https://docs.byteplus.com/en/docs/ModelArk/model-pricing?redirect=1) 与 [火山方舟](https://docs.volcengine.com/docs/ark/model-pricing?lang=zh&redirect=1) | 取在线推理“不含视频输入”官方示例。2.6 为 $12.80 和 ¥77 / 百万 tokens，官方单条 $3.110 和 ¥18.71。2.6 Flash 核验当天另有八折，表格仍用常规价。 |
| [fal.ai](https://fal.ai/models/bytedance/seedance-2.6/text-to-video) | 全球版 text-to-video 路径。查模型页的千 tokens 单价，再用官方 estimate_cost 输入 duration="5"、aspect_ratio="16:9"、generate_audio=false 和目标 resolution。优先取 list_price_usd，排除账号折扣。2.6 公开估价 $6.27264，2.0 的结果为近似报价。 |
| [Replicate 2.0](https://replicate.com/bytedance/seedance-2.0) 和 [2.6 Flash](https://replicate.com/bytedance/seedance-2.6-flash) | non_video_in 输出秒价乘 5，分别为 $2.25 与 $1.0205。[2.6](https://replicate.com/bytedance/seedance-2.6) 和 [2.5](https://replicate.com/bytedance/seedance-2.5) 的公开表没有 1080p。 |
| [Higgsfield API](https://open.higgsfield.ai/models/bytedance/seedance-2.6/text-to-video/playground) | 取文生视频规格的基础费率，2.6 为 $0.6518 × 5。Higgsfield MCP 的会员报价另列，不替换开发者 API。 |
| [Runway](https://docs.dev.runwayml.com/guides/pricing/) | 按开发者积分，每点 $0.01。2.6 为 72 × 5 × $0.01。原有会员页的 4 秒样例单列。 |
| [Higgsfield 会员](https://higgsfield.ai/pricing.md) | 5 秒无参考文件的 MCP 积分报价。2.6、2.6 Flash、2.5、2.0 的 1080p 各需 80、15、80、60 积分。Starter 只列出 2.0 Fast 与 Mini，这四个版本从 Plus 开始计算。 |

渠道接入见 [Cata Connect](../connect/README.md)。[BytePlus](https://docs.byteplus.com/en/docs/modelark/create-video-generation-task-api) 和[国内方舟](https://docs.volcengine.com/docs/ark/create-video-generation-task-api?lang=zh)均使用官方视频生成任务接口，接口与凭证分开。回归测试使用模拟响应，不提交计费任务。模型清单和报价只证明该次查询结果。

## 验证

```sh
npm --prefix newsroom ci
npm --prefix newsroom test
npm --prefix web run build
npm --prefix web test -- market.spec.ts seedance.spec.ts
```

本地测试使用模拟时钟和内存数据。生产检查请求 `GET /.netlify/functions/model-news`，查看 `checkedAt`、`newCount` 与 `discovery`。`indexed` 表示多路索引和本轮候选核验成功，`partial` 表示部分来源可用，`saved` 表示展示上次核验版本。无需模型凭证。
