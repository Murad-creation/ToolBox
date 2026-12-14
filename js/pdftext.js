// Reads the text and the drawn lines of every page of a PDF.
const PdfText = (() => {
  async function read(file, rules) {
    // isEvalSupported:false stops a crafted PDF from running script (CVE-2024-4367).
    const task = pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
    try {
      const doc = await task.promise, pages = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n), view = page.getViewport({ scale: 1 });
        const items = (await page.getTextContent()).items.filter(t => t.str.trim()).map(t => {
          const m = pdfjsLib.Util.transform(view.transform, t.transform);
          // Some fonts give unreadable letters as control characters, which Office files cannot hold.
          return { s: t.str.replace(/[\u0000-\u001F]/g, ''), x: m[4], y: m[5], w: t.width, h: Math.hypot(m[2], m[3]) };
        });
        pages.push({ width: view.width, height: view.height, items, rules: await rules(page, view) });
      }
      return pages;
    } finally { await task.destroy(); }
  }

  return { read };
})();
