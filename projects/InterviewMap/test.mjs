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

test('save and update evidence over HTTP', async t => {
  const post = await start(t)
  const query = {action:'match',skills:'Docker, SQLite'}
  assert.deepEqual((await post(query)).gaps,['Docker'])
  const row = {action:'save',name:'Deployment',evidence:'Used Docker containers'}
  await post(row)
  assert.deepEqual((await post(query)).gaps,[])
  await post({...row,evidence:'Used local binaries'})
  assert.deepEqual((await post(query)).gaps,['Docker'])
})

test('aliases, phrases and empty input', async () => {
  const run = openStore(':memory:','')
  const data = await run({action:'match',skills:'Node, SQLite transactions, Vue'})
  assert.deepEqual(data.gaps,['Vue'])
  assert.equal(data.sources.length,1)
  assert.deepEqual((await run({action:"match",skills:"Node",examples:false})).sources,[])
  await assert.rejects(run({action:'match',skills:' , '}))
})

test('supply only selected evidence and recover from invalid generation', async () => {
  let payload = ['How did you test retries?']
  const run = openStore(':memory:','stub',async (_,opts) => {
    const sources = JSON.parse(JSON.parse(opts.body).prompt)
    assert.equal(sources.length,1)
    assert.equal(sources[0].name,'Example orders')
    return Response.json({response:JSON.stringify({questions:payload})})
  })
  const query = {action:'match',skills:'Node.js'}
  assert.match((await run(query)).questions[0],/retries/)
  payload = []
  assert.match((await run(query)).message,/template/)
})
