import { bi } from './i18n'
import { seedRates, seedVersion, seedChecked } from './seedance'
export const verifiedDate = '2026-12-30'
export const links = {
  runway: 'https://docs.dev.runwayml.com/guides/pricing/',
  mini: 'https://platform.minimax.io/docs/guides/pricing-paygo',
  fal: 'https://fal.ai/models/fal-ai/kling-video/v3/standard/text-to-video',
  higgs: 'https://higgsfield.ai/pricing.md',
  hiApi: 'https://open.higgsfield.ai/pricing',
  lib: 'https://www.libtv.com/',
  you: 'https://youart.ai/zh/pricing',
  youLog: 'https://youart.ai/release_log',
  pika: 'https://pika.art/pricing',
  run: 'https://runwayml.com/pricing',
  kimi: 'https://x.com/Kimi_Moonshot/status/2137580165806903682',
}
export type Band = 'api' | 'plan' | 'other'
export interface Rate {
  band: Band
  platform: string
  tier: string
  currency: '$' | '¥'
  model: string
  spec: string
  price: number
  source: string
  evidence?: string
  month?: number
  quota?: number
  credits?: number
  unit: string
  basis: string
  checked?: string
  calculation?: string
  connect?: string
  note: string
  seconds?: number
  yearly?: number
}
export const amount = (r: Rate, n = r.price, digits = 2) =>
  r.currency +
  // Strip binary noise at half-mill boundaries (e.g. $0.2527 × 5) only after multiplying the batch.
  Number(n.toFixed(9)).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: Math.max(digits, 2),
  })
export const fee = (v: Rate, price: number) =>
  amount(v, price, v.band === 'api' && Math.abs(price * 100 - Math.round(price * 100)) > 0.0001 ? 3 : 2)
