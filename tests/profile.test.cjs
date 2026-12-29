'use strict';
// All names, organisations, numbers and records in this suite are fictitious.
const assert = require('node:assert/strict');
const test = require('node:test');
require('../src/tracks.js');
require('../src/course.js');
require('../src/profile.js');
const { clean, maskOrganizations, parseResume, sample, validateCourse } = globalThis.studioProfile;

test('虚构示例保留数字与完整经历，生成的课程继续通过检查', () => {
  const p = parseResume(sample);
  assert.equal(p.role, '会员运营');
  assert.equal(p.track, 'operations');
  assert.equal(p.items.length, 4);
  assert.deepEqual(p.items[0].metrics, ['20%', '25%']);
  assert.match(p.items[0].text, /^参与会员召回活动/);
  const course = validateCourse(buildCourse(p));
  assert.ok(course.books[6].lessons[0].parts.some(part => part.text.includes('5 个百分点')));
});

test('单段中文简历保留多条行动，去除姓名、联络方式、证件与地址', () => {
  const p = parseResume('姓名：样本甲 手机：１３８ ００００ ００００ 邮箱：sample@example.invalid '+
    '身份证：000000 20000101 000X 住址：示例市测试区虚构路8号 目标岗位：后端开发工程师 '+
    '负责优化接口耗时，从 32.5 ms 降到 20 ms。实现批量请求重试。');
  assert.equal(p.track, 'tech');
  assert.equal(p.role, '后端开发工程师');
  assert.equal(p.items.length, 2);
  assert.deepEqual(p.items[0].metrics, ['32.5 ms', '20 ms']);
  assert.doesNotMatch(JSON.stringify(buildCourse(p)), /样本甲|示例市|虚构路|20000101|1380000|sample@example/);
});

test('英文简历的联系栏、毕业院校与公司脱敏，小数不拆开', () => {
  const p = parseResume('Name: Example Applicant. Phone: +1 (202) 555-0100. Address: 123 Fictional Road, Mock City. '+
    'Desired role: Product Manager. Built a prototype at Placeholder Labs. Improved conversion from 4.5% to 6%. '+
    'Led a workshop at Placeholder University.');
  assert.equal(p.track, 'product');
  assert.equal(p.role, 'Product Manager');
  assert.equal(p.items.length, 3);
  assert.deepEqual(p.items[0].metrics, ['4.5%', '6%']);
  assert.doesNotMatch(JSON.stringify(p), /Applicant|555|Fictional|Mock City|Placeholder/);
});

test('联络信息清洗也适用于用户填写的目标岗位和重点词', () => {
  const p = parseResume('负责组织课堂活动与答疑，联系方式为 sample@example.invalid。','产品经理 138-0000-0000','','答疑 abc@example.invalid');
  assert.equal(p.role, '产品经理');
  assert.equal(p.focus, '答疑');
  assert.doesNotMatch(JSON.stringify(p),/138|@|invalid/);
  for (const id of ['00000020000101000X','000000 20000101 000X','139-0000-0000','010-00000000','+1 (202) 555-0100','demo@demo.invalid','微信: mock_contact','https://example.invalid/mock']) {
    assert.doesNotMatch(clean(id), /[0-9]|@|mock|invalid/);
  }
});

test('默认隐藏可识别的机构名，用户可关闭机构脱敏，联系方式始终隐藏', () => {
  const line = '在虚构示例科技有限公司负责算法评测。毕业于样本大学，参与校内实训。';
  assert.doesNotMatch(maskOrganizations(line), /虚构示例|样本大学/);
  assert.doesNotMatch(JSON.stringify(parseResume(line)), /虚构示例|样本大学/);
  const p = parseResume(line+'\n电话：13800000000','','','',{maskOrganizations:false});
  assert.match(JSON.stringify(p), /虚构示例科技有限公司/);
  assert.doesNotMatch(JSON.stringify(p), /1380000/);
  assert.equal(maskOrganizations('参与大学生社团活动。'),'参与大学生社团活动。');
});

test('指定方向高于目标岗位，目标岗位高于经历中的偶然关键词', () => {
  for (const [role,track] of [
    ['AI 产品经理','product'],['增长运营','operations'],['Business Development','sales'],
    ['Machine Learning Engineer','tech'],['Customer Success Manager','sales'],['产品运营经理','operations']
  ]) {
    const p=parseResume('参与客户增长调研。使用 Python 自动整理数据。',role);
    assert.equal(p.track,track,role);
    assert.equal(parseResume(sample,role,'general').track,'general');
  }
  assert.equal(parseResume('负责处理客户支持的工单并整理同类需求。','','__proto__').track, 'general');
});

test('用户自选关键词提高优先级，重复条目去重，多余经历计数', () => {
  const rows = Array.from({length:30},(_,i)=>'负责小组第'+i+'期活动安排。');
  const p = parseResume([...rows,rows[0],'协助完成评委答辩。'].join('\n'),'','','答辩');
  assert.equal(p.items.length,24);
  assert.equal(p.omitted,7);
  assert.equal(p.items[0].id,'E01');
  assert.equal(p.items.at(-1).id,'E24');
  assert.match(p.items[0].text,/答辩/);
});

test('仅有隐私信息、空白、乱码和极端长段落不给出伪造训练内容', () => {
  for (const text of ['', '�'.repeat(500), '邮箱：demo@example.invalid', 'Sample Applicant | +1-202-555-0100',
    '姓名：示例甲\n性别：男\n生日：2000-01-01\n地址：虚构市测试区样板街1号\n电话：13800000000',
    '简历'.repeat(500), 'x'.repeat(60001)]) assert.throws(()=>parseResume(text));
});
