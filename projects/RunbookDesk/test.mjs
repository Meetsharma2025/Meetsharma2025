import test from 'node:test'
import assert from 'node:assert/strict'
import { desk, serve } from './server.mjs'

test('index a resolution, retrieve it and handle missing evidence', async () => {
  const run = desk(':memory:', '')
  await run({ action:'save', service:'Cart', symptom:'Expired coupon', remedy:'Check expiry' })
  const ask = symptom => run({ action:'diagnose', symptom })
  assert.equal((await ask('coupon')).sources[0].service, 'Cart')
  assert.equal((await ask('unrelated')).sources.length, 0)
  await assert.rejects(ask('???'))
})

test('only accept references from retrieval', async () => {
  let response = 'Check latency [1]'
  const run = desk(':memory:', 'test', async (_, options) => {
    assert.match(options.body, /gateway latency/)
    return Response.json({ response })
  })
  const query = { action:'diagnose', symptom:'504' }
  assert.equal((await run(query)).answer, response)
  response = 'Unknown [88]'
  assert.match((await run(query)).answer, /Previous fixes/)
})

test('serve the dashboard and read the API', async t => {
  const server = serve(desk(':memory:')).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise(resolve => server.once('listening', resolve))
  const url = 'http://127.0.0.1:' + server.address().port
  assert.match(await (await fetch(url)).text(), /RunbookDesk/)
  const response = await fetch(url + '/api', {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:'{"action":"list"}'
  })
  assert.equal(response.status, 200)
  assert.ok(await response.json())
})
