import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const seed = JSON.parse(readFileSync('../newsroom/editions.json', 'utf-8'))
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
test('X carousel supports new-day visits, early expiry, 30-day cutoff, deduplication and pause', async ({
  page: p,
}) => {
  const morning = Date.parse('2026-12-30T01:59:45.000Z')
  const row = (i: number, stamp: number, expires?: number) => ({
    ...seed.items[i],
    url:
      'https://x.com/' +
      seed.items[i].url.split('/')[3] +
      '/status/' +
      String((BigInt(stamp) - 1288834974657n) << 22n),
    publishedAt: new Date(stamp).toISOString(),
    expiresAt: expires ? new Date(expires).toISOString() : null,
  })
  const stale = row(0, morning - 30 * 86400000 - 1)
  const fresh = row(1, morning - 1300)
  const offer = row(7, morning - 335, morning + 30000)
  const newer = row(5, morning + 14000)
  let visits = 0
  await p.clock.install({ time: morning })
  await p.route('**/.netlify/functions/model-news', (r) => {
    visits++
    return r.fulfill({
      json: {
        checkedAt: new Date(morning + (visits === 1 ? 0 : 15000)).toISOString(),
        items: [
          ...(visits > 1 ? [newer] : []),
          stale,
          fresh,
          fresh,
          offer,
          { ...fresh, url: 'https://example.org/unknown' },
        ],
        newCount: visits === 1 ? 0 : 1,
        discovery: 'indexed',
      },
    })
  })
  await p.goto('/')
  const source = p.locator('a.news-copy')
  await expect(source).toHaveAttribute('href', offer.url)
  await expect(source).toHaveAttribute('target', '_blank')
  await expect(p.locator('.bulletin-top')).toContainText('暂无新增 · 12.30')
  await click(p, '暂停轮播')
  await p.mouse.move(0, 0)
  await p.clock.fastForward(9000)
  await expect(source).toHaveAttribute('href', offer.url)
  await click(p, '下一条动态')
  await expect(source).toHaveAttribute('href', fresh.url)
  await click(p, '上一条动态')
  await p.clock.fastForward(7300)
  await expect.poll(() => visits).toBe(2)
  await expect(source).toHaveAttribute('href', newer.url)
  await click(p, '全部动态')
  await expect(p.locator('.news-items a')).toHaveCount(3)
  await click(p, '订阅与优惠')
  await expect(p.locator('.news-items a')).toHaveCount(1)
  await p.clock.fastForward(15500)
  await expect(p.locator('.news-items a')).toHaveCount(0)
  await click(p, '全部')
  await expect(p.locator('.news-items a')).toHaveCount(2)
  await click(p, '关闭')
  await p.clock.fastForward(32 * 86400000)
  await expect(p.locator('.bulletin')).toContainText('暂无新公告')
  await expect(p.locator('.news-copy[href]')).toHaveCount(0)
})
test('price preview and comparison use public snapshots and explicit billing bases', async ({ page: p }) => {
  await p.goto('/')
  await expect(p.locator('.mini-rates tr')).toHaveCount(3)
  await expect(p.locator('.mini-rates')).toContainText('$0.61')
  await expect(p.locator('.mini-rates')).toContainText('$1.23')
  await expect(p.locator('.mini-rates')).toContainText('$1.91')
  await click(p, '全部比价')
  await expect(p).toHaveURL(/#\/pricing$/)
  const line = p.locator('.rate-record')
  await expect(line).toHaveCount(9)
  await expect(line.first()).toContainText('1080p')
  await click(p, '视频会员')
  await p.locator('.cost-options select').nth(1).selectOption('LibTV')
  await p.locator('.cost-options select').nth(0).selectOption('Seedance 2.5')
  await expect(p.locator('.cost-options select').nth(1)).toHaveValue('LibTV')
  await expect(line).toHaveCount(8)
  const regular = line.filter({ hasText: '标准版' })
  await expect(regular).toContainText('¥10.00')
  await p.getByLabel('生成条数').fill('8')
  await expect(regular).toContainText('¥80.00')
  await expect(regular).toContainText('超月度额度')
  await regular.click()
  await expect(p.locator('.rate-facts a')).toHaveAttribute('href', 'https://www.libtv.com/')
  await p.getByLabel('付费周期').selectOption('annual')
  await expect(line.filter({ hasText: 'LibTV' })).toHaveCount(0)
  await click(p, '查看月付')
  await expect(line).toHaveCount(8)
  await p.locator('.cost-options select').nth(0).selectOption('Seedance 2.6')
  await expect(p.locator('.cost-options select').nth(1)).toHaveValue('')
  await p.getByLabel('视频时长', { exact: true }).selectOption('4')
  await expect(line).toHaveCount(3)
  await expect(line.first()).toContainText('Runway')
  await p.getByLabel('视频时长', { exact: true }).selectOption('5')
  await expect(line).toHaveCount(8)
  await expect(line.filter({ hasText: 'Starter' })).toHaveCount(0)
  await expect(line.filter({ hasText: 'Runway' })).toHaveCount(0)
  await click(p, '官方 API')
  await p.locator('.cost-options select').nth(1).selectOption('火山方舟')
  await expect(line).toHaveCount(3)
  await line.first().click()
  await expect(p.locator('.rate-facts')).toContainText('tokens')
  await click(p, '图片与文字')
  await expect(line).toHaveCount(7)
  await click(p, '重置')
  await expect(line).toHaveCount(9)
  expect(await p.locator('.cost-page .clip-amount input').inputValue()).toBe('1')
  await p.locator('.language-choice').click()
  await expect(p.locator('.cost-page h1')).toContainText('Model pricing')
  await expect(p.locator('.cost-page')).not.toContainText(/\p{Script=Han}/u)
})
for (const width of [320, 390, 768, 1024, 1440]) {
  test('news, pricing, sheet and project management fit ' + width + 'px', async ({ page: p }) => {
    await p.setViewportSize({ width, height: 809 })
    await p.goto('/')
    const layout = async () => {
      const clipped = await p.evaluate(() => [
        document.documentElement.scrollWidth - innerWidth,
        ...Array.from(
          document.querySelectorAll(
            '.modal-wrap,.project-nav,.top-nav,.price-paper,.bulletin,.connect-grid,.project-assets,.news-filter,.board-modes,.agent-callout'
          )
        ).map((v) => v.scrollWidth - v.clientWidth),
      ])
      expect(Math.max(...clipped)).toBeLessThanOrEqual(1)
    }
    await expect(p.locator('.mini-rates')).toBeVisible()
    await layout()
    await click(p, '全部动态')
    await layout()
    await click(p, '关闭')
    await click(p, '模型调用成本与比价')
    await p.locator('.rate-record').first().click()
    await layout()
    await click(p, '视频会员')
    await layout()
    await click(p, '创作首页')
    await click(p, '打开样片项目')
    await click(p, '分镜总览')
    await expect(p.locator('.frame-card')).toHaveCount(10)
    await layout()
    await p.locator('.frame-card').nth(4).click()
    await expect(p.locator('.shot-item').nth(4).locator('input.bare')).toBeFocused()
    await click(p, '分集与分段')
    await p.locator('.ep-row').first().waitFor()
    await layout()
    await click(p, '新建片段')
    await layout()
    await p.keyboard.press('Escape')
    if (await p.locator('dialog[open]').count()) await p.keyboard.press('Escape')
    await click(p, '素材')
    await p.locator('.project-assets').waitFor()
    await layout()
    await click(p, '生音频')
    await expect(p.locator('.settings-form')).toBeVisible()
    await layout()
    await p.keyboard.press('Escape')
    await click(p, '3D')
    await expect(p.locator('.settings-form')).toBeVisible()
    await layout()
  })
}

test('a second reader revisits an active check without caching yesterday as today', async ({ page: p }) => {
  const morning = Date.parse('2026-12-30T02:00:04.000Z')
  await p.clock.install({ time: morning })
  let visits = 0
  await p.route('**/.netlify/functions/model-news', (r) => {
    visits++
    return r.fulfill({
      json: {
        ...seed,
        checkedAt: new Date(visits === 1 ? morning - 86400000 : morning).toISOString(),
        discovery: 'indexed',
        newCount: 0,
        refreshing: visits === 1,
      },
    })
  })
  await p.goto('/')
  await expect(p.locator('.bulletin-top')).toContainText('核验中 · 12.29')
  await p.clock.fastForward(13000)
  await expect(p.locator('.bulletin-top')).toContainText('暂无新增 · 12.30')
  expect(visits).toBe(2)
})

test('public cost table covers unique input types and tiers without inventing annual pricing', async ({
  page: p,
}) => {
  await p.goto('/#/pricing')
  const line = p.locator('.rate-record')
  const enumerate = async (total: number) => {
    await expect(p.locator('.table-info [role=status]')).toContainText('共 ' + total + ' 项')
    const more = p.locator('.load-more')
    while (await more.count()) await more.click()
    await expect(line).toHaveCount(total)
    const rows = await line.evaluateAll((buttons) =>
      buttons.map((b) => [...b.querySelectorAll(':scope > span')].map((n) => (n as HTMLElement).innerText))
    )
    expect(new Set(rows.map((r) => r[0] + '-' + r[1])).size).toBe(rows.length)
    for (const row of rows) {
      expect(row.join(' ')).not.toMatch(/NaN|undefined|Infinity/)
      expect(row[4]).toMatch(/[$¥][0-9]/)
    }
    return rows
  }
  await click(p, '官方 API')
  const api = await enumerate(76)
  expect(new Set(api.map((r) => r[0])).size).toBe(7)
  await click(p, '视频会员')
  const plan = await enumerate(120)
  expect(new Set(plan.map((r) => r[0])).size).toBe(22)
  await p.getByLabel('付费周期').selectOption('annual')
  const yearly = await enumerate(82)
  expect(yearly.every((r) => !/LibTV|YouArt/.test(r[0]))).toBeTruthy()
  await click(p, '图片与文字')
  await enumerate(7)
})
