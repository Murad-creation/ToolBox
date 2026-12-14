// PDF to Word: writes the reviewed content into a document.
(() => {
  const MARGIN = 720; // twips (0.5 inch)

  // Lines joined back into paragraphs, and tables that continue over a page break put together.
  function sections(pages, mode) {
    const list = mode === 'continuous'
      ? [{ ...pages[0], blocks: pages.flatMap(p => p.blocks) }] : pages;
    return list.map(page => {
      const out = [];
      const right = Math.max(0, ...page.blocks.filter(b => b.type === 'line').flatMap(b => b.row.cells.map(c => c.end)));
      for (const block of page.blocks) {
        const last = out[out.length - 1];
        if (block.type === 'table') {
          if (last && last.type === 'table' && last.xs.length === block.xs.length) last.rows.push(...block.rows);
          else out.push({ ...block, rows: [...block.rows] });
          continue;
        }
        const row = block.row, text = row.cells.map(c => Layout.join([...c.items])).join('\t');
        const single = row.cells.length === 1;
        if (single && last && last.type === 'text' && last.open && row.y - last.y < last.h * 1.6 && row.y > last.y && Math.abs(row.h - last.h) <= 1) {
          last.text += ' ' + text;
        } else out.push({ type: 'text', text, h: row.h });
        const now = out[out.length - 1];
        now.y = row.y;
        now.open = single && row.cells[0].end >= right * 0.85;
      }
      return { width: page.width, height: page.height, blocks: out };
    });
  }

  function build(pages, mode) {
    const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType } = docx;
    const run = (text, h) => new TextRun({ text, size: Math.max(12, Math.round(h * 2)) });
    const made = sections(pages, mode).map(page => {
      const children = [];
      for (const block of page.blocks) {
        if (block.type === 'text') {
          children.push(new Paragraph({ children: [run(block.text, block.h)], spacing: { after: 80 } }));
          continue;
        }
        if (!block.rows.length) continue;
        const total = page.width * 20 - 2 * MARGIN, span = block.xs[block.xs.length - 1] - block.xs[0];
        const widths = block.xs.slice(1).map((x, i) => Math.round((x - block.xs[i]) / span * total));
        children.push(new Table({
          columnWidths: widths,
          rows: block.rows.map(r => {
            const cells = [];
            for (let c = 0; c < widths.length; c++) {
              const merged = r.spans.find(s => s[0] === c), end = merged ? merged[1] : c;
              cells.push(new TableCell({
                columnSpan: end - c + 1,
                width: { size: widths.slice(c, end + 1).reduce((a, b) => a + b, 0), type: WidthType.DXA },
                children: [new Paragraph({ children: [run(r.cells[c] || '', r.h)] })],
              }));
              c = end;
            }
            return new TableRow({ children: cells });
          }),
        }));
        children.push(new Paragraph({}));
      }
      return {
        properties: { page: {
          size: { width: Math.round(page.width * 20), height: Math.round(page.height * 20) },
          margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
        } },
        children,
      };
    });
    return Packer.toBlob(new Document({ sections: made }));
  }

  // What the result preview shows.
  const preview = (pages, mode) => sections(pages, mode).map((s, i) => ({
    name: mode === 'continuous' ? 'Document' : `Page ${i + 1}`,
    rows: s.blocks.flatMap(b => b.type === 'table' ? b.rows : [{ cells: { 0: b.text }, spans: [], text: true }]),
  }));

  setupReview('w', '.docx', build, preview);
})();
