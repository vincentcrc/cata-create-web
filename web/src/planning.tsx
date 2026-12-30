import { useMemo, useState } from 'react'
import { ArrowRight, Check, Clapperboard, ClipboardPaste, FilePlus, ChevronLeft, Sparkles } from 'lucide-react'
import { type Project, type CardKind, type ReferenceCard, type Shot, uid, shot, pad } from './model'
import { cardKinds, cardName, card } from './workflow'
import { bi } from './i18n'
import { Copy, Modal, useStudio } from './ui'
import { archive } from './store'

export type Brief = { story: string; direction: string; count: number; notes: boolean; refs: boolean }
export const planName = () => bi('AI 分镜', 'AI storyboard')
const example = () =>
  JSON.stringify(
    {
      references: [
        {
          kind: 'character',
          name: bi('小舟', 'Jo'),
          text: bi('快递员，鹅黄雨衣', 'Courier in a yellow raincoat'),
        },
      ],
      shots: [
        {
          title: bi('雨停了', 'After the rain'),
          seconds: 3,
          camera: bi('近景，缓推', 'Slow push-in'),
          action: bi('小舟收起伞。', 'Jo closes the umbrella.'),
          sound: bi('滴水声', 'Dripping water'),
          prompt: bi('雨后车站，檐下逆光', 'Backlit station after rain'),
          references: [bi('小舟', 'Jo')],
        },
      ],
    },
    null,
    2
  )
