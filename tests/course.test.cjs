'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
require('../src/profile.js');
require('../src/tracks.js');
require('../src/course.js');
const {parseResume, validateCourse, sample} = globalThis.studioProfile;
const generate = input => validateCourse(globalThis.buildCourse(input));
const scenarios = [
  ['tech', '算法工程师', 'RAG', /检索/, /灰度发布/],
  ['operations', '会员运营', '优惠券', /优惠券/, /重复触达/],
  ['product', '产品经理', '验收', /验收/, /部分失败/],
  ['sales', '销售经理', '报价', /报价|价格|贵/, /异议处理/],
  ['general', '应届毕业生', '截止日期', /截止日期/, /活动报名管理/]
];
for (const [track, role, focus, topic, transfer] of scenarios) {
  test(track + ' 目标与关键词优先，问题、实战、教材、模拟面试保持一致', () => {
    const profile = parseResume('参与课程作业，负责核对材料。', role, '', focus);
    assert.equal(profile.track, track);
    const {books, questions} = generate(profile);
    const theory = books[2].lessons[0];
    assert.match(theory.title, topic);
    assert.ok(books[8].lessons[0].title.startsWith(theory.title));
    const source = getTrack(track).lessons.find(l=>l.title===theory.title);
    assert.ok(questions.find(q=>q.lessonId==='02.01').prompt.includes(source.question));
    assert.ok(books[8].lessons[0].parts.some(p=>p.text===source.solution));
    assert.match(JSON.stringify(questions.filter(q=>q.prompt.startsWith('换题推演'))), transfer);
    for(const round of [0,1]){
      const agenda = books[9].lessons[round].parts[1].text.split('\n');
      assert.equal(agenda.length, 5);
      ['个人贡献','过程还原','异常处理','结果证据','方法取舍'].forEach((d,i)=>{
        const q = questions.find(q=> q.dimension===d && (!round || q.prompt.startsWith('换题推演')));
        assert.ok(agenda[i].startsWith(q.id+'  ' + d));
        assert.equal(q.prompt.startsWith('换题推演'), !!round);
      });
    }
  });
}
test('岗位排序不会污染下一份简历，软件岗位不会优先讲分类器', () => {
  const input = parseResume('负责接口开发与重试测试。','后端开发工程师');
  const result = generate(input);
  assert.match(result.books[2].lessons[0].title,/请求超时/);
  generate(parseResume('参与模型分类器评估。','算法工程师','','阈值'));
  assert.deepEqual(generate(input), result);
});
test('原句不升级职责，示范与假设清楚标识，活动数字可复算', () => {
  const profile = parseResume(sample);
  const {books,questions} = generate(profile);
  const p = books[6].lessons[0].parts;
  assert.equal(p[0].text,profile.items[0].text);
  assert.match(p[0].text,/参与/);
  assert.match(JSON.stringify(p),/5 个百分点/);
  assert.match(JSON.stringify(p),/幅度25%/);
  assert.ok(!JSON.stringify(books).includes('。。'));
  assert.equal(questions[0].dimension, '个人贡献');
  assert.match(questions[0].answer,/虚构示范/);
  assert.ok(questions.every(q => !q.answer.includes('我主导')));
  assert.ok(questions.filter(q=>q.prompt.startsWith('换题推演')).every(q=>q.answer.includes('虚构示范')));
});
test('零基准、降低、不带单位、区间和无数字的处理', () => {
  const check = text => generate(parseResume(text)).books[6].lessons[0].parts;
  const zero = check('转化率从 0% 增长到 5%。');
  assert.match(JSON.stringify(zero),/原值为零/);
  assert.doesNotMatch(JSON.stringify(zero),/Infinity|NaN/);
  assert.match(JSON.stringify(check('复购率从 25% 降到 20%。')),/减少 5 个百分点/);
  assert.match(JSON.stringify(check('复购率从 25% 降到 20%。')),/减少幅度20%/);
  for(const line of ['复购率在 20% 至 25% 的范围内。','销售量从 20 到 25。','负责核对课程作业。']){
    assert.ok(!check(line).some(p=>p.label==='按原句试算'));
  }
});
test('多项数字先讲指标变化，不误把观察天数当作结果，也不推断基准', () => {
  const {questions,books} = generate(parseResume('参与 7 天会员回访，复购率从 12% 升至 15%。'));
  const q = questions.find(q=>q.dimension==='结果证据');
  assert.match(q.prompt,/12% → 15%/);
  assert.match(q.answer,/3 个百分点/);
  assert.match(q.answer,/幅度25%/);
  assert.match(q.followups[0],/分母/);
  assert.match(questions[0].prompt,/参与了哪一步/);
  assert.match(books[4].lessons[0].parts.find(p=>p.label==='盘点').text,/12% → 15%/);
  for(const s of ['负责跟踪每周转化率，保持在 12% 至 15%。','参与回访，复购率提升 12%。','记录目标销售额从 25 万元降到 20 元。']){
    const {books} = generate(parseResume(s));
    assert.ok(!books[6].lessons[0].parts.some(p=>p.label==='按原句试算'));
  }
});
test('性能问答统一单位，追问尾延迟、可比条件和超时请求', () => {
  for(const line of ['优化接口，P95 延迟从 0.5 秒降至 200 毫秒。', 'Reduced P95 latency from 0.5s to 200ms.']){
    const {questions, books} = generate(parseResume(line,'后端工程师'));
    const q = questions.find(q=>q.dimension==='结果证据');
    assert.match(q.prompt,/P95.*超时/);
    assert.match(q.answer,/减少 300 毫秒/);
    assert.match(q.answer,/幅度60%/);
    assert.match(q.followups[0],/慢请求/);
    assert.match(JSON.stringify(books[6]),/缓存状态/);
  }
});
test('无量化成果的作品、负责人和未参与的部分各有不同的追问', () => {
  const ask = line=>generate(parseResume(line)).questions;
  const student = ask('负责制作课堂作业，展示校园导览地图。');
  assert.match(student[0].prompt,/作品/);
  assert.match(student.find(q=>q.dimension==='结果证据').answer,/交付物|验收要求|作品/);
  assert.match(ask('牵头部门协作，设计商户回访计划。')[0].prompt,/拍板/);
  const limited = ask('负责核对报名名单，未参与现场签到。')[0];
  assert.match(limited.prompt,/不在你的职责/);
  assert.match(limited.answer,/否定措辞/);
});
test('五类岗位 × 1、4、24 条经历，题课编号、五轮追问和原句一一对应', () => {
  for(const [track] of scenarios)for(const n of [1,4,24]){
    const profile = parseResume(Array.from({length:n},(_,i)=>'任务 '+i+' 参与需求确认并记录改进建议。').join('\n'),'',track);
    const {books,questions} = generate(profile);
    assert.equal(books[6].lessons.length,n);
    assert.equal(books[7].lessons.length,questions.length);
    const ids = new Set(books.flatMap(b=>b.lessons.map(l=>l.id)));
    for(const id of ['01.01','06.01','02.01','02.02','03.01','04.01','05.01','08.01','09.03']) assert.ok(ids.has(id));
    questions.forEach((q,i)=>{
      const l = books[7].lessons[i];
      assert.ok(l.title.startsWith(q.id));
      assert.equal(l.parts.find(p=>p.label==='主问').text,q.prompt);
      assert.ok(l.parts.find(p=>p.label==='连续追问').text.includes(q.followups[4]));
      assert.equal(new Set(q.followups).size,5);
      if(i<n){
        assert.equal(q.itemId,profile.items[i].id);
        assert.equal(books[6].lessons[i].id,q.lessonId);
        assert.equal(books[6].lessons[i].parts[0].text,profile.items[i].text);
      }
    });
  }
});
