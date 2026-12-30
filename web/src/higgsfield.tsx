import { useState } from 'react'
import {
  Terminal,
  ChevronRight,
  ShieldCheck,
  Cpu,
  Loader,
  ArrowRight,
  SlidersHorizontal,
  Search,
  Radio,
  Wrench,
} from 'lucide-react'
import { bi } from './i18n'
import {
  type Profile,
  type Model,
  type HFRequest,
  type HFDraft,
  type Receipt,
  type NativeTool,
  type Control,
  type Role,
  channelName,
  channels,
  higgsModels,
  nativeTools,
} from './services-api'
import { useStudio, Copy } from './ui'
import type { Asset } from './model'

export function NativeTools({ v }: { v: Profile }) {
  const { dialog, agent } = useStudio()
  const [list, set] = useState<NativeTool[]>([])
  const [tool, select] = useState('')
  const [search, query] = useState('')
  const [action, describe] = useState('')
  const [busy, spin] = useState(false)
  const [err, warn] = useState('')
  const [choice, pick] = useState('')
  const active = list.find((t) => t.name === tool)
  const visible = list.filter((t) =>
    (t.name + ' ' + t.title).toLowerCase().includes(search.trim().toLowerCase())
  )
  const command = [
    bi(
      '请在我的本机 Agent 中使用我已授权的 Higgsfield MCP 工具 ',
      'Use the Higgsfield MCP tool I have authorized in my local agent, '
    ) +
      tool +
      '.',
    action.trim(),
    bi('所选通道或套餐要求', 'Plan or channel preference') +
      ' — ' +
      (choice.trim() || bi('请在对话中让我选择', 'Ask me to choose in chat')),
    bi(
      '先核对参数、发送内容和报价。修改、上传、购买或扣费前，逐项让我确认。不能自动改用其他通道。',
      'Review inputs and price first. Get separate confirmation before any change, upload, purchase or charge. Do not switch channels automatically.'
    ),
  ].join('\n')
  const load = async () => {
    if (busy) return
    spin(true)
    warn('')
    try {
      const tools = await nativeTools(v)
      set(tools)
      select('')
      query('')
      if (!tools.length) warn(bi('没有读取到工具，请检查授权。', 'No tools found. Check authorization.'))
    } catch (e) {
      warn((e as Error).message)
    } finally {
      spin(false)
    }
  }
  return (
    <details className="native-tools">
      <summary>
        <Wrench />
        {bi('更多 Higgsfield 工具 · 通过本机 Agent 调用', 'All Higgsfield tools via your agent')}
      </summary>
      <div className="stack">
        <p className="muted">
          {bi(
            '从你已授权的 MCP 获取完整工具目录，在本机对话中使用。工具权限和可用套餐以当前账号为准。',
            'Read the full tool directory from your authorized MCP and use it in local chat. Available tools and plans depend on your account.'
          )}
        </p>
        <button className="btn outline small left" onClick={() => void load()} disabled={!v.key || busy}>
          {busy ? <Loader className="spin" /> : <Radio />}
          {bi('读取 Higgsfield 工具', 'Read Higgsfield tools')}
        </button>
        {err && (
          <p className="warning" role="alert">
            {err}
          </p>
        )}
        {!!list.length && (
          <>
            <div className="row">
              <div className="search grow">
                <Search />
                <input
                  aria-label={bi('查找原生工具', 'Find a native tool')}
                  placeholder={bi(
                    '搜索工具名称，如 canvas、voice、preset',
                    'Search for canvas, voice or preset'
                  )}
                  value={search}
                  onChange={(e) => {
                    query(e.target.value)
                    select('')
                  }}
                />
              </div>
              <small>
                {visible.length} / {list.length}
              </small>
            </div>
            <select
              aria-label={bi('原生工具', 'Native tool')}
              value={tool}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">{bi('选择原生工具', 'Select a native tool')}</option>
              {visible.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                  {t.title ? ' · ' + t.title : ''}
                </option>
              ))}
            </select>
            {active && (
              <>
                <small>
                  {active.readOnly
                    ? bi('只读', 'Read only')
                    : bi('请在 Agent 核对权限和费用', 'Check access and pricing in your agent')}
                  {active.fields.length ? ' · ' + active.fields.join(', ') : ''}
                </small>
                <label>
                  {bi('要做的事', 'Request')}
                  <textarea
                    value={action}
                    onChange={(e) => describe(e.target.value)}
                    rows={3}
                    maxLength={2200}
                  />
                </label>
                <label>
                  {bi('套餐或通道要求（可选）', 'Plan or channel (optional)')}
                  <input
                    value={choice}
                    onChange={(e) => pick(e.target.value)}
                    maxLength={200}
                    placeholder={bi('留空则在对话中选择', 'Ask in chat if blank')}
                  />
                </label>
                {action.trim() && (
                  <>
                    <pre>{command}</pre>
                    <div className="row agent-actions">
                      <Copy value={command} label={bi('复制到对话', 'Copy for chat')} />
                      <button
                        className="btn outline small"
                        onClick={() => dialog({ kind: 'agent', request: command })}
                      >
                        <Terminal />
                        {agent.about
                          ? bi('预览 Agent 任务', 'Review agent request')
                          : bi('配对并预览任务', 'Pair and review')}
                        <ChevronRight />
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </details>
  )
}
export const initialHF = (draft?: HFDraft): HFRequest => ({
  channel: draft?.channel || '',
  maxCredits: draft?.max_credits,
  settings: {},
  roles: {},
})
export const filmSettings = { style: 'film', resolution: '1080p', fps: 24, duration: 30, sound: false }
const labels = () =>
  ({
    duration: bi('时长（秒）', 'Duration (s)'),
    resolution: bi('分辨率', 'Resolution'),
    style: bi('风格', 'Style'),
    quality: bi('质量', 'Quality'),
    aspect_ratio: bi('画幅', 'Aspect ratio'),
    fps: bi('帧率', 'Frame rate'),
    draft: bi('草稿模式', 'Draft'),
    sound: bi('生成声音', 'Sound'),
    voice_id: bi('声音 ID', 'Voice ID'),
    language: bi('语言', 'Language'),
    format: bi('文件格式', 'Format'),
    use_case: bi('使用场景', 'Use case'),
    output_format: bi('导出格式', 'Output format'),
    generate_audio: bi('生成音频', 'Generate audio'),
    seed: bi('随机种子', 'Seed'),
    voice_type: bi('声音类型', 'Voice type'),
  }) as Record<string, string>
const fieldName = (name: string) => labels()[name] || name.replaceAll('_', ' ')
const booleanLabel = (v: boolean) => (v ? bi('开', 'On') : bi('关', 'Off'))
const valLabel = (v: string | boolean | number) =>
  typeof v === 'boolean' ? booleanLabel(v) : v === 'film' ? bi('手绘电影', 'Film') : String(v)
const unknownRoles = ['image', 'start_image', 'end_image', 'audio', 'video'] as Role[]
const names = () => ({
  image: bi('参考图', 'Reference'),
  start_image: bi('首帧', 'First frame'),
  end_image: bi('尾帧', 'Last frame'),
  audio: bi('音频', 'Audio'),
  video: bi('视频', 'Video'),
})
export function assetRoles(a: Asset, m?: Model) {
  const roles = m?.roles || unknownRoles
  return roles.filter((k) => k === a.kind || (a.kind === 'image' && k.endsWith('_image')))
}
export function annotation(a: Asset, r: HFRequest, m?: Model) {
  return names()[r.roles[a.id] || assetRoles(a, m)[0] || a.kind]
}
export function HFMedia({
  files,
  request,
  m,
  update,
}: {
  files: Asset[]
  request: HFRequest
  m?: Model
  update: (v: HFRequest) => void
}) {
  return (
    <div className="role-table">
      {files.map((a, i) => (
        <div className="row" key={a.id}>
          <span className="grow truncate">
            {i + 1}. {a.name}
          </span>
          <select
            aria-label={bi('素材用途 ', 'Media role ') + a.name}
            value={request.roles[a.id] || assetRoles(a, m)[0] || a.kind}
            onChange={(e) =>
              update({ ...request, roles: { ...request.roles, [a.id]: e.target.value as Role } })
            }
          >
            {assetRoles(a, m).map((q) => (
              <option value={q} key={q}>
                {names()[q]}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  )
}
function Setting({ q, request, update }: { q: Control; request: HFRequest; update: (v: HFRequest) => void }) {
  const value = request.settings[q.name]
  const adjust = (s: string) => {
    const settings = { ...request.settings }
    if (!s) delete settings[q.name]
    else settings[q.name] = q.type === 'bool' ? s === 'true' : q.type === 'number' ? Number(s) : s
    update({ ...request, settings })
  }
  const options = q.type === 'bool' ? [true, false] : q.options
  const fallback = bi('默认', 'Default') + (q.default !== undefined ? ' · ' + valLabel(q.default) : '')
  return (
    <label>
      <span>
        {fieldName(q.name)}
        {q.required ? ' *' : ''}
      </span>
      {options?.length ? (
        <select value={String(value ?? '')} onChange={(e) => adjust(e.target.value)}>
          <option value="">{fallback}</option>
          {options.map((s) => (
            <option key={String(s)} value={String(s)}>
              {valLabel(s)}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={q.type === 'number' ? 'number' : 'text'}
          min={q.min}
          max={q.max}
          step="any"
          maxLength={3000}
          placeholder={fallback}
          value={String(value ?? '')}
          onChange={(e) => adjust(e.target.value)}
        />
      )}
    </label>
  )
}
export function HFControls({
  v,
  reading,
  busy,
  change,
  request,
  update,
  draft,
}: {
  v: Profile
  reading: boolean
  busy: (loading: boolean) => void
  change: (v: Profile) => void
  request: HFRequest
  update: (v: HFRequest) => void
  draft?: HFDraft
}) {
  const [message, tell] = useState('')
  const [problem, fail] = useState('')
  const model = v.catalog?.find((x) => x.name === v.model)
  const read = async () => {
    if (reading) return
    busy(true)
    tell('')
    fail('')
    try {
      const { models, account } = await higgsModels(v)
      change({ ...v, catalog: models })
      tell([account, models.length + bi(' 个模型', ' models')].filter(Boolean).join(' · '))
      if (!models.some((x) => x.name === v.model))
        fail(bi('当前模型未在目录中找到，请更换。', 'Model not in this catalog. Select another.'))
    } catch (e) {
      fail((e as Error).message)
    } finally {
      busy(false)
    }
  }
  const main = [
    'use_case',
    'resolution',
    'duration',
    'aspect_ratio',
    'style',
    'fps',
    'quality',
    'sound',
    'generate_audio',
    'voice_id',
    'format',
    'draft',
  ]
  const fast = main.map((n) => model?.controls?.find((c) => c.name === n)).filter((x): x is Control => !!x)
  const rest = model?.controls?.filter((c) => !main.includes(c.name)) || []
  const controls = (fields: Control[]) => (
    <div className="hf-controls">
      {fields.map((c) => (
        <Setting key={c.name} q={c} request={request} update={update} />
      ))}
    </div>
  )
  return (
    <section className="hf-setup">
      <div className="row">
        <Cpu />
        <strong className="grow">Higgsfield MCP</strong>
        <button disabled={reading} className="textbtn" onClick={() => void read()}>
          {reading ? <Loader className="spin" /> : <SlidersHorizontal />}
          {bi('读取模型和额度', 'Models & balance')}
        </button>
      </div>
      {message && <small role="status">{message}</small>}
      {problem && (
        <p className="warning" role="alert">
          {problem}
        </p>
      )}
      <label>
        {bi('本次模型', 'Model for this job')}
        {v.catalog?.length ? (
          <select
            value={v.model}
            disabled={!!draft || reading}
            onChange={(e) => {
              change({ ...v, model: e.target.value })
              update(initialHF())
              fail('')
            }}
          >
            {!model && <option value={v.model}>{v.model}</option>}
            {v.catalog.map((m) => (
              <option key={m.name} value={m.name}>
                {m.description || m.name} · {m.name}
              </option>
            ))}
          </select>
        ) : (
          <input
            value={v.model}
            disabled={!!draft || reading}
            onChange={(e) => {
              change({ ...v, model: e.target.value.trim() })
              update(initialHF())
            }}
          />
        )}
      </label>
      {!model && (
        <small>
          {bi(
            '读取目录可选画质、时长等参数。未设置的项使用模型默认值。',
            'Load models to choose quality, duration and more. Unset controls use model defaults.'
          )}
        </small>
      )}
      {!!fast.length && controls(fast)}
      {!!rest.length && (
        <details className="hf-extra">
          <summary>
            {bi('更多模型参数', 'More model settings')} · {rest.length}
          </summary>
          {controls(rest)}
        </details>
      )}
      <div className="hf-channel">
        <label>
          {bi('本次通道', 'Channel for this job')}
          <select
            aria-label={bi('本次通道', 'Channel for this job')}
            disabled={!!draft || reading}
            value={request.channel}
            onChange={(e) =>
              update({ ...request, channel: e.target.value as HFRequest['channel'], maxCredits: undefined })
            }
          >
            <option value="">{bi('选择通道', 'Choose a channel')}</option>
            {channels.map((k) => (
              <option
                value={k}
                key={k}
                disabled={
                  k === 'unlimited'
                    ? v.mode === '3d' || model?.unlimited === false
                    : k === 'free' && model?.free === false
                }
              >
                {channelName(k)}
              </option>
            ))}
          </select>
        </label>
        {request.channel === 'credits' && (
          <label>
            {bi('最高积分（可选）', 'Maximum credits (optional)')}
            <input
              type="number"
              step="any"
              min={0}
              readOnly={draft?.max_credits !== undefined}
              value={request.maxCredits ?? ''}
              placeholder={bi('按单次报价确认', 'Review each quote')}
              onChange={(e) =>
                update({ ...request, maxCredits: e.target.value ? Number(e.target.value) : undefined })
              }
            />
          </label>
        )}
      </div>
      <small>
        {draft
          ? bi(
              'Agent 已指定模型和通道。可补充参数，核对内容后再询价。',
              'Your agent proposed the model and channel. Review all inputs before requesting a quote.'
            )
          : bi(
              '使用你自己的套餐与额度。所选通道不可用时停止，询价后单独确认生成。',
              'Use your plan. An unavailable channel stops the request. Confirm each job after the quote.'
            )}
      </small>
      {v.mode === '3d' && (
        <small>
          {bi(
            '部分 3D 模型只有估价，无法锁价或设置积分上限。结果可下载原件。',
            'Some 3D models support estimates only. They cannot enforce a cap. Download the original output.'
          )}
        </small>
      )}
    </section>
  )
}
export function HFPreview({ request, receipt }: { request: HFRequest; receipt?: Receipt }) {
  return (
    <div className="hf-review">
      <p>
        {request.channel && channelName(request.channel)}
        {request.maxCredits !== undefined ? ' · ' + bi('上限 ', 'Cap ') + request.maxCredits : ''}
        {'　'}
        {Object.entries(request.settings)
          .map(([k, v]) => fieldName(k) + ' ' + valLabel(v))
          .join(' · ') || bi('按模型默认参数', 'Model defaults')}
      </p>
      {receipt && (
        <div className={'quote-check ' + (receipt.locked ? 'ok' : 'warning')} role="status">
          <div className="row">
            <ShieldCheck />
            <b>
              {channelName(receipt.channel)} · {receipt.credits}
              {bi(' 积分', ' credits')}
            </b>
            <ArrowRight />
            <span>{receipt.resolved}</span>
          </div>
          <p>
            {receipt.locked
              ? bi('报价只可确认一次，4 分钟内有效。', 'Confirm this quote once within four minutes.')
              : bi(
                  '仅为估价。提交前会复查，若价格改变则停止。平台可能按实际用量结算。',
                  'Estimate only. A price change at recheck stops submission. Actual usage may affect the bill.'
                )}
          </p>
        </div>
      )}
    </div>
  )
}
