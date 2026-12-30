import { useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  ChartNoAxesCombined,
  ChevronDown,
  CalendarCheck,
  SlidersHorizontal,
  RotateCcw,
  CircleHelp,
  Minus,
  Plus,
  ExternalLink,
} from 'lucide-react'
import { bi } from './i18n'
import { rates, flagship, figure, amount, fee, verifiedDate, type Band, type Rate } from './rates'
import { useStudio } from './ui'
import { seedModelForSlug, seedName, seedVersions, seedVersion, seedSlug } from './seedance'

export const pricingLabel = () => bi('模型调用成本与比价', 'Model pricing')
const scale = (v: Rate, annual: boolean) => (annual && v.yearly ? v.yearly / v.month! : 1)
const pick = (values: string[]) => [...new Set(values)]
const variant = (v: Rate) => [v.band, v.model, v.spec, v.platform, v.tier].join('_')
const basis = (v: Rate) => (v.month ? bi('会员折算', 'Plan est.') : bi('API 计费', 'API'))
export function PricePreview() {
  const { go } = useStudio()
  const all = rates().filter((r) => r.model === flagship && r.spec === '1080p')
  const picks = [
    ['Higgsfield', 'Plus'],
    ['Runway', 'API'],
    ['Runway', 'Pro'],
  ].map(([p, t]) => all.find((r) => r.platform === p && r.tier === t)!)
  return (
    <div className="mini-rates">
      <div className="mini-head">
        <h2>
          <ChartNoAxesCombined />
          {bi('各模型与平台订阅比价', 'Model & plan price comparison')}
        </h2>
        <button className="textbtn" onClick={() => go('pricing')}>
          {bi('全部比价', 'Compare all')}
          <ArrowRight />
        </button>
      </div>
      <table>
        <caption>
          {flagship}　·　1080p　·　{bi('5 秒视频', '5s video')}
        </caption>
        <tbody>
          {picks.map((r) => (
            <tr key={variant(r)}>
              <th scope="row">
                {r.platform}
                <span>{r.tier}</span>
              </th>
              <td>{basis(r)}</td>
              <td>
                {r.month ? '≈ ' : ''}
                {fee(r, r.price)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
const limits = (r: Rate) => (r.month ? Math.floor(r.month / r.price + 1e-7) : 0)
function Detail({ r, annual, count }: { r: Rate; annual: boolean; count: number }) {
  const unit = r.price * scale(r, annual),
    month = (r.month || 0) * scale(r, annual)
  const capacity = limits(r)
  return (
    <div className="rate-facts">
      <div className="rate-math">
        <strong>{bi('计费依据', 'Cost basis')}</strong>
        <span>
          {r.month ? (
            <>
              {annual && (
                <>
                  {amount(r, r.yearly! * 12)}
                  {bi(' 每年，按月均摊为 ', ' per year, equivalent to ')}
                </>
              )}
              {r.credits
                ? amount(r, month) + ' × ' + figure(r.credits) + ' ÷ ' + figure(r.quota!)
                : amount(r, month) + ' × ' + r.unit + ' ÷ ' + r.basis.replace(/约 |~|\/月|\/mo/g, '')}
              {' ≈ ' + fee(r, unit)}
            </>
          ) : (
            <>
              {r.calculation || r.basis}
              {!r.calculation && r.seconds ? '　·　' + r.unit : ''}
              {'　≈ ' + fee(r, unit)}
            </>
          )}
        </span>
        {count > 1 && r.seconds && (
          <span>
            {bi('合计约 ', 'Estimated total ') + fee(r, unit * count) + ' · ' + count + ' × ' + r.unit}
          </span>
        )}
        {r.month && (
          <span>
            {bi(
              '每月约可生成 ' + figure(capacity) + ' 条。',
              'About ' + figure(capacity) + ' clips per month. '
            )}
            {count > capacity && (
              <b>
                {bi(
                  '所选数量超过月度额度，额外费用未计入。',
                  'More than one monthly allowance. Top-ups are excluded.'
                )}
              </b>
            )}
          </span>
        )}
      </div>
      <div>
        <p>{r.note}</p>
        <div className="rate-sources">
          <a href={r.source} target="_blank" rel="noopener noreferrer">
            {bi('查看官方来源', 'Official source')}
            <ExternalLink />
          </a>
          {r.evidence && (
            <a href={r.evidence} target="_blank" rel="noopener noreferrer">
              {bi('扣点说明', 'Credit rules')}
              <ArrowUpRight />
            </a>
          )}
          {r.connect && (
            <a href={r.connect}>
              {bi('连接此模型', 'Connect model')}
              <ArrowRight />
            </a>
          )}
          <small>
            {bi('核验于 ', 'Checked ')}
            {r.checked || verifiedDate}
          </small>
        </div>
      </div>
    </div>
  )
}
type Filter = 'all' | Band
export function Pricing({ preset }: { preset: string[] }) {
  const all = rates()
  const [slug, tab] = preset
  const initialSeed = seedModelForSlug(slug)
  const [band, setBand] = useState<Filter>(initialSeed && (tab === 'api' || tab === 'plan') ? tab : 'all')
  const [model, select] = useState(initialSeed ? seedName(initialSeed) : flagship)
  const [provider, platform] = useState('')
  const [resolution, setSpec] = useState('1080p')
  const [currency, setMoney] = useState('')
  const [bill, setBill] = useState('monthly')
  const [quantity, change] = useState('1')
  const count = Math.max(1, Math.min(9999, parseInt(quantity) || 1))
  const [duration, setDuration] = useState('')
  const [order, sort] = useState('cost')
  const [page, more] = useState(1)
  const [detail, expand] = useState('')
  const reset = () => {
    more(1)
    expand('')
  }
  const setShortcut = (model: string, category = band) => {
    const v = seedVersion(model)
    const suffix = category === 'api' || category === 'plan' ? '/' + category : ''
    history.replaceState(null, '', '#/pricing' + (v ? '/' + seedSlug(v) + suffix : ''))
  }
  const group = (g: Filter, keepSeed = false) => {
    reset()
    setBand(g)
    if (keepSeed && g !== 'other' && seedVersion(model)) {
      setShortcut(model, g)
      platform('')
      setSpec(resolution === '4K' && g === 'plan' ? '1080p' : resolution)
      setDuration('')
      setMoney('')
      setBill('monthly')
      return
    }
    setShortcut('')
    select('')
    platform('')
    setSpec('')
    setMoney('')
    setBill('monthly')
    setDuration('')
  }
  const annual = bill === 'annual'
  const types: [Filter, string][] = [
    ['all', bi('视频总览', 'All video')],
    ['api', bi('官方 API', 'Official APIs')],
    ['plan', bi('视频会员', 'Memberships')],
    ['other', bi('图片与文字', 'Images & text')],
  ]
  const inGroup = all.filter((r) => (band === 'all' ? r.band !== 'other' : r.band === band))
  const sub = inGroup.filter((r) => !model || r.model === model)
  function chooseDimension(field: 'model' | 'platform', value: string) {
    reset()
    const next = field === 'model' ? { model: value, platform: provider } : { model, platform: value }
    const other = field === 'model' ? 'platform' : 'model'
    const matches = inGroup.filter((row) => !value || row[field] === value)
    if (!matches.some((row) => row[other] === next[other])) next[other] = ''
    select(next.model)
    setShortcut(next.model)
    platform(next.platform)
    const compatible = matches.filter((row) => !next[other] || row[other] === next[other])
    const keep = compatible.some((row) => row.spec === resolution)
    if (!keep) setSpec('')
    if (!compatible.some((row) => row.currency === currency && (!keep || row.spec === resolution))) setMoney('')
    setDuration('')
  }
  const matching = sub.filter(
    (r) =>
      (!provider || provider === r.platform) &&
      (!resolution || r.spec === resolution) &&
      (!currency || currency === r.currency) &&
      (!annual || !!r.yearly)
  )
  const durations = pick(matching.flatMap((r) => (r.seconds ? [String(r.seconds)] : []))).sort(
    (a, b) => +a - +b
  )
  const filtered = matching.filter((r) => !duration || String(r.seconds) === duration)
  const dollars = filtered.filter((r) => r.currency === '$').length
  const rows = filtered.sort(
    (a, b) =>
      a.currency.localeCompare(b.currency, 'en') ||
      (order === 'cost'
        ? a.price * scale(a, annual) - b.price * scale(b, annual)
        : order === 'provider'
          ? a.platform.localeCompare(b.platform)
          : a.model.localeCompare(b.model))
  )
  const noMatches = rows.length === 0
  const standardRep = (model === 'Seedance 2.6' || model === 'Seedance 2.5') && band !== 'plan'
  const showRepNote = standardRep && provider === 'Replicate'
  const quick = (name: string) => {
    reset()
    select(name)
    setShortcut(name)
    platform('')
    setSpec('1080p')
    setDuration('')
    setBill('monthly')
    setMoney('')
  }
  const variantLabel =
    band === 'other'
      ? bi('输入 / 输出 / 规格', 'Input / output / resolution')
      : bi('画质与模式', 'Quality and mode')
  return (
    <div className="inner cost-page">
      <header className="rates-intro">
        <div>
          <span className="editorial-kicker">
            <span />
            CATA INDEX
          </span>
          <h1>{pricingLabel()}</h1>
          <p>
            {bi(
              '选择模型和画质，比较同一条视频在不同平台的成本。',
              'Compare generation costs by model, resolution and platform.'
            )}
          </p>
        </div>
        <div className="rates-date">
          <CalendarCheck />
          {bi('价格核验 ', 'Prices checked ')}
          <time>{verifiedDate}</time>
        </div>
      </header>
      <div className="cost-mode">
        <div className="news-filter" role="group" aria-label={bi('比价类别', 'Price category')}>
          {types.map(([key, label]) => (
            <button key={key} aria-pressed={band === key} onClick={() => group(key, true)}>
              {label}
            </button>
          ))}
        </div>
        <button
          className="textbtn clear-cost"
          onClick={() => {
            group('all')
            change('1')
            sort('cost')
            select(flagship)
            setSpec('1080p')
          }}
        >
          <RotateCcw />
          {bi('重置', 'Reset')}
        </button>
      </div>
      <section className="price-paper">
        {band !== 'other' && (
          <div className="rate-shortcuts" role="group" aria-label={bi('同规格比价', 'Match specifications')}>
            <button
              type="button"
              className="all-1080"
              title={bi('同规格跨模型比价', 'Compare all models at this specification')}
              aria-pressed={!model && resolution === '1080p' && !provider && !currency && !annual}
              onClick={() => quick('')}
            >
              {bi('全部', 'All')} · 1080p · {bi('5 秒', '5s')}
            </button>
            {[flagship, ...seedVersions.map(seedName)].map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={model === name && resolution === '1080p' && !provider && !currency && !annual}
                onClick={() => quick(name)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        <div className="cost-options">
          <label>
            {bi('模型', 'Model')}
            <select value={model} onChange={(e) => chooseDimension('model', e.target.value)}>
              <option value="">{bi('全部模型', 'All models')}</option>
              {pick(inGroup.map((r) => r.model))
                .sort()
                .map((x) => (
                  <option key={x}>{x}</option>
                ))}
            </select>
          </label>
          <label>
            {bi('平台', 'Platform')}
            <select value={provider} onChange={(e) => chooseDimension('platform', e.target.value)}>
              <option value="">{bi('全部平台', 'All platforms')}</option>
              {pick(inGroup.map((r) => r.platform))
                .sort()
                .map((x) => (
                  <option key={x}>{x}</option>
                ))}
            </select>
          </label>
          <label>
            {variantLabel}
            <select
              value={resolution}
              onChange={(e) => {
                reset()
                setDuration('')
                setSpec(e.target.value)
              }}
            >
              <option value="">{bi('全部规格', 'All specs')}</option>
              {pick(sub.filter((r) => !provider || r.platform === provider).map((r) => r.spec)).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            {bi('结算币种', 'Currency')}
            <select
              value={currency}
              onChange={(e) => {
                reset()
                setDuration('')
                setMoney(e.target.value)
              }}
            >
              <option value="">{bi('全部币种', 'Any currency')}</option>
              <option value="$">USD</option>
              <option value="¥">CNY</option>
            </select>
          </label>
          {band === 'plan' && (
            <label>
              {bi('付费周期', 'Billing')}
              <select
                value={bill}
                onChange={(e) => {
                  reset()
                  setDuration('')
                  setBill(e.target.value)
                }}
              >
                <option value="monthly">{bi('按月付', 'Monthly')}</option>
                <option value="annual">{bi('按年付', 'Yearly')}</option>
              </select>
            </label>
          )}
          {band !== 'other' && (
            <div className="clip-amount">
              <label htmlFor="cost-clips">{bi('生成条数', 'Clips')}</label>
              <div>
                <button
                  type="button"
                  aria-label={bi('减少一条', 'Remove one clip')}
                  disabled={count <= 1}
                  onClick={() => change(String(count - 1))}
                >
                  <Minus aria-hidden />
                </button>
                <input
                  id="cost-clips"
                  min={1}
                  max={9999}
                  step="1"
                  inputMode="numeric"
                  type="number"
                  value={quantity}
                  onChange={(e) => {
                    const n = e.currentTarget.valueAsNumber
                    change(Number.isFinite(n) ? String(Math.min(9999, Math.max(1, Math.trunc(n)))) : '')
                  }}
                  onBlur={() => change(String(count))}
                />
                <button
                  type="button"
                  aria-label={bi('增加一条', 'Add one clip')}
                  disabled={count >= 9999}
                  onClick={() => change(String(count + 1))}
                >
                  <Plus aria-hidden />
                </button>
              </div>
            </div>
          )}
        </div>
        <aside className="compare-legend">
          <CircleHelp />
          <div>
            {band === 'other'
              ? bi(
                  '图像按张、文本按百万 tokens 单独计价。',
                  'Images are priced per output and text per million tokens.'
                )
              : band === 'api'
                ? seedVersion(model)
                  ? bi(
                      '字节跳动 Seedance · 16:9 文生视频，无视频输入。按公开常规价估算，不含限时折扣。',
                      'ByteDance Seedance · 16:9 text to video with no input video. Standard public rates, excluding promotions.'
                    )
                  : bi(
                      '按 API 公开常规价折算，按币种分组。展开可查计费条件和官方来源。',
                      'Standard API rates grouped by currency. Open a row for billing terms and official sources.'
                    )
                : bi(
                    '会员成本按用完当月额度估算，订阅需支付整期费用。不同规格、时长和币种分开看，未计限时活动和不限量权益。',
                    'Membership estimates assume all monthly credits are used. The full billing period is charged. Compare matching formats, durations and currencies. Offers and unlimited plans excluded.'
                  )}
            {band === 'plan' && seedVersion(model) && !provider && (
              <span className="replicate-spec">
                {bi(
                  'Higgsfield Starter 仅列出 2.0 Fast 和 Mini，未纳入此版本。',
                  'Higgsfield Starter lists only 2.0 Fast and Mini, so it is excluded for this version.'
                )}
              </span>
            )}
            {standardRep && (showRepNote || (!provider && resolution === '1080p' && currency !== '¥')) && (
              <span className="replicate-spec">
                {bi(
                  'Replicate 的 ' + model + ' 仅列出 720p 和 4K 报价。',
                  'Replicate lists only 720p and 4K for ' + model + '. '
                )}
                {!showRepNote && (
                  <button
                    type="button"
                    onClick={() => {
                      reset()
                      setDuration('')
                      setSpec('720p')
                    }}
                  >
                    {bi('比较 720p', 'Compare 720p')}
                    <ArrowRight />
                  </button>
                )}
              </span>
            )}
            {annual && bi(' 仅显示已核实年付价格的档位。', ' Showing verified annual plans only.')}
          </div>
        </aside>
        <div className="table-info">
          <span role="status">
            {bi('共 ', '') + rows.length + bi(' 项', ' results')}
            {dollars > 0 && dollars < rows.length && bi(' · 币种分组', ' · Grouped by currency')}
          </span>
          <div className="grow" />
          {durations.length > 1 && (
            <select
              className="rate-duration"
              aria-label={bi('视频时长', 'Clip duration')}
              value={duration}
              onChange={(e) => {
                reset()
                setDuration(e.target.value)
              }}
            >
              <option value="">{bi('全部时长', 'Any duration')}</option>
              {durations.map((d) => (
                <option key={d} value={d}>
                  {d + bi(' 秒', 's')}
                </option>
              ))}
            </select>
          )}
          <label>
            <SlidersHorizontal />
            <select
              aria-label={bi('排序方式', 'Sort order')}
              value={order}
              onChange={(e) => {
                reset()
                sort(e.target.value)
              }}
            >
              <option value="cost">{bi('单位估价从低到高', 'Unit cost: low to high')}</option>
              <option value="provider">{bi('按平台排列', 'By platform')}</option>
              <option value="model">{bi('按模型排列', 'By model')}</option>
            </select>
          </label>
        </div>
        <div className="cost-matrix">
          <div className="rate-head">
            <span>{bi('平台与档位', 'Provider & plan')}</span>
            <span>{bi('模型与规格', 'Model & spec')}</span>
            <span>{bi('计费基准', 'Billing basis')}</span>
            <span>
              {band === 'plan' && annual
                ? bi('年付月均 / 月额度', 'Mo. equiv. / quota')
                : bi('月费 / 月额度', 'Monthly / quota')}
            </span>
            <span>
              {band === 'other'
                ? bi('单价', 'Price')
                : bi(count > 1 ? count + ' 条估算' : '单条估算', count > 1 ? count + ' clips' : 'Per clip')}
            </span>
            <span />
          </div>
          {rows.slice(0, page * 24).map((r) => {
            const key = variant(r),
              isOpen = key === detail
            const n = band === 'other' ? 1 : count
            return (
              <div className={'rate-line' + (isOpen ? ' is-open' : '')} key={key}>
                <button
                  aria-expanded={isOpen}
                  className="rate-record"
                  onClick={() => expand(isOpen ? '' : key)}
                >
                  <span>
                    <b>{r.platform}</b>
                    <small>{r.tier}</small>
                  </span>
                  <span>
                    <b>{r.model}</b>
                    <small>{r.spec}</small>
                  </span>
                  <span>
                    <b>{r.basis}</b>
                    <small>{r.seconds ? r.unit : bi('标准用量', 'Per unit')}</small>
                  </span>
                  <span>
                    {r.month ? (
                      <>
                        <b>{amount(r, r.month * scale(r, annual), 0)}</b>
                        <small>{figure(r.quota!) + bi(' 积分', ' credits')}</small>
                      </>
                    ) : (
                      <small>{bi('按量计费', 'Pay as you go')}</small>
                    )}
                  </span>
                  <span>
                    <b>
                      {r.month ? '≈ ' : ''}
                      {fee(r, r.price * scale(r, annual) * n)}
                    </b>
                    <small>
                      {r.month && n > limits(r)
                        ? bi('超月度额度', 'Over quota')
                        : r.seconds
                          ? n + ' × ' + r.unit
                          : r.unit}
                    </small>
                  </span>
                  <ChevronDown />
                </button>
                {isOpen && <Detail r={r} count={count} annual={annual} />}
              </div>
            )
          })}
          {noMatches ? (
            <div className="empty">
              <SlidersHorizontal />
              {annual
                ? bi('这个组合暂无核实过的年付报价', 'No verified annual price for this selection')
                : bi('暂时没有这个组合的公开报价', 'No verified price for this combination')}
              {annual && (
                <button
                  className="btn outline small"
                  onClick={() => {
                    reset()
                    setDuration('')
                    setBill('monthly')
                  }}
                >
                  {bi('查看月付', 'View monthly')}
                </button>
              )}
              <button className="btn outline small" onClick={() => group(band)}>
                {bi('清除条件', 'Clear filters')}
              </button>
            </div>
          ) : (
            rows.length > page * 24 && (
              <button className="btn outline load-more" onClick={() => more(page + 1)}>
                {bi('再看 ', 'Show ') + Math.min(24, rows.length - page * 24) + bi(' 项', ' more')}
                <ChevronDown />
              </button>
            )
          )}
        </div>
      </section>
      <p className="rate-bottom">
        {bi(
          '展开任意一行查看计算方式与官方出处。价格为核验日快照，实际扣费以账号结算页和生成前的报价为准。',
          'Open a row for calculations and official sources. Prices are a dated snapshot. Check your account and quote before generating.'
        )}
      </p>
    </div>
  )
}
