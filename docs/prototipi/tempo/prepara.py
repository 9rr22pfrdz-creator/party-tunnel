"""Cuts a piece of four songs, one for each album, for the trial of the timing (brani/ is not kept in the project). Run from the root of the project."""
import json, os, subprocess
OUT = 'docs/prototipi/tempo/brani'; os.makedirs(OUT, exist_ok=True)
for song, seconds in (('papercomet', 58), ('phonk1', 58), ('electrohouse', 58), ('moombahton', 58)):
    m = json.load(open(f'maps/{song}.hard.json')); beat = 60 / m['bpm']; drop = next(e['t'] for e in m['events'] if e['type'] == 'drop')
    a = max(0, min(m['downbeats'], key=lambda t: abs(t - (drop - 16 * beat)))); b = min(m['duration'], min(m['downbeats'], key=lambda t: abs(t - (a + seconds))))
    for d in ('easy', 'normal', 'hard', 'expert', 'expertplus'):
        x = json.load(open(f'maps/{song}.{d}.json')); keep = ('bpm', 'leadTime', 'duration', 'beats', 'downbeats', 'sections', 'events')
        o = {k: x[k] for k in keep}; o.update(song=song, difficulty=d, a=round(a, 3), b=round(b, 3), musicEnd=round(b, 3), notes=[n for n in x['notes'] if a + 0.9 < n['t'] < b - 0.4])
        json.dump(o, open(f'{OUT}/{song}.{d}.json', 'w'), separators=(',', ':'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a}', '-t', f'{b - a}', '-i', f'assets/audio/{song}.mp3', '-af', f'afade=t=in:d=0.02,afade=t=out:st={b - a - 0.3}:d=0.3', '-b:a', '192k', '-map_metadata', '-1', f'{OUT}/{song}.mp3'], check=True)
    print(song, round(a, 1), round(b, 1), os.path.getsize(f'{OUT}/{song}.mp3') // 1024, 'KB', len(o['notes']))
