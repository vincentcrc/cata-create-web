import { tr } from './i18n'
import { bi, english } from './i18n'
import { type Task, type Asset, asFile, uid } from './model'
import {
  isLocalSeed,
  isSeedProvider,
  seedId,
  seedMatch,
  seedModelForSlug,
  seedQualities,
  seedName,
  type Quality,
  type SeedProvider,
} from './seedance'
export type Provider = 'compatible' | SeedProvider | 'llm' | 'higgsfield' | 'mcp'
export interface Profile {
  id: string
  type: Provider
  name: string
  endpoint: string
  mode: Task
  model: string
  key: string
  args: string
  catalog?: Model[]
  quality?: Quality
}
export const link = 'http://127.0.0.1:4639'
export const ark = 'https://ark.cn-beijing.volces.com/api/v3'
export const byteplus = 'https://ark.ap-southeast.bytepluses.com/api/v3'
export const titles: Record<Task, string> = {
  get text() {
    return bi('文字', 'Text')
  },
  get image() {
    return bi('图片', 'Image')
  },
  get audio() {
    return bi('音频', 'Audio')
  },
  '3d': '3D',
  get video() {
    return bi('视频', 'Video')
  },
}
export const types: Record<
  Provider,
  { title: string; label: string; modes: Task[]; endpoint: string; description: string }
