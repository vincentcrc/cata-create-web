import {
  type Project,
  type Episode,
  type EpisodeData,
  type Section,
  type Patch,
  type Clip,
  duration,
  time,
  uid,
  pad,
  markdown,
} from './model'
import { bi } from './i18n'

export const episodeRows = (p: Project): Episode[] => p.episodes ?? [{ id: 'first', name: '' }]
export const activeEpisode = (p: Project) => episodeRows(p).find((r) => !r.data)!
export const episodeIndex = (p: Project) => episodeRows(p).findIndex((r) => !r.data)
export const epLabel = (index: number) => bi('第 ' + (index + 1) + ' 集', 'Ep. ' + (index + 1))
export const episodeName = (p: Project) =>
  p.episodes ? [epLabel(episodeIndex(p)), activeEpisode(p).name].filter(Boolean).join(' · ') : ''
export const outputName = (p: Project) => [p.name, episodeName(p)].filter(Boolean).join(' - ')
function episodeData({
  script,
  brief,
  shots,
  clips,
  track,
  gain,
  positions,
  sections,
}: EpisodeData): EpisodeData {
  return { script, brief, shots, clips, track, gain, positions, sections }
}
export function activate(p: Project, id: string, rows = episodeRows(p)): Patch {
  const next = rows.find((r) => r.id === id)
  if (!next) throw Error(bi('找不到此集', 'Episode not found'))
  const episodes = rows.map((r) =>
    r.id === id ? { id, name: r.name } : r.data ? r : { ...r, data: episodeData(p) }
  )
  return { ...episodeData(next.data || p), episodes }
}
export function createEpisode(p: Project, name: string, copy: boolean): Patch {
  const data: EpisodeData = copy
    ? structuredClone(episodeData(p))
    : { script: '', brief: '', shots: [], clips: [], track: '', gain: 1 }
  if (copy) {
    const map = new Map(data.shots.map((s) => [s.id, uid()]))
    data.shots.forEach((s) => {
      s.id = map.get(s.id)!
    })
    data.clips.forEach((c) => {
      c.id = uid()
    })
    data.sections = data.sections?.map((s) =>
      s.mode === 'time'
        ? { ...s, id: uid() }
        : { ...s, id: uid(), first: map.get(s.first) || '', last: map.get(s.last) || '' }
    )
    if (data.positions)
      data.positions = Object.fromEntries(
        Object.entries(data.positions).map(([k, v]) => [
          k.startsWith('s:') ? 's:' + (map.get(k.slice(2)) || k.slice(2)) : k,
          v,
        ])
      )
  }
  const row = { id: uid(), name, data }
  return activate(p, row.id, [...episodeRows(p), row])
}
export function otherUsage(p: Project, check: (d: EpisodeData) => boolean) {
  return episodeRows(p).flatMap((row, i) => (row.data && check(row.data) ? [epLabel(i)] : []))
}
export function span(p: EpisodeData, s: Section) {
  if (s.mode === 'time')
    return { start: s.start, end: s.end, valid: s.end <= duration(p.clips) + 0.00001, first: -1, last: -1 }
  const first = p.shots.findIndex((x) => x.id === s.first),
    last = p.shots.findIndex((x) => x.id === s.last)
  if (first < 0 || last < first) return { valid: false, start: 0, end: 0, first, last }
  const seconds = (n: number) => p.shots.slice(0, n).reduce((sum, v) => sum + v.seconds, 0)
  return { valid: true, start: seconds(first), end: seconds(last + 1), first, last }
}
export function describe(p: EpisodeData, s: Section) {
  const { valid, start, end, first, last } = span(p, s)
  if (s.mode === 'shots' && !valid) return bi('请重新指定镜头', 'Reset shot range')
  return (
    (s.mode === 'shots' ? bi('镜头 ', 'Shots ') + pad(first + 1) + '–' + pad(last + 1) + '  ·  ' : '') +
    time(start, true) +
    ' – ' +
    time(end, true)
  )
}
export function parseTime(text: string) {
  const m = text.trim().match(/^(?:(\d{1,5}):)?(?:(\d{1,2}):)?(\d{1,8}(?:\.\d{1,3})?)$/)
  if (!m || (m[1] && +m[3] >= 60) || (m[2] && +m[2] >= 60)) return NaN
  return +(m[1] || 0) * (m[2] ? 3600 : 60) + +(m[2] || 0) * 60 + +m[3]
}
// Return independent trim values. Original clips and source media are never modified.
export function windowClips(clips: Clip[], start: number, end: number): Clip[] {
  let cursor = 0
  return clips.flatMap((c) => {
    const at = cursor
    cursor += c.end - c.start
    const left = Math.max(at, start),
      right = Math.min(cursor, end)
    return right - left > 1e-6 ? [{ ...c, start: c.start + (left - at), end: c.start + (right - at) }] : []
  })
}
export function screenplay(p: Project, all = false) {
  const rows = episodeRows(p)
  return rows
    .flatMap((row, i) => {
      if (row.data && !all) return []
      const data = row.data || p
      const label = p.episodes ? [p.name, epLabel(i), row.name].filter(Boolean).join(' · ') : p.name
      return [
        markdown({ ...p, ...data, name: label }) +
          (data.sections?.length
            ? '\n## ' +
              bi('片段目录', 'Sections') +
              '\n\n' +
              data.sections.map((s) => '- ' + s.name + ' · ' + describe(data, s)).join('\n') +
              '\n'
            : ''),
      ]
    })
    .join('\n---\n\n')
}
