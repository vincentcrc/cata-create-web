import test from 'node:test'
import assert from 'node:assert/strict'
import { projectOrigin, localOrigin } from './origin.mjs'

test('packages a single canonical address', () => {
  assert.equal(projectOrigin(), localOrigin)
  assert.equal(projectOrigin('http://localhost:5063/'), 'http://localhost:5063')
  assert.equal(projectOrigin('https://studio.example.org/'), 'https://studio.example.org')
  assert.equal(projectOrigin('https://demo.example.org:8443'), 'https://demo.example.org:8443')
})

test('rejects credentials, wildcards, subpaths, multiple hosts and plain HTTP on the network', () => {
  for (const value of [
    '', '*', 'http://example.org', 'http://localhost:0', 'https://*.example.org', 'https://example.org/x',
    'https://user@example.org', 'https://example.org?x=1', 'https://example.org#', 'null',
    'https://one.example.org,https://two.example.org', 'http://127.0.0.1.example.org:4640'
  ]) assert.throws(() => projectOrigin(value), /CATA_WEB_ORIGIN/)
})
