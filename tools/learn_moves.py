#!/usr/bin/env python3
"""How a hand moves in well-loved maps of Beat Saber: only the sums, for tools/thumbs.py (docs/MAPPING.md §3.15).

    python3 tools/learn_moves.py DIR [DIR ...]     DIR/<map>/<Level>Standard.dat + Info  ->  tools/moves.json

No map, no piece of a map and no audio is kept: for each level, how often a hand goes from one cube (arrow, lane, row) to the next,
over all maps together. Seen from the left hand, the right one mirrored. Our thumbs keep to their own half of the road, so the cubes that
a left hand takes in lane 2 count as lane 1 (the lane next to the middle); those in lane 3 are left out."""
import glob
import json
import os
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = ('U', 'D', 'O', 'I', 'UO', 'UI', 'DO', 'DI')           # 0 up 1 down 2 left 3 right 4 up-left 5 up-right 6 down-left 7 down-right, left hand
MIRROR = (0, 1, 3, 2, 5, 4, 7, 6)
LEVELS = {'easy': 'Easy', 'normal': 'Normal', 'hard': 'Hard', 'expert': 'Expert', 'expertplus': 'ExpertPlus'}


def notes(path):
    with open(path, encoding='utf-8') as f:
        j = json.load(f)
    if 'colorNotesData' in j:
        d = j['colorNotesData']
        return [(n.get('b', 0),) + tuple(d[n.get('i', 0)].get(k, 0) for k in 'cxyd') for n in j['colorNotes']]
    if 'colorNotes' in j:
        return [(n.get('b', 0),) + tuple(n.get(k, 0) for k in 'cxyd') for n in j['colorNotes']]
    return [(n['_time'], n['_type'], n['_lineIndex'], n['_lineLayer'], n['_cutDirection']) for n in j.get('_notes', []) if n['_type'] in (0, 1)]


def main():
    out, maps = {}, {}
    for level, word in LEVELS.items():
        first, move, seen = Counter(), Counter(), set()
        for d in sys.argv[1:]:
            for p in sorted(glob.glob(os.path.join(d, '*', word + '*.dat'))):
                m = os.path.dirname(p)
                if os.path.basename(p) not in (word + 'Standard.dat', word + '.dat') or os.path.basename(m) in seen:
                    continue
                seen.add(os.path.basename(m))
                with open(os.path.join(m, '_meta.json'), encoding='utf-8') as f:
                    beat = 60 / json.load(f)['bpm']
                hand, last, cut = {0: [], 1: []}, {}, {}
                for b, h, x, y, a in sorted(notes(p)):
                    t = b * beat
                    if h in last and t - last[h] < .07:       # several blocks for one swing
                        last[h] = t
                        continue
                    last[h] = t
                    x, a = (x, a) if h == 0 else (3 - x, MIRROR[a] if a < 8 else a)
                    if a > 7 or not 0 <= x <= 2 or not 0 <= y <= 2:
                        cut[h] = None
                        continue
                    k = '%s%d%d' % (NAME[a], min(x, 1), y)
                    first[k] += 1
                    if cut.get(h) and t - cut[h][0] < 1.6:
                        move[cut[h][1] + ' ' + k] += 1
                    cut[h] = (t, k)
        maps[level] = len(seen)
        out[level] = {'cube': {k: round(1000 * v / sum(first.values()), 2) for k, v in first.most_common() if v > 2},
                      'move': {k: round(1000 * v / sum(move.values()), 2) for k, v in move.most_common() if v > 2}}
    with open(os.path.join(ROOT, 'tools', 'moves.json'), 'w', encoding='utf-8') as f:
        json.dump({'about': 'how often, in thousandths; written by tools/learn_moves.py', 'maps': maps, **out}, f, indent=0)
        f.write('\n')
    print(maps)


if __name__ == '__main__':
    main()
