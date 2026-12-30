import { expect, test } from '@playwright/test'
const title = '模型新闻与最新订阅优惠'
const price = '各模型与平台订阅比价'
test('news uses exact headings, independent theme artwork and the correct dialog label', async ({
  page: p,
}) => {
  await p.goto('/')
  await expect(p.getByRole('heading', { name: price })).toBeVisible()
  const cover = p.locator('.bulletin img')
  await expect(cover).toHaveAttribute('src', '/brand/film-day.webp')
  await expect(p.getByRole('region', { name: title })).toBeVisible()
  const verifyImage = async () =>
    cover.evaluate(async (img: HTMLImageElement) => {
      await img.decode()
      return img.naturalWidth > 1300 && img.naturalHeight > 640
    })
  expect(await verifyImage()).toBe(true)
  const oldInk = await p.locator('.feed-label').evaluate((e) => getComputedStyle(e).color)
  await p.getByRole('button', { name: '切换深色' }).click()
  await expect(cover).toHaveAttribute('src', '/brand/film-light.webp')
  expect(await verifyImage()).toBe(true)
  await expect(p.locator('.feed-label')).not.toHaveCSS('color', oldInk)
  await p.reload()
  await expect(cover).toHaveAttribute('src', '/brand/film-light.webp')
  await p.getByRole('button', { name: title, exact: true }).click()
  await expect(p.locator('dialog[open]')).toContainText(title)
  await p.keyboard.press('Escape')
  await p.getByRole('button', { name: '切换浅色' }).click()
  await expect(cover).toHaveAttribute('src', '/brand/film-day.webp')
  await p.locator('.language-choice').click()
  await expect(p.locator('.feed-label')).toHaveText('Model news & latest subscription deals')
  await expect(p.locator('.mini-head h2')).toHaveText('Model & plan price comparison')
})

