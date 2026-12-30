// Discovery pages supply links only. Titles, dates and offers are checked against
// the publisher's own X post. Never use the feed's summaries or embedded HTML.
export const sources = [
  'https://launcharchive.ai/launches/this-week',
  'https://latent.space/feed',
  'https://www.techmeme.com/',
  'https://launcharchive.ai/launches/this-month',
]
export const day = 86400000
export const edition = (now) => Math.floor((now - 7200000) / day)
export const nextEdition = (now) => (edition(now) + 1) * day + 7200000
const publishers = {
  magiai_hq: 'MAGI',
  sandai_hq: 'Sand.ai',
  kimi_moonshot: 'Moonshot AI',
  higgsfield: 'Higgsfield',
  zai_org: 'Z.ai',
  dreamina_ai: 'Dreamina',
  kling_ai: 'Kling AI',
  youartstudio: 'YouArt',
  higgsfield_ai: 'Higgsfield API',
  viduai_official: 'Vidu',
  invideoofficial: 'invideo',
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  openaidevs: 'OpenAI',
  anthropicai: 'Anthropic',
  claudeai: 'Claude',
  googledeepmind: 'Google DeepMind',
  googleai: 'Google AI',
  googleaidevs: 'Google AI',
  geminiapp: 'Gemini',
  pika_labs: 'Pika',
  runwayml: 'Runway',
  blackforestlabs: 'Black Forest Labs',
  hailuo_ai: 'Hailuo',
  minimax_ai: 'MiniMax',
  alibaba_qwen: 'Qwen',
  deepseek_ai: 'DeepSeek',
  mistralai: 'Mistral AI',
  elevenlabsio: 'ElevenLabs',
  wan_ai: 'Wan',
  luma_ai: 'Luma',
  fal: 'fal',
  xai: 'xAI',
  midjourney: 'Midjourney',
  ideogram_ai: 'Ideogram',
  stabilityai: 'Stability AI',
  bytedanceseed: 'ByteDance Seed',
  byteplusglobal: 'BytePlus',
  heygen_official: 'HeyGen',
  adobefirefly: 'Adobe Firefly',
  fishaudio: 'Fish Audio',
}
export function post(url, now = Date.now()) {
  if (typeof url !== 'string') return null
  const m = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/([a-z0-9_]{1,20})\/status\/(\d{18,20})$/i.exec(url)
  if (!m) return null
  const name = m[1].toLowerCase()
  if (!Object.hasOwn(publishers, name)) return null
  const id = m[2],
    stamp = Number((BigInt(id) >> 22n) + 1288834974657n)
  if (stamp > now || now - stamp >= 30 * day) return null
  return { id, stamp, name, platform: publishers[name], url: 'https://x.com/' + m[1] + '/status/' + id }
}
export function discover(text, now = Date.now()) {
  const found = []
  for (const m of text.matchAll(
    /https:\/\/(?:www\.)?(?:x|twitter)\.com\/[a-z\d_]{1,20}\/status\/\d{18,20}(?!\d)/gi
  )) {
    const p = post(m[0], now)
    if (p) found.push(p)
  }
  return found
}
export function until(item) {
  const start = Date.parse(item.publishedAt)
  return Math.min(
    start + day * 30,
    item.type === 'deal' ? (item.expiresAt ? Date.parse(item.expiresAt) : start + day * 2) : Infinity
  )
}
export function merge(items, now = Date.now()) {
  const ids = new Set(),
    seen = new Set(),
    rows = []
  for (const item of items) {
    const p = post(item?.url, now)
    if (
      !p ||
      !['deal', 'release'].includes(item.type) ||
      ids.has(p.id) ||
      Date.parse(item.publishedAt) !== p.stamp ||
      !(until(item) > now)
    )
      continue
    const key = item.platform + '/' + item.title
    if (seen.has(key)) continue
    seen.add(key)
    ids.add(p.id)
    rows.push(item)
  }
  return rows.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 48)
}
function bodyText(s) {
  return s
    .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:amp|#38);/g, '&')
    .replace(/&#(?:39|x27);/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
export function readEmbed(d, p) {
  const author = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w+)\/?$/i.exec(d?.author_url || '')?.[1]
  const canonical = post(d?.url, p.stamp)
  if (
    author?.toLowerCase() !== p.name ||
    canonical?.id !== p.id ||
    canonical?.name !== p.name ||
    typeof d.html !== 'string'
  )
    return ''
  const body = d.html.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]
  return body ? bodyText(body).slice(0, 900) : ''
}
export async function getText(url, max, timeout = 4600) {
  const res = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
    headers: { 'User-Agent': 'CataCreateWeb/1.2 (+https://github.com/vincentcrc/cata-create-web)' },
  })
  if (!res.ok || !res.body || Number(res.headers.get('Content-Length')) > max) throw Error('Source unavailable')
  let length = 0,
    content = ''
  const decoder = new TextDecoder()
  for await (const chunk of res.body) {
    length += chunk.length
    if (length > max) throw Error('Source exceeds limit')
    content += decoder.decode(chunk, { stream: true })
  }
  return content + decoder.decode()
}
export async function verify(p, reader = getText) {
  const u = new URL('https://publish.x.com/oembed')
  u.search = new URLSearchParams({
    url: p.url.replace('https://x.com/', 'https://twitter.com/'),
    omit_script: 'true',
    dnt: 'true',
  }).toString()
  return readEmbed(JSON.parse(await reader(u.href, 65536, 3200)), p)
}
// The headline is derived from a short product name, never from arbitrary HTML.
// Discount cards require a percentage, offer type and a parseable end date.
const product =
  /\b(?:Seedance|MAGI|Gen|Muse Video|Kling|Hailuo|MiniMax[- ]?H?|Veo|Qwen|Wan|Sora|Vidu|Kimi K?|GLM|GPT|Grok|Claude (?:Opus|Sonnet|Haiku)|Gemini|DeepSeek[- ]?[RV]?|Mistral|Pika|Luma Ray|FLUX|Eleven v?)[ -]?\d+(?:\.\d+){0,2}(?: (?:Preview|Flash|Pro|Turbo|Lite|Max|Fast|Nano|Omni|Ultra))?\b/i
