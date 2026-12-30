import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { projectOrigin } from './origin.mjs'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
const files = readdirSync('dist', { recursive: true })
const secret =
  /(?:[?&]X-Amz-Signature=|[?&](?:access_token|api_key|auth_token)=[^\s&]{10,}|(?:gh[pousr]_|github_pat_)[\w-]{24,}|sk-[a-zA-Z0-9_-]{30,}|AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|\/Users\/[\p{L}\p{N}_.~ -]{1,128}\/|\/private\/var\/folders|\bp_[a-z0-9]{10,}\b|bean[c]at|local_(?:thread|chat)_)/iu
const scan = (path, b) => {
  assert(!secret.test(b.toString('utf8')), 'Private material in ' + path)
}
let bytes = 0,
  count = 0
for (const name of files) {
  const path = 'dist/' + name,
    stat = lstatSync(path)
  if (stat.isDirectory()) continue
  assert(stat.isFile() && !stat.isSymbolicLink(), name)
  assert(
    /^(?:(?:404|index)\.html|_headers|(?:robots|notices)\.txt|404\.js|cover\.jpg|brand\/film-(?:light|day)\.webp|brand\/(?:app|(?:symbol|wordmark)-(?:light|dark))\.svg|assets\/[\w.-]+\.(?:woff2|js|css)|demo\/(?:sample\.json|(?:hero|pip|lan|kestrel|island|relay)\.(?:png|webp)|shot(?:0[1-9]|10)\.(?:jpg|mp4)|film\.mp4|mix\.m4a|audio-(?:coast|flyby|score|propeller|hatch|pip)\.(?:mp3|m4a))|downloads\/(?:The-Letter-Run-1080p\.mp4|(?:The-Letter-Run-Prompts|Cata-Connect|Cata-Create-MCP)\.(?:zip|sha256)))$/.test(
      name
    ),
    'Unexpected public asset ' + name
  )
  const b = readFileSync(path)
  assert(b.length > 0 && b.length < 50 * 1024 ** 2, name)
  bytes += b.length
  count++
  if (name.endsWith('.zip')) {
    assert.equal(
      createHash('sha256').update(b).digest('hex'),
      readFileSync(path.replace(/zip$/, 'sha256'), 'utf8').split(' ')[0]
    )
    const files = unzipSync(b)
    for (const file of ['Cata-Connect/bridge.py', 'Cata-Create-MCP/cata_create_web.py']) {
      if (name.split('/').at(-1) !== file.split('/')[0] + '.zip') continue
      const expected = projectOrigin(process.env.CATA_WEB_ORIGIN)
      const code = Buffer.from(files[file]).toString('utf8')
      assert(code.split('\n').includes('ORIGIN = ' + JSON.stringify(expected)), 'Unexpected companion origin')
    }
    for (const [filename, value] of Object.entries(files)) {
      assert(
        !filename.startsWith('/') &&
          !filename.includes('..') &&
          !/(?:\.env|\.dat|\.pem|\.key|\.sqlite|\.log|\.codex|\.workspace|token\.json)/.test(filename)
      )
      if (name.includes('Create-MCP'))
        assert(
          /^Cata-Create-MCP\/(?:|SHA256SUMS|LICENSE|(?:inbox\/)?README\.md|(?:setup_agent|cata_create_web)\.py)$/.test(
            filename
          ),
          filename
        )
      if (name.includes('Connect'))
        assert(
          /^Cata-Connect\/(?:|SHA256SUMS|LICENSE|README\.md|start\.c(?:md|ommand)|(?:bridge|seedance|capabilities|profiles|connectors|media|store)\.py)$/.test(
            filename
          ),
          filename
        )
      if (!filename.endsWith('.png')) scan(filename, Buffer.from(value))
    }
  } else if (!/\.(?:mp4|m4a|mp3|webp|png|jpg|woff2)$/.test(name)) scan(path, b)
}
for (const name of [
  '_headers',
  'index.html',
  'notices.txt',
  'downloads/Cata-Connect.zip',
  'downloads/Cata-Create-MCP.zip',
  'brand/film-day.webp',
  'brand/film-light.webp',
  'demo/audio-propeller.m4a',
  'demo/film.mp4',
  'demo/sample.json',
])
  assert(files.includes(name), name)
const demo = JSON.parse(readFileSync('dist/demo/sample.json'))
assert.equal(
  Object.entries(demo.cue)
    .filter(([k]) => k.startsWith('shot'))
    .reduce((sum, [, v]) => sum + v.duration, 0),
  30
)
assert(demo.cue['film.mp4'].prompt.includes('plain solid teal tail fin'))
assert(readFileSync('dist/_headers', 'utf8').includes("script-src 'self'"))
console.log(
  'Checked ' +
    count +
    ' public files including the allowlisted downloads · ' +
    (bytes / 1024 / 1024).toFixed(1) +
    ' MiB'
)
