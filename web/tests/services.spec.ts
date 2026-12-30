import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const mock = 'https://studio-tools.example'
const access = 'unit-only-access'
const cors = (p: Page) => ({
  'Access-Control-Allow-Origin': new URL(p.url()).origin,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization,Content-Type,MCP-Session-Id,MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'MCP-Session-Id',
})
const writer = async (p: Page) => {
  await p.goto('/')
  await btn(p, '新建项目').click()
  await btn(p, '创建项目').click()
  await p.getByLabel('剧本正文').fill('未选中的私人剧本')
  await btn(p, 'AI 写作').click()
}
test('text API needs explicit review and confirmation, only approved text, no key in backup', async ({
  page: p,
}, info) => {
  const calls: any[] = []
  await p.route(mock + '/**', (r) => {
    const req = r.request()
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors(p) })
    calls.push([req.url(), req.headers().authorization, req.postDataJSON()])
    return r.fulfill({ headers: cors(p), json: { choices: [{ message: { content: '第一场，荒原。' } }] } })
  })
  await writer(p)
  await p.locator('input[type=url]').fill(mock + '/v1')
  await p.locator('input[type=password]').fill(access)
  await p.getByPlaceholder('手填或读取后选择').fill('text-small')
  await btn(p, '本页使用').click()
  await p.getByLabel('发送内容').fill('只发送这一句')
  await btn(p, '预览发送内容').click()
  expect(calls).toHaveLength(0)
  await btn(p, '确认发送一次').click()
  await btn(p, '追加到剧本').click()
  expect(calls).toEqual([
    [
      mock + '/v1/chat/completions',
      'Bearer ' + access,
      { model: 'text-small', messages: [{ role: 'user', content: '只发送这一句' }] },
    ],
  ])
  await expect(p.locator('.draft')).toHaveValue('未选中的私人剧本\n\n第一场，荒原。')
  await btn(p, '导出项目').click()
  const [d] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: /项目备份 ·/ }).click(),
  ])
  const backup = info.outputPath('clean.cata')
  await d.saveAs(backup)
  const raw = readFileSync(backup).toString()
  for (const k of [mock, access, 'text-small']) expect(raw).not.toContain(k)
  await p.reload()
  await btn(p, 'AI 写作').click()
  await expect(p.locator('input[type=password]')).toHaveValue('')
})
test('MCP negotiates the version, reads tools, handles a JSON session and a streamed result', async ({
  page: p,
}) => {
  const methods: string[] = []
  let command: any
  await p.route(mock + '/mcp', (r) => {
    const req = r.request(),
      headers = { ...cors(p), 'MCP-Session-Id': 'mock-session' }
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers })
    const data = req.postDataJSON()
    methods.push(data.method)
    if (data.method === 'initialize')
      return r.fulfill({
        headers,
        json: {
          id: data.id,
          jsonrpc: '2.0',
          result: { protocolVersion: '2025-11-25', capabilities: { tools: {} } },
        },
      })
    expect(req.headers()['mcp-session-id']).toBe('mock-session')
    if (data.method === 'notifications/initialized') return r.fulfill({ status: 202, headers, body: '' })
    if (data.method === 'tools/list')
      return r.fulfill({
        headers,
        json: {
          id: data.id,
          jsonrpc: '2.0',
          result: { tools: [{ name: 'writer', inputSchema: { type: 'object' } }] },
        },
      })
    command = data.params
    return r.fulfill({
      headers,
      contentType: 'text/event-stream',
      body:
        'event: message\r\ndata: ' +
        JSON.stringify({
          jsonrpc: '2.0',
          id: data.id,
          result: { content: [{ type: 'text', text: '飞越云层。' }] },
        }) +
        '\r\n\r\n',
    })
  })
  await writer(p)
  await btn(p, '自定义 MCP').click()
  await p.locator('input[type=url]').fill(mock + '/mcp')
  await btn(p, '读取工具').click()
  await p.getByLabel('选择读取到的模型或工具').selectOption('writer')
  await p.getByLabel('参数模板').fill('{"text":"{{prompt}}","n":1}')
  await btn(p, '本页使用').click()
  await p.getByLabel('发送内容').fill('云和船')
  await btn(p, '预览发送内容').click()
  expect(methods).toEqual(['initialize', 'notifications/initialized', 'tools/list'])
  await btn(p, '确认发送一次').click()
  await btn(p, '追加到剧本').click()
  expect(command).toEqual({ name: 'writer', arguments: { text: '云和船', n: 1 } })
  expect(methods.filter((m) => m === 'tools/call')).toHaveLength(1)
  await expect(p.locator('.draft')).toHaveValue(/飞越云层/)
})
test('Higgsfield cannot upgrade a quote and makes no request before explicit approval', async ({ page: p }) => {
  const calls: string[] = []
  await p.route('http://127.0.0.1:4639/**', (r) => {
    const req = r.request()
    if (req.method() === 'OPTIONS')
      return r.fulfill({ status: 204, headers: { ...cors(p), 'Access-Control-Allow-Private-Network': 'true' } })
    calls.push(new URL(req.url()).pathname)
    return r.fulfill({ headers: cors(p), json: { ticket: 'ref-only', credits: 1, unlimited: true } })
  })
  await p.goto('/')
  await p.locator('.tool.tile3').click()
  await btn(p, '创建项目').click()
  await p.locator('input[type=password]').fill('no-actual-credentials')
  await btn(p, '本页使用').click()
  await p.getByLabel('发送内容').fill('A test flight')
  await expect(btn(p, '预览发送内容')).toBeDisabled()
  await p.getByLabel('本次通道').selectOption('unlimited')
  await btn(p, '预览发送内容').click()
  expect(calls).toHaveLength(0)
  await btn(p, '授权发送并询价').click()
  await expect(p.getByRole('alert')).toContainText('未确认 0 积分')
  expect(calls).toEqual(['/quote'])
  await expect(btn(p, '确认生成一次 · 0 积分')).toHaveCount(0)
})
test('a mock personal Ark image is inspected before adding it to the project', async ({ page: p }) => {
  let body: any
  await p.route('https://ark.cn-beijing.volces.com/**', (r) => {
    const req = r.request()
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors(p) })
    body = req.postDataJSON()
    return r.fulfill({
      headers: cors(p),
      json: { data: [{ b64_json: readFileSync('art/pip.webp').toString('base64') }] },
    })
  })
  await p.goto('/')
  await p.locator('.tool.tile2').click()
  await btn(p, '创建项目').click()
  await btn(p, '火山方舟').click()
  await p.locator('input[type=password]').fill('demo-only')
  await expect(btn(p, '读取模型')).toHaveCount(0)
  await p.getByLabel('模型 ID / Endpoint ID').fill('own-image-endpoint')
  await btn(p, '本页使用').click()
  await p.getByLabel('发送内容').fill('机械鸟')
  await btn(p, '预览发送内容').click()
  expect(body).toBeUndefined()
  await btn(p, '确认发送一次').click()
  await expect(p.locator('.generate .media-stage img')).toBeVisible()
  await btn(p, '加入项目').click()
  expect(body).toMatchObject({ model: 'own-image-endpoint', prompt: '机械鸟', response_format: 'b64_json' })
  await expect(p.locator('.project-assets .asset-card')).toHaveCount(1)
})

