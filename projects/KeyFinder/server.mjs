import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'

const port = 8811, database = '.keyfinder.sqlite'
const lessons = [
  ['closure','derive closure apply','Start with the chosen attributes. Apply each dependency whose left side is present until no new attribute appears.'],
  ['missing','missing incomplete','A set cannot be a superkey if its closure misses even one relation attribute.'],
  ['key','candidate minimal','A candidate key determines the whole relation and loses that property when any one member is removed.'],
  ['extra','redundant superkey','A nonminimal superkey contains a smaller candidate key.'],
  ['prime','prime','An attribute is prime when it belongs to at least one candidate key.']
]
const subset = (a,b) => [...a].every(c=>b.includes(c))
const canonical = s => [...new Set(s)].sort().join('')

export function solve(schema,dependencies,start) {
  if (![schema,dependencies,start].every(s=>typeof s==='string' && s.length<=500)) throw Error('Check input lengths.')
  const clean = s => s.toUpperCase().replace(/\s/g,'')
  const all = canonical(clean(schema))
  const seed = canonical(clean(start))
  if (!/^[A-Z]{1,10}$/.test(all) || !seed || !subset(seed,all)) throw Error('Use 1–10 letters and a nonempty subset.')
  const rules = dependencies.trim() ? dependencies.split(/[,;\n]+/).filter(x=>x.trim()).map(raw=>{
    const match = clean(raw).match(/^([A-Z]+)(?:->|→)([A-Z]+)$/)
    if (!match || !subset(match[1]+match[2],all)) throw Error('Check dependency '+raw)
    return match.slice(1)
  }) : []
  function closure(value,steps) {
    let changed
    do {
      changed = false
      for (const [left,right] of rules) {
        if (subset(left,value) && !subset(right,value)) {
          value = canonical(value+right)
          steps?.push(left+' → '+right+' gives '+value)
          changed = true
        }
      }
    } while (changed)
    return value
  }
  // Every proper subset has a smaller bit mask than its superset.
  const keys = []
  for (let mask=1;mask<2**all.length;mask++) {
    const set = [...all].filter((_,i)=>mask & (1<<i)).join('')
    if (!keys.some(key=>subset(key,set)) && closure(set)===all) keys.push(set)
  }
  const steps = []
  const reached = closure(seed,steps)
  const kind = reached!==all?'missing':keys.includes(seed)?'key':'extra'
  return {all,seed,reached,steps,keys,prime:canonical(keys.join('')),kind,
    missing:[...all].filter(c=>!reached.includes(c)).join('')}
}

export function openStore(file,model=process.env.KEY_MODEL,request=fetch) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS examples(schemaText TEXT, dependencies TEXT, seed TEXT)')
  return async ({schema,dependencies,start,question=''})=>{
    if (typeof question!=='string' || question.length>250) throw Error('Shorten the question.')
    const facts = solve(schema,dependencies,start)
    db.prepare('INSERT INTO examples VALUES (?,?,?)').run(facts.all,dependencies,facts.seed)
    const history = db.prepare('SELECT schemaText AS schema,dependencies,seed AS start FROM examples ORDER BY rowid DESC LIMIT 5').all()
    const words = new Set(question.toLowerCase().match(/[a-z]+/g))
    const sources = lessons.filter(([key])=>['closure','prime',facts.kind].includes(key))
      .map(([key,tags,text])=>({key,text,score:tags.split(' ').filter(t=>words.has(t)).length}))
      .sort((a,b)=>b.score-a.score)
    const result = {...facts,history,sources,answer:sources.map(s=>'['+s.key+'] '+s.text).join('\n')}
    if (!model || !question.trim()) return result
    try {
      const res = await request('http://127.0.0.1:11434/api/generate',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
        body:JSON.stringify({model,stream:false,system:'Explain the computed facts using only supplied rules. Cite rule keys in brackets. Keep under 100 words.',
          prompt:JSON.stringify({question,dependencies,facts,sources})})
      })
      const {response} = await res.json()
      const refs = [...response.matchAll(/\[([^\]]+)\]/g)]
      if (!res.ok || !refs.length || refs.some(m=>!sources.some(s=>s.key===m[1]))) throw Error()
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
