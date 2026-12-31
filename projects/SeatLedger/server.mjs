import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {createHash} from 'node:crypto'
const port=9012, database='.seatledger.sqlite'
const hash=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex')

function apply(events,{action,room,alias,capacity}) {
  if(typeof room!=='string'||!/^[A-Z0-9_-]{1,32}$/.test(room)) throw Error('Use a short event code.')
  const event=events.get(room)
  if(action==='create'){
    if(event || !Number.isInteger(capacity) || capacity<1 || capacity>100) throw Error('Use a new code and 1–100 seats.')
    events.set(room,{room,capacity,booked:[],waiting:[]})
    return 'Opened '+room
  }
  if(!event || typeof alias!=='string'||!/^[a-z0-9_-]{1,24}$/.test(alias)) throw Error('Check event and alias.')
  const {booked,waiting}=event
  if(action==='reserve'){
    if(booked.includes(alias)||waiting.includes(alias)) throw Error('Already registered.')
    if(booked.length<event.capacity){booked.push(alias);return 'Confirmed '+alias}
    waiting.push(alias)
    return 'Waitlisted '+alias
  }
  if(action!=='cancel') throw Error('Unknown action.')
  if(waiting.includes(alias)) waiting.splice(waiting.indexOf(alias),1)
  else if(booked.includes(alias)){
    booked.splice(booked.indexOf(alias),1)
    if(waiting.length){
      const next=waiting.shift()
      booked.push(next)
      return 'Cancelled '+alias+' · promoted '+next
    }
  } else throw Error('Alias not registered.')
  return 'Cancelled '+alias
}

export function openStore(file){
  const db=new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS chain(height INTEGER PRIMARY KEY,body TEXT,digest TEXT)')
  return ({action,room,capacity,alias})=>{
    db.exec('BEGIN IMMEDIATE')
    try {
      const events=new Map(), blocks=[]
      let previous='0'.repeat(64), message='Ledger verified'
      for(const row of db.prepare('SELECT * FROM chain ORDER BY height').iterate()){
        const b=JSON.parse(row.body)
        if(b.height!==blocks.length+1 || row.height!==b.height || b.previous!==previous || hash(b)!==row.digest ||
          apply(events,b.entry)!==b.outcome) throw Error('Invalid block '+row.height)
        previous=row.digest
        blocks.push({...b,digest:previous})
      }
      if(action!=='read'){
        room=typeof room==='string'?room.trim().toUpperCase():''
        alias=typeof alias==='string'?alias.trim().toLowerCase():''
        const entry=action==='create'?{action,room,capacity}:{action,room,alias}
        message=apply(events,entry)
        const block={height:blocks.length+1,previous,entry,outcome:message,time:new Date().toISOString()}
        const digest=hash(block)
        db.prepare('INSERT INTO chain VALUES (?,?,?)').run(block.height,JSON.stringify(block),digest)
        blocks.push({...block,digest})
      }
      db.exec('COMMIT')
      return {message,events:[...events.values()],blocks:blocks.reverse()}
    } catch(error){db.exec('ROLLBACK');throw error}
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
