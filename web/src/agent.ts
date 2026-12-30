import { useEffect, useRef, useState } from 'react'
import {
  type Project,
  type ReferenceCard,
  type Patch,
  type Shot,
  type Asset,
  type Clip,
  uid,
  inspect,
  shot,
} from './model'
import { bi } from './i18n'
import { episodeName } from './series'
import type { HFDraft } from './services-api'

type Doc = { field: 'script' | 'notes' | 'brief'; mode: 'replace' | 'append'; text: string }
export type Proposal = {
  id: string
  kind: 'propose_edit' | 'propose_asset' | 'propose_cut' | 'propose_reference' | 'propose_higgsfield'
  higgsfield?: HFDraft
  card?: Omit<ReferenceCard, 'id'>
  shot_ids?: string[]
  project_id: string
  revision: number
  documents?: Doc[]
  shots?: Partial<Shot>[]
  shot_mode?: 'append' | 'replace'
  clips?: Omit<Clip, 'id'>[]
  track?: string
  gain?: number
  filename?: string
  mime?: string
  size?: number
}
type Session = {
  id: string
  client: string
  endpoint: string
  token: string
  revision: number
  review: boolean
  request: string
  stop: AbortController
  seen: string
  updating: boolean
  approving: boolean
}
type About = Pick<Session, 'id' | 'client' | 'review' | 'request'>
type Access = {
  projects: Project[]
  conflict: string[]
  saving: number
  commit: (p: Project, patch: Patch) => Promise<Project>
  prepare: (p: Project, h: HFDraft) => void
  notify: (msg: string) => void
}
type Reply = { revision: number; pending: Proposal | null }
type Network = { endpoint: string; token: string; stop: AbortController }
const stale = () =>
  Error(
    bi(
      '项目已更改，请让 Agent 重新读取并提交。',
      'The project changed. Ask the agent to read it again before submitting.'
    )
  )
const stopped = () =>
  Error(
    bi('配对已失效，请从本机 Agent 重新获取配对码。', 'Pairing expired. Get a new code from your local agent.')
  )
const invalid = () =>
  Error(
    bi(
      '这份修改不适用于当前项目，未写入。',
      'This change is not valid for the selected project. Nothing was written.'
    )
  )
