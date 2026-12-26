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

test('effective date boundary and retired text', async t => {
  const post = await start(t)
  const ask = (date,question='returns') => post({action:'ask',date,question})
  assert.match((await ask('2026-06-30')).answer,/14 days/)
  assert.match((await ask('2026-07-01')).answer,/30 days/)
  assert.equal((await ask('2026-07-01','14')).sources.length,0)
  assert.equal((await ask('2025-12-31')).sources.length,0)
})

test('new versions preserve history and reject duplicate dates', async () => {
  const run = openStore(':memory:','')
  const version = {action:'add',date:'2026-10-01',topic:'returns',body:'Seven days'}
  await run(version)
  await assert.rejects(run({...version,topic:'Returns'}))
  await assert.rejects(run({...version,date:'2026-02-30'}))
  assert.match((await run({action:'ask',date:version.date,question:'return'})).answer,/Seven/)
})

test('only current sources reach generation and invented IDs trigger fallback', async () => {
  let answer = 'Use the 30-day window [2]'
  const run = openStore(':memory:','stub',async (_,opts) => {
    assert.doesNotMatch(opts.body,/14 days/)
    return Response.json({response:answer})
  })
  const q = {action:'ask',question:'returns',date:'2026-09-10'}
  assert.equal((await run(q)).answer,answer)
  answer = 'Expired [1]'
  assert.match((await run(q)).answer,/Showing source/)
})
