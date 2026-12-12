(() => {
  const $ = id => document.getElementById(id);
  let files = [], busy = false;

  function render() {
    $('mList').replaceChildren(...files.map((f, i) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = f.name;
      li.append(name);
      const btn = (label, title, off, fn) => {
        const b = document.createElement('button');
        b.textContent = label; b.title = title; b.disabled = off || busy;
        b.onclick = () => { fn(); render(); };
        li.append(b);
      };
      const swap = j => [files[i], files[j]] = [files[j], files[i]];
      btn('↑', 'Move up', i === 0, () => swap(i - 1));
      btn('↓', 'Move down', i === files.length - 1, () => swap(i + 1));
      btn('✕', 'Remove', false, () => files.splice(i, 1));
      return li;
    }));
    $('mGo').disabled = busy || files.length < 2;
  }

  setupPicker($('mDrop'), $('mInput'), picked => {
    const pdfs = picked.filter(f => /\.pdf$/i.test(f.name));
    files.push(...pdfs);
    $('mMsg').textContent = pdfs.length < picked.length ? 'Only PDF files were added.' : '';
    render();
  });

  $('mGo').onclick = async () => {
    const list = [...files];
    busy = true; render();
    $('mMsg').textContent = 'Merging…';
    let current;
    try {
      const out = await PDFLib.PDFDocument.create();
      for (current of list) {
        const src = await PDFLib.PDFDocument.load(await current.arrayBuffer());
        (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
      }
      download(new Blob([await out.save()], { type: 'application/pdf' }), 'merged.pdf');
      $('mMsg').textContent = 'Done: merged.pdf downloaded.';
    } catch (e) {
      $('mMsg').textContent = `Could not merge "${current ? current.name : ''}". It may be password-protected or damaged.`;
    }
    busy = false; render();
  };
})();
