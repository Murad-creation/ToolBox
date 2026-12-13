// Page thumbnails and the file cards shown in the work area.
const Preview = (() => {
  const open = data => pdfjsLib.getDocument({ data, isEvalSupported: false });

  async function draw(doc, number) {
    const page = await doc.getPage(number);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 220 / Math.max(size.width, size.height) });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport, intent: 'print' }).promise;
    return canvas;
  }

  function card(picture, caption) {
    const box = document.createElement('div');
    box.className = 'page';
    const view = document.createElement('div');
    view.className = 'thumb';
    if (picture) view.append(picture);
    const name = document.createElement('div');
    name.className = 'nm'; name.textContent = name.title = caption;
    box.append(view, name);
    return box;
  }

  // Shows the pages of one PDF. A later call on the same grid stops the earlier one.
  const latest = new WeakMap(), LIMIT = 40;
  async function pages(grid, file) {
    const run = {};
    latest.set(grid, run);
    grid.replaceChildren();
    setFilled(grid, !!file);
    if (!file) return;
    let task;
    try {
      task = open(new Uint8Array(await file.arrayBuffer()));
      const doc = await task.promise;
      for (let n = 1; n <= Math.min(doc.numPages, LIMIT) && latest.get(grid) === run; n++) {
        const canvas = await draw(doc, n);
        if (latest.get(grid) === run) grid.append(card(canvas, `Page ${n}`));
      }
      if (doc.numPages > LIMIT && latest.get(grid) === run) grid.append(card(null, `+ ${doc.numPages - LIMIT} more pages`));
    } catch (e) {
      console.warn(e);
      if (latest.get(grid) === run) grid.append(card(null, 'No preview: protected or damaged PDF'));
    } finally {
      if (task) await task.destroy();
    }
  }

  // First page of a PDF, or the picture itself; made once per file.
  const cache = new WeakMap();
  function thumb(file) {
    if (!cache.has(file)) {
      cache.set(file, (async () => {
        if (file.type.startsWith('image/')) return loadImage(file);
        const task = open(new Uint8Array(await file.arrayBuffer()));
        try { return await draw(await task.promise, 1); } finally { await task.destroy(); }
      })().catch(() => null));
    }
    return cache.get(file);
  }

  // Cards with move and remove buttons for tools that take several files.
  function files(grid, list, busy, changed) {
    setFilled(grid, list.length > 0);
    grid.replaceChildren(...list.map((file, i) => {
      const box = card(null, file.name);
      thumb(file).then(picture => { if (picture && box.isConnected) box.firstChild.replaceChildren(picture); });
      const bar = document.createElement('div');
      bar.className = 'bar';
      const btn = (label, title, off, fn) => {
        const b = document.createElement('button');
        b.textContent = label; b.title = title; b.disabled = off || busy;
        b.onclick = () => { fn(); changed(); };
        bar.append(b);
      };
      const swap = j => [list[i], list[j]] = [list[j], list[i]];
      btn('←', 'Move earlier', i === 0, () => swap(i - 1));
      btn('→', 'Move later', i === list.length - 1, () => swap(i + 1));
      btn('✕', 'Remove', false, () => list.splice(i, 1));
      box.append(bar);
      return box;
    }));
  }

  return { pages, files };
})();
