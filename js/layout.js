// Finds tables, rows, columns, headers and footers in a PDF page. Shared by PDF to Word and PDF to Excel.
const Layout = (() => {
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

  // ---------- tables ----------
  const baseline = it => it.y - it.h * 0.35;
  const centre = it => it.x + it.w / 2;
  const inTable = (t, it) => baseline(it) > t.ys[0] && baseline(it) < t.ys[t.ys.length - 1] &&
    centre(it) > t.xs[0] - 3 && centre(it) < t.xs[t.xs.length - 1] + 3;

  // Row lines: half way between neighbouring text lines.
  function textLines(items, top, bottom) {
    const rows = textRows(items);
    return [top, ...rows.slice(1).map((r, i) => (rows[i].y + r.y - r.h) / 2 + 1), bottom];
  }

  // A new table inside a box; columns come from how the text lines up.
  function tableIn(items, box) {
    const inside = items.filter(it => inTable({ xs: [box.x0, box.x1], ys: [box.y0, box.y1] }, it));
    const cols = columns(textRows(inside));
    const xs = [box.x0, ...cols.slice(1).map((c, i) => (cols[i].end + c.x) / 2), box.x1];
    return { xs, ys: textLines(inside, box.y0, box.y1), down: [] };
  }

  function detect(page) {
    const tables = grids(page.rules).map(g => {
      const items = page.items.filter(it => inTable({ xs: g.xs, ys: [g.top, g.bottom] }, it));
      const lines = textRows(items.flatMap(it => cut(it, g.xs.slice(1, -1))));
      const filled = g.ys.slice(1).filter((y, i) => items.some(it => baseline(it) >= g.ys[i] && baseline(it) < y)).length;
      // With few row borders (only around the heading, say) every text line is a row.
      const ys = filled >= lines.length * 0.6 ? g.ys : textLines(items, g.top, g.bottom);
      return { xs: g.xs, ys, down: g.down };
    });
    if (tables.length) return tables;
    // No borders: the table runs from the first to the last line that has several cells.
    const rows = textRows(page.items);
    let many = rows.filter(r => r.cells.length > 2);
    if (many.length < 2) many = rows.filter(r => r.cells.length > 1);
    if (many.length < 2) return [];
    const y0 = many[0].y - many[0].h - 1, y1 = many[many.length - 1].y + 2;
    const items = page.items.filter(it => baseline(it) > y0 && baseline(it) < y1);
    const x0 = Math.min(...items.map(it => it.x)) - 2, x1 = Math.max(...items.map(it => it.x + it.w)) + 2;
    const table = tableIn(items, { x0, x1, y0, y1 });
    return table.xs.length > 2 ? [table] : [];
  }

  // ---------- headers and footers ----------
  const sameText = row => row.items.map(i => i.s).join('').replace(/\s+/g, '').replace(/\d+/g, '#');
  const loose = page => textRows(page.items.filter(it => !page.tables.some(t => inTable(t, it))));
  const lineKey = row => Math.round(row.y);

  // Lines that repeat at the same height on most pages, near the top or bottom.
  function markRepeats(pages) {
    const seen = new Map();
    pages.forEach((page, p) => {
      for (const row of loose(page)) {
        const edge = row.y < page.height * 0.25 || row.y > page.height * 0.75;
        if (!edge) continue;
        const k = sameText(row);
        if (!seen.has(k)) seen.set(k, []);
        seen.get(k).push({ p, row });
      }
    });
    for (const found of seen.values()) {
      for (const one of found) {
        const near = new Set(found.filter(o => Math.abs(o.row.y - one.row.y) < 8).map(o => o.p));
        if (near.size > 1 && near.size >= pages.length * 0.6) pages[one.p].marked.add(lineKey(one.row));
      }
    }
  }

  function analyze(pages) {
    for (const page of pages) { page.tables = detect(page); page.marked = new Set(); }
    markRepeats(pages);
    return pages;
  }

  // ---------- content ----------
  function tableRows(page, table) {
    const { xs, ys, down } = table, inner = xs.slice(1, -1);
    const items = page.items.filter(it => inTable(table, it)).flatMap(it => cut(it, inner));
    const rows = [];
    for (let r = 0; r + 1 < ys.length; r++) {
      const inside = items.filter(it => baseline(it) >= ys[r] && baseline(it) < ys[r + 1]);
      if (!inside.length) continue;
      const mid = (ys[r] + ys[r + 1]) / 2, spans = [], cells = {};
      // A missing border inside a row means the cells there are merged.
      let first = 0;
      for (let c = 1; c < xs.length; c++) {
        const near = down.filter(s => Math.abs(s.at - xs[c]) <= 3);
        if (c < xs.length - 1 && near.length && !near.some(s => s.from <= mid && s.to >= mid)) continue;
        const part = inside.filter(it => (first === 0 || centre(it) >= xs[first]) && (c === xs.length - 1 || centre(it) < xs[c]));
        if (part.length) { cells[first] = join(part); if (c - 1 > first) spans.push([first, c - 1]); }
        first = c;
      }
      rows.push({ cells, spans, h: Math.max(...inside.map(i => i.h)) });
    }
    return rows;
  }

  // Text lines and tables of every page, top to bottom, after the header/footer choice.
  // hf: 'all', 'first' or 'none'. once: keep a repeated table heading only the first time.
  // joined: the pages run on as one, so a kept footer moves to the end instead of splitting the table.
  function content(pages, { hf, once, joined }) {
    let heading = null;
    const footers = [];
    const out = pages.map((page, p) => {
      const blocks = loose(page)
        .filter(row => !page.marked.has(lineKey(row)) || hf === 'all' || (hf === 'first' && p === 0))
        .map(row => ({ type: 'line', y: row.y, row }));
      for (const table of page.tables) {
        let rows = tableRows(page, table);
        const top = rows[0] && JSON.stringify(rows[0].cells);
        if (once && heading && top === heading) rows = rows.slice(1);
        else if (!heading && top && Object.keys(rows[0].cells).length > 1) heading = top;
        blocks.push({ type: 'table', y: table.ys[0], xs: table.xs, rows });
      }
      blocks.sort((a, b) => a.y - b.y);
      const footer = b => joined && hf === 'first' && b.type === 'line' && page.marked.has(lineKey(b.row)) && b.y > page.height / 2;
      footers.push(...blocks.filter(footer));
      return { width: page.width, height: page.height, blocks: blocks.filter(b => !footer(b)) };
    });
    if (footers.length) out[out.length - 1].blocks.push(...footers);
    return out;
  }

  return { rules, analyze, content, tableIn, loose, lineKey, columns, textRows, join, nearest };
})();
