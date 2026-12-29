"""The pictures of index.html: one sheet for each colour (18 backgrounds, 6 x 3), one with the mixed colours, and the cube. python3 fogli.py FOLDER_OF_sfondi.py PAGE_FOLDER"""
import os, sys
from PIL import Image
import sfondi
src, out = sys.argv[1], sys.argv[2] + '/sfondi'; T = 400; os.makedirs(out, exist_ok=True)
for name in ['misti', *sfondi.COLORI]:
    sheet = Image.new('RGB', (6*T, 3*T))
    for n, (_, own, _) in enumerate(sfondi.SFONDI): sheet.paste(Image.open(f'{src}/{n+1:02d}-{own if name == "misti" else name}.png').convert('RGB').resize((T, T), Image.LANCZOS), (n % 6*T, n//6*T))
    sheet.save(f'{out}/{name}.webp', quality=86, method=5)
Image.open(f'{src}/cubo.png').resize((600, 600), Image.LANCZOS).save(f'{out}/cubo.webp', quality=92, method=6)
