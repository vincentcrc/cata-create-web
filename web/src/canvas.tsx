import { otherUsage } from './series'
import { useState, useEffect, useRef, useMemo, useCallback, type DragEvent, type ReactNode } from 'react'
import {
  ReactFlow,
  Background,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  type NodeProps,
  type Node,
  type Edge,
  type ReactFlowInstance,
  type Viewport,
  type Connection,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Undo2,
  Redo2,
  Sparkles,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy as Duplicate,
  FileText,
  Frame,
  ImagePlus,
  LayoutGrid,
  Lightbulb,
  MapPin,
  Maximize,
  MonitorPlay,
  PenLine,
  Plus,
  Minus,
  Scissors,
  Terminal,
  Trash2,
  UserRound,
  Video,
  X,
  PanelRight,
  Waypoints,
} from 'lucide-react'
import {
  type Project,
  type ReferenceCard,
  type Shot,
  type CardKind,
  type Asset,
  type PositionMap,
  clip,
  fromShots,
  duration,
  pad,
  shot,
  splitScript,
  time,
  uid,
  clamp,
} from './model'
import { bi, language } from './i18n'
import { cardName, cardKinds, productionTask, card, withTake } from './workflow'
import { Thumb, Copy, useStudio, ImportButton } from './ui'
import { inspect } from './model'
import { archive } from './store'
import { useCanvasHistory } from './canvas-history'
import './canvas.css'
type Key = CardKind | 'script' | 'notes' | 'shot' | 'cut' | 'add'
const icons = {
  character: UserRound,
  location: MapPin,
  object: Box,
  note: Lightbulb,
  script: FileText,
  notes: BookOpen,
  shot: Clapperboard,
  cut: Scissors,
  add: Plus,
}
type Tile = Node<
  { kind: Key; heading: string; title: string; detail: string; asset?: Asset; hint?: string; active: boolean },
  'tile'
>
function TileView({ id, data }: NodeProps<Tile>) {
  const Icon = icons[data.kind]
  const isRef = id.startsWith('r:')
  return (
    <div className={'flow-card flow-' + data.kind + (data.active ? ' current' : '')}>
      {(data.kind === 'shot' || data.kind === 'cut') && (
        <Handle type="target" position={Position.Left} isConnectable={data.kind === 'shot'} />
      )}
      <header>
        <Icon />
        <b>{data.heading}</b>
        <span className="grow" />
        <small>{data.hint}</small>
      </header>
      {data.asset ? (
        <div className="flow-image">
          <Thumb a={data.asset} />
        </div>
      ) : (
        <p>{data.detail}</p>
      )}
      <div className="flow-title truncate">{data.title}</div>
      {data.kind !== 'cut' && data.kind !== 'add' && (
        <Handle
          type="source"
          position={Position.Right}
          isConnectable={isRef}
          title={isRef ? bi('拖至分镜左侧圆点', 'Drag to the dot on a shot') : undefined}
        />
      )}
    </div>
  )
}
const nodeTypes = { tile: TileView }
const readView = (id: string): Viewport | undefined => {
  try {
    const raw = JSON.parse(localStorage.getItem('cata-view:' + id) || 'null')
    if (raw && [raw.x, raw.y, raw.zoom].every(Number.isFinite) && raw.zoom >= 0.14 && raw.zoom <= 1.8)
      return raw
  } catch {}
}
const motion = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 230)
const nm = (s: Shot, n: number) => s.title || s.action.slice(0, 22) || bi('分镜 ', 'Shot ') + pad(n + 1)
const delayFocus = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn))

