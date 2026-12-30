import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Check,
  Copy,
  Film,
  Layers3,
  ListVideo,
  Plus,
  Scissors,
  SquarePen,
  Trash2,
  Clock3,
  Clapperboard,
} from 'lucide-react'
import { bi } from './i18n'
import { type Project, type Section, type Episode, type Tab, duration, time, pad, uid } from './model'
import { Modal, useStudio } from './ui'
import {
  activeEpisode,
  activate,
  createEpisode,
  describe,
  episodeRows,
  epLabel,
  episodeName,
  parseTime,
  span,
} from './series'

export function EpisodeButton({ p }: { p: Project }) {
  const { dialog } = useStudio()
  const title = bi('分集与分段', 'Episodes & sections')
  return (
    <button
      type="button"
      className="episode-button"
      title={title}
      aria-label={title}
      aria-haspopup="dialog"
      onClick={() => dialog({ kind: 'episodes' })}
    >
      <Layers3 />
      <span className="truncate">{episodeName(p) || bi('分集 / 分段', 'Episodes & sections')}</span>
      <ChevronDown />
    </button>
  )
}
type Edit = { type: 'add' | 'copy' | 'rename'; row?: Episode } | { type: 'section'; item?: Section }
export function Episodes({ p, at }: { p: Project; at?: number }) {
  const { change, open, dialog, notify, tab } = useStudio()
  const rows = episodeRows(p),
    current = activeEpisode(p),
    n = rows.indexOf(current) === -1 ? 0 : rows.indexOf(current)
  const [edit, setEdit] = useState<Edit | undefined>(at !== undefined ? { type: 'section' } : undefined)
  const [text, setText] = useState('')
  const [issue, setIssue] = useState('')
  const begin = (v?: Edit) => {
    setEdit(v)
    setIssue('')
    setText(
      v?.type === 'rename'
        ? v.row?.name || ''
        : v?.type === 'copy' && current.name
          ? current.name.slice(0, 108) + bi(' 副本', ' copy')
          : ''
    )
  }
  const goTo = (r: Episode, i: number, leave = false) => {
    if (r.data) {
      change(activate(p, r.id))
      notify(bi('已切换至', 'Switched to ') + epLabel(i))
    }
    if (leave) {
      open(p, tab)
    } else begin()
  }
  const move = (i: number, offset: number) => {
    const next = rows.slice()
    const [r] = next.splice(i, 1)
    next.splice(i + offset, 0, r)
    change({ episodes: next })
    begin()
    notify(bi('已调整集序', 'Episode order updated'))
  }
  const remove = () => {
    const next = rows.filter((r) => r.id !== current.id)
    dialog({
      kind: 'confirm',
      risk: true,
      cta: bi('删除此集', 'Delete episode'),
      message: bi(
        '删除「' + episodeName(p) + '」的剧本、分镜、分段和试剪？共享设定与素材会保留。此操作不能撤销。',
        'Delete the script, shots, sections and cut for ' +
          episodeName(p) +
          '? Shared assets and notes stay. This cannot be undone.'
      ),
      action: () => {
        change(activate(p, next[Math.min(n, next.length - 1)].id, next))
        open(p, tab)
        notify(bi('已删除此集', 'Episode deleted'))
      },
    })
  }
  const total = duration(p.clips),
    sections = p.sections || []
  const head = typeof at === 'number' ? Math.min(at, total) : undefined
  const saveName = (kind: 'rename' | 'add' | 'copy') => {
    const name = text.trim()
    if (kind === 'rename') {
      change({ episodes: rows.map((r) => (r.id === current.id ? { ...r, name } : r)) })
      notify(bi('已更新集名', 'Episode renamed'))
    } else {
      if (rows.length >= 500) return setIssue(bi('每个项目最多 500 集', 'Up to 500 episodes per project'))
      change(createEpisode(p, name, kind === 'copy'))
      notify(epLabel(rows.length) + bi(' 已创建', ' created'))
      open(p, kind === 'add' ? 'write' : tab)
    }
    begin()
  }
  const removeSection = (s: Section) => {
    dialog({
      kind: 'confirm',
      cta: bi('移除分段', 'Remove section'),
      message: bi(
        '移除分段标记「' + s.name + '」？镜头与剪辑不会删除。',
        'Remove the marker “' + s.name + '”? Your shots and clips will stay.'
      ),
      action: () => {
        change({ sections: sections.filter((v) => v.id !== s.id) })
        notify(bi('已移除分段标记', 'Section marker removed'))
      },
    })
  }
  return (
    <Modal
      title={bi('分集与分段', 'Episodes & sections')}
      style="episode-modal"
      onClose={() => (edit && at === undefined ? begin() : dialog(null))}
    >
      <div className="episode-manager scroll">
        <aside>
          <div className="ep-side-head">
            <h3>
              {bi('全部分集', 'Episodes')} <small>{rows.length}</small>
            </h3>
            <button
              className="icon"
              aria-label={bi('新建分集', 'Add episode')}
              title={bi('新建分集', 'Add episode')}
              onClick={() => begin({ type: 'add' })}
            >
              <Plus />
            </button>
          </div>
          <div className="ep-list">
            {rows.map((r, i) => {
              const selected = current.id === r.id,
                body = r.data || p
              return (
                <button
                  key={r.id}
                  className={'ep-row' + (selected ? ' is-current' : '')}
                  aria-pressed={selected}
                  onClick={() => goTo(r, i)}
                >
                  <span className="ep-idx">{pad(i + 1)}</span>
                  <span>
                    <b className="truncate">{r.name || epLabel(i)}</b>
                    <small>
                      {body.shots.length}
                      {bi(' 镜', ' shots')} · {time(duration(body.clips), true)}
                    </small>
                  </span>
                  {selected ? <Check /> : <ChevronRight />}
                </button>
              )
            })}
          </div>
          <button className="btn outline small ep-new" onClick={() => begin({ type: 'add' })}>
            <Plus />
            {bi('新建一集', 'New episode')}
          </button>
        </aside>
        <div className="ep-content">
          {edit ? (
            edit.type === 'section' ? (
              <SectionEditor
                key={edit.item?.id || 'create'}
                p={p}
                existing={edit.item}
                head={head}
                close={() => (at === undefined ? begin() : dialog(null))}
                save={(s) => {
                  const next = edit.item ? sections.map((v) => (v.id === s.id ? s : v)) : [...sections, s]
                  change({ sections: next })
                  notify(bi('分段已保存', 'Section saved'))
                  if (at !== undefined) open(p, 'cut', s.id)
                  begin()
                }}
              />
            ) : (
              <form
                className="ep-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  saveName(edit.type)
                }}
              >
                <h3>
                  {edit.type === 'rename'
                    ? bi('修改集名', 'Rename episode')
                    : edit.type === 'copy'
                      ? bi('复制当前集', 'Duplicate episode')
                      : bi('新建一集', 'New episode')}
                </h3>
                <p>
                  {edit.type === 'copy'
                    ? bi(
                        '复制剧本、分镜、试剪和分段。之后可以分别编辑。',
                        'Copy the script, shots, cut and sections for independent editing.'
                      )
                    : edit.type === 'add'
                      ? bi(
                          '从空白剧本开始，共用本项目的角色、世界观与素材。',
                          'Start with a blank script. Characters, world notes and assets are shared across this project.'
                        )
                      : bi(
                          '集序随列表调整，集名可以留空。',
                          'Numbers follow list order. The title is optional.'
                        )}
                </p>
                <label>
                  {bi('集名', 'Episode title')}
                  <input
                    autoFocus
                    value={text}
                    placeholder={epLabel(edit.type === 'rename' ? n : rows.length)}
                    maxLength={120}
                    onChange={(e) => setText(e.target.value)}
                  />
                </label>
                {issue && <p role="alert">{issue}</p>}
                <div className="row">
                  <button className="btn outline" type="button" onClick={() => begin()}>
                    {bi('取消', 'Cancel')}
                  </button>
                  <button className="btn solid" type="submit">
                    <Check />
                    {edit.type === 'rename'
                      ? bi('保存集名', 'Save title')
                      : bi('创建并打开', 'Create and open')}
                  </button>
                </div>
              </form>
            )
          ) : (
            <>
              <header className="ep-title">
                <div>
                  <small>{p.name}</small>
                  <h3>{[epLabel(n), current.name].filter(Boolean).join(' · ')}</h3>
                </div>
                <div className="row">
                  {[
                    {
                      icon: SquarePen,
                      title: bi('修改集名', 'Rename episode'),
                      click: () => begin({ type: 'rename', row: current }),
                    },
                    {
                      icon: Copy,
                      title: bi('复制当前集', 'Duplicate episode'),
                      click: () => begin({ type: 'copy' }),
                    },
                    {
                      icon: ArrowUp,
                      title: bi('本集上移', 'Move episode up'),
                      click: () => move(n, -1),
                      disabled: n === 0,
                    },
                    {
                      icon: ArrowDown,
                      title: bi('本集下移', 'Move episode down'),
                      click: () => move(n, 1),
                      disabled: n === rows.length - 1,
                    },
                    {
                      icon: Trash2,
                      title: bi('删除此集', 'Delete episode'),
                      click: remove,
                      disabled: rows.length === 1,
                    },
                  ].map(({ icon: Icon, title, click, disabled }) => (
                    <button
                      key={title}
                      className="icon"
                      aria-label={title}
                      title={title}
                      onClick={click}
                      disabled={disabled}
                    >
                      <Icon />
                    </button>
                  ))}
                </div>
              </header>
              <div className="ep-metrics">
                <button onClick={() => open(p, 'write')}>
                  <SquarePen />
                  {bi('剧本', 'Script')}
                  <strong>
                    {p.script.trim().length} {bi('字', 'chars')}
                  </strong>
                </button>
                <button onClick={() => open(p, 'board')}>
                  <Clapperboard />
                  {bi('分镜', 'Shots')}
                  <strong>{p.shots.length}</strong>
                </button>
                <button onClick={() => open(p, 'cut')}>
                  <Scissors />
                  {bi('试剪', 'Cut')}
                  <strong>{time(total, true)}</strong>
                </button>
              </div>
              <div className="ep-side-head">
                <h3>{bi('片段目录', 'Sections')}</h3>
                <button
                  className="btn small outline"
                  onClick={() => begin({ type: 'section' })}
                  disabled={sections.length >= 2000}
                >
                  <Plus />
                  {bi('新建片段', 'New section')}
                </button>
              </div>
              {sections.length === 0 ? (
                <div className="ep-empty">
                  <Film />
                  <b>{bi('标出需要单独处理的一段', 'Mark a section to work on')}</b>
                  <p>
                    {bi(
                      '按镜头整理分镜，或标出时间范围单独预览、导出。原片不会被切开。',
                      'Group storyboard shots or set a time range to preview and export. Source clips stay intact.'
                    )}
                  </p>
                </div>
              ) : (
                <div className="ep-sections">
                  {sections.map((s) => {
                    const { valid } = span(p, s)
                    return (
                      <div key={s.id} className="ep-section">
                        <button
                          type="button"
                          className="ep-open"
                          onClick={() =>
                            valid
                              ? open(p, s.mode === 'shots' ? 'board' : 'cut', s.id)
                              : begin({ type: 'section', item: s })
                          }
                        >
                          {s.mode === 'shots' ? <ListVideo /> : <Clock3 />}
                          <span>
                            <b className="truncate">{s.name}</b>
                            <small className={valid ? '' : 'needs-check'}>
                              {describe(p, s)}
                              {!valid && s.mode === 'time' ? bi(' · 待补齐试剪', ' · Extend cut') : ''}
                            </small>
                          </span>
                          <ChevronRight />
                        </button>
                        <button
                          className="icon"
                          aria-label={bi('修改分段', 'Edit section') + ' ' + s.name}
                          onClick={() => begin({ type: 'section', item: s })}
                        >
                          <SquarePen />
                        </button>
                        <button
                          className="icon"
                          aria-label={bi('移除分段', 'Remove section') + ' ' + s.name}
                          onClick={() => removeSection(s)}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {!edit && (
        <footer className="actions">
          <span className="ep-shared">
            {bi('各集共用角色、世界观与素材', 'Shared cast, world notes and media')}
          </span>
          <span className="grow" />
          <button className="btn solid" onClick={() => goTo(current, n, true)}>
            {bi('继续创作', 'Continue editing')}
            <ChevronRight />
          </button>
        </footer>
      )}
    </Modal>
  )
}

function SectionEditor({
  p,
  existing,
  head,
  close,
  save,
}: {
  p: Project
  existing?: Section
  head?: number
  close: () => void
  save: (s: Section) => void
}) {
  const [name, title] = useState(existing?.name || '')
  const [mode, select] = useState(existing?.mode || (head !== undefined || !p.shots.length ? 'time' : 'shots'))
  const total = duration(p.clips)
  const initial =
    existing?.mode === 'time' ? existing.start : head !== undefined && total - head >= 0.1 ? head : 0
  const [left, setLeft] = useState(String(+initial.toFixed(3)))
  const [right, setRight] = useState(
    String(+(existing?.mode === 'time' ? existing.end : total || 5).toFixed(3))
  )
  const [first, setFirst] = useState(existing?.mode === 'shots' ? existing.first : p.shots[0]?.id || '')
  const [last, setLast] = useState(existing?.mode === 'shots' ? existing.last : p.shots.at(-1)?.id || '')
  const [problem, setProblem] = useState('')
  const start = parseTime(left),
    end = parseTime(right)
  const idx = p.shots.findIndex((v) => v.id === first),
    finish = p.shots.findIndex((v) => v.id === last)
  const make = () => {
    const row = {
      id: existing?.id || uid(),
      name: name.trim() || bi('片段 ', 'Section ') + pad((p.sections?.length || 0) + 1),
    }
    if (mode === 'time') {
      if (!Number.isFinite(start) || !Number.isFinite(end) || end - start < 0.09999 || end > 1e9)
        return setProblem(
          bi('请检查时间，结束位置需晚于开始至少 0.1 秒。', 'End time must be at least 0.1 s after the start.')
        )
      save({ ...row, mode, start, end })
    } else {
      if (idx < 0 || finish < idx)
        return setProblem(bi('请按顺序选择起始和结束镜头。', 'Choose the first and last shots in sequence.'))
      save({ ...row, mode, first, last })
    }
  }
  const options = p.shots.map((s, i) => (
    <option value={s.id} key={s.id}>
      {pad(i + 1)} · {(s.title || s.action || bi('未命名', 'Untitled')).slice(0, 28)}
    </option>
  ))
  return (
    <form
      className="ep-form"
      onSubmit={(e) => {
        e.preventDefault()
        make()
      }}
    >
      <h3>{existing ? bi('修改分段', 'Edit section') : bi('新建片段', 'New section')}</h3>
      <label>
        {bi('片段名', 'Section title')}
        <input
          autoFocus
          maxLength={120}
          value={name}
          onChange={(e) => title(e.target.value)}
          placeholder={bi('例如  穿过云层', 'e.g. Into the clouds')}
        />
      </label>
      <div className="ep-modes">
        {(['shots', 'time'] as const).map((m) => (
          <button
            type="button"
            key={m}
            disabled={m === 'shots' && !p.shots.length}
            aria-pressed={mode === m}
            onClick={() => {
              select(m)
              setProblem('')
            }}
          >
            {m === 'shots' ? (
              <>
                <ListVideo />
                {bi('按镜头', 'By shot')}
              </>
            ) : (
              <>
                <Clock3 />
                {bi('按时间', 'By time')}
              </>
            )}
          </button>
        ))}
      </div>
      {mode === 'time' ? (
        <>
          <div className="ep-pair">
            <label>
              {bi('开始时间', 'Start time')}
              <input value={left} placeholder="00:00.0" onChange={(e) => setLeft(e.target.value)} />
            </label>
            <label>
              {bi('结束时间', 'End time')}
              <input value={right} placeholder="00:05.0" onChange={(e) => setRight(e.target.value)} />
            </label>
          </div>
          <p>
            {bi('输入秒数或 分:秒。当前试剪 ', 'Use seconds or mm:ss. Current cut ') + time(total, true)}
            {end > total + 0.0001
              ? bi(
                  '。可以先规划，补齐时长后才能预览该段。',
                  '. You can plan ahead. Extend the cut before previewing.'
                )
              : ''}
          </p>
        </>
      ) : (
        <>
          <div className="ep-pair">
            <label>
              {bi('起始镜头', 'First shot')}
              <select value={first} onChange={(e) => setFirst(e.target.value)}>
                {idx < 0 && <option value={first}>—</option>}
                {options}
              </select>
            </label>
            <label>
              {bi('结束镜头', 'Last shot')}
              <select value={last} onChange={(e) => setLast(e.target.value)}>
                {finish < 0 && <option value={last}>—</option>}
                {options}
              </select>
            </label>
          </div>
          <p>
            {bi(
              '首尾镜头之间的内容都会包含在内，调整顺序后范围随之变化。',
              'Includes both endpoints and every shot between them, even after reordering.'
            )}
          </p>
        </>
      )}
      {problem && (
        <div className="warning" role="alert">
          {problem}
        </div>
      )}
      <div className="row">
        <button type="button" className="btn outline" onClick={close}>
          {bi('取消', 'Cancel')}
        </button>
        <button type="submit" className="btn solid">
          <Check />
          {bi('保存分段', 'Save section')}
        </button>
      </div>
    </form>
  )
}

export function SectionBar({
  p,
  view,
  at,
  onMark,
}: {
  p: Project
  view: Extract<Tab, 'board' | 'cut'>
  at?: number
  onMark?: () => void
}) {
  const { sectionId, open, dialog } = useStudio()
  const sections = p.sections?.filter((s) => s.mode === (view === 'board' ? 'shots' : 'time')) || []
  const focused = sections.find((s) => s.id === sectionId)
  const valid = focused && span(p, focused).valid
  if (!p.shots.length && !sections.length && view === 'board') return null
  return (
    <div className="section-bar">
      {sections.length > 0 && (
        <>
          <select
            aria-label={bi('切换片段', 'Switch section')}
            value={valid ? sectionId : ''}
            onChange={(e) => open(p, view, e.target.value)}
          >
            <option value="">
              {view === 'board' ? bi('全部镜头', 'All shots') : bi('完整时间线', 'Entire cut')}
            </option>
            {sections.map((s) => (
              <option key={s.id} value={s.id} disabled={!span(p, s).valid}>
                {s.name}
              </option>
            ))}
          </select>
          {valid && <span className="range-caption">{describe(p, focused)}</span>}
          {focused && !valid && (
            <span className="range-caption">{bi('范围已变化，请重新指定', 'Set the range again')}</span>
          )}
        </>
      )}
      <button
        className="text small"
        type="button"
        onClick={() => {
          onMark?.()
          dialog({ kind: 'episodes', at })
        }}
        disabled={at !== undefined && !p.clips.length}
      >
        <Plus />
        {view === 'cut' ? bi('从播放头标记', 'Mark from playhead') : bi('管理分段', 'Manage sections')}
      </button>
    </div>
  )
}
