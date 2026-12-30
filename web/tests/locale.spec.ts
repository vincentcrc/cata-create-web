import { test, expect } from '@playwright/test'

for (const width of [320, 390, 768, 1024, 1440]) {
  test('English navigation, forms, canvas and project views fit ' + width + ' px', async ({ page: p }) => {
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.setViewportSize({ width, height: width < 400 ? 718 : 930 })
    const check = async (label: string) => {
      await p.evaluate(() => document.fonts.ready)
      const outcome = await p.evaluate(() => {
        const modal = document.querySelector('dialog[open]')
        const texts = [document.body.innerText]
        for (const item of document.querySelectorAll('input,textarea,select,button,a')) {
          if (!item.getClientRects().length) continue
          texts.push(
            item.getAttribute('title') || '',
            item.getAttribute('aria-label') || '',
            item.getAttribute('placeholder') || ''
          )
        }
        const clipped = Array.from(
          document.querySelectorAll(
            'dialog[open] .modal-wrap,dialog[open] .actions,.nav-wrap, .project-nav, .flow-tools, .connect-grid, .provider'
          )
        ).filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          modal: modal ? modal.scrollWidth - modal.clientWidth : 0,
          clipped: clipped.map((el) => el.className),
          chinese: texts
            .join('\n')
            .split('\n')
            .filter((t) => t.trim() !== '中' && /\p{Script=Han}/u.test(t))
            .slice(0, 3),
        }
      })
      expect.soft(outcome, label).toEqual({ overflow: 0, modal: 0, clipped: [], chinese: [] })
    }
    await p.goto('/')
    await expect(p.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await p.locator('.language-choice').click()
    await expect(p.locator('.shelf .asset-card')).toHaveCount(4)
    await expect(p.locator('.hero h2')).toContainText('The Letter Run')
    await expect(p.locator('.shelf .asset-card').first()).toContainText('Lan')
    await check('home')
    if (width === 768 || width === 390) await p.locator('.end-nav button[title="Switch to dark mode"]').click()
    for (const [route, selector] of [
      ['agent', '.install-agent'],
      ['services', '.provider-ark'],
      ['library', '.asset-card'],
      ['projects', '.project-grid'],
      ['demo-canvas', '.flow-shot'],
    ]) {
      await p.goto('/#/' + route)
      await p.locator(selector).first().waitFor()
      await check(route)
      if (route === 'services') {
        await expect(p.locator('.connect-grid.favs .provider')).toHaveCount(2)
        await expect(p.locator('.connect-grid.favs .provider-ark')).toContainText('API')
        await expect(p.locator('.connect-grid.favs .provider-higgsfield')).toContainText('MCP')
        await p.locator('.provider-llm').click()
        await p.locator('.llm-quick').waitFor()
        await check('Language model')
      }
      if (await p.locator('dialog[open]').count()) await p.keyboard.press('Escape')
    }
    await p.locator('.plan-open').click()
    await p.locator('.plan-start').waitFor()
    await check('AI storyboard')
    await p.getByRole('button', { name: 'Paste plan', exact: true }).click()
    await p.locator('.plan-review').waitFor()
    await check('Import plan')
    await p.keyboard.press('Escape')
    await p.locator('.project-title').click()
    await check('switcher')
    await p.keyboard.press('Escape')
    for (const [tab, selector] of [
      ['Script', '.draft'],
      ['Shots', '.shot-item'],
      ['Assets', '.asset-card'],
      ['Edit', '.monitor video'],
    ]) {
      await p.locator('.tabs').getByRole('button', { name: tab, exact: true }).click()
      await p.locator(selector).first().waitFor({ timeout: 7500 })
      await check(tab)
    }
    expect(errors).toEqual([])
  })
}
