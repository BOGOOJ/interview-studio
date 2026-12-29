// Run from repository root with Node.js 20+ using node --test tests/files.test.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../src/files.js');
const { readResume, makeDocx, makeZip, markdown } = globalThis.studioFiles;

const input = [{title:'岗位 & 练习', lessons:[{
  id: '06.01', title: '百分比 < 百分点？',
  parts: [{label:'自查', text:'参与某项虚构练习\n新值提高 3 个百分点。'}]
}]}];

test('Unicode input, UTF-16 and plain text handling', async () => {
  const plain = new File(['\ufeff  中文\r\n\r\n\r\n试题  '], '测试.MD');
  assert.equal(await readResume(plain), '中文\n\n试题');
  const u16 = new File([Buffer.from('\ufeff测试', 'utf16le')], '测试.txt');
  assert.equal(await readResume(u16), '测试');
  await assert.rejects(readResume(new File([' '], '空.txt')), /没有读到正文/);
  await assert.rejects(readResume(new File(['x'], '简历.doc')), /另存/);
  await assert.rejects(readResume({name:'过大.docx',size:13 * 1024 * 1024}), /12 MB/);
});

test('ZIP preserves Chinese names and binary data, rejects unsafe and duplicate paths', async () => {
  const entry = {name:'教材/练习.md',data:new Uint8Array([0, 1, 254, 255])};
  const bytes = Buffer.from(await makeZip([entry]).arrayBuffer());
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt16LE(6), 0x0800);
  const nameEnd = 30 + bytes.readUInt16LE(26);
  assert.equal(bytes.subarray(30, nameEnd).toString(), entry.name);
  assert.deepEqual(bytes.subarray(nameEnd, nameEnd+4), Buffer.from(entry.data));
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  assert.throws(() => makeZip([{name:'../other.txt', data:''}]), /文件名/);
  assert.throws(() => makeZip([entry, entry]), /重复/);
});

test('Markdown and OOXML preserve lesson numbers and escape user-supplied markup', async () => {
  const md = markdown(input);
  assert.ok(md.includes('## 06  岗位 &amp; 练习'));
  assert.ok(md.includes('### 06.01  百分比 &lt; 百分点？'));
  assert.ok(md.includes('参与某项虚构练习  \n新值提高 3 个百分点。'));
  const doc = makeDocx(input);
  assert.match(doc.type, /wordprocessingml/);
  const zip = Buffer.from(await doc.arrayBuffer());
  for (const text of ['word/document.xml', 'word/styles.xml', 'word/footer.xml',
    '06  岗位 &amp; 练习', '百分比 &lt; 百分点？', '<w:br/>']) {
    assert.ok(zip.includes(text), text);
  }
});

test('corrupt, truncated and DTD-bearing Word packages are rejected', async () => {
  const file = data => new File([data], '简历.docx');
  await assert.rejects(readResume(file(new Uint8Array(8))), /Word/);
  const xml = '<!DOCTYPE document><document/>';
  const anti = makeZip([{name:'word/document.xml',data:xml}]);
  await assert.rejects(readResume(file(anti)), /Word/);
  const bad = Buffer.from(await makeDocx(input).arrayBuffer());
  bad[bad.indexOf('06.01')] ^= 1;
  await assert.rejects(readResume(file(bad)), /Word/);
});

test('PDF pagination keeps headings with text and builds valid offsets and chapter bookmarks', async () => {
  const { readFileSync } = require('node:fs');
  const { runInNewContext } = require('node:vm');
  const sheets = [];
  const ctx = {
    scale() {}, fillRect() {},
    measureText(t) { return {width: Array.from(t).length * parseFloat(this.font.split(' ')[1])}; },
    fillText(text, x, y) {
      if (y === 41 && x === 64) sheets.push([]);
      if (y < 90 || y > 1000) return;
      assert.ok(this.measureText(text).width <= 632);
      sheets.at(-1).push({text, font: this.font});
    }
  };
  const canvas = {
    getContext: () => ctx,
    // A binary marker exercises byte offsets. Browser tests cover actual image rendering.
    toBlob: cb => cb(new Blob([new Uint8Array([255,216,255,217])], {type: 'image/jpeg'}))
  };
  const env = { Blob, document: {createElement: () => canvas} };
  runInNewContext(readFileSync(require.resolve('../src/pdf.js'), 'utf8'), env);
  const repeated = Array.from({length: 22}, () => ({label:'注意事项', text:'虚构教学案例。'.repeat(10)}));
  const books = [{title:'原理', lessons:[{id:'01.01',title:'岗位',parts:repeated}]}, ...input];
  const blob = await env.makePDF(books);
  assert.equal(blob.type, 'application/pdf');
  assert.ok(sheets.length > 2);
  for (const sheet of sheets) assert.match(sheet.at(-1).font, /^400 /);
  const data = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  const start = Number(data.match(/startxref\n(\d+)/)[1]);
  const rows = data.slice(start).split('\n');
  assert.equal(rows[0], 'xref');
  for (let i = 1; i < Number(rows[1].split(' ')[1]); i++) {
    assert.ok(data.startsWith(i + ' 0 obj\n', Number(rows[i + 2].slice(0, 10))));
  }
  assert.equal(data.match(/\/Type \/Page /g).length, sheets.length);
  assert.equal(data.match(/\/Title <FEFF/g).length, 2);
  assert.equal(data.match(/\/Dest \[\d+ 0 R \/Fit\]/g).length, 2);
});