test('select hit area, keyboard, focus and bounded clip stepper update real costs', async ({ page: p }) => {
  await p.goto('/#/pricing')
  const fields = p.locator('.cost-options select')
  await expect(fields).toHaveCount(4)
  const rects = await fields.evaluateAll((list) =>
    list.map((e) => {
      const style = getComputedStyle(e)
      return {
        inset: style.backgroundPosition,
        pad: parseInt(style.paddingRight),
        height: e.getBoundingClientRect().height,
      }
    })
  )
  for (const r of rects) {
    expect(r.inset).toContain('12px')
    expect(r.pad).toBeGreaterThanOrEqual(36)
    expect(r.height).toBe(44)
  }
  const first = fields.first()
  const old = await first.inputValue()
  await first.focus()
  await expect(first).toBeFocused()
  await expect(first).not.toHaveCSS('box-shadow', 'none')
  const box = (await first.boundingBox())!
  await first.click({ position: { x: box.width - 15, y: box.height / 2 } })
  if (await first.evaluate((el) => getComputedStyle(el).appearance === 'base-select')) {
    expect(await first.evaluate((s) => s.matches(':open'))).toBe(true)
    await p.keyboard.press('Escape')
    expect(await first.evaluate((s) => s.matches(':open'))).toBe(false)
    await expect(first).toHaveValue(old)
    await first.click()
    await p.getByRole('option', { name: 'Seedance 2.6', exact: true }).click()
    await expect(first).toHaveValue('Seedance 2.6')
    await p.getByRole('button', { name: '重置' }).click()
  } else await p.keyboard.press('Escape')
  const qty = p.getByRole('spinbutton', { name: '生成条数' })
  const minus = p.getByRole('button', { name: '减少一条' })
  const plus = p.getByRole('button', { name: '增加一条' })
  await expect(minus).toBeDisabled()
  const cost = p.locator('.rate-record').first().locator('span:nth-child(5) b').first()
  const one = await cost.textContent()
  await plus.click()
  await expect(qty).toHaveValue('2')
  await expect(cost).not.toHaveText(one!)
  await minus.click()
  await expect(qty).toHaveValue('1')
  await expect(cost).toHaveText(one!)
  await qty.fill('30000')
  await expect(qty).toHaveValue('9999')
  await expect(plus).toBeDisabled()
  await qty.fill('')
  await qty.blur()
  await expect(qty).toHaveValue('1')
  await qty.press('ArrowUp')
  await expect(qty).toHaveValue('2')
  await p.getByRole('button', { name: '重置' }).click()
  await expect(qty).toHaveValue('1')
})
test('the active story stays keyboard accessible and does not displace the price table', async ({
  page: p,
}) => {
  const stamp = Date.parse('2026-12-30T02:00:00Z')
  await p.clock.install({ time: stamp })
  const tips = ['快讯', '适用模型较多的限时订阅优惠测试'].map((title, idx) => ({
    url: 'https://x.com/YouArtStudio/status/' + String((BigInt(stamp - 1000 - idx) - 1288834974657n) << 22n),
    publishedAt: new Date(stamp - 1000 - idx).toISOString(),
    type: 'deal',
    platform: 'YouArt',
    title,
    titleEn: idx ? 'A longer announcement that wraps on phones' : 'Brief',
    summary: idx ? '本条用于验证长标题和较长摘要。'.repeat(4) : '最新消息',
    summaryEn: idx ? 'Check the offer and its conditions at checkout. '.repeat(3) : 'Latest.',
    expiresAt: '2027-01-05T16:55:14.405Z',
  }))
  await p.route('**/.netlify/functions/model-news', (r) =>
    r.fulfill({ json: { items: tips, checkedAt: new Date(stamp).toISOString() } })
  )
  await p.setViewportSize({ width: 390, height: 820 })
  await p.goto('/')
  const active = p.locator('.bulletin-center a')
  await expect(active).toHaveCount(1)
  await expect(active).toHaveAttribute('href', tips[0].url)
  await p.evaluate(() => document.fonts.ready)
  const top = () => p.locator('.mini-rates').evaluate((e) => e.getBoundingClientRect().top + scrollY)
  for (let i = 0; i < 2; i++) {
    await active.focus()
    const y = await top()
    await active.press('ArrowRight')
    await expect(active).toHaveAttribute('href', tips[1].url)
    await expect(active).toBeFocused()
    expect(await top()).toBeCloseTo(y, 1)
    await active.press('ArrowLeft')
    await expect(active).toHaveAttribute('href', tips[0].url)
    await p.locator('.language-choice').click()
  }
  await p.locator('.feed-label').click()
  await expect(p.locator('.news-items .validity').first()).toContainText('预计下架 01.06 00:55（北京时间）')
})
test.describe('touch controls', () => {
  test.use({ hasTouch: true })
  test('small screens keep the mobile picker and group labels clear of buttons in both languages', async ({
    page: p,
  }) => {
    await p.setViewportSize({ width: 320, height: 825 })
    await p.goto('/')
    for (const width of [320, 359, 360, 390, 695, 768, 980, 1101, 1280]) {
      await p.setViewportSize({ width, height: 823 })
      for (let locale = 0; locale < 2; locale++) {
        if (locale === 0) await expect(p.locator('.feed-label')).toHaveText(title)
        const collisions = await p.evaluate(() => {
          const el = (q: string) => document.querySelector(q)!.getBoundingClientRect()
          const pairs = [
            ['.feed-label', '.bulletin-top span'],
            ['.mini-head h2', '.mini-head button'],
            ['.feed-all', '.news-step'],
          ]
          return pairs.filter(([a, b]) => {
            const one = el(a),
              two = el(b)
            return one.right > two.left + 1 && one.bottom > two.top + 1 && two.bottom > one.top + 1
          })
        })
        expect(collisions).toEqual([])
        await p.locator('.language-choice').click()
      }
    }
    await p.setViewportSize({ width: 320, height: 820 })
    await p.locator('.mini-head button').tap()
    await p.locator('.clip-amount button:last-child').tap()
    await expect(p.locator('#cost-clips')).toHaveValue('2')
    await p.locator('.language-choice').click()
    for (const width of [320, 359, 360, 390, 768, 1024, 1101, 1280]) {
      await p.setViewportSize({ width, height: 813 })
      const controls = p.locator('.cost-options select')
      const result = await controls.evaluateAll((list) =>
        list.map((s) => {
          const field = s as HTMLSelectElement
          const style = getComputedStyle(field)
          const ctx = document.createElement('canvas').getContext('2d')!
          ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
          return {
            fits:
              ctx.measureText(field.selectedOptions[0].textContent || '').width +
                parseFloat(style.paddingLeft) +
                parseFloat(style.paddingRight) <=
              field.clientWidth + 1,
            style: style.appearance,
            overflow: document.documentElement.scrollWidth - innerWidth,
          }
        })
      )
      expect(result.length).toBe(4)
      for (const field of result)
        expect(field, 'default fit ' + width).toEqual({ fits: true, style: 'none', overflow: 0 })
    }
  })
})
