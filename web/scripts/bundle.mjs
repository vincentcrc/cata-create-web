import {
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdirSync,
  rmSync,
  copyFileSync,
  lstatSync,
  existsSync,
} from 'node:fs'
import { localOrigin, projectOrigin } from './origin.mjs'
import { createHash } from 'node:crypto'
import { zipSync, strToU8 } from 'fflate'
import { dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const root = '.assets'
const studio = '../studio'
const read = (s) => readFileSync(s, 'utf-8')
const origin = projectOrigin(process.env.CATA_WEB_ORIGIN)
function companion(path) {
  if (!lstatSync(path).isFile()) throw Error('Expected a regular companion file')
  if (path.endsWith('README.md')) return strToU8(read(path).replaceAll(localOrigin, origin))
  if (!/\/(?:bridge|cata_create_web)\.py$/.test(path)) return readFileSync(path)
  const source = read(path)
  const marker = 'ORIGIN = "' + localOrigin + '"'
  if (source.split(marker).length !== 2) throw Error('Check the origin in ' + path)
  return strToU8(source.replace(marker, 'ORIGIN = ' + JSON.stringify(origin)))
}
const media = (x) => studio + '/seed/media/' + x
const demo = JSON.parse(read(studio + '/seed/catalog.json'))
const src = Object.fromEntries(demo.filter((n) => n.blob).map((n) => [basename(n.blob), n]))
const hash = (b) => createHash('sha256').update(b).digest('hex')
for (const [f, meta] of Object.entries(src)) {
  if (
    !/^[a-z\d-]+\.(md|mp4|m4a|mp3|png)$/.test(f) ||
    !lstatSync(media(f)).isFile() ||
    hash(readFileSync(media(f))) !== meta.sha256
  )
    throw new Error('Stale or unsafe sample ' + f)
}
rmSync(root, { recursive: true, force: true })
const out = (name) => {
  const path = root + '/' + name
  mkdirSync(dirname(path), { recursive: true })
  return path
}
const copy = (from, to) => {
  if (!lstatSync(from).isFile()) throw new Error('Expected regular file')
  copyFileSync(from, out(to))
}
for (const file of [
  '_headers',
  'robots.txt',
  '404.html',
  '404.js',
])
  copy('public/' + file, file)
for (const file of ['wordmark-light', 'wordmark-dark', 'app', 'symbol-light', 'symbol-dark'])
  copy(studio + '/public/brand/' + file + '.svg', 'brand/' + file + '.svg')
for (const file of ['film-light.webp', 'film-day.webp']) copy('art/' + file, 'brand/' + file)
copy(studio + '/seed/previews/hero.jpg', 'cover.jpg')
const images = ['lan', 'pip', 'kestrel', 'island', 'relay', 'hero']
for (const i of images) {
  copy('art/' + i + '.webp', 'demo/' + i + '.webp')
  copy(media(i + '.png'), 'demo/' + i + '.png')
}
for (const track of [
  'mix.m4a',
  'audio-score.m4a',
  'audio-coast.m4a',
  'audio-flyby.m4a',
  'audio-propeller.m4a',
  'audio-hatch.m4a',
  'audio-pip.mp3',
])
  copy(media(track), 'demo/' + track)
copy('art/film.mp4', 'demo/film.mp4')
copy(media('film.mp4'), 'downloads/The-Letter-Run-1080p.mp4')
const shots = Array.from({ length: 10 }, (_, n) => 'shot' + String(n + 1).padStart(2, '0'))
for (const f of shots) {
  copy(studio + '/seed/previews/' + f + '.jpg', 'demo/' + f + '.jpg')
  copy('art/' + f + '.mp4', 'demo/' + f + '.mp4')
}
const texts = ['story', 'style', 'props', 'pip-notes', 'lan-notes', 'board-a', 'board-b', 'location', 'sound']
const content = Object.fromEntries(texts.map((x) => [x, read(media(x + '.md'))]))
const cue = Object.fromEntries(
  Object.entries(src)
    .filter(([, a]) => a.kind !== 'doc')
    .map(([name, a]) => [
      name,
      { prompt: a.prompt || '', duration: a.duration || 0, description: a.description || '' },
    ])
)
writeFileSync(out('demo/sample.json'), JSON.stringify({ cue, content }))
const inputs = {
  'README.md': strToU8(read('scripts/prompt-readme.md')),
  LICENSE: readFileSync('../LICENSE'),
  'prompt.txt': strToU8(cue['film.mp4'].prompt + '\n'),
  'settings.json': strToU8(
    JSON.stringify(
      {
        model: 'animation_studio_video',
        style: { source: 'higgsfield', id: 'film' },
        duration: 30,
        resolution: '1080p',
        fps: 24,
        count: 1,
        sound: false,
      },
      null,
      2
    ) + '\n'
  ),
}
for (const t of texts) inputs['story/' + t + '.md'] = strToU8(content[t])
for (const [n, file] of ['relay', 'pip', 'lan', 'kestrel', 'island'].entries())
  inputs['images/0' + (n + 1) + '-' + file + '.png'] = readFileSync(media(file + '.png'))
function pack(files, folder, name) {
  const sums = Object.entries(files)
    .map(([k, v]) => hash(v) + '  ' + k + '\n')
    .join('')
  const data = zipSync(
    { [folder]: { ...files, SHA256SUMS: strToU8(sums) } },
    { level: 0, mtime: new Date(2026, 11, 29) }
  )
  writeFileSync(out('downloads/' + name + '.zip'), data)
  writeFileSync(out('downloads/' + name + '.sha256'), hash(data) + '  ' + name + '.zip\n')
}
pack(inputs, 'The-Letter-Run', 'The-Letter-Run-Prompts')
if (existsSync('../connect/bridge.py')) {
  const helper = { LICENSE: readFileSync('../LICENSE') }
  for (const file of [
    'bridge.py',
    'seedance.py',
    'capabilities.py',
    'README.md',
    'media.py',
    'store.py',
    'start.command',
    'start.cmd',
  ])
    helper[file] = companion('../connect/' + file)
  for (const file of ['connectors.py', 'profiles.py']) helper[file] = readFileSync(studio + '/server/' + file)
  pack(helper, 'Cata-Connect', 'Cata-Connect')
}
const agentFiles = { LICENSE: readFileSync('../LICENSE') }
for (const file of ['cata_create_web.py', 'setup_agent.py', 'README.md', 'inbox/README.md']) {
  const path = '../mcp/' + file
  agentFiles[file] = companion(path)
}
pack(agentFiles, 'Cata-Create-MCP', 'Cata-Create-MCP')
console.log('Prepared 10 shots, 6 plates, film, audio, references and brand files.')
const names = JSON.parse(read('package-lock.json')).packages
const notices = [
  'Cata Create Web',
  read('../LICENSE'),
  'Third-party notices',
  'Mediabunny is included unmodified. Source of the MPL-2.0 component: https://registry.npmjs.org/mediabunny/-/mediabunny-' +
    names['node_modules/mediabunny'].version +
    '.tgz',
]
for (const [dir, meta] of Object.entries(names)) {
  if (!dir || meta.dev) continue
  const license = readdirSync(dir).find((s) => /^(license|copying|licence)(\.(txt|md))?$/i.test(s))
  if (!license) throw Error('Check license for ' + dir)
  notices.push(
    dir.split('node_modules/').pop() +
      '@' +
      meta.version +
      ' · ' +
      meta.license +
      '\n' +
      read(dir + '/' + license)
  )
}
writeFileSync(out('notices.txt'), notices.join('\n\n---------\n\n'))
