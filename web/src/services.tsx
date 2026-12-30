import {
  HFControls,
  NativeTools,
  HFMedia,
  initialHF,
  assetRoles,
  annotation,
  HFPreview,
  filmSettings,
} from './higgsfield'
import { tr } from './i18n'
import { bi } from './i18n'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Check,
  Plug,
  Plus,
  Loader,
  BrainCircuit,
  Terminal,
  ChevronRight,
  Globe,
  Monitor,
  Settings2,
  Lock,
  Send,
  Sparkles,
  Film,
  Layers3,
  ArrowUpRight,
  SlidersHorizontal,
  Video,
  Route,
  Unplug,
} from 'lucide-react'
import { useStudio, Modal, Thumb, Copy, Preview } from './ui'
import { withTake } from './workflow'
import { PlanBrief, PlanReview, planName, type Brief } from './planning'
import { type Project, type Task, type Asset, refs, inspect, download, extension } from './model'
import {
  type Profile,
  checkSeedConnector,
  seedPreset,
  type HFDraft,
  type HFRequest,
  defaultModel,
  higgsModels,
  type Provider,
  type Model,
  type Result,
  profile,
  link,
  types,
  titles,
  remember,
  disconnect,
  getConnections,
  discover,
  ready,
  base,
  execute,
  preview,
  fetchAsset,
} from './services-api'

import { SeedSetup, SeedChoice, SeedEstimate, SeedResolution } from './seedance-ui'
import { isSeedProvider, isLocalSeed, seedId, seedMatch, qualityLabel } from './seedance'

const icons = {
  runway: Video,
  byteplus: Globe,
  fal: Film,
  replicate: Layers3,
  ark: Route,
  compatible: SlidersHorizontal,
  llm: BrainCircuit,
  higgsfield: Video,
  mcp: Plug,
}
const providers = Object.keys(types) as Provider[]
const msg = (v: unknown) => (v instanceof Error ? v.message : tr('服务连接失败，请检查配置。'))

