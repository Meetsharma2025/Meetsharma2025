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

test('add twice, decrement and remove over HTTP',async t => {
  const post = await start(t)
  const pen = action => post({action,id:'pen'})
  assert.equal((await pen('add')).event,'insert')
  const second = await pen('add')
  assert.equal(second.event,'increment')
  assert.equal(second.total,50)
  assert.equal((await pen('minus')).event,'decrement')
  assert.equal((await pen('minus')).event,'delete')
  assert.equal((await post({action:'read'})).total,0)
})

test('mixed totals and invalid operations',async () => {
  const run = openStore(':memory:','')
  await assert.rejects(run({action:'minus',id:'book'}))
  await assert.rejects(run({action:'add',id:'unknown'}))
  await run({action:'add',id:'pen'})
  assert.equal((await run({action:'add',id:'book'})).total,115)
})

test('grounded prompt and invalid citation fallback',async () => {
  let answer = 'Increase quantity [increment]'
  const run = openStore(':memory:','test',async (_,options) => {
    const data = JSON.parse(JSON.parse(options.body).prompt)
    assert.equal(data.total,25)
    assert.equal(data.sources[0].key,'increment')
    return Response.json({response:answer})
  })
  await run({action:'add',id:'pen'})
  const q = {action:'ask',question:'same product twice'}
  assert.equal((await run(q)).answer,answer)
  answer = 'Unrelated [total]'
  assert.match((await run(q)).answer,/Using lesson/)
})
