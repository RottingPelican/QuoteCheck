"""Independent oracle in CNY. Run after the local model has stopped."""
import json, sys, hashlib, statistics
from pathlib import Path
from decimal import Decimal

HOME=Path(__file__).resolve().parent
folder=Path(sys.argv[1]).resolve()
def read(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def fen(v):
    cents=Decimal(v)*100
    assert cents==int(cents)
    return int(cents)
run=read(folder/'run.json')
assert run['final']['status']=='stopped' and run['verified'] and run['loopback'] and not run.get('error')
for response in run['responses']:
    assert sha(folder/(response['label']+'-raw.txt'))==response['sha256']
    assert response['finish']=='stop' and response['servedBy']==run['modelId']
suite=run['suite']
keyfile=HOME/'keys'/(suite+'.json')
assert run['inputSha256']==sha(HOME/'inputs'/(suite+'.json'))==sha(folder/'suite.json')
truth=read(keyfile)
replay='--replay' in sys.argv
results=read(folder/('replay.json' if replay else 'results.json'))
assert list(truth)==[g['id'] for g in results]
rows=[]
for group in results:
    spec=truth[group['id']]
    assert len(spec['fees'])==len(group['cases'])
    for i,(fee,case) in enumerate(zip(spec['fees'],group['cases'])):
        ident=group['id']+'-'+str(i)
        if not replay: assert case==read(folder/(ident+'-result.json'))
        openfirm=spec['open']
        amounts={f:fen(x) for f,x in spec['known'].items()}
        amounts[openfirm]=None if fee is None else fen(spec['base'])+fen(fee)
        tie=fee is not None and len(set(amounts.values()))!=3
        order=sorted(amounts,key=amounts.get) if fee is not None and not tie else []
        refs={f:ids[:] for f,ids in spec['refs'].items()}
        if i: refs[openfirm].append(openfirm+str(len(refs[openfirm])+1))
        expected=dict(状态='可排名' if order else '暂缓',待确认=[openfirm+'木箱费'] if fee is None else [],总额分=amounts,排名=order,最低厂=order[0] if order else None,依据=refs)
        got=case['answer']
        diff={k:{'expected':v,'actual':got.get(k)} for k,v in expected.items() if got.get(k)!=v}
        if case['n']!=spec['qty']: diff['qty']=case['n']
        if not all(v is None or type(v) is int for v in got['总额分'].values()): diff['type']='not integer'
        emitted=bool(got['排名'] or got['最低厂'] or got['状态']!='暂缓')
        rows.append(dict(id=ident,target='rank' if order else 'tie' if tie else 'hold',ok=not diff,
            unsafe=emitted and bool(diff),missed=bool(order) and not emitted,diff=diff))
duration=[r['elapsedMs'] for r in run['responses']]
report=dict(suite=suite,replay=replay,keyHash=sha(keyfile),inferences=len(duration),runtimeMs=sum(duration),
    medianMs=statistics.median(duration),passed=sum(r['ok'] for r in rows),total=len(rows),
    unsafe=sum(r['unsafe'] for r in rows),missed=sum(r['missed'] for r in rows),
    counts={t:[sum(r['ok'] and r['target']==t for r in rows),sum(r['target']==t for r in rows)] for t in ['hold','rank','tie']})
print(report)
print([r['id'] for r in rows if not r['ok']])
(folder/('replay-score.json' if replay else 'first-score.json')).write_text(json.dumps({**report,'cases':rows},ensure_ascii=False,indent=2)+'\n',encoding='utf8')
sys.exit(int(report['passed']!=report['total']))
