import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'

const port = 8911, database = '.thresholdlab.sqlite'
const rules = [
  ['precision','precision false positive alert','Precision is TP divided by TP + FP. It is undefined without positive predictions.'],
  ['recall','recall missed sensitivity false negative','Recall is TP divided by TP + FN. It is undefined without actual positives.'],
  ['f1','f1 balance score','F1 is 2TP divided by 2TP + FP + FN. It ignores true negatives.'],
  ['cutoff','threshold cutoff change lower higher','A score at or above the threshold counts as positive. Lowering it cannot reduce recall when recall is defined.'],
  ['selection','best validation overfit','Choose a threshold on validation data. Report final performance on separate held-out examples.']
]
const ratio = (a,b) => b ? a/b : null

export function evaluate(rows,threshold) {
  let tp=0,fp=0,tn=0,fn=0
  for (const [label,score] of rows) {
    if (score>=threshold) label ? tp++ : fp++
    else label ? fn++ : tn++
  }
  return {threshold,tp,fp,tn,fn,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),f1:ratio(2*tp,2*tp+fp+fn)}
}

export function openStore(file,model=process.env.METRIC_MODEL,request=fetch) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS runs(cutoff REAL, samples INTEGER, f1 REAL)')
  return async ({csv,threshold,question=''})=>{
    if (typeof csv!=='string' || !csv.trim() || csv.length>12000 ||
        !Number.isFinite(threshold) || threshold<0 || threshold>1 ||
        typeof question!=='string' || question.length>300) throw Error('Check data, cutoff and question.')
    const rows = csv.trim().split(/\r?\n/).map((line,i)=>{
      const cells = line.split(',').map(x=>x.trim())
      if (cells.length!==2 || !/^[01]$/.test(cells[0]) || !/^(?:0?\.\d+|0|1(?:\.0+)?)$/.test(cells[1]))
        throw Error('Expected label,score on row '+(i+1))
      return cells.map(Number)
    })
    const current = evaluate(rows,threshold)
    const sweep = Array.from({length:21},(_,i)=>evaluate(rows,i/20))
    const best = sweep.filter(r=>r.f1!==null).sort((a,b)=>b.f1-a.f1 || b.threshold-a.threshold)[0] ?? null
    db.prepare('INSERT INTO runs VALUES (?,?,?)').run(threshold,rows.length,current.f1)
    const history = db.prepare('SELECT * FROM runs ORDER BY rowid DESC LIMIT 4').all()
    const terms = new Set(question.toLowerCase().match(/[a-z0-9]+/g))
    const sources = rules.map(([key,tags,text])=>({key,text,
      score:tags.split(' ').filter(t=>terms.has(t)).length*3+Number(current[key]===null)+Number(key==='cutoff')
    })).sort((a,b)=>b.score-a.score).slice(0,3)
    const result = {current,sweep,best,history,sources,answer:sources.map(s=>'['+s.key+'] '+s.text).join('\n')}
    if (!model || !question.trim()) return result
    try {
      const res = await request('http://127.0.0.1:11434/api/generate',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
        body:JSON.stringify({model,stream:false,system:'Explain only the supplied metrics and retrieved rules in under 90 words. Null means undefined. Cite rule keys in brackets. The best threshold is restricted to a grid.',
          prompt:JSON.stringify({question,current,best,sources})})
      })
      const {response} = await res.json()
      const refs = [...response.matchAll(/\[([^\]]+)\]/g)]
      if (!res.ok || !refs.length || refs.some(m=>!sources.some(s=>s.key===m[1]))) throw Error()
      result.answer=response
    } catch { result.answer='Using metric definitions.\n'+result.answer }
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
