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

test('same loops, different composition over HTTP',async t => {
  const post = await start(t)
  const nested = await post({pattern:'mixed',n:8})
  assert.deepEqual(nested.trace,[8,4,2,1])
  assert.equal(nested.visits,32)
  assert.equal(nested.doubled,80)
  const next = await post({pattern:'sum',n:8})
  assert.equal(next.visits,12)
  assert.equal(next.history.length,2)
})

test('compare formulas to simulated counts for nonpowers of two',async () => {
  const run = openStore(':memory:','')
  for(let n=1;n<50;n++) {
    let visits=0
    for(let i=0;i<n;i++) for(let j=n;j>0;j=Math.floor(j/2)) visits++
    assert.equal((await run({pattern:'mixed',n})).visits,visits)
  }
  await assert.rejects(run({pattern:'scan',n:0}))
})

test('rank relevant lessons and reject unsupported citation',async () => {
  let response = 'Multiply the counts [nested]'
  const run = openStore(':memory:','stub',async (_,opts)=>{
    const prompt = JSON.parse(JSON.parse(opts.body).prompt)
    assert.equal(prompt.sources[0].key,'nested')
    assert.equal(prompt.visits,25)
    return Response.json({response})
  })
  const query = {pattern:'square',n:5,question:'multiply'}
  assert.equal((await run(query)).answer,response)
  response='Wrong [halve]'
  assert.match((await run(query)).answer,/reference rules/)
})
