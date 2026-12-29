"""Only in the copy of the game that the trial uses: the light of a block follows its own times, and a cut can say EARLY or LATE. python3 ritocchi.py FILE (js/render/notes.js)"""
import sys
f = sys.argv[1]; s = open(f).read()
for a, b in ((
    "function cue(left, shift, early) {", "function cue(left, shift, early, perfect = 0) {"), (
    "(Math.abs(left) - SCORING.TIMING_FULL_WITHIN)", "(Math.abs(left - perfect) - SCORING.TIMING_FULL_WITHIN)"), (
    "cue(left, fs.colorShift, fs.early)", "cue(left, fs.colorShift, note.early || fs.early, note.perfect)"), (
    "cue(left, shift, early)", "cue(left, shift, note.early || early, note.perfect)"), (
    "fx.popup(px, py, Math.round(info.score), COLORS.QUALITY[info.quality] || '#ffffff', pace,", "fx.popup(px, py, info.label || Math.round(info.score), info.label ? (info.label === 'LATE' ? '#ff7d92' : '#c7b0ff') : COLORS.QUALITY[info.quality] || '#ffffff', pace,")):
    if a.startswith('cue(left, shift'): n = s.count(a); s = s.replace(a, b)
    else: n = s.count(a); s = s.replace(a, b)
    if n != 1: sys.exit(f'{n} times: {a}')
open(f, 'w').write(s)
