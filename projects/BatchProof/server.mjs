import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const port = 8312, database = '.batchproof.db'
const hash = text => createHash('sha256').update(text).digest('hex')
const leaf = value => hash('leaf:' + value)
const parent = (a,b) => hash('node:' + a + b)
const header = (height, previous, root, size) => hash(JSON.stringify([height, previous, root, size]))

export function tree(values, index = 0) {
  let level = values.map(leaf)
  const path = []
  while (level.length > 1) {
    if (level.length % 2) level.push(level.at(-1))
    path.push(level[index ^ 1])
    index = Math.floor(index / 2)
    const next = []
    for (let i = 0; i < level.length; i += 2) next.push(parent(level[i], level[i+1]))
    level = next
  }
  return { root:level[0], path }
}

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS blocks(height INTEGER PRIMARY KEY, root TEXT, size INTEGER, digest TEXT)')
  return ({ action, entries, receipt }) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const blocks = db.prepare('SELECT * FROM blocks ORDER BY height').all()
      let previous = '0'.repeat(64)
      for (const [i,b] of blocks.entries()) {
        if (b.height !== i+1 || header(b.height, previous, b.root, b.size) !== b.digest)
          throw Error('Invalid block ' + (i+1))
        previous = b.digest
      }
      const result = { message:'Chain checked' }
      if (action === 'seal') {
        if (!Array.isArray(entries) || entries.length < 1 || entries.length > 64 ||
            entries.some(x => typeof x !== 'string' || !x.trim() || x.length > 120) ||
            new Set(entries).size !== entries.length) throw Error('Use 1–64 distinct IDs, up to 120 characters each.')
        const height = blocks.length + 1
        const { root } = tree(entries)
        const digest = header(height, previous, root, entries.length)
        db.prepare('INSERT INTO blocks VALUES (?,?,?,?)').run(height, root, entries.length, digest)
        blocks.push({height, root, size:entries.length, digest})
        result.receipts = entries.map((value,index) => ({ height, value, index, path:tree(entries,index).path }))
        result.message = 'Block ' + height + ' sealed. Save your receipts now.'
      } else if (action === 'verify') {
        const {height, value, index, path} = receipt
        const block = blocks[height-1]
        if (!Number.isInteger(height) || !block || typeof value !== 'string' || !Number.isInteger(index) ||
            index < 0 || index >= block.size || !Array.isArray(path) || path.length !== Math.ceil(Math.log2(block.size))
            || path.some(x => typeof x !== 'string' || !/^[0-9a-f]{64}$/.test(x))) throw Error('Malformed receipt or unknown block.')
        const root = path.reduce((n,s,i) => (index >> i) & 1 ? parent(s,n) : parent(n,s), leaf(value))
        result.message = root === block.root ? 'Verified in block ' + height : 'Receipt mismatch'
      } else if (action !== 'list') throw Error('Unknown action.')
      db.exec('COMMIT')
      return { ...result, blocks:blocks.reverse() }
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
