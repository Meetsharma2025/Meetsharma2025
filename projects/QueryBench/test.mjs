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

test('new orders change the grouped report over HTTP', async t => {
  const post = await start(t)
  const query = {question:'Revenue by city'}
  assert.equal((await post(query)).rows[0].value,1400)
  await post({order:{city:'Delhi',channel:'Shop',month:'2026-12',amount:1000}})
  assert.deepEqual((await post(query)).rows[0],{category:'Delhi',value:1700})
})

test('aggregate choices and input validation', async () => {
  const run = openStore(':memory:', '')
  assert.equal((await run({question:'Average order by channel'})).rows[0].value,600)
  assert.equal((await run({question:'Orders by month'})).rows[0].value,2)
  await assert.rejects(run({question:'Revenue by city for Delhi'}))
  await assert.rejects(run({question:'Revenue by city; DROP TABLE sales'}))
  await assert.rejects(run({order:{amount:-1}}))
})

test('generator receives evidence and incorrect row references trigger fallback', async () => {
  let response = 'Gurgaon leads [1]'
  const run = openStore(':memory:', 'stub', async (_,options) => {
    assert.equal(JSON.parse(JSON.parse(options.body).prompt).evidence[0].value,1400)
    return Response.json({response})
  })
  const query = {question:'Revenue by city'}
  assert.match((await run(query)).answer,/Gurgaon leads/)
  response = 'Another city [8]'
  assert.match((await run(query)).answer,/unavailable/)
})
