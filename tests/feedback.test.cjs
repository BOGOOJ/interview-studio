'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/feedback.js');
const {review} = globalThis.studioFeedback;
const flags = text => review(text).checks.map(c => c.hit);

test('空白与套话不产生事实或分数，团队成绩不归给个人', () => {
  for (const text of [undefined, '  ', '我们做了会员召回，效果很好。', '我做了很多工作。', '我负责整个项目。', 'We did a great job.']) {
    const result = review(text);
    assert.deepEqual(Object.keys(result), ['checks', 'next', 'tip']);
    assert.equal(result.checks.length, 4);
    assert.ok(result.checks.every(c => !c.hit && !c.quote));
  }
  const collective = review('我们把复购率从 12% 提高到 16%。', '个人贡献');
  assert.match(collective.next, /亲手/);
  assert.equal(collective.checks[0].hit, false);
  assert.equal(collective.checks[2].hit, true);
  assert.equal(flags('我的团队开发了新接口。')[0], false);
  assert.equal(flags('我负责的同事设计了新接口。')[0], false);
  assert.equal(flags('我把记录交给同事。')[0], true);
});

test('两次口述可分别复查，命中片段逐字取自本次回答', () => {
  const simple = '我们做了会员召回，效果很好。';
  const detailed = '我按最近下单时间拆分会员名单，为了避免重复触达，先按会员编号去重再发券。7 天复购率从 20% 升至 25%。我抽查了订单记录，不能排除同期促销的影响。';
  const result = review(detailed);
  assert.ok(result.checks.every(c => c.hit && c.quote && detailed.includes(c.quote)));
  assert.match(result.next, /失效/);
  assert.ok(review(simple).checks.every(c => !c.quote));
  const long = '🚩'.repeat(100) + '我独立编写了日志分析工具' + '📦'.repeat(100);
  const excerpt = review(long).checks[0].quote;
  assert.ok(excerpt.includes('我独立编写'));
  assert.ok(long.includes(excerpt) && [...excerpt].length <= 34 && excerpt.isWellFormed());
});

test('时间、版本、样本规模、目标与否定表述不能冒充成果', () => {
  for (const text of ['2025 年 3 月入职。', '我在 2024 年完成了 3 天培训。', '从2023年到2024年', '用了 v2.1.0，2024 年跑了 3 次。', '调研了 25 人。', '目标是提高 25%。', '预计下降 12%。', '业绩没有提升 30%。', 'We did not improve conversion from 2% to 5%.', 'I would reduce latency by 20%.']) {
    assert.equal(flags(text)[2], false, text);
  }
  for (const text of ['我没有设计这套方案。', '我并未参与研发。', 'I did not build the feature.']) assert.equal(flags(text)[0], false, text);
  assert.equal(flags('我没有核对订单。')[3], false);
  assert.equal(flags('从 2020 到 2023 我们一直在研究。')[2], false);
  assert.equal(flags('我按时完成任务。')[1], false);
  assert.equal(flags('不能排除同期促销的影响。')[3], true);
});

test('支持英文、小数、真实交付和没有数字的验收', () => {
  const text = 'I built a report using SQL. Conversion increased from 4.2% to 5.1%. I checked the order logs.';
  assert.deepEqual(flags(text), [true,true,true,true]);
  assert.equal(flags('我整理出问题清单，客户通过了验收。')[2], true);
  assert.equal(flags('We reduced response times by 25%.')[0], false);
  assert.equal(flags('响应时间减少了 120 ms。')[2], true);
});

test('追问按题目优先补缺，不直接复述简历或答案', () => {
  const text = '资料代号 DemoToken';
  const dimensions = ['个人贡献', '方法取舍', '结果证据', '过程还原', '异常处理'];
  const prompts = dimensions.map(dim => review(text, dim));
  assert.equal(new Set(prompts.map(r => r.next)).size, 5);
  for (const {next,tip} of prompts) {
    assert.ok(next.endsWith('？') && tip.endsWith('。'));
    assert.doesNotMatch(next + tip, /DemoToken/);
  }
  assert.ok(review('', '__proto__').next);
});
