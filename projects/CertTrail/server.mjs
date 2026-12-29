import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {createHash} from 'node:crypto'
const port = 8812, database = '.certtrail.sqlite'
const digest = block => createHash('sha256').update(JSON.stringify(block)).digest('hex')
function apply(records,event) {
  const {action,serial,fingerprint} = event
  if (typeof serial!=='string' || !/^[A-Z0-9-]{1,40}$/.test(serial)) throw Error('Invalid serial.')
  if (action==='issue') {
    if (records.has(serial)) throw Error('Serial already used.')
    if (typeof fingerprint!=='string' || !/^[a-f0-9]{64}$/.test(fingerprint)) throw Error('Invalid file digest.')
    records.set(serial,{serial,fingerprint,revoked:false})
  } else if (action==='revoke') {
    const record = records.get(serial)
    if (!record || record.revoked) throw Error('No active record for this serial.')
    record.revoked = true
  } else throw Error('Unknown event.')
}

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS chain(height INTEGER PRIMARY KEY,body TEXT,hash TEXT)')
  return ({action,serial,fingerprint})=>{
    db.exec('BEGIN IMMEDIATE')
    try {
      const records = new Map(), blocks = []
      let previous = '0'.repeat(64)
      for (const row of db.prepare('SELECT * FROM chain ORDER BY height').iterate()) {
        const b = JSON.parse(row.body)
        if (b.previous!==previous || b.height!==blocks.length+1 || b.height!==row.height || digest(b)!==row.hash)
          throw Error('Broken chain at block '+row.height)
        apply(records,b.event)
        previous = row.hash
        blocks.push({...b,hash:previous})
      }
      serial = typeof serial==='string'?serial.trim().toUpperCase():''
      let message = 'Ledger verified'
      if (action==='issue' || action==='revoke') {
        const event = action==='issue'?{action,serial,fingerprint}:{action,serial}
        apply(records,event)
        const b = {height:blocks.length+1,previous,event,time:new Date().toISOString()}
        const hash = digest(b)
        db.prepare('INSERT INTO chain VALUES (?,?,?)').run(b.height,JSON.stringify(b),hash)
        blocks.push({...b,hash})
        message = serial+(action==='issue'?' issued':' revoked')
      } else if (action==='check') {
        const record = records.get(serial)
        message = !record?'Unknown serial':record.fingerprint!==fingerprint?'File mismatch':
          record.revoked?'Matching file · revoked':'Matching file · active'
      } else if (action!=='read') throw Error('Unknown action.')
      db.exec('COMMIT')
      return {message,blocks:blocks.reverse(),active:[...records.values()].filter(r=>!r.revoked).map(r=>r.serial)}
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
