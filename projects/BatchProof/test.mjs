import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore, serve } from './server.mjs'

async function start(t) {
  const server = serve(openStore(':memory:', '')).listen(0,'127.0.0.1')
  t.after(() => server.close())
  await new Promise(resolve => server.once('listening',resolve))
  const url = 'http://127.0.0.1:' + server.address().port
  assert.match(await (await fetch(url)).text(), /<form/)
  return async data => {
    const res = await fetch(url + '/api', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
    })
    assert.equal(res.status,200)
    return res.json()
  }
}

test('seal and verify via HTTP', async t => {
  const post = await start(t)
  const {receipts} = await post({action:'seal', entries:['a','b','c']})
  assert.match((await post({action:'verify',receipt:receipts[2]})).message,/Verified/)
})

test('every position verifies across odd, even and single-entry batches', () => {
  const run = openStore(':memory:')
  for (const n of [1,2,3,5,8,17,64]) {
    const entries = Array.from({length:n},(_,i) => 'ticket-' + i)
    for (const receipt of run({action:'seal',entries}).receipts) {
      assert.match(run({action:'verify',receipt}).message,/Verified/)
      assert.match(run({action:'verify',receipt:{...receipt,value:'other'}}).message,/mismatch/)
    }
  }
})

test('reject duplicate IDs, missing siblings and changed proof paths', () => {
  const run = openStore(':memory:')
  assert.throws(() => run({action:'seal',entries:['a','a']}))
  const [receipt] = run({action:'seal',entries:['a','b']}).receipts
  receipt.path = []
  assert.throws(() => run({action:'verify',receipt}))
  receipt.path = ['0'.repeat(64)]
  assert.match(run({action:'verify',receipt}).message,/mismatch/)
})
