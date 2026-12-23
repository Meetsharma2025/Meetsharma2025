import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { generateKeyPairSync, createPublicKey, sign, verify, createHash } from 'node:crypto'

const hash = text => createHash('sha256').update(text).digest('hex')
const bytes = block => Buffer.from(JSON.stringify(block))

export function registry(file) {
  const db = new DatabaseSync(file)
  db.exec(`CREATE TABLE IF NOT EXISTS issuer (id INTEGER PRIMARY KEY CHECK(id=1), pem TEXT);
           CREATE TABLE IF NOT EXISTS chain (height INTEGER PRIMARY KEY, body TEXT, signature TEXT)`)
  if (!db.prepare('SELECT id FROM issuer').get()) {
    const { privateKey } = generateKeyPairSync('ed25519')
    db.prepare('INSERT OR IGNORE INTO issuer VALUES (1,?)').run(
      privateKey.export({ type: 'pkcs8', format: 'pem' }))
  }
  const key = db.prepare('SELECT pem FROM issuer').get().pem
  const publicKey = createPublicKey(key)
  const issuer = hash(publicKey.export({ type: 'spki', format: 'der' }))
  return function run({ action, tag, digest }) {
    db.exec('BEGIN IMMEDIATE')
    try {
      let previous = '0'.repeat(64)
      const blocks = []
      for (const row of db.prepare('SELECT * FROM chain ORDER BY height').iterate()) {
        const block = JSON.parse(row.body)
        if (block.height !== blocks.length + 1 || block.height !== row.height ||
            block.previous !== previous || !verify(null, bytes(block), publicKey, Buffer.from(row.signature, 'base64')))
          throw Error('Broken chain at height ' + row.height)
        previous = hash(row.body + row.signature)
        blocks.push({ ...block, signature: row.signature, hash: previous })
      }
      let message = blocks.length + ' signed blocks verified'
      if (action !== 'list') {
        if (typeof tag !== 'string' || !/^[\w.-]{1,64}$/.test(tag) ||
            typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) throw Error('Invalid tag or digest.')
        const found = blocks.find(b => b.tag === tag)
        if (action === 'check') {
          message = !found ? 'Unknown release' : found.digest === digest ? 'File matches release' : 'File mismatch'
        } else if (action === 'publish') {
          if (found) throw Error('This tag is already registered.')
          const block = { height: blocks.length + 1, tag, digest, previous, time: new Date().toISOString() }
          const signature = sign(null, bytes(block), key).toString('base64')
          const body = JSON.stringify(block)
          db.prepare('INSERT INTO chain VALUES (?,?,?)').run(block.height, body, signature)
          blocks.push({ ...block, signature, hash: hash(body + signature) })
          message = 'Signed release ' + tag
        } else throw Error('Unknown action.')
      }
      db.exec('COMMIT')
      return { message, issuer, blocks: blocks.reverse() }
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}
const port = 8212, openStore = registry, database = '.releaseseal.sqlite'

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
