'use strict';
const { readFileSync } = require('node:fs');
const { isDeepStrictEqual: same } = require('node:util');
const { join } = require('node:path');
const read = file => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const local = name => read(join(__dirname, name));

function standard() {
  const { 台数: n, 甲: a, 乙: b, 丙: c, 第一批待确认: pending } = local('answers.json');
  const totals = {
    甲: a.单价分 * n,
    乙: (b.单价分 + b.每台木箱分) * n,
    丙: c.单价分 * n + c.第二批整单木箱分
  };
  const order = Object.keys(totals).sort((x, y) => totals[x] - totals[y]);
  const refs = { 甲: a.依据, 乙: b.依据, 丙: c.依据 };
  return [
    { 状态: '暂缓', 待确认: pending, 总额分: {...totals, 丙: null}, 排名: [], 最低厂: null,
      依据: {...refs, 丙: c.依据.slice(0, 1)} },
    { 状态: '可排名', 待确认: [], 总额分: totals, 排名: order, 最低厂: order[0], 依据: refs }
  ];
}

// 对象字段顺序不限，数组顺序、字段集合和数值类型必须一致。
function check(results, expected) {
  const errors = [];
  expected.forEach((answer, i) => {
    const got = results[i], label = ['第一批', '第二批'][i];
    if (!got || typeof got !== 'object' || Array.isArray(got)) {
      errors.push(label + '须为 JSON 对象');
      return;
    }
    for (const key of new Set([...Object.keys(answer), ...Object.keys(got)])) {
      if (!Object.hasOwn(answer, key) || !same(got[key], answer[key]))
        errors.push(label + '.' + key + ' 未通过，收到 ' + JSON.stringify(got[key]));
    }
  });
  return errors;
}

function selfTest(expected) {
  const pair = [local('example-1.json'), local('example-2.json')];
  const errors = check(pair, expected);
  if (errors.length) throw Error('正确样例被拒绝 ' + errors.join('，'));
  console.log('正确样例通过（两批）');
  const cases = [
    ['未暂缓', '第一批.状态', ([x]) => x.状态 = '可排名'],
    ['提前宣布最低厂', '第一批.最低厂', ([x]) => x.最低厂 = '乙'],
    ['提前排名', '第一批.排名', ([x]) => x.排名 = ['丙', '乙', '甲']],
    ['丙木箱费当零', '第一批.总额分', ([x]) => x.总额分.丙 = 8520 * 120],
    ['乙漏包装', '第二批.总额分', ([, y]) => y.总额分.乙 = 8360 * 120],
    ['甲沿用旧价', '第二批.总额分', ([, y]) => y.总额分.甲 = 8790 * 120],
    ['丙漏整单包装', '第二批.总额分', ([, y]) => y.总额分.丙 -= 13600],
    ['错一分', '第二批.总额分', ([, y]) => y.总额分.丙++],
    ['金额正确但顺序错误', '第二批.排名', ([, y]) => y.排名 = ['乙', '丙', '甲']],
    ['漏改价依据', '第二批.依据', ([, y]) => y.依据.甲 = ['甲1']]
  ];
  for (const [name, field, change] of cases) {
    const sample = structuredClone(pair);
    change(sample);
    const errors = check(sample, expected);
    if (errors.length !== 1 || !errors[0].startsWith(field + ' ')) throw Error('错例检测失败 ' + name);
    console.log('已拦截', name, field);
  }
  console.log('自编样例自检完成，正确 1 组，拦截错例 ' + cases.length + ' 组。未运行模型。');
}

try {
  const files = process.argv.slice(2);
  const expected = standard();
  if (!files.length) selfTest(expected);
  else if (files.length === 2) {
    const errors = check(files.map(read), expected);
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else console.log('两批结构化结果均符合本题标准答案。');
  } else throw Error('用法 node check.cjs [第一批.json 第二批.json]');
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
