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
const issue = {action:'issue',serial:'LAB-1',fingerprint:'a'.repeat(64)}
const check = {...issue,action:'check'}
const revoke = {action:'revoke',serial:'lab-1'}
test('matching files change status after revocation over HTTP',async t=>{
  const post = await start(t)
  await post(issue)
  assert.match((await post(check)).message,/active/)
  assert.match((await post({...check,fingerprint:'b'.repeat(64)})).message,/mismatch/)
  await post(revoke)
  assert.match((await post(check)).message,/revoked/)
})
test('serial reuse and duplicate revocations are rejected',()=>{
  const run = openStore(':memory:')
  assert.throws(()=>run(revoke))
  run(issue)
  run(revoke)
  assert.throws(()=>run(issue))
  assert.throws(()=>run(revoke))
  assert.equal(run(check).blocks.length,2)
})
test('restart and detect changed ledger',()=>{
  const file = join(mkdtempSync(join(tmpdir(),'cert-')),'ledger.db')
  openStore(file)(issue)
  assert.match(openStore(file)(check).message,/active/)
  new DatabaseSync(file).exec("UPDATE chain SET hash='edited'")
  assert.throws(()=>openStore(file)(check),/Broken chain/)
})
