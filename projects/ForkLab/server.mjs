import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
const port = 8512, database = '.forklab.sqlite'
const hash = (parent,label,bits,nonce) => createHash('sha256')
  .update(JSON.stringify([parent,label,bits,nonce])).digest('hex')
const valid = (digest,bits) => parseInt(digest.slice(0,4),16) < 2 ** (16-bits)

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS blocks(id INTEGER PRIMARY KEY,parent INTEGER,label TEXT,bits INTEGER,nonce INTEGER,digest TEXT UNIQUE)')
  return ({action,parent,label,bits}) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const blocks = [{id:0,label:'Genesis',digest:'0'.repeat(64),height:0,work:0}]
      let best = blocks[0]
      function connect(b) {
        const p = blocks[b.parent]
        if (!p || b.id !== blocks.length || ![4,8,12].includes(b.bits) ||
            hash(p.digest,b.label,b.bits,b.nonce)!==b.digest || !valid(b.digest,b.bits))
          throw Error('Invalid proof or parent at block '+b.id)
        b.height = p.height+1
        b.work = p.work + 2 ** b.bits
        blocks.push(b)
        if (b.work > best.work) best = b
      }
      for (const row of db.prepare('SELECT * FROM blocks ORDER BY id').iterate()) connect(row)
      const before = best.id
      if (action === 'mine') {
        if (!Number.isInteger(parent) || !blocks[parent] || ![4,8,12].includes(bits) ||
            typeof label !== 'string' || !label.trim() || label.length>48) throw Error('Check parent, difficulty and label.')
        label = label.trim()
        let nonce = 0, digest
        do {
          digest = hash(blocks[parent].digest,label,bits,nonce++)
        } while (!valid(digest,bits))
        if (blocks.some(b => b.digest===digest)) throw Error('Duplicate block. Change the label.')
        const id = blocks.length
        db.prepare('INSERT INTO blocks VALUES (?,?,?,?,?,?)').run(id,parent,label,bits,nonce-1,digest)
        connect({id,parent,label,bits,nonce:nonce-1,digest})
      } else if (action !== 'read') throw Error('Unknown action.')
      const path = []
      for (let b=best;b;b=blocks[b.parent]) path.unshift(b.id)
      db.exec('COMMIT')
      return {blocks,path,tip:best.id,work:best.work,reorg:!path.includes(before)}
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
