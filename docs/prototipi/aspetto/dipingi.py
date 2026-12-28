# The pictures of dipingi.cjs made small enough to travel. python3 dipingi.py RAWFOLDER  (writes cielo/*.webp)
import glob, os, re, sys
import numpy as np
from PIL import Image
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cielo'); os.makedirs(out, exist_ok=True)
Q = {'gigante': 86, 'galassia': 84, 'luna': 74, 'ghiaccio': 74, 'fuoco': 80, 'pilastri': 86}
for f in sorted(glob.glob(sys.argv[1] + '/*.raw')):
    n, w, h = re.search(r'/(\w+)\.(\d+)x(\d+)\.raw', f).groups(); a = np.fromfile(f, np.uint8).reshape(int(h), int(w), 4)
    im = Image.fromarray(a if n in ('luna', 'ghiaccio') else a[..., :3]); im = im.resize((1536, 768), Image.LANCZOS) if n in ('luna', 'ghiaccio') else im; p = f'{out}/{n}.webp'; im.save(p, quality=Q.get(n, 88), alpha_quality=60, method=6, exact=True); print(n, im.size, os.path.getsize(p) // 1024, 'KB')
