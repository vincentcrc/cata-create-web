import { expect, test, type Page } from '@playwright/test'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const api = '/#/pricing/seedance-2.6/api'
const rows = (p: Page) => p.locator('.rate-record')
const lines = (p: Page, name: string) => rows(p).filter({ hasText: name })
const cost = (p: Page, name: string) => lines(p, name).locator('> span:nth-child(5) b')
const checkCost = async (p: Page, name: string, amount: string) =>
  expect(cost(p, name), name).toHaveText(amount)
const version = (p: Page) => p.getByLabel('Seedance 版本')
const quality = (p: Page) => p.getByLabel('视频画质')

test('Seedance public prices match the checked 16:9, no-video-input, five-second tariffs', async ({
  page: p,
}) => {
  await p.goto(api)
  await expect(p.locator('.rates-date time')).toHaveText('2026-12-30')
  await expect(btn(p, '官方 API')).toHaveAttribute('aria-pressed', 'true')
  const matrix = [
    ['Seedance 2.6', '$3.11', '$6.273', '', '$3.60', '$3.259', '¥18.71'],
    ['Seedance 2.6 Flash', '$1.021', '$2.058', '$1.021', '', '$1.20', '¥6.08'],
    ['Seedance 2.5', '$2.843', '$5.736', '', '$3.40', '$3.259', '¥18.71'],
    ['Seedance 2.0', '$1.87', '$3.430', '$2.25', '$2.00', '$2.147', '¥12.39'],
  ]
  const providers = ['BytePlus ModelArk', 'fal.ai', 'Replicate', 'Runway', 'Higgsfield', '火山方舟']
  const sources = [
    'docs.byteplus.com',
    'fal.ai',
    'replicate.com',
    'docs.dev.runwayml.com',
    'open.higgsfield.ai',
    'docs.volcengine.com',
  ]
  for (const [model, ...prices] of matrix) {
    await btn(p, model).click()
    await expect(p.locator('.cost-options select').nth(2)).toHaveValue('1080p')
    await expect(rows(p)).toHaveCount(prices.filter(Boolean).length)
    for (const [i, price] of prices.entries()) {
      const row = lines(p, providers[i])
      if (!price) {
        await expect(row).toHaveCount(0)
        continue
      }
      await checkCost(p, providers[i], price)
      await expect(row).toContainText('1 × 5秒')
      await row.click()
      const facts = p.locator('.rate-facts')
      await expect(facts).toContainText('16:9')
      await expect(facts).toContainText('2026-12-30')
      const dest = new URL((await facts.locator('a').first().getAttribute('href'))!)
      expect(dest.hostname).toBe(sources[i])
      expect(dest.protocol).toBe('https:')
      await expect(facts.locator('a[href^="#/services"]')).toHaveCount(i === 4 ? 0 : 1)
    }
  }
  await btn(p, 'Seedance 2.6').click()
  await p.getByLabel('生成条数').fill('10')
  await checkCost(p, 'fal.ai', '$62.726')
  await checkCost(p, 'BytePlus ModelArk', '$31.10')
  await checkCost(p, '火山方舟', '¥187.10')
  await p.locator('.cost-options select').nth(3).selectOption('¥')
  await expect(rows(p)).toHaveCount(1)
  await btn(p, 'Seedance 2.0').click()
  await checkCost(p, 'Replicate', '$22.50')
  await p.locator('.all-1080').click()
  await expect(lines(p, 'Kling 4.5 Preview')).toHaveCount(1)
  await expect(lines(p, 'Seedance 2.0')).toHaveCount(6)
  await expect(lines(p, 'Seedance 2.6 Flash')).toHaveCount(5)
  await expect(p.locator('.rate-record').filter({ hasNotText: '1080p' })).toHaveCount(0)
})

