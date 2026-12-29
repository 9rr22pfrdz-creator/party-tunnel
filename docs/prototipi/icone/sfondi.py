"""Second round of the icon: the azure cube cut in two (number 11 of icone.py), a little smaller, on eighteen backgrounds of the game in nine colours. python3 sfondi.py FOLDER : cubo.svg and lista.json for sfondi.cjs."""
import json, os, sys
import icone as I
# dark, tone, light, accent
COLORI = dict(rosso=['#0d0306', '#ff2a2a', '#ffffff', '#ff9a00'], arancio=['#120602', '#ff6a00', '#ffffff', '#ff2f6e'], bianco=['#08070c', '#f6f4fb', '#ff6a00', '#ff6a00'], giallo=['#120d00', '#ffc800', '#ffffff', '#ff5a00'],
  rosa=['#12020c', '#ff1f7d', '#ffffff', '#ffb400'], viola=['#0b0320', '#7a2bff', '#ffffff', '#ff6a00'], blu=['#030818', '#2146f0', '#ffffff', '#ff6a00'], verde=['#031006', '#5fd60a', '#ffffff', '#ff3f8f'], acciaio=['#07080d', '#434d6b', '#ffffff', '#ff6a00'])
# figure, its first colour, how it is framed
SFONDI = [('bloom', 'blu', dict(zoom=.78)), ('boxes', 'rosso', dict(zoom=.62)), ('whirl', 'bianco', dict(zoom=.72)), ('jump', 'arancio', dict(zoom=.7)), ('corridor', 'giallo', dict(zoom=.62, amp=1.35)), ('iris', 'rosso', dict(zoom=.62)),
  ('acid', 'rosa', dict(zoom=.62)), ('elastic', 'bianco', dict(zoom=.62)), ('chevrons', 'arancio', dict(zoom=.62)), ('well', 'viola', dict(zoom=.62, amp=1.2)), ('crosses', 'rosso', dict(zoom=.8)), ('swing', 'verde', dict(zoom=.6, amp=1.2)),
  ('kaleido', 'bianco', dict(zoom=.42)), ('mosaic', 'giallo', dict(zoom=.62, amp=1.35)), ('ribbons', 'viola', dict(zoom=.8)), ('rollers', 'blu', dict(zoom=.8, amp=1.2)), ('turn', 'arancio', dict(zoom=.8, amp=1.3)), ('rubber', 'acciaio', dict(zoom=.62, rot=8))]
CUBO = I.at(518, 526, 12, I.split(438, I.R, -.12, -.15, 0, 62, 9)) + I.at(512, 512, 12, I.blade(1030, 60, '#ff8a00'))
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    json.dump([dict(id=f'{n+1:02d}-{c}', fig=f, pal=COLORI[c], **o) for n, (f, _, o) in enumerate(SFONDI) for c in COLORI], open(f'{out}/lista.json', 'w'))
    open(f'{out}/cubo.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{CUBO}</svg>')
