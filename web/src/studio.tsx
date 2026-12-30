import { otherUsage, screenplay, outputName, span } from './series'
import { SectionBar } from './episodes'
import { tr, bi } from './i18n'
import { useState, useRef } from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import {
  FilePenLine,
  AudioLines,
  Grid2X2,
  Rows3,
  Box,
  Download,
  ArrowRight,
  Clapperboard,
  MoveUp,
  MoveDown,
  Plus,
  Trash2,
  Image as Picture,
  Copy as Clone,
  ArrowUpFromLine,
  Scissors,
  Sparkles,
  Play,
  Video,
  FileInput,
  FileText,
  Film,
  ArrowDownToLine,
  FolderOpen,
  Layers,
  Search,
  BookOpen,
} from 'lucide-react'
import { useStudio, Thumb, Modal, Copy, ImportButton } from './ui'
import {
  type Asset,
  type Shot,
  type Project,
  type Task,
  uid,
  shot,
  clip,
  pad,
  inspect,
  markdown,
  splitScript,
  shotText,
  fromShots,
  download,
  clamp,
  time,
} from './model'
import { archive } from './store'
import { productionTask, withTake } from './workflow'
export function WriteView({ p }: { p: Project }) {
  const { dialog, change, open, error, notify } = useStudio()
  const [mode, setMode] = useState<'script' | 'notes' | 'brief'>('script')
  const [read, preview] = useState(false)
  const value = p[mode]
  const split = () => {
    if (!p.script.trim()) return error(tr('先写下剧本，或在分镜页直接添加镜头。'))
    const list = splitScript(p.script)
    const apply = () => {
      change({ shots: [...p.shots, ...list] })
      open(p, 'board')
      notify(tr('已添加 ') + list.length + tr(' 个镜头'))
    }
    if (p.shots.length)
      dialog({
        kind: 'confirm',
        message:
          tr('已有 ') +
          p.shots.length +
          tr(' 个镜头。将新拆出的 ') +
          list.length +
          tr(' 个镜头加到末尾？原有顺序和试剪保持不变。'),
        cta: tr('追加分镜'),
        action: apply,
      })
    else apply()
  }
  const files = async ([file]: File[]) => {
    if (file.size > 3000000) return error(tr('文件超过了 3 MB'))
    const body = await file.text()
    change({ [mode]: value ? value + '\n\n' + body : body })
    preview(false)
    notify(bi('文稿已追加到当前文档。', 'Appended to the current document.'))
  }
  return (
    <div className="writer">
      <section className="panel sheet">
        <header className="editbar">
          <div className="seg">
            {(
              [
                ['script', tr('剧本')],
                ['notes', tr('设定')],
                ['brief', tr('提示词')],
              ] as const
            ).map(([k, label]) => (
              <button key={k} onClick={() => setMode(k)} className={k === mode ? 'on' : ''}>
                {label}
              </button>
            ))}
          </div>
          <span className="grow" />
          <ImportButton single title={tr('追加文稿')} accept=".md,.txt,.markdown" klass="icon" onFiles={files}>
            <FileInput />
          </ImportButton>
          <button
            className="icon"
            title={tr('下载剧本和分镜表')}
            aria-label={tr('下载剧本和分镜表')}
            onClick={() => download(screenplay(p), outputName(p) + '.md')}
          >
            <Download />
          </button>
          <button className="btn ghost small" onClick={() => preview(!read)}>
            {read ? <FilePenLine /> : <BookOpen />}
            {read ? tr('编辑') : tr('预览')}
          </button>
        </header>
        {read ? (
          <article className="prose">
            <Markdown
              remarkPlugins={[gfm]}
              components={{
                img: ({ alt }) => <span>{alt}</span>,
                a: ({ children }) => <span>{children}</span>,
              }}
            >
              {value || tr('还没有内容')}
            </Markdown>
          </article>
        ) : (
          <textarea
            className="draft"
            aria-label={
              mode === 'script' ? tr('剧本正文') : mode === 'brief' ? tr('生成提示词') : tr('人物与场景设定')
            }
            value={value}
            maxLength={mode === 'brief' ? 900000 : 3500000}
            onChange={(e) => change({ [mode]: e.target.value })}
            placeholder={
              mode === 'script'
                ? tr(
                    '第一场 · 外景 · 清晨\n\n海雾刚散，一架橙色的水上飞机贴着海面飞过……\n\n按回车另起一段，稍后可以按段落拆成分镜。'
                  )
                : mode === 'notes'
                  ? tr('人物外貌、性格与动作习惯\n\n地点、道具、色彩、光线以及跨镜头不能改变的细节…')
                  : tr('在这里保存整片的生成提示词。')
            }
          />
        )}
        <footer className="editbar">
          <small>
            {value.replace(/\s+/g, '').length.toLocaleString()} {tr('字')}
          </small>
          <span className="grow" />
          <button
            className="btn outline small"
            onClick={() => dialog({ kind: 'ai', mode: 'text', draft: value })}
          >
            <Sparkles />
            {tr('AI 写作')}
          </button>
          <button className="btn solid small" onClick={split}>
            {tr('按段拆分镜头')}
            <ArrowRight />
          </button>
        </footer>
      </section>
      <aside className="stack">
        <div className="panel side">
          <div className="row">
            <h3 className="grow">{tr('项目素材')}</h3>
            <button className="textbtn" onClick={() => open(p, 'assets')}>
              {tr('管理')}
              <ArrowRight />
            </button>
          </div>
          <div className="side-assets">
            {p.assets
              .filter((a) => a.kind === 'image')
              .slice(0, 6)
              .map((a) => (
                <button key={a.id} title={a.name} onClick={() => dialog({ kind: 'asset', asset: a })}>
                  <Thumb a={a} />
                </button>
              ))}
          </div>
          {!p.assets.some((a) => a.kind === 'image') && (
            <p className="muted">{tr('把角色、造型和场景图放在项目里，写作时随手查看。')}</p>
          )}
          <AddMedia p={p} compact />
        </div>
        <div className="panel side">
          <div className="row">
            <h3 className="grow">{tr('分镜')}</h3>
            <span className="muted">
              {p.shots.length} {tr('镜')}
            </span>
          </div>
          {p.shots.length ? (
            <ol className="outline-list">
              {p.shots.slice(0, 4).map((s, n) => (
                <li key={s.id}>
                  <b>{pad(n + 1)}</b>
                  <span className="truncate">{s.title || s.action || tr('未命名镜头')}</span>
                  <small>{s.seconds}s</small>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">{tr('写好剧本后，按段拆分，再补上机位、声音和画面。')}</p>
          )}
          <button
            className="btn small outline"
            onClick={() => dialog({ kind: 'ai', mode: 'text', plan: true })}
          >
            <Sparkles />
            {bi('AI 分镜', 'AI storyboard')}
          </button>
          <button className="textbtn" onClick={() => open(p, 'board')}>
            {tr('打开分镜表')} <ArrowRight />
          </button>
        </div>
      </aside>
    </div>
  )
}
export function AddMedia({
  p,
  compact = false,
  onDone,
}: {
  p: Project
  compact?: boolean
  onDone?: (list: Asset[]) => void
}) {
  const { change, notify, error, project } = useStudio()
  const [busy, set] = useState(false)
  const live = useRef(project)
  live.current = project
  const upload = async (files: File[]) => {
    if (busy) return
    set(true)
    try {
      const assets: Asset[] = []
      for (const f of files) assets.push(await inspect(f, f.name))
      if (live.current?.id !== p.id) return
      change({ assets: [...assets, ...live.current.assets] })
      onDone?.(assets)
      notify(tr('已导入 ') + assets.length + tr(' 份素材'))
    } catch (e) {
      error(e)
    } finally {
      set(false)
    }
  }
  return (
    <ImportButton klass={'btn ' + (compact ? 'outline small' : 'solid small')} onFiles={upload}>
      <ArrowUpFromLine />
      {busy ? tr('正在读取…') : tr('导入素材')}
    </ImportButton>
  )
}
export function PickAsset({
  choose,
  includeAudio = false,
  imagesOnly = false,
  p,
}: {
  choose: (a: Asset) => void
  includeAudio?: boolean
  imagesOnly?: boolean
  p: Project
}) {
  const { dialog } = useStudio()
  const items = p.assets.filter((a) => (imagesOnly ? a.kind === 'image' : includeAudio || a.kind !== 'audio'))
  const pick = (a: Asset) => {
    dialog(null)
    choose(a)
  }
  return (
    <Modal title={tr('选择项目素材')} style="wide">
      <div className="body scroll">
        <div className="assets-grid">
          {items.map((a) => (
            <button className="asset-card" key={a.id} onClick={() => pick(a)}>
              <div className="media">
                <Thumb a={a} />
              </div>
              <div className="caption">
                <strong className="truncate">{a.name}</strong>
              </div>
            </button>
          ))}
        </div>
        {!items.length && (
          <div className="empty">
            <Picture />
            {tr('请导入图片或视频')}
          </div>
        )}
      </div>
      <footer className="actions">
        <span className="grow" />
        <AddMedia
          p={p}
          onDone={(list) => {
            const a = list.find((a) => includeAudio || a.kind !== 'audio')
            if (a) pick(a)
          }}
        />
      </footer>
    </Modal>
  )
}
function ShotItem({
  s,
  p,
  n,
  update,
  move,
  remove,
  duplicate,
  select,
}: {
  s: Shot
  p: Project
  n: number
  update: (v: Partial<Shot>) => void
  move: (d: number) => void
  remove: () => void
  duplicate: () => void
  select: (i: number) => void
}) {
  const { dialog } = useStudio()
  const a = p.assets.find((a) => a.id === s.asset)
  const ai = (mode: Task) => dialog(productionTask(p, s, mode))
  return (
    <div className="panel shot-item" id={'s' + s.id}>
      <div className="shot-num">
        <span>{pad(n + 1)}</span>
        <button
          aria-label={tr('上移镜头')}
          title={tr('上移镜头')}
          className="icon"
          disabled={!n}
          onClick={() => move(-1)}
        >
          <MoveUp />
        </button>
        <button
          disabled={n === p.shots.length - 1}
          title={tr('下移镜头')}
          aria-label={tr('下移镜头')}
          className="icon"
          onClick={() => move(1)}
        >
          <MoveDown />
        </button>
      </div>
      <div className="shot-image">
        <button
          className="media frame"
          title={tr('选择或更换画面')}
          onClick={() => dialog({ kind: 'pick', choose: (a) => update(withTake(s, a.id)) })}
        >
          {a ? (
            <Thumb a={a} />
          ) : (
            <>
              <Picture />
              <span>{tr('选择画面')}</span>
            </>
          )}
        </button>
        <div className="row">
          {a && (
            <button className="icon" title={tr('预览画面')} onClick={() => dialog({ kind: 'asset', asset: a })}>
              <Play />
            </button>
          )}
          <button className="textbtn" onClick={() => ai('image')}>
            {tr('生图')}
          </button>
          <button className="textbtn" onClick={() => ai('video')}>
            {tr('生视频')}
          </button>
          <span className="grow" />
          <label className="seconds">
            <input
              aria-label={tr('镜头秒数')}
              type="number"
              min=".1"
              step=".1"
              max="60"
              key={s.id}
              defaultValue={s.seconds}
              onBlur={(e) => {
                const v = clamp(Number(e.target.value) || s.seconds, 0.1, 60)
                update({ seconds: v })
                e.target.value = String(v)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
            {tr('秒')}
          </label>
        </div>
      </div>
      <div className="shot-script">
        <div className="row">
          <input
            className="bare"
            maxLength={140}
            aria-label={tr('镜头标题')}
            value={s.title}
            onChange={(e) => update({ title: e.target.value })}
            placeholder={tr('镜头标题')}
          />
          <button className="icon" title={tr('复制镜头')} aria-label={tr('复制镜头')} onClick={duplicate}>
            <Clone />
          </button>
          <button className="icon danger" title={tr('删除镜头')} aria-label={tr('删除镜头')} onClick={remove}>
            <Trash2 />
          </button>
        </div>
        <textarea
          aria-label={tr('画面动作')}
          rows={2}
          placeholder={tr('谁在画面里，做了什么？')}
          value={s.action}
          onChange={(e) => update({ action: e.target.value })}
        />
        <div className="row extras">
          <label>
            <span>{tr('镜头')}</span>
            <input
              aria-label={tr('机位与运镜')}
              placeholder={tr('景别、机位、运镜')}
              value={s.camera}
              onChange={(e) => update({ camera: e.target.value })}
            />
          </label>
          <label>
            <span>{tr('声音')}</span>
            <input
              aria-label={tr('声音')}
              placeholder={tr('对白、音效')}
              value={s.sound}
              onChange={(e) => update({ sound: e.target.value })}
            />
          </label>
        </div>
        <details>
          <summary>{tr('镜头提示词')}</summary>
          <textarea
            aria-label={tr('镜头提示词')}
            rows={4}
            value={s.prompt}
            onChange={(e) => update({ prompt: e.target.value })}
          />
          <Copy value={shotText(s)} />
        </details>
      </div>
      <button
        className="insert-row icon"
        title={tr('在下方插入')}
        aria-label={tr('在下方插入')}
        onClick={() => select(n + 1)}
      >
        <Plus />
      </button>
    </div>
  )
}
export function Board({ p }: { p: Project }) {
  const { open, change, notify, dialog, error, sectionId } = useStudio()
  const [overview, spread] = useState(false)
  const [highlight, focusShot] = useState('')
  function jumpTo(id: string) {
    focusShot(id)
    spread(false)
    requestAnimationFrame(() => {
      const item = document.getElementById('s' + id)
      item?.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
      item?.querySelector<HTMLInputElement>('input.bare')?.focus({ preventScroll: true })
    })
  }
  const section = p.sections?.find((s) => s.id === sectionId && s.mode === 'shots')
  const range = section && span(p, section)
  const focused = range?.valid
  const start = focused ? range.first : 0,
    end = focused ? range.last + 1 : p.shots.length
  const visible = p.shots.slice(start, end)
  const doc = { ...p, shots: visible, name: outputName(p) + (focused ? ' - ' + section?.name : '') }
  function insert(n: number, v = shot()) {
    const rows = p.shots.slice()
    rows.splice(n, 0, v)
    change({
      shots: rows,
      ...(focused && section
        ? {
            sections: p.sections?.map((s) =>
              s.id !== section.id || s.mode !== 'shots'
                ? s
                : { ...s, ...(n === end ? { last: v.id } : {}), ...(n === start ? { first: v.id } : {}) }
            ),
          }
        : {}),
    })
    jumpTo(v.id)
  }
  function edit(n: number, value: Partial<Shot>) {
    change({ shots: p.shots.map((row, i) => (n === i ? { ...row, ...value } : row)) })
  }
  function move(n: number, d: number) {
    const rows = p.shots.slice()
    const [target] = rows.splice(n, 1)
    rows.splice(n + d, 0, target)
    change({ shots: rows })
    requestAnimationFrame(() => document.getElementById('s' + target.id)?.scrollIntoView({ block: 'nearest' }))
  }
  const send = () => {
    const clips = fromShots(doc)
    if (!clips.length) return error(tr('请先给至少一个镜头选一幅画面。'))
    const skipped = visible.length - clips.length
    const message =
      (skipped ? tr('有 ') + skipped + tr(' 个镜头没有画面，将跳过。') : '') +
      (focused
        ? bi('将这组镜头追加到试剪末尾，保留原剪辑。', 'Append this group to the cut and keep existing clips.')
        : p.clips.length
          ? tr('将用分镜表的 ') + clips.length + tr(' 个片段替换当前试剪，保留已选音轨。')
          : tr('按当前顺序加入试剪。'))
    const apply = () => {
      change({ clips: focused ? [...p.clips, ...clips] : clips })
      open(p, 'cut')
      notify(tr('已按分镜顺序添加 ') + clips.length + tr(' 个片段'))
    }
    if (p.clips.length || skipped || focused)
      dialog({ kind: 'confirm', cta: tr('送去试剪'), message, action: apply })
    else apply()
  }
  return (
    <div className="board">
      <header className="row contextual">
        <h2>{tr('分镜表')}</h2>
        <small>
          {visible.length} {tr('镜 ·')}{' '}
          {time(
            visible.reduce((t, s) => t + s.seconds, 0),
            true
          )}
        </small>
        <span className="grow" />
        <button
          className="icon"
          title={tr('导出分镜表与提示词')}
          aria-label={tr('导出分镜表与提示词')}
          onClick={() => download(markdown(doc), doc.name + '.md')}
        >
          <Download />
        </button>
        <button className="btn outline small" onClick={() => insert(end)}>
          <Plus />
          {tr('添加镜头')}
        </button>
        <button className="btn solid small" onClick={send} disabled={!p.shots.length}>
          <Scissors />
          {tr('送去试剪')}
        </button>
      </header>
      {p.shots.length > 0 && (
        <div className="board-controls">
          <SectionBar p={p} view="board" />
          <div className="board-modes" role="group" aria-label={bi('分镜视图', 'Storyboard view')}>
            <button
              aria-pressed={!overview}
              title={bi('逐镜编辑', 'Edit shots')}
              aria-label={bi('逐镜编辑', 'Edit shots')}
              onClick={() => spread(false)}
            >
              <Rows3 />
            </button>
            <button
              aria-pressed={overview}
              title={bi('分镜总览', 'Contact sheet')}
              aria-label={bi('分镜总览', 'Contact sheet')}
              onClick={() => spread(true)}
            >
              <Grid2X2 />
            </button>
          </div>
        </div>
      )}
      {!p.shots.length ? (
        <div className="panel empty tall">
          <Clapperboard />
          <h2>{tr('第一镜，从哪里开始？')}</h2>
          <p>{tr('按剧本段落拆成镜头，或先为一个空镜头选择画面。')}</p>
          <div className="row">
            <button
              className="btn outline"
              onClick={() => {
                if (p.script.trim()) change({ shots: splitScript(p.script) })
                else open(p, 'write')
              }}
            >
              <FileText />
              {p.script.trim() ? tr('按剧本拆分') : tr('先写剧本')}
            </button>
            <button className="btn solid" onClick={() => insert(0)}>
              <Plus />
              {tr('添加第一镜')}
            </button>
          </div>
        </div>
      ) : overview ? (
        <div className="contact-sheet">
          {visible.map((s, i) => {
            const a = p.assets.find((v) => v.id === s.asset)
            return (
              <button
                key={s.id}
                className={'frame-card' + (highlight === s.id ? ' last-selected' : '')}
                onClick={() => jumpTo(s.id)}
              >
                <div className="media">
                  {a ? <Thumb a={a} local /> : <Picture />}
                  <span className="shot-index">{pad(start + i + 1)}</span>
                  <span className="dur">{time(s.seconds, true)}</span>
                </div>
                <div className="frame-legend">
                  <h3 className="truncate">{s.title || bi('未命名镜头', 'Untitled shot')}</h3>
                  <p>{s.action || bi('点击编辑', 'Edit this shot')}</p>
                </div>
              </button>
            )
          })}
          <button className="project-add" onClick={() => insert(end)}>
            <Plus />
            {tr('添加镜头')}
          </button>
        </div>
      ) : (
        <>
          {visible.map((s, i) => {
            const n = start + i
            return (
              <ShotItem
                key={s.id}
                s={s}
                p={p}
                n={n}
                select={(i) => insert(i)}
                move={(d) => move(n, d)}
                duplicate={() => insert(n + 1, { ...s, id: uid() })}
                remove={() =>
                  dialog({
                    kind: 'confirm',
                    message: tr('删除第 ') + pad(n + 1) + tr(' 镜？素材和试剪中的片段仍会保留。'),
                    cta: tr('删除镜头'),
                    risk: true,
                    action: () => change({ shots: p.shots.filter((r) => r.id !== s.id) }),
                  })
                }
                update={(v) => edit(n, v)}
              />
            )
          })}
          <button className="drop" onClick={() => insert(end)}>
            <Plus />
            {tr('添加镜头')}
          </button>
        </>
      )}
    </div>
  )
}
export function Assets({ p }: { p: Project }) {
  const { change, notify, dialog } = useStudio()
  const [filter, set] = useState('all')
  const [q, search] = useState('')
  const rows = p.assets.filter(
    (a) =>
      (filter === 'all' || a.kind === filter) &&
      (a.name + ' ' + a.notes).toLowerCase().includes(q.trim().toLowerCase())
  )
  function remove(a: Asset) {
    const uses = otherUsage(
      p,
      (d) =>
        d.track === a.id ||
        d.clips.some((c) => c.asset === a.id) ||
        d.shots.some((s) => s.asset === a.id || s.takes?.includes(a.id))
    )
    if (uses.length)
      return notify(
        bi('其他分集仍在使用此素材，请先解除关联。', 'Another episode uses this asset. Unlink it first.') +
          ' ' +
          uses.slice(0, 4).join(' · ')
      )
    const used =
      p.clips.some((c) => c.asset === a.id) || p.shots.some((s) => s.asset === a.id) || p.track === a.id
    dialog({
      kind: 'confirm',
      message:
        tr('要从本项目中删除「') +
        a.name +
        tr('」吗？') +
        (used ? tr('它在分镜表和时间线中的引用也会移除。') : ''),
      cta: tr('移除素材'),
      risk: true,
      action: () =>
        change({
          assets: p.assets.filter((x) => x.id !== a.id),
          shots: p.shots.map((x) => ({
            ...x,
            asset: x.asset === a.id ? '' : x.asset,
            takes: x.takes?.filter((id) => id !== a.id),
          })),
          cards: p.cards?.map((c) => (c.asset === a.id ? { ...c, asset: '' } : c)),
          clips: p.clips.filter((x) => x.asset !== a.id),
          track: p.track === a.id ? '' : p.track,
        }),
    })
  }
  function use(a: Asset) {
    if (a.kind === 'audio') change({ track: a.id })
    else change({ clips: [...p.clips, clip(a)] })
    notify(a.kind === 'audio' ? tr('已设为试剪音轨') : tr('已添加到试剪末尾'))
  }
  return (
    <div className="project-assets">
      <header className="row contextual">
        <h2>{tr('项目素材')}</h2>
        <small>
          {p.assets.length} {tr('份')}
        </small>
        <span className="grow" />
        <button className="btn outline small" onClick={() => dialog({ kind: 'ai', mode: 'image' })}>
          <Picture />
          {tr('生图')}
        </button>
        <button className="btn outline small" onClick={() => dialog({ kind: 'ai', mode: 'video' })}>
          <Film />
          {tr('生视频')}
        </button>
        <button className="btn outline small" onClick={() => dialog({ kind: 'ai', mode: 'audio' })}>
          <AudioLines />
          {bi('生音频', 'Audio')}
        </button>
        <button className="btn outline small" onClick={() => dialog({ kind: 'ai', mode: '3d' })}>
          <Box />
          3D
        </button>
        <AddMedia
          p={p}
          onDone={() => {
            set('all')
            search('')
          }}
        />
      </header>
      <div className="row filterbar">
        <div className="seg">
          {[
            ['all', tr('全部')],
            ['image', tr('图片')],
            ['video', tr('视频')],
            ['audio', tr('声音')],
          ].map(([k, label]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => set(k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="search">
          <Search />
          <input
            aria-label={tr('搜索素材')}
            placeholder={tr('搜索名称或设定')}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      {rows.length ? (
        <div className="assets-grid">
          {rows.map((a) => (
            <article key={a.id} className="asset-card">
              <button onClick={() => dialog({ kind: 'asset', asset: a })}>
                <div className="media">
                  <Thumb a={a} />
                </div>
                <div className="caption">
                  <strong className="truncate">{a.name}</strong>
                </div>
              </button>
              <div className="row beneath">
                <button className="textbtn" onClick={() => use(a)}>
                  <Plus />
                  {a.kind === 'audio' ? tr('设为音轨') : tr('加入试剪')}
                </button>
                <span className="grow" />
                {a.kind === 'image' && (
                  <button
                    className="icon"
                    title={tr('图生视频')}
                    aria-label={tr('图生视频')}
                    onClick={() => dialog({ kind: 'ai', mode: 'video', reference: a.id })}
                  >
                    <Video />
                  </button>
                )}
                <button
                  className="icon danger"
                  title={tr('移除素材')}
                  aria-label={tr('移除素材')}
                  onClick={() => remove(a)}
                >
                  <Trash2 />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty tall panel">
          <Layers />
          <h2>{q || filter !== 'all' ? tr('没有找到符合条件的素材') : tr('把角色、场景和声音放在一起')}</h2>
          <p>{tr('支持浏览器可解码的图片、视频和音频。文件只存放在本机。')}</p>
          <AddMedia
            p={p}
            onDone={() => {
              set('all')
              search('')
            }}
          />
        </div>
      )}
    </div>
  )
}
export function Backup({ p }: { p: Project }) {
  const { error, notify } = useStudio()
  function pack() {
    try {
      download(archive(p), p.name + '.cata')
      notify(bi('已准备好整个项目的备份', 'Project backup ready'))
    } catch (e) {
      error(e)
    }
  }
  return (
    <Modal title={tr('导出项目')}>
      <div className="body stack scroll">
        <button className="list-choice" onClick={pack}>
          <FolderOpen />
          <span className="grow">
            {tr('项目备份 · .cata')}
            <small>
              {bi(
                'Cata Create 专用格式，含全部分集、分段、素材与剪辑，可导入继续创作。',
                'Restore every episode, section, asset and cut in Cata Create.'
              )}
            </small>
          </span>
          <ArrowDownToLine />
        </button>
        <button className="list-choice" onClick={() => download(screenplay(p), outputName(p) + '.md')}>
          <FileText />
          <span className="grow">
            {tr('创作稿 · Markdown')}
            <small>
              {bi(
                '本集剧本、设定、分镜和提示词，可在 Codex 编辑。仅包含文字。',
                'Current script, notes, shot list and prompts. Text only, editable in Codex.'
              )}
            </small>
          </span>
          <ArrowDownToLine />
        </button>
        {(p.episodes?.length || 0) > 1 && (
          <button
            className="list-choice"
            onClick={() => download(screenplay(p, true), p.name + ' - ' + bi('全集', 'Series') + '.md')}
          >
            <FileText />
            <span className="grow">
              {bi('全集文稿 · Markdown', 'All episodes · Markdown')}
              <small>
                {bi('按集序合并导出全部创作稿与片段目录', 'All scripts and sections in episode order')}
              </small>
            </span>
            <ArrowDownToLine />
          </button>
        )}
        {p.sample && (
          <a className="list-choice" href="/downloads/The-Letter-Run-Prompts.zip" download>
            <Picture />
            <span className="grow">
              {tr('样片原始提示词与参考图')}
              <small>{tr('五张原画、故事、分镜与 Higgsfield 参数')}</small>
            </span>
            <ArrowDownToLine />
          </a>
        )}
        <p className="muted smalltext">
          {tr(
            '内置样片素材以引用保存，重新打开时从网站读取。导出文件不包含服务连接或密钥。导出视频请前往「试剪」。'
          )}
        </p>
      </div>
    </Modal>
  )
}
