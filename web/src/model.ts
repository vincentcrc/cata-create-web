import { tr } from './i18n'
export type Kind = 'image' | 'video' | 'audio'
export type Tab = 'write' | 'board' | 'assets' | 'cut' | 'canvas'
export type Task = 'text' | 'image' | 'video' | 'audio' | '3d'
export interface Asset {
  id: string
  kind: Kind
  name: string
  seconds: number
  file?: Blob
  poster?: Blob
  demo?: string
  notes: string
  prompt: string
}
export type CardKind = 'character' | 'location' | 'object' | 'note'
export interface ReferenceCard {
  id: string
  kind: CardKind
  name: string
  text: string
  asset: string
}
export type PositionMap = Record<string, { x: number; y: number }>
export interface Shot {
  cards?: string[]
  takes?: string[]
  id: string
  title: string
  seconds: number
  camera: string
  action: string
  sound: string
  prompt: string
  asset: string
}
export interface Clip {
  id: string
  asset: string
  start: number
  end: number
  muted: boolean
}
export type Section = { id: string; name: string } & (
  { mode: 'time'; start: number; end: number } | { mode: 'shots'; first: string; last: string }
)
export interface EpisodeData {
  script: string
  brief: string
  shots: Shot[]
  clips: Clip[]
  track: string
  gain: number
  positions?: PositionMap
  sections?: Section[]
}
// The only row without data is the active episode. Its fields stay at the top
// level so existing projects, views and MCP tools only operate on the open cut.
export interface Episode {
  id: string
  name: string
  data?: EpisodeData
}
export interface Project extends EpisodeData {
  episodes?: Episode[]
  id: string
  rev: number
  name: string
  updated: number
  sample: boolean
  sampleLocale?: 'zh' | 'en'
  cards?: ReferenceCard[]
  group?: string
  pinned?: boolean
  archived?: boolean
  notes: string
  assets: Asset[]
}
export type Patch = Partial<Omit<Project, 'id' | 'rev' | 'updated'>>
export const uid = () => crypto.randomUUID()
export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(n) ? n : min))
export const pad = (n: number) => String(n).padStart(2, '0')
export const duration = (clips: Clip[]) => clips.reduce((sum, c) => sum + c.end - c.start, 0)
export const time = (x: number, detail = false) => {
  let n = Math.round(Math.max(0, x) * (detail ? 10 : 1)) / (detail ? 10 : 1)
  return (
    pad(Math.floor(n / 60)) + ':' + pad(Math.floor(n % 60)) + (detail ? '.' + Math.round((n % 1) * 10) : '')
  )
}
export const shot = (action = ''): Shot => ({
  id: uid(),
  title: '',
  seconds: 3,
  camera: '',
  action,
  sound: '',
  asset: '',
  prompt: '',
})
export const clip = (a: Asset, seconds = a.kind === 'image' ? 3 : a.seconds): Clip => ({
  id: uid(),
  asset: a.id,
  start: 0,
  end: clamp(seconds, 0.1, a.kind === 'image' ? 60 : a.seconds),
  muted: false,
})
export const fresh = (name: string): Project => ({
  id: uid(),
  rev: 0,
  name: name.trim() || tr('未命名项目'),
  updated: Date.now(),
  sample: false,
  script: '',
  notes: '',
  assets: [],
  shots: [],
  clips: [],
  track: '',
  gain: 1,
  brief: '',
})
export const images = ['lan', 'pip', 'kestrel', 'island', 'relay', 'hero']
import { english, language } from './i18n'
import { storyEn, notesEn, shotsEn } from './sample-en'
function names() {
  const labels: Record<string, string> = {
    'lan.png': tr('阿岚 · 飞行员'),
    'pip.png': tr('皮普 · 机械燕子'),
    'kestrel.png': tr('红隼号 · 水上飞机'),
    'island.png': tr('鸥角灯塔'),
    'relay.png': tr('投递动作'),
    'hero.png': tr('雾岛来信 · 海报'),
    'mix.m4a': tr('雾岛来信 · 完整混音'),
    'audio-propeller.m4a': tr('螺旋桨 · 近场'),
    'audio-flyby.m4a': tr('飞机掠过 · 远景'),
    'audio-score.m4a': tr('穿云 · 配乐'),
    'audio-coast.m4a': tr('海岸与风'),
    'audio-pip.mp3': tr('皮普的发条'),
    'audio-hatch.m4a': tr('邮筒搭扣'),
  }
  const scenes = [
    tr('海岛水道'),
    tr('浮筒掠过'),
    tr('并肩飞行'),
    tr('分头行动'),
    tr('火漆特写'),
    tr('飞抵鸥角'),
    tr('投信'),
    tr('两次灯闪'),
    tr('掠过灯塔'),
    tr('归航'),
  ]
  for (let n = 1; n <= 10; n++) labels['shot' + pad(n) + '.mp4'] = pad(n) + ' · ' + scenes[n - 1]
  return { labels, scenes }
}
const known = Object.keys(names().labels)
export const refs = ['relay.png', 'pip.png', 'lan.png', 'kestrel.png', 'island.png']
export const sampleFile = (name: string) => known.includes(name)
export function demoURL(name: string, preview = false) {
  if (!sampleFile(name)) throw Error(tr('示例文件名无效'))
  return '/demo/' + (preview ? name.replace('.mp4', '.jpg').replace('.png', '.webp') : name)
}
export const asFile = async (a: Asset) => {
  if (a.file) return a.file
  const r = await fetch(demoURL(a.demo || ''), { redirect: 'error' })
  if (!r.ok) throw Error(tr('无法读取示例素材'))
  return r.blob()
}
interface Sample {
  cue: Record<string, { prompt: string; duration: number; description: string }>
  content: Record<string, string>
}
let demo: Sample
export async function sample() {
  if (!demo) {
    const reply = await fetch('/demo/sample.json')
    if (!reply.ok) throw Error(tr('样片资料加载失败，请检查网络后重试。'))
    demo = await reply.json()
  }
  const { cue, content } = demo
  const { labels, scenes } = names()
  const p = fresh(tr('雾岛来信'))
  p.sample = true
  p.sampleLocale = language()
  p.script = english() ? storyEn : content.story
  p.notes = english()
    ? notesEn(content)
    : [
        content['lan-notes'],
        content['pip-notes'],
        content.props,
        content.location,
        content.style,
        content.sound,
      ].join('\n\n')
  p.brief = cue['film.mp4'].prompt
  p.assets = Object.entries(labels).map(([name, title]) => ({
    name: title,
    id: 'ref-' + name,
    kind: name.endsWith('.mp4') ? 'video' : name.endsWith('.png') ? 'image' : 'audio',
    seconds: cue[name].duration,
    demo: name,
    notes: (english() ? cue[name].description.split(' · ')[0] : cue[name].description.split(' · ').pop()) || '',
    prompt: cue[name].prompt,
  }))
  const lines = (content['board-a'] + '\n' + content['board-b'])
    .split('\n')
    .filter((l) => /^\|\s*\d{2}\s*\|/.test(l))
  p.shots = lines.map((line, k) => {
    const [, num, sec, camera, action, sound] = line.split('|').map((t) => t.trim())
    const item = 'shot' + num + '.mp4'
    const [view, act, sfx] = english() ? shotsEn[k] : [camera, action, sound]
    return {
      ...shot(act),
      title: scenes[k],
      seconds: parseFloat(sec),
      camera: view,
      sound: sfx,
      prompt: cue[item].prompt,
      asset: 'ref-' + item,
    }
  })
  demoCards(p)
  p.clips = fromShots(p)
  p.track = 'ref-mix.m4a'
  return p
}
export function demoCards(p: Project) {
  // Link only assets from the original sample. Keep user-edited references and shots intact.
  if (!p.sample || p.cards !== undefined) return
  const refs: [string, CardKind, number[]][] = [
    ['kestrel', 'object', [1, 2, 3, 4, 9, 10]],
    ['pip', 'character', [3, 4, 5, 6, 7, 9, 10]],
    ['island', 'location', [1, 6, 7, 8, 9, 10]],
    ['lan', 'character', [2, 3, 4]],
    ['relay', 'object', [5, 6, 7]],
  ]
  p.cards = []
  for (const [key, kind, indexes] of refs) {
    const asset = p.assets.find((a) => a.demo === key + '.png')
    if (!asset) continue
    const id = 'card-' + key
    p.cards.push({ id, kind, name: asset.name, text: asset.notes, asset: asset.id })
    for (const s of p.shots) {
      const file = p.assets.find((a) => a.id === s.asset)?.demo
      if (file && indexes.some((n) => file === 'shot' + pad(n) + '.mp4'))
        s.cards = [...new Set([...(s.cards || []), id])]
    }
  }
}
export function fromShots(p: Project) {
  return p.shots.flatMap((s) => {
    const a = p.assets.find((a) => a.id === s.asset)
    return a && a.kind !== 'audio' ? [clip(a, s.seconds)] : []
  })
}
export function splitScript(text: string) {
  const lines = text
    .trim()
    .replace(/^## English synopsis[\s\S]*/m, '')
    .split(/^## (?:剧本|Screen action)[^\n]*$/im)
    .pop()!
    .split(/\n+/)
    .map((s) =>
      s
        .replace(/^\s*(?:\d+[.、)]|[-*#>]+)\s*/, '')
        .replaceAll('**', '')
        .trim()
    )
    .filter(Boolean)
  const parts =
    lines.length === 1
      ? lines[0]
          .split(/(?<=[。！？.!?])(?=\s*[^”’\n])/u)
          .map((s) => s.trim())
          .filter(Boolean)
      : lines
  return parts.map((t) => {
    const m = t.match(/^([^。！？；:：]{1,16})[。:：]\s*(.+)$/)
    return { ...shot(m?.[2] || t), title: m?.[1] || '' }
  })
}
export const shotText = (s: Shot) =>
  [s.title, s.camera, s.action, s.prompt, s.sound && tr('声音 · ') + s.sound, s.seconds + 's']
    .filter(Boolean)
    .join('\n')
export function markdown(p: Project) {
  const field = (s: string) => s.replaceAll('|', '\\|').replaceAll('\n', '<br>')
  return (
    '# ' +
    p.name +
    '\n\n' +
    p.script +
    tr('\n\n## 设定\n\n') +
    p.notes +
    tr('\n\n## 分镜\n\n| 镜号 | 时长 | 机位与运镜 | 画面动作 | 声音 |\n| --- | --- | --- | --- | --- |\n') +
    p.shots
      .map(
        (s, n) =>
          '| ' +
          [
            pad(n + 1),
            s.seconds + 's',
            s.camera || tr('固定机位'),
            [s.title, s.action].filter(Boolean).join(' · '),
            s.sound,
          ]
            .map(field)
            .join(' | ') +
          ' |'
      )
      .join('\n') +
    tr('\n\n## 生成提示词\n\n') +
    p.brief +
    '\n\n' +
    p.shots
      .map((s, n) => (s.prompt ? '### ' + pad(n + 1) + ' ' + s.title + '\n\n' + s.prompt : ''))
      .filter(Boolean)
      .join('\n\n') +
    '\n'
  )
}
export function download(data: Blob | string, name: string) {
  const content = typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : data
  const a = document.createElement('a')
  a.href = URL.createObjectURL(content)
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function extension(b: Blob) {
  return (
    {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/avif': 'avif',
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/quicktime': 'mov',
      'audio/mp4': 'm4a',
      'audio/x-m4a': 'm4a',
      'audio/mpeg': 'mp3',
      'audio/wav': 'wav',
      'audio/x-wav': 'wav',
      'audio/ogg': 'ogg',
      'audio/webm': 'webm',
      'audio/aac': 'aac',
    } as Record<string, string>
  )[b.type.split(';')[0].toLowerCase()]
}
export async function inspect(file: Blob, name: string, prompt = ''): Promise<Asset> {
  if (!extension(file) || file.size > 350 * 1024 ** 2 || !file.size)
    throw Error(tr('请选择可播放的图片、视频或音频，单个文件不超过 350 MB。'))
  const kind = file.type.split('/')[0] as Kind
  const a: Asset = { id: uid(), name: name.slice(0, 160), kind, file, seconds: 0, prompt, notes: '' }
  const url = URL.createObjectURL(file)
  const el = kind === 'image' ? new Image() : document.createElement(kind)
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error(tr('素材读取超时，请换用浏览器支持的格式。'))), 18000)
      const fail = () => {
        clearTimeout(timeout)
        reject(Error(tr('无法解码此素材，请用常见的 PNG、JPG、MP4 或 MP3 文件。')))
      }
      const ok = () => {
        clearTimeout(timeout)
        resolve()
      }
      el.onerror = fail
      if (el instanceof HTMLImageElement) el.onload = ok
      else {
        el.preload = 'auto'
        el.muted = true
        el.onloadeddata = ok
      }
      el.src = url
    })
    if (el instanceof HTMLMediaElement) {
      if (!Number.isFinite(el.duration) || el.duration < 0.1 || el.duration > 43200)
        throw Error(tr('媒体时长无法识别，请重新编码后导入。'))
      a.seconds = el.duration
    }
    if (el instanceof HTMLVideoElement || el instanceof HTMLImageElement) {
      const w = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth
      const h = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight
      if (!w || !h) throw Error(tr('所选文件不含画面。'))
      const canvas = document.createElement('canvas')
      const ratio = Math.min(1, 640 / Math.max(w, h))
      canvas.width = Math.max(1, Math.round(w * ratio))
      canvas.height = Math.max(1, Math.round(h * ratio))
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(el, 0, 0, canvas.width, canvas.height)
      a.poster = await new Promise<Blob | undefined>((resolve) =>
        canvas.toBlob((blob) => resolve(blob || undefined), 'image/webp', 0.82)
      )
    }
    return a
  } finally {
    el.onerror = null
    el.removeAttribute('src')
    if (el instanceof HTMLMediaElement) el.load()
    URL.revokeObjectURL(url)
  }
}
