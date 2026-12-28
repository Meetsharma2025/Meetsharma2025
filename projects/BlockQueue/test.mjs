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

test('greedy selection skips oversized candidates and preserves remaining rows',async t=>{
  const post = await start(t)
  const data = await post({action:'sample'})
  assert.deepEqual(data.preview.map(t=>t.id),[1,4])
  const next = await post({action:'seal'})
  assert.deepEqual(next.queue.map(t=>t.id),[2,3])
  assert.equal(next.blocks[0].transactions.reduce((n,t)=>n+t.fee,0),20)
  const end = await post({action:'seal'})
  assert.equal(end.queue.length,0)
  assert.equal(end.blocks[0].previous,end.blocks[1].digest)
})

test('invalid fee and insufficient space cannot consume pending transactions',()=>{
  const run = openStore(':memory:')
  assert.throws(()=>run({action:'add',size:4,fee:-1}))
  run({action:'add',size:4,fee:7})
  assert.throws(()=>run({action:'seal',capacity:3}))
  assert.equal(run({action:'read'}).queue.length,1)
})

test('replay and altered digest detection',()=>{
  const file = join(mkdtempSync(join(tmpdir(),'queue-')),'blocks.db')
  const run = openStore(file)
  run({action:'sample'})
  run({action:'seal'})
  assert.equal(openStore(file)({action:'read'}).blocks.length,1)
  new DatabaseSync(file).exec("UPDATE blocks SET digest='changed'")
  assert.throws(()=>run({action:'read'}),/Invalid block/)
})
