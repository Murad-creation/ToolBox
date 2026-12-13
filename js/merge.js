(() => {
  const $ = id => document.getElementById(id);
  let files = [], busy = false;

  function render() {
    Preview.files($('mGrid'), files, busy, render);
    $('mName').textContent = files.length ? `${files.length} file${files.length > 1 ? 's' : ''}` : 'No file chosen';
    $('mGo').disabled = busy || files.length < 2;
    $('mClear').disabled = busy || !files.length;
  }
  $('mClear').onclick = () => { files = []; $('mMsg').textContent = ''; render(); };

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
