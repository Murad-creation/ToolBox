(() => {
  const $ = id => document.getElementById(id);
  let files = [], busy = false;

  function render() {
    $('pList').replaceChildren(...files.map((f, i) => {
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
    $('pGo').disabled = busy || !files.length;
  }

  setupPicker($('pDrop'), $('pInput'), picked => {
    const pictures = picked.filter(f => /^image\/(jpeg|png|webp)$/.test(f.type));
    files.push(...pictures);
    $('pMsg').textContent = pictures.length < picked.length ? 'Only JPG, PNG and WEBP pictures were added.' : '';
    render();
  });

  $('pGo').onclick = async () => {
    const list = [...files], a4 = $('pSize').value === 'a4';
    busy = true; render();
    $('pMsg').textContent = 'Making the PDF…';
    try {
      const out = await PDFLib.PDFDocument.create();
      for (const f of list) {
        // Drawing on a canvas applies the phone camera's rotation and accepts WEBP.
        const img = await loadImage(f);
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        const png = f.type === 'image/png';
        if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        ctx.drawImage(img, 0, 0);
        const blob = await new Promise(done => canvas.toBlob(done, png ? 'image/png' : 'image/jpeg', 0.92));
        const bytes = await blob.arrayBuffer();
        const picture = png ? await out.embedPng(bytes) : await out.embedJpg(bytes);
        if (a4) {
          const wide = picture.width > picture.height;
          const [w, h] = wide ? [841.89, 595.28] : [595.28, 841.89];
          const scale = Math.min((w - 40) / picture.width, (h - 40) / picture.height);
          const pw = picture.width * scale, ph = picture.height * scale;
          out.addPage([w, h]).drawImage(picture, { x: (w - pw) / 2, y: (h - ph) / 2, width: pw, height: ph });
        } else {
          const w = picture.width * 0.75, h = picture.height * 0.75; // 96 pixels = 1 inch
          out.addPage([w, h]).drawImage(picture, { x: 0, y: 0, width: w, height: h });
        }
      }
      download(new Blob([await out.save()], { type: 'application/pdf' }), 'images.pdf');
      $('pMsg').textContent = 'Done: images.pdf downloaded.';
    } catch (e) {
      console.error(e);
      $('pMsg').textContent = 'Could not make the PDF. One of the pictures may be damaged or too large.';
    }
    busy = false; render();
  };
})();
