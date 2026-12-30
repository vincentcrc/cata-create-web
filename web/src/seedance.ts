import { bi } from './i18n'
import type { Rate } from './rates'

// Public, non-video-input rates for one 16:9 text prompt. Columns are 720p, 1080p, 4K.
// A missing cell is not a zero or a license to interpolate from a different resolution.
export const seedChecked = '2026-12-30'
export const seedVersions = ['2.6', '2.6-flash', '2.5', '2.0'] as const
export type SeedVersion = (typeof seedVersions)[number]
export const seedProviders = ['ark', 'byteplus', 'fal', 'replicate', 'runway'] as const
export type SeedProvider = (typeof seedProviders)[number]
export const qualities = ['720p', '1080p', '4k'] as const
export type Quality = (typeof qualities)[number]
type Matrix = Record<SeedVersion, readonly [number, number | null, number | null]>
export const qualityLabel = (q: Quality) => (q === '4k' ? '4K' : q)
export const seedName = (v: SeedVersion) => 'Seedance ' + v.replace('-flash', ' Flash')
export const seedVersion = (model: string) => seedVersions.find((v) => seedName(v) === model)
export const seedSlug = (v: SeedVersion) => 'seedance-' + v
export const seedModelForSlug = (slug?: string) => seedVersions.find((v) => seedSlug(v) === slug)
export const isSeedProvider = (name: string): name is SeedProvider => seedProviders.some((p) => p === name)
export const isLocalSeed = (name: string): name is 'fal' | 'replicate' | 'runway' =>
  name === 'fal' || name === 'replicate' || name === 'runway'
const ids: Record<SeedVersion, string> = {
  '2.6': '2-6-261215',
  '2.6-flash': '2-6-flash-261215',
  '2.5': '2-5-260628',
  '2.0': '2-0-260128',
}
export function seedId(provider: SeedProvider, v: SeedVersion) {
  if (provider === 'runway')
    return v === '2.6-flash' ? '' : v === '2.0' ? 'seedance2' : 'seedance' + v.replace('.', '_')
  if (provider === 'fal') return 'bytedance/' + seedSlug(v).replace('-flash', '/flash') + '/text-to-video'
  if (provider === 'replicate') return 'bytedance/' + seedSlug(v)
  return (provider === 'ark' ? 'doubao' : 'dreamina') + '-seedance-' + ids[v]
}
export function seedMatch(provider: string, id: string) {
  return id && isSeedProvider(provider) ? seedVersions.find((v) => seedId(provider, v) === id) : undefined
}
export const seedPlatform = (provider: SeedProvider) =>
  ({
    ark: bi('火山方舟', 'Volcengine Ark'),
    byteplus: 'BytePlus ModelArk',
    fal: 'fal.ai',
    replicate: 'Replicate',
    runway: 'Runway',
  })[provider]
export const arkPrice = 'https://docs.volcengine.com/docs/ark/model-pricing?lang=zh&redirect=1'
export const bytePrice = 'https://docs.byteplus.com/en/docs/ModelArk/model-pricing?redirect=1'
const runwaySource = 'https://docs.dev.runwayml.com/guides/pricing/'
const apiHiggs = (v: SeedVersion) => 'https://open.higgsfield.ai/models/' + seedId('fal', v) + '/playground'
export const seedSource = (p: SeedProvider, v: SeedVersion) =>
  ({
    ark: arkPrice,
    byteplus: bytePrice,
    fal: 'https://fal.ai/models/' + seedId('fal', v),
    runway: runwaySource,
    replicate: 'https://replicate.com/' + seedId('replicate', v),
  })[p]

