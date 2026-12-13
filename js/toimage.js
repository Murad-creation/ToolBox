(() => {
  const $ = id => document.getElementById(id);
  let file = null, busy = false;

  // "1-3, 5" -> [1,2,3,5]. Empty means all pages. Returns null if the text is wrong.
  function pageList(text, total) {
    if (!text.trim()) return Array.from({ length: total }, (_, i) => i + 1);
    const out = new Set();
    for (const part of text.split(',')) {
      const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!m) return null;
      const from = +m[1], to = +(m[2] || m[1]);
      if (from < 1 || to > total || from > to) return null;
      for (let n = from; n <= to; n++) out.add(n);
    }
    return [...out].sort((a, b) => a - b);
  }

  setupPicker($('iDrop'), $('iInput'), ([f]) => {
    if (!f || busy) return;
    const ok = /\.pdf$/i.test(f.name);
    file = ok ? f : null;
    $('iName').textContent = ok ? f.name : 'No file chosen';
    Preview.pages($('iGrid'), file);
    $('iMsg').textContent = ok ? '' : 'Please choose a PDF file.';
    $('iGo').disabled = !ok;
  });

  $('iGo').onclick = async () => {
    const f = file, type = $('iType').value, dpi = +$('iDpi').value, range = $('iPages').value;
    const ext = type === 'image/png' ? 'png' : 'jpg';
    const base = f.name.replace(/\.pdf$/i, '');
    busy = true; $('iGo').disabled = true;
    $('iMsg').textContent = 'Opening…';
    let task;
    try {
      // isEvalSupported:false stops a crafted PDF from running script.
      task = pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false });
      const doc = await task.promise;
      const list = pageList(range, doc.numPages);
      if (!list) {
        $('iMsg').textContent = `Write page numbers like 1-3, 5. This PDF has ${doc.numPages} pages.`;
      } else {
        const zip = list.length > 1 ? new JSZip() : null;
        for (const [i, n] of list.entries()) {
          $('iMsg').textContent = `Converting page ${i + 1} of ${list.length}…`;
          const page = await doc.getPage(n);
          const size = page.getViewport({ scale: 1 });
          // Very large pages are limited so the browser can still make the picture.
          const viewport = page.getViewport({ scale: Math.min(dpi / 72, 8000 / Math.max(size.width, size.height)) });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width; canvas.height = viewport.height;
          // 'print' rendering keeps going when the browser tab is in the background.
          await page.render({ canvasContext: canvas.getContext('2d'), viewport, intent: 'print' }).promise;
          const blob = await new Promise(done => canvas.toBlob(done, type, 0.92));
          if (!blob) throw new Error('Picture too large');
          const name = `${base}-page-${String(n).padStart(String(doc.numPages).length, '0')}.${ext}`;
          if (zip) zip.file(name, blob);
          else download(blob, name);
          canvas.width = canvas.height = 0; // free memory
          page.cleanup();
        }
        if (zip) download(await zip.generateAsync({ type: 'blob' }), `${base}-images.zip`);
        $('iMsg').textContent = `Done: ${zip ? `${list.length} pictures downloaded in one ZIP file` : 'picture downloaded'}.`;
      }
    } catch (e) {
      console.error(e);
      $('iMsg').textContent = e.name === 'PasswordException'
        ? 'This PDF is password-protected, so it cannot be converted.'
        : 'Could not convert this PDF. It may be damaged, or too large for the chosen quality.';
    } finally {
      if (task) await task.destroy();
    }
    busy = false; $('iGo').disabled = false;
  };
})();
