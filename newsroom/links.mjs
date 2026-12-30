import { readFile, stat } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { post } from './catalog.mjs'

// Only extract public X links. Draft text and caller paths never enter the feed.
export function candidates(draft, now = Date.now()) {
  const rows = Array.isArray(draft?.items) ? draft.items.map((row) => row?.url) : draft?.links
  if (!Array.isArray(rows)) throw Error('Expected a JSON object with an items or links array')
  const found = new Map()
  for (const row of rows) {
    const v = post(row, now)
    if (v) found.set(v.id, v.url)
  }
  return { links: [...found.values()].slice(0, 16) }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file = process.argv[2]
    const st = await stat(file)
    if (!st.isFile() || st.size > 1024 * 1024) throw Error()
    const packet = candidates(JSON.parse(await readFile(file, 'utf-8')))
    if (!packet.links.length) throw Error()
    process.stdout.write(JSON.stringify(packet, null, 2) + '\n')
  } catch {
    console.error('Pass a local JSON file up to 1 MiB with recent, allowlisted X links. Nothing sent.')
    process.exitCode = 1
  }
}
