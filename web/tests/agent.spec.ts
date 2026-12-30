import { expect, test } from '@playwright/test'
import { unzipSync } from 'fflate'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

test('the downloadable stdio MCP pairs one project, reviews changes and persists them', async ({
  page: p,
  request,
  baseURL,
}, info) => {
  const base = new URL(baseURL!).origin
  if (base !== 'http://127.0.0.1:4640') test.skip()
  const zip = await (await request.get('/downloads/Cata-Create-MCP.zip')).body()
  const hash = await (await request.get('/downloads/Cata-Create-MCP.sha256')).text()
  expect(createHash('sha256').update(zip).digest('hex')).toBe(hash.split(/\s+/)[0])
  const root = info.outputPath('Cata-Create-MCP')
  mkdirSync(join(root, 'inbox'), { recursive: true })
  for (const [file, bytes] of Object.entries(unzipSync(zip))) {
    if (file === 'Cata-Create-MCP/') continue
    expect(file).toMatch(/^Cata-Create-MCP\/(?:inbox\/)?[\w.-]+$/)
    writeFileSync(info.outputPath(file), bytes)
  }
  copyFileSync('art/pip.webp', join(root, 'inbox', 'prop.webp'))
  const entry = join(root, 'cata_create_web.py')
  const child = spawn('python3', ['-I', '-B', entry], { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] })
  const stream = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  let id = 0
  async function rpc(method: string, params: object = {}) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n')
    const line = await stream.next()
    if (line.done) throw Error('stdio session stopped')
    const result = JSON.parse(line.value)
    expect(result.id).toBe(id)
    expect(result.error).toBeUndefined()
    return result.result
  }
  async function tool(name: string, input: object = {}, deny = false) {
    const result = await rpc('tools/call', { name, arguments: input })
    expect(result.isError, name).toBe(deny)
    return result.structuredContent
  }
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const modal = p.locator('dialog[open]')
  const authorize = async (write: boolean, project: string) => {
    const { code } = await tool('start_pairing')
    if (!(await modal.count())) await btn('连接本机 Agent').click()
    await modal.getByLabel('共享项目').selectOption(project)
    await modal.getByLabel('访问权限').selectOption(write ? 'review' : 'read')
    await modal.getByLabel('一次性配对码').fill(code)
    await modal.getByRole('button', { name: '授权并连接' }).click()
    await expect(modal.locator('.paired-block')).toBeVisible()
    return tool('get_project')
  }
  const create = async (text: string) => {
    await p.locator('.compose-box textarea').fill(text)
    await p.locator('.compose-box .solid').click()
    await expect(p.locator('.flow-card').first()).toBeVisible()
    return p.url().split('/').at(-2)!
  }
  try {
    await p
      .context()
      .grantPermissions(['local-network-access'], { origin: base })
      .catch(() => {})
    await rpc('initialize', {
      protocolVersion: '2025-11-25',
      clientInfo: { name: 'Test Client', version: '1' },
      capabilities: {},
    })
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
    expect((await rpc('tools/list')).tools).toHaveLength(14)
    await tool('get_project', {}, true)
    await p.goto('/')
    const other = await create('private alternative')
    await btn('返回创作首页').click()
    const project = await create('小河\n岸边')
    const scope = { project_id: project }
    expect(project).not.toBe(other)
    const user = await authorize(false, project)
    expect(user).toMatchObject({ ...scope, permission: 'read' })
    await tool('read_document', { project_id: other, field: 'script' }, true)
    expect((await tool('read_document', { ...scope, field: 'script' })).text).toBe('小河\n岸边')
    const docs = { documents: [{ field: 'script', mode: 'append', text: '云层散开' }] }
    await tool('propose_edit', { ...scope, revision: user.revision, ...docs }, true)
    const draft = {
      mode: 'video',
      channel: 'credits',
      model: 'kling_4_5_preview',
      prompt: '云层散开，水面逐渐平静',
      max_credits: 18,
    }
    await tool('propose_higgsfield', { ...scope, revision: user.revision, ...draft }, true)
    await modal.getByRole('button', { name: '断开 Agent' }).click()
    await expect(modal.locator('.pair-fields')).toBeVisible()
    const start = await authorize(true, project)
    const proposal = async (name: string, fields: object, approve = true) => {
      const { revision } = await tool('get_project')
      const packet = await tool(name, { ...fields, ...scope, revision })
      expect(packet.status).toBe('pending')
      await expect(modal.locator('.review-box')).toBeVisible()
      if (name === 'propose_asset') {
        await btn('从本机读取并预览素材').click()
        await expect(modal.locator('.media-stage img')).toBeVisible()
      }
      await btn(approve ? '确认写入项目' : '拒绝修改').click()
      await expect(modal.locator('.review-box')).toHaveCount(0)
      const out = await tool('change_status', { change_id: packet.change_id })
      expect(out).toMatchObject({
        status: approve ? 'saved' : 'declined',
        revision: revision + (approve ? 1 : 0),
      })
    }
    await proposal('propose_edit', docs, false)
    await proposal('propose_edit', {
      ...docs,
      shots: [{ action: '小船抵达', seconds: 3 }],
      shot_mode: 'append',
    })
    const board = await tool('list_shots', scope)
    expect(board.total).toBe(3)
    await proposal('propose_reference', {
      type: 'character',
      name: '船长',
      text: '蓝色风衣',
      shot_ids: [board.items[0].id],
    })
    expect((await tool('list_references', scope)).total).toBe(1)
    await proposal('propose_asset', { filename: 'prop.webp' })
    const asset = (await tool('list_assets', scope)).items[0].id
    await proposal('propose_cut', { clips: [{ asset, start: 0, end: 3, muted: false }], track: '', gain: 1 })
    expect((await tool('get_timeline', scope)).total).toBe(1)
    await tool('propose_edit', { ...scope, revision: start.revision, ...docs }, true)
    const before = await tool('get_project')
    const incoming = await tool('propose_higgsfield', {
      ...scope,
      revision: before.revision,
      ...draft,
      shot_id: board.items[0].id,
    })
    await expect(modal.locator('.review-box')).toContainText('上限 18 积分')
    await btn('打开生成草稿').click()
    await expect(modal.locator('.settings-form')).toBeVisible()
    expect(await tool('change_status', { change_id: incoming.change_id })).toEqual({
      status: 'prepared',
      revision: before.revision,
    })
    await p.locator('input[type=password]').fill('mock-ephemeral-authorization')
    await btn('本页使用').click()
    await expect(p.getByLabel('本次通道')).toBeDisabled()
    await expect(p.getByLabel('本次通道')).toHaveValue('credits')
    await expect(p.getByLabel('最高积分（可选）')).toHaveValue('18')
    await expect(p.getByLabel('发送内容')).toHaveValue(draft.prompt)
    await expect(p.getByLabel('本次模型')).toHaveValue(draft.model)
    await p.keyboard.press('Escape')
    await p.locator('.agent-strip').click()
    await modal.getByRole('button', { name: '断开 Agent' }).click()
    await expect(modal.locator('.pair-fields')).toBeVisible()
    await tool('get_project', {}, true)
    await p.reload()
    await expect(p.locator('.flow-card.flow-character')).toHaveCount(1)
    await p.locator('.tabs button').nth(1).click()
    await expect(p.locator('.draft')).toHaveValue('小河\n岸边\n\n云层散开')
  } finally {
    child.stdin.end()
    child.kill()
  }
})
