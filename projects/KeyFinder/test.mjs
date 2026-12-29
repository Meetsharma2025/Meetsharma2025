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
import {solve} from './server.mjs'
const q = {schema:'ABCD',dependencies:'A->B, B->A, BC->D',start:'AC'}
test('multiple candidate keys and nonminimal superkeys over HTTP',async t=>{
  const post = await start(t)
  const result = await post(q)
  assert.deepEqual(result.keys,['AC','BC'])
  assert.equal(result.prime,'ABC')
  assert.equal(result.kind,'key')
  assert.equal((await post({...q,start:'ABC'})).kind,'extra')
})
test('closure needs a second pass and ignores cycles',()=>{
  assert.equal(solve('ABC','B->C,A->B,B->A','A').reached,'ABC')
  assert.equal(solve('ABC','','A').missing,'BC')
  assert.throws(()=>solve('ABC','A->D','B'))
})
test('model receives computed facts and invalid citations fall back',async ()=>{
  let answer = 'AC is minimal [key]'
  const run = openStore(':memory:','test',async (_,opts)=>{
    assert.equal(JSON.parse(JSON.parse(opts.body).prompt).facts.reached,'ABCD')
    return Response.json({response:answer})
  })
  const input = {...q,question:'minimal?'}
  assert.equal((await run(input)).answer,answer)
  answer = 'Wrong [missing]'
  assert.match((await run(input)).answer,/reference rules/)
})