test('Replicate never substitutes 4K or Flash for standard Seedance 1080p', async ({ page: p }) => {
  await p.goto(api)
  await expect(p.locator('.replicate-spec')).toContainText('720p 和 4K')
  await btn(p, '比较 720p').click()
  await checkCost(p, 'Replicate', '$1.264')
  await p.locator('.cost-options select').nth(1).selectOption('Replicate')
  await expect(p.locator('.cost-options select').nth(2).locator('option')).toHaveText([
    '全部规格',
    '720p',
    '4K',
  ])
  await p.locator('.cost-options select').nth(2).selectOption('4K')
  await checkCost(p, 'Replicate', '$6.10')
  await lines(p, 'Replicate').click()
  await p.getByRole('link', { name: '连接此模型' }).click()
  await expect(version(p)).toHaveValue('2.6')
  await expect(quality(p)).toHaveValue('4k')
  await expect(quality(p).locator('option')).toHaveText(['720p', '4K'])
  await version(p).selectOption('2.6-flash')
  await expect(quality(p).locator('option')).toHaveText(['720p', '1080p'])
  await p.goto('/#/services/seedance-2.6/replicate/1080p')
  await expect(p.locator('.seed-grid')).toBeVisible()
  await expect(p.locator('.settings-form')).toHaveCount(0)
})

