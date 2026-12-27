import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {createHash} from 'node:crypto'

const port = 8612, database = '.outputlab.sqlite'
const hash = block => createHash('sha256').update(JSON.stringify(block)).digest('hex')
const genesis = {height:0,previous:'0'.repeat(64),outputs:[{owner:'Alice',units:100}]}

function transfer(unspent, height, previous, {input,to,amount}) {
  const coin = unspent.get(input)
  if (!coin) throw Error('This output is missing or already spent.')
  if (!Number.isInteger(amount) || amount<1 || amount>coin.units) throw Error('Enter whole units within the available balance.')
  if (typeof to !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,23}$/.test(to)) throw Error('Enter a short recipient alias.')
  const outputs = [{owner:to,units:amount}]
  if (amount<coin.units) outputs.push({owner:coin.owner,units:coin.units-amount})
  return {height,previous,input,to,amount,outputs}
}

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS blocks(height INTEGER PRIMARY KEY, body TEXT, digest TEXT)')
  return input => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const blocks = [], unspent = new Map()
      function append(block) {
        const digest = hash(block)
        if (block.height) unspent.delete(block.input)
        block.outputs.forEach((coin,i) => unspent.set(block.height+':'+i,coin))
        blocks.push({...block,digest})
      }
      append(genesis)
      const build = tx => transfer(unspent,blocks.length,blocks.at(-1).digest,tx)
      for (const row of db.prepare('SELECT * FROM blocks ORDER BY height').iterate()) {
        const expected = build(JSON.parse(row.body))
        if (row.height!==expected.height || row.body!==JSON.stringify(expected) || row.digest!==hash(expected))
          throw Error('Invalid ledger at block '+row.height)
        append(expected)
      }
      if (input.action==='spend') {
        const block = build(input)
        db.prepare('INSERT INTO blocks VALUES (?,?,?)').run(block.height,JSON.stringify(block),hash(block))
        append(block)
      } else if (input.action!=='read') throw Error('Unknown action.')
      const coins = Array.from(unspent,([id,coin]) => ({id,...coin}))
      if (coins.reduce((n,c) => n+c.units,0)!==100) throw Error('Supply mismatch.')
      db.exec('COMMIT')
      return {coins,blocks}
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
