// Reproduce the offline evidence sheet without starting a model or reading answer keys.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
process.chdir(import.meta.dirname)
const dirs=process.argv.length===5?process.argv.slice(2):['20261226030214297-audit','20261226025959512-audit','20261226030148838-audit']
const all=[]
for (const dir of dirs){
  assert.match(dir,/^\d+-audit$/)
  const file=name=>read(resolve('../evidence',dir,name),'utf8')
  const run=JSON.parse(file('run.json'))
  assert.ok(run.verified && run.loopback && run.final.status==='stopped' && !run.error)
  const useReplay=run.suite==='fresh'
  const sets=JSON.parse(file(useReplay?'replay.json':'results.json'))
  const orig=JSON.parse(file('results.json'))
  const raw={}
  for(const r of run.responses){
    const txt=file(r.label+'-raw.txt')
    assert.equal(createHash('sha256').update(txt).digest('hex'),r.sha256)
    raw[r.label]={answer:JSON.parse(txt),ms:r.elapsedMs}
  }
  for(const [j,group] of sets.entries()){
    const {id,cases}=group
    all.push({id,cases,dir,model:run.modelId,device:run.ready.device,when:run.start,hash:run.huggingFace.sha256,
      raw:Object.fromEntries(Object.entries(raw).filter(([k])=>k.startsWith(id+'-'))),
      revised:cases.map((c,i)=>JSON.stringify(c.answer)!==JSON.stringify(orig[j].cases[i].answer))})
  }
}
const template=read('sheet.html','utf8')
write('报价复核.html',template.replace('/*DATA*/',()=>JSON.stringify(all).replaceAll('<','\\u003c')))
console.log(all.length,'orders',all.reduce((s,x)=>s+x.cases.length,0),'snapshots')

