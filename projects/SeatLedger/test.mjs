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
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const create={action:'create',room:'test',capacity:1}
const seat=(alias,action='reserve')=>({action,room:'test',alias})
test('HTTP promotion preserves queue order',async t=>{
  const post=await start(t)
  await post(create)
  for(const name of ['a','b','c']) await post(seat(name))
  const result=await post(seat('a','cancel'))
  assert.deepEqual(result.events[0].booked,['b'])
  assert.deepEqual(result.events[0].waiting,['c'])
  assert.equal(result.blocks[0].previous,result.blocks[1].digest)
})
test('invalid operations roll back and waiting participants can leave',()=>{
  const run=openStore(':memory:')
  run(create)
  run(seat('a'))
  assert.throws(()=>run(seat('A')))
  assert.throws(()=>run(seat('x','cancel')))
  run(seat('b'))
  const result=run(seat('b','cancel'))
  assert.equal(result.blocks.length,4)
  assert.deepEqual(result.events[0].booked,['a'])
})
test('replay on restart and detect tampering',()=>{
  const file=join(mkdtempSync(join(tmpdir(),'seats-')),'test.db')
  openStore(file)(create)
  assert.equal(openStore(file)({action:'read'}).events.length,1)
  new DatabaseSync(file).exec("UPDATE chain SET digest='changed'")
  assert.throws(()=>openStore(file)({action:'read'}),/Invalid block/)
})
