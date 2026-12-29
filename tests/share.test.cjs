'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
for(const moduleName of ['profile','tracks','course','scenarios','challenge','feedback'])require('../src/'+moduleName+'.js');
const {parseResume,validateCourse}=studioProfile;
const {links,example,prompt}=studioChallenge;

test('只分享白名单岗位，主动丢弃网址参数和片段',()=>{
  const address=new URL('https://sample.github.io/interview-studio/?name=PRIVATE#anything');
  assert.deepEqual(links(address,'tech'),{
    github:'https://github.com/sample/interview-studio',
    challenge:'https://sample.github.io/interview-studio/#demo=tech'
  });
  assert.equal(links(address,'PRIVATE').challenge,'https://sample.github.io/interview-studio/#demo=operations');
  for(const input of ['file:///Users/PRIVATE/Desktop/test.html','http://localhost:3000/interview-studio/',
    'https://sample.github.io/interview-studio/PRIVATE','https://sample.github.io.example.org/interview-studio/']){
    assert.equal(links(new URL(input),'tech'),null);
  }
});

test('首问、反馈、题卡、教材与模拟考场使用相同的虚构案例',()=>{
  for(const s of studioScenarios){
    const profile={...parseResume(s.resume,s.role,s.track),demo:true};
    const {questions,books}=validateCourse(buildCourse(profile));
    const title=prompt(s.track);
    assert.equal(title.split('，').length,2);
    assert.equal(questions[0].prompt,title);
    assert.equal(example(s.track).strong,s.strong);
    assert.ok(questions[0].answer.includes(s.strong));
    assert.ok(JSON.stringify(books[7].lessons[0]).includes(title));
    assert.ok(JSON.stringify(books[9]).includes(title));
    assert.ok(studioFeedback.review(s.strong,'个人贡献').checks.every(c=>c.hit));
  }
});

test('相同经历在个人模式下不会冒充试练答案',()=>{
  for(const s of studioScenarios){
    const {questions}=buildCourse(parseResume(s.resume,s.role,s.track));
    assert.notEqual(questions[0].prompt,prompt(s.track));
    assert.ok(!questions[0].answer.includes(s.strong));
  }
});

test('发布文件没有预填状态、远程脚本、跟踪链接或仓库账号',()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  assert.match(html,/<script id="seed" type="application\/json">null<\/script>/);
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/<script[^>]*\bsrc=|<iframe|localStorage|sessionStorage|sendBeacon|XMLHttpRequest|\bfetch\s*\(/i);
  assert.doesNotMatch(html,/https:\/\/[\w-]+\.github\.io|https:\/\/github\.com\/[\w-]+\/interview-studio|<!-- online -->/i);
});
