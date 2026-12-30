import { getStore } from '@netlify/blobs'
import { daily, seconds, fallback } from '../daily.mjs'

export default async function modelNews(req) {
  if (req.method !== 'GET' && req.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  const now = Date.now()
  let data
  try {
    data = await daily(getStore({ name: 'cata-public-news-v1', consistency: 'strong' }), now)
  } catch {
    console.warn('News storage unavailable. Using checked public edition.')
    data = fallback(now)
  }
  const ttl = seconds(data, Date.now())
  return new Response(req.method === 'HEAD' ? null : JSON.stringify(data), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': ttl > 0 ? 'public, durable, s-maxage=' + ttl : 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
