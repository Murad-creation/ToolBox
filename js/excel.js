// PDF to Excel. Columns come from the table borders drawn in the PDF when there are any,
// otherwise from how the text of the table rows lines up.
(() => {
  // ---------- table borders ----------
  // Straight horizontal and vertical lines of a page, in the same coordinates as the text.
  async function rules(page, view) {
    const { OPS, Util } = pdfjsLib;
    const list = await page.getOperatorList(), h = [], v = [], stack = [];
    let ctm = [1, 0, 0, 1, 0, 0], path = null;
    const point = (m, x, y) => Util.applyTransform([x, y], Util.transform(view.transform, m));
    const add = (a, b) => {
      if (Math.abs(a[1] - b[1]) < 1.5 && Math.abs(a[0] - b[0]) > 3)
        h.push({ at: (a[1] + b[1]) / 2, from: Math.min(a[0], b[0]), to: Math.max(a[0], b[0]) });
      else if (Math.abs(a[0] - b[0]) < 1.5 && Math.abs(a[1] - b[1]) > 3)
        v.push({ at: (a[0] + b[0]) / 2, from: Math.min(a[1], b[1]), to: Math.max(a[1], b[1]) });
    };
    const stroked = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
    const filled = new Set([OPS.fill, OPS.eoFill]);
    list.fnArray.forEach((fn, i) => {
      const args = list.argsArray[i];
      if (fn === OPS.save) stack.push(ctm);
      else if (fn === OPS.restore) ctm = stack.pop() || ctm;
      else if (fn === OPS.transform) ctm = Util.transform(ctm, args);
      else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm); if (args[0]) ctm = Util.transform(ctm, args[0]); }
      else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() || ctm;
      else if (fn === OPS.constructPath) path = { ops: args[0], xy: args[1], ctm };
      else if (path && (stroked.has(fn) || filled.has(fn))) {
        let k = 0, last = null, first = null;
        for (const op of path.ops) {
          if (op === OPS.rectangle) {
            const [x, y, w, t] = path.xy.slice(k, k += 4);
            const p = [point(path.ctm, x, y), point(path.ctm, x + w, y), point(path.ctm, x + w, y + t), point(path.ctm, x, y + t)];
            const wide = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), tall = Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]);
            if (wide < 2) add(p[0], p[3]);
            else if (tall < 2) add(p[0], p[1]);
            else if (stroked.has(fn)) p.forEach((a, n) => add(a, p[(n + 1) % 4]));
          } else if (op === OPS.moveTo) {
            last = first = point(path.ctm, path.xy[k++], path.xy[k++]);
          } else if (op === OPS.lineTo) {
            const next = point(path.ctm, path.xy[k++], path.xy[k++]);
            if (last && stroked.has(fn)) add(last, next);
            last = next;
          } else if (op === OPS.curveTo) { k += 6; last = null; }
          else if (op === OPS.curveTo2 || op === OPS.curveTo3) { k += 4; last = null; }
          else if (op === OPS.closePath && last && first && stroked.has(fn)) add(last, first);
        }
        path = null;
      }
    });
    return { h, v };
  }

  // Sorted positions, with those closer than 3 points counted once.
  const distinct = values => values.sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 3);

  // Groups of touching lines that form a grid with at least two columns.
  function grids({ h, v }) {
    const group = v.map((_, i) => i), find = i => group[i] === i ? i : (group[i] = find(group[i]));
    for (const line of h) {
      const hit = v.map((s, i) => i).filter(i => v[i].at >= line.from - 3 && v[i].at <= line.to + 3 && line.at >= v[i].from - 3 && line.at <= v[i].to + 3);
      hit.forEach(i => group[find(i)] = find(hit[0]));
    }
    const sets = new Map();
    v.forEach((s, i) => { const k = find(i); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(s); });
    const out = [];
    for (const down of sets.values()) {
      const xs = distinct(down.map(s => s.at));
      const top = Math.min(...down.map(s => s.from)), bottom = Math.max(...down.map(s => s.to));
      if (xs.length < 3) continue;
      const across = h.filter(s => s.at >= top - 3 && s.at <= bottom + 3 && s.to > xs[0] + 3 && s.from < xs[xs.length - 1] - 3);
      const ys = distinct([top, bottom, ...across.map(s => s.at)]);
      out.push({ xs, ys, top, bottom, down, items: [] });
    }
    return out.sort((a, b) => a.top - b.top);
  }

  // ---------- text ----------
  // Text lines; each keeps its pieces, and pieces close together form a cell.
  function textRows(items) {
    const rows = [];
    for (const it of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const row = rows[rows.length - 1];
      if (row && Math.abs(it.y - row.y) < Math.max(it.h, row.h) * 0.5) row.items.push(it);
      else rows.push({ y: it.y, h: it.h, items: [it] });
    }
    for (const row of rows) {
      row.cells = [];
      for (const it of row.items.sort((a, b) => a.x - b.x)) {
        const c = row.cells[row.cells.length - 1];
        if (c && it.x - c.end < it.h * 0.8) { c.items.push(it); c.end = Math.max(c.end, it.x + it.w); }
        else row.cells.push({ x: it.x, end: it.x + it.w, items: [it] });
      }
    }
    return rows;
  }
  const join = items => items.sort((a, b) => a.y - b.y || a.x - b.x).reduce((text, it, i, all) => {
    const before = all[i - 1];
    if (!before) return it.s;
    const gap = Math.abs(it.y - before.y) > it.h * 0.5 || it.x - (before.x + before.w) > it.h * 0.15;
    return text + (gap && !/\s$/.test(text) ? ' ' : '') + it.s;
  }, '');

  // A piece of text written straight across a border is cut at the word nearest to it.
  function cut(item, borders) {
    if (!borders.some(b => b > item.x + 2 && b < item.x + item.w - 2)) return [item];
    const parts = [], each = item.w / item.s.length;
    for (const m of item.s.matchAll(/\S+/g)) {
      const word = { ...item, s: m[0], x: item.x + m.index * each, w: m[0].length * each };
      const last = parts[parts.length - 1];
      const column = x => borders.filter(b => b < x).length;
      if (last && column(last.x + last.w / 2) === column(word.x + word.w / 2)) {
        last.s += ' ' + word.s; last.w = word.x + word.w - last.x;
      } else parts.push(word);
    }
    return parts;
  }

  // Columns of a table without borders. Narrow cells decide them first; a cell that
  // would join two columns (a title or a long sentence) is left out.
  function columns(rows) {
    let table = rows.filter(r => r.cells.length > 2);
    if (table.length < 2) table = rows.filter(r => r.cells.length > 1);
    const cols = [];
    for (const c of table.flatMap(r => r.cells).sort((a, b) => (a.end - a.x) - (b.end - b.x))) {
      const hit = cols.filter(k => c.x < k.end && c.end > k.x);
      if (!hit.length) cols.push({ x: c.x, end: c.end });
      else if (hit.length === 1) { hit[0].x = Math.min(hit[0].x, c.x); hit[0].end = Math.max(hit[0].end, c.end); }
    }
    return cols.sort((a, b) => a.x - b.x);
  }
  function nearest(x, end, cols) {
    let best = 0, score = -Infinity;
    cols.forEach((col, i) => {
      const s = Math.min(end, col.end) - Math.max(x, col.x);
      if (s > score) { score = s; best = i; }
    });
    return best;
  }

  // ---------- page to rows ----------
  // Result: rows of { cells: {column: text}, spans: [[first, last]] } and column widths.
  function looseRows(items, cols) {
    return textRows(items).map(row => {
      const found = {};
      const put = (i, piece) => (found[i] = found[i] || []).push(piece);
      // A title lying across several columns starts in the first of them.
      const place = (x, end) => {
        const covered = cols.map((k, i) => [i, (Math.min(end, k.end) - Math.max(x, k.x)) / (k.end - k.x)]).filter(c => c[1] > 0.6);
        return covered.length > 1 ? covered[0][0] : nearest(x, end, cols);
      };
      for (const cell of row.cells) {
        const touched = cols.filter(k => cell.x < k.end && cell.end > k.x).length;
        if (touched < 2) cell.items.forEach(it => put(place(cell.x, cell.end), it));
        // Close columns: place each piece separately. A single long piece stays whole.
        else cell.items.forEach(it => put(place(it.x, it.x + it.w), it));
      }
      return { y: row.y, cells: Object.fromEntries(Object.entries(found).map(([i, p]) => [i, join(p)])), spans: [] };
    });
  }

  function gridRows(grid) {
    const { xs, ys, down } = grid, inner = xs.slice(1, -1);
    const items = grid.items.flatMap(it => cut(it, inner));
    const lines = textRows(items);
    // Bordered rows when nearly every text line has its own band; otherwise one row per text line.
    const bands = [];
    for (let r = 0; r + 1 < ys.length; r++) {
      const inside = items.filter(it => it.y - it.h * 0.35 >= ys[r] && it.y - it.h * 0.35 < ys[r + 1]);
      if (inside.length) bands.push({ mid: (ys[r] + ys[r + 1]) / 2, items: inside });
    }
    const ruled = bands.length >= lines.length * 0.6;
    const groups = ruled ? bands : lines.map(l => ({ mid: l.y - l.h * 0.35, items: l.items }));
    return groups.map(group => {
      // A missing border inside a row means the cells there are merged.
      const spans = [];
      let first = 0;
      for (let c = 1; c < xs.length; c++) {
        const border = c === xs.length - 1 || down.some(s => Math.abs(s.at - xs[c]) <= 3 && s.from <= group.mid && s.to >= group.mid);
        if (border) { spans.push([first, c - 1]); first = c; }
      }
      const cells = {};
      for (const [a, b] of spans) {
        const inside = group.items.filter(it => { const m = it.x + it.w / 2; return (a === 0 || m >= xs[a]) && (b === xs.length - 2 || m < xs[b + 1]); });
        if (inside.length) cells[a] = join(inside);
      }
      return { y: group.mid, cells, spans: spans.filter(([a, b]) => b > a && cells[a] !== undefined) };
    });
  }

  function pageRows(page, shared) {
    const tables = grids(page.rules), loose = [];
    for (const it of page.items) {
      const mid = it.y - it.h * 0.35, centre = it.x + it.w / 2;
      const table = tables.find(t => mid > t.top && mid < t.bottom && centre > t.xs[0] - 3 && centre < t.xs[t.xs.length - 1] + 3);
      (table ? table.items : loose).push(it);
    }
    const main = tables.reduce((best, t) => !best || t.xs.length > best.xs.length ? t : best, null);
    // Text outside the tables is lined up with the largest table, or else gives its own columns.
    const cols = main ? main.xs.slice(1).map((end, i) => ({ x: main.xs[i], end })) : shared || columns(textRows(loose));
    if (!cols.length) cols.push({ x: 0, end: page.width });
    const rows = looseRows(loose, cols);
    for (const t of tables) rows.push(...gridRows(t));
    const widths = cols.map(c => c.end - c.x);
    return { rows: rows.sort((a, b) => a.y - b.y), widths };
  }

  // ---------- workbook ----------
  // Turn "1,23,456.50" into a number. Leading zeros and very long digit strings stay text (account numbers).
  function value(text) {
    if (!/^-?(\d{1,3}(,\d{2,3})*|\d+)(\.\d+)?$/.test(text)) return { t: 's', v: text };
    const plain = text.replace(/,/g, '');
    if (/^-?0\d/.test(plain) || plain.replace(/\D/g, '').length > 15) return { t: 's', v: text };
    const decimals = (plain.split('.')[1] || '').length;
    const z = (text.includes(',') ? '#,##0' : '0') + (decimals ? '.' + '0'.repeat(decimals) : '');
    return { t: 'n', v: Number(plain), z };
  }

  function sheet(results) {
    const out = {}, merges = [], widths = [];
    let r = 0;
    for (const result of results) {
      result.widths.forEach((w, i) => widths[i] = Math.max(widths[i] || 0, Math.min(60, Math.max(6, Math.round(w / 5.5) + 1))));
      for (const row of result.rows) {
        for (const [c, text] of Object.entries(row.cells)) out[XLSX.utils.encode_cell({ r, c: +c })] = value(text);
        for (const [a, b] of row.spans) merges.push({ s: { r, c: a }, e: { r, c: b } });
        r++;
      }
    }
    out['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, r - 1), c: Math.max(0, widths.length - 1) } });
    out['!cols'] = widths.map(wch => ({ wch }));
    out['!merges'] = merges;
    return out;
  }

  setupConverter('x', '.xlsx', pages => {
    // One set of columns for all pages keeps them aligned, if the pages share a layout.
    const loose = pages.filter(p => !grids(p.rules).length);
    const each = loose.map(p => columns(textRows(p.items)).length);
    const all = columns(loose.flatMap(p => textRows(p.items)));
    const shared = loose.length > 1 && all.length === Math.max(...each) ? all : null;
    const results = pages.map(p => pageRows(p, shared));

    const book = XLSX.utils.book_new();
    if (document.getElementById('xMode').value === 'one') XLSX.utils.book_append_sheet(book, sheet(results), 'All pages');
    else results.forEach((res, i) => XLSX.utils.book_append_sheet(book, sheet([res]), `Page ${i + 1}`));
    const data = XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: true });
    return new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }, rules);
})();
