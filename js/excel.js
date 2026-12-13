setupConverter('x', '.xlsx', pages => {
  // Turn "1,23,456.50" into a number. Leading zeros and very long digit strings stay text (account numbers).
  function cell(text) {
    if (!/^-?(\d{1,3}(,\d{2,3})*|\d+)(\.\d+)?$/.test(text)) return { t: 's', v: text };
    const plain = text.replace(/,/g, '');
    if (/^-?0\d/.test(plain) || plain.replace(/\D/g, '').length > 15) return { t: 's', v: text };
    const decimals = (plain.split('.')[1] || '').length;
    const z = (text.includes(',') ? '#,##0' : '0') + (decimals ? '.' + '0'.repeat(decimals) : '');
    return { t: 'n', v: Number(plain), z };
  }

  const book = XLSX.utils.book_new();
  pages.forEach((page, p) => {
    const cols = PdfText.columns(page.lines);
    const sheet = {}, widths = cols.map(() => 8);
    page.lines.forEach((line, r) => PdfText.place(line, cols).forEach((text, c) => {
      if (!text) return;
      sheet[XLSX.utils.encode_cell({ r, c })] = cell(text);
      // A title on its own line must not stretch its column.
      if (line.cells.length > 1) widths[c] = Math.min(60, Math.max(widths[c], text.length + 2));
    }));
    sheet['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, page.lines.length - 1), c: cols.length - 1 } });
    sheet['!cols'] = widths.map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(book, sheet, `Page ${p + 1}`);
  });
  const data = XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: true });
  return new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
});