function Settings({
  mode,
  done,
  initial,
  lockedHiggs = false,
}: {
  mode?: Task
  lockedHiggs?: boolean
  done?: (v: Profile) => void
  initial?: Profile
}) {
  const [v, set] = useState<Profile>(
    initial ||
      profile(
        mode === 'video' || mode === 'audio' || mode === '3d'
          ? 'higgsfield'
          : mode === 'image'
            ? 'compatible'
            : 'llm',
        mode
      )
  )
  const [list, models] = useState<Model[]>([])
  const [profileVersion, bumpVersion] = useState(0)
  const [err, warning] = useState('')
  const [loading, busy] = useState(false)
  const [tip, info] = useState('')
  const local = types[v.type].endpoint === link
  const isArk = v.type === 'ark'
  const seedVideo = isSeedProvider(v.type) && v.mode === 'video'
  const localSeed = isLocalSeed(v.type)
  const hf = v.type === 'higgsfield',
    mcp = v.type === 'mcp'
  function patch(fields: Partial<Profile>) {
    if ('endpoint' in fields || 'mode' in fields || 'key' in fields) {
      bumpVersion((prev) => prev + 1)
      models([])
      info('')
    }
    if ('mode' in fields || 'key' in fields || 'endpoint' in fields) fields.catalog = undefined
    if ('endpoint' in fields && fields.endpoint !== v.endpoint) fields.key = ''
    set({ ...v, ...fields })
    warning('')
  }
  const active = list.find((q) => q.name === v.model)
  const check = async () => {
    if (loading) return
    warning('')
    info('')
    busy(true)
    try {
      if (localSeed) {
        await checkSeedConnector(v)
        info(
          bi(
            '本机已配对，连接器已配置该平台密钥。尚未向平台提交请求。',
            'Paired. Provider key configured locally. No request has been sent to the platform.'
          )
        )
        return
      }
      const hfInfo = hf ? await higgsModels(v) : undefined
      const data = hfInfo ? hfInfo.models : await discover(v)
      models(data)
      info(
        tr('已连接，读取到 ') +
          data.length +
          tr(' 个') +
          (mcp ? tr('工具') : tr('模型')) +
          tr('。') +
          (hfInfo?.account || '')
      )
    } catch (e) {
      warning(msg(e))
    } finally {
      busy(false)
    }
  }
  function submit() {
    try {
      const current = ready(hf && list.length ? { ...v, catalog: list } : v)
      remember(current)
      done?.(current)
    } catch (e) {
      warning(msg(e))
    }
  }
  return (
    <div className="settings-form stack">
      <fieldset disabled={loading}>
        <div className="preset-list">
          {providers
            .filter((x) => (lockedHiggs ? x === 'higgsfield' : !mode || types[x].modes.includes(mode)))
            .map((k) => {
              const Icon = icons[k]
              return (
                <button
                  key={k}
                  className={v.type === k ? 'chosen' : ''}
                  onClick={() => {
                    if (v.type === k) return
                    set(profile(k, mode))
                    models([])
                    info('')
                    warning('')
                  }}
                >
                  <Icon />
                  {types[k].title}
                </button>
              )
            })}
        </div>
        <p className="muted">{types[v.type].description}</p>
        {hf && (
          <div className="bridge-note">
            <div className="row agent-actions">
              <Monitor />
              <strong>Higgsfield MCP</strong>
              <span className="grow" />
              <a className="btn small outline" href="/downloads/Cata-Connect.zip" download>
                <ArrowDownToLine />
                {bi('下载连接器', 'Download connector')}
              </a>
            </div>
            <ol>
              <li>
                {bi(
                  '在本机 Codex 中登录并授权 Higgsfield MCP，无需 API Key。',
                  'Authorize Higgsfield MCP in Codex on this computer. No API key is needed.'
                )}{' '}
                <a className="textbtn" href="https://higgsfield.ai/mcp" target="_blank" rel="noreferrer">
                  {bi('官方接入说明', 'Official setup')}
                  <ArrowUpRight />
                </a>
              </li>
              <li>
                {bi('解压 Cata Connect，在该目录运行', 'Extract Cata Connect. In that folder run')}{' '}
                <code>python3 -B bridge.py</code> {bi('并保持窗口开启。', 'and keep the terminal open.')}
              </li>
              <li>
                {bi(
                  '输入终端配对码，再点「检查额度」。浏览器会请求访问本机网络。',
                  'Enter the terminal code and check your quota. The browser may request local network access.'
                )}
              </li>
            </ol>
            <small>
              {bi(
                '网页经本机连接器调用你的 MCP。配对码随连接器退出而失效。',
                'The connector talks to your own MCP. The pairing code expires on exit.'
              )}
            </small>
          </div>
        )}
        {isSeedProvider(v.type) && v.type !== 'ark' && <SeedSetup provider={v.type} />}
        {isArk && (
          <div className="bridge-note">
            <div className="row agent-actions">
              <strong>{bi('火山方舟 API · 北京', 'Volcengine Ark API · Beijing')}</strong>
              <span className="grow" />
              <a className="textbtn" target="_blank" rel="noreferrer" href="https://console.volcengine.com/ark">
                {bi('打开方舟控制台', 'Ark console')}
                <ArrowUpRight />
              </a>
            </div>
            <p>
              {bi(
                '从方舟控制台复制 API Key 和可用的模型 ID 或推理接入点 ID。请求由浏览器直接发往方舟。',
                'Copy your API key and an enabled model or endpoint ID from Ark. Requests go directly from your browser to Ark.'
              )}
            </p>
          </div>
        )}
        {v.type === 'llm' && (
          <div className="llm-quick">
            <span className="smalltext">{bi('对话补全接口', 'Chat Completions API')}</span>
            <div className="row agent-actions">
              <button
                className="btn outline small"
                onClick={() => patch({ endpoint: 'https://api.openai.com/v1', model: '', key: '' })}
              >
                <Globe />
                OpenAI
              </button>
              <button
                className="btn outline small"
                onClick={() => patch({ endpoint: 'http://127.0.0.1:11434/v1', model: '', key: '' })}
              >
                <Monitor />
                {bi('本机 Ollama', 'Local Ollama')}
              </button>
              <button className="btn outline small" onClick={() => patch({ endpoint: '', model: '', key: '' })}>
                {bi('自定义地址', 'Custom URL')}
              </button>
            </div>
            <small>
              {bi(
                '可填写兼容的服务地址。浏览器直连需要服务允许本站跨域访问。',
                'Use a compatible API base URL. The service must allow cross-origin requests from this site.'
              )}
            </small>
          </div>
        )}
        <div className="cols">
          <label>
            {tr('连接名称')}
            <input
              maxLength={70}
              value={v.name}
              placeholder={types[v.type].title + ' · ' + titles[v.mode]}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <label>
            {tr('用途')}
            <select
              aria-label={tr('连接用途')}
              value={v.mode}
              disabled={!!mode}
              onChange={(e) =>
                patch({
                  mode: e.target.value as Task,
                  quality: undefined,
                  model: hf
                    ? defaultModel(e.target.value as Task)
                    : isArk && e.target.value === 'video'
                      ? seedId('ark', '2.6')
                      : '',
                })
              }
            >
              {types[v.type].modes.map((m) => (
                <option value={m} key={m}>
                  {titles[m]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {seedVideo && <SeedChoice v={v} change={patch} />}
        {!local && (
          <label>
            {mcp ? tr('MCP 地址') : tr('API 根地址')}
            <input
              type="url"
              autoComplete="off"
              spellCheck={false}
              readOnly={!!types[v.type].endpoint}
              value={v.endpoint}
              placeholder={mcp ? 'https://example.org/mcp' : 'https://api.example.org/v1'}
              onChange={(e) => patch({ endpoint: e.target.value })}
            />
          </label>
        )}
        <div className="row testline">
          <label className="grow">
            {local ? tr('本机配对码') : mcp ? tr('Bearer Token（可选）') : 'API Key'}
            <input
              type="password"
              spellCheck={false}
              autoComplete="off"
              value={v.key}
              placeholder={local ? tr('输入本机生成的配对码') : tr('仅本页有效，刷新后清除')}
              onChange={(e) => patch({ key: e.target.value.trim() })}
            />
          </label>
          {!isArk && v.type !== 'byteplus' && (
            <button className="btn outline" onClick={() => void check()}>
              {loading ? <Loader className="spin" /> : <Plug />}
              {localSeed
                ? bi('检查配对', 'Check pairing')
                : mcp
                  ? tr('读取工具')
                  : hf
                    ? tr('检查额度')
                    : tr('读取模型')}
            </button>
          )}
        </div>
        {tip && <div className="ok smalltext">{tip}</div>}
        {(!seedVideo || (isArk && !seedMatch(v.type, v.model))) && (
          <label>
            {hf ? tr('模型') : mcp ? tr('工具名') : tr('模型 ID / Endpoint ID')}
            <input
              readOnly={lockedHiggs}
              list="model-choices"
              placeholder={
                mcp
                  ? tr('例如 create_storyboard')
                  : isArk
                    ? bi('填写模型 ID 或 ep- 开头的接入点', 'Model ID or endpoint starting with ep-')
                    : tr('手填或读取后选择')
              }
              spellCheck={false}
              value={v.model}
              onChange={(e) => patch({ model: e.target.value })}
            />
            <datalist id="model-choices">
              {list.map((q) => (
                <option key={q.name} value={q.name}>
                  {q.description}
                </option>
              ))}
            </datalist>
          </label>
        )}
        {list.length > 0 && !lockedHiggs && (
          <select
            aria-label={tr('选择读取到的模型或工具')}
            value={active?.name || ''}
            onChange={(e) => patch({ model: e.target.value })}
          >
            <option value="">
              {tr('从')} {list.length} {tr('个')}
              {mcp ? tr('工具') : tr('模型')}
              {tr('中选择')}
            </option>
            {list.map((x) => (
              <option key={x.name} value={x.name}>
                {hf && x.description ? x.description + ' · ' : ''}
                {x.name}
              </option>
            ))}
          </select>
        )}
        {hf && <NativeTools key={v.id + v.mode + profileVersion} v={v} />}
        {mcp && (
          <>
            {active && (
              <details>
                <summary>{tr('查看工具说明与输入格式')}</summary>
                <p>{active.description}</p>
                <pre>{JSON.stringify(active.inputSchema, null, 2)}</pre>
              </details>
            )}
            <label>
              {tr('参数模板')}
              <textarea
                spellCheck={false}
                rows={4}
                value={v.args}
                onChange={(e) => patch({ args: e.target.value })}
              />
            </label>
            <small>
              {tr('用')} <code>{'{{prompt}}'}</code>{' '}
              {tr('表示本次提示词。只连接受信任的创作工具，在发送前逐项核对参数。工具返回内容不会自动执行。')}
            </small>
          </>
        )}
        {err && (
          <p className="warning" role="alert">
            {err}
          </p>
        )}
        <div className="row form-submit">
          <small className="grow">
            <Lock /> {tr('仅保留在当前页面内存')}
          </small>
          <button className="btn solid" onClick={submit}>
            <Check />
            {tr('本页使用')}
          </button>
        </div>
      </fieldset>
    </div>
  )
}
function serviceCard(k: Provider, edit: (x: Profile) => void) {
  const info = types[k],
    Icon = icons[k]
  return (
    <button
      key={k}
      data-provider={k}
      className={'provider panel provider-' + k}
      onClick={() => edit(profile(k))}
    >
      <div className="row">
        <span className="tool-icon">
          <Icon />
        </span>
        <span className="grow" />
        <small className="method-chip">{info.label}</small>
      </div>
      <h3>{info.title}</h3>
      <p>{info.description}</p>
      <div className="row">
        <small>{info.modes.map((x) => titles[x]).join(' / ')}</small>
        <span className="grow" />
        <ArrowRight />
      </div>
    </button>
  )
}
export function Services({ compact = false, preset }: { compact?: boolean; preset?: string[] }) {
  const [entry, edit] = useState<Profile | null>(() => (preset ? seedPreset(preset) : null))
  const leave = () => {
    if (!compact && preset?.length) history.replaceState(null, '', '#/services')
    edit(null)
  }
  const [profiles, reset] = useState(getConnections)
  const { notify, dialog, agent } = useStudio()
  function save() {
    reset(getConnections())
    leave()
    notify(tr('连接已保存在当前页面，尚未提交生成。'))
  }
  return (
    <section className={compact ? 'connections' : 'inner connections'}>
      {entry ? (
        <>
          <button className="textbtn left" onClick={leave}>
            <ArrowLeft />
            {tr('返回连接列表')}
          </button>
          <div className="panel connect-sheet">
            <h2>{tr('配置连接')}</h2>
            <Settings initial={entry} done={save} />
          </div>
        </>
      ) : (
        <>
          {!compact && (
            <header className="section-head">
              <div>
                <span className="editorial-kicker">
                  <span />
                  CATA CONNECT
                </span>
                <h1>{tr('模型连接')}</h1>
              </div>
              <span className="grow" />
              <button className="btn solid small" onClick={() => edit(profile('llm'))}>
                <Plus />
                {tr('添加连接')}
              </button>
            </header>
          )}
          <button className="agent-callout" onClick={() => dialog({ kind: 'agent' })}>
            <span className="tool-icon">
              <Terminal />
            </span>
            <div className="grow">
              <div className="agent-tier">
                <span>{agent.about ? bi('已连接', 'Connected') : bi('首选推荐', 'Top pick')}</span> CATA CREATE
                MCP
              </div>
              <h3>{bi('让本机 Coding Agent 调用 Cata Create', 'Use Cata Create from your coding agent')}</h3>
              <p>
                {bi(
                  '用 Codex、Claude Code 或 Cursor 写剧本、改分镜、提议生成。你选择项目并确认每次操作。',
                  'Write, storyboard and propose jobs from Codex, Claude Code or Cursor. Pick a project and review changes.'
                )}
              </p>
            </div>
            <span className="action-pill">
              {agent.about ? bi('管理授权', 'Manage access') : bi('安装与配对', 'Install and pair')}
              <ChevronRight />
            </span>
          </button>
          <div className="privacy-tip">
            <Lock />
            <div>
              <strong>{tr('用自己的账号，按需启用')}</strong>
              <p>
                {tr(
                  '写作、分镜和剪辑可直接使用。仅在读取模型、询价或确认生成时访问你的服务。连接信息不写入项目，刷新页面后清除。'
                )}
              </p>
            </div>
          </div>
          {profiles.length > 0 && (
            <div className="stack session-list">
              <h3>{tr('本页连接')}</h3>
              {profiles.map((x) => (
                <div className="list-choice" key={x.id}>
                  <Plug />
                  <span className="grow truncate">
                    {x.name}
                    <small>
                      {titles[x.mode]} · {x.model}
                    </small>
                  </span>
                  <button className="icon" title={tr('编辑连接')} onClick={() => edit(x)}>
                    <Settings2 />
                  </button>
                  <button
                    className="icon danger"
                    title={tr('断开连接')}
                    aria-label={tr('断开连接')}
                    onClick={() => {
                      disconnect(x.id)
                      notify(bi('已断开本页连接。', 'Disconnected for this tab.'))
                      reset(getConnections())
                    }}
                  >
                    <Unplug />
                  </button>
                </div>
              ))}
            </div>
          )}
          <h2 className="service-section">{bi('推荐连接', 'Recommended')}</h2>
          <div className="connect-grid favs">
            {(['ark', 'higgsfield'] as Provider[]).map((k) => serviceCard(k, edit))}
          </div>
          <h2 className="service-section">{bi('Seedance 视频 API', 'Seedance video APIs')}</h2>
          <div className="connect-grid secondary seed-grid">
            {(['byteplus', 'fal', 'replicate', 'runway'] as Provider[]).map((k) => serviceCard(k, edit))}
          </div>
          <h2 className="service-section">{bi('更多模型和工具', 'More models and tools')}</h2>
          <div className="connect-grid secondary">
            {(['llm', 'compatible', 'mcp'] as Provider[]).map((k) => serviceCard(k, edit))}
          </div>
          <details className="explain">
            <summary>{bi('连接、权限与费用说明', 'Connections, permissions and costs')}</summary>
            <p>
              {bi(
                '大语言模型使用 /chat/completions，图片使用 /images/generations。自定义 MCP 需要支持 Streamable HTTP 和浏览器跨域。只支持 stdio 的第三方工具需要单独适配。',
                'Language models use /chat/completions, images use /images/generations. Custom MCP tools need Streamable HTTP with browser access. Third-party stdio tools require an adapter.'
              )}
            </p>
            <p>
              {bi(
                '网页只在你选择的服务中发起调用。Higgsfield 使用你选择的通道，先询价再单独确认。其他服务按你的账号计费。配对 Agent 后，授权项目会共享给本机客户端。',
                'Requests go to the chosen service. Select a Higgsfield channel, then confirm the quote separately. Other services may bill your account. Agent pairing shares only the project you select with your local client.'
              )}
            </p>
          </details>
        </>
      )}
    </section>
  )
}
export function Generate({
  p,
  mode,
  draft = '',
  shot,
  reference,
  references,
  card,
  shotSeconds,
  plan = false,
  proposal,
}: {
  p: Project
  mode: Task
  proposal?: HFDraft
  draft?: string
  plan?: boolean
  shot?: string
  reference?: string
  references?: string[]
  card?: string
  shotSeconds?: number
}) {
  const { dialog, change, notify } = useStudio()
  const [brief, setBrief] = useState<Brief>({
    story: p.script,
    direction: '',
    count: 6,
    notes: false,
    refs: false,
  })
  const [planning, planStep] = useState(plan)
  const available = () =>
    getConnections()
      .filter(
        (x) =>
          (!proposal || x.type === 'higgsfield') &&
          (x.mode === mode || (x.type === 'higgsfield' && mode !== 'text'))
      )
      .map((x) => {
        if (x.type !== 'higgsfield') return x
        if (x.mode === mode) return proposal ? { ...x, model: proposal.model } : x
        return {
          ...x,
          mode,
          model: proposal?.model || defaultModel(mode),
          catalog: undefined,
          name: 'Higgsfield · ' + titles[mode],
        }
      })
  const [chosen, choose] = useState<Profile | undefined>(() => available()[0])
  const [hReq, updateHF] = useState<HFRequest>(() => initialHF(proposal))
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [config, configure] = useState(!chosen)
  const [text, write] = useState(draft),
    [seconds, setSeconds] = useState(
      shotSeconds ? [4, 5, 6, 8, 10, 12, 15].find((n) => n >= shotSeconds) || 15 : 5
    )
  const [images, select] = useState<string[]>(references || (reference ? [reference] : []))
  const [review, reviewing] = useState(false)
  const [result, set] = useState<Result>()
  const [file, put] = useState<Asset>()
  const [busy, busyState] = useState(false),
    [status, show] = useState(''),
    [err, warning] = useState('')
  const [job, track] = useState('')
  const [confirmClose, checkClose] = useState(false)
  const inFlight = useRef<AbortController | null>(null)
  useEffect(() => () => inFlight.current?.abort(), [])
  const hf = chosen?.type === 'higgsfield'
  const ark = chosen?.type === 'ark'
  const arkVideo = mode === 'video' && (ark || chosen?.type === 'byteplus')
  const seedVideo = mode === 'video' && chosen && isSeedProvider(chosen.type)
  const seedVersion = seedVideo && chosen ? seedMatch(chosen.type, chosen.model) : undefined
  const maxPrompt =
    chosen?.type === 'replicate' && seedVersion === '2.0'
      ? 4000
      : hf || (chosen && isLocalSeed(chosen.type))
        ? 5000
        : 80000
  const hfModel = hf ? chosen?.catalog?.find((m) => m.name === chosen.model) : undefined
  const eligible = p.assets.filter((a) => (hf ? assetRoles(a, hfModel).length > 0 : a.kind === 'image'))
  const limit = hf ? 16 : ark && mode === 'image' ? 4 : arkVideo ? 1 : 0
  const pictures = images
    .map((id) => p.assets.find((a) => a.id === id))
    .filter((a): a is Asset => !!a && eligible.includes(a))
    .slice(0, limit)
  const defaults = refs
    .map((name) => p.assets.find((a) => a.demo === name)?.id)
    .filter((id): id is string => !!id)
  const title = plan
    ? planName()
    : mode === 'text'
      ? tr('AI 写作')
      : mode === 'image'
        ? tr('生成图片')
        : mode === 'audio'
          ? bi('生成音频', 'Generate audio')
          : mode === '3d'
            ? bi('生成 3D 模型', 'Generate a 3D model')
            : tr('生成视频')
  const reset = () => {
    warning('')
    set(undefined)
    put(undefined)
    reviewing(false)
    show('')
    track('')
  }
  const close = () => {
    if ((busy || (job && !file)) && !confirmClose) {
      checkClose(true)
      return
    }
    inFlight.current?.abort()
    dialog(null)
  }
  const inspectResult = async (blob: Blob) => {
    const ext = extension(blob)
    if (!ext) throw Error(tr('返回文件无法在此浏览器中预览，请在服务方查看。'))
    const a = await inspect(blob, titles[mode] + ' · ' + text.replace(/\n/g, ' ').slice(0, 25), text)
    if (hf && a.kind !== mode)
      throw Error(
        bi(
          '服务返回的素材类型与请求不一致，请打开原件核对。',
          'Output type differs from your request. Check the original.'
        )
      )
    put(a)
  }
  async function run(resume = false) {
    if (!chosen || inFlight.current) return
    const controller = new AbortController()
    inFlight.current = controller
    warning('')
    busyState(true)
    show(tr('正在连接你选择的服务…'))
    try {
      const out = await execute(
        chosen,
        {
          prompt: text,
          images: pictures,
          seconds,
          status: show,
          signal: controller.signal,
          onJob: track,
          higgs: hf
            ? {
                ...hReq,
                roles: Object.fromEntries(
                  pictures.map((a) => [a.id, hReq.roles[a.id] || assetRoles(a, hfModel)[0] || a.kind])
                ),
              }
            : undefined,
        },
        result?.kind === 'quote' && !resume ? result.receipt : undefined,
        resume ? job : ''
      )
      if (controller.signal.aborted) return
      if (plan && out.kind !== 'text')
        throw Error(bi('当前连接未返回文字方案。', 'This connection did not return a text storyboard.'))
      set(out)
      show('')
      if (out.kind === 'file') await inspectResult(out.file)
    } catch (e) {
      warning(msg(e))
      show('')
      set(undefined)
      if (!job) reviewing(false)
    } finally {
      busyState(false)
      inFlight.current = null
    }
  }
  const apply = () => {
    if (file) {
      const next = p.shots.map((s) =>
        s.id === shot && file.kind !== 'audio'
          ? { ...s, ...withTake(s, file.id), prompt: s.cards?.length ? s.prompt : text }
          : s
      )
      change({
        assets: [file, ...p.assets],
        shots: next,
        ...(card && file.kind === 'image'
          ? { cards: p.cards?.map((c) => (c.id === card ? { ...c, asset: file.id } : c)) }
          : {}),
      })
      notify(shot && file.kind !== 'audio' ? tr('已加入项目并关联镜头') : tr('已加入项目素材'))
    } else if (result?.kind === 'text') {
      change({ script: [p.script, result.text].filter(Boolean).join('\n\n') })
      notify(tr('已追加到剧本'))
    }
    dialog(null)
  }
  if (plan && result?.kind === 'text')
    return (
      <PlanReview
        p={p}
        initial={result.text}
        story={brief.story}
        back={() => {
          reset()
          planStep(true)
        }}
      />
    )
  if (planning)
    return (
      <PlanBrief
        p={p}
        value={brief}
        update={setBrief}
        generate={(draft) => {
          write(draft)
          planStep(false)
        }}
        paste={() => set({ kind: 'text', text: '' })}
      />
    )
  const screen = chosen && !config
  const canQuote = hf && result?.kind === 'quote'
  const canEdit = !review && !busy && !result && !job
  const showForm = (!result || canQuote) && !file
  return (
    <Modal title={title} style="wide" onClose={close}>
      <div className="body scroll stack generate">
        {plan && canEdit && (
          <button className="textbtn left" onClick={() => planStep(true)}>
            <ArrowLeft />
            {bi('返回分镜要求', 'Edit storyboard brief')}
          </button>
        )}
        {confirmClose && (
          <div className="warning">
            {tr('关闭只会停止本页查询。请先保存任务编号，服务商可能仍在生成。')}
            <div className="row">
              <button className="btn outline small" onClick={() => checkClose(false)}>
                {tr('继续查看')}
              </button>
              <button className="btn red small" onClick={close}>
                {tr('关闭窗口')}
              </button>
            </div>
          </div>
        )}
        {!screen ? (
          <>
            {chosen && (
              <button className="textbtn left" onClick={() => configure(false)}>
                <ArrowLeft />
                {tr('返回当前服务')}
              </button>
            )}
            <h3>
              {tr('先连接你自己的')}
              {titles[mode]}
              {tr('服务')}
            </h3>
            <Settings
              mode={mode}
              initial={proposal ? { ...profile('higgsfield', mode), model: proposal.model } : undefined}
              lockedHiggs={!!proposal}
              done={(v) => {
                choose(proposal ? { ...v, model: proposal.model } : v)
                updateHF(initialHF(proposal))
                setSeconds((n) => Math.min(n, 15))
                configure(false)
                reset()
              }}
            />
          </>
        ) : (
          <>
            <div className="row">
              <select
                aria-label={tr('生成服务')}
                className="grow"
                disabled={!canEdit || catalogLoading}
                value={chosen.id}
                onChange={(e) => {
                  choose(available().find((x) => x.id === e.target.value))
                  updateHF(initialHF(proposal))
                  setSeconds((n) => Math.min(n, 15))
                  reset()
                }}
              >
                {available().map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {chosen.id === x.id ? chosen.model : x.model}
                  </option>
                ))}
              </select>
              {canEdit && (
                <button className="btn outline" disabled={catalogLoading} onClick={() => configure(true)}>
                  <Plus />
                  {tr('添加连接')}
                </button>
              )}
            </div>
            {canEdit && (
              <>
                {hf && (
                  <HFControls
                    key={chosen.id}
                    reading={catalogLoading}
                    busy={setCatalogLoading}
                    draft={proposal}
                    v={chosen}
                    change={(v) => {
                      if (v.model !== chosen.model) select([])
                      choose(v)
                    }}
                    request={hReq}
                    update={updateHF}
                  />
                )}
                {hf &&
                  mode === 'video' &&
                  chosen.model === 'animation_studio_video' &&
                  !proposal &&
                  p.brief &&
                  defaults.length === 5 && (
                    <button
                      className="list-choice"
                      onClick={() => {
                        write(p.brief)
                        select(defaults)
                        updateHF({ ...hReq, settings: filmSettings, roles: {} })
                      }}
                    >
                      <Clapper />
                      <span className="grow">
                        {tr('填入《雾岛来信》提示词与五张原画')}
                        <small>{tr('只填入当前页面，可修改后再预览')}</small>
                      </span>
                      <ArrowRight />
                    </button>
                  )}
                <label>
                  {tr('发送内容')}
                  <textarea
                    autoFocus
                    rows={7}
                    maxLength={maxPrompt}
                    value={text}
                    onChange={(e) => write(e.target.value)}
                    placeholder={
                      mode === 'text'
                        ? tr('请根据以下角色设定，起草一个 30 秒动画剧本…')
                        : mode === 'audio'
                          ? bi('写下要朗读的对白或需要的声音…', 'Describe the sound or enter the dialogue…')
                          : mode === '3d'
                            ? bi('描述形状、结构与材质…', 'Describe the object, its shape and material…')
                            : tr('写下主体、场景、动作、光线和镜头运动…')
                    }
                  />
                </label>
                {text.length > maxPrompt && (
                  <p className="warning" role="alert">
                    {bi(
                      '请将提示词缩短至 ' + maxPrompt + ' 字符以内。',
                      'Shorten the prompt to ' + maxPrompt + ' characters or less.'
                    )}
                  </p>
                )}
                {!!references?.length && images.length > limit && (
                  <p className="warning">
                    {limit
                      ? bi(
                          '当前模型最多支持 ' + limit + ' 张图。发送前请核对下方已选的图片。',
                          'This model accepts up to ' + limit + ' images. Check the selection before sending.'
                        )
                      : bi(
                          '此连接只发送文字描述，不附带参考图。',
                          'This connection sends the written description without reference images.'
                        )}
                  </p>
                )}
                {limit > 0 && !!eligible.length && (
                  <div>
                    <div className="row">
                      <h3>
                        {hf ? bi('参考素材', 'References') : arkVideo ? tr('起始帧') : tr('参考图')}{' '}
                        {tr('· 可选')}
                      </h3>
                      <small>
                        {pictures.length} / {limit}
                      </small>
                    </div>
                    <div className="choices">
                      {eligible.map((a) => (
                        <button
                          key={a.id}
                          className={pictures.includes(a) ? 'chosen' : ''}
                          title={a.name}
                          onClick={() => {
                            const ids = pictures.map((x) => x.id)
                            select(
                              ids.includes(a.id)
                                ? ids.filter((x) => x !== a.id)
                                : limit === 1
                                  ? [a.id]
                                  : ids.length >= limit
                                    ? ids
                                    : [...ids, a.id]
                            )
                          }}
                        >
                          <Thumb a={a} />
                          {pictures.includes(a) && <b>{pictures.indexOf(a) + 1}</b>}
                        </button>
                      ))}
                    </div>
                    {hf && <HFMedia files={pictures} request={hReq} update={updateHF} m={hfModel} />}
                  </div>
                )}
                {seedVideo && (
                  <div className="seed-video-options">
                    <label>
                      {tr('时长（秒）')}
                      <select value={seconds} onChange={(e) => setSeconds(+e.target.value)}>
                        {[
                          4,
                          5,
                          6,
                          8,
                          10,
                          12,
                          15,
                          ...(seedVersion && seedVersion !== '2.0' ? [20, 25, 30] : []),
                        ].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <SeedResolution v={chosen} change={(quality) => choose({ ...chosen, quality })} />
                  </div>
                )}
              </>
            )}
            {review && showForm && (
              <>
                <div className="privacy-tip">
                  <Send />
                  <div>
                    <strong>
                      {tr('目标 ·')}{' '}
                      {hf
                        ? 'Higgsfield MCP'
                        : isLocalSeed(chosen.type)
                          ? 'Cata Connect → ' + types[chosen.type].title
                          : base(chosen)}
                    </strong>
                    <p>
                      {chosen.model}{' '}
                      {seedVideo
                        ? [
                            seconds + bi(' 秒', 's'),
                            qualityLabel(chosen.quality || '720p'),
                            pictures.length ? bi('自适应', 'Adaptive') : '16:9',
                            bi('无声', 'Silent'),
                          ].join(' · ')
                        : ''}
                    </p>
                    <p>
                      {hf
                        ? bi(
                            '询价将发送提示词和选中的素材。报价确认前不会提交生成。',
                            'Quoting shares your prompt and selected inputs. Review the price before submitting.'
                          )
                        : tr('本次请求使用你的账号，服务商可能收取费用。不会自动重试。')}
                    </p>
                  </div>
                </div>
                {hf && (
                  <HFPreview request={hReq} receipt={result?.kind === 'quote' ? result.receipt : undefined} />
                )}
                {seedVideo && <SeedEstimate v={chosen} seconds={seconds} hasImage={!!pictures.length} />}
                <pre>{preview(chosen, text)}</pre>
                {pictures.length > 0 && (
                  <p>
                    {hf ? bi('按序发送 ', 'Sending in order ') : tr('发送图片（按序）')}
                    {pictures
                      .map((x) => (hf ? annotation(x, hReq, hfModel) + ' · ' + x.name : x.name))
                      .join(tr('、'))}
                  </p>
                )}
              </>
            )}
            {busy && (
              <div className="row">
                <Loader className="spin" />
                {status}
              </div>
            )}
            {job && (
              <div className="row">
                <span className="muted">{tr('任务编号')}</span>
                <code className="grow">{job}</code>
                <Copy value={job} />
              </div>
            )}
            {result?.kind === 'text' && (
              <>
                <pre>{result.text}</pre>
                <Copy value={result.text} />
              </>
            )}
            {result?.kind === 'url' && !file && (
              <div className="stack">
                <p>
                  {tr('媒体由')} <strong>{new URL(result.url).host}</strong>{' '}
                  {tr('提供。取回文件时不会附带密钥。')}
                </p>
                <div className="row">
                  {mode !== '3d' && (
                    <button
                      className="btn solid"
                      disabled={busy}
                      onClick={async () => {
                        busyState(true)
                        try {
                          await inspectResult(await fetchAsset(result.url))
                          warning('')
                        } catch {
                          warning(tr('无法跨域读取，请打开原件下载后导入项目。'))
                        } finally {
                          busyState(false)
                        }
                      }}
                    >
                      {tr('取回并预览')}
                    </button>
                  )}
                  <a className="btn outline" href={result.url} target="_blank" rel="noreferrer noopener">
                    {tr('打开原件')} <ArrowUpRight />
                  </a>
                </div>
              </div>
            )}
            {file && (
              <div className="media-stage">
                <Preview a={file} />
              </div>
            )}
          </>
        )}
        {err && (
          <p className="warning" role="alert">
            {err}
          </p>
        )}
      </div>
      {screen && (
        <footer className="actions">
          {review && !busy && !job && showForm && (
            <button className="btn outline" onClick={reset}>
              {tr('返回修改')}
            </button>
          )}
          {file?.file && (
            <button
              className="btn outline"
              onClick={() => download(file.file!, file.name + '.' + extension(file.file!))}
            >
              {tr('下载')}
            </button>
          )}
          <span className="grow" />
          {busy ? (
            <button className="btn outline" onClick={close}>
              {tr('停止等待')}
            </button>
          ) : file || result?.kind === 'text' ? (
            <button className="btn solid" onClick={apply}>
              {file ? tr('加入项目') : tr('追加到剧本')}
            </button>
          ) : job && showForm ? (
            <button className="btn solid" onClick={() => void run(true)}>
              {tr('查询原任务')}
            </button>
          ) : !review ? (
            <button
              className="btn solid"
              disabled={
                !text.trim() ||
                text.length > maxPrompt ||
                catalogLoading ||
                (hf &&
                  (!chosen.model ||
                    !hReq.channel ||
                    (hReq.maxCredits !== undefined && hReq.maxCredits < 0) ||
                    text.length > 5000))
              }
              onClick={() => {
                reviewing(true)
                warning('')
              }}
            >
              {tr('预览发送内容')}
              <ArrowRight />
            </button>
          ) : showForm ? (
            <button className="btn solid" onClick={() => void run()}>
              {hf
                ? result?.kind === 'quote'
                  ? bi('确认生成一次 · ', 'Generate once · ') +
                    (result.receipt.locked ? '' : '≈ ') +
                    result.receipt.credits +
                    bi(' 积分', ' credits')
                  : tr('授权发送并询价')
                : tr('确认发送一次')}
            </button>
          ) : null}
        </footer>
      )}
    </Modal>
  )
}
function Clapper() {
  return <Sparkles />
}