function instructions(p: Project, b: Brief) {
  const items = [
    bi(
      '把以下故事规划成 ' +
        b.count +
        ' 个连贯的动画镜头。只输出一个合法 JSON 对象，内容用简体中文。保持角色造型、视线、动作和空间关系连续。',
      'Plan a continuous animated sequence of ' +
        b.count +
        ' shots. Return one valid JSON object only, with English descriptions. Maintain consistent design, eyelines, actions and screen direction.'
    ),
    bi(
      '按照示例结构，示例内容不要照抄。每镜 0.1 到 60 秒。references 中的 kind 只能是 character、location、object 或 note。每个名称只定义一次，每镜只引用实际需要的名称。优先沿用已有参考的名称。',
      'Use the following schema, ignoring its example content. Allow 0.1 to 60 seconds per shot. Use character, location, object or note for kind. Define each unique name once and reference only relevant names per shot. Reuse existing names when possible.'
    ),
    example(),
    b.direction.trim() && bi('创作要求\n', 'Direction\n') + b.direction.trim(),
    b.notes && p.notes && bi('项目设定\n', 'Story notes\n') + p.notes,
    b.refs &&
      p.cards?.length &&
      bi('已有参考\n', 'Existing references\n') +
        JSON.stringify(p.cards.map(({ name, kind, text }) => ({ name, kind, text }))),
    bi('剧本或想法\n', 'Story or idea\n') + b.story.trim(),
  ]
  return items.filter(Boolean).join('\n\n')
}
export function PlanBrief({
  p,
  value,
  update,
  generate,
  paste,
}: {
  p: Project
  value: Brief
  update: (b: Brief) => void
  generate: (text: string) => void
  paste: () => void
}) {
  const patch = (changes: Partial<Brief>) => update({ ...value, ...changes })
  const text = instructions(p, value)
  const valid = !!value.story.trim() && text.length <= 80000
  return (
    <Modal title={planName()} style="wide">
      <div className="body scroll stack plan-start">
        <p className="muted">
          {bi(
            '从一句话或现有剧本，规划角色、场景和带运镜的分镜。看过方案后再决定是否加入项目。',
            'Plan characters, locations and camera moves from an idea or script. Review the storyboard before adding it.'
          )}
        </p>
        <label>
          {bi('剧本或想法', 'Story or idea')}
          <textarea
            rows={6}
            value={value.story}
            onChange={(e) => patch({ story: e.target.value })}
            placeholder={bi(
              '例如，一名邮差在日落前赶往山顶。',
              'For example, a courier races to the summit before sunset.'
            )}
          />
        </label>
        <div className="plan-input">
          <label>
            {bi('创作要求（可选）', 'Direction (optional)')}
            <input
              value={value.direction}
              maxLength={2000}
              onChange={(e) => patch({ direction: e.target.value })}
              placeholder={bi('例如，水彩动画，约 30 秒', 'For example, 30 seconds of watercolor animation')}
            />
          </label>
          <label>
            {bi('目标镜数', 'Target shots')}
            <select value={value.count} onChange={(e) => patch({ count: Number(e.target.value) })}>
              {[3, 4, 6, 8, 10, 12, 16, 20, 24].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        {p.notes && (
          <label className="plan-include">
            <input type="checkbox" checked={value.notes} onChange={(e) => patch({ notes: e.target.checked })} />
            {bi('附上项目设定', 'Include story notes')}
          </label>
        )}
        {!!p.cards?.length && (
          <label className="plan-include">
            <input type="checkbox" checked={value.refs} onChange={(e) => patch({ refs: e.target.checked })} />
            {bi('附上参考卡名称和描述', 'Include reference names and descriptions')}
          </label>
        )}
        {text.length > 80000 ? (
          <p role="alert" className="warning">
            {bi(
              '提示词超过 8 万字，请选取较短的一场戏。',
              'The prompt exceeds 80,000 characters. Choose a shorter scene.'
            )}
          </p>
        ) : (
          <small className="muted">
            {bi(
              '只发送你预览确认的文字。也可以复制提示词到本机 Agent，再粘贴返回的 JSON。',
              'Only the text you confirm is sent. You can also copy the prompt to a local agent and paste the JSON it returns.'
            )}
          </small>
        )}
        <div className="row agent-actions">
          <Copy value={text} label={bi('复制分镜提示词', 'Copy storyboard prompt')} />
          <button className="textbtn" onClick={paste}>
            <ClipboardPaste />
            {bi('粘贴方案', 'Paste plan')}
          </button>
        </div>
      </div>
      <footer className="actions">
        <span className="grow" />
        <button className="btn solid" disabled={!valid} onClick={() => generate(text)}>
          <Sparkles />
          {bi('选择文字模型', 'Choose a language model')}
          <ArrowRight />
        </button>
      </footer>
    </Modal>
  )
}

type Row = Record<string, unknown>
function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error(bi('每个条目都应为对象。', 'Each entry must be an object.'))
  return value as Row
}
function field(value: unknown, max = 5000, required = false) {
  if (value == null && !required) return ''
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    throw Error(
      bi(
        '请检查名称和动作，确保文字完整且长度合适。',
        'Check that names and actions are non-empty and within length limits.'
      )
    )
  return value.trim()
}
const normalized = (name: string) => name.trim().normalize('NFKC').toLowerCase()
function parsePlan(p: Project, raw: string) {
  if (raw.length > 600000) throw Error(bi('方案过长，请分段导入。', 'Import a shorter section.'))
  let source: Row
  try {
    source = row(
      JSON.parse(
        raw
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/, '')
      )
    )
  } catch {
    throw Error(
      bi(
        '请粘贴完整的分镜 JSON，或按下方示例修正。',
        'Paste a complete storyboard JSON object or follow the example below.'
      )
    )
  }
  const refs = source.references ?? []
  if (
    !Array.isArray(refs) ||
    refs.length > 80 ||
    !Array.isArray(source.shots) ||
    !source.shots.length ||
    source.shots.length > 120
  )
    throw Error(
      bi(
        '每份方案需包含 1 到 120 个镜头，参考卡最多 80 张。',
        'Use 1–120 shots and up to 80 references per plan.'
      )
    )
  const existing = p.cards || [],
    byName = new Map<string, ReferenceCard>(),
    ambiguous = new Set<string>()
  for (const c of existing) {
    const key = normalized(c.name)
    if (byName.has(key)) ambiguous.add(key)
    if (key) byName.set(key, c)
  }
  const created: ReferenceCard[] = [],
    seen = new Set<string>()
  for (const raw of refs) {
    const entry = row(raw)
    const name = field(entry.name, 180, true),
      key = normalized(name),
      kind = entry.kind as CardKind
    if (
      !cardKinds.includes(kind) ||
      seen.has(key) ||
      ambiguous.has(key) ||
      (byName.has(key) && byName.get(key)?.kind !== kind)
    )
      throw Error(
        bi('参考卡重名或类型冲突，请核对 ', 'Duplicate name or conflicting reference type for ') + name
      )
    seen.add(key)
    if (byName.has(key)) continue
    const c = { ...card(kind), name, text: field(entry.text) }
    created.push(c)
    byName.set(key, c)
  }
  const shots: Shot[] = source.shots.map((raw, i) => {
    const r = row(raw),
      seconds = r.seconds ?? 3,
      names = r.references ?? []
    if (
      typeof seconds !== 'number' ||
      !Number.isFinite(seconds) ||
      seconds < 0.1 ||
      seconds > 60 ||
      !Array.isArray(names) ||
      names.length > 80
    )
      throw Error(bi('请检查时长和参考列表，镜头 ', 'Check duration and references for shot ') + pad(i + 1))
    const ids = names.map((n) => {
      const name = field(n, 180, true),
        key = normalized(name)
      const ref = byName.get(key)
      if (!ref || ambiguous.has(key))
        throw Error(bi('找不到唯一的参考卡 ', 'Unknown or ambiguous reference ') + name)
      return ref.id
    })
    return {
      ...shot(field(r.action, 5000, true)),
      seconds: Math.round(seconds * 10) / 10,
      title: field(r.title, 240),
      camera: field(r.camera),
      prompt: field(r.prompt, 10000),
      sound: field(r.sound),
      cards: [...new Set(ids)],
    }
  })
  return { created, shots, refs: new Map([...existing, ...created].map((c) => [c.id, c])) }
}

