import { collect, merge, edition, nextEdition, until } from './catalog.mjs'
import seed from './editions.json' with { type: 'json' }

// Re-evaluate existing candidate links once when the recognition rules change.
const rules = 2
const clean = (status, now) => ({
  checkedAt: status?.checkedAt || seed.checkedAt,
  items: merge([...seed.items, ...(status?.items || [])], now),
  discovery: status?.discovery ?? 'curated',
  ...(Number.isInteger(status?.newCount) ? { newCount: status.newCount } : {}),
})
export function seconds(feed, now) {
  if (feed.refreshing || (feed.discovery !== 'saved' && edition(Date.parse(feed.checkedAt)) < edition(now)))
    return 0
  const cutoff = Math.min(nextEdition(now), ...feed.items.map(until))
  return Math.max(0, Math.min(300, Math.floor((cutoff - now) / 1000)))
}
// A public request refreshes the shared edition after 02:00 UTC. Contending
// requests keep reading the last good value. A crashed writer loses its lease.
export async function daily(store, now = Date.now(), scan = collect) {
  const [saved, received] = await Promise.all([
    store.getWithMetadata('bulletin', { type: 'json' }),
    store.getWithMetadata('tips', { type: 'json' }),
  ])
  const prior = saved?.data || {},
    last = clean(prior, now)
  const batch = received?.etag || '',
    cycle = edition(now)
  if (prior.busyUntil > now) return { ...last, refreshing: true }
  if (prior.rules === rules && prior.cycle === cycle && prior.batch === batch && prior.retryAt > now)
    return last
  const lease = await store.setJSON(
    'bulletin',
    { ...prior, busyUntil: now + 65000 },
    saved ? { onlyIfMatch: saved.etag } : { onlyIfNew: true }
  )
  if (!lease.modified) return { ...last, refreshing: true }
  const latest = { ...last, cycle, batch, rules, retryAt: nextEdition(now) }
  try {
    const urls = received?.data?.links
    const out = await scan(last.items, Array.isArray(urls) ? urls.slice(0, 16) : [], now)
    if ((!out.sourceCount && out.verified === 0) || (out.candidates > 0 && !out.verified))
      throw Error('Unverified feed')
    latest.checkedAt = new Date(now).toISOString()
    latest.items = out.updated
    latest.newCount = out.updated.filter((v) => !last.items.some((prev) => prev.url === v.url)).length
    latest.discovery = out.sourceCount >= 2 && out.verified >= out.candidates ? 'indexed' : 'partial'
  } catch {
    latest.discovery = 'saved'
    latest.retryAt = now + 1800000
  }
  if (!lease.etag) return { ...last, refreshing: true }
  const write = await store.setJSON('bulletin', latest, { onlyIfMatch: lease.etag })
  if (!write.modified) return clean((await store.getWithMetadata('bulletin', { type: 'json' }))?.data, now)
  return clean(latest, now)
}
export function fallback(now) {
  return clean({ discovery: 'saved' }, now)
}
