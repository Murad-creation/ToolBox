// PDF to Excel: writes the reviewed content into a workbook.
(() => {
  // Turn "1,23,456.50" into a number. Leading zeros and very long digit strings stay text (account numbers).
  function value(text) {
    if (!/^-?(\d{1,3}(,\d{2,3})*|\d+)(\.\d+)?$/.test(text)) return { t: 's', v: text };
    const plain = text.replace(/,/g, '');
    if (/^-?0\d/.test(plain) || plain.replace(/\D/g, '').length > 15) return { t: 's', v: text };
    const decimals = (plain.split('.')[1] || '').length;
    const z = (text.includes(',') ? '#,##0' : '0') + (decimals ? '.' + '0'.repeat(decimals) : '');
    return { t: 'n', v: Number(plain), z };
  }

  const widest = blocks => blocks.filter(b => b.type === 'table').reduce((best, t) => !best || t.xs.length > best.length ? t.xs : best, null);

  // Rows of one page. Text outside tables is lined up with the widest table.
  function pageRows(page, fallback) {
    let xs = widest(page.blocks) || fallback;
    if (!xs) {
      const cols = Layout.columns(page.blocks.filter(b => b.type === 'line').map(b => b.row));
      xs = cols.length ? [...cols.map(c => c.x), cols[cols.length - 1].end] : [0, page.width];
    }
    const cols = xs.slice(1).map((end, i) => ({ x: xs[i], end }));
    // A title lying across several columns starts in the first of them.
    const place = cell => {
      const covered = cols.map((k, i) => [i, (Math.min(cell.end, k.end) - Math.max(cell.x, k.x)) / (k.end - k.x)]).filter(c => c[1] > 0.6);
      return covered.length > 1 ? covered[0][0] : Layout.nearest(cell.x, cell.end, cols);
    };
    const rows = [];
    for (const block of page.blocks) {
      if (block.type === 'table') { rows.push(...block.rows); continue; }
      const found = {};
      for (const cell of block.row.cells) (found[place(cell)] = found[place(cell)] || []).push(...cell.items);
      rows.push({ cells: Object.fromEntries(Object.entries(found).map(([i, p]) => [i, Layout.join(p)])), spans: [] });
    }
    return { rows, widths: cols.map(c => c.end - c.x), xs };
  }

  function sheets(pages, mode) {
    let fallback = null;
    const results = pages.map(p => { const r = pageRows(p, fallback); fallback = widest(p.blocks) || fallback; return r; });
    if (mode === 'one') return [{ name: 'All pages', rows: results.flatMap(r => r.rows),
      widths: results.reduce((w, r) => { r.widths.forEach((x, i) => w[i] = Math.max(w[i] || 0, x)); return w; }, []) }];
    return results.map((r, i) => ({ name: `Page ${i + 1}`, ...r }));
  }

  function build(pages, mode) {
    const book = XLSX.utils.book_new();
    for (const s of sheets(pages, mode)) {
      const out = {}, merges = [];
      let last = 0;
      s.rows.forEach((row, r) => {
        for (const [c, text] of Object.entries(row.cells)) { out[XLSX.utils.encode_cell({ r, c: +c })] = value(text); last = Math.max(last, +c); }
        for (const [a, b] of row.spans) merges.push({ s: { r, c: a }, e: { r, c: b } });
      });
      out['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, s.rows.length - 1), c: Math.max(last, s.widths.length - 1) } });
      out['!cols'] = s.widths.map(w => ({ wch: Math.min(60, Math.max(6, Math.round(w / 5.5) + 1)) }));
      out['!merges'] = merges;
      XLSX.utils.book_append_sheet(book, out, s.name);
    }
    const data = XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: true });
    return new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  setupReview('x', '.xlsx', build, sheets);
})();
