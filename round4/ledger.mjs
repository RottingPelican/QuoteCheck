import {spans,labels} from './audit.mjs'
const check=(ok,why)=>{if(!ok) throw Error(why)}
const chars='甲乙丙丁戊己庚辛壬癸'
function amount(s) {
  check(/^\d{1,8}(?:\.\d{1,2})?$/.test(s),'金额格式或范围不支持')
  const [yuan,fen='']=s.split('.')
  const v=Number(yuan)*100+Number(fen.padEnd(2,'0'))
  check(v>0,'非正数须核实')
  return v
}
function parse([id,text],tags){
  check(new RegExp('^['+chars+'][1-9][0-9]*$').test(id),'邮件编号有误')
  const money=spans(text).map(({offset,value},k)=>{
    const role=tags?.[id+'金额'+(k+1)]
    check(labels.includes(role)&&role!==labels.at(-1),'模型未识别金额用途')
    return {offset,value,role,fen:amount(value)}
  })
  check(money.length===(text.match(/元/g)||[]).length && money.length>0 && money.length<=2,'金额缺失、多义或需人工解析')
  check(new Set(money.map(a=>a.role)).size===money.length,'同封金额标注重复')
  return {id,text,money}
}
function scope(text,n){
  check(!/未含税|不含税|不含增值税|税费另计|另算税|未计税|需加税|不包括税|税金另|税前|未税|另税|税另|加税|税费另|另加税|税点|税后再/.test(text),'税费口径不一致')
  check(!/美金|美元|欧元|港元|日元|英镑|外币|USD|EUR|HKD|JPY|[$€£]|[０-９]|[①-⑳]|[²³]|[+\-−]\s*\d|[0-9][,，]\d{3}/i.test(text),'币种或数字格式需核实')
  check(!/暂|估|预计|约|参考|待定|待确认|未定|未确认|还没|尚未|可能|浮动|大概|左右|预算|另议|仅供|拟定|再议|等通知|需确认|不确定|未敲定|暂按|尚需|若|如果|尚待|待批|待核|待复|待审|算错|更正前|草稿|有变|届时|变动|看情况|为准|询问|问号|[?？]|没有确认|需审批|待通知|未经|另外收费|视.*而定|待定稿|另行确认|至少|起步|上限|下限|封顶|多退少补|起订|不保证|无效|或|区间|[~～]|暂缓/.test(text),'金额仍有条件或未确认')
  check(!/运费|托盘|打托|附加费|手续费|装车费|服务费|保险|报关|检验费|另付其他|交期变|延期|工作日|更换型号/.test(text),'费用或交付口径有变化')
  for(const q of text.matchAll(/(\d+)\s*台/g))check(Number(q[1])===n,'数量与询价不一致')
}
function charge(m,n,update){
  const {text,money}=m
  const a=money.at(-1)
  check(/木箱|包装|箱费/.test(text),'未找到包装依据')
  if(update) {
    // Strip only a complete trailing clause that excludes OTHER charges.
    // “木箱费不收” and “不收…除外” remain conflicts.
    const terms=text.replace(/[，,。；;]\s*(?:除此(?:之外)?|此外|其余)(?:不收费|不再收费|不另收费|不收其他费用)[。.]?\s*$/,'')
    check(money.length===1 && /含税/.test(text),'补函缺少明确含税金额')
    check(!/扣减|抵扣|总货款|退税|加价|另结|另行|单价含|不含木箱|纸箱|商品|货款|货物|产品|机器|设备|单价改|已含木箱|含包装|折扣|折让|优惠|运保|补差|已包含|已含在|含在|箱费另计|报价无效/.test(text),'补函涉及其他款项或口径冲突')
    check(/木箱费|包装费|木箱价|木箱收费|箱费|木箱费用|木箱成本|木箱款|木箱包装|木箱另收/.test(text),'缺少明确包装收费项目')
    check(!/作废|不收|不另收|免费|先按|未批|待|可能|仍需|有待|未确定|请勿|不得|不要|不算|仅作|视情况|需另|需再|另行|以后|变更|预收|多退少补|另加|取消|退回|免收|包含在|不再|另算|不确定|不确认|不能确认|无法确认|并非|不一定|不代表|下单后|以.*为准|确认后|再确认|仅限/.test(terms),'补函存在条件或冲突')
  }
  const area=money.length===1?text:text.slice(money[0].offset+money[0].value.length).replace(/^\s*元\s*(?:\/\s*台)?/,'')
  const each=/每\s*台|单台|逐台|按台|一台|元\s*\/\s*台/.test(area)
  const lot=/整单|整批|全单|全批|一单|合计|共计|总计|总额|一次性|只收一次|总共|一共|一票|总价/.test(area)
  check(each!==lot,'按台或整单的口径不明确')
  check(a.role==='包装费','模型未将该款识别为包装费')
  return {feeFen:a.fen*(each?n:1),basis:each?'按台':'整单',feeSource:m.id}
}
function apply(row,m,n){
  const {id,text,money}=m
  const [a,b]=money
  if(!row.unitFen){
    check(a.role==='商品单价' && /单价|每台|元\s*\/\s*台|每件|台价/.test(text),'首报单价无可靠依据')
    const included=/(?:已含|含|含了|包含|包)(?:出口)?木箱|木箱(?:费)?(?:已含|包含在内|含在|免费)|含包装|包装已含/.test(text)&&!/不含|未含|不包|另收|另加|另计/.test(text)
    const deferred=/(?:木箱|包装|箱费)/.test(text)&&/另计|另收|另加|另报|单算|另算|待定|后补|待核|再报|后报|另行|未定|再回/.test(text)
    if (b) {
      scope(text,n)
      check(!included,'包装费重复')
      Object.assign(row,charge(m,n,false))
    } else if(included) {
      scope(text,n)
      Object.assign(row,{basis:'已含',feeFen:0,feeSource:id})
    } else {
      check(deferred,'缺少包装说明')
      const before=text.split(/木箱|包装|箱费/)[0]
      scope(before,n)
      check(!/不含税|未含税|美元|税前|运费|托盘|附加费|另有|手续费|另付|服务费|工作日|税另/.test(text.slice(before.length)),'首报有其他未核清条件')
      row.basis='待确认'
    }
    row.unitFen=a.fen
    row.unitSource=id
  } else if(a.role==='旧价' && b?.role==='商品单价'){
    scope(text,n)
    check(row.unitFen===a.fen && /作废|取消|不再有效/.test(text) && /改|调整|现价|新价/.test(text) && /不变|照旧|沿用/.test(text),'改价需明确作废旧价和保留其他条件')
    row.oldFen=a.fen
    row.unitFen=b.fen
    row.unitSource=id
  } else {
    check(row.basis==='待确认' && !b,'补函与前信的包装范围不一致')
    scope(text,n)
    for(const ref of text.matchAll(/([甲乙丙丁戊己庚辛壬癸]\d+)/g))check(row.refs.slice(0,-1).includes(ref[1]),'引用了其他厂或未知来信')
    Object.assign(row,charge(m,n,true))
  }
  row.goodsFen=row.unitFen*n
  row.totalFen=row.basis==='待确认'?null:row.goodsFen+row.feeFen
  check(Number.isSafeInteger(row.goodsFen)&&(row.totalFen===null||Number.isSafeInteger(row.totalFen)),'合计异常')
}
export function decide(buyer,first,tags,follow=null,extra=null){
  const quantities=[...buyer.matchAll(/(\d+)\s*台/g)]
  const n=Number(quantities[0]?.[1])
  const vendors={},notes=[],traces=[]
  const invalid=quantities.length!==1||!Number.isSafeInteger(n)||n<=0||n>100000||!/人民币/.test(buyer)||!/含税/.test(buyer)||!/木箱/.test(buyer)
  if(invalid)notes.push('询价数量或基础口径不完整')
  for(const [msg,tag] of [...first.map(m=>[m,tags]),...(follow?[[follow,extra]]:[])]){
    const [id,text]=msg, f=id[0]
    const row=vendors[f]??={refs:[],totalFen:null}
    const trace={id,text}
    traces.push(trace)
    const duplicate=row.refs.includes(id)
    row.refs.push(id)
    if(invalid||row.error)continue
    try {
      check(!duplicate,'重复邮件')
      check(id===f+row.refs.length,'缺少前序来信或顺序不明')
      if(/美元|港元|日元|欧元|USD|EUR|HKD|JPY/i.test(text))throw Error('币种不一致')
      const m=parse(msg,tag)
      trace.money=m.money
      apply(row,m,n)
    }catch(e){
      row.totalFen=null
      row.error=trace.error=e.message
      notes.push(id+' · '+e.message)
    }
  }
  const firms=Object.keys(vendors)
  if(firms.length!==3)notes.push('厂商数量异常')
  const totals={},refs={},pending=[]
  for(const [f,r] of Object.entries(vendors)){
    totals[f]=r.totalFen
    refs[f]=r.refs
    if(r.totalFen===null)pending.push(f+(r.error&&!r.unitFen?'报价':'木箱费'))
  }
  let order=notes.length||pending.length?[]:firms.toSorted((x,y)=>totals[x]-totals[y])
  if(order.length&&new Set(Object.values(totals)).size<order.length){notes.push('总额并列，须人工核对');order=[]}
  const answer={状态:order.length?'可排名':'暂缓',待确认:pending,总额分:totals,排名:order,最低厂:order[0]??null,依据:refs}
  return {buyer,n,vendors,notes,answer,traces}
}