test('Higgsfield reads the native tool directory and passes a reviewable draft with no tool execution', async ({
  page: p,
}) => {
  const paths: string[] = []
  await p.route('http://127.0.0.1:4639/**', (r) => {
    if (r.request().method() === 'OPTIONS')
      return r.fulfill({ status: 204, headers: { ...cors(p), 'Access-Control-Allow-Private-Network': 'true' } })
    paths.push(new URL(r.request().url()).pathname)
    return r.fulfill({
      headers: cors(p),
      json: {
        protocol: 2,
        tools: [
          { name: 'canvas_list', fields: ['query'], title: 'Canvas list', readOnly: true },
          { name: 'voice_list', fields: [], title: 'Voices', readOnly: true },
        ],
      },
    })
  })
  await p.goto('/#/services')
  await expect(p.locator('.agent-tier')).toContainText('首选推荐')
  expect(
    await p
      .locator('.agent-callout')
      .evaluate(
        (n) =>
          n.getBoundingClientRect().bottom <=
          document.querySelector('.provider-ark')!.getBoundingClientRect().top
      )
  ).toBe(true)
  await p.locator('.provider-higgsfield').click()
  await p.locator('input[type=password]').fill('not-a-real-token-or-account')
  await p.locator('.native-tools summary').click()
  await btn(p, '读取 Higgsfield 工具').click()
  await p.getByLabel('查找原生工具').fill('canvas')
  await p.getByLabel('原生工具', { exact: true }).selectOption('canvas_list')
  await p.getByLabel('要做的事').fill('查看可用画布')
  await p.getByLabel('套餐或通道要求（可选）').fill('用我选择的方案')
  await btn(p, '配对并预览任务').click()
  await expect(p.locator('dialog textarea')).toHaveValue(/canvas_list/)
  await expect(p.locator('dialog textarea')).not.toHaveValue(/not-a-real/)
  expect(paths).toEqual(['/tools'])
})

