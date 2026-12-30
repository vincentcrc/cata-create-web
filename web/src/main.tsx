import { tr } from './i18n'
import { useState, useRef, useEffect, lazy, Suspense, Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CircleHelp,
  CircleAlert,
  Info,
  X,
  Moon,
  Sun,
  ArrowLeft,
  CloudOff,
  ArrowDownToLine,
  Settings2,
  ChevronDown,
  LayoutGrid,
  ChartNoAxesCombined,
  FolderOpen,
  Check,
  Loader,
  Plug,
  Image as Picture,
  Plus,
} from 'lucide-react'
import '@fontsource-variable/dm-sans'
import { sample, type Project, type Patch, type Tab, type Asset, uid, download } from './model'
import { list, persist, unpack, archive } from './store'
import { bi, english, language, switchLanguage } from './i18n'
import { useAgent } from './agent'
import { AgentBadge, AgentPanel } from './agent-ui'
import {
  AppContext,
  type Studio,
  type Page,
  type Popup,
  type Start,
  Modal,
  Recipe,
  Help,
  Player,
  SoundMix,
  AssetPopup,
} from './ui'
import { Home, DemoShelf, Insert, NewProject, tabs, LocalFooter, ProjectSwitcher } from './home'
import './base.css'
import './work.css'
import './services.css'
import './phone.css'
import './hub.css'
import { EpisodeButton, Episodes } from './episodes'
import { activeEpisode } from './series'
import './episodes.css'
import { NewsPanel } from './bulletins'
import { Pricing, pricingLabel } from './pricing'
import './design.css'
import './controls.css'

