import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
const probe = (file: string) =>
  JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_type,width,height,r_frame_rate,nb_frames,codec_name:format=duration',
        '-of',
        'json',
        file,
      ],
      { encoding: 'utf8' }
    )
  )
test('edit, play across the first cut, render both tracks, and reload', async ({ page: p }, info) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  await p.goto('/')
  await btn('打开样片项目').click()
  await expect(p.locator('.shot-item')).toHaveCount(10)
  await btn('试剪').click()
  await expect(p.locator('.strip button')).toHaveCount(10)
  await btn('播放试剪').click()
  await expect(p.locator('.strip button.active b')).toHaveText('02', { timeout: 6500 })
  await expect
    .poll(() => p.locator('.monitor-wrap audio').evaluate((e: HTMLAudioElement) => e.currentTime))
    .toBeGreaterThan(1)
  await btn('暂停试剪').click()
  const [movie] = await Promise.all([p.waitForEvent('download', { timeout: 85000 }), btn('导出视频').click()])
  const target = info.outputPath(movie.suggestedFilename())
  await movie.saveAs(target)
  const data = probe(target)
  console.log('Export', JSON.stringify(data))
  expect(data.streams.map((s: any) => s.codec_type).sort()).toEqual(['audio', 'video'])
  expect(data.streams.find((s: any) => s.codec_type === 'video').width).toBe(1280)
  expect(Math.abs(+data.format.duration - 30)).toBeLessThan(0.12)
  await btn('回到开头').click()
  await p.getByLabel('播放位置').fill('0.55')
  await btn('切开片段').click()
  await expect(p.locator('.strip button')).toHaveCount(11)
  await btn('撤销').click()
  await expect(p.locator('.strip button')).toHaveCount(10)
  await btn('右移').click()
  await btn('移除片段').click()
  await expect(p.locator('.save-state')).toHaveText('已存本机')
  await p.reload()
  await expect(p.locator('.strip button')).toHaveCount(9)
  expect(errors).toEqual([])
})
