#!/usr/bin/env python3
"""Packs the whole app, CutFit included, into one file: ToolBox.html. Run after any change."""
import base64, json, re
from pathlib import Path

root = Path(__file__).parent
read = lambda p: (root / p).read_text(encoding='utf-8')

def once(text, old, new):
    assert text.count(old) == 1, old
    return text.replace(old, new)

# Stops text inside a script from ending the script tag early.
safe = lambda code: code.replace('</script', '<\\/script').replace('<!--', '<\\!--')

font = lambda m: 'url(data:font/woff;base64,' + base64.b64encode((root / 'css' / m[1]).read_bytes()).decode() + ')'
css = re.sub(r'url\((fonts/[^)]+)\)', font, read('css/style.css'))

# CutFit is kept as text and takes over the page when the address ends in #cutfit.
cutfit = once(read('tools/cutfit/CutFit.html'), 'href="../../index.html"',
              'href="#" onclick="location.hash=\'\';location.reload();return false"')
loader = '''<script>
if (location.hash === '#cutfit') {
  // <plaintext> turns the rest of this file (the other tools) into hidden text.
  document.write(%s + '<plaintext style="display:none">');
}
addEventListener('hashchange', () => { if (location.hash === '#cutfit') location.reload(); });
</script>''' % json.dumps(cutfit, ensure_ascii=False).replace('</', '<\\/').replace('<!--', '<\\!--')

page = read('index.html')
page = once(page, 'href="tools/cutfit/CutFit.html"', 'href="#cutfit"')
page = once(page, '<meta charset="utf-8">', '<meta charset="utf-8">\n' + loader)
page = once(page, '<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '</style>')
page, count = re.subn(r'<script src="([^"]+)"></script>', lambda m: '<script>\n' + safe(read(m[1])) + '\n</script>', page)
assert count > 10
(root / 'ToolBox.html').write_text(page, encoding='utf-8')
print(f'ToolBox.html: {len(page.encode()) / 1e6:.1f} MB, {count} scripts')
