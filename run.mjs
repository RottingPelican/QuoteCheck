// Windows x64 • Node 24.11 or later • no npm install
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from './build.mjs'
const assets=resolve(process.env.QUOTECHECK_ASSETS || resolve(import.meta.dirname,'runtime'))
process.chdir(import.meta.dirname)
const suite = process.argv[2] || 'original'
if(!/^[a-z0-9-]+$/.test(suite) || !existsSync('round4/inputs/'+suite+'.json'))throw Error('Choose original, fresh, reserve or a local suite in round4/inputs.')
if(!existsSync(resolve(assets,'win.zip')))throw Error('Missing assets. Review the sizes in README.md before using setup.ps1.')
const asset = name=>resolve(assets,name)
const use = name=>import(pathToFileURL(asset('harness/packages/core/src/model/'+name+'.js')).href)
const mode='audit'
const abort=new AbortController()
const station=()=>abort.signal.throwIfAborted()
process.on('SIGINT',()=>abort.abort(Error('Stopped by operator')))
process.on('SIGTERM',()=>abort.abort(Error('Stopped by operator')))
const cpu=process.argv.includes('--cpu')
process.argv[3]=suite
for (const key of Object.keys(process.env)) {
  if (/proxy|api[_-]?key|^HF_|TOKEN|SECRET|PASSWORD/i.test(key)) delete process.env[key]
}
const temp = resolve('runs/tmp')
mkdirSync(temp,{recursive:true})
process.env.TEMP = process.env.TMP = process.env.TMPDIR = temp
const text = f => read(f, 'utf8').replace(/^\uFEFF/, '')
const json = f => JSON.parse(text(f))
const sha = data => createHash('sha256').update(data).digest('hex')
const stamp = () => new Date().toISOString()
const out = resolve('runs',stamp().replace(/\D/g,'')+'-'+suite)
mkdirSync(out)
const save = (name,obj) => write(out+'/'+name, typeof obj === 'string' ? obj : JSON.stringify(obj,null,2)+'\n')
console.log('Output runs/'+out.split(/[\\/]/).at(-1))
if(sha(read(asset('harness.zip')))!=='ddd67f3efaed03ce55b81c9d9ebc81d057d1dfcc5baeb823dd86996bed6413fc')throw Error('Harness archive hash mismatch')
const {LlamaRuntime}=await use('llama-runtime')
const {createEdgeModelGateway}=await use('edge-model-gateway')
const {verifyModelFile}=await use('model-files')
const {localModelSettings}=await use('local-model')
const base = asset('harness/resources/local-model')+'/'
const pin = json(base+'runtime.json'), model = json(base+'catalog.json').models.find(m => m.id === 'spark-x2.6-1.7b')
const definition = model.files.find(f => f.role === 'model'), filename = asset(definition.name)
const settings = localModelSettings({device:cpu?'none':'Vulkan0', gpuLayers:cpu?0:99, threads:3, contextWindow:4096,
  outputTokenLimit:768, idleSeconds:120, generationAcceleration:false, kvCache:'f16'})
const rt = new LlamaRuntime({directory:asset('win'), root:out, pin})
const sampling = { temperature:0 }
const info = {mode, start:stamp(), node:process.version, modelId:model.id, huggingFace:json('evidence/model.json'),
  harnessCommit:'241b2d51e9c5c8c6a12287e90ab6e1eddf0f18a6', runtimeCommit:pin.targets['win32-x64'].commit, settings, sampling,
  codeHashes:Object.fromEntries(['run.mjs','build.mjs'].map(f=>[f,sha(read(f))])),
  components:['verifyModelFile','LlamaRuntime','createEdgeModelGateway'], guardEvents:[], responses:[]}
let edge, server
async function ask(label, messages, format={type:'json_object'}) {
  station()
  const payload = {model:model.id, messages, max_tokens:768, stream:true, stream_options:{include_usage:true},
    seed:42, reasoning_effort:'none', chat_template_kwargs:{enable_thinking:false}, response_format:format}
  save(label+'-request.json',payload)
  const start = Date.now()
  const resp = await fetch(edge.profile.baseUrl+'/chat/completions',{method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+edge.providerKey},body:JSON.stringify(payload),
    signal:AbortSignal.any([abort.signal, AbortSignal.timeout(150000)])})
  if (!resp.ok) throw Error('HTTP '+resp.status+' '+(await resp.text()).slice(0,500))
  const raw = await resp.text()
  let content='', finish, usage, timings, servedBy
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith('data:') || line.slice(5).trim()==='[DONE]') continue
    const event=JSON.parse(line.slice(5)), choice=event.choices?.[0]
    if (event.error) throw Error(event.error.message)
    servedBy ??= event.model
    content += choice?.delta?.content ?? ''
    finish = choice?.finish_reason || finish
    usage = event.usage ?? usage
    timings = event.timings ?? timings
  }
  save(label+'-raw.txt', content)
  const meta={label, servedBy, finish, usage, timings, elapsedMs:Date.now()-start, end:stamp(), sha256:sha(content)}
  info.responses.push(meta)
  save('run.json',info)
  console.log(label,finish,usage,meta.elapsedMs+' ms')
  return content
}
try {
  if (sha(read(asset('win.zip'))) !== pin.targets['win32-x64'].sha256) throw Error('运行库摘要不一致')
  if (definition.sha256 !== info.huggingFace.sha256) throw Error('模型清单与下载记录不一致')
  await verifyModelFile(filename,definition,abort.signal)
  info.verified = true
  info.devices = await rt.devices()
  station()
  const start = Date.now()
  server = await rt.start({model,filename,settings,cacheRamMiB:0,
    signal:AbortSignal.any([abort.signal,AbortSignal.timeout(120000)])})
  info.bootMs = Date.now()-start
  info.ready = rt.snapshot()
  edge = await createEdgeModelGateway({profile:{baseUrl:server.baseURL},key:server.token,sampling,
    onRunaway:({kind,field})=>info.guardEvents.push({kind,field}),signal:abort.signal})
  for (const url of [server.baseURL,edge.profile.baseUrl]) if (new URL(url).hostname !== '127.0.0.1') throw Error('必须使用回环接口')
  info.loopback=true
  console.log('SparkACEHarness ready',info.ready.device,info.bootMs+' ms')
  const {audit}=await import('./round4/audit.mjs')
  await audit({ask,save,info,sha,station})
} catch(e) {
  info.error=String(e.message).slice(0,400)
  console.error(info.error)
  process.exitCode=2
} finally {
  if (edge) await edge.close()
  await rt.stop()
  if (server) save('runtime.log',server.logs.split('\n').filter(l=>/offloaded|Vulkan|eval time|tokens per second|POST \/v1|n_ctx|model size|model type|llama_model_loader|model loaded/i.test(l) && !/key|tokenizer|Bearer|user|template/i.test(l)).join('\n').replaceAll(process.cwd(),'[project]').replaceAll(assets,'[assets]'))
  info.final = rt.snapshot()
  info.end = stamp()
  save('run.json',info)
}

if(!info.error){
  build([out],out+'/review.html',false)
  console.log('Saved review.html and trace. Local model server stopped.')
}
