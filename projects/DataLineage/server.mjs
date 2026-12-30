import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {createHash} from 'node:crypto'
const port = 8912, database = '.datalineage.sqlite'
const hash = b => createHash('sha256').update(JSON.stringify(b)).digest('hex')
const valid = s => typeof s==='string' && /^[0-9a-f]{64}$/.test(s)

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS blocks(height INTEGER PRIMARY KEY,body TEXT,digest TEXT)')
  return ({action,tag,parent,operation,fingerprint})=>{
    db.exec('BEGIN IMMEDIATE')
    try {
      const versions = new Map(),blocks=[]
      let previous='0'.repeat(64)
      function accept(b,digest) {
        if (b.height!==blocks.length+1 || b.previous!==previous || hash(b)!==digest)
          throw Error('Broken chain at block '+(blocks.length+1))
        if (typeof b.tag!=='string' || !/^[a-zA-Z0-9_.-]{1,40}$/.test(b.tag) || versions.has(b.tag))
          throw Error('Use a unique tag of 1–40 letters, digits, dots, underscores or hyphens.')
        if (b.parent!=='' && !versions.has(b.parent)) throw Error('Unknown parent version.')
        if (typeof b.operation!=='string' || !b.operation.trim() || b.operation.length>160 || !valid(b.fingerprint))
          throw Error('Provide an operation and a SHA-256 file digest.')
        previous=digest
        versions.set(b.tag,b)
        blocks.push({...b,digest})
      }
      for (const row of db.prepare('SELECT * FROM blocks ORDER BY height').iterate()) {
        if (row.height!==blocks.length+1) throw Error('Missing block.')
        accept(JSON.parse(row.body),row.digest)
      }
      let message='Ledger verified'
      if (action==='register') {
        const b={height:blocks.length+1,previous,tag,parent,operation,fingerprint,time:new Date().toISOString()}
        const digest=hash(b)
        accept(b,digest)
        db.prepare('INSERT INTO blocks VALUES (?,?,?)').run(b.height,JSON.stringify(b),digest)
        message='Registered '+tag
      } else if (action==='check') {
        if (!valid(fingerprint)) throw Error('Invalid file digest.')
        const matches=blocks.filter(b=>b.fingerprint===fingerprint).map(b=>b.tag)
        message=matches.length?'File matches '+matches.join(', '):'No matching file'
        tag=matches.at(-1)
      } else if (action==='trace') {
        if (!versions.has(tag)) throw Error('Unknown version.')
        message='Ancestry for '+tag
      } else if (action!=='read') throw Error('Unknown action.')
      const path=[]
      for (let node=versions.get(tag);node;node=versions.get(node.parent)) path.unshift(node.tag)
      db.exec('COMMIT')
      return {message,path,blocks:blocks.reverse()}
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
