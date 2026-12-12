(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('cCanvas'), ctx = canvas.getContext('2d');
  let img, file, sel, start;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    if (!sel) return;
    ctx.fillStyle = '#0008';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sel.x, sel.y, sel.w, sel.h, sel.x, sel.y, sel.w, sel.h);
  }

  setupPicker($('cDrop'), $('cInput'), ([f]) => {
    if (!f) return;
    const next = new Image(), url = URL.createObjectURL(f);
    next.onload = () => {
      URL.revokeObjectURL(url);
      img = next; file = f; sel = start = null;
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      canvas.hidden = $('cHint').hidden = false;
      $('cGo').disabled = true;
      $('cMsg').textContent = '';
      draw();
    };
    next.onerror = () => { URL.revokeObjectURL(url); $('cMsg').textContent = 'This file is not a picture that can be opened.'; };
    next.src = url;
  });

  // Pointer position in real image pixels (the canvas is scaled down on screen).
  function point(e) {
    const r = canvas.getBoundingClientRect();
    const clamp = (v, max) => Math.round(Math.min(Math.max(v, 0), max));
    return { x: clamp((e.clientX - r.left) * canvas.width / r.width, canvas.width),
             y: clamp((e.clientY - r.top) * canvas.height / r.height, canvas.height) };
  }
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); start = point(e); sel = null; $('cGo').disabled = true; draw(); };
  canvas.onpointermove = e => {
    if (!start) return;
    const p = point(e);
    sel = { x: Math.min(p.x, start.x), y: Math.min(p.y, start.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
    if (!sel.w || !sel.h) sel = null;
    $('cGo').disabled = !sel;
    $('cMsg').textContent = sel ? `${sel.w} × ${sel.h} px` : '';
    draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => start = null;

  $('cGo').onclick = () => {
    const out = document.createElement('canvas');
    out.width = sel.w; out.height = sel.h;
    out.getContext('2d').drawImage(img, sel.x, sel.y, sel.w, sel.h, 0, 0, sel.w, sel.h);
    const type = ['image/jpeg', 'image/webp'].includes(file.type) ? file.type : 'image/png';
    const ext = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }[type];
    out.toBlob(b => download(b, `${file.name.replace(/\.[^.]+$/, '')}-cropped.${ext}`), type, 0.95);
  };
})();
