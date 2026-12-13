setupConverter('w', '.docx', pages => {
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType } = docx;
  const MARGIN = 720; // twips (0.5 inch)
  const run = (text, h) => new TextRun({ text, size: Math.max(12, Math.round(h * 2)) });

  const sections = pages.map(page => {
    const children = [], lines = page.lines;
    const right = Math.max(0, ...lines.flatMap(l => l.cells.map(c => c.end)));
    let i = 0;
    while (i < lines.length) {
      let j = i;
      while (j < lines.length && lines[j].cells.length > 1) j++;
      if (j - i > 1) { // two or more multi-cell lines together make a table
        const rows = lines.slice(i, j), cols = PdfText.columns(rows);
        const span = cols[cols.length - 1].end - cols[0].x;
        const total = page.width * 20 - 2 * MARGIN;
        const widths = cols.map((c, k) => Math.round(((k + 1 < cols.length ? cols[k + 1].x : c.end) - c.x) / span * total));
        children.push(new Table({
          columnWidths: widths,
          rows: rows.map(r => new TableRow({
            children: PdfText.place(r, cols).map((t, k) => new TableCell({
              width: { size: widths[k], type: WidthType.DXA },
              children: [new Paragraph({ children: [run(t, r.h)] })],
            })),
          })),
        }));
        children.push(new Paragraph({}));
        i = j;
        continue;
      }
      // Join wrapped lines back into one paragraph.
      let line = lines[i], text = line.cells.map(c => c.text).join('\t');
      while (i + 1 < lines.length) {
        const next = lines[i + 1];
        if (line.cells.length !== 1 || next.cells.length !== 1 || next.y - line.y > line.h * 1.6 ||
            Math.abs(next.h - line.h) > 1 || line.cells[0].end < right * 0.85) break;
        text += ' ' + next.cells[0].text;
        line = next; i++;
      }
      children.push(new Paragraph({ children: [run(text, line.h)], spacing: { after: 80 } }));
      i++;
    }
    return {
      properties: { page: {
        size: { width: Math.round(page.width * 20), height: Math.round(page.height * 20) },
        margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      } },
      children,
    };
  });
  return Packer.toBlob(new Document({ sections }));
});
