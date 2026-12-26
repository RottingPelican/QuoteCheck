// Replay stored responses. No calls to the local model or answer key.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {isDeepStrictEqual as same} from 'node:util'
import {createHash} from 'node:crypto'
import {task,amend} from './audit.mjs'
import {decide} from './ledger.mjs'
const d=resolve(process.argv[2])
const get=f=>readFileSync(d+'/'+f,'utf8')
const run=JSON.parse(get('run.json'))
const raw=async(label,messages,format)=>{
  const body=get(label+'-raw.txt')
  const req=JSON.parse(get(label+'-request.json'))
  const stamp=run.responses.find(r=>r.label===label)
  if(!same(messages,req.messages)||!same(req.response_format,format)||stamp.sha256!==createHash('sha256').update(body).digest('hex'))throw Error('Replay mismatch '+label)
  return body
}
const out=[]
for(const {id,buyer,first,updates} of JSON.parse(get('suite.json'))){
  const cases=[]
  let head
  for(const [i,mails] of [first,...updates.map(m=>[m])].entries()){
    const {messages,format}=task(mails)
    const label=id+'-'+i
    const tags=JSON.parse(await raw(label,messages,format))
    if(!i)head=await amend(first,tags,raw,label)
    cases.push(decide(buyer,first,head,i?mails[0]:null,i?tags:null))
  }
  out.push({id,cases})
}
writeFileSync(d+'/replay.json',JSON.stringify(out,null,2)+'\n')
const old=JSON.parse(get('results.json'))
for(const [j,g] of out.entries())for(const [k,c] of g.cases.entries()){
  if(!same(c.answer,old[j].cases[k].answer))console.log('Answer changed',g.id+'-'+k,c.answer)
}
