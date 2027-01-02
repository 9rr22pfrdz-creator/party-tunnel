"""Who cuts what: from one line of strokes to the two thumbs (tools/table.py, rows with a single column; docs/MAPPING.md §3.15).

In the maps that people love the line walks from hand to hand, and only now and then a hand plays two in a row. This looks for the way
of sharing it that keeps that, and that lets both thumbs come down together on the doubles."""


def share(line, step, free=.2, hand=.2, split=(4.0, 9), keep=False, clock=None):
    """line: [(16th from the start, 'two' | 'one', 'L' | 'R' | None, want: 'D' | 'U' | None)] in order; step = seconds of a 16th.
    -> [(16th, 'L' | 'R' | 'LR', reset)]
    Both thumbs can only go the same way on a double when the single cuts since the last one are even, whoever makes them: where they are
    odd, a double without an arrow of its own may be cut by one thumb, or a stroke on a first or third beat by both (free = room it needs).
    keep: on the three top levels a double on a first or third beat is given up last of all (the line '# doubles: keep' in the song sheet).
    clock: 16th -> second, for songs in threes or with swing ('# clock: real' in the song sheet); without it every 16th lasts the same.
    split = (cost of one up and one down, room it needs): none on Easy, four doubles in ten on the top levels of loved maps; on a first beat both come down."""
    now = clock or (lambda k: k * step)
    START = (None, None, 0, 0, None, 0)                   # last 16th of L, of R, next way of L, of R (0 down), who cut last, how many L more than R
    best = {START: (0.0, ())}
    # the bar before this one with the same strokes: its thumbs come back, as they were or exchanged
    bars, at = {}, {}
    for i, (k, kind, *_) in enumerate(line):
        bars.setdefault(k // 16, []).append((k % 16, kind))
        at[k] = i
    first = {n: min(i for i, x in enumerate(line) if x[0] // 16 == n) for n in bars}
    like = {n: next((n - b for b in (2, 4, 1, 8, 12, 3, 6, 16, 28) if bars.get(n - b) == bars[n]), None) for n in bars}
    for i, (k, kind, who, want) in enumerate(line):
        new = {}
        quiet = now(k) - now(line[i - 1][0]) if i else 9
        o = like[k // 16]
        again = o is not None and k // 16 - o >= 12               # a whole part comes back: its thumbs exchanged, so that it is not the same road twice
        ref, head = (at[16 * o + k % 16], (first[o], first[k // 16])) if o is not None else (None, None)
        for (l, r, wl, wr, last, lean), (c0, path) in best.items():
            last_two = last == 'LR'
            open_ = lambda i, room: quiet >= room and (i + 1 == len(line) or now(line[i + 1][0]) - now(k) >= room)
            wide = open_(i, free)
            for h in ([who] if who else ['L', 'R'] + (['LR'] if wide and i > 3 and k % 8 == 0 else []) if kind == 'one' else ['LR'] if want else ['LR', 'L', 'R']):
                for reset in ((False, True) if quiet >= 8 * step - 1e-6 and i else (False,)):
                    c, a, b = c0, (0 if reset else wl), (0 if reset else wr)
                    if reset:
                        if h == 'LR' and wl == wr == 0 or h == 'L' and wl == 0 or h == 'R' and wr == 0:
                            continue
                        c += 4
                    c += (2.6 if keep and split[0] == 0 and k % 8 == 0 else 1.1) if kind == 'two' and h != 'LR' else 1.5 if kind == 'one' and h == 'LR' else 0
                    gap = lambda p: now(k) - now(p) if p is not None else 9
                    if h == 'LR':
                        if min(gap(l), gap(r)) < max(free, hand):
                            continue
                        if a == b:
                            c += a * (.1 + 1.25 * (k % 16 == 0)) + .35 * (split[0] < .6 and not a and k % 16 > 0)
                        else:
                            c += split[0] + 1.8 * (k % 16 == 0) + 4 * (not open_(i, split[1]))
                        if want:
                            c += 2.5 * ((a, b) != ((0, 0) if want == 'D' else (1, 1)))
                    else:
                        g, w = gap(l if h == 'L' else r), a if h == 'L' else b
                        if g < hand:
                            continue
                        if last == h and i < 4:
                            c += 4
                        if last == h:
                            c += 2.5 if g < .32 else .5 if g < .5 else .2 if g < .9 else 0
                        elif last_two and g < .32:
                            c += .3
                        c += .15 * (w == 1 and k % 16 == 0)
                        if want:
                            c += 2.5 * (w != (0 if want == 'D' else 1))
                    if ref is not None and h != 'LR' and path[ref][1] != 'LR':
                        x, y = next((q for q in range(head[0], ref + 1) if path[q][1] != 'LR'), ref), None
                        y = head[1] + x - head[0]
                        crossed = y < i and path[x][1] != path[y][1]
                        if again:
                            c += .3 * (path[ref][1] == h)
                        elif y < i:
                            c += .25 * ((path[ref][1] != h) != crossed)
                    n = lean + (h == 'L') - (h == 'R')
                    c += .02 * abs(n)
                    s = (k if 'L' in h else l, k if 'R' in h else r, 1 - a if 'L' in h else wl, 1 - b if 'R' in h else wr, h, max(-6, min(6, n)))
                    if s not in new or c < new[s][0]:
                        new[s] = (c, path + ((k, h, reset),))
        if not new:
            raise SystemExit('hands: no thumb is free at %d:%d (least gap %.2f s)' % (*divmod(k, 16), hand))
        best = dict(sorted(new.items(), key=lambda x: x[1][0])[:400])
    return min(best.values(), key=lambda x: x[0])[1]
