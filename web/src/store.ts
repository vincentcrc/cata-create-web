import { tr } from './i18n'
import {
  demoCards,
  type Project,
  type EpisodeData,
  type Section,
  type Episode,
  type Asset,
  type Clip,
  type Shot,
  fresh,
  uid,
  inspect,
  sampleFile,
  clamp,
} from './model'
const DB = 'cata-create-web'
let database: Promise<IDBDatabase> | undefined
function open() {
  if (!database)
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(DB, 1)
      r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' })
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(Error(tr('当前浏览器禁止了本地存储。请允许后再试。')))
    })
  return database
}
export async function list() {
  const db = await open()
  return new Promise<Project[]>((resolve, reject) => {
    const req = db.transaction('projects').objectStore('projects').getAll()
    req.onsuccess = () => {
      const rows = req.result as Project[]
      rows.forEach(demoCards)
      resolve(rows.sort((a, b) => b.updated - a.updated))
    }
    req.onerror = () => reject(req.error)
  })
}
// Both the revision check and the write happen inside the same IDB transaction.
// A stale tab cannot silently replace another tab's work.
export async function persist(p: Project, remove = false) {
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('projects', 'readwrite')
    const box = tx.objectStore('projects')
    const find = box.get(p.id)
    let conflict = false
    find.onsuccess = () => {
      if ((find.result?.rev ?? 0) !== (remove ? p.rev : p.rev - 1)) {
        conflict = true
        tx.abort()
        return
      }
      if (remove) box.delete(p.id)
      else box.put(p)
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () =>
      reject(
        Error(
          conflict
            ? tr('另一个页面已修改这个项目。请保存为副本，避免覆盖。')
            : tr('没有成功保存。请检查浏览器可用空间并先导出备份。')
        )
      )
  })
}
// A compact binary container avoids parsing zip files or expanding arbitrary user data.
// User assets follow the bounded JSON header as raw blobs. No transport state is serialized.
const MAGIC = 'CATAWEB1'
const maxMeta = 12 * 1024 * 1024
const maxTotal = 2 * 1024 ** 3
export function archive(p: Project) {
  const blobs: Blob[] = []
  const assets = p.assets.map((a) => {
    if (a.file) blobs.push(a.file)
    return {
      id: a.id,
      name: a.name,
      kind: a.kind,
      seconds: a.seconds,
      prompt: a.prompt,
      notes: a.notes,
      demo: a.demo,
      size: a.file?.size,
      type: a.file?.type,
    }
  })
  const text = JSON.stringify({
    name: p.name,
    group: p.group,
    episodes: p.episodes,
    sections: p.sections,
    cards: p.cards,
    positions: p.positions,
    script: p.script,
    notes: p.notes,
    brief: p.brief,
    assets,
    shots: p.shots,
    clips: p.clips,
    track: p.track,
    gain: p.gain,
  })
  const header = new TextEncoder().encode(text)
  if (header.length > maxMeta) throw Error(tr('文字过多，请分成多个项目。'))
  const length = new ArrayBuffer(4)
  new DataView(length).setUint32(0, header.length, true)
  const file = new Blob([MAGIC, length, header, ...blobs], { type: 'application/octet-stream' })
  if (file.size > maxTotal) throw Error(tr('单个备份上限为 2 GB，请先拆分项目。'))
  return file
}
function verify(ok: unknown): asserts ok {
  if (!ok) throw Error(tr('备份格式有误或内容不完整，请使用 Cata Create 网页版导出的 .cata 文件。'))
}
const str = (s: unknown, n = 1024 * 1024) => {
  verify(typeof s === 'string' && s.length <= n)
  return s
}
const num = (n: unknown) => {
  verify(typeof n === 'number' && Number.isFinite(n))
  return n
}
export async function unpack(file: Blob) {
  verify(file.size > 12 && file.size <= maxTotal && (await file.slice(0, 8).text()) === MAGIC)
  const length = new DataView(await file.slice(8, 12).arrayBuffer()).getUint32(0, true)
  verify(length > 0 && length <= maxMeta && length + 12 <= file.size)
  const body = JSON.parse(await file.slice(12, 12 + length).text())
  verify(
    body &&
      Array.isArray(body.assets) &&
      body.assets.length < 5000 &&
      Array.isArray(body.shots) &&
      body.shots.length < 5000 &&
      Array.isArray(body.clips) &&
      body.clips.length < 5000
  )
  let offset = 12 + length
  const p = fresh(str(body.name, 180))
  p.notes = str(body.notes, 4 * 1024 * 1024)
  const ids = new Map<string, Asset>()
  for (const row of body.assets) {
    const id = str(row.id, 128)
    verify(id && !ids.has(id))
    let a: Asset
    if (row.demo !== undefined) {
      const demo = str(row.demo, 64)
      verify(sampleFile(demo))
      const kind = demo.endsWith('.png') ? 'image' : demo.endsWith('.mp4') ? 'video' : 'audio'
      const seconds = num(row.seconds)
      verify(seconds >= 0 && seconds <= 60)
      a = { id: uid(), name: str(row.name, 160), demo, kind, seconds, prompt: '', notes: '' }
    } else {
      const size = num(row.size)
      verify(size > 0 && Number.isSafeInteger(size) && offset + size <= file.size)
      a = await inspect(file.slice(offset, offset + size, str(row.type, 90)), str(row.name, 160))
      offset += size
    }
    a.prompt = str(row.prompt)
    a.notes = str(row.notes)
    p.assets.push(a)
    ids.set(id, a)
  }
  verify(offset === file.size)
  if (body.group !== undefined) p.group = str(body.group, 60)
  const cardIds = new Map<string, string>()
  const nodes = new Map([
    ['script', 'script'],
    ['notes', 'notes'],
    ['cut', 'cut'],
  ])
  if (body.cards !== undefined) {
    verify(Array.isArray(body.cards) && body.cards.length < 5000)
    p.cards = body.cards.map((c: import('./model').ReferenceCard) => {
      const old = str(c.id, 140),
        id = uid()
      verify(!cardIds.has(old) && ['character', 'location', 'object', 'note'].includes(c.kind))
      verify(!c.asset || ids.get(c.asset)?.kind === 'image')
      cardIds.set(old, id)
      nodes.set('r:' + old, 'r:' + id)
      return { id, name: str(c.name, 200), text: str(c.text), asset: ids.get(c.asset)?.id || '', kind: c.kind }
    })
  }
  function timeline(body: EpisodeData): EpisodeData {
    verify(
      body &&
        Array.isArray(body.shots) &&
        Array.isArray(body.clips) &&
        body.shots.length < 5000 &&
        body.clips.length < 5000
    )
    const nodes = new Map(shared)
    const row: EpisodeData = {
      script: str(body.script, 4 * 1024 * 1024),
      brief: str(body.brief),
      shots: [],
      clips: [],
      track: '',
      gain: 1,
    }
    row.shots = body.shots.map((s: Shot) => {
      verify(!s.asset || (ids.has(s.asset) && ids.get(s.asset)?.kind !== 'audio'))
      const id = uid()
      if (s.id) {
        verify(!nodes.has('s:' + str(s.id, 140)))
        nodes.set('s:' + s.id, 's:' + id)
      }
      const remap = (raw: unknown, get: (key: string) => string | undefined) => {
        if (raw === undefined) return []
        verify(Array.isArray(raw) && raw.length < 5000)
        return [
          ...new Set(
            raw.map((key) => {
              const to = get(str(key, 140))
              verify(to)
              return to
            })
          ),
        ]
      }
      return {
        id,
        cards: remap(s.cards, (k) => cardIds.get(k)),
        takes: remap(s.takes, (k) => (ids.get(k)?.kind !== 'audio' ? ids.get(k)?.id : undefined)),
        title: str(s.title),
        seconds: clamp(num(s.seconds), 0.1, 60),
        camera: str(s.camera),
        action: str(s.action),
        sound: str(s.sound),
        prompt: str(s.prompt),
        asset: ids.get(s.asset)?.id || '',
      }
    })
    if (body.positions) {
      verify(typeof body.positions === 'object' && !Array.isArray(body.positions))
      row.positions = {}
      for (const [old, key] of nodes) {
        const point = body.positions[old]
        if (point)
          row.positions[key] = {
            x: clamp(num(point.x), -2000000, 2000000),
            y: clamp(num(point.y), -2000000, 2000000),
          }
      }
    }
    row.clips = body.clips.map((c: Clip) => {
      const a = ids.get(c.asset)
      verify(a && a.kind !== 'audio')
      const start = num(c.start),
        end = num(c.end)
      verify(start >= 0 && end - start >= 0.09 && end <= (a.kind === 'image' ? 60 : a.seconds) + 0.05)
      return { id: uid(), asset: a.id, start, end, muted: c.muted === true }
    })
    const sound = ids.get(body.track)
    verify(!body.track || sound?.kind === 'audio')
    row.track = sound?.id || ''
    row.gain = clamp(num(body.gain), 0, 1)

    if (body.sections !== undefined) {
      verify(Array.isArray(body.sections) && body.sections.length <= 2000)
      row.sections = body.sections.map((s: Section): Section => {
        const id = uid(),
          name = str(s.name, 120)
        if (s.mode === 'time') {
          const start = num(s.start),
            end = num(s.end)
          verify(start >= 0 && end > start && end <= 1e9)
          return { id, name, mode: 'time', start, end }
        }
        verify(s.mode === 'shots')
        const remap = (v: string) => (nodes.get('s:' + str(v, 140)) || '').slice(2)
        return { id, name, mode: 'shots', first: remap(s.first), last: remap(s.last) }
      })
    }
    return row
  }
  const shared = nodes
  Object.assign(p, timeline(body))
  if (body.episodes !== undefined) {
    verify(Array.isArray(body.episodes) && body.episodes.length > 0 && body.episodes.length <= 500)
    verify(body.episodes.filter((v: Episode) => v.data === undefined).length === 1)
    p.episodes = body.episodes.map((ep: Episode) => ({
      id: uid(),
      name: str(ep.name, 120),
      ...(ep.data === undefined ? {} : { data: timeline(ep.data) }),
    }))
  }
  return p
}
