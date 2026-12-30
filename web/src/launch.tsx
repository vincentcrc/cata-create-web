import { useState, useRef, type ReactNode, type KeyboardEvent } from 'react'
import {
  ArrowUpRight,
  Clapperboard,
  ImagePlus,
  Loader,
  Play,
  X,
  BookOpen,
  ArrowRight,
  FileVideo,
  Layers,
  HardDrive,
} from 'lucide-react'
import { useStudio, ImportButton, Thumb } from './ui'
import { fresh, inspect, splitScript, type Asset } from './model'
import { bi } from './i18n'
import { card, resumeTab } from './workflow'

import { Bulletin } from './bulletins'
import { PricePreview } from './pricing'
export function Launch({ children }: { children: ReactNode }) {
  const { projects, add, open, error, notify } = useStudio()
  const [idea, set] = useState('')
  const [pictures, choose] = useState<Asset[]>([])
  const [busy, wait] = useState(false)
  const lock = useRef(false)
  const last = projects.find((p) => !p.archived)
  const start = async () => {
    if (lock.current) return
    const name = idea.trim().split('\n')[0].replace(/^#+/, '').trim().slice(0, 32)
    const p = fresh(name || pictures[0]?.name || bi('未命名项目', 'Untitled project'))
    p.script = idea.trim()
    p.assets = pictures
    p.cards = pictures.map((a) => card('character', a))
    let longScript = false
    if (p.script.split(/\n+/).filter((v) => v.trim()).length > 1) {
      const board = splitScript(p.script)
      if (board.length <= 1500) p.shots = board.map((s) => ({ ...s, cards: p.cards?.map((c) => c.id) }))
      else longScript = true
    }
    lock.current = true
    wait(true)
    try {
      if (longScript)
        notify(
          bi(
            '超过 1500 镜，只导入剧本，请分集拆分。',
            'Importing the script only. Split more than 1,500 shots into separate episodes.'
          )
        )
      await add(p, 'canvas')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  const load = async (files: File[]) => {
    if (lock.current) return
    if (pictures.length + files.length > 6)
      return error(
        bi(
          '最多可带入 6 张参考图，进入项目后可继续添加。',
          'Start with up to six images. Add more inside the project.'
        )
      )
    lock.current = true
    wait(true)
    try {
      const media: Asset[] = []
      for (const f of files) {
        const a = await inspect(f, f.name)
        if (a.kind !== 'image') throw Error(bi('请选择图片。', 'Choose an image.'))
        media.push(a)
      }
      choose((old) => [...old, ...media])
    } catch (e) {
      error(e)
    } finally {
      wait(false)
      lock.current = false
    }
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      void start()
    }
  }
  return (
    <div className="launch">
      <section className="composer">
        <div className="editorial-kicker">
          <span /> CATA STUDIO
        </div>
        <h1>
          {bi('今天，想拍点什么', 'What will you create')}
          <span>?</span>
        </h1>
        <div className="compose-box">
          <textarea
            maxLength={60000}
            aria-label={bi('创作想法', 'Story idea')}
            value={idea}
            onChange={(e) => set(e.target.value)}
            onKeyDown={keys}
            placeholder={bi(
              '写下一个想法，或粘贴多段剧本，按段落生成分镜…',
              'Write an idea, or paste a script to turn each paragraph into a shot…'
            )}
          />
          {!!pictures.length && (
            <div className="mini-stills">
              {pictures.map((a) => (
                <button
                  key={a.id}
                  disabled={busy}
                  aria-label={bi('移除 ', 'Remove ') + a.name}
                  onClick={() => choose(pictures.filter((o) => o.id !== a.id))}
                >
                  <Thumb a={a} />
                  <X />
                </button>
              ))}
            </div>
          )}
          <div className="row">
            <ImportButton
              accept="image/png,image/jpeg,image/webp"
              onFiles={load}
              klass="btn ghost small"
              title={bi('添加参考图', 'Add reference images')}
            >
              <ImagePlus />
              {bi('参考图', 'References')}
            </ImportButton>
            <span className="grow" />
            {idea.length > 0 && (
              <small className="idea-meta" aria-live="polite">
                {idea.split(/\n+/).filter((v) => v.trim()).length}
                {bi(' 段', ' paragraphs')}
              </small>
            )}
            <button className="btn solid" onClick={() => void start()} disabled={busy}>
              {busy ? <Loader className="spin" /> : <Layers />}
              {bi('进入画布', 'Open canvas')}
              <ArrowRight />
            </button>
          </div>
        </div>
        <div className="resume-row">
          {last ? (
            <button onClick={() => open(last, resumeTab(last))}>
              <FileVideo />
              <span>{bi('继续创作', 'Resume')}</span>
              <b className="truncate">{last.name}</b>
              <ArrowUpRight />
            </button>
          ) : (
            <span>
              <HardDrive />
              {bi('项目保存在当前浏览器，可随时导出。', 'Projects stay in this browser. Export at any time.')}
            </span>
          )}
        </div>
        {children}
      </section>
      <aside className="daily-panel">
        <Bulletin />
        <PricePreview />
      </aside>
    </div>
  )
}
export function OriginalFilm() {
  const { dialog, editSample } = useStudio()
  return (
    <section className="hero" aria-label={bi('原创样片 · 雾岛来信', 'Original film · The Letter Run')}>
      <img
        className="hero-art"
        src="/demo/hero.webp"
        alt={bi(
          '黄围巾飞行员阿岚拿着航空信，机械燕子皮普站在驾驶舱边',
          'Lan, in a yellow scarf, holds a letter beside Pip in her cockpit'
        )}
        loading="lazy"
      />
      <div className="hero-haze" />
      <div className="hero-body">
        <div className="eyebrow">
          <span className="seed" /> CATA ORIGINAL <i /> 00:30
        </div>
        <h2>{bi('雾岛来信', 'The Letter Run')}</h2>
        <p>{bi('灯塔闪两下，就说明信收到了。', 'Two flashes from the lighthouse mean the letter arrived.')}</p>
        <div className="row">
          <button
            aria-label={bi('播放样片', 'Play film')}
            className="btn white"
            onClick={() => dialog({ kind: 'player' })}
          >
            <Play fill="currentColor" />
            {bi('播放样片', 'Play film')}
          </button>
          <button className="btn glass" onClick={() => void editSample('board')}>
            <Clapperboard />
            {bi('打开样片项目', 'Open demo')}
          </button>
        </div>
      </div>
      <button
        className="recipe-link"
        aria-label={bi('制作笔记与提示词', 'Production notes and prompts')}
        title={bi('制作笔记与提示词', 'Production notes and prompts')}
        onClick={() => dialog({ kind: 'recipe' })}
      >
        <BookOpen />
        <span>{bi('制作笔记', 'Notes')}</span>
      </button>
    </section>
  )
}