const Canvas = lazy(() => import('./canvas').then((m) => ({ default: m.Canvas })))
const Write = lazy(() => import('./studio').then((m) => ({ default: m.WriteView })))
const Board = lazy(() => import('./studio').then((m) => ({ default: m.Board })))
const Assets = lazy(() => import('./studio').then((m) => ({ default: m.Assets })))
const Pick = lazy(() => import('./studio').then((m) => ({ default: m.PickAsset })))
const Backup = lazy(() => import('./studio').then((m) => ({ default: m.Backup })))
const Cut = lazy(() => import('./cut').then((m) => ({ default: m.Cut })))
const Services = lazy(() => import('./services').then((m) => ({ default: m.Services })))
const AI = lazy(() => import('./services').then((m) => ({ default: m.Generate })))
const pages = (): [Page, string, typeof LayoutGrid][] => [
  ['home', tr('创作首页'), LayoutGrid],
  ['projects', tr('我的项目'), FolderOpen],
  ['library', tr('素材库'), Picture],
  ['pricing', pricingLabel(), ChartNoAxesCombined],
  ['services', tr('模型连接'), Plug],
]
const path = () => location.hash.replace(/^#\/?/, '').split('/')
function Loading() {
  return (
    <div className="loading">
      <Loader className="spin" />
      {tr('读取中')}
    </div>
  )
}
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="inner empty tall">
        <h2>{tr('页面遇到问题')}</h2>
        <p>{tr('请检查网络并重新打开。本机已保存的项目不受影响。')}</p>
        <button className="btn solid" onClick={() => location.reload()}>
          {tr('重新打开')}
        </button>
      </main>
    )
  }
}
function App() {
  const [lang, locale] = useState(language)
  const langButton = (
    <button
      className="icon language-choice"
      title={bi('切换到英文', 'Switch to Chinese')}
      aria-label={bi('切换到英文', 'Switch to Chinese')}
      onClick={() => locale(switchLanguage())}
    >
      {english() ? tr('中') : 'EN'}
    </button>
  )
  const [route, setRoute] = useState(path)
  const [projects, setProjects] = useState<Project[]>([])
  const latest = useRef<Project[]>([])
  const [ready, loaded] = useState(false)
  const [dark, theme] = useState(() => {
    try {
      return localStorage.getItem('cata-theme') === 'dark'
    } catch {
      return false
    }
  })
  const [popup, dialog] = useState<Popup | null>(null)
  const [file, insert] = useState<Asset>()
  const [note, say] = useState('')
  const [isIssue, markIssue] = useState(false)
  const [saving, saveCount] = useState(0)
  const [conflict, setConflict] = useState<string[]>([])
  const [opening, setOpening] = useState(false)
  const lock = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const restore = useRef<HTMLInputElement>(null)
  const mainPage = pages().find((a) => a[0] === route[0])?.[0] || 'home'
  const project = route[0] === 'p' ? projects.find((p) => p.id === route[1]) || null : null
  const tab = tabs().find((t) => t[0] === route[2])?.[0] || 'write'
  useEffect(() => {
    if (project)
      try {
        localStorage.setItem('cata-tab:' + project.id, tab)
      } catch {}
  }, [project?.id, tab])
  const toggleTheme = () => {
    try {
      localStorage.setItem('cata-theme', dark ? 'light' : 'dark')
    } catch {}
    theme(!dark)
  }
  const notify = (s: string, issue = false) => {
    markIssue(issue)
    clearTimeout(timer.current)
    say(s)
    timer.current = window.setTimeout(() => say(''), issue ? 7100 : 4000)
  }
  const error = (v: unknown) => notify(v instanceof Error ? v.message : String(v), true)
  const applyList = (all: Project[]) => {
    latest.current = all
    setProjects(all)
  }
  useEffect(() => {
    list()
      .then(applyList)
      .catch(() => error(tr('本地存储不可用，请在允许站点数据的浏览器打开。')))
      .finally(() => loaded(true))
    const changed = () => {
      setRoute(path())
      dialog(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#131614' : '#f8f9f6')
  }, [dark])
  useEffect(() => {
    if (!ready) return
    if (route[0] === 'demo-canvas') {
      history.replaceState(null, '', '#/home')
      setRoute(path())
      void editSample('canvas')
      return
    }
    if (route[0] === 'agent') {
      dialog({ kind: 'agent' })
      history.replaceState(null, '', '#/services')
      setRoute(path())
      return
    }
    if (route[0] === 'film' || route[0] === 'sound') {
      dialog(route[0] === 'sound' ? { kind: 'sound' } : { kind: 'player' })
      history.replaceState(null, '', '#/home')
      setRoute(path())
      return
    }
    if (route[0] === 'p' && !project) {
      notify(tr('项目在当前浏览器中不存在。请在创建它的设备上导出备份后导入。'))
      location.hash = '/projects'
    }
    document.title = (project?.name || pages().find((x) => x[0] === mainPage)![1]) + ' · Cata Create'
  }, [ready, mainPage, project?.name, route, lang])
  useEffect(() => {
    if (!project || popup) return
    const switchProjects = (e: KeyboardEvent) => {
      if (
        !e.isComposing &&
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'k'
      ) {
        e.preventDefault()
        dialog({ kind: 'switcher' })
      }
    }
    window.addEventListener('keydown', switchProjects)
    return () => window.removeEventListener('keydown', switchProjects)
  }, [project?.id, popup])
  useEffect(() => {
    if (!saving && !conflict.length) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saving, conflict])
  function go(page: Page) {
    dialog(null)
    location.hash = '/' + page
    if (page === mainPage && !project) window.scrollTo(0, 0)
  }
  function open(p: Project, t: Tab = 'write', section?: string) {
    dialog(null)
    location.hash = '/p/' + p.id + '/' + t + (section ? '/' + section : '')
  }
  function saveOther(target: Project, patch: Patch) {
    const prev = latest.current.find((x) => x.id === target.id)
    if (!prev) return
    if (activeEpisode(target).id !== activeEpisode(prev).id)
      return error(
        bi('已切换分集，请返回原集确认操作。', 'Episode changed. Return to the original episode to continue.')
      )
    const p = { ...prev, ...patch, updated: Date.now(), rev: prev.rev + 1 }
    applyList([p, ...latest.current.filter((x) => x.id !== p.id)])
    if (conflict.includes(p.id)) return
    saveCount((v) => v + 1)
    persist(p)
      .then(() => {
        if (patch.pinned !== undefined)
          notify(patch.pinned ? bi('项目已置顶', 'Pinned project') : bi('已取消置顶', 'Unpinned project'))
        if (patch.archived !== undefined)
          notify(
            patch.archived ? bi('项目已移至归档', 'Moved to archive') : bi('项目已恢复', 'Restored project')
          )
      })
      .catch((e) => {
        setConflict((c) => [...new Set([...c, p.id])])
        error(e)
      })
      .finally(() => saveCount((v) => v - 1))
  }
  function change(patch: Patch) {
    if (project) saveOther(project, patch)
  }
  async function add(input: Project, start: Start = 'write') {
    if (lock.current) return
    lock.current = true
    setOpening(true)
    try {
      const p = { ...input, rev: 1, updated: Date.now() }
      await persist(p)
      applyList([p, ...latest.current])
      open(p, start === 'image' || start === 'video' ? 'assets' : start)
      if (start === 'image' || start === 'video') {
        pendingTask.current = start
      }
    } catch (e) {
      error(e)
    } finally {
      setOpening(false)
      lock.current = false
    }
  }
  const pendingTask = useRef<'image' | 'video' | null>(null)
  useEffect(() => {
    if (project && pendingTask.current) {
      dialog({ kind: 'ai', mode: pendingTask.current })
      pendingTask.current = null
    }
  }, [project?.id])
  function remove(p: Project) {
    persist(p, true)
      .then(() => {
        applyList(latest.current.filter((x) => x.id !== p.id))
        notify(tr('已删除项目'))
      })
      .catch(error)
  }
  async function editSample(t: Tab, copy = false) {
    const existing = projects.find((p) => p.sample && (p.sampleLocale || 'zh') === language())
    if (existing && !copy) {
      open(existing, t)
      return
    }
    try {
      const original = await sample()
      if (copy) {
        original.sample = false
        original.name = tr('雾岛来信 · 原版副本')
      }
      await add(original, t)
    } catch (e) {
      error(e)
    }
  }
  const restoreCopy = async (id: string) => {
    const old = latest.current.find((p) => p.id === id)
    if (!old) return
    try {
      const next = {
        ...old,
        id: uid(),
        sample: false,
        rev: 1,
        updated: Date.now(),
        name: old.name.slice(0, 100) + tr(' · 本页副本'),
      }
      await persist(next)
      const server = await list()
      applyList([
        ...latest.current.filter((x) => x.id !== id && conflict.includes(x.id)),
        ...server.filter((x) => !conflict.includes(x.id) || x.id === id),
      ])
      setConflict((c) => c.filter((x) => x !== id))
      open(next, tab)
      notify(tr('已保留两份改动'))
    } catch (e) {
      error(e)
    }
  }
  const fileToProject = (a: Asset) => {
    insert(a)
    dialog({ kind: 'insert' })
  }
  async function commitProposal(before: Project, patch: Patch) {
    const now = latest.current.find((x) => x.id === before.id)
    if (lock.current || saving || conflict.includes(before.id) || now?.rev !== before.rev)
      throw Error(
        bi('项目有更新，请先核对最新版本。', 'Check the latest project revision before applying changes.')
      )
    const next = { ...now, ...patch, updated: Date.now(), rev: now.rev + 1 }
    // Validate backup limits before an agent edit reaches the database.
    archive(next)
    lock.current = true
    try {
      await persist(next)
      if (latest.current.find((x) => x.id === before.id)?.rev === before.rev)
        applyList([next, ...latest.current.filter((x) => x.id !== before.id)])
      return next
    } finally {
      lock.current = false
    }
  }
  const agent = useAgent({
    projects,
    saving,
    conflict,
    commit: commitProposal,
    notify,
    prepare: (p, draft) => {
      if (project?.id !== p.id) {
        history.pushState(null, '', '#/p/' + p.id + '/assets')
        setRoute(path())
        window.scrollTo(0, 0)
      }
      dialog({ kind: 'ai', mode: draft.mode, proposal: draft, shot: draft.shot_id, draft: draft.prompt })
    },
  })
  const ctx: Studio = {
    agent,
    project,
    projects,
    change,
    saveOther,
    go,
    open,
    add,
    remove,
    editSample,
    tab,
    sectionId: route[3],
    page: mainPage,
    dialog,
    notify,
    error,
    fileToProject,
    dark,
    toggleTheme,
    importProject: () => restore.current?.click(),
  }
  let content: ReactNode
  if (!ready) content = <Loading />
  else if (project) {
    const View = { canvas: Canvas, write: Write, board: Board, assets: Assets, cut: Cut }[tab]
    content = (
      <div className={'inner workspace' + (tab === 'canvas' ? ' canvas-space' : '')} key={project.id}>
        <header className="project-nav">
          <button
            className="icon"
            aria-label={tr('返回创作首页')}
            title={tr('返回创作首页')}
            onClick={() => go('home')}
          >
            <ArrowLeft />
          </button>
          <button
            className="project-title"
            aria-label={bi('切换项目', 'Switch projects') + ' · ' + project.name}
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+k Meta+k"
            title={bi('切换项目、重命名或续集', 'Switch, rename or create a new episode') + ' · ⌘/Ctrl K'}
            onClick={() => dialog({ kind: 'switcher' })}
          >
            <span className="truncate">{project.name}</span>
            <ChevronDown />
          </button>
          <EpisodeButton p={project} />
          <nav className="tabs">
            {tabs().map(([slug, label, Icon]) => (
              <button
                key={slug}
                className={tab === slug ? 'on' : ''}
                aria-current={tab === slug ? 'page' : undefined}
                onClick={() => open(project, slug)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <span className="grow" />
          <span className={'save-state' + (saving ? ' working' : '')} role="status" aria-live="polite">
            {conflict.includes(project.id) ? (
              <>
                <CloudOff />
                {tr('待另存')}
              </>
            ) : saving ? (
              <>
                <Loader />
                {tr('保存中')}
              </>
            ) : (
              <>
                <Check />
                {tr('已存本机')}
              </>
            )}
          </span>
          {langButton}
          <button
            className="icon settings"
            title={tr('模型连接')}
            aria-label={tr('模型连接')}
            onClick={() => dialog({ kind: 'settings' })}
          >
            <Settings2 />
          </button>
          <button
            className="btn outline small"
            aria-label={bi('导出项目', 'Export project')}
            title={bi('导出项目', 'Export project')}
            onClick={() => dialog({ kind: 'backup' })}
          >
            <ArrowDownToLine />
            <span>{tr('导出项目')}</span>
          </button>
        </header>
        <View p={project} key={activeEpisode(project).id} />
      </div>
    )
  } else
    content = (
      <>
        {mainPage === 'library' ? (
          <DemoShelf />
        ) : mainPage === 'pricing' ? (
          <Pricing key={lang + route.join('/')} preset={path().slice(1)} />
        ) : mainPage === 'services' ? (
          <Services key={route.join('/')} preset={route.slice(1)} />
        ) : (
          <Home key={mainPage} />
        )}
        <LocalFooter />
      </>
    )
  let over: ReactNode = null
  if (popup)
    switch (popup.kind) {
      case 'new':
        over = <NewProject start={popup.start} file={popup.file} />
        break
      case 'episodes':
        if (project) over = <Episodes p={project} at={popup.at} />
        break
      case 'switcher':
        if (project) over = <ProjectSwitcher current={project} />
        break
      case 'rename':
        over = <NewProject start="write" target={popup.target} />
        break
      case 'asset':
        over = <AssetPopup a={popup.asset} global={popup.global} />
        break
      case 'insert':
        if (file) over = <Insert a={file} />
        break
      case 'backup':
        if (project) over = <Backup p={project} />
        break
      case 'pick':
        if (project)
          over = (
            <Pick
              imagesOnly={popup.imagesOnly}
              choose={popup.choose}
              includeAudio={popup.includeAudio}
              p={project}
            />
          )
        break
      case 'player':
        over = <Player start={popup.start} />
        break
      case 'sound':
        over = <SoundMix />
        break
      case 'recipe':
        over = <Recipe />
        break
      case 'help':
        over = <Help />
        break
      case 'news':
        over = <NewsPanel />
        break
      case 'agent':
        over = <AgentPanel request={popup.request} />
        break
      case 'settings':
        over = (
          <Modal title={tr('模型连接')} style="wide">
            <div className="body scroll">
              <Services compact />
            </div>
          </Modal>
        )
        break
      case 'ai':
        if (project) over = <AI p={project} {...popup} />
        break
      case 'confirm':
        over = (
          <Modal title={tr('请确认')}>
            <div className="body">
              <p>{popup.message}</p>
            </div>
            <footer className="actions">
              <span className="grow" />
              <button className="btn outline" onClick={() => dialog(null)}>
                {tr('取消')}
              </button>
              <button
                className={'btn ' + (popup.risk ? 'red' : 'solid')}
                onClick={() => {
                  dialog(null)
                  popup.action()
                }}
              >
                {popup.cta}
              </button>
            </footer>
          </Modal>
        )
        break
    }
  return (
    <AppContext.Provider value={ctx}>
      <div className="shell">
        <input
          type="file"
          ref={restore}
          hidden
          title={tr('导入项目备份')}
          accept=".cata"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) {
              setOpening(true)
              try {
                await add(await unpack(f))
              } catch (e) {
                error(e)
              } finally {
                setOpening(false)
              }
            }
          }}
        />
        {!project && (
          <div className="mast">
            <header className="nav-wrap">
              <a className="brand" href="#/home" aria-label={tr('Cata Create 首页')}>
                <img alt="Cata Create" src={'/brand/wordmark-' + (dark ? 'dark' : 'light') + '.svg'} />
              </a>
              <nav className="top-nav">
                {pages().map(([slug, title, Icon]) => (
                  <button
                    key={slug}
                    aria-label={title}
                    data-nav={slug}
                    className={mainPage === slug ? 'on' : ''}
                    aria-current={mainPage === slug ? 'page' : undefined}
                    onClick={() => go(slug)}
                  >
                    <Icon />
                    <span className="nav-full">{title}</span>
                    <span aria-hidden="true" className="nav-short">
                      {
                        {
                          home: bi('首页', 'Home'),
                          projects: bi('项目', 'Projects'),
                          library: bi('素材', 'Assets'),
                          pricing: bi('比价', 'Pricing'),
                          services: bi('连接', 'Models'),
                        }[slug]
                      }
                    </span>
                  </button>
                ))}
              </nav>
              <div className="row end-nav">
                {langButton}
                <button
                  className="icon"
                  aria-label={dark ? tr('切换浅色') : tr('切换深色')}
                  title={dark ? tr('切换浅色') : tr('切换深色')}
                  onClick={toggleTheme}
                >
                  {dark ? <Sun /> : <Moon />}
                </button>
                <button
                  className="icon guide-open"
                  title={bi('使用指南', 'Guide')}
                  aria-label={bi('使用指南', 'Guide')}
                  onClick={() => dialog({ kind: 'help' })}
                >
                  <CircleHelp />
                </button>
                <button
                  className="btn solid small nav-create"
                  aria-label={bi('新建项目', 'New project')}
                  title={bi('新建项目', 'New project')}
                  onClick={() => dialog({ kind: 'new', start: 'write' })}
                >
                  <Plus />
                  <span>{tr('新建项目')}</span>
                </button>
              </div>
            </header>
          </div>
        )}
        <AgentBadge />
        {conflict.map((id) => (
          <div key={id} className="conflict row">
            <CloudOff />
            {tr('本页更改尚未保存。请先另存副本，避免覆盖。')}
            <button className="btn solid small" onClick={() => restoreCopy(id)}>
              {tr('保存副本')}
            </button>
            <button
              className="btn outline small"
              onClick={() => {
                const p = latest.current.find((x) => x.id === id)
                if (p) download(archive(p), p.name + '.cata')
              }}
            >
              {tr('导出备份')}
            </button>
          </div>
        ))}
        <main>
          <Suspense fallback={<Loading />}>{content}</Suspense>
        </main>
        <Suspense fallback={<Loading />}>{over}</Suspense>
        {opening && (
          <div className="busy">
            <Loading />
          </div>
        )}
        {note && !popup && (
          <button
            className={'toast' + (isIssue ? ' issue' : '')}
            role={isIssue ? 'alert' : 'status'}
            onClick={() => say('')}
          >
            {isIssue ? <CircleAlert /> : <Info />}
            <span>{note}</span>
            <X />
          </button>
        )}
        {note && popup && <Message text={note} issue={isIssue} clear={() => say('')} />}
      </div>
    </AppContext.Provider>
  )
}
function Message({ text, clear, issue }: { text: string; clear: () => void; issue: boolean }) {
  useEffect(() => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = issue ? 'toast issue' : 'toast'
    button.textContent = text
    button.setAttribute('role', issue ? 'alert' : 'status')
    button.onclick = clear
    ;(document.querySelector('dialog[open]') || document.body).append(button)
    return () => button.remove()
  }, [text, clear, issue])
  return null
}
const root = createRoot(document.getElementById('root')!)
root.render(
  <Boundary>
    <App />
  </Boundary>
)
