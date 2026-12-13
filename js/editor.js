(() => {
  const $ = id => document.getElementById(id);
  let file = null, pages = [], loading = 0; // pages: { index, turn, picked, canvas }

  function update() {
    const picked = pages.filter(p => p.picked).length;
    $('eSave').disabled = $('eAll').disabled = !pages.length;
    $('ePart').disabled = $('eDel').disabled = !picked;
    $('eName').textContent = file ? file.name : 'No file chosen';
    $('eCount').textContent = file ? `${pages.length} pages, ${picked} selected` : 'Click a page to select it.';
    setFilled($('eGrid'), pages.length > 0);
  }

  function render() {
    $('eGrid').replaceChildren(...pages.map((p, i) => {
      const card = document.createElement('div');
      card.className = 'page' + (p.picked ? ' picked' : '');
      const view = document.createElement('div');
      view.className = 'thumb';
      view.title = 'Click to select';
      view.onclick = () => { p.picked = !p.picked; render(); };
      p.canvas.style.transform = `rotate(${p.turn}deg)`;
      view.append(p.canvas);
      const label = document.createElement('div');
      label.className = 'nm';
      label.textContent = `Page ${p.index + 1}`;
      const bar = document.createElement('div');
      bar.className = 'bar';
      const btn = (text, title, off, fn) => {
        const b = document.createElement('button');
        b.textContent = text; b.title = title; b.disabled = off;
        b.onclick = () => { fn(); render(); };
        bar.append(b);
      };
      const swap = j => [pages[i], pages[j]] = [pages[j], pages[i]];
      btn('←', 'Move earlier', i === 0, () => swap(i - 1));
      btn('→', 'Move later', i === pages.length - 1, () => swap(i + 1));
      btn('⟳', 'Rotate', false, () => p.turn = (p.turn + 90) % 360);
      btn('✕', 'Delete page', false, () => pages.splice(i, 1));
      card.append(view, label, bar);
      return card;
    }));
    update();
  }

  async function open(f) {
    const me = ++loading; // a newer file makes this run stop
    file = null; pages = []; render();
    $('eMsg').textContent = 'Opening…';
    let task;
    try {
      const data = await f.arrayBuffer();
      // pdf-lib refuses protected files here, before any editing is done.
      await PDFLib.PDFDocument.load(data);
      task = pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false });
      const doc = await task.promise, list = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 150 / Math.max(size.width, size.height) });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        if (me !== loading) return;
        list.push({ index: n - 1, turn: 0, picked: false, canvas });
        $('eMsg').textContent = `Opening page ${n} of ${doc.numPages}…`;
      }
      if (me !== loading) return;
      file = f; pages = list; render();
      $('eMsg').textContent = '';
    } catch (e) {
      console.error(e);
      if (me === loading) $('eMsg').textContent = 'Could not open this PDF. It may be password-protected or damaged.';
    } finally {
      if (task) await task.destroy();
    }
  }

  async function save(list, suffix) {
    const source = file;
    $('eMsg').textContent = 'Saving…';
    try {
      const { PDFDocument, degrees } = PDFLib;
      const src = await PDFDocument.load(await source.arrayBuffer());
      const out = await PDFDocument.create();
      const copies = await out.copyPages(src, list.map(p => p.index));
      copies.forEach((page, i) => {
        page.setRotation(degrees((page.getRotation().angle + list[i].turn) % 360));
        out.addPage(page);
      });
      const name = source.name.replace(/\.pdf$/i, '') + suffix + '.pdf';
      download(new Blob([await out.save()], { type: 'application/pdf' }), name);
      $('eMsg').textContent = `Done: ${name} downloaded.`;
    } catch (e) {
      console.error(e);
      $('eMsg').textContent = 'Could not save this PDF.';
    }
  }

  setupPicker($('eDrop'), $('eInput'), ([f]) => {
    if (!f) return;
    if (/\.pdf$/i.test(f.name)) open(f);
    else $('eMsg').textContent = 'Please choose a PDF file.';
  });
  $('eAll').onclick = () => {
    const all = pages.every(p => p.picked);
    pages.forEach(p => p.picked = !all);
    render();
  };
  $('eDel').onclick = () => { pages = pages.filter(p => !p.picked); render(); };
  $('eSave').onclick = () => save([...pages], '-edited');
  $('ePart').onclick = () => save(pages.filter(p => p.picked), '-selected');
})();