function endDate(text, stamp) {
  const normal = text.replace(
    /\b([0-9]{1,2})(?:st|nd|rd|th)?\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\b/gi,
    '$2 $1'
  )
  const m = normal.match(
    /(?:until|through|till|ends(?: on)?|expires(?: on)?)\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\s+([0-9]{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d\d))?\b/i
  )
  if (!m) return null
  const month = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(
    m[1].toLowerCase().slice(0, 3)
  )
  const date = new Date(stamp)
  const year = m[3] ? Number(m[3]) : date.getUTCFullYear() + (month === 0 && date.getUTCMonth() === 11 ? 1 : 0)
  // Stop at the start of an ambiguously timed end date rather than extending an offer.
  const end = Date.UTC(year, month, +m[2]) - 8 * 3600000
  if (end <= stamp || end - stamp > 90 * day || new Date(end + 8 * 3600000).getUTCMonth() !== month) return null
  return new Date(end).toISOString()
}
// Show an estimated listing window only when the publisher clearly ties the discount to
// a live launch. A trial or countdown that begins per account has no common expiry.
function launchDiscount(p, text, offer, now) {
  if (
    !offer ||
    !/^(?:youartstudio|higgsfield|higgsfield_ai|dreamina_ai|viduai_official|kling_ai|invideoofficial|runwayml|pika_labs)$/.test(
      p.name
    )
  )
    return null
  const m = text.match(product)
  if (!m || m.index > 60 || m.index >= offer.index || offer.index - m.index > 155) return null
  const intro = text.slice(m.index + m[0].length, offer.index)
  if (!/^\s+(?:is\s+)?now\s+(?:live|available)\b/i.test(intro)) return null
  const announcedOn = intro.match(/\b(?:live|available)\s+on\s+@?([\w.]+)/i)?.[1]
  if (
    announcedOn &&
    ![p.name, p.platform.replace(/\s/g, '').toLowerCase()].includes(
      announcedOn.replace(/\.$/, '').toLowerCase()
    )
  )
    return null
  if (
    /\b(?:trial|after|before|first|signup|sign-up|once|each|starts?|starting|started|from|yesterday|ends?|until|through|till|expires?|expired|renewals?|subscribers?|sign up|limited to)\b/i.test(
      text
    ) ||
    text.match(/%\s*off\b/gi)?.length !== 1 ||
    product.test(intro)
  )
    return null
  const span = text
    .slice(offer.index + offer[0].length)
    .match(/^\s+for\s+(?:the\s+next\s+)?([1-9]|[12]\d|30)\s+days?(?=$|[.!](?:\s|$))/i)
  if (!span) return null
  const days = Number(span[1])
  const end = p.stamp + days * day
  if (end <= now) return null
  return {
    title: p.platform + ' · ' + m[0] + ' ' + (offer[1] ? '最高' : '') + '减免 ' + offer[2] + '%',
    titleEn: p.platform + ' · ' + m[0] + ' ' + (offer[1] ? 'up to ' : '') + offer[2] + '% off',
    expiresAt: new Date(end).toISOString(),
    summary: '原帖称活动持续 ' + days + ' 天。展示期限按发帖时间估算，实际价格和截止时间以平台结算页为准。',
    summaryEn:
      'The post advertises ' +
      days +
      (days === 1 ? ' day' : ' days') +
      '. Listing window estimated from the post time. Confirm the price and deadline at checkout.',
  }
}
export function summarize(p, text, now = Date.now()) {
  if (
    !text ||
    /\b(?:giveaway|referral|contest|leaderboard|ranked|comparison|versus|vs\.?|affiliate|scam|canceled|postponed|expired|rumor|cyber|exploit|april fools?|waitlist|might|could|preview next|not available|not yet|soon|tomorrow|starts on|coming soon|no longer|ending support)\b/i.test(
      text
    )
  )
    return null
  const base = {
    platform: p.platform,
    url: p.url,
    publishedAt: new Date(p.stamp).toISOString(),
    expiresAt: null,
  }
  const offer = text.match(/\b(up to\s+)?([1-9]\d?)%\s*off\b/i)
  const member = /\b(?:subscriptions?|credits?|plans?|membership|annual|monthly|subscribers?)\b/i.test(text)
  const api = /\bAPI\b/.test(text)
  const bonus =
    /\b(?:extra|bonus|additional) (?:[0-9,]+ )?(?:generation )?credits?\b|\b\d[\d,]* (?:extra|bonus|additional) credits?\b/i.test(
      text
    )
  const unlimited = /\bunlimited\s+(?:access|video|generations?|images?|Kling|Seedance|MAGI|Veo)\b/i.test(text)
  if (offer || bonus || unlimited) {
    if (
      /\b(?:no|not|without|previously|no longer)\s+(?:an?\s+)?(?:\d+%\s+off|unlimited|extra|bonus|additional)|\d+\.\d+%|\d+\s*[-–]\s*\d+%|sold out|\bend(?:ed|ing) early\b/i.test(
        text
      )
    )
      return null
    const launch = launchDiscount(p, text, offer, now)
    if (launch) return { ...base, type: 'deal', ...launch }
    const end = endDate(text, p.stamp)
    if (!end || Date.parse(end) <= now || !(member || (offer && api))) return null
    const name = api && !member ? 'API ' : ''
    const zh = offer
      ? name + (offer[1] ? '最高' : '') + '减免 ' + offer[2] + '%'
      : bonus
        ? '限时赠送积分'
        : '限时不限量活动'
    const en = offer
      ? name + (offer[1] ? 'Up to ' : '') + offer[2] + '% off'
      : bonus
        ? 'Bonus credits'
        : 'Limited-time unlimited access'
    return {
      ...base,
      type: 'deal',
      expiresAt: end,
      title: p.platform + ' ' + zh,
      titleEn: p.platform + ' · ' + en,
      summary: '请核对原帖的套餐、适用模型、地区和有效期，活动不一定适用于所有账户。',
      summaryEn:
        'Check eligible plans, markets and end date in the original announcement. Restrictions may apply.',
    }
  }
  const matched = text.match(product)
  const model = matched?.[0]
  if (!matched || matched.index > 140) return null
  const context = text.slice(Math.max(0, matched.index - 58), matched.index + model.length + 60)
  if (
    !model ||
    !/(?:introducing|we (?:just )?released|(?:now (?:officially )?|generally )available|launch(?:ed|ing)?\b|now live|now open[ -](?:source|weight)|正式上|发布|开放)/i.test(
      context
    ) ||
    /pricing|sale|discount|promotion|offers?|coupon|\bunlimited\b|\d+%\s*off/i.test(text)
  )
    return null
  const open = /now open[ -](?:source|weight)/i.test(context)
  const available = /now (?:officially )?(?:live|available) on\b/i.test(context)
  return {
    ...base,
    type: 'release',
    title: model + (open ? ' 开放权重' : available ? ' 登陆 ' + p.platform : ' 发布动态'),
    titleEn: model + (open ? ' weights released' : available ? ' on ' + p.platform : ' release news'),
    summary: '查看 ' + p.platform + ' 发布的模型说明、适用场景和开放范围。',
    summaryEn: 'See the announcement from ' + p.platform + ' for release details and availability.',
  }
}
export async function collect(known, links = [], now = Date.now(), reader = getText) {
  const indexed = await Promise.allSettled(sources.map((s) => reader(s, 3100000).then((t) => discover(t, now))))
  const dirs = indexed.filter((x) => x.status === 'fulfilled').map((x) => x.value)
  const old = new Set(known.map((v) => post(v.url, now)?.id))
  const ids = new Set()
  const producer =
    /^(?:higgsfield(_ai)?|youartstudio|kling_ai|magiai_hq|dreamina_ai|bytedanceseed|viduai_official|runwayml|sandai_hq|pika_labs|invideoofficial)$/
  const candidates = [
    ...links.map((u) => post(u, now)),
    ...dirs
      .flat()
      .sort((a, b) => Number(producer.test(b.name)) - Number(producer.test(a.name)) || b.stamp - a.stamp),
  ]
    .filter((p) => {
      if (!p || old.has(p.id) || ids.has(p.id)) return false
      ids.add(p.id)
      return true
    })
    .slice(0, 24)
  const checked = []
  let successes = 0
  async function worker() {
    while (candidates.length) {
      const p = candidates.shift()
      try {
        const verified = await verify(p, reader)
        if (verified) successes++
        const entry = summarize(p, verified, now)
        if (entry) checked.push(entry)
      } catch {
        /* Partial failures never promote unverified posts. */
      }
    }
  }
  const wanted = candidates.length
  await Promise.all(Array.from({ length: 6 }, worker))
  return {
    updated: merge([...known, ...checked], now),
    sourceCount: dirs.filter((d) => d.length).length,
    verified: successes,
    candidates: wanted,
    added: checked.length,
  }
}
