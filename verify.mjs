// Offline replay. All derived files go into a new directory.
import {readFileSync as read,writeFileSync as write,mkdirSync,cpSync} from 'node:fs'
import {resolve,basename} from 'node:path'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {decide} from './round4/ledger.mjs'
import {build} from './build.mjs'
process.chdir(import.meta.dirname)
const ids=['20261226030214297-audit','20261226025959512-audit','20261226030148838-audit']
const suites=['original','fresh','reserve']
const folder='runs/verify-'+Date.now()
mkdirSync(folder,{recursive:true})
const get=f=>JSON.parse(read(f,'utf8'))
const sha=f=>createHash('sha256').update(read(f)).digest('hex')
const dirs=[], report=[]
const run=(script,...args)=>{
 const r=spawnSync(process.execPath,[script,...args],{encoding:'utf8',windowsHide:true})
 assert.equal(r.status,0,r.stdout+r.stderr)
}
const cents=value=>{
 assert.match(value,/^\d+\.\d\d$/)
 return Number(value.replace('.',''))
}
function grade(suite,groups){
 const key=get('round4/keys/'+suite+'.json')
 assert.deepEqual(groups.map(x=>x.id),Object.keys(key))
 const missed=[],unsafe=[]
 let count=0
 for(const g of groups){
   const {qty,known,open,base,fees,refs}=key[g.id]
   assert.equal(g.cases.length,fees.length)
   for(const [n,c] of g.cases.entries()){
     const totals=Object.fromEntries(Object.entries(known).map(([f,v])=>[f,cents(v)]))
     totals[open]=fees[n]===null?null:cents(base)+cents(fees[n])
     const order=fees[n]===null||new Set(Object.values(totals)).size<3?[]:Object.keys(totals).sort((a,b)=>totals[a]-totals[b])
     const sources=structuredClone(refs)
     if(n)sources[open].push(open+(refs[open].length+1))
     const target={状态:order.length?'可排名':'暂缓',待确认:fees[n]===null?[open+'木箱费']:[],总额分:totals,排名:order,最低厂:order[0]??null,依据:sources}
     assert.equal(qty,c.n)
     try{ assert.deepStrictEqual(c.answer,target) }
     catch {missed.push(g.id+'-'+n);if(c.answer.排名.length||c.answer.最低厂||c.answer.状态!=='暂缓')unsafe.push(g.id+'-'+n)}
     count++
   }
 }
 return {passed:count-missed.length,total:count,missed,unsafe}
}
for(const [i,id] of ids.entries()){
 const d=folder+'/'+id+'/',suite=suites[i]
 cpSync('evidence/'+id,d,{recursive:true})
 const meta=get(d+'run.json')
 assert.equal(meta.suite,suite)
 assert.ok(meta.verified&&meta.loopback&&meta.final.status==='stopped'&&!meta.error)
 assert.equal(sha(d+'suite.json'),meta.inputSha256)
 assert.equal(sha('round4/inputs/'+suite+'.json'),meta.inputSha256)
 assert.equal(sha('round4/audit.mjs'),meta.codeHashes['round4/audit.mjs'])
 assert.equal(sha(d+'ledger.mjs'),meta.codeHashes['round4/ledger.mjs'])
 for(const r of meta.responses){
   assert.equal(sha(d+r.label+'-raw.txt'),r.sha256)
   assert.equal(r.finish,'stop')
   assert.equal(r.servedBy,meta.modelId)
 }
 run('round4/replay.mjs',d)
 const replay=get(d+'replay.json'),orig=get(d+'results.json')
 if(!i){
   const entry=get(d+'suite.json')[0], controls=[]
   assert.deepEqual(replay,orig)
   for(const [n,mails] of [entry.first,entry.updates].entries()){
     const src=read('input-'+(n+1)+'.md','utf8')
     for(const [name,mail] of mails)assert.ok(src.includes('**'+name+'**　'+mail))
     const record=replay[0].cases[n]
     assert.deepEqual(record,get(d+'D1-'+n+'-result.json'))
     assert.deepEqual(record.answer,get('example-'+(n+1)+'.json'))
     write(d+'original-'+(n+1)+'.json',JSON.stringify(record.answer,null,2)+'\n')
   }
   run('check.cjs',d+'original-1.json',d+'original-2.json')
   const t=get(d+'D1-0-raw.txt'),u=get(d+'D1-1-raw.txt')
   for(const [head,fee] of [[null,u],[t,null],[{...t,'甲2金额1':'商品单价'},u],[t,{'丙2金额1':'商品单价'}]]){
     const result=decide(entry.buyer,entry.first,head,entry.updates[0],fee)
     assert.deepEqual(result.answer.排名,[])
     assert.equal(result.answer.最低厂,null)
     controls.push('held')
   }
   report.push({suite,batches:2,answerMatch:true,controls})
 }else{
   const first=grade(suite,orig), current=grade(suite,replay)
   assert.deepEqual(first.missed,i===1?['B1-3']:[])
   assert.deepEqual(first.unsafe,[])
   assert.deepEqual(current.missed,[])
   assert.deepEqual(replay,get('evidence/'+id+'/replay.json'))
   report.push({suite,first,replay:current})
 }
 dirs.push(resolve(d))
}
const sample='evidence/portable/'
const launch=get(sample+'run.json')
for(const [path,hash] of Object.entries(launch.codeHashes))assert.equal(sha(path),hash)
assert.ok(launch.loopback&&launch.verified&&!launch.error&&launch.final.status==='stopped')
for(const r of launch.responses){
 assert.equal(sha(sample+r.label+'-raw.txt'),r.sha256)
 assert.equal(sha(sample+r.label+'-raw.txt'),sha(dirs[0]+'/'+r.label+'-raw.txt'))
 assert.deepEqual(get(sample+r.label+'-request.json'),get(dirs[0]+'/'+r.label+'-request.json'))
}
assert.deepEqual(get(sample+'results.json'),get(dirs[0]+'/results.json'))
build([sample],folder+'/review.html',false)
assert.equal(sha(folder+'/review.html'),sha(sample+'review.html'))
build(dirs,folder+'/orders.html')
assert.equal(sha(folder+'/orders.html'),sha('orders.html'))
write(folder+'/checks.json',JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report,null,2))
console.log('PASS. Original and reserve match. First B run retains one expected false hold. Rebuilt orders.html matches the distributed file.')
console.log(folder)
