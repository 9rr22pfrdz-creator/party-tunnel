"""Cuts a piece of four songs and of their charts for the prototype (brani/ is not kept in the project). Run from the root of the project."""
import json, subprocess, os
OUT = 'docs/prototipi/aspetto/brani'; os.makedirs(OUT, exist_ok=True)
for w, s, drop, bars in (('tramonto', 'moombahton', 32.4791, 16), ('arcade', 'chiptune', 77.9, 28), ('notte', 'phonk1', 22.1, 20), ('palco', 'electrohouse', 45.7, 20)):
    m = json.load(open(f'maps/{s}.hard.json')); db = m['downbeats']; i = min(range(len(db)), key=lambda k: abs(db[k] - drop)) - 2
    a = db[i]; b = min(db[min(len(db) - 1, i + 2 + bars)], m['duration']); out = {}
    for d in ('normal', 'hard', 'expert'):
        x = json.load(open(f'maps/{s}.{d}.json'))
        out[d] = {'difficulty': d, 'bpm': x['bpm'], 'leadTime': x['leadTime'], 'duration': round(b - a, 3), 'musicEnd': round(b - a, 3), 'first': 0.0, 'events': [{'t': round(e['t'] - a, 3), 'type': e['type']} for e in x['events'] if a - 0.1 <= e['t'] < b],
                  'notes': [{**n, 't': round(n['t'] - a, 4)} for n in x['notes'] if a + 0.8 < n['t'] < b - 0.35]}
    json.dump(out, open(f'{OUT}/{w}.json', 'w'), separators=(',', ':'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a}', '-t', f'{b - a}', '-i', f'assets/audio/{s}.mp3', '-af', f'afade=t=in:d=0.02,afade=t=out:st={b - a - 0.25}:d=0.25', '-b:a', '160k', '-map_metadata', '-1', f'{OUT}/{w}.mp3'], check=True)
    print(w, s, round(a, 2), round(b - a, 1), 's', {d: len(v['notes']) for d, v in out.items()}, os.path.getsize(f'{OUT}/{w}.mp3') // 1024, 'KB')
