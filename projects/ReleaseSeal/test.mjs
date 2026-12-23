import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registry, serve } from './server.mjs'

const release = { action:'publish', tag:'v1', digest:'a'.repeat(64) }
test('tag uniqueness and changed file detection', () => {
  const run = registry(':memory:')
  run(release)
  assert.throws(() => run(release), /already/)
  const check = { ...release, action:'check' }
  assert.equal(run(check).message, 'File matches release')
  assert.equal(run({ ...check, digest:'b'.repeat(64) }).message, 'File mismatch')
})

test('reopen, check links and reject edited records', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'seal-')), 'test.db')
  const run = registry(file)
  const first = run(release).blocks[0]
  const next = registry(file)
  assert.equal(next({ ...release, tag:'v2' }).blocks[0].previous, first.hash)
  new DatabaseSync(file).exec("UPDATE chain SET body=replace(body,'v1','v3') WHERE height=1")
  assert.throws(() => next({ action:'list' }), /Broken chain/)
})

test('serve the dashboard and read the API', async t => {
  const server = serve(registry(':memory:')).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise(resolve => server.once('listening', resolve))
  const url = 'http://127.0.0.1:' + server.address().port
  assert.match(await (await fetch(url)).text(), /ReleaseSeal/)
  const response = await fetch(url + '/api', {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:'{"action":"list"}'
  })
  assert.equal(response.status, 200)
  assert.ok(await response.json())
})
