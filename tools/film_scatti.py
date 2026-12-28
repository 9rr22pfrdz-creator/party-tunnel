"""How smooth is the game in a screen recording of the phone? python3 tools/film_scatti.py FILM.mp4
Finds the pictures shown twice (one came late) and says when: before a cut (the thumb is coming down) or after. A cut = the score changes.
The score is looked for at the top in the middle: for another page or phone change BOX (left, top, right, bottom, 0..1 of the film)."""
import subprocess, sys
import numpy as np
BOX = (0.38, 0.165, 0.62, 0.185); film = sys.argv[1]; W, H = 294, 640
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', film, '-vf', f'scale={W}:{H}', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
was = None; D = []; S = []
while len(b := p.stdout.read(W * H)) == W * H:
    a = np.frombuffer(b, np.uint8).reshape(H, W).astype(np.int16); x0, y0, x1, y1 = int(BOX[0] * W), int(BOX[1] * H), int(BOX[2] * W), int(BOX[3] * H); m = a[y0:y1, x0:x1] > 232
    if was is not None: D.append(np.abs(a - was[0]).mean()); S.append(int((m != was[1]).sum()))
    was = (a, m)
D = np.array(D); S = np.array(S); n = len(D); twice = D < max(0.6, 0.15 * np.median(D)); cuts = []
for i in np.where(S > 11)[0]:
    if not cuts or i - cuts[-1] > 3: cuts.append(int(i))
print(f'{n + 1} pictures, shown twice {twice.sum()} ({100 * twice.mean():.0f} %), cuts found {len(cuts)}')
for a, b, say in ((-8, -4, 'before the thumb'), (-4, 0, 'thumb coming down'), (0, 4, 'just after the cut'), (4, 8, 'later')):
    k = [c + q for c in cuts for q in range(a, b) if 0 <= c + q < n]; print(f'  {say:20s} {100 * twice[k].mean() if k else 0:.0f} % late')
