import { bi } from './i18n'
import { SectionBar } from './episodes'
import { outputName, span, windowClips } from './series'
import { tr } from './i18n'
import { useState, useRef, useEffect, useMemo } from 'react'
import {
  Play,
  Pause,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Scissors,
  Undo2,
  Redo2,
  ArrowDownToLine,
  MoveRight,
  Volume2,
  VolumeX,
  Film,
  Plus,
  Music2,
  X,
} from 'lucide-react'
import { Thumb, useAsset, useStudio, Waves } from './ui'
import { AddMedia } from './studio'
import { type Project, type Asset, type Clip, duration, time, clamp, clip, download, pad, uid } from './model'
type Edit = Pick<Project, 'clips' | 'track' | 'gain'>
export function Cut({ p }: { p: Project }) {
  const { change, error, notify, open, sectionId } = useStudio()
  const { clips, track, gain } = p
  const [selected, select] = useState(0)
  const [head, setHead] = useState(0)
  const [playing, play] = useState(false)
  const [busy, setBusy] = useState<number | null>(null)
  const [view, choose] = useState('all')
  const [token, refresh] = useState(0)
  const abort = useRef<AbortController | null>(null)
  const video = useRef<HTMLVideoElement>(null),
    audio = useRef<HTMLAudioElement>(null)
  const headRef = useRef(0)
  const undo = useRef<Edit[]>([]),
    redo = useRef<Edit[]>([])
  const total = duration(clips)
  const selectedSection = p.sections?.find((s) => s.id === sectionId && s.mode === 'time')
  const section = selectedSection?.mode === 'time' && span(p, selectedSection).valid ? selectedSection : null
  const rangeStart = section?.start ?? 0,
    rangeEnd = section?.end ?? total
  const index = Math.min(selected, Math.max(0, clips.length - 1))
  const c = clips[index]
  const base = duration(clips.slice(0, index))
  const data = useMemo(() => new Map(p.assets.map((a) => [a.id, a])), [p.assets])
  const a = c && data.get(c.asset)
  const src = useAsset(a)
  const next = useAsset(data.get(clips[index + 1]?.asset))
  const backing = useAsset(data.get(track))
  const filtered = p.assets.filter((x) => view === 'all' || x.kind === view)
  function seek(n: number, t: number, run = false) {
    const pos = clamp(t, 0, duration(clips))
    select(Math.max(0, n))
    setHead(pos)
    headRef.current = pos
    play(run)
    refresh((k) => k + 1)
  }
  function jump(t: number, run = false) {
    let span = 0
    let i = clips.findIndex((c) => {
      span += c.end - c.start
      return t < span - 0.0001
    })
    if (i < 0) i = Math.max(0, clips.length - 1)
    seek(i, t, run)
  }
  useEffect(() => {
    jump(rangeStart)
  }, [section?.id, rangeStart])
  function current(): Edit {
    return { clips, track, gain }
  }
  function reset(row: Edit, n: number) {
    const first = clamp(n, 0, Math.max(0, row.clips.length - 1))
    const pos = duration(row.clips.slice(0, first))
    change(row)
    play(false)
    select(first)
    setHead(pos)
    headRef.current = pos
    refresh((x) => x + 1)
  }
  function apply(patch: Partial<Edit>, n = index) {
    undo.current = [...undo.current.slice(-49), current()]
    redo.current = []
    reset({ ...current(), ...patch }, n)
  }
  function history(back: boolean) {
    const old = (back ? undo : redo).current.pop()
    if (!old) return
    ;(back ? redo : undo).current.push(current())
    reset(old, index)
  }
  function add(x: Asset) {
    if (x.kind === 'audio') apply({ track: x.id })
    else apply({ clips: [...clips, clip(x)] }, clips.length)
  }
  function patch(change: Partial<Clip>) {
    apply({ clips: clips.map((x, i) => (i === index ? { ...x, ...change } : x)) })
  }
  function move(n: number, to: number) {
    if (to === n || to < 0 || to >= clips.length) return
    const edited = clips.slice()
    const [item] = edited.splice(n, 1)
    edited.splice(to, 0, item)
    apply({ clips: edited }, to)
  }
  const elapsed = head - base
  const splitOK = !!c && elapsed >= 0.1 && c.end - c.start - elapsed >= 0.1
  function split() {
    if (!splitOK) return
    const point = c.start + elapsed
    const edited = clips.slice()
    edited.splice(index, 1, { ...c, end: point }, { ...c, id: uid(), start: point })
    apply({ clips: edited }, index + 1)
  }
  function toggle() {
    if (!clips.length) return
    if (playing) play(false)
    else jump(head >= rangeEnd - 0.012 || head < rangeStart ? rangeStart : head, true)
  }
  useEffect(
    () => () => {
      abort.current?.abort()
    },
    []
  )
  useEffect(() => {
    if (audio.current) audio.current.volume = gain
  }, [gain, backing])
  useEffect(() => {
    const v = video.current,
      music = audio.current
    let dead = false,
      raf = 0,
      started = 0,
      last = 0
    const start = clamp(headRef.current - base, 0, c ? c.end - c.start : 0)
    if (!a || !c || !src) return
    const length = c.end - c.start
    const tick = () => {
      if (dead) return
      const t = v ? Math.max(0, v.currentTime - c.start) : start + (performance.now() - started) / 1000
      if (section && base + t >= rangeEnd - 0.008) {
        play(false)
        headRef.current = rangeEnd
        setHead(rangeEnd)
        return
      }
      if (t >= length - 0.009 || v?.ended) {
        if (index === clips.length - 1) {
          setHead(total)
          headRef.current = total
          play(false)
        } else seek(index + 1, base + length, true)
        return
      }
      const absolute = base + t
      if (
        music &&
        music.readyState >= 1 &&
        absolute < music.duration &&
        Math.abs(music.currentTime - absolute) > 0.125
      )
        music.currentTime = absolute
      headRef.current = absolute
      if (performance.now() - last > 28) {
        last = performance.now()
        setHead(absolute)
      }
      raf = requestAnimationFrame(tick)
    }
    const startPreview = async () => {
      try {
        if (v) {
          v.muted = c.muted
          v.currentTime = Math.max(c.start, Math.min(c.end - 1 / 30, c.start + start))
        }
        if (!playing) return
        if (v) await v.play()
        if (dead) {
          return
        }
        if (music && backing) {
          music.volume = gain
          const stamp = base + start
          if (!Number.isFinite(music.duration) || stamp < music.duration) {
            music.currentTime = stamp
            await music.play()
          }
        }
        if (dead) return
        started = performance.now()
        raf = requestAnimationFrame(tick)
      } catch {
        if (!dead) {
          play(false)
          error(tr('预览无法播放，请检查素材或点播放重试。'))
        }
      }
    }
    if (!v || v.readyState >= 1) void startPreview()
    else v.addEventListener('loadedmetadata', startPreview, { once: true })
    return () => {
      dead = true
      cancelAnimationFrame(raf)
      v?.removeEventListener('loadedmetadata', startPreview)
      v?.pause()
      music?.pause()
    }
  }, [playing, token, src, backing, c, index, rangeEnd, section])
  useEffect(() => {
    if (!playing) return
    const el = document.querySelector('.strip button.active')
    if (el && el.parentElement) {
      const parent = el.parentElement,
        box = el.getBoundingClientRect(),
        outer = parent.getBoundingClientRect()
      if (box.right > outer.right || box.left < outer.left) parent.scrollLeft += box.left - outer.left
    }
  }, [playing, index])
  async function exportTake() {
    if (!clips.length || busy !== null) return
    play(false)
    setBusy(0)
    const job = new AbortController()
    abort.current = job
    try {
      const renderer = await import('./export')
      const output = section ? { ...p, clips: windowClips(clips, rangeStart, rangeEnd) } : p
      const { file, ext } = await renderer.render(output, job.signal, setBusy, rangeStart)
      if (!job.signal.aborted) {
        download(file, outputName(p) + (section ? ' - ' + section.name : '') + tr('-试剪.') + ext)
        notify(tr('已导出 720p · ') + ext.toUpperCase() + tr('，共 ') + time(duration(output.clips), true))
      }
    } catch (e) {
      if (!job.signal.aborted) error(e)
    } finally {
      abort.current = null
      setBusy(null)
    }
  }
  function trim(field: 'start' | 'end', v: number) {
    if (!c || !a || !Number.isFinite(v)) return
    const n =
      field === 'start'
        ? clamp(v, 0, c.end - 0.1)
        : clamp(v, c.start + 0.1, a.kind === 'image' ? 60 : a.seconds)
    if (n !== c[field]) patch({ [field]: n })
  }
  const inRange = useMemo(
    () => new Set(section ? windowClips(clips, rangeStart, rangeEnd).map((x) => x.id) : []),
    [clips, rangeStart, rangeEnd, section]
  )
  const drag = useRef(-1)
  return (
    <section className="cut">
      <header className="contextual row">
        <h2>{tr('试剪台')}</h2>
        <small>
          {clips.length} {tr('片段　·')}
          {time(total, true)}
        </small>
        <span className="grow" />
        <button
          className="icon"
          aria-label={tr('撤销')}
          title={tr('撤销')}
          disabled={!undo.current.length}
          onClick={() => history(true)}
        >
          <Undo2 />
        </button>
        <button
          className="icon"
          aria-label={tr('重做')}
          title={tr('重做')}
          disabled={!redo.current.length}
          onClick={() => history(false)}
        >
          <Redo2 />
        </button>
        <button
          className="btn solid small"
          onClick={() => void exportTake()}
          disabled={!clips.length || busy !== null || (!!selectedSection && !section)}
        >
          <ArrowDownToLine />
          {selectedSection ? bi('导出选段', 'Export range') : tr('导出视频')}
        </button>
      </header>
      <SectionBar p={p} view="cut" at={head} onMark={() => play(false)} />
      {busy !== null && (
        <div className="rendering row">
          <strong>
            {tr('本机合成')} {busy}%
          </strong>
          <progress value={busy} max={100} />
          <button className="btn outline small" onClick={() => abort.current?.abort()}>
            {tr('取消')}
          </button>
        </div>
      )}
      <div className="panel suite">
        <aside className="bin">
          <div className="row">
            <select aria-label={tr('筛选试剪素材')} value={view} onChange={(e) => choose(e.target.value)}>
              <option value="all">{tr('全部素材')}</option>
              <option value="video">{tr('视频')}</option>
              <option value="image">{tr('图片')}</option>
              <option value="audio">{tr('声音')}</option>
            </select>
            <span className="grow" />
            <AddMedia p={p} compact onDone={() => choose('all')} />
          </div>
          <div className="bin-list">
            {filtered.map((x) => (
              <button
                key={x.id}
                title={tr('加入 ') + x.name}
                aria-label={tr('加入 ') + x.name}
                onClick={() => add(x)}
              >
                <div className="media">
                  <Thumb a={x} />
                  <span className="plus">
                    <Plus />
                  </span>
                </div>
                <small className="truncate">{x.name}</small>
              </button>
            ))}
            {!filtered.length && (
              <p className="muted">{tr('可导入自己的画面和声音，或在分镜页选择「送去试剪」。')}</p>
            )}
          </div>
        </aside>
        <div className="monitor-wrap">
          <div className="monitor" onClick={toggle}>
            {a ? (
              a.kind === 'image' ? (
                <img src={src} alt={a.name} />
              ) : (
                <video
                  key={c.id}
                  ref={video}
                  src={src}
                  playsInline
                  preload="auto"
                  onError={() => {
                    if (src) {
                      play(false)
                      error(tr('未能载入这个片段。'))
                    }
                  }}
                />
              )
            ) : (
              <div className="empty">
                <Film />
                <h3>{tr('选择素材加入时间线')}</h3>
                <button className="btn glass small" onClick={() => open(p, 'board')}>
                  {tr('去分镜表')}
                  <MoveRight />
                </button>
              </div>
            )}
            {a && !playing && (
              <span className="previewPlay">
                <Play fill="currentColor" />
              </span>
            )}
          </div>
          {backing && <audio src={backing} ref={audio} preload="auto" />}
          {next && data.get(clips[index + 1]?.asset)?.kind === 'video' && (
            <video muted playsInline preload="auto" hidden src={next} />
          )}
          <div className="transport row">
            <button className="icon" aria-label={tr('回到开头')} disabled={!c} onClick={() => jump(rangeStart)}>
              <SkipBack />
            </button>
            <button
              className="icon"
              aria-label={playing ? tr('暂停试剪') : tr('播放试剪')}
              onClick={toggle}
              disabled={!c}
            >
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <span>{time(head, true)}</span>
            <input
              type="range"
              aria-label={tr('播放位置')}
              min={rangeStart}
              max={rangeEnd || 1}
              step=".01"
              disabled={!clips.length}
              value={head}
              onChange={(e) => jump(Number(e.target.value))}
            />
            <span>{time(rangeEnd, true)}</span>
          </div>
        </div>
        <div className="timeline">
          <div className="row clip-controls">
            <span className="truncate">{a ? pad(index + 1) + '  ' + a.name : tr('时间线')}</span>
            {a && c && (
              <>
                <span className="grow" />
                {a.kind === 'video' && (
                  <label>
                    {tr('入点')}
                    <input
                      type="number"
                      key={c.id + 'in' + c.start}
                      min="0"
                      max={c.end - 0.1}
                      step=".1"
                      defaultValue={+c.start.toFixed(3)}
                      onBlur={(e) => {
                        trim('start', +e.target.value)
                        e.target.value = String(+clamp(+e.target.value, 0, c.end - 0.1).toFixed(3))
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                      }}
                    />
                  </label>
                )}
                <label>
                  {a.kind === 'image' ? tr('时长') : tr('出点')}
                  <input
                    type="number"
                    key={c.id + 'out' + c.end}
                    min={c.start + 0.1}
                    max={a.seconds || 60}
                    step=".1"
                    defaultValue={+(a.kind === 'image' ? c.end - c.start : c.end).toFixed(3)}
                    onBlur={(e) => {
                      const v = +e.target.value + (a.kind === 'image' ? c.start : 0)
                      trim('end', v)
                      e.target.value = String(
                        +(
                          clamp(v, c.start + 0.1, a.seconds || 60) - (a.kind === 'image' ? c.start : 0)
                        ).toFixed(3)
                      )
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                </label>
                <button
                  className="icon"
                  aria-label={tr('左移')}
                  title={tr('左移')}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="icon"
                  aria-label={tr('右移')}
                  title={tr('右移')}
                  disabled={index === clips.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ChevronRight />
                </button>
                <button
                  className="icon"
                  aria-label={tr('切开片段')}
                  title={tr('在播放头处切开')}
                  disabled={!splitOK}
                  onClick={split}
                >
                  <Scissors />
                </button>
                {a.kind === 'video' && !a.demo && (
                  <button className="icon" title={tr('片段静音')} onClick={() => patch({ muted: !c.muted })}>
                    {c.muted ? <VolumeX /> : <Volume2 />}
                  </button>
                )}
                <button
                  className="icon danger"
                  aria-label={tr('移除片段')}
                  title={tr('移除片段')}
                  onClick={() => apply({ clips: clips.filter((x) => x.id !== c.id) })}
                >
                  <Trash2 />
                </button>
              </>
            )}
          </div>
          <div className="strip">
            {clips.map((x, n) => (
              <button
                key={x.id}
                className={
                  (n === index ? 'active' : '') + (section && !inRange.has(x.id) ? ' outside-range' : '')
                }
                style={{ flexGrow: x.end - x.start, flexBasis: clamp((x.end - x.start) * 31, 65, 190) }}
                draggable
                onDragStart={() => (drag.current = n)}
                onDragEnd={() => (drag.current = -1)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  if (drag.current >= 0) move(drag.current, n)
                }}
                onClick={() => seek(n, duration(clips.slice(0, n)))}
              >
                <Thumb a={data.get(x.asset)!} local />
                <b>{pad(n + 1)}</b>
                <small>{+(x.end - x.start).toFixed(2)}s</small>
                {n === index && <i style={{ left: clamp((elapsed / (x.end - x.start)) * 100, 0, 99) + '%' }} />}
              </button>
            ))}
            {!clips.length && <span>{tr('点素材缩略图添加片段，拖动可调整顺序')}</span>}
          </div>
          <div className="soundbar row">
            <Music2 />
            <select
              aria-label={tr('背景音轨')}
              value={track}
              onChange={(e) => apply({ track: e.target.value })}
            >
              <option value="">{tr('无背景音轨')}</option>
              {p.assets
                .filter((x) => x.kind === 'audio')
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
            {track ? (
              <>
                <Waves />
                <Volume2 />
                <input
                  type="range"
                  aria-label={tr('音轨音量')}
                  min={0}
                  max={1}
                  step=".01"
                  value={gain}
                  onChange={(e) => change({ gain: +e.target.value })}
                />
                <small>{Math.round(gain * 100)}%</small>
                <button className="icon" title={tr('取消音轨')} onClick={() => apply({ track: '' })}>
                  <X />
                </button>
              </>
            ) : (
              <span className="muted">{tr('选择声音，或从素材中添加')}</span>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
