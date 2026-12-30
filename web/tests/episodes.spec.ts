import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
async function demo(p: Page) {
  await p.goto('/')
  await click(p, '打开样片项目')
  await expect(p.locator('.shot-item')).toHaveCount(10)
}
test('episode isolation, range focus, shared references, backup round trip and Markdown', async ({
  page: p,
}, info) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await demo(p)
  const manager = () => click(p, '分集与分段')
  await manager()
  await click(p, '新建片段')
  await p.getByLabel('片段名').fill('起飞')
  await p.getByLabel('起始镜头').selectOption({ index: 1 })
  await p.getByLabel('结束镜头').selectOption({ index: 3 })
  await click(p, '保存分段')
  await p.locator('.ep-open').click()
  await expect(p.locator('.shot-item')).toHaveCount(3)
  await manager()
  await click(p, '新建一集')
  await p.getByLabel('集名', { exact: true }).fill('归来')
  await click(p, '创建并打开')
  await expect(p.locator('.draft')).toHaveValue('')
  await p.locator('.draft').fill('第二集的独立剧本')
  await click(p, '画布')
  await expect(p.locator('.flow-shot')).toHaveCount(0)
  await expect(p.locator('.flow-character')).toHaveCount(2)
  await expect(p.locator('.save-state')).toHaveText('已存本机')
  await p.reload()
  await expect(p.locator('.episode-button')).toContainText('归来')
  await click(p, '导出项目')
  const [md] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: /全集文稿/ }).click(),
  ])
  const file = info.outputPath('series.md')
  await md.saveAs(file)
  const content = readFileSync(file, 'utf8')
  expect(content).toContain('第二集的独立剧本')
  expect(content).toContain('起飞')
  expect(content).toContain('镜头 02–04')
  const [full] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: /项目备份 ·/ }).click(),
  ])
  const backup = info.outputPath('series.cata')
  await full.saveAs(backup)
  await click(p, '关闭')
  await click(p, '返回创作首页')
  await p.locator('input[title="导入项目备份"]').setInputFiles(backup)
  await expect(p.locator('.draft')).toHaveValue('第二集的独立剧本')
  await manager()
  await expect(p.locator('.ep-row')).toHaveCount(2)
  await p.locator('.ep-row').first().click()
  await expect(p.locator('.ep-open')).toContainText('02–04')
  await click(p, '复制当前集')
  await click(p, '创建并打开')
  await expect(p.locator('.episode-button')).toContainText('第 3 集')
  await manager()
  await click(p, '本集上移')
  await expect(p.locator('.ep-row.is-current .ep-idx')).toHaveText('02')
  await click(p, '删除此集')
  await click(p, '删除此集')
  await expect(p.locator('.draft')).toHaveValue('第二集的独立剧本')
  await manager()
  await p.locator('.ep-row').first().click()
  await p.locator('.ep-open').click()
  await expect(p.locator('.shot-item')).toHaveCount(3)
  await p.getByLabel('切换片段').selectOption('')
  await expect(p.locator('.shot-item')).toHaveCount(10)
  expect(errors).toEqual([])
})
test('a timestamp range previews and exports only its own frames and audio without modifying clips', async ({
  page: p,
}, info) => {
  await demo(p)
  await click(p, '试剪')
  await p.getByLabel('播放位置').fill('0.75')
  await click(p, '从播放头标记')
  await p.getByLabel('片段名').fill('掠过')
  await expect(p.getByLabel('开始时间')).toHaveValue('0.75')
  await p.getByLabel('结束时间').fill('0.5')
  await click(p, '保存分段')
  await expect(p.locator('.ep-form [role=alert]')).toBeVisible()
  await p.getByLabel('结束时间').fill('00:02.25')
  await click(p, '保存分段')
  await expect(p.getByLabel('播放位置')).toHaveAttribute('min', '0.75')
  await click(p, '播放试剪')
  await expect.poll(() => p.getByLabel('播放位置').inputValue()).toBe('2.25')
  await expect(p.locator('.strip button')).toHaveCount(10)
  const [movie] = await Promise.all([p.waitForEvent('download', { timeout: 70000 }), click(p, '导出选段')])
  const target = info.outputPath(movie.suggestedFilename())
  await movie.saveAs(target)
  const d = JSON.parse(
    execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'stream=codec_type,nb_frames:format=duration', '-of', 'json', target],
      { encoding: 'utf8' }
    )
  )
  expect(Math.abs(+d.format.duration - 1.5)).toBeLessThan(0.06)
  expect(d.streams.map((s: any) => s.codec_type).sort()).toEqual(['audio', 'video'])
  await p.getByLabel('切换片段').selectOption('')
  await expect(p.getByLabel('播放位置')).toHaveAttribute('max', '30')
  await expect(p.locator('.strip button')).toHaveCount(10)
})
