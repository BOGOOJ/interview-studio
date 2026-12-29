'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
for (const source of ['profile', 'tracks', 'course', 'scenarios']) require('../src/' + source + '.js');
const {studioScenarios: stories, buildCourse, studioProfile} = globalThis;
const {parseResume, validateCourse, labels, clean, maskOrganizations} = studioProfile;

test('试练覆盖五种课程，默认先看会员运营的百分比与百分点', () => {
  assert.deepEqual(stories.map(s => s.track).sort(), Object.keys(labels).sort());
  assert.equal(new Set(stories.map(s => s.label)).size, stories.length);
  const {resume, role, track} = stories[0];
  assert.equal(track, 'operations');
  const lesson = buildCourse(parseResume(resume, role, track)).books[6].lessons[0];
  const calculation = lesson.parts.find(p => p.label === '按原句试算');
  assert.match(calculation.text, /3 个百分点/);
  assert.match(calculation.text, /25%/);
  assert.match(stories[0].strong, /3 个百分点/);
  assert.match(stories[0].strong, /没有对照组/);
});

for (const s of stories) {
  test(s.label + '试练保留原句，首题对应首页经历，改写仅用于示范', () => {
    const profile = parseResume(s.resume, s.role, s.track);
    assert.deepEqual(parseResume(s.resume, s.role), profile);
    const lines = s.resume.split('\n');
    assert.deepEqual(profile.items.map(item => item.text).sort(), lines.slice().sort());
    assert.equal(profile.items[0].text, lines[0]);
    const course = validateCourse(buildCourse(profile));
    const q = course.questions[0];
    assert.equal(q.dimension, '个人贡献');
    assert.equal(q.itemId, profile.items[0].id);
    assert.ok(q.prompt.includes(s.headline));
    assert.equal(new Set(q.followups).size, 5);
    assert.ok(s.weak.length < 40 && s.strong.length >= 80 && s.strong.length <= 115);
    assert.ok(!JSON.stringify(course).includes(s.strong));
    for (const text of Object.values(s)) assert.equal(maskOrganizations(clean(text)), text);
  });
}