export const figure = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 })
export const flagship = 'Kling 4.5 Preview'
export function rates(): Rate[] {
  const list: Rate[] = []
  const s = bi('秒', 's'),
    points = bi(' 积分', ' credits')
  const api = (
    platform: string,
    source: string,
    model: string,
    spec: string,
    currency: Rate['currency'],
    price: number,
    basis: string,
    note: string,
    seconds = 5
  ) => {
    list.push({
      band: 'api',
      platform,
      tier: 'API',
      currency,
      model,
      spec,
      price,
      source,
      unit: seconds + s,
      basis,
      note,
      seconds,
    })
  }
  const tokens = bi('百万 tokens', 'M tokens')
  list.push(...seedRates())
  const runNote = bi(
    '开发者积分每点 $0.01。未计输入视频附加费用或税费。',
    'Developer credits cost $0.01 each. Excludes video input surcharges and taxes.'
  )
  for (const [model, spec, rate] of [
    [flagship, '1080p', 24.6],
    [flagship, '480p Draft', 6.6],
    ['Gen-4.5', bi('标准', 'Standard'), 12],
    ['Gen-4 Turbo', bi('标准', 'Standard'), 5],
    ['Muse Video 2', '720p', 8],
    ['Kling 3.0', 'Standard · ' + bi('无声', 'Silent'), 9],
    ['Kling 3.0', 'Standard · ' + bi('有声', 'Audio'), 13],
  ] as const)
    api('Runway', links.runway, model, spec, '$', Math.ceil(rate * 5) * 0.01, rate + points + '/' + s, runNote)
  for (const [name, resolution, perSec] of [
    ['H3', '768p', 0.08],
    ['H3', '2K', 0.13],
    ['H3 Highspeed', '768p', 0.06],
    ['H3 Lite', '768p', 0.04],
  ] as const)
    api(
      'MiniMax',
      links.mini,
      'MiniMax ' + name,
      resolution,
      '$',
      perSec * 5,
      '$' + perSec + '/' + s,
      bi(
        '仅计算输出视频。视频输入与超出免费额度的图片另计。',
        'Output video only. Video input and excess image references are billed separately.'
      )
    )
  for (const [audio, rate] of [
    [false, 0.084],
    [true, 0.126],
  ] as const)
    api(
      'fal.ai',
      links.fal,
      'Kling 3.0',
      'Standard · ' + (audio ? bi('有声', 'Audio') : bi('无声', 'Silent')),
      '$',
      rate * 5,
      '$' + rate + '/' + s,
      bi('文生视频，未使用音色控制。', 'Text to video, without voice control.')
    )
  api(
    'Higgsfield',
    links.hiApi,
    flagship,
    bi('起价', 'From'),
    '$',
    0.049 * 5,
    '$0.049/' + s,
    bi(
      '官方 API 常规起价，按 5 秒折算。具体模式与画质会改变报价，不含临时优惠。',
      'Regular API starting rate over five seconds. Mode and resolution affect price. Temporary offers excluded.'
    )
  )
  type Tier = [string, number, number, number?]
  type Spec = [string, string, number, number?]
  const plans = (
    platform: string,
    source: string,
    tiers: Tier[],
    models: Spec[],
    note: string,
    evidence?: string
  ) => {
    for (const [model, spec, credits, seconds = 5] of models) {
      for (const [tier, month, quota, yearly] of tiers) {
        // Starter includes only 2.0 Fast and Mini, not these four versions.
        if (platform === 'Higgsfield' && tier === 'Starter' && seedVersion(model)) continue
        list.push({
          platform,
          source,
          band: 'plan',
          currency: '$',
          tier,
          month,
          quota,
          yearly,
          model,
          spec,
          checked: platform === 'Higgsfield' && seedVersion(model) ? seedChecked : undefined,
          credits,
          seconds,
          price: (month * credits) / quota,
          unit: seconds + s,
          basis: figure(credits) + points,
          note,
          evidence,
        })
      }
    }
  }
  plans(
    'Higgsfield',
    links.higgs,
    [
      ['Starter', 19, 270, 19],
      ['Plus', 59, 1200, 30],
      ['Ultra 3K', 129, 3000, 45],
      ['Ultra 6K', 250, 6000, 80],
      ['Ultra 9K', 375, 9000, 115],
    ],
    [
      [flagship, '1080p', 12.5],
      ['MAGI-2.5', '1080p', 12.5],
      ['MAGI-2', '1080p', 12.5],
      ['Seedance 2.6', '720p', 35],
      ['Seedance 2.6', '1080p', 80],
      ['Seedance 2.6 Flash', '720p', 7.5],
      ['Seedance 2.6 Flash', '1080p', 15],
      ['Seedance 2.5', '720p', 35],
      ['Seedance 2.5', '1080p', 80],
      ['Seedance 2.0', '720p', 22.5],
      ['Seedance 2.0', '1080p', 60],
      ['Kling 4.0', '1080p', 18.75],
    ],
    bi(
      '美国个人套餐续费价。点数来自 12 月 30 日官方 MCP 单次询价，16:9，无参考文件。不同账户、活动与模式可能改变报价，不限量另看资格。',
      'US renewal rates. Dec 30 MCP quote for one 16:9 clip without references. Offers and account eligibility may vary. Unlimited access is separate.'
    )
  )
  plans(
    'YouArt',
    links.you,
    [
      [bi('基础版', 'Basic'), 9.99, 1000],
      [bi('专业版', 'Pro'), 29.99, 3300],
      [bi('旗舰版', 'Ultra'), 149.99, 18000],
    ],
    [
      [flagship, '480p Draft', 50],
      [flagship, '1080p · ' + bi('草稿转正', 'from draft'), 200],
    ],
    bi(
      '网页付费套餐。草稿每秒 10 额度，转为 1080p 每秒 40 额度。两步分开计费。不限量权益限官网使用。',
      'Web subscriptions. Draft costs 10 credits/s. Rendering that draft at 1080p costs 40 credits/s separately. Unlimited benefits are web-only.'
    ),
    links.youLog
  )
  plans(
    'Pika',
    links.pika,
    [
      ['Starter', 10, 600, 8],
      ['Creator', 35, 2600, 28],
      ['Fancy', 95, 8550, 76],
    ],
    [
      ['Kling 4.0', '1080p', 94],
      ['Seedance 2.5', '720p', 116],
      ['Seedance 2.5', '1080p', 285],
      ['Seedance 2.0', '720p', 76],
      ['Pika 2.5', '720p', 20],
      ['Pika H3 Flex', '768p', 10],
      ['Wan 3.0', '720p', 33],
    ],
    bi(
      '按官网示例的积分消耗折算。Fancy 取最低额度档。',
      'Uses published per-generation credit examples and the entry Fancy tier.'
    )
  )
  plans(
    'Runway',
    links.run,
    [
      ['Standard', 15, 625, 12],
      ['Pro', 35, 2250, 28],
      ['Max', 95, 9500, 76],
    ],
    [
      [flagship, '1080p', 123],
      ['Gen-4.5', bi('标准', 'Standard'), 60],
      ['Seedance 2.6', '720p', 128, 4],
    ],
    bi(
      '个人套餐公开示例。Seedance 的样例为 4 秒，其他为 5 秒。',
      'Individual plans. The Seedance example is four seconds, other examples are five.'
    )
  )
  const libNames = [
    bi('标准版', 'Standard'),
    bi('进阶版', 'Plus'),
    bi('高级版', 'Advanced') + ' 11.7K',
    bi('高级版', 'Advanced') + ' 16.3K',
    bi('豪华版', 'Deluxe'),
    bi('至尊版', 'Ultimate') + ' 50.5K',
    bi('至尊版', 'Ultimate') + ' 66K',
    bi('至尊版', 'Ultimate') + ' 92K',
  ]
  const libFees = [66, 199, 489, 669, 1299, 1999, 2599, 3569]
  const libCredits = [1500, 4600, 11700, 16300, 32800, 50500, 66000, 92000]
  for (const [model, output] of [
    ['Seedance 2.5', [33, 100, 254, 354, 713, 1098, 1435, 2000]],
    ['Seedance 2.0', [56, 170, 433, 604, 1215, 1870, 2444, 3407]],
    ['Kling 3.0', [188, 575, 1463, 2038, 4100, 6313, 8250, 11500]],
    ['Happy Horse 1.0', [63, 192, 488, 679, 1367, 2104, 2750, 3833]],
  ] as const)
    libNames.forEach((tier, i) => {
      const seconds = output[i],
        month = libFees[i],
        quota = libCredits[i]
      list.push({
        band: 'plan',
        platform: 'LibTV',
        source: links.lib,
        currency: '¥',
        tier,
        month,
        quota,
        model,
        spec: '720p',
        price: (month * 5) / seconds,
        unit: '5' + s,
        seconds: 5,
        basis: bi('约 ', '~') + figure(seconds) + s + bi('/月', '/mo'),
        note: bi(
          '官网「开通会员 → 连续包月」个人版的次月续费价。按对比表中每月可用秒数折算，存在取整差异。',
          'Personal monthly renewal. Estimated from the seconds in the membership comparison table. Rounding applies.'
        ),
      })
    })
  for (const [platform, source, model, spec, price, unit] of [
    ['MiniMax', links.mini, 'MiniMax M4', bi('输入', 'Input'), 0.8, tokens],
    ['MiniMax', links.mini, 'MiniMax M4', bi('输出', 'Output'), 3.1, tokens],
    ['Moonshot AI', links.kimi, 'Kimi K3.2 Flash', bi('输入', 'Input'), 0.3, tokens],
    ['Moonshot AI', links.kimi, 'Kimi K3.2 Flash', bi('输出', 'Output'), 1.2, tokens],
    ['Runway', links.runway, 'Gen-4 Image', '720p', 0.05, bi('张', 'image')],
    ['Runway', links.runway, 'Gen-4 Image', '1080p', 0.08, bi('张', 'image')],
    ['Runway', links.runway, 'Gen-4 Image Turbo', bi('任意画质', 'Any resolution'), 0.02, bi('张', 'image')],
  ] as const)
    list.push({
      band: 'other',
      currency: '$',
      platform,
      tier: 'API',
      source,
      model,
      spec,
      price,
      unit,
      basis: unit,
      note: bi(
        '标准调用示例，不计缓存、批处理与限时活动。',
        'Standard usage. Cache pricing, batch pricing and promotions excluded.'
      ),
    })
  return list
}
