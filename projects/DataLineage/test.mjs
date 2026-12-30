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
const raw={action:'register',tag:'raw',parent:'',operation:'Import',fingerprint:'a'.repeat(64)}
test('branch lineage differs from block order',async t=>{
  const post=await start(t)
  await post(raw)
  await post({...raw,tag:'train',parent:'raw',fingerprint:'b'.repeat(64)})
  const result=await post({...raw,tag:'test',parent:'raw',fingerprint:'c'.repeat(64)})
  assert.deepEqual(result.path,['raw','test'])
  assert.equal(result.blocks[0].previous,result.blocks[1].digest)
  assert.equal((await post({action:'check',fingerprint:raw.fingerprint})).message,'File matches raw')
})
test('reject duplicate tags, missing parents and bad fingerprints',()=>{
  const run=openStore(':memory:')
  run(raw)
  assert.throws(()=>run(raw))
  assert.throws(()=>run({...raw,tag:'child',parent:'missing'}))
  assert.throws(()=>run({...raw,tag:'bad',fingerprint:'x'}))
  assert.equal(run({action:'read'}).blocks.length,1)
})
test('replay and reject an edited processing step',()=>{
  const file=join(mkdtempSync(join(tmpdir(),'lineage-')),'test.db')
  openStore(file)(raw)
  assert.deepEqual(openStore(file)({action:'trace',tag:'raw'}).path,['raw'])
  new DatabaseSync(file).exec("UPDATE blocks SET body=replace(body,'Import','Edit')")
  assert.throws(()=>openStore(file)({action:'read'}),/Broken chain/)
})
