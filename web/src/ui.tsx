import { tr } from './i18n'
import { createContext, useContext, useEffect, useState, useRef, type ReactNode, type ChangeEvent } from 'react'
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  Copy as CopyIcon,
  FilePlus2,
  Music2,
  Play,
  X,
  Monitor,
  BookOpen,
  ArrowRight,
  Clapperboard,
} from 'lucide-react'
import {
  type Asset,
  type Project,
  type Tab,
  type Patch,
  type Task,
  demoURL,
  time,
  extension,
  download,
  asFile,
  sample,
  refs,
} from './model'

import type { AgentState } from './agent'
export type Page = 'home' | 'projects' | 'library' | 'pricing' | 'services'
export type Start = Tab | 'image' | 'video'
export type Popup =
  | { kind: 'new'; start: Start; file?: Asset }
  | { kind: 'episodes'; at?: number }
  | { kind: 'player'; start?: number }
  | { kind: 'agent'; request?: string }
  | { kind: 'news' | 'sound' | 'switcher' | 'recipe' | 'help' | 'settings' | 'backup' | 'insert' }
  | { kind: 'asset'; asset: Asset; global?: boolean }
  | { kind: 'pick'; choose: (a: Asset) => void; includeAudio?: boolean; imagesOnly?: boolean }
  | { kind: 'confirm'; message: string; action: () => void; cta: string; risk?: boolean }
  | {
      kind: 'ai'
      mode: Task
      proposal?: import('./services-api').HFDraft
      plan?: boolean
      draft?: string
      shot?: string
      reference?: string
      references?: string[]
      card?: string
      shotSeconds?: number
    }
  | { kind: 'rename'; target: Project }
