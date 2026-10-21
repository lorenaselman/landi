"""Write src/data/products.concept.json: the catalog without real artist details or live links.

The concept build aliases products.json to this file, so real bios, photos and
store URLs never ship in the shareable page.
"""
import json
import re
from pathlib import Path

data = Path(__file__).resolve().parent.parent / 'src' / 'data'
products = json.loads((data / 'products.json').read_text())
local = json.loads((data / 'concept-images.json').read_text())

out = []
for p in products:
    out.append({
        **p,
        'images': [local[u] for u in p['images'] if u in local],
        'description': re.sub(r'\s*Landi\. Cada pieza es única\. No hay dos iguales\.\s*', '\n\n', p['description']).replace(' Encargalo por WhatsApp en Landi.', '').strip(),
        'url': '#demo',
        'inspiration': '',
        'artist': {'name': p['artist']['name'], 'bio': '', 'image': '', 'store': '', 'instagram': ''},
    })
(data / 'products.concept.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(len(out), 'products,', sum(1 for p in out if p['images']), 'with photos')
