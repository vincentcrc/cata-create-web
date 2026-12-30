import { test } from 'node:test'
import { candidates } from './links.mjs'
import assert from 'node:assert/strict'
import {
  collect,
  post,
  discover,
  readEmbed,
  summarize,
  merge,
  day,
  nextEdition,
  edition,
  until,
  sources,
} from './catalog.mjs'
import { daily, fallback, seconds } from './daily.mjs'
import handler from './functions/model-news.mjs'
import seed from './editions.json' with { type: 'json' }
const clock = Date.parse('2026-12-30T02:00:00.000Z')
const id = (t) => String((BigInt(t) - 1288834974657n) << 22n)
const link = (name, when) => 'https://x.com/' + name + '/status/' + id(when)
const url = link('kling_ai', clock - 1800)
const p = post(url, clock)
const embed = {
  author_url: 'https://twitter.com/Kling_ai',
  url,
  html: '<blockquote><p>Introducing <b>Kling 6.1</b> Preview. <a href="https://example.org">spam</a></p></blockquote>',
}
const api = async (site) => (sources.includes(site) ? url : JSON.stringify(embed))

test('curated edition dates use X timestamps, and no draft fields are exposed', () => {
  const live = merge(seed.items, clock)
  assert.equal(live.length, 12)
  assert.equal(live.filter((x) => x.type === 'deal').length, 5)
  for (const row of live) {
    assert.equal(row.platform, post(row.url, clock).platform)
    assert.deepEqual(
      Object.keys(row).sort(),
      ['type', 'platform', 'title', 'titleEn', 'summary', 'summaryEn', 'url', 'publishedAt', 'expiresAt'].sort()
    )
    for (const key of ['title', 'summary', 'titleEn', 'summaryEn'])
      assert.ok(row[key].length > 0 && row[key].length <= 240)
    assert.ok(!/\p{Script=Han}/u.test(row.titleEn + row.summaryEn))
  }
  assert.equal(fallback(clock + 31 * day).items.length, 0)
})
test('only direct, allowlisted recent X posts with matching publisher and original ID count', () => {
  assert.equal(p.stamp, clock - 1800)
  const copy = url.replace('/x.com/', '/twitter.com/')
  assert.equal(post(copy, clock).url, url)
  for (const v of [
    url + '?x',
    url + '/photo/1',
    url.replace('x.com', 'x.com.invalid'),
    url.replace('kling_ai', 'constructor'),
    url.replace('https:', 'http:'),
    link('kling_ai', clock + 1),
    link('kling_ai', clock - 30 * day),
  ])
    assert.equal(post(v, clock), null)
  assert.equal(discover('<div>' + copy + '?src=a</div>', clock)[0].url, url)
  assert.equal(readEmbed(embed, p), 'Introducing Kling 6.1 Preview.')
  for (const change of [
    { url: url.replace('kling_ai', 'OpenAI') },
    { url: link('kling_ai', clock - 100) },
    { html: '<img>' },
    { author_url: 'https://x.com/Unrelated' },
  ])
    assert.equal(readEmbed({ ...embed, ...change }, p), '')
})
test('release and promotion summaries are conservative, omit unverified text and preserve upper bounds', () => {
  for (const raw of [
    'Kling 6.1 will be available soon',
    'Introducing Kling 6.1 in our giveaway',
    'GPT-6.2 Cyber now available',
    '70% off plans',
    '10% off annual plans until February 31',
    'Get 50% off plans until December 29',
    'Monthly plans 100% off until January 18',
    'Meet our new logo',
    'Muse Video 2 debuts at #1 on the leaderboard over Kling 4.5 Preview. Now live on this platform.',
  ])
    assert.equal(summarize(p, raw, clock), null)
  const deal = summarize(p, 'Up to 40% off annual plans until January 2, 2027.', clock)
  assert.match(deal.title, /最高减免 40%/)
  assert.equal(deal.expiresAt, '2027-01-01T16:00:00.000Z')
  assert.equal(summarize(p, 'Gen-4.5 is now available.', clock).type, 'release')
  assert.equal(merge([deal], Date.parse(deal.expiresAt)).length, 0)
  assert.equal(merge([{ ...deal, expiresAt: null }], p.stamp + day * 2).length, 0)
  assert.equal(
    merge([{ ...deal, expiresAt: new Date(clock + 66 * day).toISOString() }], p.stamp + 30 * day).length,
    0
  )
})
test('discovery deduplicates the same original across tips and indexes, never restores changed dates', async () => {
  let checks = 0
  const out = await collect([], ['file:///invalid', url], clock, async (site) => {
    if (!sources.includes(site)) {
      assert.equal(new URL(site).origin, 'https://publish.x.com')
      checks++
    }
    return api(site)
  })
  assert.equal(out.candidates, 1)
  assert.equal(checks, 1)
  assert.equal(out.sourceCount, sources.length)
  assert.equal(out.updated[0].url, url)
  assert.equal(out.updated.length, 1)
  const item = out.updated[0]
  assert.equal(merge([item, item], clock).length, 1)
  assert.equal(merge([{ ...item, publishedAt: new Date(clock).toISOString() }], clock).length, 0)
  assert.equal(merge([item], p.stamp + 30 * day - 1).length, 1)
  assert.equal(merge([item], p.stamp + 30 * day).length, 0)
  assert.equal((await collect(out.updated, [url], clock, api)).candidates, 0)
  const forged = await collect([], [], clock, async (site) =>
    sources.includes(site)
      ? url + ' Introducing Kling 7.0'
      : JSON.stringify({ ...embed, html: '<p>no announcement</p>' })
  )
  assert.equal(forged.updated.length, 0)
})
function storage() {
  const records = new Map()
  let seq = 0
  return {
    getWithMetadata: async (key) => structuredClone(records.get(key) ?? null),
    async setJSON(key, data, options = {}) {
      const prev = records.get(key)
      if (
        (options.onlyIfNew && prev) ||
        (options.onlyIfMatch !== undefined && options.onlyIfMatch !== prev?.etag)
      )
        return { modified: false }
      const etag = String(++seq)
      records.set(key, { data: structuredClone(data), etag })
      return { etag, modified: true }
    },
  }
}
test('Beijing 10:00 boundary, cache cutoffs and earlier expiration', () => {
  assert.equal(edition(clock - 1) + 1, edition(clock))
  assert.equal(nextEdition(clock - 1), clock)
  assert.equal(nextEdition(clock), clock + day)
  assert.equal(seconds({ items: [] }, clock - 5010), 5)
  assert.equal(seconds({ items: [] }, clock), 300)
  const v = seed.items.find((x) => x.expiresAt)
  assert.equal(seconds({ items: [v] }, until(v) - 2200), 2)
  assert.equal(seconds({ items: [v] }, until(v) + 1), 0)
})
test('one on-demand refresh per cycle, shared by readers, new private tip versions can refresh', async () => {
  const store = storage()
  let runs = 0
  const scan = async (known, tips, now) => {
    runs++
    return collect(known, tips, now, api)
  }
  const first = await daily(store, clock - 1, scan)
  assert.equal(first.newCount, 1)
  await daily(store, clock - 1, scan)
  assert.equal(runs, 1)
  await Promise.all([daily(store, clock, scan), daily(store, clock, scan), daily(store, clock, scan)])
  const next = await daily(store, clock + 5000, scan)
  assert.equal(runs, 2)
  assert.equal(next.newCount, 0)
  assert.equal(Date.parse(next.checkedAt), clock)
  await store.setJSON('tips', { links: [url] })
  const tipped = await daily(store, clock + 5001, scan)
  assert.equal(runs, 3)
  assert.deepEqual(Object.keys(tipped).sort(), ['checkedAt', 'items', 'discovery', 'newCount'].sort())
})
test('network failure keeps the last check date, earlier expiry and short retry', async () => {
  const store = storage()
  const bad = async () => {
    throw Error('offline')
  }
  const first = await daily(store, clock, bad)
  assert.equal(first.checkedAt, seed.checkedAt)
  assert.equal(first.discovery, 'saved')
  const result = await daily(store, clock + 5000, async () => {
    assert.fail('too early')
  })
  assert.deepEqual(first, result)
  const second = await daily(store, clock + 1800000, async (k, t, n) => collect(k, t, n, api))
  assert.equal(second.discovery, 'indexed')
  const last = await daily(store, clock + day * 3, bad)
  assert.equal(last.checkedAt, second.checkedAt)
  assert.ok(last.items.every((x) => x.type === 'release'))
})
test('public POST cannot submit a link', async () => {
  const out = await handler(new Request('https://sample.invalid/', { method: 'POST', body: '{}' }))
  assert.equal(out.status, 405)
})