> = {
  ark: {
    get title() {
      return bi('火山方舟', 'Volcengine Ark')
    },
    label: 'API',
    modes: ['text', 'image', 'video'],
    endpoint: ark,
    get description() {
      return bi(
        '使用方舟 API Key 连接 Seedance 视频、图像和文字模型。',
        'Connect Seedance video, image and language models with your Ark API key.'
      )
    },
  },
  byteplus: {
    title: 'BytePlus ModelArk',
    label: 'API',
    modes: ['video'],
    endpoint: byteplus,
    get description() {
      return bi(
        '使用国际版 API Key 直连新加坡节点，支持文生视频和首帧图。',
        'Connect directly to Singapore with your international API key. Start with text or a first frame.'
      )
    },
  },
  fal: {
    title: 'fal.ai',
    label: 'API',
    modes: ['video'],
    endpoint: link,
    get description() {
      return bi(
        '用自己的 fal API Key 进行文生视频，密钥保留在本机连接器。',
        'Text to video with your fal API key kept in the local connector.'
      )
    },
  },
  replicate: {
    title: 'Replicate',
    label: 'API',
    modes: ['video'],
    endpoint: link,
    get description() {
      return bi(
        '通过本机连接器调用 ByteDance 的官方文生视频模型。',
        'Run official ByteDance text-to-video models through your local connector.'
      )
    },
  },
  runway: {
    title: 'Runway',
    label: 'API',
    modes: ['video'],
    endpoint: link,
    get description() {
      return bi(
        '使用 Runway 开发者积分进行文生视频，会员额度另计。',
        'Use Runway developer credits for text to video, separate from subscription credits.'
      )
    },
  },
  higgsfield: {
    title: 'Higgsfield',
    label: 'MCP',
    modes: ['video', 'image', 'audio', '3d'],
    endpoint: link,
    get description() {
      return bi(
        '读取可用模型和工具，选择通道并核对单次报价。',
        'Browse models and tools, choose a channel and confirm each quote.'
      )
    },
  },
  llm: {
    get title() {
      return bi('大语言模型', 'Language models')
    },
    label: 'LLM',
    modes: ['text'],
    endpoint: '',
    get description() {
      return bi(
        '连接云端或本机的对话模型，写剧本、补设定、改对白。',
        'Connect a hosted or local language model to draft scenes, notes and dialogue.'
      )
    },
  },
  compatible: {
    get title() {
      return bi('兼容图片 API', 'Image API')
    },
    label: 'API',
    modes: ['image'],
    endpoint: '',
    get description() {
      return bi(
        '使用兼容图片生成接口，设计角色和场景。',
        'Design characters and locations with a compatible image endpoint.'
      )
    },
  },
  mcp: {
    get title() {
      return bi('自定义 MCP', 'Custom MCP')
    },
    label: 'MCP',
    modes: ['text', 'image', 'video'],
    endpoint: '',
    get description() {
      return bi(
        '连接支持 Streamable HTTP 的创作工具，自定义参数。',
        'Use another provider’s Streamable HTTP tools with your own parameters.'
      )
    },
  },
}
export function profile(type: Provider, mode?: Task): Profile {
  const preset = types[type]
  const task = mode && preset.modes.includes(mode) ? mode : preset.modes[0]
  return {
    id: uid(),
    type,
    mode: task,
    model:
      type === 'higgsfield'
        ? defaultModel(task)
        : isSeedProvider(type) && task === 'video'
          ? seedId(type, '2.6')
          : '',
    name: '',
    key: '',
    endpoint: preset.endpoint,
    args: '{\n  "prompt": "{{prompt}}"\n}',
  }
}
// Deep links are intentionally restricted to our catalog. Never read an endpoint or credentials from them.
export function seedPreset([slug, provider, quality]: string[]): Profile | null {
  const version = seedModelForSlug(slug)
  if (!version || !isSeedProvider(provider)) return null
  const q = seedQualities(provider, version).find((x) => x === quality)
  if (!q) return null
  return { ...profile(provider, 'video'), model: seedId(provider, version), quality: q }
}
// Session secrets never enter IndexedDB, exports, server logs, URLs or localStorage.
let connections: Profile[] = []
export const getConnections = () => connections
export const disconnect = (id: string) => {
  connections = connections.filter((a) => a.id !== id)
}
export function remember(p: Profile) {
  connections = [p, ...connections.filter((x) => x.id !== p.id)]
}
export function base(v: Profile) {
  const fixed = types[v.type].endpoint
  const input = fixed || v.endpoint.trim()
  let url: URL
  try {
    url = new URL(input)
  } catch {
    throw Error(tr('请填写完整服务地址。'))
  }
  const local = ['http://127.0.0.1:11434', 'http://localhost:11434'].includes(url.origin)
  if (
    url.username ||
    url.password ||
    url.hash ||
    url.search ||
    url.origin === location.origin ||
    /[\\\s?#]/.test(input) ||
    !(url.protocol === 'https:' || local || fixed === link)
  )
    throw Error(tr('只填写 HTTPS 服务地址，不含密钥、用户名或查询参数。本机模型可使用 11434 端口。'))
  if (v.key && !/^[\x21-\x7e]{1,4096}$/.test(v.key)) throw Error(tr('密钥格式无效，请检查空格和换行。'))
  if (fixed === link && !/^[a-zA-Z0-9_-]{16,128}$/.test(v.key))
    throw Error(tr('请填写本机连接器窗口中的配对码。'))
  if (v.type === 'ark' && !v.key) throw Error(tr('请填写你自己的方舟 API Key。'))
  if (v.type === 'byteplus' && !v.key)
    throw Error(bi('请填写你的 BytePlus ModelArk API Key。', 'Enter your BytePlus ModelArk API key.'))
  return url.href.replace(/\/+$/, '')
}
export function ready(v: Profile) {
  const endpoint = base(v)
  if (!v.model.trim() || v.model.length > 220 || /[\x00-\x1f]/.test(v.model))
    throw Error(tr('请填写或选择模型 / 工具名称。'))
  if (v.type === 'mcp') args(v, tr('预览'))
  const version = seedMatch(v.type, v.model.trim())
  if (isSeedProvider(v.type) && v.mode === 'video') {
    if (!version && v.type !== 'ark')
      throw Error(bi('请从列表选择该平台支持的模型。', 'Choose a supported model from the list.'))
    if (version && v.quality && !seedQualities(v.type, version).includes(v.quality))
      throw Error(bi('该模型不支持所选画质。', 'This resolution is unavailable for that model.'))
  }
  return {
    ...v,
    key: v.key.trim(),
    name: v.name.trim() || types[v.type].title + ' · ' + (version ? seedName(version) : titles[v.mode]),
    model: v.model.trim(),
    endpoint,
  }
}
function args(v: Profile, prompt: string): Record<string, unknown> {
  try {
    const obj = JSON.parse(v.args, (_, value) =>
      typeof value === 'string' ? value.replaceAll('{{prompt}}', () => prompt) : value
    )
    if (!obj || Array.isArray(obj) || typeof obj !== 'object' || !v.args.includes('{{prompt}}')) throw Error()
    return obj
  } catch {
    throw Error(tr('请使用 JSON 对象，并在需要插入提示词的位置保留 {{prompt}}。'))
  }
}
type Json = Record<string, any>
function auth(v: Profile): Record<string, string> {
  return v.key ? { Authorization: 'Bearer ' + v.key } : {}
}
async function request(url: string, init: RequestInit, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(300000)
  let r: Response
  try {
    r = await fetch(url, {
      ...init,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch {
    throw Error(
      tr('未能确认响应，请检查地址、浏览器跨域权限或本机连接器。若已提交，请先在服务方核对记录，避免重复扣费。')
    )
  }
  if (!r.ok) {
    if (url.startsWith(link + '/')) {
      const e = await r.json().catch(() => ({}))
      if (typeof e?.message === 'string')
        throw Error(
          english()
            ? r.status === 401
              ? 'The code is incorrect or expired.'
              : url.startsWith(link + '/seedance/')
                ? 'Check the latest connector, provider key, model and job history. No automatic retry.'
                : 'The local MCP could not confirm the operation. Check authorization, the tool and your chosen channel. No automatic retry.'
            : e.message.slice(0, 260)
        )
    }
    throw Error(tr('服务返回 HTTP ') + r.status + tr('。请核对权限、模型和参数，已停止，未自动重试。'))
  }
  return r
}
async function json(v: Profile, path: string, payload?: Json, signal?: AbortSignal): Promise<Json> {
  const r = await request(
    base(v) + path,
    {
      method: payload ? 'POST' : 'GET',
      headers: { ...auth(v), ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      body: payload ? JSON.stringify(payload) : undefined,
    },
    signal
  )
  const parsed = await r.json().catch(() => {
    throw Error(tr('服务返回的内容无法识别。'))
  })
  if (!parsed || typeof parsed !== 'object' || parsed.error) throw Error(tr('服务没有接受本次请求。'))
  return parsed
}
async function mcp(v: Profile, method: 'tools/list' | 'tools/call', params: Json, signal?: AbortSignal) {
  let session = '',
    protocol = '2025-11-25',
    index = 0
  const advertised = ['2025-11-25', '2025-06-18', '2025-03-26']
  async function send(method: string, params?: Json, notification = false) {
    const id = ++index
    const r = await request(
      base(v),
      {
        method: 'POST',
        headers: {
          ...auth(v),
          Accept: 'application/json, text/event-stream',
          'Content-Type': 'application/json',
          ...(session ? { 'MCP-Session-Id': session } : {}),
          ...(method === 'initialize' ? {} : { 'MCP-Protocol-Version': protocol }),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: notification ? undefined : id, method, params }),
      },
      signal
    )
    if (method === 'initialize') session = r.headers.get('MCP-Session-Id') || ''
    if (notification) {
      await r.body?.cancel()
      return {}
    }
    const validate = (out: Json) => {
      if (out.id !== id || out.error || out.result?.isError || !out.result)
        throw Error(tr('MCP 未返回可用结果，请检查工具名称和参数。'))
      return out.result
    }
    if (!r.headers.get('Content-Type')?.includes('text/event-stream')) return validate(await r.json())
    const reader = r.body!.getReader(),
      text = new TextDecoder()
    let carry = ''
    try {
      while (true) {
        const { done, value } = await reader.read()
        carry += text.decode(value, { stream: !done })
        if (carry.length > 96 * 1024 ** 2) throw Error(tr('MCP 单条响应过大。'))
        const messages = carry.split(/\r?\n\r?\n/)
        carry = done ? '' : messages.pop() || ''
        for (const part of messages) {
          const data = part
            .split(/\r?\n/)
            .filter((x) => x.startsWith('data:'))
            .map((x) => x.slice(5).trimStart())
            .join('\n')
          if (!data || data === '[DONE]') continue
          const obj = JSON.parse(data)
          if (obj.id === id && !obj.method) return validate(obj)
        }
        if (done) break
      }
    } finally {
      await reader.cancel().catch(() => {})
    }
    throw Error(tr('MCP 连接在返回结果前已结束。已停止，未自动重试。'))
  }
  const init = await send('initialize', {
    protocolVersion: protocol,
    capabilities: {},
    clientInfo: { name: 'cata-create-web', version: '1.0.0' },
  })
  if (!advertised.includes(init.protocolVersion)) throw Error(tr('暂不支持此 MCP 服务的协议版本。'))
  protocol = init.protocolVersion
  await send('notifications/initialized', undefined, true)
  const result = await send(method, params)
  if (method === 'tools/list') {
    const seen = new Set<string>()
    while (result.nextCursor && !seen.has(result.nextCursor) && seen.size < 20) {
      seen.add(result.nextCursor)
      const more = await send(method, { cursor: result.nextCursor })
      result.tools.push(...more.tools)
      result.nextCursor = more.nextCursor
    }
  }
  return result
}
export type Channel = 'unlimited' | 'credits' | 'free'
export type MediaTask = Exclude<Task, 'text'>
export const channels: Channel[] = ['unlimited', 'credits', 'free']
export const channelName = (c: Channel) =>
  ({
    unlimited: bi('不限量', 'Unlimited'),
    credits: bi('积分', 'Credits'),
    free: bi('免费次数', 'Free generations'),
  })[c]
export type Role = 'image' | 'start_image' | 'end_image' | 'audio' | 'video'
export type Control = {
  name: string
  type: 'string' | 'number' | 'bool'
  options?: (string | number)[]
  default?: string | number | boolean
  required?: boolean
  min?: number
  max?: number
}
export type HFRequest = {
  channel: Channel | ''
  settings: Record<string, string | boolean | number>
  maxCredits?: number
  roles: Record<string, Role>
}
export type HFDraft = {
  mode: MediaTask
  channel: Channel
  model: string
  max_credits?: number
  prompt: string
  shot_id?: string
}
export type Receipt = {
  ticket: string
  mode: MediaTask
  model: string
  resolved: string
  locked: boolean
  credits: number
  channel: Channel
}
export type NativeTool = { name: string; title: string; fields: string[]; readOnly: boolean }
export const defaultModel = (mode: Task) =>
  mode === 'video' ? 'animation_studio_video' : mode === 'audio' ? 'seed_audio' : 'auto'
export interface Model {
  name: string
  description?: string
  inputSchema?: Json
  controls?: Control[]
  roles?: Role[]
  unlimited?: boolean
  free?: boolean
}
export async function checkSeedConnector(v: Profile) {
  if (!isLocalSeed(v.type)) throw Error('Invalid connector')
  const data = await json(v, '/seedance/check', { provider: v.type })
  if (data.provider !== v.type || data.configured !== true)
    throw Error(
      bi(
        '请下载新版 Cata Connect 并配置所选平台。',
        'Install the latest Cata Connect and configure this provider.'
      )
    )
}
export async function discover(v: Profile): Promise<Model[]> {
  base(v)
  if (v.type === 'mcp') {
    const result = await mcp(v, 'tools/list', {})
    return (result.tools || []).filter((q: Model) => typeof q.name === 'string')
  }
  const local = base(v) === link
  const data = local ? await json(v, '/models', { provider: v.type, mode: v.mode }) : await json(v, '/models')
  const names: Model[] = []
  for (const q of data.data || []) {
    const name = typeof q === 'string' ? q : q.id
    if (!name || typeof name !== 'string') continue
    const prop = {
      audio: '',
      '3d': '',
      text: 'chat/completions',
      image: 'images/generations',
      video: 'contents/generations/tasks',
    }[v.mode]
    if (q.api_supported && v.mode !== 'video' && !q.api_supported[prop]) continue
    names.push({ name, description: q.name })
  }
  return names
}
export interface Plan {
  prompt: string
  images: Asset[]
  seconds: number
  higgs?: HFRequest
  status: (msg: string) => void
  signal: AbortSignal
  onJob: (id: string) => void
}
export type Result =
  | { kind: 'text'; text: string }
  | { kind: 'file'; file: Blob }
  | { kind: 'url'; url: string }
  | { kind: 'quote'; receipt: Receipt }
function dataURL(file: Blob) {
  return new Promise<string>((ok, fail) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result))
    r.onerror = fail
    r.readAsDataURL(file)
  })
}
async function encodeImages(assets: Asset[]) {
  const list: string[] = []
  let total = 0
  for (const a of assets) {
    const blob = await asFile(a)
    total += blob.size
    if (total > 30 * 1024 ** 2 || !/^image\/(?:png|jpeg|webp)$/.test(blob.type))
      throw Error(tr('仅支持 PNG、JPEG 或 WebP 参考图，合计最多 30 MB。'))
    list.push(await dataURL(blob))
  }
  return list
}
const unpack = (b64: string, type: string) => {
  if (b64.length > 180 * 1024 ** 2) throw Error(tr('素材过大，请到服务方下载原件。'))
  const binary = atob(b64)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  if (bytes[0] === 255 && bytes[1] === 216) type = 'image/jpeg'
  if (bytes[0] === 137 && bytes[1] === 80) type = 'image/png'
  if (bytes[0] === 82 && bytes[8] === 87) type = 'image/webp'
  return new Blob([bytes], { type })
}
function response(data: Json, mode: Task): Result {
  const content = Array.isArray(data.content) ? data.content : []
  const body = data.structuredContent || data
  const item = body.data?.[0] || body
  const binary = content.find(
    (x: Json) => ['image', 'audio', 'video'].includes(x.type) && typeof x.data === 'string'
  )
  if (binary) return { kind: 'file', file: unpack(binary.data, binary.mimeType) }
  if (item.b64_json) return { kind: 'file', file: unpack(item.b64_json, item.type || 'image/png') }
  const url = item.url || item.video_url || item.image_url || item.content?.video_url
  if (typeof url === 'string' && url.startsWith('https://')) {
    const u = new URL(url)
    if (u.username || u.password || u.origin === location.origin) throw Error(tr('服务返回了无效的媒体地址。'))
    return { kind: 'url', url: u.href }
  }
  const text =
    body.choices?.[0]?.message?.content ||
    body.text ||
    content
      .filter((x: Json) => x.type === 'text')
      .map((x: Json) => x.text)
      .join('\n')
  if (typeof text === 'string' && text.trim()) return { kind: 'text', text: text.slice(0, 600000) }
  if (mode !== 'text' && item.id) throw Error(tr('已收到任务编号，请到服务平台查看记录。未重复提交。'))
  throw Error(tr('没有收到可用的内容，请检查服务方记录。'))
}
export function preview(v: Profile, text: string) {
  return v.type === 'mcp' ? JSON.stringify(args(v, text), null, 2) : text
}
export async function fetchAsset(url: string) {
  if (!url.startsWith('https://')) throw Error(tr('只接收 HTTPS 媒体。'))
  const r = await request(url, { method: 'GET' })
  if (Number(r.headers.get('Content-Length')) > 350 * 1024 ** 2) throw Error(tr('请下载原件后导入。'))
  return await r.blob()
}
async function readLink(v: Profile, path: string, payload: Json, signal: AbortSignal): Promise<Json | Blob> {
  const r = await request(
    base(v) + path,
    {
      method: 'POST',
      headers: { ...auth(v), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    signal
  )
  if (r.headers.get('Content-Type')?.startsWith('application/json')) return r.json()
  return r.blob()
}
export async function execute(v: Profile, options: Plan, quote?: Receipt, resume = ''): Promise<Result> {
  const { images, prompt, seconds, status, signal, onJob } = options
  const mode = v.mode
  const local = base(v) === link
  let id = resume
  if (!resume) {
    if (v.type === 'mcp') {
      const data = await mcp(v, 'tools/call', { name: v.model, arguments: args(v, prompt) }, signal)
      return response(data, mode)
    }

    const refs = quote || v.type === 'higgsfield' ? [] : await encodeImages(images)
    if (v.type === 'higgsfield') {
      const h = options.higgs
      if (!h?.channel || !channels.includes(h.channel))
        throw Error(bi('请选择本次使用的通道。', 'Choose a channel for this job.'))
      if (!quote) {
        status(
          bi(
            '正在将已选素材和提示词发给 Higgsfield 询价…',
            'Requesting a Higgsfield quote with your selected inputs…'
          )
        )
        const media = await encodeMedia(images, h.roles)
        const result = await json(
          v,
          '/quote',
          {
            mode,
            model: v.model,
            channel: h.channel,
            maxCredits: h.maxCredits,
            prompt,
            media,
            settings: h.settings,
          },
          signal
        )
        const receipt = checkQuote(result, v, h)
        return { kind: 'quote', receipt }
      }
      const receipt = checkQuote(quote, v, h)
      id = (await json(v, '/generate', { ...receipt, confirmed: true }, signal)).id
    } else if (isLocalSeed(v.type)) {
      const version = seedMatch(v.type, v.model)
      const resolution = v.quality || '720p'
      if (!version || !seedQualities(v.type, version).includes(resolution) || refs.length)
        throw Error(bi('请核对文生视频模型和画质。', 'Check the text-to-video model and resolution.'))
      id = (
        await json(
          v,
          '/seedance/create',
          { provider: v.type, model: v.model, prompt, seconds, resolution, confirmed: true, nonce: uid() },
          signal
        )
      ).id
    } else if (mode === 'text') {
      return response(
        await json(
          v,
          '/chat/completions',
          { model: v.model, messages: [{ role: 'user', content: prompt }] },
          signal
        ),
        mode
      )
    } else if (mode === 'image') {
      const payload: Json = { model: v.model, prompt }
      if (v.type === 'ark') {
        payload.response_format = 'b64_json'
        payload.size = '2816x1584'
        if (refs.length) payload.image = refs.length === 1 ? refs[0] : refs
      }
      return response(await json(v, '/images/generations', payload, signal), mode)
    } else {
      const content: Json[] = [{ type: 'text', text: prompt }]
      if (refs[0]) content.push({ type: 'image_url', image_url: { url: refs[0] }, role: 'first_frame' })
      const data = await json(
        v,
        '/contents/generations/tasks',
        {
          model: v.model,
          content,
          duration: seconds,
          resolution: v.quality || '720p',
          ratio: refs.length ? 'adaptive' : '16:9',
          generate_audio: false,
        },
        signal
      )
      id = data.id
    }
  }
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_.-]{1,160}$/.test(id) || id === '.' || id === '..')
    throw Error(tr('未获得有效任务编号，请检查生成服务记录。未自动重试。'))
  onJob(id)
  for (let i = 0; i < 240; i++) {
    status(tr('已提交，正在取回本次结果…'))
    if (signal.aborted) break
    const data = isLocalSeed(v.type)
      ? await json(v, '/seedance/result', { provider: v.type, id }, signal)
      : local
        ? await readLink(v, '/result', { id, provider: v.type }, signal)
        : await json(v, '/contents/generations/tasks/' + id, undefined, signal)
    if (data instanceof Blob) return { kind: 'file', file: data }
    if (['completed', 'succeeded'].includes(data.status)) return response(data, mode)
    if (!['queued', 'in_progress', 'running', 'pending', 'processing'].includes(data.status))
      throw Error(tr('此任务未成功，请到服务平台核对。未自动重提。'))
    await new Promise<void>((ok) => setTimeout(ok, 5000))
  }
  throw Error(tr('查询已暂停。请保留任务编号并核对原任务，不要重复提交。'))
}

// Loopback protocol v2 only. Non-zero quotes from earlier, unscoped connectors cannot be confirmed.
const updateConnector = () =>
  Error(
    bi(
      '请下载新版 Cata Connect，重启并重新配对。',
      'Download the latest Cata Connect, restart it and pair again.'
    )
  )
export async function higgsModels(v: Profile) {
  if (v.type !== 'higgsfield') throw updateConnector()
  const data = await json(v, '/models', { provider: v.type, mode: v.mode })
  if (data.protocol !== 2 || !Array.isArray(data.data) || !data.account) throw updateConnector()
  const models: Model[] = data.data
    .map((x: Json) => ({
      name: x.id,
      description: x.name,
      controls: x.controls || [],
      roles: x.roles || [],
      unlimited: x.unlimited === true,
      free: x.free === true,
    }))
    .filter((x: Model) => typeof x.name === 'string' && Array.isArray(x.controls) && Array.isArray(x.roles))
  const a = data.account
  const account = [
    typeof a.plan === 'string' ? a.plan : '',
    Number.isFinite(a.credits) ? a.credits + bi(' 积分', ' credits') : '',
    a.unlimited ? bi('不限量权益可用', 'Unlimited eligible') : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return { models, account }
}
export async function nativeTools(v: Profile): Promise<NativeTool[]> {
  if (v.type !== 'higgsfield') throw updateConnector()
  const { protocol, tools } = await json(v, '/tools', { provider: v.type })
  if (protocol !== 2 || !Array.isArray(tools)) throw updateConnector()
  return tools.filter((v: NativeTool) => /^[a-zA-Z][\w-]{0,149}$/.test(v?.name) && Array.isArray(v.fields))
}
async function encodeMedia(assets: Asset[], roles: HFRequest['roles']) {
  const out: { role: Role; data: string }[] = []
  let total = 0
  for (const a of assets) {
    const blob = await asFile(a)
    total += blob.size
    if (
      total > 30 * 1024 ** 2 ||
      !/^(?:image\/(?:png|jpeg|webp)|audio\/(?:mpeg|mp4|wav|x-wav|x-m4a|ogg)|video\/(?:mp4|webm))$/.test(
        blob.type
      )
    )
      throw Error(
        bi(
          '参考素材合计不超过 30 MB。请使用 PNG、JPEG、WebP、MP4、WebM、MP3、M4A、OGG 或 WAV。',
          'Send up to 30 MB in PNG, JPEG, WebP, MP4, WebM, MP3, M4A, OGG or WAV.'
        )
      )
    out.push({ role: roles[a.id] || a.kind, data: await dataURL(blob) })
  }
  return out
}
function checkQuote(r: Json, v: Profile, h: HFRequest): Receipt {
  const { channel, mode, model, resolved, credits, locked, ticket } = r
  if (h.channel !== 'credits' && credits !== 0)
    throw Error(
      bi(
        '未确认 0 积分报价，所选权益不可用。已停止。',
        'The chosen benefit did not return a zero-credit quote. Stopped.'
      )
    )
  if (
    channel !== h.channel ||
    mode !== v.mode ||
    model !== v.model ||
    typeof resolved !== 'string' ||
    !resolved ||
    (model !== 'auto' && resolved !== model) ||
    !Number.isFinite(credits) ||
    credits < 0 ||
    typeof locked !== 'boolean' ||
    (locked === false && (mode !== '3d' || channel !== 'credits' || h.maxCredits !== undefined)) ||
    typeof ticket !== 'string' ||
    !/^[\w-]{10,150}$/.test(ticket)
  )
    throw Error(
      bi(
        '未能核对模型、通道和报价，已停止。请确认连接器版本。',
        'Could not verify the model, channel and price. Check the connector version.'
      )
    )
  if (h.maxCredits !== undefined && (!Number.isFinite(h.maxCredits) || h.maxCredits < credits))
    throw Error(bi('报价超过积分上限，已停止。', 'The quote exceeds your spending limit. Stopped.'))
  return { channel, mode, model, resolved, credits, locked, ticket }
}
