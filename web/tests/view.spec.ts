import { expect, test } from '@playwright/test'
for (const [name, width, height] of [
  ['desktop', 1440, 930],
  ['small', 390, 844],
  ['compact', 320, 660],
  ['tablet', 810, 1080],
] as const)
  test('layout ' + name, async ({ page: p }, info) => {
    await p.setViewportSize({ width, height })
    const verify = async (label: string) => {
      await p.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.images]
            .filter(
              (x) =>
                x.getBoundingClientRect().top < innerHeight &&
                x.getBoundingClientRect().left < innerWidth &&
                x.complete &&
                x.src
            )
            .map((i) => i.decode().catch(() => {}))
        )
      })
      const more = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (name !== 'compact')
        await p.screenshot({ path: info.outputPath(name + '-' + label + '.png'), animations: 'disabled' })
      expect.soft(more, label + ' overflow').toBeLessThanOrEqual(1)
    }
    const btn = (name: string) => p.getByRole('button', { name, exact: true })
    await p.goto('/')
    await expect(p.locator('.shelf .asset-card')).toHaveCount(4)
    await verify('home')
    await btn('播放样片').click()
    const within = async (label: string) => {
      await p.locator('dialog img').evaluateAll(async (nodes: HTMLImageElement[]) => {
        await Promise.all(nodes.map((i) => i.decode()))
      })
      const media = p.locator('dialog audio,dialog video')
      if (await media.count())
        await expect
          .poll(() => media.evaluate((el: HTMLMediaElement) => el.readyState), { timeout: 18000 })
          .toBeGreaterThan(0)
      await verify(label)
      expect
        .soft(
          await p.locator('dialog').evaluate((x) => x.scrollWidth - x.clientWidth),
          label + ' dialog overflow'
        )
        .toBeLessThanOrEqual(1)
      expect
        .soft(
          await p.locator('dialog .modal-wrap').evaluate((x) => x.scrollHeight - x.clientHeight),
          label + ' content overflow'
        )
        .toBeLessThanOrEqual(1)
    }
    await within('cinema')
    await btn('飞机音效').click()
    await expect(p.locator('.sound-photo img')).toBeVisible()
    await within('sound')
    await btn('播放全片').click()
    await btn('看提示词').click()
    await expect(p.locator('.prompt')).toContainText('plain solid teal tail fin')
    await within('recipe')
    await btn('关闭').click()
    await btn('打开样片项目').click()
    await expect(p.locator('.shot-item')).toHaveCount(10)
    await verify('board')
    await btn('剧本').click()
    await expect(p.locator('.draft')).toBeVisible()
    await verify('write')
    await btn('试剪').click()
    await expect(p.locator('.monitor video')).toBeVisible()
    await expect
      .poll(() => p.locator('.monitor video').evaluate((e: HTMLVideoElement) => e.readyState))
      .toBeGreaterThan(1)
    await verify('cut')
    await btn('返回创作首页').click()
    await btn('素材库').click()
    await expect(p.locator('.asset-card')).toHaveCount(23)
    await verify('assets')
    await btn('模型连接').click()
    await expect(p.locator('.connect-grid:not(.seed-grid) .provider')).toHaveCount(5)
    await expect(p.locator('.seed-grid .provider')).toHaveCount(4)
    await verify('services')
    await btn('切换深色').click()
    await btn('创作首页').click()
    await expect(p.locator('.shelf .asset-card')).toHaveCount(4)
    await verify('dark')
  })
