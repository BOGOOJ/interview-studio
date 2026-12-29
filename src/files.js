// Offline file adapters. Nothing in an imported document is evaluated or rendered as HTML.
(function () {
  'use strict';
  const utf8 = new TextEncoder();
  const mb = 1024 * 1024;
  const maxXml = 4 * mb;
  const docType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const crcTable = Uint32Array.from({length: 256}, (_, i) => {
    for (let bit = 0; bit < 8; bit++) i = (i >>> 1) ^ ((i & 1) ? 0xedb88320 : 0);
    return i >>> 0;
  });
  function crc32(bytes) {
    let sum = 0xffffffff;
    for (const b of bytes) sum = (sum >>> 8) ^ crcTable[(sum ^ b) & 255];
    return (sum ^ 0xffffffff) >>> 0;
  }

  // UTF-8 names, stored entries, no ZIP64. The same writer packages OOXML and the course.
  function makeZip(entries) {
    if (entries.length >= 65535) throw new Error('打包的文件数量过多，请分批下载。');
    const seen = new Set();
    const files = [], directory = [];
    let offset = 0, dirSize = 0;
    for (const {name, data} of entries) {
      if (typeof name !== 'string' || /[\\:\x00-\x1f]/.test(name) ||
          name.split('/').some(p => !p || p === '.' || p === '..') || seen.has(name)) {
        throw new Error('文件名无效或重复，无法打包。');
      }
      seen.add(name);
      const filename = utf8.encode(name);
      const bytes = typeof data === 'string' ? utf8.encode(data) : data;
      if (!(bytes instanceof Uint8Array)) throw new Error('打包内容需要文本或字节数组。');
      if (filename.length > 65535 || offset + dirSize + bytes.length + filename.length * 2 + 98 >= 0xffffffff) {
        throw new Error('文件过大，请分册下载。');
      }
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // UTF-8
      local.setUint16(12, 33, true); // ZIP epoch, for reproducible downloads
      local.setUint32(14, crc32(bytes), true);
      local.setUint32(18, bytes.length, true);
      local.setUint32(22, bytes.length, true);
      local.setUint16(26, filename.length, true);
      files.push(local.buffer, filename, bytes);
      const central = new DataView(new ArrayBuffer(46));
      central.setUint32(0, 0x02014b50, true);
      central.setUint16(4, 20, true);
      new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
      central.setUint32(42, offset, true);
      directory.push(central.buffer, filename);
      offset += 30 + filename.length + bytes.length;
      dirSize += 46 + filename.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, dirSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...files, ...directory, end.buffer], {type: 'application/zip'});
  }

  function invalid() {
    throw new Error('未识别到完整的 Word 正文，请另存成标准 .docx 或直接粘贴文字。');
  }
  async function inflate(bytes, advertisedSize) {
    let stream;
    try {
      stream = new DecompressionStream('deflate-raw');
    } catch {
      throw new Error('此浏览器暂不支持解压 Word，请升级浏览器或粘贴简历文字。');
    }
    const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    const output = new Uint8Array(advertisedSize);
    let pos = 0;
    try {
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        if (pos + value.length > advertisedSize) {
          await reader.cancel();
          invalid();
        }
        output.set(value, pos);
        pos += value.length;
      }
    } catch { invalid(); }
    if (pos !== advertisedSize) invalid();
    return output;
  }

  // Locate a single known member via the central directory. Never unpack images,
  // embedded files, macros or external relationships. Bound both claimed and real sizes.
  async function wordPart(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = pos => view.getUint16(pos, true);
    const u32 = pos => view.getUint32(pos, true);
    const last = bytes.length - 22;
    let end = last;
    for (; end >= Math.max(0, last - 65535); end--) {
      if (u32(end) === 0x06054b50 && end + u16(end + 20) === last) break;
    }
    if (end < Math.max(0, last - 65535) || u16(end + 4) || u16(end + 6)) invalid();
    const count = u16(end + 10);
    const dir = u32(end + 16);
    if (count > 4096 || count !== u16(end + 8) || dir + u32(end + 12) !== end) invalid();
    const key = utf8.encode('word/document.xml');
    const matches = (i, n) => n === key.length && key.every((b, j) => bytes[i + j] === b);
    let found = -1, p = dir;
    for (let n = 0; n < count; n++) {
      if (p + 46 > end || u32(p) !== 0x02014b50) invalid();
      const length = u16(p + 28);
      if (matches(p + 46, length)) {
        if (found !== -1) invalid();
        found = p;
      }
      p += 46 + length + u16(p + 30) + u16(p + 32);
    }
    if (found === -1 || p !== end) invalid();
    p = found;
    const local = u32(p + 42), compressed = u32(p + 20), size = u32(p + 24);
    const method = u16(p + 10);
    if (size > maxXml) throw new Error('Word 正文超过 4 MB，请仅粘贴简历中的主要经历。');
    if (local + 30 > dir || u32(local) !== 0x04034b50 ||
        !matches(local + 30, u16(local + 26)) || method !== u16(local + 8)) invalid();
    if ((u16(p + 8) | u16(local + 6)) & 1) throw new Error('请先取消 Word 密码保护，或粘贴文字。');
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    if (!size || start + compressed > dir || (method !== 0 && method !== 8)) invalid();
    const data = bytes.subarray(start, start + compressed);
    const xml = method === 0 ? data : await inflate(data, size);
    if (xml.length !== size || crc32(xml) !== u32(p + 16)) invalid();
    return xml;
  }

  function decode(bytes, xml = false) {
    const bom = bytes[0] * 256 + bytes[1];
    const coding = bom === 0xfffe ? 'utf-16le' : bom === 0xfeff ? 'utf-16be' : 'utf-8';
    try {
      return new TextDecoder(coding, {fatal: true}).decode(bytes);
    } catch {
      if (xml) invalid();
      try { return new TextDecoder('gb18030', {fatal: true}).decode(bytes); }
      catch { throw new Error('文字编码未识别，请保存为 UTF-8 或直接粘贴。'); }
    }
  }
  const wns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  function extractWordText(bytes) {
    const source = decode(bytes, true);
    if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(source) || source.includes('\0')) invalid();
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    const root = doc.documentElement;
    const ns = root.namespaceURI;
    if (root.localName !== 'document' ||
        ![wns, 'http://purl.oclc.org/ooxml/wordprocessingml/main'].includes(ns) ||
        doc.getElementsByTagName('parsererror').length) invalid();
    const body = doc.getElementsByTagNameNS(ns, 'body')[0];
    if (!body) invalid();
    const out = [];
    function walk(node, depth) {
      if (depth > 128) invalid();
      const w = node.namespaceURI === ns;
      const tag = node.localName;
      if (w && (tag === 'del' || tag === 'moveFrom')) return;
      if (w && tag === 't') { out.push(node.textContent); return; }
      if (w && tag === 'tab') out.push('\t');
      if (w && (tag === 'br' || tag === 'cr')) out.push('\n');
      // Modern drawing and legacy fallback often contain the same text box.
      if (tag === 'AlternateContent') {
        if (node.firstElementChild) walk(node.firstElementChild, depth + 1);
        return;
      }
      for (let el = node.firstElementChild; el; el = el.nextElementSibling) walk(el, depth + 1);
      if (w && tag === 'p') out.push('\n');
    }
    walk(body, 0);
    return out.join('');
  }
  async function readResume(file) {
    const ext = (file.name || '').toLowerCase().split('.').pop();
    if (!['txt', 'md', 'markdown', 'docx'].includes(ext)) {
      throw new Error('请选择 .docx、.txt 或 .md 文件。旧版 .doc 请另存为 .docx。');
    }
    const isWord = ext === 'docx';
    const limit = isWord ? 12 : 2;
    if (file.size > limit * mb) throw new Error('文件超过 ' + limit + ' MB，请精简附件或直接粘贴文字。');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const raw = isWord ? extractWordText(await wordPart(bytes)) : decode(bytes);
    if (raw.includes('\0')) throw new Error('文件中存在非文本数据，请另存为 UTF-8 或粘贴文字。');
    const text = raw.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) throw new Error('没有读到正文。图片简历请先识别文字再粘贴。');
    return text;
  }

  function volume(book, i) {
    const number = String(book.lessons[0]?.id || '').match(/^(\d{2})\./);
    return (number ? number[1] : String(i).padStart(2, '0')) + '  ' + book.title;
  }
  function mdText(text) {
    return String(text).replace(/\r\n?/g, '\n').split('\n').map(line => line.trim()
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/[\\\x60*_[\]~|]/g, '\\$&')
      .replace(/^([#+-])/, '\\$1').replace(/^(\d+)([.)])(?=\s)/, '$1\\$2')).join('  \n');
  }
  function markdown(books) {
    const lines = ['# 个人面试教材'];
    books.forEach((book, i) => {
      lines.push('## ' + mdText(volume(book, i)));
      for (const lesson of book.lessons) {
        lines.push('### ' + mdText(lesson.id + '  ' + lesson.title));
        for (const part of lesson.parts) {
          lines.push('#### ' + mdText(part.label), mdText(part.text));
        }
      }
    });
    return lines.join('\n\n') + '\n';
  }

  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const relNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const xmlEscape = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function paragraph(style, value, newPage = false) {
    const body = xmlEscape(value).replace(/\r\n?/g, '\n')
      .replace(/\n/g, '</w:t><w:br/><w:t xml:space="preserve">')
      .replace(/\t/g, '</w:t><w:tab/><w:t xml:space="preserve">');
    return '<w:p><w:pPr><w:pStyle w:val="' + style + '"/>' +
      (newPage ? '<w:pageBreakBefore/>' : '') +
      '</w:pPr><w:r><w:t xml:space="preserve">' + body + '</w:t></w:r></w:p>';
  }
  function relations(items) {
    return head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      items.map(([type, target], i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + relNs +
        '/' + type + '" Target="' + target + '"/>').join('') + '</Relationships>';
  }
  function docStyles() {
    function style(id, name, level, size, color, before, after) {
      const normal = id === 'Normal', heading = level != null;
      return '<w:style w:type="paragraph" w:styleId="' + id + '"' + (normal ? ' w:default="1"' : '') +
        '><w:name w:val="' + name + '"/>' + (normal ? '' : '<w:basedOn w:val="Normal"/>') +
        '<w:next w:val="Normal"/><w:qFormat/><w:pPr>' +
        (heading || id === 'Label' ? '<w:keepNext/><w:keepLines/>' : '') +
        '<w:widowControl/><w:spacing w:before="' + before + '" w:after="' + after +
        '" w:line="' + (heading ? 300 : 350) + '" w:lineRule="auto"/>' +
        (heading ? '<w:outlineLvl w:val="' + level + '"/>' : '') +
        '</w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei"/>' +
        (heading || id === 'Label' ? '<w:b/>' : '') +
        '<w:color w:val="' + color + '"/><w:sz w:val="' + size +
        '"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:style>';
    }
    return head + '<w:styles xmlns:w="' + wns + '">' +
      style('Normal', 'Normal', null, 22, '233D46', 0, 100) +
      style('Heading1', 'heading 1', 0, 40, '123C43', 0, 200) +
      style('Heading2', 'heading 2', 1, 29, '0B5D55', 260, 125) +
      style('Label', 'Lesson label', null, 22, '137365', 125, 30) +
      style('PageInfo', 'Page information', null, 18, '587379', 0, 60) +
      '</w:styles>';
  }
  function makeDocx(books) {
    const parts = [];
    books.forEach((book, i) => {
      parts.push(paragraph('Heading1', volume(book, i), i > 0));
      for (const lesson of book.lessons) {
        parts.push(paragraph('Heading2', lesson.id + '  ' + lesson.title));
        for (const part of lesson.parts) {
          parts.push(paragraph('Label', part.label), paragraph('Normal', part.text));
        }
      }
    });
    const documentXml = head + '<w:document xmlns:w="' + wns + '" xmlns:r="' + relNs + '"><w:body>' +
      parts.join('') + '<w:sectPr><w:footerReference w:type="default" r:id="rId2"/>' +
      '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1150" w:right="1200" w:bottom="1200" ' +
      'w:left="1200" w:header="550" w:footer="550" w:gutter="0"/></w:sectPr></w:body></w:document>';
    const footer = head + '<w:ftr xmlns:w="' + wns + '"><w:p><w:pPr><w:pStyle w:val="PageInfo"/>' +
      '<w:jc w:val="right"/></w:pPr><w:r><w:t xml:space="preserve">个人面试教材    /    </w:t></w:r>' +
      '<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>';
    const types = head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      ['document', 'styles', 'footer'].map(id => '<Override PartName="/word/' + id + '.xml" ' +
        'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' +
        (id === 'document' ? 'document.main' : id) + '+xml"/>').join('') + '</Types>';
    const zip = makeZip([
      {name: '[Content_Types].xml', data: types},
      {name: '_rels/.rels', data: relations([['officeDocument', 'word/document.xml']])},
      {name: 'word/document.xml', data: documentXml},
      {name: 'word/styles.xml', data: docStyles()},
      {name: 'word/footer.xml', data: footer},
      {name: 'word/_rels/document.xml.rels', data: relations([['styles', 'styles.xml'], ['footer', 'footer.xml']])}
    ]);
    return new Blob([zip], {type: docType});
  }

  globalThis.studioFiles = Object.freeze({readResume, makeDocx, makeZip, markdown});
})();