test('MCP subscription costs stay distinct from API tariffs and honor plan access', async ({ page: p }) => {
  await p.goto('/#/pricing/seedance-2.6')
  await expect(lines(p, 'Higgsfield')).toHaveCount(5)
  await btn(p, '视频会员').click()
  await expect(rows(p)).toHaveCount(4)
  await expect(lines(p, 'Starter')).toHaveCount(0)
  await expect(lines(p, 'Plus')).toContainText('80 积分')
  await checkCost(p, 'Plus', '≈ $3.93')
  await p.getByLabel('付费周期').selectOption('annual')
  await checkCost(p, 'Plus', '≈ $2.00')
  await checkCost(p, 'Ultra 9K', '≈ $1.02')
  await btn(p, 'Seedance 2.6 Flash').click()
  await expect(lines(p, 'Plus')).toContainText('15 积分')
  await checkCost(p, 'Plus', '≈ $0.74')
  await btn(p, '官方 API').click()
  await expect(lines(p, 'Higgsfield')).toHaveCount(1)
  await checkCost(p, 'Higgsfield', '$1.20')
  await expect(p).toHaveURL(/#\/pricing\/seedance-2\.6-flash\/api$/)
  await p.locator('.language-choice').click()
  await expect(p.locator('.cost-page')).not.toContainText(/\p{Script=Han}/u)
  await checkCost(p, 'Higgsfield', '$1.20')
  await expect(p.locator('.cost-options select').first()).toHaveValue('Seedance 2.6 Flash')
})

const scenarios = [
  [
    'BytePlus ModelArk',
    'byteplus',
    '2.6',
    'dreamina-seedance-2-6-261215',
    'https://ark.ap-southeast.bytepluses.com/api/v3',
    '$3.11',
  ],
  [
    '火山方舟',
    'ark',
    '2.5',
    'doubao-seedance-2-5-260628',
    'https://ark.cn-beijing.volces.com/api/v3',
    '¥18.71',
  ],
  ['fal.ai', 'fal', '2.6', 'bytedance/seedance-2.6/text-to-video', '', '$6.273'],
  ['Replicate', 'replicate', '2.0', 'bytedance/seedance-2.0', '', '$2.25'],
  ['Runway', 'runway', '2.6', 'seedance2_6', '', '$3.60'],
]
for (const [name, provider, v, id, endpoint, price] of scenarios) {
  test(
    name + ' Seedance setup, explicit review and one mock job with no credentials forwarded',
    async ({ page: p }) => {
      const key = 'Cata-fixture-not-a-real-key'
      const root = endpoint || 'http://127.0.0.1:4639'
      const calls: any[] = []
      const url = 'https://output.example/one.mp4'
      await p.route(root + '/**', async (r) => {
        const req = r.request()
        const headers = {
          'Access-Control-Allow-Origin': new URL(p.url()).origin,
          'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Allow-Private-Network': 'true',
        }
        if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers })
        const path = req.url().slice(root.length)
        calls.push({ path, auth: req.headers().authorization, body: req.postDataJSON() })
        let data: any
        if (path === '/seedance/check') data = { configured: true, provider }
        else if (path === '/seedance/create' || path === '/contents/generations/tasks') data = { id: 'cgt-one' }
        else if (path === '/seedance/result') data = { status: 'succeeded', url }
        else if (path === '/contents/generations/tasks/cgt-one')
          data = { status: 'succeeded', content: { video_url: url } }
        else throw new Error(path)
        return r.fulfill({ headers, json: data })
      })
      await p.goto('/#/pricing/seedance-' + v + '/api')
      await lines(p, name).click()
      await p.getByRole('link', { name: '连接此模型' }).click()
      await expect(version(p)).toHaveValue(v)
      await expect(quality(p)).toHaveValue('1080p')
      await expect(p.locator('.seed-choice')).toContainText(id)
      if (provider === 'runway') await expect(version(p).locator('option')).toHaveCount(3)
      if (endpoint) await expect(p.locator('input[type=url]')).toHaveValue(endpoint)
      await p.locator('.settings-form input[type=password]').fill(key)
      if (!endpoint) {
        await btn(p, '检查配对').click()
        await expect(p.locator('.settings-form .ok')).toContainText('本机已配对')
        expect(calls.shift()).toEqual({ path: '/seedance/check', auth: 'Bearer ' + key, body: { provider } })
      }
      await btn(p, '本页使用').click()
      await expect(p.locator('.session-list')).toContainText(id)
      await btn(p, '创作首页').click()
      await p.locator('.tool.tile3').click()
      await btn(p, '创建项目').click()
      await expect(quality(p)).toHaveValue('1080p')
      await p.getByLabel('发送内容').fill('One misty valley')
      await btn(p, '预览发送内容').click()
      await expect(p.locator('.seed-estimate')).toContainText(price)
      await expect(p.locator('.generate .privacy-tip')).toContainText('1080p · 16:9')
      expect(calls).toHaveLength(0)
      await btn(p, '确认发送一次').click()
      await expect(p.getByRole('link', { name: '打开原件' })).toHaveAttribute('href', url)
      expect(calls).toHaveLength(2)
      expect(calls.every((c) => c.auth === 'Bearer ' + key)).toBeTruthy()
      if (endpoint) {
        expect(calls[0].body).toEqual({
          model: id,
          content: [{ type: 'text', text: 'One misty valley' }],
          duration: 5,
          resolution: '1080p',
          ratio: '16:9',
          generate_audio: false,
        })
        expect(calls[1].path).toBe('/contents/generations/tasks/cgt-one')
      } else {
        expect(calls[0].body).toEqual({
          model: id,
          prompt: 'One misty valley',
          provider,
          seconds: 5,
          resolution: '1080p',
          nonce: expect.any(String),
          confirmed: true,
        })
        expect(calls[1].body).toEqual({ provider, id: 'cgt-one' })
      }
      expect(
        await p.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]))
      ).not.toContain(key)
      await p.reload()
      await p.goto('/#/services')
      await expect(p.locator('.seed-grid')).toBeVisible()
      await expect(p.locator('.session-list')).toHaveCount(0)
    }
  )
}

test('Seedance API cards and selectors fit phone, tablet and desktop in both languages', async ({
  page: p,
}) => {
  for (const w of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 860 })
    for (const path of [
      api,
      '/#/services',
      '/#/services/seedance-2.6/byteplus/1080p',
      '/#/services/seedance-2.0/replicate/1080p',
    ]) {
      await p.goto(path)
      if (path === api) await lines(p, 'BytePlus').click()
      else if (path === '/#/services') await p.locator('.seed-grid').waitFor()
      else await p.locator('.seed-choice').waitFor()
      await p.evaluate(() => document.fonts.ready)
      const layout = await p.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll(
            '.rate-shortcuts, .rate-record, .rate-facts, .seed-grid, .provider, .settings-form, .seed-choice, .seed-command, .testline'
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className || el.tagName)
      )
      expect(layout, path + ' at ' + w).toEqual([])
    }
    await p.locator('.language-choice').click()
  }
})