export function PlanReview({
  p,
  initial,
  back,
  story,
}: {
  p: Project
  initial: string
  back: () => void
  story: string
}) {
  const { open, change, add, notify, error } = useStudio()
  const [raw, edit] = useState(initial)
  const { plan, problem } = useMemo(() => {
    if (!raw.trim()) return {}
    try {
      return { plan: parsePlan(p, raw) }
    } catch (e) {
      return { problem: e instanceof Error ? e.message : bi('无法读取方案。', 'Unable to read plan.') }
    }
  }, [raw, p])
  const apply = (separate: boolean) => {
    if (!plan) return
    const cards = [...(p.cards || []), ...plan.created]
    const shots = separate ? plan.shots : [...p.shots, ...plan.shots]
    if (cards.length >= 5000 || shots.length >= 5000)
      return error(bi('请先拆分为多个项目。', 'Split the plan into smaller projects first.'))
    const script = p.script.trim() ? p.script : story.trim()
    const update = { cards, shots, script }
    try {
      if (separate) {
        const version = {
          ...p,
          ...update,
          script: story.trim() || script,
          name: p.name.slice(0, 85) + bi(' · 分镜方案', ' · Shot plan'),
          id: uid(),
          rev: 0,
          sample: false,
          archived: false,
          pinned: false,
          clips: [],
          track: '',
          positions: {},
        }
        archive(version)
        void add(version, 'canvas')
      } else {
        archive({ ...p, ...update })
        change(update)
        open(p, 'canvas')
        notify(
          bi(
            '已加入 ' + shotsAdded + ' 个镜头和 ' + plan.created.length + ' 张新参考卡。',
            'Added ' + shotsAdded + ' shots and ' + plan.created.length + ' new references.'
          )
        )
      }
    } catch (e) {
      error(e)
    }
  }
  const shotsAdded = plan?.shots.length || 0
  const total = plan?.shots.reduce((sum, s) => s.seconds + sum, 0) || 0
  return (
    <Modal title={bi('预览分镜方案', 'Review storyboard')} style="wide">
      <div className="body scroll stack plan-review">
        {plan && (
          <>
            <div className="row plan-count">
              <Clapperboard />
              <strong>
                {shotsAdded}
                {bi(' 个镜头', ' shots')} · {Number(total.toFixed(1))}s
              </strong>
              <span className="grow" />
              <span>
                {plan.created.length}
                {bi(' 张新参考卡', ' new references')}
              </span>
            </div>
            <p className="muted">
              {bi(
                '沿用已有的同名参考卡。追加会保留已有内容，另存会新建独立项目，只使用这版分镜。',
                'Matching references are reused. Append keeps existing content. Save as new creates a separate project with this storyboard.'
              )}
            </p>
            {plan.created.length > 0 && (
              <div className="proposed-cards">
                {plan.created.map((c) => (
                  <article key={c.id}>
                    <small>{cardName(c.kind)}</small>
                    <b>{c.name}</b>
                    <p>{c.text}</p>
                  </article>
                ))}
              </div>
            )}
            <div className="proposed-shots">
              {plan.shots.map((s, i) => (
                <article key={s.id}>
                  <span>{pad(i + 1)}</span>
                  <div>
                    <strong>{s.title || bi('镜头 ', 'Shot ') + pad(i + 1)}</strong>
                    <p>{s.action}</p>
                    {(s.camera || s.sound) && <small>{[s.camera, s.sound].filter(Boolean).join(' · ')}</small>}
                    {!!s.cards?.length && (
                      <div>
                        {s.cards.map((id) => (
                          <em key={id}>{plan.refs.get(id)?.name}</em>
                        ))}
                      </div>
                    )}
                    {s.prompt && (
                      <details>
                        <summary>{bi('提示词', 'Prompt')}</summary>
                        <p>{s.prompt}</p>
                      </details>
                    )}
                  </div>
                  <b>{s.seconds}s</b>
                </article>
              ))}
            </div>
          </>
        )}
        {problem && (
          <p role="alert" className="warning">
            {problem}
          </p>
        )}
        <details open={!initial || !plan} key={initial ? 'returned' : 'paste'}>
          <summary>{bi('查看或编辑 JSON', 'View or edit JSON')}</summary>
          <textarea
            rows={7}
            maxLength={600000}
            aria-label={bi('分镜 JSON', 'Storyboard JSON')}
            value={raw}
            onChange={(e) => edit(e.target.value)}
            placeholder={example()}
            spellCheck={false}
          />
          <div className="row agent-actions">
            {!!raw && <Copy value={raw} label={bi('复制方案', 'Copy plan')} />}
            <Copy value={example()} label={bi('复制格式示例', 'Copy example')} />
          </div>
        </details>
      </div>
      <footer className="actions plan-buttons">
        <button className="textbtn" onClick={back}>
          <ChevronLeft />
          {bi('返回', 'Back')}
        </button>
        <span className="grow" />
        <button className="btn outline small" disabled={!plan} onClick={() => apply(true)}>
          <FilePlus />
          {bi('另存新项目', 'Save as new')}
        </button>
        <button className="btn solid small" disabled={!plan} onClick={() => apply(false)}>
          <Check />
          {bi('追加到画布', 'Append to canvas')}
        </button>
      </footer>
    </Modal>
  )
}
