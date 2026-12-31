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
const search={action:'search',query:'bus pass'}
test('HTTP checklist state survives another search',async t=>{
  const post=await start(t)
  const item=(await post(search)).items[0]
  await post({action:'mark',id:item.id,line:item.line,checked:true})
  assert.equal((await post(search)).items[0].checked,true)
  assert.equal((await post({action:'search',query:'library'})).items[0].checked,false)
})
test('index a new notice, reject missing items and abstain on no match',async()=>{
  const run=openStore(':memory:','')
  await run({action:'save',title:'Hostel',body:'Bring a photo.\nSubmit a form.'})
  assert.equal((await run({...search,query:'hostel'})).items.length,2)
  assert.equal((await run({...search,query:'xyzqr'})).sources.length,0)
  await assert.rejects(run({action:'mark',id:1,line:99,checked:true}))
})
test('only retrieved notices go to the model',async()=>{
  let response='Bring a photograph [1]'
  const run=openStore(':memory:','stub',async(_,options)=>{
    assert.doesNotMatch(options.body,/library/)
    return Response.json({response})
  })
  assert.equal((await run(search)).answer,response)
  response='Wrong source [2]'
  assert.match((await run(search)).answer,/unavailable/)
})
