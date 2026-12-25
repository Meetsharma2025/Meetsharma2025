import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'

const port = 8412, database = '.ballotroom.sqlite'
export const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex')
const phases = ['commit','reveal','closed']
const validHash = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)

function apply(state, event) {
  const {action, voter, commitment, choice, salt} = event
  if (action === 'create') {
    if (state.phase && state.phase !== 'closed') throw Error('Close the current poll first.')
    if (typeof event.topic !== 'string' || !event.topic.trim() || event.topic.length > 120) throw Error('Enter a poll question.')
    return {topic:event.topic, id:event.id, phase:'commit', votes:new Map()}
  }
  if (!state.phase || state.phase === 'closed') throw Error('Start a poll first.')
  if (action === 'advance') {
    if (!state.votes.size) throw Error('Commit at least one ballot.')
    state.phase = phases[phases.indexOf(state.phase)+1]
    return state
  }
  if (typeof voter !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(voter)) throw Error('Use a lowercase voter alias.')
  const vote = state.votes.get(voter)
  if (action === 'commit' && state.phase === 'commit') {
    if (vote || !validHash(commitment)) throw Error('Duplicate alias or invalid commitment.')
    state.votes.set(voter,{commitment})
  } else if (action === 'reveal' && state.phase === 'reveal') {
    if (!vote || vote.choice || !['yes','no'].includes(choice) || !validHash(salt) ||
        digest([state.id,voter,choice,salt]) !== vote.commitment) throw Error('Invalid or already revealed receipt.')
    vote.choice = choice
  } else throw Error('Action unavailable during this phase.')
  return state
}

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS chain(height INTEGER PRIMARY KEY, body TEXT, hash TEXT)')
  return input => {
    db.exec('BEGIN IMMEDIATE')
    try {
      let state = {}, tip = '0'.repeat(64), height = 0
      for (const row of db.prepare('SELECT * FROM chain ORDER BY height').iterate()) {
        const event = JSON.parse(row.body)
        if (row.height !== ++height || digest([height,tip,event]) !== row.hash) throw Error('Chain verification failed.')
        state = apply(state,event)
        tip = row.hash
      }
      const {action,id,topic,voter,commitment,choice,salt} = input
      if (action !== 'read') {
        if (action !== 'create' && id !== state.id) throw Error('Poll changed. Refresh the page.')
        const event = action === 'create' ? {action,id:randomUUID(),topic} :
          action === 'commit' ? {action,voter,commitment} :
          action === 'reveal' ? {action,voter,choice,salt} : {action}
        state = apply(state,event)
        tip = digest([++height,tip,event])
        db.prepare('INSERT INTO chain VALUES (?,?,?)').run(height,JSON.stringify(event),tip)
      }
      const votes = [...(state.votes?.values() ?? [])]
      const count = choice => votes.filter(v => v.choice === choice).length
      db.exec('COMMIT')
      return {height,tip,topic:state.topic,id:state.id,phase:state.phase,total:votes.length,
        pending:count(undefined),yes:count('yes'),no:count('no')}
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
