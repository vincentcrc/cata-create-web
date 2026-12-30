import {
  type Project,
  type CardKind,
  type ReferenceCard,
  type Shot,
  type Task,
  type Tab,
  type Asset,
  shotText,
  uid,
  fresh,
} from './model'
import { bi } from './i18n'

export const cardKinds = ['character', 'location', 'object', 'note'] as const
export const cardName = (kind: CardKind) =>
  ({
    character: bi('角色', 'Character'),
    location: bi('场景', 'Location'),
    object: bi('道具', 'Prop'),
    note: bi('灵感', 'Note'),
  })[kind]
export function card(kind: CardKind, a?: Asset): ReferenceCard {
  return { kind, id: uid(), name: a?.name || '', text: a?.notes || '', asset: a?.id || '' }
}
export function linked(p: Project, s: Shot) {
  const byId = new Map(p.cards?.map((c) => [c.id, c]))
  return (s.cards || []).map((id) => byId.get(id)).filter((c): c is ReferenceCard => !!c)
}
export const withTake = (s: Shot, id: string) => ({
  asset: id,
  takes: [...new Set([id, s.asset, ...(s.takes || [])].filter(Boolean))],
})
export function productionTask(p: Project, s: Shot, mode: Task) {
  const cards = linked(p, s)
  const references = [...new Set([s.asset, ...cards.map((c) => c.asset)])].filter((id) =>
    p.assets.some((a) => a.id === id && a.kind === 'image')
  )
  const draft = [
    shotText(s),
    ...cards.map((c) => [cardName(c.kind), c.name, c.text].filter(Boolean).join(' · ')),
  ].join('\n')
  return { kind: 'ai' as const, mode, shot: s.id, draft, references, shotSeconds: s.seconds }
}
export function nextEpisode(p: Project, projects: Project[]) {
  const episode = / · (?:第\s*(\d{1,6})\s*集|Ep\. (\d{1,6}))$/
  const title = p.name.replace(episode, '').trim()
  const series = title.slice(0, 84)
  const group = p.group || title.slice(0, 60)
  let number = p.episodes?.length || 1
  for (const item of projects) {
    if (item.id !== p.id && item.group !== group) continue
    const match = item.name.match(episode)
    if (match && item.name.replace(episode, '').trim().slice(0, 84) === series)
      number = Math.max(number, Number(match[1] || match[2]))
  }
  number++
  const next = fresh(series + ' · ' + bi('第 ' + number + ' 集', 'Ep. ' + number))
  const keep = new Set(p.cards?.map((c) => c.asset))
  const used = new Set(
    [p.shots, ...(p.episodes || []).flatMap((row) => (row.data ? [row.data.shots] : []))]
      .flat()
      .flatMap((s) => [s.asset, ...(s.takes || [])])
  )
  return {
    ...next,
    group,
    brief: p.brief,
    notes: p.notes,
    cards: p.cards?.map((c) => ({ ...c })),
    assets: p.assets.filter((a) => a.kind === 'image' && (keep.has(a.id) || !used.has(a.id))),
  }
}
export function resumeTab(p: Project): Tab {
  let previous: string | null = null
  try {
    previous = localStorage.getItem('cata-tab:' + p.id)
  } catch {}
  if (
    previous === 'canvas' ||
    previous === 'board' ||
    previous === 'assets' ||
    previous === 'write' ||
    previous === 'cut'
  )
    return previous
  return p.cards?.length
    ? 'canvas'
    : p.script
      ? 'write'
      : p.shots.length
        ? 'board'
        : p.clips.length
          ? 'cut'
          : p.assets.length
            ? 'assets'
            : 'canvas'
}
export const stage = (p: Project) =>
  p.clips.length
    ? bi('试剪中', 'Editing')
    : p.shots.length
      ? bi('分镜中', 'Storyboarding')
      : p.script.trim()
        ? bi('写作中', 'Writing')
        : bi('构思中', 'Planning')
