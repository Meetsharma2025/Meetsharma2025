import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'

const port = 8711, database = '.looptrace.sqlite'
const rules = [
  ['linear','scan single linear','A scan visits each element once. Doubling n doubles its work.'],
  ['halve','binary half logarithmic log','Integer division by two reaches zero after floor(log₂ n) + 1 steps for positive n.'],
  ['nested','product multiply nested','An independent inner loop starts over for each outer iteration. Multiply the counts.'],
  ['sequence','sum sequential addition','Consecutive loops add their counts. Keep the dominant term for asymptotic growth.']
]
const patterns = new Map([
  ['scan',['Θ(n)', ['linear'], (n,h)=>n, 'for i in range(n):\n    visit(i)']],
  ['halve',['Θ(log n)', ['halve'], (n,h)=>h, 'j = n\nwhile j > 0:\n    visit(j)\n    j //= 2']],
  ['square',['Θ(n²)', ['nested','linear'], (n,h)=>n*n, 'for i in range(n):\n    for j in range(n):\n        visit(i, j)']],
  ['mixed',['Θ(n log n)', ['nested','halve','linear'], (n,h)=>n*h, 'for i in range(n):\n    j = n\n    while j > 0:\n        visit(i, j)\n        j //= 2']],
  ['sum',['Θ(n)', ['sequence','linear','halve'], (n,h)=>n+h, 'for i in range(n):\n    visit(i)\nj = n\nwhile j > 0:\n    visit(j)\n    j //= 2']]
])

export function openStore(file, model = process.env.LOOP_MODEL, request = fetch) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS runs(pattern TEXT, n INTEGER, visits INTEGER)')
  return async ({pattern,n,question=''}) => {
    if (!patterns.has(pattern) || !Number.isInteger(n) || n<1 || n>1000000 ||
        typeof question!=='string' || question.length>300) throw Error('Select a pattern and an integer from 1 to 1,000,000.')
    const [growth,keys,count,code] = patterns.get(pattern)
    const trace = []
    for (let j=n;j>0;j=Math.floor(j/2)) trace.push(j)
    const visits = count(n,trace.length)
    const doubled = count(2*n,trace.length+1)
    const words = new Set(question.toLowerCase().match(/[a-z]+/g))
    const sources = rules.filter(([key])=>keys.includes(key)).map(([key,tags,text])=>({
      key,text,score:tags.split(' ').filter(t=>words.has(t)).length
    })).sort((a,b)=>b.score-a.score)
    db.prepare('INSERT INTO runs VALUES (?,?,?)').run(pattern,n,visits)
    const history = db.prepare('SELECT * FROM runs ORDER BY rowid DESC LIMIT 5').all()
    const result = {growth,code,visits,doubled,trace:keys.includes('halve')?trace:[],sources,history,
      answer:sources.map(s=>'['+s.key+'] '+s.text).join('\n')}
    if (!model || !question.trim()) return result
    try {
      const res = await request('http://127.0.0.1:11434/api/generate',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
        body:JSON.stringify({model,stream:false,system:'Explain the loop using only supplied facts and rules. Cite rule keys in brackets. Never change counts. Keep under 100 words.',
          prompt:JSON.stringify({question,code,n,growth,visits,doubled,sources})})
      })
      const {response} = await res.json()
      const refs = [...response.matchAll(/\[([^\]]+)\]/g)]
      if (!res.ok || !refs.length || refs.some(m=>!keys.includes(m[1]))) throw Error()
      result.answer = response
    } catch { result.answer='Using reference rules.\n'+result.answer }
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