function check(test: unknown): asserts test {
  if (!test) throw invalid()
}
export function address(value: string) {
  const code = value.toUpperCase().replace(/[\s-]/g, '')
  if (!/^[2-7][A-Z2-7]{16}$/.test(code))
    throw Error(bi('请填写 Agent 提供的完整一次性配对码。', 'Enter the full one-time code from your agent.'))
  return { endpoint: 'http://127.0.0.1:464' + code[0], token: code.slice(1) }
}
async function request(s: Network, path: string, payload: object, keepalive = false) {
  const body = JSON.stringify(payload)
  if (new Blob([body]).size > 16 * 1024 ** 2)
    throw Error(
      bi(
        '项目文字和分镜超过 16 MB，请先拆分项目。',
        'Project text and boards exceed 16 MB. Split the project first.'
      )
    )
  let res: Response
  try {
    res = await fetch(s.endpoint + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' },
      body,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      keepalive,
      signal: keepalive ? undefined : AbortSignal.any([s.stop.signal, AbortSignal.timeout(32000)]),
    })
  } catch {
    throw Error(
      bi(
        '未能连接本机 Agent。请在同一台电脑上保持 Agent 开启，并允许此网站访问本地网络。',
        'Could not reach the local agent. Keep it open on this computer and allow local network access for this site.'
      )
    )
  }
  if (res.status === 401) throw stopped()
  if (res.status === 409) throw stale()
  if (!res.ok) throw invalid()
  return res
}
async function post(s: Session, path: string, payload: object): Promise<Reply> {
  const data = await (await request(s, path, payload)).json()
  check(data.connected === true && Number.isInteger(data.revision))
  return data
}
function snapshot(p: Project, review: boolean, task: string) {
  // Select fields explicitly. No blobs, posters, settings, other projects or connection credentials.
  const { id, rev, name, script, notes, brief, track, gain } = p
  const shots = p.shots.map(
    ({ id, title, seconds, camera, action, sound, prompt, asset, cards = [], takes = [] }) => ({
      id,
      title,
      seconds,
      camera,
      action,
      sound,
      prompt,
      asset,
      cards,
      takes,
    })
  )
  const cards = (p.cards || []).map(({ id, name, kind, text, asset }) => ({ id, name, kind, text, asset }))
  const clips = p.clips.map(({ id, asset, start, end, muted }) => ({ id, asset, start, end, muted }))
  const assets = p.assets.map(({ id, name, seconds, kind }) => ({ id, name, seconds, kind }))
  return {
    project: { id, rev, name, script, notes, brief, shots, cards, clips, assets, track, gain },
    review,
    episode: episodeName(p),
    request: task,
  }
}
function validateDraft(p: Project, q: Proposal) {
  const h = q.higgsfield
  check(q.kind === 'propose_higgsfield' && p.id === q.project_id && p.rev === q.revision && h)
  check(
    ['image', 'video', 'audio', '3d'].includes(h.mode) && ['credits', 'unlimited', 'free'].includes(h.channel)
  )
  check(
    typeof h.prompt === 'string' &&
      h.prompt.trim().length > 0 &&
      h.prompt.length <= 5000 &&
      typeof h.model === 'string' &&
      /^[a-zA-Z0-9][\w./-]{0,149}$/.test(h.model)
  )
  check(
    h.max_credits === undefined ||
      (Number.isFinite(h.max_credits) &&
        h.max_credits >= 0 &&
        h.max_credits <= 1e9 &&
        (h.channel === 'credits' || h.max_credits === 0))
  )
  check(!h.shot_id || (['image', 'video'].includes(h.mode) && p.shots.some((s) => s.id === h.shot_id)))
  return h
}
export function buildPatch(p: Project, q: Proposal, media?: Asset): Patch {
  if (p.id !== q.project_id || p.rev !== q.revision) throw stale()
  const visual = (id: string) => p.assets.find((a) => a.id === id && a.kind !== 'audio')
  const out: Patch = {}
  if (q.kind === 'propose_edit') {
    const docs = q.documents || [],
      shots = q.shots || []
    check(
      Array.isArray(docs) &&
        Array.isArray(shots) &&
        (docs.length || shots.length) &&
        docs.length <= 3 &&
        shots.length <= 150
    )
    for (const d of docs) {
      check(
        ['script', 'notes', 'brief'].includes(d.field) &&
          !Object.hasOwn(out, d.field) &&
          typeof d.text === 'string' &&
          d.text.length > 0 &&
          ['replace', 'append'].includes(d.mode)
      )
      const next = d.mode === 'append' ? [p[d.field], d.text].filter(Boolean).join('\n\n') : d.text
      check(next.length <= (d.field === 'brief' ? 900000 : 3500000))
      out[d.field] = next
    }
    if (shots.length) {
      check(q.shot_mode === 'append' || q.shot_mode === 'replace')
      const rows = shots.map((row) => {
        const s = shot()
        for (const key of ['title', 'camera', 'action', 'sound', 'asset', 'prompt'] as const) {
          const str = row[key] ?? ''
          check(typeof str === 'string' && str.length <= 20000)
          s[key] = str
        }
        check(s.title.length <= 140 && !!s.action && (!s.asset || visual(s.asset)))
        check(typeof row.seconds === 'number' && row.seconds >= 0.1 && row.seconds <= 60)
        const refs = row.cards || []
        check(Array.isArray(refs) && refs.length <= 50 && refs.every((id) => p.cards?.some((c) => c.id === id)))
        s.cards = Array.from(new Set(refs))
        s.seconds = row.seconds
        return s
      })
      out.shots = q.shot_mode === 'append' ? p.shots.concat(rows) : rows
      check(out.shots.length < 5000)
    }
  } else if (q.kind === 'propose_reference') {
    const c = q.card,
      ids = q.shot_ids || []
    check(
      c &&
        ['character', 'location', 'object', 'note'].includes(c.kind) &&
        typeof c.name === 'string' &&
        c.name.trim() &&
        c.name.length <= 180 &&
        typeof c.text === 'string' &&
        c.text.length <= 8000
    )
    check(c.asset === '' || p.assets.some((a) => a.kind === 'image' && a.id === c.asset))
    check(
      Array.isArray(ids) &&
        ids.length <= 150 &&
        ids.every((id) => p.shots.some((s) => s.id === id)) &&
        (p.cards?.length || 0) < 4999
    )
    const id = uid()
    out.cards = [...(p.cards || []), { id, name: c.name, kind: c.kind, text: c.text, asset: c.asset }]
    out.shots = p.shots.map((s) => (ids.includes(s.id) ? { ...s, cards: [...(s.cards || []), id] } : s))
  } else if (q.kind === 'propose_cut') {
    check(Array.isArray(q.clips) && q.clips.length >= 1 && q.clips.length <= 300)
    out.clips = q.clips.map(({ asset, start, end, muted }) => {
      const a = visual(asset)
      check(
        a &&
          typeof start === 'number' &&
          typeof end === 'number' &&
          start >= 0 &&
          start + 0.09999 <= end &&
          end <= (a.kind === 'image' ? 60 : a.seconds) + 0.00001
      )
      return { id: uid(), asset, start, end, muted: muted === true }
    })
    check(q.track === '' || p.assets.some((a) => a.id === q.track && a.kind === 'audio'))
    check(typeof q.gain === 'number' && q.gain >= 0 && q.gain <= 1)
    out.track = q.track
    out.gain = q.gain
  } else if (q.kind === 'propose_asset') {
    check(
      media &&
        media.file &&
        media.file.size === q.size &&
        media.file.type === q.mime &&
        media.name === q.filename &&
        p.assets.length < 4999
    )
    out.assets = [media, ...p.assets]
  } else throw invalid()
  return out
}
export type AgentState = ReturnType<typeof useAgent>
export function useAgent(access: Access) {
  const current = useRef<Session | null>(null)
  const latest = useRef(access)
  latest.current = access
  const [about, show] = useState<About | null>(null)
  const [pending, queue] = useState<Proposal | null>(null)
  const [notice, tell] = useState('')
  const [busy, mark] = useState(false)
  const [media, preview] = useState<Asset>()
  const busyRef = useRef(false)
  const claim = () => {
    if (busyRef.current) return false
    busyRef.current = true
    mark(true)
    tell('')
    return true
  }
  const release = () => {
    busyRef.current = false
    mark(false)
  }
  function active(id: string) {
    const p = latest.current.projects.find((v) => v.id === id)
    if (!p || latest.current.conflict.includes(id)) throw stale()
    if (latest.current.saving)
      throw Error(bi('项目保存中，请稍后再试。', 'The project is still saving. Try again shortly.'))
    return p
  }
  function close(s = current.current, msg = '') {
    if (!s || current.current !== s) return
    current.current = null
    s.stop.abort()
    void request(s, '/end', {}, true).catch(() => {})
    queue(null)
    preview(undefined)
    show(null)
    tell(msg)
    if (msg) latest.current.notify(msg)
  }
  function acceptResponse(s: Session, d: Reply) {
    if (current.current !== s || d.revision < s.revision) return
    const next = d.pending
    if (next)
      check(s.review && next.project_id === s.id && next.revision === d.revision && typeof next.id === 'string')
    if (next && next.kind !== 'propose_asset') {
      const p = latest.current.projects.find((x) => x.id === s.id)
      if (p && p.rev === d.revision) {
        if (next.kind === 'propose_higgsfield') validateDraft(p, next)
        else buildPatch(p, next)
      }
    }
    if (s.seen !== (next?.id || '')) {
      preview(undefined)
      queue(next)
      tell('')
      if (next)
        latest.current.notify(
          bi('Agent 提交了一份修改，等待你审核。', 'The agent sent a change for your review.')
        )
    }
    s.revision = d.revision
    s.seen = next?.id || ''
  }
  async function listen(s: Session) {
    try {
      while (s === current.current) {
        const response = await post(s, '/next', { seen: s.seen })
        if (current.current !== s) return
        if (!s.approving && !s.updating) acceptResponse(s, response)
        else await new Promise((ok) => setTimeout(ok, 120))
      }
    } catch (e) {
      if (s === current.current) close(s, (e as Error).message)
    }
  }
  async function pair(code: string, id: string, review: boolean, task: string) {
    if (current.current || !claim()) return
    let s: Session | null = null
    try {
      const prior = active(id)
      const net = { ...address(code), stop: new AbortController() }
      const auth = await (await request(net, '/pair', {})).json()
      check(
        typeof auth.token === 'string' && /^[\w-]{32,100}$/.test(auth.token) && typeof auth.client === 'string'
      )
      s = {
        ...net,
        token: auth.token,
        id,
        review,
        client: auth.client.slice(0, 60),
        request: task.trim(),
        revision: 0,
        seen: '',
        approving: false,
        updating: false,
      }
      current.current = s
      const live = active(id)
      if (live.rev !== prior.rev) throw stale()
      const reply = await post(s, '/sync', snapshot(live, review, s.request))
      if (current.current !== s) return
      acceptResponse(s, reply)
      show({ id, review, client: s.client, request: s.request })
      void listen(s)
    } catch (e) {
      if (s) close(s, (e as Error).message)
      else tell((e as Error).message)
    } finally {
      release()
    }
  }
  async function sync(s: Session, task = s.request) {
    if (s.approving || s.updating || s !== current.current) return
    s.updating = true
    try {
      const p = active(s.id)
      const reply = await post(s, '/sync', snapshot(p, s.review, task))
      if (current.current !== s) return
      if (s.request !== task) {
        s.request = task
        show({ id: s.id, review: s.review, client: s.client, request: task })
        latest.current.notify(
          bi(
            '任务说明已更新，Agent 下次读取项目时可见。',
            'Request updated. Your agent will see it next time it reads the project.'
          )
        )
      }
      acceptResponse(s, reply)
    } catch (e) {
      close(s, (e as Error).message)
    } finally {
      s.updating = false
      if (
        current.current === s &&
        !latest.current.saving &&
        latest.current.projects.find((x) => x.id === s.id)?.rev !== s.revision
      )
        void sync(s)
    }
  }
  async function update(task: string) {
    const s = current.current
    if (!s || !claim()) return
    try {
      if (s.updating) {
        tell(bi('正在更新项目，稍后重试。', 'A sync is in progress. Try again shortly.'))
        return
      }
      await sync(s, task.trim())
    } finally {
      release()
    }
  }
  async function fetchMedia() {
    const s = current.current,
      q = pending
    if (!s || q?.kind !== 'propose_asset' || !claim()) return
    try {
      check(q.size && q.size <= 32 * 1024 ** 2 && q.filename && q.filename.length <= 160 && q.mime)
      const res = await request(s, '/media', { id: q.id })
      check(Number(res.headers.get('Content-Length')) === q.size)
      const file = await res.blob()
      const item = await inspect(file, q.filename)
      if (current.current === s && s.seen === q.id) {
        buildPatch(active(s.id), q, item)
        preview(item)
      }
    } catch (e) {
      tell((e as Error).message)
    } finally {
      release()
    }
  }
  async function answer(apply: boolean) {
    const s = current.current,
      q = pending
    if (!s || !q || !s.review || !claim()) return
    let saved = false
    try {
      if (s.updating || s.seen !== q.id) throw stale()
      s.approving = true
      let body: object = { id: q.id, status: 'declined' }
      if (apply) {
        // Recheck the pending id immediately before writing. IndexedDB checks the revision in the write transaction.
        const row = active(s.id)
        if (q.revision !== row.rev) throw stale()
        const checkNow = await post(s, '/sync', snapshot(row, s.review, s.request))
        if (current.current !== s || checkNow.pending?.id !== q.id) throw stale()
        const latestProject = active(s.id)
        if (q.kind === 'propose_higgsfield') {
          const draft = validateDraft(latestProject, q)
          const reply = await post(s, '/answer', { id: q.id, status: 'prepared', revision: q.revision })
          if (current.current !== s || active(s.id).rev !== q.revision) throw stale()
          acceptResponse(s, reply)
          latest.current.prepare(latestProject, draft)
          tell(bi('已打开生成草稿，未询价或提交。', 'Opened a draft. No quote or generation requested.'))
          return
        }
        const patch = buildPatch(latestProject, q, media)
        const written = await latest.current.commit(latestProject, patch)
        saved = true
        body = { id: q.id, status: 'saved', revision: written.rev, ...snapshot(written, s.review, s.request) }
      }
      const reply = await post(s, '/answer', body)
      acceptResponse(s, reply)
      tell(
        apply
          ? bi('已保存到本机项目。', 'Saved in the local project.')
          : bi('已拒绝，没有修改项目。', 'Declined. The project is unchanged.')
      )
    } catch (e) {
      close(
        s,
        saved
          ? bi(
              '已保存在本机，未能通知 Agent。重新配对后请先核对项目。',
              'Saved locally, but your agent could not be notified. Verify the project after pairing again.'
            )
          : (e as Error).message
      )
    } finally {
      s.approving = false
      release()
    }
  }
  useEffect(() => {
    const s = current.current
    if (!s || !about) return
    const p = access.projects.find((x) => x.id === s.id)
    if (!p || access.conflict.includes(s.id)) {
      close(s, stale().message)
      return
    }
    if (access.saving || s.approving || p.rev === s.revision) return
    const timer = setTimeout(() => void sync(s), 320)
    return () => clearTimeout(timer)
  }, [access.projects, access.saving, access.conflict, about])
  useEffect(() => {
    const exit = () => close()
    window.addEventListener('pagehide', exit)
    return () => {
      window.removeEventListener('pagehide', exit)
      exit()
    }
  }, [])
  return { about, pending, notice, media, busy, pair, update, answer, fetchMedia, disconnect: () => close() }
}
