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
const spend = {action:'spend',input:'0:0',to:'Bob',amount:35}

test('split an output then spend exact change over HTTP',async t => {
  const post = await start(t)
  assert.deepEqual((await post(spend)).coins.map(c=>c.units),[35,65])
  const next = await post({...spend,input:'1:1',amount:65})
  assert.equal(next.blocks[2].outputs.length,1)
  assert.equal(next.blocks[2].previous,next.blocks[1].digest)
})

test('double spends and invalid amounts leave supply intact',() => {
  const run = openStore(':memory:')
  for (const amount of [0,-1,101,0.5]) assert.throws(()=>run({...spend,amount}))
  run(spend)
  assert.throws(()=>run(spend),/already spent/)
  assert.equal(run({action:'read'}).blocks.length,2)
})

test('restart and detect altered history',() => {
  const file = join(mkdtempSync(join(tmpdir(),'outputs-')),'ledger.db')
  openStore(file)(spend)
  assert.equal(openStore(file)({action:'read'}).coins.length,2)
  new DatabaseSync(file).exec("UPDATE blocks SET body=replace(body,'35','34')")
  assert.throws(()=>openStore(file)({action:'read'}),/Invalid ledger/)
})
