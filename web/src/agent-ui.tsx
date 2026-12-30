import { channelName, titles } from './services-api'
import { episodeName } from './series'
import { cardName } from './workflow'
import { useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  ChevronRight,
  Copy as CopyIcon,
  FileText,
  ListVideo,
  Link2,
  Lock,
  Monitor,
  Terminal,
  Unplug,
} from 'lucide-react'
import { Modal, Copy, Preview, useStudio } from './ui'
import { bi } from './i18n'
import type { Project } from './model'
import type { Proposal } from './agent'

export function AgentBadge() {
  const { agent, dialog, projects } = useStudio()
  if (!agent.about) return null
  const active = projects.find((p) => p.id === agent.about?.id)
  return (
    <div className={'agent-status ' + (agent.pending ? 'review-wait' : '')}>
      <button onClick={() => dialog({ kind: 'agent' })} className="agent-strip">
        <span className="service-dot" />
        <strong>
          {agent.pending
            ? bi('审核 Agent 修改', 'Review agent changes')
            : bi('Agent 已连接', 'Agent connected')}
        </strong>
        <span className="truncate">{active?.name}</span>
        <ChevronRight />
      </button>
      <button
        className="icon"
        title={bi('断开 Agent', 'Disconnect agent')}
        aria-label={bi('断开 Agent', 'Disconnect agent')}
        disabled={agent.busy}
        onClick={agent.disconnect}
      >
        <Unplug />
      </button>
    </div>
  )
}
function Review({ q, p }: { q: Proposal; p: Project }) {
  const { agent, projects } = useStudio()
  const field = {
    script: bi('剧本', 'Script'),
    notes: bi('设定', 'Notes'),
    brief: bi('创作提示词', 'Creative brief'),
  }
  const name = (id: string) => p.assets.find((a) => a.id === id)?.name
  const hf = q.kind === 'propose_higgsfield' ? q.higgsfield : undefined
  const match = q.project_id === p.id && q.revision === p.rev && projects.includes(p)
  return (
    <div className="review-box stack">
      <h3>
        {hf
          ? bi('审核 Higgsfield 生成草稿', 'Review Higgsfield draft')
          : bi('审核本次修改', 'Review proposed changes')}
      </h3>
      <p className="muted smalltext">
        {bi('目标项目', 'Project')} · {[p.name, episodeName(p)].filter(Boolean).join(' · ')}　
        {bi('版本', 'Revision')} {q.revision}
      </p>
      {!match ? (
        <p className="warning">
          {bi(
            '项目已有新版本，请让 Agent 重新读取。',
            'The project has changed. Ask the agent to read it again.'
          )}
        </p>
      ) : (
        <>
          {hf && (
            <section className="doc-compare">
              <strong>
                {titles[hf.mode]} · {hf.model} · {channelName(hf.channel)}
                {hf.max_credits !== undefined
                  ? ' · ' + bi('上限 ', 'Cap ') + hf.max_credits + bi(' 积分', ' credits')
                  : ''}
              </strong>
              {hf.shot_id && (
                <div>
                  {bi('镜头', 'Shot')} · {p.shots.find((s) => s.id === hf.shot_id)?.title}
                </div>
              )}
              <pre>{hf.prompt}</pre>
              <p>
                {bi(
                  '下一步只打开草稿。你可以核对参数、选择素材，再分别确认询价与生成。',
                  'Opening a draft sends nothing. Review the settings and references, then confirm the quote and generation separately.'
                )}
              </p>
            </section>
          )}
          {q.documents?.map((d) => (
            <section key={d.field} className="doc-compare">
              <strong>
                <FileText />
                {field[d.field]} · {d.mode === 'append' ? bi('追加', 'Append') : bi('替换正文', 'Replace')}
              </strong>
              {d.mode === 'replace' && p[d.field] && (
                <details>
                  <summary>{bi('查看现有内容', 'View current text')}</summary>
                  <pre>{p[d.field]}</pre>
                </details>
              )}
              <pre>{d.text}</pre>
            </section>
          ))}
          {q.card && (
            <section className="doc-compare">
              <strong>
                {bi('添加参考卡', 'Add a reference')} · {cardName(q.card.kind)} · {q.card.name}
              </strong>
              <pre>{q.card.text}</pre>
              {q.card.asset && (
                <p>
                  {bi('参考图', 'Reference image')} · {name(q.card.asset)}
                </p>
              )}
              {!!q.shot_ids?.length && (
                <p>
                  {bi('关联镜头', 'Link shots')} ·{' '}
                  {q.shot_ids.map((id) => p.shots.findIndex((s) => s.id === id) + 1).join(', ')}
                </p>
              )}
            </section>
          )}
          {!!q.shots?.length && (
            <div className="shot-check">
              <strong>
                <ListVideo />{' '}
                {q.shot_mode === 'append'
                  ? bi('追加分镜', 'Append shots')
                  : bi('替换全部分镜', 'Replace storyboard')}{' '}
                · {q.shots.length}
              </strong>
              {q.shots.map((s, n) => (
                <div key={n}>
                  <b>
                    {String(n + 1).padStart(2, '0')}　{s.title} · {s.seconds}s
                  </b>
                  <p>{s.action}</p>
                  {s.cards?.length ? (
                    <p>
                      {bi('关联参考', 'References')} ·{' '}
                      {s.cards.map((id) => p.cards?.find((c) => c.id === id)?.name).join(', ')}
                    </p>
                  ) : null}
                  {s.camera && (
                    <p>
                      {bi('机位', 'Camera')} · {s.camera}
                    </p>
                  )}
                  {s.sound && (
                    <p>
                      {bi('声音', 'Sound')} · {s.sound}
                    </p>
                  )}
                  {s.asset && <p>{name(s.asset)}</p>}
                  {s.prompt && <pre>{s.prompt}</pre>}
                </div>
              ))}
              <small>{bi('修改分镜会保留现有试剪。', 'These changes leave the timeline intact.')}</small>
            </div>
          )}
          {q.clips && (
            <div className="shot-check">
              <strong>{bi('替换整条时间线', 'Replace timeline')}</strong>
              {q.clips.map((c, n) => (
                <div key={n}>
                  {n + 1}. {name(c.asset)}　{c.start}–{c.end}s {c.muted ? bi('静音', 'Muted') : ''}
                </div>
              ))}
              <small>
                {bi('背景音轨', 'Backing track')} · {q.track ? name(q.track) : bi('无', 'None')} ·{' '}
                {Math.round((q.gain || 0) * 100)}%
              </small>
            </div>
          )}
          {q.kind === 'propose_asset' && (
            <div className="stack">
              <strong>
                {q.filename} · {((q.size || 0) / 1024 / 1024).toFixed(2)} MB
              </strong>
              {agent.media ? (
                <div className="media-stage">
                  <Preview a={agent.media} />
                </div>
              ) : (
                <button disabled={agent.busy} className="btn outline" onClick={agent.fetchMedia}>
                  {bi('从本机读取并预览素材', 'Load local preview')}
                </button>
              )}
            </div>
          )}
        </>
      )}
      <div className="row agent-actions">
        <button className="btn outline" disabled={agent.busy} onClick={() => void agent.answer(false)}>
          {hf ? bi('拒绝草稿', 'Decline draft') : bi('拒绝修改', 'Decline')}
        </button>
        <span className="grow" />
        <button
          className="btn solid"
          disabled={agent.busy || !match || (q.kind === 'propose_asset' && !agent.media)}
          onClick={() => void agent.answer(true)}
        >
          <Check />
          {hf ? bi('打开生成草稿', 'Open generation draft') : bi('确认写入项目', 'Apply to project')}
        </button>
      </div>
    </div>
  )
}
const clients = [
  ['codex', 'Codex'],
  ['claude', 'Claude Code'],
  ['json', 'Cursor / JSON'],
] as const
function Installation() {
  const [client, set] = useState('codex')
  const [win, system] = useState(() => navigator.platform?.startsWith('Win') || false)
  const cmd = (win ? 'py -3' : 'python3') + ' -B setup_agent.py ' + client
  return (
    <section className="install-agent stack">
      <div className="row agent-actions">
        <div className="grow">
          <h3>{bi('首次连接', 'First connection')}</h3>
          <p className="muted smalltext">
            {bi('个人电脑 · Python 3.9 或更新版本', 'On your computer · Python 3.9 or newer')}
          </p>
        </div>
        <a className="btn solid small" href="/downloads/Cata-Create-MCP.zip" download>
          <ArrowDownToLine />
          {bi('下载 MCP', 'Download MCP')}
        </a>
      </div>
      <div className="row agent-actions">
        <div className="seg">
          {clients.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={id === client}
              className={id === client ? 'on' : ''}
              onClick={() => set(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="grow" />
        <select
          aria-label={bi('操作系统', 'Operating system')}
          value={win ? 'win' : 'unix'}
          onChange={(e) => system(e.target.value === 'win')}
        >
          <option value="unix">macOS / Linux</option>
          <option value="win">Windows</option>
        </select>
      </div>
      <p>
        <b>1.</b>{' '}
        {bi(
          '把压缩包解压到固定目录，在解压后的文件夹内打开终端，运行下面的命令。',
          'Extract the ZIP to a permanent folder. Open a terminal there and run this command.'
        )}
      </p>
      <div className="agent-code">
        <Terminal />
        <code>{cmd}</code>
        <Copy value={cmd} label={bi('复制命令', 'Copy')} />
      </div>
      <p>
        <b>2.</b>{' '}
        {client === 'json'
          ? bi(
              '把输出的服务器项合并到客户端的 MCP 配置，保留其他服务。',
              'Merge the printed server entry into your client’s MCP settings. Keep existing entries.'
            )
          : bi(
              '重新打开客户端，确认已启用 Cata Create Web。',
              'Reopen your client and check that Cata Create Web is enabled.'
            )}{' '}
        {bi(
          '请 Agent 调用 start_pairing 获取一次性配对码。',
          'Ask the agent to run start_pairing for a one-time code.'
        )}
      </p>
      <p>
        <b>3.</b>{' '}
        {bi(
          '回到此页选择项目和权限，在五分钟内完成配对。请保持这个页面和 Agent 会话开启。',
          'Select one project and a permission below. Pair within five minutes. Keep this tab and the agent session open.'
        )}
      </p>
    </section>
  )
}
export function AgentPanel({ request }: { request?: string }) {
  const { agent, project, projects, dialog, open } = useStudio()
  const [id, target] = useState(project?.id || '')
  const [code, change] = useState('')
  const [review, allow] = useState(false)
  const [task, write] = useState(request || agent.about?.request || '')
  const current = projects.find((x) => x.id === agent.about?.id)
  const explain = bi('给本机 Agent 的任务（可选）', 'Request for your agent (optional)')
  const taskBox = (
    <label>
      {explain}
      <textarea
        maxLength={3000}
        rows={3}
        placeholder={bi(
          '例如，把第二场拆成三个镜头，保留现有台词。',
          'For example, break scene two into three shots and keep the dialogue.'
        )}
        value={task}
        onChange={(e) => write(e.target.value)}
      />
    </label>
  )
  return (
    <Modal
      title={bi('本机 Coding Agent · Cata Create MCP', 'Local coding agent · Cata Create MCP')}
      style="wide agent-modal"
      onClose={() => {
        if (!agent.busy) dialog(null)
      }}
    >
      <div className="body scroll stack">
        {agent.about && current ? (
          <>
            <section className="paired-block">
              <div className="row">
                <span className="service-dot" />
                <strong className="truncate">
                  {agent.about.client} · {current.name}
                </strong>
                <span className="grow" />
                <button className="textbtn" onClick={() => open(current, 'write')}>
                  <ArrowRight />
                  {bi('进入项目', 'Open project')}
                </button>
              </div>
              <p>
                {agent.about.review
                  ? bi('可读，修改需逐次确认', 'Read and propose changes')
                  : bi('只读', 'Read only')}{' '}
                · {bi('版本', 'Revision')} {current.rev}
              </p>
            </section>
            {agent.pending && <Review q={agent.pending} p={current} />}
            {agent.notice && (
              <p role="status" className="ok">
                {agent.notice}
              </p>
            )}
            {taskBox}
            <div className="row agent-actions">
              <p className="smalltext grow">
                {bi(
                  '请在 Agent 里调用 get_project 读取任务。网页不会自动启动会话或消费额度。',
                  'Ask your agent to call get_project to read the request. The site never starts a model run on its own.'
                )}
              </p>
              <button
                className="btn outline small"
                disabled={agent.busy || task.trim() === agent.about.request}
                onClick={() => agent.update(task)}
              >
                <CopyIcon />
                {bi('更新任务', 'Update request')}
              </button>
            </div>
            <p className="smalltext">
              {bi(
                '可提交剧本、设定、分镜、试剪或素材。要导入媒体，将文件放在 MCP 包的 inbox 文件夹，并告诉 Agent 文件名。',
                'Your agent can propose text, shots, cuts or media. To import a file, place it in the MCP package’s inbox folder and tell your agent its name.'
              )}
            </p>
          </>
        ) : (
          <>
            <div className="pair-intro">
              <Monitor />
              <p>
                {bi(
                  '让电脑上已登录的 Agent 读取指定项目、写剧本或排分镜。登录由客户端完成，网站不接收你的 Agent 账号密码。',
                  'Let your signed-in agent read one project, write scripts or build a storyboard. Sign in with your client. This site never asks for its password.'
                )}
              </p>
            </div>
            <Installation />
            <section className="pair-fields stack">
              <h3>{bi('授权一个项目', 'Authorize one project')}</h3>
              {projects.length ? (
                <label>
                  {bi('共享项目', 'Shared project')}
                  <select value={id} onChange={(e) => target(e.target.value)}>
                    <option value="">{bi('请选择要共享的项目', 'Select one project')}</option>
                    {projects.map((p, n) => (
                      <option key={p.id} value={p.id}>
                        {n + 1}. {p.name} · {p.id.slice(-6)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="row agent-actions">
                  <p>{bi('还没有项目，请先创建。', 'Create your first project to continue.')}</p>
                  <button className="btn outline small" onClick={() => dialog({ kind: 'new', start: 'write' })}>
                    {bi('新建项目', 'New project')}
                  </button>
                </div>
              )}
              <div className="cols">
                <label>
                  {bi('访问权限', 'Permission')}
                  <select
                    value={review ? 'review' : 'read'}
                    onChange={(e) => allow(e.target.value === 'review')}
                  >
                    <option value="read">{bi('只读', 'Read only')}</option>
                    <option value="review">
                      {bi('允许提案，逐次确认写入', 'Propose changes, review each edit')}
                    </option>
                  </select>
                </label>
                <label>
                  {bi('一次性配对码', 'One-time pairing code')}
                  <input
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="2-XXXX-XXXX-XXXX-XXXX"
                    value={code}
                    onChange={(e) => change(e.target.value)}
                    maxLength={38}
                  />
                </label>
              </div>
              {taskBox}
              <p className="smalltext">
                <Lock />
                {bi(
                  '授权后，所选项目的文字、参考卡、分镜、素材目录和时间线会共享给本机 Agent。模型服务商可能收到 Agent 读取的内容。不会共享媒体原件、密钥或其他项目。刷新页面即断开。',
                  'Authorization shares text, reference cards, boards, media names and the timeline with the local agent. Its model provider may receive content the agent reads. Media files, credentials and other projects stay private. Refreshing disconnects the session.'
                )}
              </p>
              {agent.notice && (
                <p className="warning" role="alert">
                  {agent.notice}
                </p>
              )}
            </section>
          </>
        )}
      </div>
      <footer className="actions">
        <a className="textbtn" href="/downloads/Cata-Create-MCP.sha256" download>
          {bi('校验码', 'Checksum')}
        </a>
        <span className="grow" />
        {agent.about ? (
          <button className="btn outline" disabled={agent.busy} onClick={agent.disconnect}>
            <Unplug />
            {bi('断开 Agent', 'Disconnect agent')}
          </button>
        ) : (
          <button
            className="btn solid"
            disabled={agent.busy || !id || !code.trim()}
            onClick={() => {
              void agent.pair(code, id, review, task)
              change('')
            }}
          >
            <Link2 />
            {agent.busy ? bi('连接中…', 'Connecting…') : bi('授权并连接', 'Authorize and connect')}
          </button>
        )}
      </footer>
    </Modal>
  )
}
