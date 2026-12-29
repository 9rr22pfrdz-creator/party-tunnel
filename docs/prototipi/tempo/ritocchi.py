"""Only in the copy of the game that the trial uses: the light of a block follows its own times, a cut can say EARLY or LATE, and the lines of the lane go with the blocks.
python3 ritocchi.py FOLDER (js/render of the copy)"""
import sys
f = sys.argv[1] + '/scenery.js'; s = open(f).read(); a = 'U.uTravel.value = b * STEP'
if s.count(a) != 1: sys.exit(a)
open(f, 'w').write(s.replace(a, 'U.uTravel.value = beatAt(t - (fs.shift || 0)) * STEP'))
f = sys.argv[1] + '/notes.js'; s = open(f).read()
for a, b in ((
    "function cue(left, shift, early) {", "function cue(left, shift, early, perfect = 0) {"), (
    "(Math.abs(left) - SCORING.TIMING_FULL_WITHIN)", "(Math.abs(left - perfect) - SCORING.TIMING_FULL_WITHIN)"), (
    "cue(left, fs.colorShift, fs.early)", "cue(left, fs.colorShift, note.early || fs.early, fs.shift)"), (
    "cue(left, shift, early)", "cue(left, shift, note.early || early, fs.shift)"), (
    "colorShift: shift, early }); events.length", "colorShift: shift, early, shift: fs.shift }); events.length"), (
    "fx.popup(px, py, Math.round(info.score), COLORS.QUALITY[info.quality] || '#ffffff', pace,", "fx.popup(px, py, info.label || Math.round(info.score), info.label ? (info.label === 'LATE' ? '#ff7d92' : '#c7b0ff') : COLORS.QUALITY[info.quality] || '#ffffff', pace,")):
    if a.startswith('cue(left, shift'): n = s.count(a); s = s.replace(a, b)
    else: n = s.count(a); s = s.replace(a, b)
    if n != 1: sys.exit(f'{n} times: {a}')
open(f, 'w').write(s)
