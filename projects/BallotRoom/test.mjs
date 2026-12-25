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
import {digest} from './server.mjs'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const create = {action:'create',topic:'Ship today?'}
function ballot(id) {
  const voter = 'alex', choice = 'yes', salt = '1'.repeat(64)
  const commitment = digest([id,voter,choice,salt])
  return {commit:{action:'commit',id,voter,commitment}, reveal:{action:'reveal',id,voter,choice,salt}, advance:{action:'advance',id}}
}

test('full HTTP poll lifecycle', async t => {
  const post = await start(t)
  const {commit,reveal,advance} = ballot((await post(create)).id)
  assert.equal((await post(commit)).yes,0)
  await post(advance)
  assert.equal((await post(reveal)).yes,1)
  assert.equal((await post(advance)).phase,'closed')
})

test('prevent doubles, early reveal, changed choices and stale polls', () => {
  const run = openStore(':memory:')
  const {commit,reveal,advance} = ballot(run(create).id)
  run(commit)
  assert.throws(() => run(commit))
  assert.throws(() => run(reveal))
  run(advance)
  assert.throws(() => run({...reveal,choice:'no'}))
  run(reveal)
  assert.throws(() => run(reveal))
  run(advance)
  run(create)
  assert.throws(() => run(commit))
})

test('replay after restart and reject edited blocks', () => {
  const file = join(mkdtempSync(join(tmpdir(),'poll-')),'test.db')
  const run = openStore(file)
  const {commit} = ballot(run(create).id)
  run(commit)
  assert.equal(openStore(file)({action:'read'}).pending,1)
  new DatabaseSync(file).exec("UPDATE chain SET hash='changed' WHERE height=1")
  assert.throws(() => run({action:'read'}),/verification/)
})
