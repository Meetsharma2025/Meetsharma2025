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

const sample={csv:'1,0.95\n0,0.80\n1,0.75\n1,0.55\n0,0.45\n1,0.40\n0,0.20\n0,0.10',threshold:0.5}
test('sample matrix and sweep over HTTP',async t=>{
  const post=await start(t)
  const {current,best,sweep}=await post(sample)
  assert.deepEqual(current,{threshold:0.5,tp:3,fp:1,fn:1,tn:3,precision:.75,recall:.75,f1:.75})
  assert.equal(sweep.length,21)
  assert.equal(best.threshold,.4)
  assert.equal(best.recall,1)
})
test('inclusive boundary, zero denominators and malformed scores',async()=>{
  const run=openStore(':memory:','')
  assert.equal((await run({csv:'1,.5',threshold:.5})).current.tp,1)
  const {current}=await run({csv:'0,.2',threshold:.6})
  assert.equal(current.precision,null)
  assert.equal(current.recall,null)
  assert.equal(current.f1,null)
  for(const csv of ['1,2','0,','-1,.4']) await assert.rejects(run({csv,threshold:.5}))
})
test('retrieval and unknown citation fallback',async()=>{
  let response='Recall is 75% [recall]'
  const run=openStore(':memory:','test',async(_,opts)=>{
    const prompt=JSON.parse(JSON.parse(opts.body).prompt)
    assert.equal(prompt.sources[0].key,'recall')
    assert.equal(prompt.csv,undefined)
    return Response.json({response})
  })
  const input={...sample,question:'recall sensitivity'}
  assert.equal((await run(input)).answer,response)
  response='Wrong [unknown]'
  assert.match((await run(input)).answer,/definitions/)
})