// Online, no reference video. Unit is per million tokens. Use the actual published sample
// for a single 5s clip: billing geometry can differ from the nominal frame dimensions.
const arkPerMillion: Matrix = {
  '2.6': [70, 77, 31],
  '2.6-flash': [28, 25, null],
  '2.5': [70, 77, 31],
  '2.0': [46, 51, 26],
}
const bytePerMillion: Matrix = {
  '2.6': [11.7, 12.8, 5.2],
  '2.6-flash': [4.7, 4.2, null],
  '2.5': [10.7, 11.7, 4.7],
  '2.0': [7, 7.7, 4],
}
const arkExample: Matrix = {
  '2.6': [7.56, 18.71, 30.13],
  '2.6-flash': [3.02, 6.08, null],
  '2.5': [7.56, 18.71, 30.13],
  '2.0': [4.97, 12.39, 25.27],
}
const byteExample: Matrix = {
  '2.6': [1.264, 3.11, 5.054],
  '2.6-flash': [0.508, 1.021, null],
  '2.5': [1.156, 2.843, 4.568],
  '2.0': [0.76, 1.87, 3.89],
}
// fal global text-to-video endpoint, not the separate /us/ route. Rates per 1K tokens.
// estimate_cost: duration="5", aspect_ratio="16:9", generate_audio=false, no media.
// Use list_price_usd (or the undiscounted quote), never a user's discounted price.
const falPerThousand: Matrix = {
  '2.6': [0.0234, 0.0256, 0.0104],
  '2.6-flash': [0.0094, 0.0084, null],
  '2.5': [0.0214, 0.0234, 0.0094],
  '2.0': [0.014, 0.014, 0.008],
}
const falList: Matrix = {
  '2.6': [2.54826, 6.27264, 10.19304],
  '2.6-flash': [1.02366, 2.05821, null],
  '2.5': [2.33046, 5.73642729, 9.21294],
  '2.0': [1.5246, 3.43035, 7.840792159],
}
// Replicate calls this price variant non_video_in. Only Flash and 2.0 list 1080p.
const replicatePerSecond: Matrix = {
  '2.6': [0.2527, null, 1.22],
  '2.6-flash': [0.1015, 0.2041, null],
  '2.5': [0.2312, null, 1.1],
  '2.0': [0.18, 0.45, 1],
}
const higgsPerSecond: Matrix = {
  '2.6': [0.2647, 0.6518, 1.1052],
  '2.6-flash': [0.12, 0.24, null],
  '2.5': [0.2647, 0.6518, 1.1052],
  '2.0': [0.1735, 0.4293, 0.8907],
}
const runwayCredits: Partial<Matrix> = {
  '2.6': [32, 72, 117],
  '2.5': [30, 68, 110],
  '2.0': [30, 40, 150],
}
export function seedQualities(p: SeedProvider, v: SeedVersion) {
  const grid = {
    ark: arkExample,
    byteplus: byteExample,
    fal: falList,
    replicate: replicatePerSecond,
    runway: runwayCredits,
  }[p]
  return qualities.filter((_, i) => grid[v]?.[i] != null)
}
export function seedLink(p: SeedProvider, v: SeedVersion, q: Quality) {
  return '#/services/' + [seedSlug(v), p, q].join('/')
}
export function seedRates(): Rate[] {
  const rows: Rate[] = []
  const s = bi('秒', 's')
  const t = bi('百万 tokens', 'M tokens')
  const clip = bi('16:9 文生视频，5 秒，无输入视频。', '16:9 text to video, 5 seconds, no video input. ')
  for (const v of seedVersions) {
    for (const [i, quality] of qualities.entries()) {
      const add = (
        platform: string,
        source: string,
        price: number,
        basis: string,
        calculation: string,
        note: string,
        provider?: SeedProvider
      ) =>
        rows.push({
          band: 'api',
          platform,
          tier: 'API',
          model: seedName(v),
          spec: qualityLabel(quality),
          price,
          basis,
          source,
          calculation,
          note: clip + note,
          checked: seedChecked,
          seconds: 5,
          unit: '5' + s,
          currency: provider === 'ark' ? '¥' : '$',
          connect: provider ? seedLink(provider, v, quality) : undefined,
        })
      for (const p of ['ark', 'byteplus'] as const) {
        const rate = (p === 'ark' ? arkPerMillion : bytePerMillion)[v][i]
        const sample = (p === 'ark' ? arkExample : byteExample)[v][i]
        if (rate === null || sample === null) continue
        const basis = (p === 'ark' ? '¥' : '$') + rate + ' / ' + t
        add(
          seedPlatform(p),
          seedSource(p, v),
          sample,
          basis,
          basis + bi(' · 官方 5 秒样例', ' · official 5s example'),
          bi(
            '在线推理采用官方单条示例，按实际 tokens 结算。',
            'Online inference, based on the published example. Actual tokens are billed. '
          ) +
            (v === '2.6-flash'
              ? bi(
                  '表中为常规价，核验时平台另有限时八折。',
                  'List price. A temporary 20% reduction was advertised at verification. '
                )
              : '') +
            seedId(p, v),
          p
        )
      }
      const falRate = falPerThousand[v][i],
        list = falList[v][i]
      if (falRate !== null && list !== null) {
        const basis = '$' + falRate + ' / 1K tokens'
        add(
          'fal.ai',
          seedSource('fal', v),
          list,
          basis,
          bi('fal 标价估算', 'fal list estimate') + ' · $' + list,
          bi(
            '采用 fal 官方估价工具在该规格下的折前报价，未套用个人折扣。模型页列出 token 单价，实际按用量结算。',
            'Uses the fal estimator’s list price for these settings, before account discounts. The model page shows the token rate. Actual usage is billed. '
          ) + (v === '2.0' ? bi('该版本的报价为近似值。', 'This version has an approximate quote.') : ''),
          'fal'
        )
      }
      const rep = replicatePerSecond[v][i]
      const higgs = higgsPerSecond[v][i]
      for (const [p, rate] of [
        ['Replicate', rep],
        ['Higgsfield', higgs],
      ] as const) {
        if (rate === null) continue
        const isRep = p === 'Replicate'
        add(
          p,
          isRep ? seedSource('replicate', v) : apiHiggs(v),
          rate * 5,
          '$' + rate + '/' + s,
          '$' + rate + '/' + s + ' × 5' + s,
          isRep
            ? bi('按 non_video_in 档的输出秒数计费。', 'Billed per output second at the non_video_in rate.')
            : bi(
                '使用开发者 API 常规价。会员积分和限时折扣另计。',
                'Standard developer API rate. Membership credits and temporary discounts are separate.'
              ),
          isRep ? 'replicate' : undefined
        )
      }
      const credits = runwayCredits[v]?.[i]
      if (credits) {
        const basis = credits + bi(' 积分/秒', ' credits/s')
        add(
          'Runway',
          runwaySource,
          (credits * 5) / 100,
          basis,
          basis + ' × 5' + s + ' × $0.01',
          bi(
            '开发者积分每点 $0.01，本规格已达到最低计费量。',
            'Developer credits are $0.01 each. This clip meets the minimum charge.'
          ),
          'runway'
        )
      }
    }
  }
  return rows
}