test('a concurrent visit cannot cache last night’s edition past the morning boundary', async () => {
  const store = storage()
  const old = await daily(store, clock - 1000, (items, tips, now) => collect(items, tips, now, api))
  assert.equal(seconds(old, clock + 1), 0)
  let finish
  const pause = new Promise((resolve) => {
    finish = resolve
  })
  const updating = daily(store, clock, async (items, tips, now) => {
    await pause
    return collect(items, tips, now, api)
  })
  const busy = await daily(store, clock + 20)
  assert.equal(busy.refreshing, true)
  assert.equal(seconds(busy, clock + 1000), 0)
  finish()
  const after = await updating
  assert.equal(after.refreshing, undefined)
  assert.equal(seconds(after, clock + 1000), 300)
})

test('membership benefits and API offers require dated terms and a verified author', () => {
  const who = post(link('YouArtStudio', clock - 2200), clock)
  for (const [body, title] of [
    ['New subscribers get 500 bonus credits until January 10, 2027.', '限时赠送积分'],
    ['Unlimited Seedance generations with an annual plan through January 3, 2027.', '限时不限量活动'],
    ['Up to 75% off on all annual plans, valid till 31st December 2026.', '最高减免 75%'],
    ['40% off API models until January 3.', 'API 减免 40%'],
  ]) {
    const item = summarize(who, body, clock)
    assert.equal(item.type, 'deal')
    assert.ok(item.title.endsWith(title))
    assert.ok(until(item) > clock)
  }
  for (const msg of [
    'Unlimited Seedance on the annual plan',
    'Monthly plans without unlimited video until January 10.',
    '30–60% off plans through January 11',
    'Get 20.5% off plans through January 11',
    'No bonus credits until January 12.',
    'Bonus credits for a giveaway until Jan 3',
  ]) {
    assert.equal(summarize(who, msg, clock), null)
  }
})

test('one-time handoff keeps only recent allowlisted public links, no drafts or submitter data', () => {
  const stale = link('kling_ai', clock - 30 * day)
  const x = {
    items: [
      { url, title: 'private content', id: 'private' },
      { url },
      { url: stale },
      { url: url + '?text=data' },
      { url: link('random_fake', clock - 1) },
    ],
  }
  assert.deepEqual(candidates(x, clock), { links: [url] })
  assert.deepEqual(candidates({ links: [url] }, clock), { links: [url] })
  assert.throws(() => candidates({ url }, clock))
  assert.equal(
    candidates({ links: Array.from({ length: 20 }, (_, i) => link('kling_ai', clock - i)) }, clock).links
      .length,
    16
  )
})
