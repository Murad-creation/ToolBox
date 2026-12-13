// Reads the text of a PDF and rebuilds its lines, cells and columns from the text positions.
const PdfText = (() => {
  async function read(file, rules) {
    // isEvalSupported:false stops a crafted PDF from running script (CVE-2024-4367).
    const task = pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
    try {
      const doc = await task.promise, pages = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n), view = page.getViewport({ scale: 1 });
        const items = (await page.getTextContent()).items.filter(t => t.str.trim()).map(t => {
          const m = pdfjsLib.Util.transform(view.transform, t.transform);
          // Some fonts give unreadable letters as control characters, which Office files cannot hold.
          return { s: t.str.replace(/[\u0000-\u001F]/g, ''), x: m[4], y: m[5], w: t.width, h: Math.hypot(m[2], m[3]) };
        });
        pages.push({ width: view.width, height: view.height, items: [...items], lines: lines(items), rules: rules && await rules(page, view) });
      }
      return pages;
    } finally { await task.destroy(); }
  }

  // A line is a list of cells; a wide gap between two words starts a new cell.
  function lines(items) {
    const rows = [];
    for (const it of items.sort((a, b) => a.y - b.y || a.x - b.x)) {
      const row = rows[rows.length - 1];
      if (row && Math.abs(it.y - row.y) < Math.max(it.h, row.h) * 0.5) row.items.push(it);
      else rows.push({ y: it.y, h: it.h, items: [it] });
    }
    return rows.map(row => {
      const cells = [];
      for (const it of row.items.sort((a, b) => a.x - b.x)) {
        const c = cells[cells.length - 1], gap = c ? it.x - c.end : 0;
        if (c && gap < it.h) {
          c.text += (gap > it.h * 0.15 && !/\s$/.test(c.text) ? ' ' : '') + it.s;
          c.end = Math.max(c.end, it.x + it.w);
        } else cells.push({ text: it.s, x: it.x, end: it.x + it.w });
      }
      return { y: row.y, h: Math.max(...row.items.map(i => i.h)), cells };
    });
  }

  // Columns are the horizontal ranges covered by the cells of multi-cell lines.
  function columns(rows) {
    const cols = [];
    const spans = rows.filter(r => r.cells.length > 1).flatMap(r => r.cells).sort((a, b) => a.x - b.x);
    for (const c of spans) {
      const last = cols[cols.length - 1];
      if (last && c.x < last.end) last.end = Math.max(last.end, c.end);
      else cols.push({ x: c.x, end: c.end });
    }
    return cols.length ? cols : [{ x: 0, end: 0 }];
  }

  // Puts each cell of a line into the column it overlaps most (or is nearest to).
  function place(row, cols) {
    const out = cols.map(() => '');
    for (const c of row.cells) {
      let best = 0, score = -Infinity;
      cols.forEach((col, i) => {
        const s = Math.min(c.end, col.end) - Math.max(c.x, col.x);
        if (s > score) { score = s; best = i; }
      });
      out[best] += (out[best] ? ' ' : '') + c.text;
    }
    return out;
  }

  const hasText = pages => pages.some(p => p.lines.length);
  return { read, columns, place, hasText };
})();

// The page part shared by PDF to Word and PDF to Excel.
function setupConverter(prefix, ext, build, rules) {
  const $ = id => document.getElementById(prefix + id);
  let file = null, busy = false;
  setupPicker($('Drop'), $('Input'), ([f]) => {
    if (!f || busy) return;
    const ok = /\.pdf$/i.test(f.name);
    file = ok ? f : null;
    $('Name').textContent = ok ? f.name : 'No file chosen';
    Preview.pages($('Grid'), file);
    $('Msg').textContent = ok ? '' : 'Please choose a PDF file.';
    $('Go').disabled = !ok;
  });
  $('Go').onclick = async () => {
    const f = file;
    busy = true; $('Go').disabled = true;
    $('Msg').textContent = 'Converting…';
    try {
      const pages = await PdfText.read(f, rules);
      if (!PdfText.hasText(pages)) {
        $('Msg').textContent = 'No text found. This looks like a scanned PDF (pictures of pages), which this tool cannot convert.';
      } else {
        const name = f.name.replace(/\.pdf$/i, '') + ext;
        download(await build(pages), name);
        $('Msg').textContent = `Done: ${name} downloaded. Please check it against the PDF.`;
      }
    } catch (e) {
      console.error(e);
      $('Msg').textContent = e.name === 'PasswordException'
        ? 'This PDF is password-protected, so it cannot be converted.'
        : 'Could not convert this PDF. It may be damaged.';
    }
    busy = false; $('Go').disabled = false;
  };
}