function graph(p: Project, active: string) {
  const nodes: Tile[] = [],
    edges: Edge[] = []
  const assets = new Map(p.assets.map((a) => [a.id, a]))
  const cards = p.cards || []
  const pos = (key: string, x: number, y: number) => p.positions?.[key] || { x, y }
  const push = (
    id: string,
    kind: Key,
    x: number,
    y: number,
    heading: string,
    title: string,
    detail: string,
    asset?: Asset,
    hint?: string
  ) => {
    nodes.push({
      id,
      type: 'tile',
      position: pos(id, x, y),
      data: { heading, title, detail, asset, kind, hint, active: active === id },
      ariaLabel: heading + ' ' + title,
      draggable: kind !== 'add',
      selectable: false,
    })
  }
  const connect = (from: string, to: string, manual = false) => {
    const hot = from === active || to === active
    const color = hot ? 'var(--accent)' : manual ? 'var(--card-wire)' : 'var(--flow-wire)'
    edges.push({
      id: from + '-' + to,
      source: from,
      target: to,
      type: 'default',
      deletable: false,
      selectable: false,
      style: {
        stroke: color,
        strokeWidth: hot ? 2 : 1.35,
        strokeDasharray: manual ? undefined : '5 5',
        opacity: hot ? 1 : 0.75,
      },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 12, height: 12 },
    })
  }
  push(
    'script',
    'script',
    0,
    45,
    bi('剧本', 'Script'),
    p.name,
    p.script.slice(0, 260) ||
      bi(
        '写一个故事。按段拆分后，每个镜头都能单独编辑。',
        'Write a story. Split paragraphs into editable shots.'
      ),
    undefined,
    bi('正文', 'Story')
  )
  push(
    'notes',
    'notes',
    0,
    293,
    bi('世界观', 'Story world'),
    bi('剧本设定', 'Story notes'),
    p.notes.slice(0, 260) ||
      bi('记录风格和世界观，供整个项目查阅。', 'Keep the style and setting handy across the project.')
  )
  cards.forEach((r, i) =>
    push(
      'r:' + r.id,
      r.kind,
      298,
      i * 234,
      cardName(r.kind),
      r.name || cardName(r.kind),
      r.text || bi('补充描述或选择参考图', 'Add a description or an image'),
      assets.get(r.asset),
      bi('参考', 'Reference')
    )
  )
  if (!cards.length)
    push(
      'add-reference',
      'add',
      298,
      0,
      bi('添加参考', 'Add reference'),
      bi('新建角色卡', 'New character'),
      bi('角色、场景或道具，都能连到多个镜头。', 'Reuse a character, location or prop across shots.')
    )
  if (!p.shots.length)
    push(
      'add-shot',
      'add',
      598,
      45,
      bi('分镜', 'Storyboard'),
      bi('新建镜头', 'New shot'),
      bi('从剧本拆分，或在这里直接开始。', 'Split your script or start with a blank shot.')
    )
  const linkedCuts = new Set(p.clips.map((c) => c.asset))
  const used = new Set(cards.map((c) => c.id))
  p.shots.forEach((s, i) => {
    const id = 's:' + s.id
    push(
      id,
      'shot',
      598,
      i * 234 + 45,
      bi('镜头 ', 'Shot ') + pad(i + 1),
      nm(s, i),
      s.action ||
        s.prompt ||
        bi('描述镜头，关联素材或生成画面。', 'Describe this shot, pick an asset or generate a frame.'),
      assets.get(s.asset),
      s.seconds + 's'
    )
    const links = (s.cards || []).filter((k) => used.has(k))
    if (i === 0 && !links.length) connect('script', id)
    // Emphasize the selected path. A few nearby lines give context without a dense fan of wires.
    if (active === id || active.startsWith('r:')) {
      for (const k of links) if (active === id || active === 'r:' + k) connect('r:' + k, id, true)
    } else if (links.length && i < 4) {
      const k = links.find((key) => cards[i]?.id === key) || links[0]
      connect('r:' + k, id, true)
    }
    if (s.asset && linkedCuts.has(s.asset) && (i < 2 || id === active || active === 'cut')) connect(id, 'cut')
  })
  const cut = p.clips.length
  push(
    'cut',
    'cut',
    902,
    45,
    bi('试剪', 'Rough cut'),
    cut ? cut + bi(' 个片段', ' clips') : bi('创建时间线', 'Build a timeline'),
    bi('为分镜选择画面后，按顺序送到试剪。', 'Choose a frame for each shot and send them to your timeline.'),
    assets.get(p.clips[0]?.asset),
    time(duration(p.clips))
  )
  return { nodes, edges }
}
export function Canvas({ p }: { p: Project }) {
  const { change: save, dialog, notify, open, dark, error } = useStudio()
  const { record: change, canUndo, canRedo, undo, redo } = useCanvasHistory(p, save)
  const [active, setActive] = useState(() => {
    try {
      const last = sessionStorage.getItem('cata-node:' + p.id)
      if (
        last &&
        (['script', 'notes', 'cut'].includes(last) ||
          p.shots.some((s) => last === 's:' + s.id) ||
          p.cards?.some((c) => last === 'r:' + c.id))
      )
        return last
    } catch {}
    return p.shots.length ? 's:' + p.shots[0].id : 'script'
  })
  useEffect(() => {
    try {
      sessionStorage.setItem('cata-node:' + p.id, active)
    } catch {}
  }, [active, p.id])
  const [dragOver, highlight] = useState(false)
  const [side, expand] = useState(() => innerWidth >= 800)
  const [loading, wait] = useState(false)
  const live = useRef(p)
  live.current = p
  const container = useRef<HTMLDivElement>(null)
  const api = useRef<ReactFlowInstance<Tile, Edge> | null>(null)
  const [saved] = useState(() => readView(p.id))
  const cards = p.cards || []
  const index = p.shots.findIndex((s) => 's:' + s.id === active)
  const shotItem = p.shots[index]
  const refItem = cards.find((c) => 'r:' + c.id === active)
  const data = useMemo(() => graph(p, active), [p, active, language()])
  const [nodes, update, onChanges] = useNodesState<Tile>(data.nodes)
  useEffect(() => {
    update((old) => {
      const byId = new Map(old.map((n) => [n.id, n]))
      return data.nodes.map((n) => ({ ...byId.get(n.id), ...n }))
    })
  }, [data, update])
  useEffect(() => {
    if (!data.nodes.some((n) => n.id === active)) setActive('script')
  }, [data, active])
  const frame = useCallback((all = false, animate = true) => {
    const box = container.current
    if (!box || !api.current) return
    if (all) {
      void api.current.fitView({ padding: 0.12, duration: animate ? motion() : 0, maxZoom: 1.12 })
      return
    }
    const w = box.clientWidth,
      h = box.clientHeight
    const target = w < 560 ? 540 : w < 835 ? 824 : 1120
    const zoom = clamp(Math.min((w - 42) / target, (h - 55) / 500), 0.39, 1.04)
    const shift = w < 560 && live.current.shots.length ? 298 * zoom : 0
    void api.current.setViewport(
      { x: Math.max(20, (w - target * zoom) / 2) - shift, y: Math.max(57, (h - 547 * zoom) * 0.36), zoom },
      { duration: animate ? motion() : 0 }
    )
  }, [])
  const focus = (key: string) => {
    setActive(key)
    expand(true)
    delayFocus(() => {
      const a = api.current,
        node = a?.getNode(key)
      if (node && a) {
        const xy = a.flowToScreenPosition(node.position),
          box = container.current?.getBoundingClientRect()
        const z = a.getZoom()
        if (
          box &&
          (xy.x < box.left ||
            xy.y < box.top ||
            xy.x + 223 * z > box.right ||
            xy.y + 212 * z > box.bottom ||
            z < 0.48)
        )
          void a.setCenter(node.position.x + 111, node.position.y + 100, {
            zoom: Math.max(0.77, z),
            duration: motion(),
          })
      }
    })
  }
  const createRef = (kind: CardKind) => {
    const c = card(kind)
    change({ cards: [...cards, c] })
    focus('r:' + c.id)
  }
  const addShot = (src?: Shot) => {
    const row = src ? { ...src, id: uid() } : shot()
    const shots = p.shots.slice()
    shots.splice(src ? index + 1 : shots.length, 0, row)
    change({ shots })
    focus('s:' + row.id)
  }
  const split = () => {
    const list = splitScript(p.script)
    if (!list.length) return error(bi('先写下你的故事。', 'Write a story first.'))
    if (list.length + p.shots.length > 1500)
      return error(bi('镜头太多，请分集处理。', 'Split a long script into smaller episodes.'))
    const apply = () => {
      const rows = list.map((s) => ({
        ...s,
        cards: cards.filter((c) => c.name && (s.title + s.action).includes(c.name)).map((c) => c.id),
      }))
      change({ shots: [...p.shots, ...rows] })
      focus('s:' + rows[0].id)
      notify(bi('已拆分为 ', 'Created ') + rows.length + bi(' 个镜头', ' shots'))
    }
    if (p.shots.length)
      dialog({
        kind: 'confirm',
        message:
          bi('保留已有分镜，在末尾追加 ', 'Keep existing shots and append ') +
          list.length +
          bi(' 个新镜头。', ' new shots.'),
        cta: bi('追加分镜', 'Append shots'),
        action: apply,
      })
    else apply()
  }
  const connect = ({ source, target }: Connection) => {
    const r = cards.find((c) => 'r:' + c.id === source),
      s = p.shots.find((o) => 's:' + o.id === target)
    if (!s || !r) return
    change({
      shots: p.shots.map((o) => (s === o ? { ...o, cards: [...new Set([...(o.cards || []), r.id])] } : o)),
    })
    focus(target)
  }
  const click = (key: string) => {
    if (key === 'add-reference') createRef('character')
    else if (key === 'add-shot') addShot()
    else focus(key)
  }
  const place = (id: string, point: { x: number; y: number }) => {
    const positions: PositionMap = { ...p.positions, [id]: point }
    change({ positions })
  }
  const send = () => {
    const clips = fromShots(p)
    if (!clips.length) return error(bi('请先为镜头选择图片或视频。', 'Choose an image or video for a shot.'))
    const apply = () => {
      change({ clips })
      open(p, 'cut')
    }
    const missing = p.shots.length - clips.length
    if (p.clips.length || missing)
      dialog({
        kind: 'confirm',
        message:
          bi('按分镜顺序剪入 ', 'Use ') +
          clips.length +
          bi(' 个片段，跳过 ', ' clips in order. Skip ') +
          missing +
          bi(
            ' 个缺少画面的镜头。现有试剪将被替换，保留音轨。',
            ' empty shots. This replaces your cut and keeps the soundtrack.'
          ),
        cta: bi('送去试剪', 'Build cut'),
        action: apply,
      })
    else apply()
  }
  const attach = async ([f]: File[], selected = active) => {
    if (!f || loading) return
    wait(true)
    try {
      const a = await inspect(f, f.name)
      if (a.kind === 'audio' || (selected.startsWith('r:') && a.kind !== 'image'))
        throw Error(bi('请选择适用的图片或视频。', 'Choose a compatible image or video.'))
      if (!container.current || live.current.id !== p.id) return
      const l = live.current
      const patch = {
        assets: [a, ...l.assets],
        cards: l.cards?.map((r) => ('r:' + r.id === selected ? { ...r, asset: a.id } : r)),
        shots: l.shots.map((s) => ('s:' + s.id === selected ? { ...s, ...withTake(s, a.id) } : s)),
      }
      archive({ ...l, ...patch })
      change(patch)
      notify(bi('已导入项目', 'Added to project'))
    } catch (e) {
      error(e)
    } finally {
      wait(false)
    }
  }
  const drop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    highlight(false)
    const files = Array.from(e.dataTransfer.files)
    if (!files.length || loading) return
    if (files.length > 12) return error(bi('一次最多拖入 12 个文件。', 'Drop up to 12 files at once.'))
    const goal = (e.target as Element).closest('.react-flow__node')?.getAttribute('data-id')
    if (goal && /^(s|r):/.test(goal) && files.length === 1) {
      focus(goal)
      return attach(files, goal)
    }
    wait(true)
    try {
      const incoming: Asset[] = []
      for (const f of files) {
        const item = await inspect(f, f.name)
        if (item.kind === 'audio')
          throw Error(
            bi(
              '请把音轨导入素材库，画布接收图片和视频。',
              'Import audio in Assets. Drop images and videos on Canvas.'
            )
          )
        incoming.push(item)
      }
      if (!container.current || live.current.id !== p.id) return
      const l = live.current
      const added = incoming.filter((a) => a.kind === 'image').map((a) => card('character', a))
      const scenes = incoming
        .filter((a) => a.kind === 'video')
        .map((a) => ({ ...shot(), title: a.name, seconds: clamp(a.seconds, 0.1, 60), asset: a.id }))
      const patch = {
        assets: [...incoming, ...l.assets],
        cards: [...(l.cards || []), ...added],
        shots: [...l.shots, ...scenes],
      }
      if (Math.max(patch.shots.length, patch.cards.length, patch.assets.length) >= 5000)
        throw Error(bi('请将内容分成多个项目。', 'Split this into smaller projects.'))
      archive({ ...l, ...patch })
      change(patch)
      focus(added.length ? 'r:' + added[0].id : 's:' + scenes[0].id)
      notify(bi('已导入素材。可以在右侧修改卡片类型。', 'Media imported. Edit the card type in the inspector.'))
    } catch (e) {
      error(e)
    } finally {
      wait(false)
    }
  }
  const media = (imageOnly: boolean, choose: (a: Asset) => void) => (
    <div className="flow-two">
      <button
        className="btn small outline"
        onClick={() => dialog({ kind: 'pick', imagesOnly: imageOnly, choose })}
      >
        <Frame />
        {bi('选素材', 'Pick asset')}
      </button>
      <ImportButton
        onFiles={attach}
        single
        accept={'image/jpeg,image/png,image/webp' + (imageOnly ? '' : ',video/mp4,video/webm')}
        klass="btn small outline"
      >
        <ImagePlus />
        {loading ? bi('读取中', 'Reading') : bi('本地导入', 'Upload')}
      </ImportButton>
    </div>
  )
  const fieldID = (patch: object) =>
    Object.keys(patch).length === 1 &&
    ['name', 'text', 'title', 'camera', 'action', 'sound', 'prompt', 'seconds'].includes(Object.keys(patch)[0])
      ? active + ':' + Object.keys(patch)[0]
      : ''
  const updateRef = (patch: Partial<ReferenceCard>) =>
    change({ cards: cards.map((c) => (c.id === refItem?.id ? { ...c, ...patch } : c)) }, fieldID(patch))
  const updateShot = (patch: Partial<Shot>) =>
    change({ shots: p.shots.map((s) => (s.id === shotItem?.id ? { ...s, ...patch } : s)) }, fieldID(patch))
  const removeShot = () =>
    dialog({
      kind: 'confirm',
      risk: true,
      message: bi(
        '从分镜中移除这个镜头？已加入的试剪片段和素材会保留。',
        'Remove this shot? Existing timeline clips and assets will be kept.'
      ),
      cta: bi('删除镜头', 'Delete shot'),
      action: () => {
        const shots = p.shots.filter((s) => s !== shotItem),
          next = shots[index] || shots[index - 1]
        change({ shots })
        focus(next ? 's:' + next.id : 'script')
      },
    })
  const take = p.assets.find((a) => a.id === (refItem || shotItem)?.asset)
  const preview = take ? (
    <button
      className="flow-preview"
      aria-label={bi('预览画面', 'Preview frame')}
      onClick={() => dialog({ kind: 'asset', asset: take })}
    >
      <Thumb a={take} />
    </button>
  ) : null
  const title = refItem
    ? cardName(refItem.kind)
    : shotItem
      ? bi('镜头 ', 'Shot ') + pad(index + 1)
      : active === 'cut'
        ? bi('时间线', 'Timeline')
        : active === 'notes'
          ? bi('世界观', 'Story world')
          : bi('剧本', 'Script')
  const removeRef = (current: ReferenceCard) => {
    const inUse = otherUsage(p, (data) => data.shots.some((s) => s.cards?.includes(current.id)))
    if (inUse.length)
      return error(
        bi('其他分集仍在使用这张卡，请先解除关联。', 'Another episode still uses this card. Unlink it first.') +
          ' ' +
          inUse.slice(0, 4).join(' · ')
      )
    dialog({
      kind: 'confirm',
      message: bi(
        '移除这张卡及它与镜头的连线？原素材会保留。',
        'Remove this card and its shot links? Original assets stay in the project.'
      ),
      cta: bi('移除参考卡', 'Remove card'),
      action: () => {
        change({
          cards: cards.filter((c) => c !== current),
          shots: p.shots.map((s) => ({ ...s, cards: s.cards?.filter((id) => id !== current.id) })),
        })
        focus('script')
      },
    })
  }
  const connectRows = (
    rows: { id: string; label: string; selected: boolean; asset?: Asset }[],
    toggle: (id: string) => void
  ) => (
    <div className="ref-chips">
      {rows.map((r) => (
        <button
          key={r.id}
          aria-pressed={r.selected}
          className={r.selected ? 'chosen' : ''}
          onClick={() => toggle(r.id)}
          title={r.label}
        >
          {r.asset && <Thumb a={r.asset} local />}
          <span className="truncate">{r.label}</span>
          {r.selected && <Check />}
        </button>
      ))}
    </div>
  )
  const toggle = (list: string[] = [], id: string) =>
    list.includes(id) ? list.filter((i) => i !== id) : [...list, id]
  const parts = (content: ReactNode) => (
    <div className="flow-fields stack" key={active}>
      {content}
    </div>
  )
  const inspector = refItem
    ? parts(
        <>
          {preview}
          {media(true, (a) => updateRef({ asset: a.id }))}
          <label>
            {bi('卡片类型', 'Type')}
            <select value={refItem.kind} onChange={(e) => updateRef({ kind: e.target.value as CardKind })}>
              {cardKinds.map((k) => (
                <option key={k} value={k}>
                  {cardName(k)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {bi('名称', 'Name')}
            <input
              maxLength={180}
              value={refItem.name}
              placeholder={cardName(refItem.kind)}
              onChange={(e) => updateRef({ name: e.target.value })}
            />
          </label>
          <label>
            {bi('参考描述', 'Reference notes')}
            <textarea
              rows={4}
              placeholder={bi(
                '例如，飞行员，黄色围巾，右手戴旧皮手套',
                'For example, a pilot with a yellow scarf and a worn leather glove'
              )}
              value={refItem.text}
              onChange={(e) => updateRef({ text: e.target.value })}
            />
          </label>
          <button
            className="btn outline small"
            onClick={() =>
              dialog({
                kind: 'ai',
                mode: 'image',
                draft: [refItem.name, refItem.text].join('\n').trim(),
                reference: refItem.asset,
                card: refItem.id,
              })
            }
          >
            <ImagePlus />
            {bi('生成参考图', 'Generate reference')}
          </button>
          {!!p.shots.length && (
            <>
              <div className="row">
                <b>{bi('关联镜头', 'Linked shots')}</b>
                <span className="grow" />
                <button
                  className="textbtn"
                  onClick={() => {
                    const all = p.shots.every((s) => s.cards?.includes(refItem.id))
                    change({
                      shots: p.shots.map((s) => ({
                        ...s,
                        cards: all
                          ? s.cards?.filter((id) => id !== refItem.id)
                          : [...new Set([...(s.cards || []), refItem.id])],
                      })),
                    })
                  }}
                >
                  {p.shots.every((s) => s.cards?.includes(refItem.id))
                    ? bi('取消全选', 'Clear all')
                    : bi('全部关联', 'Link all')}
                </button>
              </div>
              {connectRows(
                p.shots.map((s, i) => ({
                  id: s.id,
                  selected: !!s.cards?.includes(refItem.id),
                  label: pad(i + 1) + ' · ' + nm(s, i),
                })),
                (id) =>
                  change({
                    shots: p.shots.map((s) => (s.id === id ? { ...s, cards: toggle(s.cards, refItem.id) } : s)),
                  })
              )}
            </>
          )}
          <button className="textbtn danger" onClick={() => removeRef(refItem)}>
            <Trash2 />
            {bi('移除参考卡', 'Remove card')}
          </button>
        </>
      )
    : shotItem
      ? parts(
          <>
            {preview}
            {media(false, (a) => updateShot(withTake(shotItem, a.id)))}
            {!!shotItem.takes && shotItem.takes.length > 1 && (
              <>
                <b>{bi('镜头版本', 'Takes')}</b>
                <div className="flow-takes">
                  {shotItem.takes.map((id) => {
                    const a = p.assets.find((x) => x.id === id)
                    return (
                      a && (
                        <button
                          key={id}
                          aria-label={a.name}
                          aria-pressed={a === take}
                          className={a === take ? 'chosen' : ''}
                          onClick={() => updateShot({ asset: id })}
                        >
                          <Thumb a={a} local />
                        </button>
                      )
                    )
                  })}
                </div>
              </>
            )}
            <div className="flow-title-row">
              <label>
                {bi('镜头标题', 'Shot title')}
                <input value={shotItem.title} onChange={(e) => updateShot({ title: e.target.value })} />
              </label>
              <label>
                {bi('秒', 'Sec')}
                <input
                  type="number"
                  step=".1"
                  min=".1"
                  max="60"
                  value={shotItem.seconds}
                  onChange={(e) => updateShot({ seconds: clamp(e.target.valueAsNumber, 0.1, 60) })}
                />
              </label>
            </div>
            <label>
              {bi('画面动作', 'Action')}
              <textarea
                rows={3}
                value={shotItem.action}
                onChange={(e) => updateShot({ action: e.target.value })}
              />
            </label>
            <label>
              {bi('机位与运镜', 'Camera')}
              <input value={shotItem.camera} onChange={(e) => updateShot({ camera: e.target.value })} />
            </label>
            <details>
              <summary>{bi('声音与提示词', 'Sound and prompt')}</summary>
              <label>
                {bi('声音', 'Sound')}
                <input value={shotItem.sound} onChange={(e) => updateShot({ sound: e.target.value })} />
              </label>
              <label>
                {bi('提示词', 'Prompt')}
                <textarea
                  rows={4}
                  value={shotItem.prompt}
                  onChange={(e) => updateShot({ prompt: e.target.value })}
                />
              </label>
              <Copy
                value={productionTask(p, shotItem, 'image').draft}
                label={bi('复制完整提示词', 'Copy full prompt')}
              />
            </details>
            <div className="row">
              <b>{bi('关联参考', 'References')}</b>
              <span className="grow" />
              <button className="textbtn" onClick={() => createRef('character')}>
                <Plus />
                {bi('角色卡', 'Character')}
              </button>
            </div>
            {cards.length ? (
              connectRows(
                cards.map((c) => ({
                  id: c.id,
                  selected: !!shotItem.cards?.includes(c.id),
                  asset: p.assets.find((a) => a.id === c.asset),
                  label: c.name || cardName(c.kind),
                })),
                (id) => updateShot({ cards: toggle(shotItem.cards, id) })
              )
            ) : (
              <p className="muted">
                {bi(
                  '连接角色或场景，生成时会带入其描述和支持的参考图。',
                  'Link a character or location to include its description and supported images.'
                )}
              </p>
            )}
            <div className="flow-two">
              <button
                className="btn outline small"
                onClick={() => dialog(productionTask(p, shotItem, 'image'))}
              >
                <ImagePlus />
                {bi('生成图片', 'Image')}
              </button>
              <button className="btn solid small" onClick={() => dialog(productionTask(p, shotItem, 'video'))}>
                <Video />
                {bi('生成视频', 'Video')}
              </button>
            </div>
            <div className="flow-two">
              <button className="btn ghost small" onClick={() => addShot(shotItem)}>
                <Duplicate />
                {bi('复制镜头', 'Duplicate')}
              </button>
              <button
                className="btn ghost small"
                disabled={!take}
                onClick={() => {
                  if (take) {
                    change({ clips: [...p.clips, clip(take, shotItem.seconds)] })
                    notify(bi('已追加到试剪', 'Appended to cut'))
                  }
                }}
              >
                <Plus />
                {bi('加入试剪', 'Add to cut')}
              </button>
            </div>
            <button className="textbtn danger" onClick={removeShot}>
              <Trash2 />
              {bi('删除镜头', 'Delete shot')}
            </button>
          </>
        )
      : active === 'cut'
        ? parts(
            <>
              <h3>
                {p.clips.length}
                {bi(' 个片段', ' clips')} · {time(duration(p.clips), true)}
              </h3>
              <button className="btn solid" onClick={() => open(p, 'cut')}>
                <MonitorPlay />
                {bi('打开试剪', 'Edit timeline')}
              </button>
              <button className="btn outline" onClick={send} disabled={!p.shots.length}>
                {bi('从分镜生成时间线', 'Build from shots')}
              </button>
              <div className="flow-takes">
                {p.clips.map((c) => {
                  const a = p.assets.find((x) => x.id === c.asset)
                  return (
                    a && (
                      <button
                        key={c.id}
                        aria-label={a.name}
                        onClick={() => dialog({ kind: 'asset', asset: a })}
                      >
                        <Thumb a={a} local />
                      </button>
                    )
                  )
                })}
              </div>
            </>
          )
        : active === 'notes'
          ? parts(
              <>
                <label>
                  {bi('设定', 'Notes')}
                  <textarea
                    rows={10}
                    value={p.notes}
                    onChange={(e) => change({ notes: e.target.value }, 'notes')}
                  />
                </label>
                <label>
                  {bi('创作提示词', 'Creative brief')}
                  <textarea
                    rows={7}
                    value={p.brief}
                    onChange={(e) => change({ brief: e.target.value }, 'brief')}
                  />
                </label>
              </>
            )
          : parts(
              <>
                <label>
                  {bi('剧本正文', 'Script')}
                  <textarea
                    rows={10}
                    value={p.script}
                    onChange={(e) => change({ script: e.target.value }, 'script')}
                    placeholder={bi('写下故事，换行拆分镜头…', 'Write a story. Start each shot on a new line…')}
                  />
                </label>
                <button className="btn solid" disabled={!p.script.trim()} onClick={split}>
                  <Clapperboard />
                  {bi('按段拆分镜头', 'Split into shots')}
                </button>
                <button
                  className="btn outline"
                  onClick={() => dialog({ kind: 'ai', mode: 'text', plan: true })}
                >
                  <Sparkles />
                  {bi('用 AI 规划分镜', 'Plan shots with AI')}
                </button>
                <button
                  className="btn outline"
                  onClick={() => dialog({ kind: 'ai', mode: 'text', draft: p.script })}
                >
                  <PenLine />
                  {bi('AI 写作', 'AI writing')}
                </button>
                <button className="textbtn" onClick={() => open(p, 'write')}>
                  {bi('进入剧本编辑器', 'Open script editor')}
                  <ArrowRight />
                </button>
                <div className="flow-note">
                  <Waypoints />
                  <p>
                    {bi(
                      '从参考卡右侧圆点拖到镜头，或选中镜头勾选参考卡。只有确认后才会调用模型。',
                      'Drag from a reference dot to a shot, or pick references in the shot panel. Models run only after you confirm.'
                    )}
                  </p>
                </div>
              </>
            )
  return (
    <div className="canvas-app">
      <div className="flow-tools">
        <div className="rail">
          {cardKinds.map((k) => {
            const Icon = icons[k]
            return (
              <button key={k} onClick={() => createRef(k)} aria-label={bi('添加', 'Add ') + cardName(k)}>
                <Icon />
                {cardName(k)}
              </button>
            )
          })}
          <i />
          <button onClick={() => addShot()}>
            <Plus />
            {bi('镜头', 'Shot')}
          </button>
        </div>
        <span className="grow" />
        <button
          className="btn outline small plan-open"
          aria-label={bi('AI 分镜', 'AI storyboard')}
          title={bi('AI 分镜', 'AI storyboard')}
          onClick={() => dialog({ kind: 'ai', mode: 'text', plan: true })}
        >
          <Sparkles />
          <span>{bi('AI 分镜', 'AI storyboard')}</span>
        </button>
        <button
          className="btn outline small"
          aria-label={bi('连接本机 Agent', 'Connect local agent')}
          title={bi('连接本机 Agent', 'Connect local agent')}
          onClick={() => dialog({ kind: 'agent' })}
        >
          <Terminal />
          <span>Agent</span>
        </button>
        <button className="btn solid small" disabled={!p.shots.length} onClick={send}>
          <Scissors />
          {bi('送去试剪', 'Build cut')}
        </button>
      </div>
      <div className="flow-split">
        <div
          className="flow-surface"
          ref={container}
          onDrop={drop}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
              highlight(true)
            }
          }}
          onDragLeave={(e) => {
            if (!(e.relatedTarget instanceof window.Node) || !e.currentTarget.contains(e.relatedTarget))
              highlight(false)
          }}
        >
          {dragOver && (
            <div className="drop-on-flow">
              <strong>
                {bi(
                  '拖到镜头可更换画面，拖到空白处可创建参考卡或视频镜头。',
                  'Drop onto a shot to change its take, or onto open space to add references or video shots.'
                )}
              </strong>
            </div>
          )}
          <ReactFlow<Tile, Edge>
            nodes={nodes}
            edges={data.edges}
            nodeTypes={nodeTypes}
            onNodesChange={onChanges}
            onConnect={connect}
            isValidConnection={(c) => !!c.source?.startsWith('r:') && !!c.target?.startsWith('s:')}
            onNodeClick={(_, n) => click(n.id)}
            onNodeDragStop={(_, n) => place(n.id, n.position)}
            onMoveEnd={(_, v) => {
              try {
                localStorage.setItem('cata-view:' + p.id, JSON.stringify(v))
              } catch {}
            }}
            defaultViewport={saved}
            onInit={(a) => {
              api.current = a
              if (!saved) delayFocus(() => frame(false, false))
            }}
            colorMode={dark ? 'dark' : 'light'}
            panOnScroll
            zoomOnScroll={false}
            zoomOnPinch
            minZoom={0.14}
            maxZoom={1.8}
            deleteKeyCode={null}
            multiSelectionKeyCode={null}
            selectionKeyCode={null}
            nodeDragThreshold={4}
            edgesFocusable={false}
            onlyRenderVisibleElements={nodes.length > 48}
            elevateEdgesOnSelect={false}
            nodesFocusable={false}
            onPaneClick={() => {
              if (innerWidth < 800) expand(false)
            }}
          >
            <Background color="var(--flow-point)" gap={21} size={1.2} />
          </ReactFlow>
          <div className="flow-controls">
            <button
              disabled={!canUndo}
              title={bi('撤销', 'Undo') + ' · ⌘/Ctrl Z'}
              aria-label={bi('撤销', 'Undo')}
              onClick={undo}
            >
              <Undo2 />
            </button>
            <button
              disabled={!canRedo}
              title={bi('重做', 'Redo') + ' · ⌘/Ctrl ⇧ Z'}
              aria-label={bi('重做', 'Redo')}
              onClick={redo}
            >
              <Redo2 />
            </button>
            <i />
            <button
              title={bi('缩小', 'Zoom out')}
              aria-label={bi('缩小', 'Zoom out')}
              onClick={() => api.current?.zoomOut({ duration: motion() })}
            >
              <Minus />
            </button>
            <button
              title={bi('放大', 'Zoom in')}
              aria-label={bi('放大', 'Zoom in')}
              onClick={() => api.current?.zoomIn({ duration: motion() })}
            >
              <Plus />
            </button>
            <button
              title={bi('显示全部', 'Fit all')}
              aria-label={bi('显示全部', 'Fit all')}
              onClick={() => frame(true)}
            >
              <Maximize />
            </button>
            <button
              title={bi('自动排列', 'Auto arrange')}
              aria-label={bi('自动排列', 'Auto arrange')}
              onClick={() => {
                change({ positions: {} })
                delayFocus(() => frame())
              }}
            >
              <LayoutGrid />
            </button>
          </div>
          <div className="flow-index">
            <select
              aria-label={bi('定位节点', 'Find node')}
              value={active}
              onChange={(e) => click(e.target.value)}
            >
              {data.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.data.heading} · {n.data.title.slice(0, 40)}
                </option>
              ))}
            </select>
            {!side && (
              <button className="icon" aria-label={bi('编辑节点', 'Edit node')} onClick={() => expand(true)}>
                <PanelRight />
              </button>
            )}
          </div>
        </div>
        {side && (
          <aside className="flow-editor">
            <header>
              <b className="truncate">{title}</b>
              <span className="grow" />
              {shotItem && (
                <>
                  <button
                    disabled={!index}
                    className="icon"
                    aria-label={bi('上一镜头', 'Previous shot')}
                    onClick={() => focus('s:' + p.shots[index - 1].id)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    disabled={index === p.shots.length - 1}
                    className="icon"
                    aria-label={bi('下一镜头', 'Next shot')}
                    onClick={() => focus('s:' + p.shots[index + 1].id)}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
              <button className="icon" aria-label={bi('收起面板', 'Close panel')} onClick={() => expand(false)}>
                <X />
              </button>
            </header>
            {inspector}
          </aside>
        )}
      </div>
    </div>
  )
}
