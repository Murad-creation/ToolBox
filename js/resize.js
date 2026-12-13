(() => {
  const $ = id => document.getElementById(id);
  let file = null, img = null;

  setupPicker($('rDrop'), $('rInput'), async ([f]) => {
    if (!f) return;
    try {
      img = await loadImage(f);
      file = f;
      $('rView').src = URL.createObjectURL(f);
      $('rView').onload = () => URL.revokeObjectURL($('rView').src);
      $('rView').hidden = false;
      setFilled($('rView'), true);
      $('rName').textContent = `${f.name}: ${img.naturalWidth} × ${img.naturalHeight} px, ${Math.ceil(f.size / 1024)} KB`;
      $('rMsg').textContent = '';
      $('rGo').disabled = false;
    } catch (e) {
      $('rMsg').textContent = 'This file is not a picture that can be opened.';
    }
  });

  $('rPreset').onchange = () => {
    const [w, h, kb] = $('rPreset').value.split(',');
    $('rW').value = w || ''; $('rH').value = h || ''; $('rKb').value = kb || '';
  };

  // Draws the picture at w × h; the middle part is kept if the shape differs, so nothing is stretched.
  function draw(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / scale, sh = h / scale;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h);
    return canvas;
  }
  const jpeg = (canvas, q) => new Promise((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error('Too large')), 'image/jpeg', q));

  // The best quality that fits under the limit, or null.
  async function fit(canvas, limit) {
    let best = await jpeg(canvas, 0.92);
    if (best.size <= limit) return best;
    best = null;
    for (let low = 0.3, high = 0.92, i = 0; i < 7; i++) {
      const q = (low + high) / 2, blob = await jpeg(canvas, q);
      if (blob.size <= limit) { best = blob; low = q; } else high = q;
    }
    if (!best) { const least = await jpeg(canvas, 0.3); if (least.size <= limit) best = least; }
    return best;
  }

  $('rGo').onclick = async () => {
    const nums = ['rW', 'rH', 'rKb'].map(id => $(id).value.trim() === '' ? 0 : Number($(id).value));
    if (nums.some(n => !Number.isInteger(n) || n < 0) || nums[0] > 10000 || nums[1] > 10000) {
      $('rMsg').textContent = 'Use whole numbers. Width and height can be at most 10000.';
      return;
    }
    let [w, h] = nums;
    const kb = nums[2], fixed = w || h;
    const ratio = img.naturalWidth / img.naturalHeight;
    if (!w) w = h ? Math.max(1, Math.round(h * ratio)) : img.naturalWidth;
    if (!h) h = Math.max(1, Math.round(w / ratio));
    $('rGo').disabled = true;
    $('rMsg').textContent = 'Working…';
    try {
      let blob = kb ? await fit(draw(w, h), kb * 1024) : await jpeg(draw(w, h), 0.92);
      // With no size asked for, the picture may also be made smaller to reach the limit.
      while (!blob && !fixed && Math.min(w, h) > 50) {
        w = Math.round(w * 0.85); h = Math.round(h * 0.85);
        blob = await fit(draw(w, h), kb * 1024);
      }
      if (!blob) {
        $('rMsg').textContent = `This cannot be made under ${kb} KB at this size. Use a smaller width and height, or a higher KB.`;
      } else {
        download(blob, `${file.name.replace(/\.[^.]+$/, '')}-${w}x${h}.jpg`);
        $('rMsg').textContent = `Done: ${w} × ${h} px, ${(blob.size / 1024).toFixed(1)} KB.`;
      }
    } catch (e) {
      console.error(e);
      $('rMsg').textContent = 'Could not resize this picture. Try a smaller size.';
    }
    $('rGo').disabled = false;
  };
})();
