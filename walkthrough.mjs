import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
process.chdir(import.meta.dirname)
const load=p=>JSON.parse(read(p,'utf8')), src='evidence/portable/'
const b='evidence/20261226025959512-audit/'
const original=load(src+'suite.json')[0], cases=load(src+'results.json')[0].cases
const run=load(src+'run.json'),raw=[0,1].map(i=>read(src+'D1-'+i+'-raw.txt','utf8'))
const fact={original,cases,raw,run,log:read(src+'runtime.log','utf8'),
 before:load(b+'B1-3-result.json'),after:load(b+'replay.json')[0].cases[3],tags:load(b+'B1-3-raw.txt'),
 b:load(b+'first-score.json'),c:load('evidence/20261226030148838-audit/first-score.json'),
 verification:load('evidence/checks.json')[0], controls:load('evidence/checks.json')[0].controls,root:b}
assert.equal(fact.before.answer.状态,'暂缓')
assert.equal(fact.after.answer.状态,'可排名')
assert.equal(cases[1].answer.最低厂,'乙')
assert.equal(cases[0].answer.最低厂,null)
write('index.html',read('round4/walkthrough.html','utf8').replace('/*SNAPSHOT*/',()=>JSON.stringify(fact).replaceAll('<','\\u003c')))

