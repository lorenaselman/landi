"""Turn dist-concept/index.html into an artifact page fragment (dist-concept/page.html).

The artifact host supplies <!doctype>, <html>, <head> and <body>, so we keep only:
title, noindex, Google Fonts links, the theme script, the inlined CSS, the root div
and the inlined app script. Product photos are copied next to the page as img/.
"""
import re
import shutil
from pathlib import Path

root = Path(__file__).resolve().parent.parent
dist = root / 'dist-concept'
html = (dist / 'index.html').read_text()

fonts = [l for l in re.findall(r'<link [^>]*>', html) if 'https://fonts.' in l]
theme = re.search(r'<script>\s*// Set the theme.*?</script>', html, re.S).group(0)
styles = re.findall(r'<style[^>]*>.*?</style>', html, re.S)
app = re.findall(r'<script type="module"[^>]*>.*?</script>', html, re.S)
assert styles and app, 'expected inlined CSS and JS'

page = '\n'.join([
    '<title>Taller Marketplace Concept</title>',
    '<meta name="robots" content="noindex">',
    '<meta name="description" content="Concepto de diseño de un marketplace de piezas hechas a mano. Productos de muestra.">',
    *fonts,
    theme,
    *styles,
    '<div id="root"></div>',
    *app,
])
(dist / 'page.html').write_text(page)

img = dist / 'img'
shutil.rmtree(img, ignore_errors=True)
shutil.copytree(root / 'concept-assets' / 'img', img)
print(f'page.html {len(page) // 1024} KB, {len(list(img.iterdir()))} photos')
