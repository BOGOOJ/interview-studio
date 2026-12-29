'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/index.html','utf8');
assert.ok(html.includes('id="seed" type="application/json">null</script>'),'只允许分发空白版本');
const core = html.split('<script id="engine">')[1].split('const shell=')[0];
new Function(core)();
const {sample,parseResume,labels,validateCourse}=studioProfile;
assert.equal(parseResume(sample).track,'operations');
assert.throws(()=>parseResume(''));
assert.throws(()=>parseResume('邮箱：nobody@example.invalid'));
assert.ok(!JSON.stringify(parseResume('负责处理会员服务，联系方式为 nobody@example.invalid')).includes('example.invalid'));
const data=validateCourse(buildCourse(parseResume(sample)));
assert.ok(data.books[6].lessons[0].parts.some(p=>p.text.includes('5 个百分点')));
assert.ok(studioFiles.markdown(data.books).includes('06.01'));
assert.ok(studioFiles.makeDocx(data.books).size>20000);
for(const t of Object.keys(labels))for(const n of [1,4,24]){
 const profile=parseResume(Array.from({length:n},(_,i)=>'项目 '+i+'，参与跨部门沟通，记录完成率从 40% 到 50% 的变化。').join('\n'),'',t);
 const {books,questions}=validateCourse(buildCourse(profile));
 assert.equal(profile.items.length,n);
 assert.equal(books.length,11);
 assert.equal(books[6].lessons.length,n);
 assert.equal(books[7].lessons.length,questions.length);
 assert.ok(profile.items.every(it=>questions.some(q=>q.itemId===it.id)));
 assert.equal(new Set(questions.filter(q=>q.prompt.startsWith('换题推演')).map(q=>q.dimension)).size,5);
 assert.ok(questions.every(q=>new Set(q.followups).size===5));
}
console.log('通过：5 个岗位方向 × 3 种简历长度，题课对应、两场模拟与文件生成。');
