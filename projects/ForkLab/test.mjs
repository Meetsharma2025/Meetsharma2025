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
const mine = (parent,label,bits=4) => ({action:'mine',parent,label,bits})

test('a shorter branch can win on cumulative work', async t => {
  const post = await start(t)
  await post(mine(0,'A'))
  await post(mine(1,'B'))
  const next = await post(mine(0,'C',8))
  assert.deepEqual(next.path,[0,3])
  assert.equal(next.work,256)
  assert.equal(next.reorg,true)
  assert.match(next.blocks[3].digest,/^00/)
})

test('ties keep first tip and rejected blocks do not change history', () => {
  const run = openStore(':memory:')
  run(mine(0,'A'))
  assert.equal(run(mine(0,'B')).tip,1)
  assert.throws(() => run(mine(0,'B')))
  assert.throws(() => run(mine(99,'C')))
  assert.throws(() => run(mine(1,'D',30)))
  assert.equal(run({action:'read'}).blocks.length,3)
})

test('replay detects edited labels after restart', () => {
  const file = join(mkdtempSync(join(tmpdir(),'fork-')),'test.db')
  openStore(file)(mine(0,'original'))
  assert.equal(openStore(file)({action:'read'}).tip,1)
  new DatabaseSync(file).exec("UPDATE blocks SET label='edited'")
  assert.throws(() => openStore(file)({action:'read'}),/Invalid proof/)
})
