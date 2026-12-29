// Offline PDF export. Raster pages preserve the browser's CJK fonts.
// PDF syntax is ASCII. Only the JPEG Blob and marker bytes are binary.
(function () {
  'use strict';
  const W = 760, H = 1075, scale = 1.6, margin = 64, bottom = 987;
  const extent = W - margin * 2;
  const family = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  const plain = value => String(value ?? '').replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/g, '');
  const compact = value => plain(value).replace(/\s+/g, ' ').trim();
  const rgb = {dark:'#16343c', ink:'#243c46', green:'#00664f', soft:'#55706f', rule:'#cadaD6'};
  function titleHex(s) {
    // PDF text strings can be UTF-16BE, including surrogate pairs.
    let hex = 'FEFF';
    for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, '0');
    return '<' + hex + '>';
  }

  function pdfWriter(titles) {
    const parts = [], offsets = [], pages = [], starts = [];
    let size = 0;
    function add(data) {
      size += typeof data === 'string' ? data.length : data.size ?? data.byteLength;
      parts.push(data);
    }
    function obj(id, ...body) {
      offsets[id] = size;
      add(id + ' 0 obj\n');
      for (const item of body) add(item);
      add('\nendobj\n');
    }
    add('%PDF-1.4\n');
    add(new Uint8Array([37, 226, 227, 207, 211, 10]));
    function page(jpeg, width, height, book) {
      const id = 4 + titles.length + 3 * pages.length;
      if (starts[book] === undefined) starts[book] = id;
      const stream = 'q\n595.28 0 0 841.89 0 0 cm\n/Image Do\nQ\n';
      pages.push(id + ' 0 R');
      obj(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ' +
        '/Resources << /XObject << /Image ' + (id + 2) + ' 0 R >> >> /Contents ' + (id + 1) + ' 0 R >>');
      obj(id + 1, '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream');
      obj(id + 2, '<< /Type /XObject /Subtype /Image /Width ' + width + ' /Height ' + height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.size +
        ' >>\nstream\n', jpeg, '\nendstream');
      if (size > 160 * 1024 * 1024 || pages.length > 640) {
        throw new Error('教材过长，请分册导出或减少简历内容。');
      }
    }
    function finish() {
      obj(1, '<< /Type /Catalog /Pages 2 0 R /Outlines 3 0 R /PageMode /UseOutlines >>');
      obj(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.join(' ') + '] >>');
      obj(3, '<< /Type /Outlines /First 4 0 R /Last ' + (titles.length + 3) + ' 0 R /Count ' + titles.length + ' >>');
      titles.forEach((title, i) => {
        const id = 4 + i;
        obj(id, '<< /Title ' + titleHex(title) + ' /Parent 3 0 R' +
          (i > 0 ? ' /Prev ' + (id - 1) + ' 0 R' : '') +
          (i + 1 < titles.length ? ' /Next ' + (id + 1) + ' 0 R' : '') +
          ' /Dest [' + starts[i] + ' 0 R /Fit] >>');
      });
      const xref = size;
      add('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
      for (let i = 1; i < offsets.length; i++) add(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
      add('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      return new Blob(parts, {type:'application/pdf'});
    }
    return {page, finish};
  }

  async function makePDF(books, onProgress = () => {}) {
    if (!Array.isArray(books) || books.length === 0 || books.length > 100) {
      throw new Error('请先生成教材。');
    }
    let total = 0, characters = 0;
    const titles = books.map((book, index) => {
      if (!book?.lessons?.length) throw new Error('存在空分册，请重新生成教材。');
      for (const lesson of book.lessons) {
        total++;
        characters += String(lesson.title).length + String(lesson.id).length;
        for (const part of lesson.parts) characters += String(part.label).length + String(part.text).length;
      }
      const number = String(book.lessons[0].id).match(/^(\d{2})\./)?.[1] ?? String(index).padStart(2, '0');
      const title = number + '   ' + compact(book.title);
      characters += title.length;
      return title;
    });
    if (characters > 600000 || total > 1600) throw new Error('教材过长，请分册导出或减少简历内容。');
    const pdf = pdfWriter(titles);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext('2d', {alpha:false});
    if (!ctx || !canvas.toBlob) throw new Error('浏览器无法绘制 PDF，请使用 Word 版或换用最新版浏览器。');
    ctx.scale(scale, scale);
    ctx.textBaseline = 'top';
    let y = 0, bookIndex = 0, pageNumber = 0, completed = 0;
    let first = '', last = '', active = '';
    const font = (size, weight) => { ctx.font = weight + ' ' + size + 'px ' + family; };
    function put(text, x, top, color, align = 'left') {
      ctx.textAlign = align;
      ctx.fillStyle = color;
      ctx.fillText(text, x, top);
    }
    function rule(top) {
      ctx.fillStyle = rgb.rule;
      ctx.fillRect(margin, top, extent, 1);
    }
    function fit(text, max) {
      text = Array.from(text.slice(0, 500)).slice(0, 240).join('');
      if (ctx.measureText(text).width <= max) return text;
      let clipped = '';
      for (const c of text) {
        if (ctx.measureText(clipped + c + '…').width > max) break;
        clipped += c;
      }
      return clipped + '…';
    }
    function startPage() {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      first = last = '';
      pageNumber++;
      font(14, 700);
      put('个人面试教材', margin, 41, rgb.green);
      font(14, 400);
      put(fit(titles[bookIndex], extent - 150), W - margin, 41, rgb.soft, 'right');
      rule(71);
      y = 95;
    }
    async function flush() {
      rule(1007);
      font(14, 400);
      if (first) put(fit('课号   ' + first + (last !== first ? '  –  ' + last : ''), extent - 130),
        margin, 1023, rgb.soft);
      font(14, 700);
      put('第 ' + pageNumber + ' 页', W - margin, 1023, rgb.green, 'right');
      const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
      if (!jpeg?.size || jpeg.type !== 'image/jpeg') throw new Error('生成页面失败，请改用 Word 版或换用新版浏览器。');
      pdf.page(jpeg, canvas.width, canvas.height, bookIndex);
    }
    function wrap(text) {
      const lines = [];
      for (const line of plain(text).replace(/\t/g, '    ').split('\n')) {
        if (!line.trim()) { if (lines.length && lines.at(-1) !== '') lines.push(''); continue; }
        let row = '';
        // Keep words together when possible. Long URLs and uninterrupted CJK must still wrap.
        for (const match of line.matchAll(/[A-Za-z0-9_.%+-]{1,64}|./gu)) {
          const token = match[0];
          if (row.length < 256 && ctx.measureText(row + token).width <= extent - 4) { row += token; continue; }
          if (row.trim()) {
            const closing = /^[，。！？、；：）】》”’％%]/;
            const opening = /[（【《“‘]$/;
            if (closing.test(token) || opening.test(row)) {
              const chars = Array.from(row.trimEnd());
              let carry = chars.pop();
              while (chars.length && (closing.test(carry) || opening.test(chars.at(-1)))) {
                carry = chars.pop() + carry;
              }
              if (chars.length) lines.push(chars.join('').trimEnd());
              row = carry;
            } else {
              lines.push(row.trimEnd());
              row = '';
            }
          }
          for (const ch of token) {
            if (row.length >= 256 || (row && ctx.measureText(row + ch).width > extent - 4)) {
              lines.push(row.trimEnd());
              row = '';
            }
            if (row || ch !== ' ') row += ch;
          }
        }
        if (row.trim()) lines.push(row.trimEnd());
      }
      return lines;
    }
    async function paragraph(text, size, weight, lineHeight, color, reserve = 0) {
      font(size, weight);
      const lines = wrap(text);
      const estimate = Math.min(weight >= 700 ? 4 : 2, lines.length) * lineHeight + reserve;
      if (y + estimate > bottom && y > 95) { await flush(); startPage(); font(size, weight); }
      for (let i = 0; i < lines.length; i++) {
        // A continued paragraph should not leave just its last line on a fresh page.
        const keep = i === lines.length - 1 ? reserve :
          (weight < 700 && i >= 2 && i === lines.length - 2 ? lineHeight : 0);
        if (y + lineHeight + keep > bottom) { await flush(); startPage(); font(size, weight); }
        if (!lines[i]) { if (y > 95) y += lineHeight / 2; continue; }
        if (active) { if (!first) first = active; last = active; }
        put(lines[i], margin, y, color);
        y += lineHeight;
      }
    }
    try {
      onProgress(0, total);
      for (bookIndex = 0; bookIndex < books.length; bookIndex++) {
        startPage();
        active = '';
        await paragraph(titles[bookIndex], 30, 700, 46, rgb.dark, 190);
        y += 8;
        for (const lesson of books[bookIndex].lessons) {
          active = compact(lesson.id);
          // Keep each oral rehearsal on its own printable sheet whenever possible.
          const oral = active.startsWith('07.');
          if (oral && first) { await flush(); startPage(); }
          const compactPage = oral || /^(08|09|10)\./.test(active);
          const bodyHeight = compactPage ? 26 : 29;
          const labelHeight = compactPage ? 25 : 27;
          const gap = compactPage ? 7 : 8;
          y += compactPage ? 6 : 14;
          await paragraph(active + '   ' + compact(lesson.title), 22, 700, 34, rgb.green,
            gap + labelHeight + 2 * bodyHeight);
          for (const part of lesson.parts) {
            y += gap;
            await paragraph(compact(part.label), 17, 700, labelHeight, rgb.dark, 2 * bodyHeight);
            await paragraph(part.text, compactPage ? 16 : 17, 400, bodyHeight, rgb.ink);
            if (!compactPage) y += 5;
          }
          onProgress(++completed, total);
        }
        await flush();
      }
      return pdf.finish();
    } finally {
      canvas.width = canvas.height = 1;
    }
  }
  globalThis.makePDF = makePDF;
})();
