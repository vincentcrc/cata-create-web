import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Newspaper,
  Tags,
  Radio,
  CalendarClock,
} from 'lucide-react'
import { bi } from './i18n'
import seed from '../../newsroom/editions.json'
import { Modal, useStudio } from './ui'
import { pad } from './model'
type Item = (typeof seed.items)[number]
type Feed = { checkedAt: string; items: Item[]; discovery?: string; newCount?: number; refreshing?: boolean }
const day = 86400000
const cycle = (stamp: number) => Math.floor((stamp - 7200000) / day)
const until = (v: Item) => {
  const stamp = Date.parse(v.publishedAt)
  return Math.min(
    stamp + 30 * day,
    v.type === 'deal' ? (v.expiresAt ? Date.parse(v.expiresAt) : stamp + 2 * day) : Infinity
  )
}
function visible(items: Item[], stamp: number) {
  const ids = new Set<string>()
  return items
    .filter((v) => {
      if (
        !v ||
        !/^https:\/\/x\.com\/[a-zA-Z0-9_]{1,20}\/status\/\d{18,20}$/.test(v.url) ||
        !['deal', 'release'].includes(v.type) ||
        ![v.title, v.titleEn, v.platform, v.summary, v.summaryEn].every(
          (s) => typeof s === 'string' && s.length > 0 && s.length <= 240
        ) ||
        !(Date.parse(v.publishedAt) <= stamp && until(v) > stamp)
      )
        return false
      const id = v.url.split('/').at(-1)!
      if (ids.has(id)) return false
      ids.add(id)
      return true
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
}
function date(raw: string, full = false) {
  const date = new Date(Date.parse(raw) + 8 * 3600000)
  return (full ? date.getUTCFullYear() + '.' : '') + pad(date.getUTCMonth() + 1) + '.' + pad(date.getUTCDate())
}
let current: Feed = seed
let pending: Promise<Feed> | undefined
function reload() {
  if (!pending)
    pending = fetch('/.netlify/functions/model-news', {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(23000),
    })
      .then(async (r) => {
        if (!r.ok || !r.headers.get('Content-Type')?.includes('application/json')) throw Error()
        const v = await r.json()
        if (!Array.isArray(v?.items) || !Number.isFinite(Date.parse(v.checkedAt))) throw Error()
        current = {
          checkedAt: v.checkedAt,
          items: visible(v.items.slice(0, 60), Date.now()),
          discovery: v.discovery,
          newCount: v.newCount,
          refreshing: v.refreshing === true,
        }
        return current
      })
      .catch(() => ({ ...current, refreshing: false, discovery: 'saved' }))
      .finally(() => {
        pending = undefined
      })
  return pending
}
function useFeed() {
  const [feed, update] = useState<Feed>(current)
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    let live = true,
      timer = 0,
      last = 0,
      due = 0
    const schedule = () => {
      const stamp = Date.now()
      tick(stamp)
      clearTimeout(timer)
      if (!document.hidden && (cycle(stamp) !== cycle(last) || stamp >= due)) {
        last = stamp
        due = stamp + 1800000
        void reload().then((v) => {
          if (live) {
            if (v.refreshing) due = Date.now() + 12000
            update(v)
            schedule()
          }
        })
      }
      const wake = Math.min(
        (cycle(stamp) + 1) * day + 7200000,
        ...visible(current.items, stamp).map(until),
        document.hidden ? stamp + 1800000 : due
      )
      timer = window.setTimeout(schedule, Math.max(100, wake - stamp + 80))
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      live = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [])
  return { ...feed, items: visible(feed.items, now) }
}
const newsTitle = () => bi('模型新闻与最新订阅优惠', 'Model news & latest subscription deals')
const category = (v: Item) => (v.type === 'deal' ? bi('订阅与优惠', 'Offers') : bi('模型上新', 'Release'))
function Story({ item }: { item: Item }) {
  return (
    <>
      <span className="news-meta">
        <em>{category(item)}</em>
        <span>{item.platform}</span>
        <time dateTime={item.publishedAt}>{date(item.publishedAt)}</time>
      </span>
      <h2>{bi(item.title, item.titleEn)}</h2>
      <p>{bi(item.summary, item.summaryEn)}</p>
      <span className="read-source">
        {bi('查看 X 原帖', 'Read on X')}
        <ArrowUpRight />
      </span>
    </>
  )
}
function listing(item: Item) {
  if (!item.expiresAt)
    return bi('结束日期未公布，请核对平台页面', 'End date not announced. Check with provider.')
  const time = new Date(until(item) + 8 * 3600000)
  const end =
    date(new Date(until(item)).toISOString()) + ' ' + pad(time.getUTCHours()) + ':' + pad(time.getUTCMinutes())
  return bi('预计下架 ' + end + '（北京时间）', 'Listed until ' + end + ' Beijing time')
}
export function Bulletin() {
  const { items, checkedAt, discovery, newCount, refreshing } = useFeed()
  const status = refreshing
    ? bi('核验中 · ', 'Checking · ')
    : discovery === 'saved'
      ? bi('上次核验 ', 'Last check ')
      : newCount === 0
        ? bi('暂无新增 · ', 'No new posts · ')
        : bi('最近核验 ', 'Checked ')
  const { dialog, dark } = useStudio()
  const [idx, set] = useState(0)
  const [paused, pause] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [holding, hold] = useState(false)
  const [reading, read] = useState(false)
  const [hidden, hide] = useState(document.hidden)
  const touch = useRef<number | null>(null)
  const pos = idx % Math.max(1, items.length)
  const item = items[pos]
  const step = (by: number) => set((i) => (i + by + items.length) % Math.max(1, items.length))
  const stopped = paused || holding || reading || hidden
  useEffect(() => {
    const changed = () => hide(document.hidden)
    document.addEventListener('visibilitychange', changed)
    return () => document.removeEventListener('visibilitychange', changed)
  }, [])
  useEffect(() => {
    if (stopped || items.length <= 1) return
    const timer = setInterval(() => {
      if (!document.querySelector('dialog[open]')) step(1)
    }, 8200)
    return () => clearInterval(timer)
  }, [stopped, items.length, idx])
  return (
    <section
      className={'bulletin ' + (item?.type || 'empty-news')}
      aria-label={newsTitle()}
      aria-roledescription={bi('轮播', 'carousel')}
      onMouseEnter={() => hold(true)}
      onMouseLeave={() => hold(false)}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) read(true)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) read(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          step(e.key === 'ArrowRight' ? 1 : -1)
        }
      }}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current !== null) {
          const d = e.changedTouches[0].clientX - touch.current
          if (Math.abs(d) > 46) step(d < 0 ? 1 : -1)
        }
        touch.current = null
      }}
    >
      <img
        alt=""
        className="film-light"
        key={dark ? 'night' : 'day'}
        src={dark ? '/brand/film-light.webp' : '/brand/film-day.webp'}
        fetchPriority="high"
      />
      <div className="bulletin-top">
        <button className="feed-label" onClick={() => dialog({ kind: 'news' })}>
          <Radio />
          {newsTitle()}
          <ChevronRight />
        </button>
        <span>
          {status}
          {date(checkedAt)}
        </span>
      </div>
      <div className="bulletin-center" aria-live={stopped ? 'polite' : 'off'}>
        {item ? (
          <a className="news-copy news-slide" href={item.url} target="_blank" rel="noopener noreferrer">
            <div key={item.url} className="news-face">
              <Story item={item} />
            </div>
          </a>
        ) : (
          <div className="news-copy news-slide">
            <h2>{bi('暂无新公告', 'No current announcements')}</h2>
            <p>{bi('过去 30 天没有可核实的更新。', 'No verified announcements in the last 30 days.')}</p>
          </div>
        )}
        {/* Reserve the tallest story's space in the current language at this width.
             Only the current item is linked, focusable or announced. */}
        {items.map((entry) =>
          entry.url === item?.url ? null : (
            <div key={entry.url} aria-hidden="true" inert className="news-slide story-size">
              <Story item={entry} />
            </div>
          )
        )}
      </div>
      <div className="bulletin-bottom">
        <button className="feed-all" onClick={() => dialog({ kind: 'news' })}>
          {bi('全部动态', 'All updates')} <ChevronRight />
        </button>
        <span className="grow" />
        {items.length > 1 && (
          <div className="news-step">
            <span>
              {pad(pos + 1)}
              <i /> {pad(items.length)}
            </span>
            <button aria-label={bi('上一条动态', 'Previous update')} onClick={() => step(-1)}>
              <ChevronLeft />
            </button>
            <button
              aria-label={paused ? bi('播放轮播', 'Play updates') : bi('暂停轮播', 'Pause updates')}
              onClick={() => {
                pause(!paused)
                if (paused) {
                  read(false)
                  hold(false)
                }
              }}
            >
              {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
            </button>
            <button aria-label={bi('下一条动态', 'Next update')} onClick={() => step(1)}>
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
export function NewsPanel() {
  const { items, checkedAt, discovery } = useFeed()
  const [filter, select] = useState('all')
  const rows = items.filter((x) => filter === 'all' || x.type === filter)
  return (
    <Modal title={newsTitle()} style="news-modal wide">
      <div className="news-filter" role="group" aria-label={bi('消息分类', 'Categories')}>
        {[
          ['all', bi('全部', 'All')],
          ['release', bi('模型上新', 'Models')],
          ['deal', bi('订阅与优惠', 'Offers')],
        ].map(([v, name]) => (
          <button key={v} aria-pressed={v === filter} onClick={() => select(v)}>
            {name}
          </button>
        ))}
      </div>
      <div className="scroll news-items">
        {rows.map((x) => (
          <a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer">
            <span className={'news-type ' + x.type}>{x.type === 'deal' ? <Tags /> : <Newspaper />}</span>
            <div>
              <small>
                {x.platform}　·　{date(x.publishedAt, true)}
              </small>
              <h3>{bi(x.title, x.titleEn)}</h3>
              <p>{bi(x.summary, x.summaryEn)}</p>
              {x.type === 'deal' && <small className="validity">{listing(x)}</small>}
            </div>
            <ArrowUpRight />
          </a>
        ))}
        {!rows.length && (
          <div className="empty">
            <Newspaper />
            {bi('近 30 天暂无符合条件的动态', 'No matching posts in the last 30 days')}
          </div>
        )}
      </div>
      <footer className="news-stamp">
        <CalendarClock />
        <span>
          {bi('最近核验 ', 'Last checked ') + date(checkedAt, true)}
          {discovery === 'saved'
            ? bi(' · 当前显示上次核验结果', ' · Showing saved results')
            : discovery === 'partial'
              ? bi(' · 部分来源可用', ' · Partial coverage')
              : ''}
          <br />
          {bi(
            '北京时间 10 点后随访问或交稿刷新。公开索引可能漏报，仅展示近 30 天核实的 X 原帖。优惠以平台结算页为准。',
            'Refreshes on visits after 10:00 Beijing time and on new submissions. Public indexes may miss posts. Only verified X posts from the last 30 days. Check offers at checkout.'
          )}
        </span>
      </footer>
    </Modal>
  )
}
