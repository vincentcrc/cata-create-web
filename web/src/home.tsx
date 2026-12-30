import { tr } from './i18n'
import { useEffect, useState } from 'react'
import {
  Plus,
  ArrowUpRight,
  ArrowRight,
  ArrowDownToLine,
  Search,
  ArrowUpFromLine,
  MoreHorizontal,
  Trash2,
  Copy,
  Star,
  Archive,
  ArchiveRestore,
  Layers3,
  Workflow,
  Image as ImageIcon,
  PanelsTopLeft,
  PenLine,
  ChevronRight,
  Monitor,
  SlidersHorizontal,
  FolderOpen,
  Video,
  FileText,
  Pencil,
  X,
  Scissors,
  Layers,
} from 'lucide-react'
import {
  type Asset,
  type Project,
  type Tab,
  fresh,
  inspect,
  sample,
  time,
  duration,
  uid,
  download,
  splitScript,
} from './model'
import { Modal, useStudio, Thumb, ImportButton, types, type Start } from './ui'
import { archive } from './store'
import { bi, language, english } from './i18n'
import { Launch, OriginalFilm } from './launch'
import { nextEpisode, stage, resumeTab } from './workflow'
export const tabs = (): [Tab, string, typeof FileText][] => [
  ['canvas', bi('画布', 'Canvas'), Workflow],
  ['write', tr('剧本'), FileText],
  ['board', tr('分镜'), PanelsTopLeft],
  ['assets', tr('素材'), Layers],
  ['cut', tr('试剪'), Scissors],
]
const tools = (): [Start, string, string, typeof FileText][] => [
  ['write', tr('剧本创作'), tr('写故事与人物设定'), PenLine],
  ['board', tr('分镜设计'), tr('拆解镜头与运镜'), PanelsTopLeft],
  ['image', tr('生成图片'), tr('绘制角色和场景'), ImageIcon],
  ['video', tr('生成视频'), tr('让分镜动起来'), Video],
  ['cut', tr('视频试剪'), tr('排列镜头与配音'), Scissors],
]
export const startName = (s: Start) => tools().find((t) => t[0] === s)?.[1]
function ProjectMenu({ p }: { p: Project }) {
  const { dialog, remove, add, error, saveOther } = useStudio()
  const continueSeries = useEpisode(p)
  const [show, toggle] = useState(false)
  return (
    <div className="more">
      <button aria-label={tr('管理 ') + p.name} className="icon" onClick={() => toggle(!show)}>
        <MoreHorizontal />
      </button>
      {show && (
        <>
          <button className="clear-menu" aria-label={tr('关闭菜单')} onClick={() => toggle(false)} />
          <div className="menu" onClick={() => toggle(false)}>
            <button onClick={() => saveOther(p, { pinned: !p.pinned })}>
              <Star />
              {p.pinned ? bi('取消置顶', 'Unpin') : bi('置顶项目', 'Pin project')}
            </button>
            <button onClick={() => dialog({ kind: 'rename', target: p })}>
              <Pencil />
              {bi('重命名与系列', 'Rename and group')}
            </button>
            <button
              onClick={() =>
                void add({ ...p, id: uid(), rev: 0, name: p.name.slice(0, 110) + tr(' · 副本'), sample: false })
              }
            >
              <Copy />
              {tr('创建副本')}
            </button>
            <button
              onClick={() => {
                try {
                  download(archive(p), p.name + '.cata')
                } catch (e) {
                  error(e)
                }
              }}
            >
              <ArrowDownToLine />
              {tr('导出备份')}
            </button>
            <button onClick={continueSeries}>
              <Layers3 />
              {bi('另建续集项目', 'New sequel project')}
            </button>
            <button onClick={() => saveOther(p, { archived: !p.archived })}>
              {p.archived ? <ArchiveRestore /> : <Archive />}
              {p.archived ? bi('恢复项目', 'Restore') : bi('归档项目', 'Archive')}
            </button>
            <button
              className="danger"
              onClick={() =>
                dialog({
                  kind: 'confirm',
                  message: tr('删除「') + p.name + tr('」和它的本地素材？未导出的内容无法恢复。'),
                  action: () => remove(p),
                  cta: tr('删除项目'),
                  risk: true,
                })
              }
            >
              <Trash2 />
              {tr('删除项目')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
function ProjectCard({ p }: { p: Project }) {
  const { open } = useStudio()
  const first =
    p.assets.find((a) => a.id === p.clips[0]?.asset) || p.assets.find((a) => a.kind === 'image') || p.assets[0]
  return (
    <article className="project-card">
      <button className="project-open" onClick={() => open(p, resumeTab(p))}>
        <div className="project-art">
          {p.sample ? (
            <img src="/demo/hero.webp" alt="" />
          ) : first ? (
            <Thumb a={first} local />
          ) : (
            <div className="paper">
              <div>{(p.script || p.name).replace(/[#*]/g, '').trim().slice(0, 150)}</div>
            </div>
          )}
          <span className="stage-tag">
            {p.pinned && <Star fill="currentColor" />}
            {p.archived ? bi('已归档', 'Archived') : stage(p)}
          </span>
          {p.clips.length > 0 && <span className="dur">{time(duration(p.clips))}</span>}
        </div>
        <div className="details">
          <h3 className="truncate">{p.name}</h3>
          {p.group && <small className="project-group truncate">{p.group}</small>}
          <small>
            {p.episodes && p.episodes.length > 1 && (
              <>
                {p.episodes.length}
                {bi(' 集 · ', ' eps · ')}
              </>
            )}
            {p.shots.length + (p.episodes || []).reduce((n, r) => n + (r.data?.shots.length || 0), 0)}{' '}
            {tr('镜头　·')}
            {p.assets.length} {tr('素材　·')}
            {new Date(p.updated).toLocaleDateString(english() ? 'en-GB' : 'zh-CN')}
          </small>
        </div>
      </button>
      <ProjectMenu p={p} />
    </article>
  )
}
export function Home() {
  const { page, projects, dialog, editSample, go, importProject } = useStudio()
  const [q, search] = useState('')
  const all = page === 'projects'
  const [scope, view] = useState('active'),
    [order, sort] = useState('recent'),
    [group, setGroup] = useState('')
  const groups = Array.from(new Set(projects.map((p) => p.group).filter((g): g is string => !!g)))
  const shown = projects.filter((p) => !p.archived)
  const sorted = [...projects].sort(
    (a, b) =>
      Number(!!b.pinned) - Number(!!a.pinned) ||
      (order === 'recent' ? b.updated - a.updated : a.name.localeCompare(b.name))
  )
  const rows = all
    ? sorted.filter(
        (p) =>
          (scope === 'archive' ? p.archived : !p.archived && (scope !== 'pinned' || p.pinned)) &&
          (!group || p.group === group) &&
          [p.name, p.group, ...(p.episodes || []).map((e) => e.name)]
            .join(' ')
            .toLowerCase()
            .includes(q.trim().toLowerCase())
      )
    : sorted.filter((p) => !p.archived).slice(0, 4)
  return (
    <div className={'inner home ' + (all ? 'all-projects' : '')}>
      {!all && (
        <>
          <Launch>
            <section className="section tools">
              <header className="section-head">
                <h2>{tr('开始创作')}</h2>
                <span className="grow" />
                <button className="textbtn" onClick={() => go('services')}>
                  {tr('配置模型')}
                  <ChevronRight />
                </button>
              </header>
              <div className="tool-grid">
                {tools().map(([k, name, note, Icon], i) => (
                  <button key={k} className={'tool tile' + i} onClick={() => dialog({ kind: 'new', start: k })}>
                    <span className="tool-icon">
                      <Icon />
                    </span>
                    <div>
                      <h3>{name}</h3>
                      <small>{note}</small>
                    </div>
                    <ArrowUpRight className="up" />
                  </button>
                ))}
              </div>
            </section>
          </Launch>
        </>
      )}
      {(all || shown.length > 0) && (
        <section className="section recent">
          <header className="section-head">
            <h2>{all ? tr('我的项目') : tr('最近项目')}</h2>
            {!all && shown.length > 0 ? (
              <button className="textbtn" onClick={() => go('projects')}>
                {tr('全部')} {shown.length}
                <ChevronRight />
              </button>
            ) : (
              <span className="local-note" title={tr('作品仅保存在本浏览器。建议定期导出备份。')}>
                <Monitor />
                {tr('保存在本机')}
              </span>
            )}
            <span className="grow" />
            <button className="btn outline small" onClick={importProject}>
              <ArrowUpFromLine />
              {tr('导入项目')}
            </button>
          </header>
          {all && projects.length > 0 && (
            <div className="project-filter">
              <div className="seg">
                {[
                  ['active', bi('进行中', 'Active')],
                  ['pinned', bi('已置顶', 'Pinned')],
                  ['archive', bi('已归档', 'Archived')],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    aria-pressed={scope === key}
                    className={scope === key ? 'on' : ''}
                    onClick={() => view(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="grow" />
              {!!(groups.length || group) && (
                <select
                  aria-label={bi('筛选系列', 'Filter series')}
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                >
                  <option value="">{bi('全部系列', 'All series')}</option>
                  {groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              )}
              <select
                aria-label={bi('项目排序', 'Sort projects')}
                value={order}
                onChange={(e) => sort(e.target.value)}
              >
                <option value="recent">{bi('最近修改', 'Last edited')}</option>
                <option value="name">{bi('项目名称', 'Project name')}</option>
              </select>
              <div className="search">
                <Search />
                <input
                  aria-label={tr('搜索项目')}
                  placeholder={tr('搜索项目')}
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
            </div>
          )}
          <div className="project-grid">
            {rows.map((p) => (
              <ProjectCard key={p.id} p={p} />
            ))}
            {!q &&
              !group &&
              scope === 'active' &&
              !projects.some((p) => p.sample && (p.sampleLocale || 'zh') === language()) && (
                <article className="project-card">
                  <button className="project-open" onClick={() => void editSample('cut')}>
                    <div className="project-art">
                      <img src="/demo/shot03.jpg" alt={tr('雾岛来信')} />
                      <span className="mini-tag">{tr('可编辑样片')}</span>
                      <span className="dur">00:30</span>
                    </div>
                    <div className="details">
                      <h3>{tr('雾岛来信')}</h3>
                      <small>{tr('10 镜头　·　6 张原画　·　7 条音轨')}</small>
                    </div>
                  </button>
                </article>
              )}
            {!q && !group && all && scope === 'active' && (
              <button className="project-add" onClick={() => dialog({ kind: 'new', start: 'write' })}>
                <Plus />
                <span>{tr('新建空白项目')}</span>
              </button>
            )}
          </div>
          {all && (q || group || scope !== 'active') && !rows.length && (
            <div className="empty">
              <Search />
              {tr('没找到这个项目')}
            </div>
          )}
        </section>
      )}
      {!all && (
        <section className="section resources">
          <header className="section-head">
            <h2>{bi('原创样片与素材', 'Original film & assets')}</h2>
            <span className="grow" />
            <button className="textbtn demo-map" onClick={() => void editSample('canvas')}>
              <Workflow />
              {bi('样片画布', 'Demo canvas')}
            </button>
            <button className="textbtn" onClick={() => go('library')}>
              {tr('全部素材')}
              <ChevronRight />
            </button>
          </header>
          <div className="showcase">
            <OriginalFilm />
            <DemoShelf compact />
          </div>
        </section>
      )}
    </div>
  )
}
export function DemoShelf({ compact = false }: { compact?: boolean }) {
  const { dialog, error, projects, fileToProject, editSample } = useStudio()
  const [demo, set] = useState<Project>()
  const [filter, select] = useState('all'),
    [q, search] = useState('')
  const [who, scope] = useState('demo')
  useEffect(() => {
    let stale = false
    sample()
      .then((p) => {
        if (!stale) set(p)
      })
      .catch(error)
    return () => {
      stale = true
    }
  }, [language()])
  const rows =
    who === 'demo'
      ? demo?.assets || []
      : who === 'all'
        ? projects.flatMap((p) => p.assets)
        : projects.find((p) => p.id === who)?.assets || []
  const found = rows.filter(
    (a) =>
      (filter === 'all' || a.kind === filter) &&
      (a.name + ' ' + a.notes).toLowerCase().includes(q.trim().toLowerCase())
  )
  return (
    <div className={compact ? 'shelf' : 'inner full-shelf'}>
      {!compact && (
        <>
          <header className="section-head">
            <h1>{tr('素材库')}</h1>
            <span className="grow" />
            <button className="btn outline" onClick={() => void editSample('assets')}>
              <FolderOpen />
              {tr('样片项目')}
            </button>
          </header>
          <div className="row filterbar">
            <select aria-label={tr('素材来源')} value={who} onChange={(e) => scope(e.target.value)}>
              <option value="demo">{tr('雾岛来信 · 原始素材')}</option>
              <option value="all">{tr('我的全部项目')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="seg">
              {[
                ['all', tr('全部')],
                ['image', tr('图片')],
                ['video', tr('视频')],
                ['audio', tr('声音')],
              ].map(([k, t]) => (
                <button key={k} className={k === filter ? 'on' : ''} onClick={() => select(k)}>
                  {t}
                </button>
              ))}
            </div>
            <div className="search">
              <Search />
              <input
                placeholder={tr('搜索素材')}
                aria-label={tr('搜索素材')}
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </div>
          </div>
        </>
      )}
      <div className="assets-grid">
        {(compact ? found.slice(0, 4) : found).map((a, i) => (
          <article key={a.id + i} className="asset-card">
            <button onClick={() => dialog({ kind: 'asset', asset: a, global: true })}>
              <div className="media">
                <Thumb a={a} />
              </div>
              <div className="caption">
                <strong className="truncate">{a.name}</strong>
                <small>{types[a.kind]}</small>
              </div>
            </button>
            <button
              className="quick-add icon"
              aria-label={tr('添加 ') + a.name + tr(' 到项目')}
              title={tr('加入项目')}
              onClick={() => fileToProject(a)}
            >
              <Plus />
            </button>
          </article>
        ))}
      </div>
      {!compact && demo && !found.length && (
        <div className="empty">
          <SlidersHorizontal />
          {tr('没有符合条件的素材')}
        </div>
      )}
    </div>
  )
}
export function NewProject({ start, file, target }: { start: Start; file?: Asset; target?: Project }) {
  const { dialog, add, saveOther, error, projects } = useStudio()
  const [group, series] = useState(target?.group || '')
  const [name, setName] = useState(target?.name || ''),
    [draft, text] = useState(''),
    [busy, setBusy] = useState(false)
  const [pending, setFiles] = useState<File[]>([])
  async function go() {
    if (busy) return
    if (target) {
      if (!name.trim()) return
      saveOther(target, { name: name.trim(), group: group.trim() })
      dialog(null)
      return
    }
    setBusy(true)
    try {
      const p = fresh(
        name.trim() || draft.trim().split('\n')[0]?.replace(/^#+/, '').trim().slice(0, 22) || tr('未命名项目')
      )
      p.group = group.trim()
      if (start === 'write' || start === 'board' || start === 'canvas') p.script = draft
      if (start === 'board' && draft.trim()) p.shots = splitScript(draft)
      if (file) p.assets = [{ ...file, id: uid() }]
      for (const blob of pending) p.assets.push(await inspect(blob, blob.name))
      if (start === 'cut') {
        p.clips = p.assets
          .filter((x) => x.kind !== 'audio')
          .map((a) => ({ id: uid(), start: 0, end: a.seconds || 3, asset: a.id, muted: false }))
        p.track = p.assets.find((a) => a.kind === 'audio')?.id || ''
      }
      await add(p, start)
    } catch (e) {
      error(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={
        target ? tr('重命名项目') : start === 'write' ? tr('新建项目') : startName(start) || tr('新建项目')
      }
    >
      <div className="body stack scroll">
        <label>
          {tr('项目名称')}
          <input
            placeholder={tr('未命名项目')}
            value={name}
            maxLength={100}
            data-focus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) void go()
            }}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          {bi('所属系列（可选）', 'Series (optional)')}
          <input
            list="project-series"
            maxLength={60}
            placeholder={bi('例如 雾岛来信 第一季', 'For example, The Letter Run S1')}
            value={group}
            onChange={(e) => series(e.target.value)}
          />
        </label>
        <datalist id="project-series">
          {[...new Set(projects.map((x) => x.group).filter(Boolean))].map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        {!target && (start === 'write' || start === 'board' || start === 'canvas') && (
          <>
            <label>
              {tr('剧本草稿')} <span className="muted">{tr('可选')}</span>
              <textarea
                rows={6}
                placeholder={
                  start === 'board'
                    ? tr('粘贴剧本，每个自然段拆成一个镜头…')
                    : tr('从一句话、一个画面或一段剧本开始…')
                }
                value={draft}
                onChange={(e) => text(e.target.value)}
              />
            </label>
            <ImportButton
              single
              title={tr('导入剧本文件')}
              accept=".txt,.md,.markdown"
              klass="textbtn left"
              onFiles={async ([f]) => {
                if (f.size > 3000000) return error(tr('请导入小于 3 MB 的剧本'))
                text(await f.text())
                if (!name) setName(f.name.replace(/\.[^.]+$/, '').slice(0, 100))
              }}
            >
              <ArrowUpFromLine />
              {tr('导入 TXT 或 Markdown')}
            </ImportButton>
          </>
        )}
        {start === 'cut' && !target && (
          <>
            <ImportButton onFiles={(files) => setFiles([...pending, ...files])} klass="drop">
              <Plus />
              {tr('选择视频、图片或音频')}
            </ImportButton>
            {pending.map((f, n) => (
              <div key={n} className="row">
                <span className="grow truncate">{f.name}</span>
                <button className="icon" onClick={() => setFiles(pending.filter((_, i) => n !== i))}>
                  <X />
                </button>
              </div>
            ))}
          </>
        )}
        {file && (
          <p>
            {tr('将加入「')}
            {file.name}
            {tr('」')}
          </p>
        )}
        {!target && (
          <small className="muted">
            {start === 'image' || start === 'video'
              ? tr('下一步可选择自己的生成服务，创建项目不会提交任务。')
              : tr('项目仅保存在当前浏览器。换设备前请导出备份。')}
          </small>
        )}
      </div>
      <footer className="actions">
        <span className="grow" />
        <button className="btn outline" onClick={() => dialog(null)}>
          {tr('取消')}
        </button>
        <button className="btn solid" onClick={() => void go()} disabled={busy || (!!target && !name.trim())}>
          {busy
            ? tr('正在导入…')
            : target
              ? tr('保存')
              : start === 'board' && draft.trim()
                ? tr('拆分镜头')
                : tr('创建项目')}
          <ArrowRight />
        </button>
      </footer>
    </Modal>
  )
}
export function Insert({ a }: { a: Asset }) {
  const { projects, saveOther, notify, dialog } = useStudio()
  return (
    <Modal title={tr('加入项目')}>
      <div className="body stack scroll">
        <p>
          {tr('将「')}
          {a.name}
          {tr('」复制到')}
        </p>
        {projects.map((p) => (
          <button
            className="list-choice"
            key={p.id}
            onClick={() => {
              saveOther(p, { assets: [{ ...a, id: uid() }, ...p.assets] })
              notify(tr('已加入「') + p.name + tr('」'))
              dialog(null)
            }}
          >
            <FolderOpen />
            <span className="grow truncate">{p.name}</span>
            <ChevronRight />
          </button>
        ))}
        <button className="list-choice" onClick={() => dialog({ kind: 'new', start: 'assets', file: a })}>
          <Plus />
          {tr('新建项目')}
        </button>
      </div>
    </Modal>
  )
}
export function LocalFooter() {
  const { dialog } = useStudio()
  return (
    <footer className="foot">
      <span>© Cata Create</span>
      <a href="/notices.txt" target="_blank" rel="noreferrer">
        {tr('开源许可')}
      </a>
      <span className="grow" />
      <a href="https://github.com/vincentcrc/cata-create-web" target="_blank" rel="noopener noreferrer">
        {bi('开源代码', 'Source code')} <ArrowUpRight size={14} aria-hidden="true" />
      </a>
      <button onClick={() => dialog({ kind: 'help' })}>{tr('本地存储与隐私')}</button>
    </footer>
  )
}

function useEpisode(p: Project) {
  const { dialog, projects, saveOther, add } = useStudio()
  return () => {
    const next = nextEpisode(p, projects)
    dialog({
      kind: 'confirm',
      message: bi(
        '另建项目「' +
          next.name +
          '」，复制设定、参考卡和参考图。若想共享素材继续创作，请在原项目使用「分集与分段」。',
        'Create “' +
          next.name +
          '” as a separate project with a copy of your notes and references. To share media between episodes, use Episodes & sections in the original project.'
      ),
      cta: bi('另建续集项目', 'New sequel project'),
      action: () => {
        if (!p.group) saveOther(p, { group: next.group })
        void add(next, 'canvas')
      },
    })
  }
}
export function ProjectSwitcher({ current }: { current: Project }) {
  const { projects, open, dialog, go } = useStudio()
  const [q, search] = useState('')
  const more = useEpisode(current)
  const series = (p: Project) => !!current.group && current.group === p.group
  const rows = projects
    .filter(
      (p) =>
        p.id !== current.id &&
        !p.archived &&
        [p.name, p.group].join(' ').toLowerCase().includes(q.trim().toLowerCase())
    )
    .sort(
      (a, b) =>
        Number(series(b)) - Number(series(a)) ||
        Number(!!b.pinned) - Number(!!a.pinned) ||
        b.updated - a.updated
    )
  const choose = (p: Project) => open(p, resumeTab(p))
  return (
    <Modal title={bi('切换项目', 'Switch projects')} style="switch-project">
      <div className="body scroll stack">
        <div className="active-project">
          <div className="switch-line">
            <div className="grow truncate">
              <b>{current.name}</b>
              <small>{[current.group, stage(current)].filter(Boolean).join(' · ')}</small>
            </div>
            <button
              className="icon"
              title={bi('重命名与系列', 'Rename and group')}
              aria-label={bi('重命名与系列', 'Rename and group')}
              onClick={() => dialog({ kind: 'rename', target: current })}
            >
              <Pencil />
            </button>
          </div>
          <button className="textbtn" onClick={more}>
            <Layers3 />
            {bi('另建续集项目', 'New sequel project')}
          </button>
        </div>
        {projects.some((p) => !p.archived && p.id !== current.id) && (
          <>
            <div className="search">
              <Search />
              <input
                data-focus
                type="search"
                value={q}
                aria-label={bi('搜索项目或系列', 'Search projects or series')}
                placeholder={bi('搜索项目或系列', 'Search projects or series')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && rows[0]) choose(rows[0])
                }}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <div className="switch-list">
              {rows.map((p) => (
                <button className="switch-line" key={p.id} onClick={() => choose(p)}>
                  {p.pinned ? <Star fill="currentColor" /> : series(p) ? <Layers3 /> : <FolderOpen />}
                  <div className="grow truncate">
                    <b>{p.name}</b>
                    <small>{[p.group, stage(p)].filter(Boolean).join(' · ')}</small>
                  </div>
                  <span>{tabs().find((t) => t[0] === resumeTab(p))?.[1]}</span>
                  <ChevronRight />
                </button>
              ))}
              {!rows.length && <p className="muted">{tr('没找到这个项目')}</p>}
            </div>
          </>
        )}
      </div>
      <footer className="actions">
        <button className="btn outline small" onClick={() => go('projects')}>
          <FolderOpen />
          {bi('全部项目', 'All projects')}
        </button>
        <span className="grow" />
        <button className="btn solid small" onClick={() => dialog({ kind: 'new', start: 'canvas' })}>
          <Plus />
          {bi('新建项目', 'New project')}
        </button>
      </footer>
    </Modal>
  )
}
