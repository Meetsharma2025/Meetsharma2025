import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'

const port = 8611, database = '.cartcoach.sqlite'
const products = [
  {id:'pen',name:'Gel pen',price:25},
  {id:'book',name:'Notebook',price:90},
  {id:'case',name:'Pencil case',price:150}
]
const lessons = [
  ['insert','add new product first empty','Insert a row with quantity 1 when the product ID is absent.'],
  ['increment','increase duplicate twice same existing add again','Match by product ID and increment the existing quantity. The number of distinct products stays the same.'],
  ['decrement','decrease subtract minus reduce','Subtract one when the quantity is above one.'],
  ['delete','remove last delete zero','Remove the row when the last unit leaves the cart.'],
  ['total','price total cost amount sum','Multiply each unit price by its quantity, then add the line totals.'],
  ['storage','refresh save persist reload','The server reads the same SQLite database after a refresh.']
]

export function openStore(file, model = process.env.CART_MODEL, request = fetch) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS cart(id TEXT PRIMARY KEY, qty INTEGER CHECK(qty BETWEEN 1 AND 99))')
  const read = () => products.map(p => ({...p,qty:db.prepare('SELECT qty FROM cart WHERE id=?').get(p.id)?.qty ?? 0}))
  return async ({action,id,question}) => {
    const before = read()
    let event = 'storage'
    if (action === 'add' || action === 'minus') {
      const item = before.find(p => p.id === id)
      if (!item) throw Error('Unknown product.')
      if (action === 'add') {
        if (item.qty >= 99) throw Error('Maximum quantity is 99.')
        event = item.qty ? 'increment' : 'insert'
        db.prepare('INSERT INTO cart VALUES (?,1) ON CONFLICT(id) DO UPDATE SET qty=qty+1').run(id)
      } else {
        if (!item.qty) throw Error('This item is absent.')
        event = item.qty === 1 ? 'delete' : 'decrement'
        db.prepare(event === 'delete' ? 'DELETE FROM cart WHERE id=?' : 'UPDATE cart SET qty=qty-1 WHERE id=?').run(id)
      }
    } else if (action !== 'read' && action !== 'ask') throw Error('Unknown action.')
    const items = read()
    const total = items.reduce((sum,p) => sum+p.price*p.qty,0)
    const result = {items,total,event,before}
    if (action !== 'ask') {
      result.answer = lessons.find(row => row[0]===event)[2]
      return result
    }
    if (typeof question !== 'string' || !question.trim() || question.length>250) throw Error('Enter a short question.')
    const terms = new Set(question.toLowerCase().match(/[a-z]+/g))
    const sources = lessons.map(([key,tags,text]) => ({key,text,
      score:[key,...tags.split(' ')].filter(w => terms.has(w)).length}))
      .filter(s => s.score).sort((a,b) => b.score-a.score).slice(0,3)
    result.sources = sources
    result.answer = sources.length ? sources.map(s => '['+s.key+'] '+s.text).join('\n') : 'Try “same product twice” or “total price”.'
    if (!sources.length || !model) return result
    try {
      const res = await request('http://127.0.0.1:11434/api/generate',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
        body:JSON.stringify({model,stream:false,system:'Explain cart behavior using only supplied lessons and quantities. Cite lesson keys in brackets like [total]. Keep under 80 words.',
          prompt:JSON.stringify({question,items,total,sources})})
      })
      const {response} = await res.json()
      const refs = [...response.matchAll(/\[([^\]]+)\]/g)]
      if (!res.ok || !refs.length || refs.some(m => !sources.some(s => s.key===m[1]))) throw Error()
      result.answer = response
    } catch { result.answer = 'Using lesson text.\n'+result.answer }
    return result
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