export interface Studio {
  agent: AgentState
  projects: Project[]
  project: Project | null
  tab: Tab
  page: Page
  dark: boolean
  toggleTheme: () => void
  go: (v: Page) => void
  sectionId?: string
  open: (p: Project, t?: Tab, section?: string) => void
  change: (v: Patch) => void
  add: (p: Project, t?: Start) => Promise<void>
  editSample: (tab: Tab, copy?: boolean) => Promise<void>
  saveOther: (p: Project, patch: Patch) => void
  remove: (p: Project) => void
  dialog: (p: Popup | null) => void
  notify: (s: string) => void
  error: (e: unknown) => void
  importProject: () => void
  fileToProject: (a: Asset) => void
}
export const AppContext = createContext<Studio>(null!)
export function useStudio() {
  return useContext(AppContext)
}
export function useAsset(a?: Asset, preview = false, full = false) {
  const [data, setData] = useState<{ file: Blob; url: string }>()
  const file = a && (preview && a.poster ? a.poster : a.file)
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setData({ file, url })
    return () => URL.revokeObjectURL(url)
  }, [file])
  if (!a) return undefined
  if (a.demo) return demoURL(a.demo, (preview || (a.kind === 'image' && !full)) && a.kind !== 'audio')
  return data?.file === file ? data?.url : undefined
}
export function Thumb({ a, local = false }: { a: Asset; local?: boolean }) {
  const src = useAsset(a, true)
  if (a.kind === 'audio')
    return (
      <span className="wavebox">
        <Music2 size={23} />
        <Waves />
      </span>
    )
  return (
    <>
      <img draggable={false} loading="lazy" src={src} alt={a.name} />
      {a.kind === 'video' && !local && (
        <span className="dur">
          <Play size={10} fill="currentColor" />
          {time(a.seconds, true)}
        </span>
      )}
    </>
  )
}
export function Waves() {
  return (
    <span className="wave" aria-hidden>
      {Array.from({ length: 48 }, (_, i) => (
        <i key={i} style={{ height: 12 + Math.abs(Math.sin(i * 12.456) + Math.cos(i * 3.635)) * 42 + '%' }} />
      ))}
    </span>
  )
}
import { bi } from './i18n'
export const types: Record<Asset['kind'], string> = {
  get image() {
    return bi('图片', 'Image')
  },
  get video() {
    return bi('视频', 'Video')
  },
  get audio() {
    return bi('声音', 'Audio')
  },
}
export function ImportButton({
  onFiles,
  children,
  accept = 'image/jpeg,image/webp,image/png,image/avif,image/gif,video/mp4,video/webm,video/quicktime,audio/*',
  single = false,
  klass = 'btn outline',
  title = tr('导入素材'),
}: {
  onFiles: (files: File[]) => void
  children: ReactNode
  accept?: string
  single?: boolean
  klass?: string
  title?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button className={klass} title={title} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        title={title}
        hidden
        multiple={!single}
        ref={input}
        type="file"
        accept={accept}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          if (e.target.files?.length) onFiles([...e.target.files])
          e.target.value = ''
        }}
      />
    </>
  )
}
export function Modal({
  title,
  children,
  style = '',
  onClose,
}: {
  title: string
  children: ReactNode
  style?: string
  onClose?: () => void
}) {
  const { dialog } = useStudio()
  const el = useRef<HTMLDialogElement>(null)
  const close = onClose || (() => dialog(null))
  useEffect(() => {
    const d = el.current!
    d.showModal()
    const auto = d.querySelector<HTMLElement>('[data-focus]')
    auto?.focus()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = old
    }
  }, [])
  const down = useRef(false)
  return (
    <dialog
      ref={el}
      className={'modal ' + style}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onPointerDown={(e) => {
        down.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (down.current && e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-wrap">
        <header className="modal-top">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label={tr('关闭')}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Copy({ value, label = tr('复制') }: { value: string; label?: string }) {
  const [ok, setOk] = useState(false)
  const { error } = useStudio()
  return (
    <button
      className="btn outline small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setOk(true)
          setTimeout(() => setOk(false), 1700)
        } catch {
          error(tr('浏览器没有允许复制，请选中文字后复制。'))
        }
      }}
    >
      {ok ? <Check /> : <CopyIcon />}
      {ok ? tr('已复制') : label}
    </button>
  )
}
export function Preview({ a }: { a: Asset }) {
  const src = useAsset(a, false, true)
  if (a.kind === 'audio')
    return (
      <div className="audio-player">
        <Waves />
        <audio controls src={src} />
      </div>
    )
  if (a.kind === 'video') return <video src={src} playsInline controls autoPlay />
  return <img src={src} alt={a.name} />
}
export function AssetPopup({ a, global = false }: { a: Asset; global?: boolean }) {
  const { project, change, dialog, notify, error, fileToProject } = useStudio()
  const [name, rename] = useState(a.name),
    [notes, setNotes] = useState(a.notes)
  const local = project && !global
  function apply() {
    if (!project || !name.trim()) return
    change({ assets: project.assets.map((x) => (x.id === a.id ? { ...x, name: name.trim(), notes } : x)) })
    notify(tr('已更新素材信息'))
    dialog(null)
  }
  return (
    <Modal title={local ? tr('素材详情') : a.name} style="detail">
      <div className="scroll">
        <div className="media-stage">
          <Preview a={a} />
        </div>
        <div className="body stack">
          {local ? (
            <>
              <label>
                {tr('名称')}
                <input value={name} onChange={(e) => rename(e.target.value)} maxLength={160} />
              </label>
              <label>
                {tr('设定与备注')}
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={tr('外观特征、场景或使用方式…')}
                />
              </label>
            </>
          ) : (
            <p>{a.notes}</p>
          )}
          {a.prompt && (
            <details>
              <summary>{tr('生成提示词')}</summary>
              <pre>{a.prompt}</pre>
              <Copy value={a.prompt} />
            </details>
          )}
        </div>
      </div>
      <footer className="actions">
        <button
          className="btn outline"
          onClick={async () => {
            try {
              const b = await asFile(a),
                ext = extension(b) || a.demo?.split('.').pop() || 'bin'
              download(b, a.name.toLowerCase().endsWith('.' + ext) ? a.name : a.name + '.' + ext)
            } catch (e) {
              error(e)
            }
          }}
        >
          <ArrowDownToLine />
          {tr('下载')}
        </button>
        <span className="grow" />
        {local ? (
          <button className="btn solid" disabled={!name.trim()} onClick={apply}>
            {tr('保存信息')}
          </button>
        ) : (
          <button className="btn solid" onClick={() => fileToProject(a)}>
            <FilePlus2 />
            {tr('加入项目')}
          </button>
        )}
      </footer>
    </Modal>
  )
}
export function SoundMix() {
  const soundCues = [
    [
      'audio-propeller.m4a',
      tr('螺旋桨 · 近场'),
      1,
      tr('机翼下方的活塞轰鸣和桨叶声。飞机靠近时，配乐逐渐放轻。'),
    ],
    ['audio-flyby.m4a', tr('飞机掠过 · 远景'), 23.5, tr('红隼号飞过灯塔。引擎从左向右移动，随飞机远去。')],
    ['mix.m4a', tr('完整混音'), 0, tr('原片的配乐、风声、机械燕子和飞机音效，已经按十个镜头对齐。')],
  ] as const
  const { dialog } = useStudio()
  const [index, choose] = useState(0)
  const [file, label, start, description] = soundCues[index]
  return (
    <Modal title={tr('雾岛来信 · 飞机音效')} style="listen">
      <div className="body stack scroll">
        <div className="sound-photo">
          <img src={'/demo/' + ['shot02', 'shot09', 'shot03'][index] + '.jpg'} alt="" />
          <button className="btn glass small" onClick={() => dialog({ kind: 'player', start })}>
            <Play fill="currentColor" />
            {time(start, true)} {tr('看对应画面')}
          </button>
        </div>
        <div className="sound-tabs">
          {soundCues.map((cue, n) => (
            <button
              key={cue[0]}
              aria-pressed={index === n}
              className={'btn small ' + (index === n ? 'solid' : 'outline')}
              onClick={() => choose(n)}
            >
              {cue[1]}
            </button>
          ))}
        </div>
        <audio key={file} aria-label={label} src={demoURL(file)} controls preload="metadata" />
        <p className="muted">{description}</p>
      </div>
      <footer className="actions">
        <a className="btn outline small" href={demoURL(file)} download={label + '.m4a'}>
          <ArrowDownToLine />
          {tr('下载这条声音')}
        </a>
        <span className="grow" />
        <button className="btn solid small" onClick={() => dialog({ kind: 'player' })}>
          {tr('播放全片')}
          <Play />
        </button>
      </footer>
    </Modal>
  )
}
export function Player({ start = 0 }: { start?: number }) {
  const { dialog, editSample } = useStudio()
  const [hd, setHD] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const resume = useRef({ time: start, play: true })
  function toggleSize() {
    const v = video.current
    if (v) resume.current = { time: v.currentTime, play: !v.paused }
    setHD(!hd)
  }
  return (
    <Modal title={tr('雾岛来信 · The Letter Run')} style="cinema">
      <video
        key={String(hd)}
        ref={video}
        controls
        playsInline
        preload="metadata"
        poster="/demo/hero.webp"
        src={hd ? '/downloads/The-Letter-Run-1080p.mp4' : '/demo/film.mp4'}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget
          v.currentTime = resume.current.time
          if (resume.current.play) void v.play().catch(() => {})
        }}
        onError={() => {
          if (!hd) setHD(true)
        }}
      />
      <footer className="actions">
        <button className="btn ghost small" onClick={toggleSize} title={tr('切换画质')}>
          {hd ? '1080p' : '720p'}
        </button>
        <a
          className="icon"
          title={tr('下载 1080p 有声版')}
          aria-label={tr('下载 1080p 有声版')}
          href="/downloads/The-Letter-Run-1080p.mp4"
          download
        >
          <ArrowDownToLine />
        </a>
        <span className="grow" />
        <button
          className="icon listen-btn"
          aria-label={tr('飞机音效')}
          title={tr('单独试听飞机音效')}
          onClick={() => dialog({ kind: 'sound' })}
        >
          <Music2 />
          <span>{tr('飞机音效')}</span>
        </button>
        <button className="btn outline small" onClick={() => dialog({ kind: 'recipe' })}>
          {tr('看提示词')}
        </button>
        <button className="btn lime small" onClick={() => void editSample('cut')}>
          <Clapperboard />
          {tr('试剪样片')}
        </button>
      </footer>
    </Modal>
  )
}
export function Recipe() {
  const { editSample, error, projects } = useStudio()
  const [p, set] = useState<Project>()
  useEffect(() => {
    sample().then(set).catch(error)
  }, [])
  return (
    <Modal style="wide" title={tr('雾岛来信 · 制作笔记')}>
      <div className="body scroll stack">
        <div className="eyebrow">Higgsfield Anime Studio　 /　 1080P　 /　 24 FPS</div>
        <p>
          {tr(
            '一只机械燕子第一次独自送信。把五张参考图按顺序交给模型，让角色、道具和场景在十个镜头里保持一致。'
          )}
        </p>
        <div className="ref-row">
          {refs.map((f, i) => (
            <a href={demoURL(f)} download key={f}>
              <img src={demoURL(f, true)} alt={f} />
              <small>
                @image{i + 1} <ArrowDownToLine size={12} />
              </small>
            </a>
          ))}
        </div>
        <div className="row">
          <h3 className="grow">{tr('实际提交的提示词')}</h3>
          <Copy value={p?.brief || ''} label={tr('复制全文')} />
        </div>
        <pre className="prompt">{p?.brief || tr('读取中…')}</pre>
        <p className="muted smalltext">
          {tr(
            '本片选用手绘动画电影风格，原始无声画面经剪辑后配上原创音乐、螺旋桨与投信音效。复用请使用自己的账号，选择可用通道并确认报价。'
          )}
        </p>
        {projects.some((x) => x.sample) && (
          <button className="list-choice" onClick={() => void editSample('board', true)}>
            <CopyIcon />
            <span className="grow">
              {tr('重开原版副本')}
              <small>{tr('保留已有剪辑，重新载入原始十镜与完整混音。')}</small>
            </span>
            <ArrowRight />
          </button>
        )}
      </div>
      <footer className="actions">
        <a className="btn outline" href="/downloads/The-Letter-Run-Prompts.zip" download>
          <ArrowDownToLine />
          {tr('提示词与五张原画')}
        </a>
        <span className="grow" />
        <button className="btn solid" onClick={() => void editSample('board')}>
          {tr('打开分镜')}
          <ArrowRight />
        </button>
      </footer>
    </Modal>
  )
}
export function Help() {
  const { dialog, go } = useStudio()
  return (
    <Modal title={tr('使用指南')}>
      <div className="body scroll stack tips">
        <h3>
          <BookOpen /> {tr('用一个项目走完整个流程')}
        </h3>
        <ol>
          <li>{tr('从首页新建项目，写剧本，或导入 TXT、Markdown。把人物、地点和画面风格记在「设定」里。')}</li>
          <li>
            {bi(
              '打开画布，把角色或场景卡连到镜头。点选卡片可以改描述和图片，点选镜头可以选择参考和画面版本。',
              'On Canvas, connect characters and locations to shots. Select a card to edit it or a shot to choose references and takes.'
            )}
          </li>
          <li>{tr('按段落拆出镜头，逐镜补充机位、时长和声音。导入图片或视频，也可以选自己的模型生成。')}</li>
          <li>
            {bi(
              '想让模型规划镜头，选择「AI 分镜」。可预览后再发送，或复制提示词给本机 Agent，粘贴返回的方案。',
              'Choose AI storyboard to plan shots with a model. Preview the request, or copy it to your local agent and paste the resulting plan.'
            )}
          </li>
          <li>{tr('在分镜页选择「送去试剪」。用时间线调整顺序、入点和出点，添加声音后预览或导出。')}</li>
        </ol>
        <p>
          {bi(
            '打开「分集与分段」，可新建或复制一集，共享角色和素材。长片可按镜头分组，或在试剪中标记时间范围，单独预览和导出。',
            'Open Episodes & sections to add or duplicate an episode and share your cast and media. Group shots or mark part of the timeline to preview and export separately.'
          )}
        </p>
        <p>
          {bi(
            '在「我的项目」中可按系列查找、置顶或归档。点项目名或按 ⌘/Ctrl + K 切换项目。在画布里，拖入图片可建参考卡，拖入视频可建镜头，拖到镜头上可添加画面版本。撤销与重做只保留在当前画布会话。',
            'Pin, archive or filter by series under Projects. Click the project name or press ⌘/Ctrl + K to switch. Drop images for references, videos for shots, or a file onto a shot to add a take. Undo and redo apply to this canvas session.'
          )}
        </p>
        <h3>
          <Monitor /> {tr('作品保存在这台设备')}
        </h3>
        <p>
          {tr(
            '无需注册。项目存放在当前浏览器的 IndexedDB。换设备、清理站点数据或退出无痕窗口之前，请先导出 .cata 备份。备份包含个人素材，内置样片资源由网站提供。'
          )}
        </p>
        <h3>
          <ArrowUpRight /> {tr('使用自己的服务')}
        </h3>
        <p>
          {tr(
            '写稿、排镜、导入素材和试剪不需要模型。请求生成前，可检查要发送的文字、参考图和目标服务。密钥与本机配对码只在页面内存里，刷新后需要重新填写。服务商可能按你的账号计费。'
          )}
        </p>
        <p className="muted smalltext">
          {tr(
            '保存项目不会上传内容。配对本机 Agent 时，只共享你选择的项目。修改建议需要你在页面上确认。'
          )}
        </p>
      </div>
      <footer className="actions">
        <button className="btn outline" onClick={() => dialog({ kind: 'recipe' })}>
          {tr('样片制作笔记')}
        </button>
        <span className="grow" />
        <button className="btn solid" onClick={() => go('services')}>
          {tr('配置服务')}
          <ArrowRight />
        </button>
      </footer>
    </Modal>
  )
}
