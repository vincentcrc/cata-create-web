import { ArrowDownToLine, ArrowUpRight } from 'lucide-react'
import { bi } from './i18n'
import type { Profile } from './services-api'
import { fee } from './rates'
import {
  seedVersions,
  seedName,
  seedId,
  seedMatch,
  seedQualities,
  seedSource,
  seedRates,
  seedPlatform,
  qualityLabel,
  isSeedProvider,
  type Quality,
  type SeedProvider,
} from './seedance'
import { Copy } from './ui'

export function SeedSetup({ provider }: { provider: Exclude<SeedProvider, 'ark'> }) {
  const international = provider === 'byteplus'
  const name = seedPlatform(provider)
  const url = international
    ? 'https://console.byteplus.com/ark'
    : provider === 'fal'
      ? 'https://fal.ai/dashboard/keys'
      : provider === 'runway'
        ? 'https://dev.runway.com/'
        : 'https://replicate.com/account/api-tokens'
  return (
    <div className="bridge-note seed-setup">
      <div className="row agent-actions">
        <strong>
          {name} · {international ? bi('新加坡', 'Singapore') : 'Cata Connect'}
        </strong>
        <span className="grow" />
        <a className="textbtn" target="_blank" href={url} rel="noreferrer noopener">
          {bi('获取密钥', 'Get API key')} <ArrowUpRight />
        </a>
      </div>
      {international ? (
        <p>
          {bi(
            '请使用已开通 Seedance 的 BytePlus 密钥。浏览器直连国际版 ModelArk，火山方舟的中国区密钥不通用。',
            'Use a BytePlus key enabled for Seedance. Your browser connects directly to ModelArk in Singapore. Mainland Ark keys are separate.'
          )}
        </p>
      ) : (
        <>
          <p>
            {bi(
              '解压最新版连接器，在该文件夹打开终端，运行下方命令。只在终端输入平台密钥，在网页填写配对码。',
              'Unzip the latest connector. Run this command in that folder and enter the provider key in the terminal. Only the pairing code goes on this page.'
            )}
          </p>
          <div className="seed-command">
            <code>python3 -B bridge.py --seedance {provider}</code>
            <Copy value={'python3 -B bridge.py --seedance ' + provider} />
          </div>
          <div className="row agent-actions">
            <a className="btn small outline" href="/downloads/Cata-Connect.zip" download>
              <ArrowDownToLine />
              {bi('下载连接器', 'Download connector')}
            </a>
            <small>
              {bi('需 Python 3.9+，请保持窗口打开。', 'Requires Python 3.9+. Keep the terminal open.')}
            </small>
          </div>
        </>
      )}
    </div>
  )
}

export function SeedChoice({ v, change }: { v: Profile; change: (fields: Partial<Profile>) => void }) {
  const provider = v.type
  if (!isSeedProvider(provider)) return null
  const current = seedMatch(provider, v.model)
  const custom = provider === 'ark'
  return (
    <div className="seed-choice">
      <label>
        {bi('Seedance 版本', 'Seedance version')}
        <select
          value={current || ''}
          onChange={(e) => {
            const next = seedVersions.find((x) => x === e.target.value)
            const quality =
              next && v.quality && seedQualities(provider, next).includes(v.quality) ? v.quality : undefined
            change({ model: next ? seedId(provider, next) : '', quality })
          }}
        >
          {seedVersions
            .filter((version) => seedQualities(provider, version).length)
            .map((version) => (
              <option key={version} value={version}>
                {seedName(version)}
              </option>
            ))}
          {custom && <option value="">{bi('手填模型或接入点 ID', 'Custom model or endpoint ID')}</option>}
        </select>
      </label>
      {current && (
        <>
          <SeedResolution v={v} change={(q) => change({ quality: q })} />
          <small>{v.model}</small>
          {provider === 'replicate' && (current === '2.6' || current === '2.5') && (
            <small>
              {bi(
                '该版本支持 720p 和 4K。1080p 可选 2.6 Flash 或 2.0。',
                'This version supports 720p and 4K. For 1080p choose 2.6 Flash or 2.0.'
              )}
            </small>
          )}
        </>
      )}
    </div>
  )
}

export function SeedResolution({ v, change }: { v: Profile; change: (q: Quality) => void }) {
  const current = seedMatch(v.type, v.model)
  if (!isSeedProvider(v.type) || !current) return null
  return (
    <label>
      {bi('视频画质', 'Video quality')}
      <select value={v.quality || '720p'} onChange={(e) => change(e.target.value as Quality)}>
        {seedQualities(v.type, current).map((q) => (
          <option key={q} value={q}>
            {qualityLabel(q)}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SeedEstimate({ v, seconds, hasImage }: { v: Profile; seconds: number; hasImage: boolean }) {
  const version = seedMatch(v.type, v.model)
  if (!isSeedProvider(v.type) || !version) return null
  const provider = v.type,
    quality = v.quality || '720p'
  const row = seedRates().find(
    (row) =>
      row.model === seedName(version) &&
      row.spec === qualityLabel(quality) &&
      row.source === seedSource(provider, version)
  )
  if (!row) return null
  const valid = !hasImage && (seconds === 5 || provider === 'replicate' || provider === 'runway')
  const estimate = (row.price * seconds) / 5
  return (
    <div className="seed-estimate">
      {valid ? (
        <span>
          {bi('参考费用', 'Estimated cost')} <b>{'≈ ' + fee(row, estimate)}</b> · {seconds}
          {bi(' 秒', 's')} · {qualityLabel(quality)}
        </span>
      ) : (
        <span>
          {bi(
            '输入或时长与 5 秒文生视频示例不同，请以实际结算为准。',
            'Inputs or duration differ from the 5s text example. Check actual charges.'
          )}
        </span>
      )}
      <a className="textbtn" href={row.source} target="_blank" rel="noopener noreferrer">
        {bi('官方定价', 'Pricing')} <ArrowUpRight />
      </a>
      {valid && (
        <small>
          {bi('按 ', 'Based on ')}
          {row.checked}
          {bi(' 核验的公开价估算，未锁价。', ' public rates. Price is not locked.')}
        </small>
      )}
    </div>
  )
}
