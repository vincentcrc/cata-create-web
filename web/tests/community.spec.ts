import { expect, test } from '@playwright/test'
import { unzipSync, strFromU8 } from 'fflate'

test('a visitor can create and edit a project without signing in or contacting another origin', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin
  const unexpected: string[] = []
  await page.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (
      url.protocol.startsWith('http') &&
      (url.origin !== origin || !['GET', 'HEAD'].includes(req.method()) || url.pathname.includes('identity'))
    ) {
      unexpected.push(req.method() + ' ' + url.pathname)
      return route.abort()
    }
    return route.continue()
  })
  await page.goto('/')
  await expect(page.locator('.compose-box textarea')).toBeVisible()
  await expect(page.locator('form[data-netlify], input[type=email], input[type=password]')).toHaveCount(0)
  await page.locator('.compose-box textarea').fill('一架水上飞机掠过灯塔。\n一只机械燕子追上机翼。')
  await page.locator('.compose-box .solid').click()
  await expect(page.locator('.flow-shot')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('.flow-shot')).toHaveCount(2)
  expect(unexpected).toEqual([])
})

test('both downloadable companions and their guides target the same configured origin', async ({ request }) => {
  const origin = process.env.CATA_WEB_ORIGIN?.replace(/\/$/, '') || 'http://127.0.0.1:4640'
  for (const [folder, entry] of [
    ['Cata-Connect', 'bridge.py'],
    ['Cata-Create-MCP', 'cata_create_web.py'],
  ]) {
    const response = await request.get('/downloads/' + folder + '.zip')
    expect(response.ok()).toBeTruthy()
    const files = unzipSync(await response.body())
    expect(strFromU8(files[folder + '/' + entry])).toContain('ORIGIN = "' + origin + '"')
    expect(strFromU8(files[folder + '/README.md'])).toContain(origin + '/#/')
  }
})
