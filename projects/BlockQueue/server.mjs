import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {createHash} from 'node:crypto'
const port = 8712, database = '.blockqueue.sqlite'
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const valid = (v,max) => Number.isInteger(v) && v>0 && v<=max

// Descending fee per unit, then arrival order. Skip oversized candidates.
export function select(queue,capacity) {
  const selected = []
  let remaining = capacity
  for (const tx of [...queue].sort((a,b)=>b.fee*a.size-a.fee*b.size || a.id-b.id)) {
    if (tx.size<=remaining) {
      selected.push(tx)
      remaining-=tx.size
    }
  }
  return selected
}

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec(`CREATE TABLE IF NOT EXISTS pool(id INTEGER PRIMARY KEY AUTOINCREMENT,size INTEGER,fee INTEGER);
    CREATE TABLE IF NOT EXISTS blocks(height INTEGER PRIMARY KEY,body TEXT,digest TEXT)`)
  const add = db.prepare('INSERT INTO pool(size,fee) VALUES (?,?)')
  return ({action,size,fee,capacity=10}) => {
    if (!valid(capacity,100)) throw Error('Capacity must be 1–100.')
    db.exec('BEGIN IMMEDIATE')
    try {
      let previous = '0'.repeat(64)
      const blocks = [], seen = new Set()
      for (const row of db.prepare('SELECT * FROM blocks ORDER BY height').iterate()) {
        const block = JSON.parse(row.body)
        if (row.height!==blocks.length+1 || block.height!==row.height || block.previous!==previous ||
            hash(block)!==row.digest || !valid(block.capacity,100) || !block.transactions.length ||
            block.transactions.reduce((sum,t)=>sum+t.size,0)>block.capacity) throw Error('Invalid block '+row.height)
        for (const t of block.transactions) {
          if (seen.has(t.id) || !valid(t.size,100) || !valid(t.fee,100000)) throw Error('Invalid transaction.')
          seen.add(t.id)
        }
        previous = row.digest
        blocks.push({...block,digest:previous})
      }
      if (action==='add') {
        if (!valid(size,100) || !valid(fee,100000)) throw Error('Check fee and size.')
        add.run(size,fee)
      } else if (action==='sample') {
        for (const pair of [[6,18],[5,14],[5,14],[2,2]]) add.run(...pair)
      } else if (!['read','seal'].includes(action)) throw Error('Unknown action.')
      const pending = () => db.prepare('SELECT * FROM pool ORDER BY id').all()
      let queue = pending()
      if (queue.some(t=>seen.has(t.id))) throw Error('Transaction already included.')
      if (action==='seal') {
        const transactions = select(queue,capacity)
        if (!transactions.length) throw Error('No pending transaction fits this capacity.')
        const height = blocks.length+1
        const block = {height,previous,capacity,transactions}
        const digest = hash(block)
        db.prepare('INSERT INTO blocks VALUES (?,?,?)').run(height,JSON.stringify(block),digest)
        const remove = db.prepare('DELETE FROM pool WHERE id=?')
        for (const t of transactions) remove.run(t.id)
        blocks.push({...block,digest})
        queue = pending()
      }
      const preview = select(queue,capacity)
      db.exec('COMMIT')
      return {queue,preview,blocks:blocks.reverse()}
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}
export function serve(run) {
  const page = readFileSync(new URL('./index.html', import.meta.url))
  return createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'")
    if (req.headers.host !== '127.0.0.1:' + res.socket.localPort) return res.writeHead(403).end()
    if (req.method === 'GET' && req.url === '/')
      return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page)
    if (req.method !== 'POST' || req.url !== '/api' || req.headers['content-type'] !== 'application/json')
      return res.writeHead(400).end()
    res.setHeader('Content-Type', 'application/json')
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 16000) throw Error('Request too large.')
      }
      res.end(JSON.stringify(await run(JSON.parse(body))))
    } catch (error) {
      res.writeHead(400).end(JSON.stringify({ error: error.message }))
    }
  })
}

if (pathToFileURL(process.argv[1]).href === import.meta.url)
  serve(openStore(join(homedir(), database))).listen(port, '127.0.0.1')
