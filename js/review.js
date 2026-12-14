// The screen of PDF to Word and PDF to Excel: page preview with the detected rows and
// columns, correction by hand, a result preview and the conversion.
function setupReview(prefix, ext, build, preview) {
  const $ = id => document.getElementById(prefix + id);
  const SVG = 'http://www.w3.org/2000/svg';
  let file = null, task = null, doc = null, pages = null, current = 0, tool = 'move', view = 'page', busy = false, loading = 0;

  const options = () => ({ hf: $('Hf').value, once: $('Once').checked, joined: ['one', 'continuous'].includes($('Mode').value) });
  const content = () => Layout.content(pages, options());

  function update() {
    const ready = !!pages;
    for (const id of ['Go', 'Prev', 'Next', 'ViewPage', 'ViewResult', 'Apply', 'Reset']) $(id).disabled = !ready || busy;
    $('Prev').disabled = !ready || current === 0;
    $('Next').disabled = !ready || current === pages.length - 1;
    $('PageNo').textContent = ready ? `${current + 1} / ${pages.length}` : '';
    $('ViewPage').classList.toggle('on', view === 'page');
    $('ViewResult').classList.toggle('on', view === 'result');
    for (const b of $('Tools').children) b.classList.toggle('on', b.dataset.tool === tool);
  }

  // ---------- page preview ----------
  let drawing = 0;
  async function showPage() {
    const me = ++drawing;
    update();
    $('Result').hidden = view !== 'result';
    $('Page').hidden = view !== 'page' || !pages;
    if (!pages) return;
    if (view === 'result') { showResult(); return; }
    const page = await doc.getPage(current + 1);
    const viewport = page.getViewport({ scale: 1.6 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport, intent: 'print' }).promise;
    if (me !== drawing) return;
    const info = pages[current];
    const overlay = document.createElementNS(SVG, 'svg');
    overlay.setAttribute('viewBox', `0 0 ${info.width} ${info.height}`);
    $('Page').replaceChildren(canvas, overlay);
    marks(overlay);
  }

  function shape(parent, name, attributes) {
    const el = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  }

  // Draws table lines and header/footer boxes over the page.
  function marks(overlay) {
    const info = pages[current];
    overlay.replaceChildren();
    overlay.dataset.tool = tool;
    for (const row of Layout.loose(info)) {
      const key = Layout.lineKey(row), x0 = row.cells[0].x, x1 = row.cells[row.cells.length - 1].end;
      const box = shape(overlay, 'rect', { x: x0 - 2, y: row.y - row.h, width: x1 - x0 + 4, height: row.h * 1.3, class: info.marked.has(key) ? 'line hf' : 'line' });
      shape(box, 'title', {}).textContent = info.marked.has(key) ? 'Header / footer. Click to make it normal text.' : 'Click to mark as header / footer.';
      box.onclick = () => {
        if (tool !== 'move') return;
        if (!info.marked.delete(key)) info.marked.add(key);
        marks(overlay);
      };
    }
    info.tables.forEach((t, n) => {
      const left = t.xs[0], right = t.xs[t.xs.length - 1], top = t.ys[0], bottom = t.ys[t.ys.length - 1];
      shape(overlay, 'rect', { x: left, y: top, width: right - left, height: bottom - top, class: 'area' });
      for (const [list, vertical] of [[t.xs, true], [t.ys, false]]) {
        list.forEach((at, i) => {
          const p = vertical ? { x1: at, x2: at, y1: top, y2: bottom } : { x1: left, x2: right, y1: at, y2: at };
          shape(overlay, 'line', { ...p, class: vertical ? 'col' : 'row' });
          const grip = shape(overlay, 'line', { ...p, class: `grip ${vertical ? 'col' : 'row'}`, 'data-table': n, 'data-axis': vertical ? 'xs' : 'ys', 'data-i': i });
          grip.onpointerdown = e => grab(e, overlay, t, vertical ? 'xs' : 'ys', i);
        });
      }
    });
    overlay.onpointerdown = e => press(e, overlay);
  }

  function point(e, overlay) {
    const r = overlay.getBoundingClientRect(), info = pages[current];
    return { x: Math.min(info.width, Math.max(0, (e.clientX - r.left) * info.width / r.width)),
             y: Math.min(info.height, Math.max(0, (e.clientY - r.top) * info.height / r.height)) };
  }
  function follow(move, done) {
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); if (done) done(); };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  }

  // Dragging or deleting one line of a table.
  function grab(e, overlay, table, axis, i) {
    if (tool !== 'move' && tool !== 'delete') return;
    e.stopPropagation(); e.preventDefault();
    const list = table[axis];
    if (tool === 'delete') {
      if (i > 0 && i < list.length - 1) list.splice(i, 1);
      marks(overlay);
      return;
    }
    follow(ev => {
      const p = point(ev, overlay)[axis === 'xs' ? 'x' : 'y'];
      const low = i > 0 ? list[i - 1] + 3 : 0, high = i < list.length - 1 ? list[i + 1] - 3 : Infinity;
      list[i] = Math.min(high, Math.max(low, p));
      marks(overlay);
    });
  }

  // Adding lines, marking a new table or removing one.
  function press(e, overlay) {
    const info = pages[current], p = point(e, overlay);
    const hit = info.tables.find(t => p.x > t.xs[0] && p.x < t.xs[t.xs.length - 1] && p.y > t.ys[0] && p.y < t.ys[t.ys.length - 1]);
    if ((tool === 'column' || tool === 'row') && hit) {
      const list = tool === 'column' ? hit.xs : hit.ys, at = tool === 'column' ? p.x : p.y;
      if (list.every(v => Math.abs(v - at) > 3)) { list.push(at); list.sort((a, b) => a - b); marks(overlay); }
    } else if (tool === 'remove' && hit) {
      info.tables.splice(info.tables.indexOf(hit), 1);
      marks(overlay);
    } else if (tool === 'table') {
      e.preventDefault();
      const box = shape(overlay, 'rect', { class: 'new' });
      let b = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      follow(ev => {
        const q = point(ev, overlay);
        b = { x0: Math.min(p.x, q.x), y0: Math.min(p.y, q.y), x1: Math.max(p.x, q.x), y1: Math.max(p.y, q.y) };
        for (const [k, v] of Object.entries({ x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0 })) box.setAttribute(k, v);
      }, () => {
        if (b.x1 - b.x0 > 20 && b.y1 - b.y0 > 10) {
          // Tables under the new box are replaced by it.
          info.tables = info.tables.filter(t => t.ys[t.ys.length - 1] <= b.y0 || t.ys[0] >= b.y1);
          info.tables.push(Layout.tableIn(info.items, b));
          info.tables.sort((a, c) => a.ys[0] - c.ys[0]);
        }
        marks(overlay);
      });
    }
  }

  // ---------- result preview ----------
  function showResult() {
    const LIMIT = 400;
    let shown = 0;
    const out = [];
    for (const part of preview(content(), $('Mode').value)) {
      if (shown >= LIMIT) break;
      const title = document.createElement('h4');
      title.textContent = part.name;
      const table = document.createElement('table');
      const width = Math.max(1, ...part.rows.map(r => Math.max(0, ...Object.keys(r.cells).map(Number)) + 1));
      for (const row of part.rows.slice(0, LIMIT - shown)) {
        const tr = table.insertRow();
        for (let c = 0; c < width; c++) {
          const merged = row.spans.find(s => s[0] === c), td = tr.insertCell();
          td.textContent = row.cells[c] || '';
          if (row.text) { td.colSpan = width; td.className = 'text'; break; }
          if (merged) { td.colSpan = merged[1] - c + 1; c = merged[1]; }
        }
      }
      shown += part.rows.length;
      out.push(title, table);
    }
    if (shown > LIMIT) out.push(Object.assign(document.createElement('p'), { textContent: `Only the first ${LIMIT} rows are shown. All rows are converted.` }));
    $('Result').replaceChildren(...out);
  }

  // ---------- file ----------
  async function open(f) {
    const me = ++loading;
    file = pages = null; current = 0; view = 'page';
    $('Name').textContent = 'No file chosen';
    $('Page').replaceChildren(); setFilled($('Page'), false); showPage();
    $('Msg').textContent = 'Reading the PDF…';
    if (task) { task.destroy(); task = null; }
    try {
      const read = await PdfText.read(f, Layout.rules);
      if (me !== loading) return;
      if (!read.some(p => p.items.length)) {
        $('Msg').textContent = 'No text found. This looks like a scanned PDF (pictures of pages), which this tool cannot convert.';
        return;
      }
      const data = new Uint8Array(await f.arrayBuffer());
      task = pdfjsLib.getDocument({ data, isEvalSupported: false });
      const opened = await task.promise;
      if (me !== loading) return;
      doc = opened; pages = Layout.analyze(read); file = f;
      $('Name').textContent = f.name;
      $('Msg').textContent = '';
      setFilled($('Page'), true);
      showPage();
    } catch (e) {
      console.error(e);
      if (me !== loading) return;
      $('Msg').textContent = e.name === 'PasswordException'
        ? 'This PDF is password-protected, so it cannot be converted.'
        : 'Could not read this PDF. It may be damaged.';
    }
  }

  setupPicker($('Drop'), $('Input'), ([f]) => {
    if (!f || busy) return;
    if (/\.pdf$/i.test(f.name)) open(f);
    else $('Msg').textContent = 'Please choose a PDF file.';
  });

  const go = n => { current = n; view = 'page'; showPage(); };
  $('Prev').onclick = () => go(current - 1);
  $('Next').onclick = () => go(current + 1);
  $('ViewPage').onclick = () => { view = 'page'; showPage(); };
  $('ViewResult').onclick = () => { view = 'result'; showPage(); };
  for (const b of $('Tools').children) b.onclick = () => { tool = b.dataset.tool; view = 'page'; showPage(); };
  for (const id of ['Hf', 'Once', 'Mode']) $(id).addEventListener('change', () => { if (view === 'result' && pages) showResult(); });

  // The column lines of this page's largest table are copied to the tables of all pages.
  $('Apply').onclick = () => {
    const main = pages[current].tables.reduce((best, t) => !best || t.xs.length > best.xs.length ? t : best, null);
    if (!main) { $('Msg').textContent = 'There is no table on this page.'; return; }
    pages.forEach((page, p) => {
      if (p === current) return;
      if (!page.tables.length) {
        // A page without a detected table: use the text between header and footer.
        const rows = Layout.loose(page).filter(r => !page.marked.has(Layout.lineKey(r)));
        if (!rows.length) return;
        page.tables = [Layout.tableIn(page.items, { x0: main.xs[0], x1: main.xs[main.xs.length - 1], y0: rows[0].y - rows[0].h - 1, y1: rows[rows.length - 1].y + 2 })];
      }
      for (const t of page.tables) { t.xs = [...main.xs]; t.down = main.down; }
    });
    $('Msg').textContent = `Columns of page ${current + 1} are now used on all pages.`;
  };
  $('Reset').onclick = () => {
    const fresh = Layout.analyze(pages.map(p => ({ ...p })));
    pages[current] = fresh[current];
    showPage();
  };

  $('Go').onclick = async () => {
    const f = file;
    busy = true; update();
    $('Msg').textContent = 'Converting…';
    try {
      const name = f.name.replace(/\.pdf$/i, '') + ext;
      download(await build(content(), $('Mode').value), name);
      $('Msg').textContent = `Done: ${name} downloaded. Please check it against the PDF.`;
    } catch (e) {
      console.error(e);
      $('Msg').textContent = 'Could not convert this PDF.';
    }
    busy = false; update();
  };
  update();
}
