#!/usr/bin/env python3
"""All the levels of a song on one line per bar: the quickest way to write or change a table of the ladder 3 (MAPPING.md §3.16).

    python3 tools/rows.py <song> > file        the table as rows
    python3 tools/rows.py <song> file          the rows back into tools/tables/<song>.txt (the song sheet on top stays)

    @ 2-7 | V | V                              families of arrows, as in the table
    !hard,expert: again - reason               a figure of ear.py that is as it should be
    16,24: 0+ 2 4+ 8 12+ / 0+ 4 8 12+ / 0+ 4 8 12 / 0+ 4 12 / 0 12 / 12        Insane / Expert+ / Expert / Hard / Medium / Easy
'=' is the same as the level before it, '.' is an empty bar. Each level takes strokes away from the one before it, never others."""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEVELS = ('insane', 'expertplus', 'expert', 'hard', 'normal', 'easy')


def numbers(s):
    out = []
    for w in s.split(','):
        a, _, b = w.partition('-')
        out += range(int(a), int(b or a) + 1)
    return out


def halves(path):
    """The song sheet on top of a table, and the rest."""
    with open(path, encoding='utf-8') as f:
        sheet, _, rest = f.read().partition('\n[all]\n')
    return sheet, rest


def read(path):
    """(song sheet, lines of [all], {level: {bar: row}}, {level: [reasons]}) of a table."""
    sheet, rest = halves(path)
    rows, why, family, level = {l: {} for l in LEVELS}, {l: [] for l in LEVELS}, [], None
    for line in rest.split('\n'):
        line = line.strip()
        if line.startswith('['):
            level = line.strip('[]')
        elif line.startswith('# ear:') and level:
            why[level].append(line[6:].strip())
        elif line.startswith('@') and not level:
            family.append(line)
        elif '|' in line and level:
            bars, row = line.split('|', 1)
            if '|' in row:
                raise SystemExit('this table has two columns (ladder 1 or 2): write its rows anew')
            for b in numbers(bars.strip()):
                rows[level][b] = row.strip()
    return sheet, family, rows, why


def dump(song):
    _, family, rows, why = read(os.path.join(ROOT, 'tools', 'tables', song + '.txt'))
    out, same = list(family), {}
    for t in dict.fromkeys(t for l in LEVELS for t in why[l]):
        out.append('!%s: %s' % (','.join(l for l in LEVELS if t in why[l]), t))
    for b in sorted({b for l in LEVELS for b in rows[l]}):
        r = [rows[l].get(b, '.') for l in LEVELS]
        same.setdefault(' / '.join(x if not i or x != r[i - 1] else '=' for i, x in enumerate(r)), []).append(b)
    return '\n'.join(out + ['%s: %s' % (','.join(map(str, v)), k) for k, v in same.items()])


def build(song, src):
    path = os.path.join(ROOT, 'tools', 'tables', song + '.txt')
    sheet = halves(path)[0].rstrip()
    if '# ladder: 3' not in sheet:
        sheet = re.sub(r'(?m)^# (ladder|charting):.*\n?', '', sheet).rstrip() + '\n# ladder: 3'
    family, why, rows = [], [], {l: {} for l in LEVELS}
    with open(src, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line or line[0] == '#' or line == '---':
                continue
            if line[0] == '@':
                family.append(line)
            elif line[0] == '!':
                why.append(line[1:].split(':', 1))
            else:
                bars, r = line.split(':', 1)
                r = [x.strip() for x in r.split('/')]
                if len(r) != 6:
                    raise SystemExit('six levels wanted, %d found: %s' % (len(r), line))
                for i, l in enumerate(LEVELS):
                    r[i] = r[i - 1] if r[i] == '=' else r[i]
                    for b in numbers(bars):
                        rows[l][b] = r[i]
    out = sheet + '\n\n[all]\n' + '\n'.join(family) + '\n'
    for l in LEVELS:
        same = {}
        for b in sorted(rows[l]):
            if rows[l][b] not in ('', '.'):
                same.setdefault(rows[l][b], []).append(b)
        out += '\n[%s]\n' % l + ''.join('# ear: %s\n' % t.strip() for k, t in why if l in k.split(','))
        out += ''.join('%s | %s\n' % (','.join(map(str, v)), k) for k, v in same.items())
    with open(path, 'w', encoding='utf-8') as f:
        f.write(out)


if __name__ == '__main__':
    if len(sys.argv) == 2:
        print(dump(sys.argv[1]))
    elif len(sys.argv) == 3:
        build(*sys.argv[1:])
    else:
        raise SystemExit(__doc__)