test('a credit quote requires a second action, one ticket and an explicit price', async ({ page: p }) => {
  const requests: { path: string; data: any }[] = []
  const receipt = {
    mode: 'video',
    ticket: 'test-receipt-unique',
    resolved: 'kling_demo',
    model: 'kling_demo',
    credits: 12.5,
    channel: 'credits',
    locked: true,
  }
  await p.route('http://127.0.0.1:4639/**', (r) => {
    const req = r.request()
    if (req.method() === 'OPTIONS')
      return r.fulfill({ status: 204, headers: { ...cors(p), 'Access-Control-Allow-Private-Network': 'true' } })
    const path = new URL(req.url()).pathname
    requests.push({ path, data: req.postDataJSON() })
    const json =
      path === '/models'
        ? {
            protocol: 2,
            account: { plan: 'fixture', credits: 75 },
            data: [
              {
                id: 'kling_demo',
                name: 'Sample motion',
                unlimited: false,
                controls: [{ name: 'duration', type: 'number', options: [5, 10] }],
                roles: ['image'],
              },
            ],
          }
        : path === '/quote'
          ? receipt
          : path === '/generate'
            ? { id: 'sample-job' }
            : { status: 'succeeded', url: 'https://files.example.org/clip.mp4' }
    return r.fulfill({ headers: cors(p), json })
  })
  await p.goto('/')
  await p.locator('.tool.tile3').click()
  await btn(p, '创建项目').click()
  await p.locator('input[type=password]').fill('not-a-real-token-or-account')
  await btn(p, '检查额度').click()
  await p.getByLabel('选择读取到的模型或工具').selectOption('kling_demo')
  await btn(p, '本页使用').click()
  await p.getByLabel('时长（秒）').selectOption('5')
  await p.getByLabel('本次通道').selectOption('credits')
  await p.getByLabel('最高积分（可选）').fill('15')
  await p.getByLabel('发送内容').fill('虚拟测试')
  await btn(p, '预览发送内容').click()
  expect(requests.map((x) => x.path)).toEqual(['/models'])
  await btn(p, '授权发送并询价').click()
  await expect(p.locator('.quote-check')).toContainText('12.5 积分')
  expect(requests.map((x) => x.path)).toEqual(['/models', '/quote'])
  expect(requests[1].data).toMatchObject({
    mode: 'video',
    settings: { duration: 5 },
    model: 'kling_demo',
    media: [],
    channel: 'credits',
    maxCredits: 15,
  })
  await btn(p, '确认生成一次 · 12.5 积分').click()
  await expect(p.locator('a[href="https://files.example.org/clip.mp4"]')).toBeVisible()
  expect(requests.map((x) => x.path)).toEqual(['/models', '/quote', '/generate', '/result'])
  expect(requests[2].data).toEqual({ ...receipt, confirmed: true })
  expect(requests[3].data).toEqual({ id: 'sample-job', provider: 'higgsfield' })
})
