import { useRef, useEffect } from 'react'
import type { Project, Patch } from './model'

type Entry = { before: Patch; after: Patch; field: string; time: number }
type RecordState = { rev: number; past: Entry[]; future: Entry[] }

// Only retain the fields touched by this canvas. An outside edit invalidates
// the history so a browser review, another view or an agent cannot be undone by accident.
export function useCanvasHistory(p: Project, save: (patch: Patch) => void) {
  const source = useRef(p)
  const history = useRef<RecordState>({ rev: p.rev, past: [], future: [] })
  source.current = p
  const current = history.current
  const canUndo = current.rev === p.rev && current.past.length > 0
  const canRedo = current.rev === p.rev && current.future.length > 0
  const record = (next: Patch, field = '') => {
    const before = source.current,
      state = history.current
    if (state.rev !== before.rev) {
      state.past = []
      state.future = []
    }
    const last = state.past.at(-1),
      time = Date.now()
    if (!state.future.length && last && field && field === last.field && time - last.time < 700) {
      last.after = next
      last.time = time
    } else {
      const fields = Object.keys(next) as (keyof Patch)[]
      state.past.push({
        before: Object.fromEntries(fields.map((k) => [k, before[k]])),
        after: next,
        field,
        time,
      })
      if (state.past.length > 30) state.past.shift()
    }
    state.future = []
    state.rev = before.rev + 1
    save(next)
  }
  const restore = (redo: boolean) => {
    const state = history.current
    if (source.current.rev !== state.rev) return
    const row = (redo ? state.future : state.past).pop()
    if (!row) return
    row.field = ''
    if (redo) state.past.push(row)
    else state.future.push(row)
    state.rev++
    save(redo ? row.after : row.before)
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.isComposing || e.altKey || document.querySelector('dialog[open]'))
        return
      if ((e.target as Element)?.closest?.('textarea,input,select,[contenteditable=true]')) return
      const key = e.key.toLowerCase()
      if (key === 'z' || (key === 'y' && !e.shiftKey)) {
        e.preventDefault()
        restore(e.shiftKey || key === 'y')
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  return { record, canUndo, canRedo, undo: () => restore(false), redo: () => restore(true) }
}
