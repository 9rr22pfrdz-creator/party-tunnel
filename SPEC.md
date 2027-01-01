# PARTY TUNNEL — build spec (shared contract for every agent)

A mobile-browser rhythm game in the style of Beat Saber (the VR game), played with **two thumbs on a
touch screen** instead of two sabers. Target device: **iPhone Safari** (iOS 17+), held upright
or in landscape (the client prefers it upright). Also playable on desktop with the mouse (for testing).
Public deployment: GitHub Pages (static files only, no build step).

This project starts **from zero**. Do not fetch, copy or look at code from any other repository or
earlier attempt. Use only this folder, the vendored Three.js and your own work.

## The game in one paragraph
Notes — glowing cubes with an arrow — fly toward the player down a dark, psychedelic tunnel, in time
with the music. Each note sits in one of 12 slots (4 lanes × 3 rows). When a note reaches the cut
plane the player swipes a thumb **through it in the direction of the arrow**. Left-side notes
(magenta) are meant for the left thumb, right-side notes (cyan) for the right thumb (not enforced —
any thumb may cut any note, generosity first). Dot notes (no arrow) accept any direction. The engine also knows
**chains** and stacks, but since 1.2.0 no chart uses them (client: one swipe = one cube): 2–4 notes very close together (in time and space) laid out along the arrow
direction, cut with ONE swipe. Notes wait dark and light up when a cut starts to count: lit = "cut now". Combo, multiplier (×1/×2/×4/×8),
accuracy %, energy bar, final rank. Six songs (more will follow, up to ~25) × four difficulties
(Facile, Medio, Difficile, Esperto; ids `easy`, `normal`, `hard`, `expert`). Since 1.5.0 a fifth one, Esperto+ (`expertplus`,
docs/MAPPING.md §3.11), which every song has; a song without it simply does not list it.
Since 1.14.0 a sixth one, Insane (`insane`, docs/MAPPING.md §3.14), only on the songs that can feed it (now Pixel Rush, a trial): elsewhere its button is not shown, and it has no marathon.

**v1.1 addendum (overrides anything below that disagrees)**
- Song ids: `synthwave moombahton nudisco phonk1 phonk2 dubstep` (the only songs of `songs.json`).
- The four test songs of the beginning (`legacy/`) are kept in the repo but the game does not use them.
- `js/config.js`: `DIFFICULTY` has four entries, each with `colorShift`; `DIFFICULTY_ORDER` gives their order;
  `cutCue(timeUntilHit, start, early)` (since 1.8.0) goes from 0 at `start` to 1 exactly at `early`, when a cut starts to count.
  FrameState has `colorShift` and `early` (s) next to `leadTime`; the renderer passes them to `cutCue`.
- `songs.json`: songs gain `genre` (string); each difficulty gains `level` (integer 1–10, how hard the
  chart really is, comparable between songs). Difficulties are listed in `DIFFICULTY_ORDER`.
- Swings, not notes, measure density: a chain or a stack is ONE swing. Average swings/s targets
  (±15 %, sparse songs may go lower): easy 1.4, normal 2.0, hard 2.7, expert 3.7. Shortest rest of one
  thumb: easy 0.55 s, normal 0.38 s, hard 0.27 s, expert 0.18 s.
- Songs are lengthened by `tools/extend_songs.py` from the downloaded WAVs (not in the repo).
- **Charts follow `docs/MAPPING.md`** (house rules, distilled from public mapping guides and from measurements of
  this engine). It replaces the older chart rules below: chains have 2-3 links, straight, inside one half; no note
  ever sits in the other thumb's half; no arrow may be hidden behind the note before it.
- One swing = one mistake: the first lost note of a chain/stack costs full energy and one multiplier level,
  each other note of the same swing 20 % of the energy and nothing else (`REPEAT_ERROR_COST`).
- Left and right must stay distinguishable at the very moment of the cut, also for colour-blind players.

## UX rules from the client (non-negotiable)
- Perspective similar to Beat Saber: camera at "head height" looking down a corridor; notes visible
  from far away, arriving at the right speed (approach time 2.0 s Facile, 1.55 s Difficile).
- Notes are cubes with arrows in the cut direction. Very colorful. Arena (tunnel) dark.
- Flat, flashing, geometric style (since 1.8.0, docs/TEMI.md); two fixed hand colours, orange left and azure right (`js/config.js` COLORS).
- Cutting is generous: wide blade, wide timing window, wide angle tolerance — but not a free-for-all.
- A waiting note is dark and soft; it takes its colour gradually and snaps to full, with a bright rim, at the instant a cut starts to count (`cutCue`).
  Client's rule: **you can cut when it is lit**. The arrow is always white; the note never goes towards white.
- Combo + multiplier that depends on streak **and** cut accuracy. Accuracy shown.
- Interface NOT verbose. Menus with minimal text. Every word in fourteen languages (`js/i18n.js`, `js/lang/`); texts never say which hand to use.
- Screens: loading, start (one cube, cut downwards), albums (songs, difficulties, record), all albums, campaign ("coming soon"), marathon,
  practice, settings, languages, HUD, pause, results, fail. Only starting and playing are cuts; everything else is a tap.
- A cube of the menus: in the middle of the screen it is cut down, near the bottom right corner to the right (Reachability). Never from the left edge.

## Tech
- Vanilla ES modules, no bundler, no framework. Three.js r187 vendored:
  `vendor/three/three.module.min.js` (single bundled file). The game uses no addon; `addons/geometries/` is only for `docs/prototipi/`.
  `index.html` declares an import map: `"three": "./vendor/three/three.module.min.js"`. Always `import * as THREE from 'three'`.
- Web Audio API for playback and the master clock (`AudioContext.currentTime`).
- All paths relative (site will live at `https://<user>.github.io/party-tunnel/`).
- Shared constants: **`js/config.js`** (already written — read it; do not change existing names or
  semantics; you may ADD exports if needed and say so in your report).
- No `git` commands (the orchestrator commits). Do not delete files you don't own.

## File layout and ownership
| Path | Owner |
|---|---|
| `SPEC.md`, `js/config.js`, `vendor/`, `assets/audio/track{1,2}.mp3` | orchestrator (read-only for agents) |
| `tools/analyze.py`, `analysis/` | analysis agent |
| `tools/generate_maps.py`, `tools/validate_maps.py`, `maps/`, `songs.json` (fill fields) | map agent |
| `js/main.js`, `js/audio.js`, `js/input.js`, `js/storage.js`, `js/game/*.js`, `tests/` , `dev/test-map.json` | core agent |
| `js/render/*.js`, `dev/render-demo.html` | render agent |
| `index.html`, `css/`, `js/ui/*.js`, `assets/fonts/`, `assets/icons/`, `manifest.webmanifest`, `js/i18n.js`, `js/lang/` | UI agent |

Audio files: never modify or re-encode them. Times in maps refer to the decoded file from t = 0.

## Data formats

### `songs.json` (catalog)
```json
{ "version": 1,
  "albums": [ { "id": "sunset", "art": "sunset", "theme": { "hueA": 325, "hueB": 35 }, "songs": ["moombahton", "synthwave"] } ],   // name: 'album.sunset' in js/lang
  "songs": [ {
  "id": "synthwave", "title": "Neon Horizon", "genre": "Synthwave", "art": "sun", "artist": "", "audio": "assets/audio/synthwave.mp3",
  "bpm": 126.0, "duration": 179.1, "musicEnd": 178.4,
  "preview": { "start": 60.0, "duration": 12 },
  "theme": { "hueA": 300, "hueB": 185 },
  "difficulties": [ { "id": "easy", "label": "Facile", "map": "maps/synthwave.easy.json", "noteCount": 140, "level": 2 },
                    { "id": "hard", "label": "Difficile", "map": "maps/synthwave.hard.json", "noteCount": 290, "level": 6 } ] } ] }
```

### Map file `maps/<song>.<diff>.json`
```json
{
  "version": 1, "song": "synthwave", "difficulty": "easy",
  "bpm": 126.0, "leadTime": 2.0, "duration": 179.1, "musicEnd": 178.4,
  "beats": [0.512, 0.988, ...],            // every beat (s), for visuals
  "downbeats": [0.512, 2.416, ...],        // bar starts
  "sections": [ { "t0": 0, "t1": 15.2, "energy": 0.25, "kind": "intro" }, ... ], // kind: intro|build|drop|break|outro|verse
  "events": [ { "t": 45.7, "type": "drop" }, { "t": 30.2, "type": "build" } ],
  "notes": [
    { "id": 0, "t": 2.416, "lane": 1, "row": 0, "hand": "L", "dir": "D", "chain": null },
    { "id": 1, "t": 2.892, "lane": 2, "row": 1, "hand": "R", "dir": "UR",
      "chain": { "id": 4, "index": 0, "count": 3 } }
  ]
}
```
- `notes` sorted by `t`, `id` = index. `dir` ∈ `U D L R UL UR DL DR ANY` (see `DIRS`: screen space,
  y down; "D" = swipe downward, arrow points down).
- `hand`: `L` notes in lanes 0–1, `R` notes in lanes 2–3 (Difficile may occasionally use lane 1/2
  for the other hand, never crossing a simultaneous note of the other hand).
- Chain: all elements share `chain.id`, same `hand` and same `dir`; `index` 0 is the head (shows the
  big arrow), others are links. Elements are 0.03–0.07 s apart and placed in adjacent slots along
  the direction of the arrow so one swipe passes through all of them in order.

## Runtime contracts (exact APIs)

### Runtime note object (created by the session from map notes)
`{ id, t, lane, row, hand, dir, chain, state: 'incoming'|'cut'|'missed'|'bad', judgedAt: number|null,
   score: number|null, quality: string|null }`

### Blade (a touch / mouse trail)
`{ id, side: 'L'|'R', active: boolean, points: [ { x, y, t } ] }` — x,y CSS px relative to the stage
(top-left of viewport), `t` in **song seconds**. `side` = which half of the screen the touch started
in. Keep ~250 ms of points.

### Swipe segment (input → session)
`{ bladeId, side, x0, y0, t0, x1, y1, t1, dirX, dirY, speed }` — consecutive pointer samples (use
coalesced events when available), times in song seconds, `dirX/dirY` = unit vector of the blade
displacement over the last `HIT.DIR_SMOOTH_MS`, `speed` px/s over the same span.

### Projector (renderer → session; CSS px; valid after `resize`)
```js
projector = {
  slot(lane, row) -> { x, y },          // screen center of the slot ON THE HIT PLANE
  project(lane, row, z) -> { x, y, scale }, // screen center of a note at world z (scale 1 at hit plane)
  radius,                                // hit-circle radius px = max(HIT.MIN_RADIUS_PX, HIT.RADIUS_FACTOR * min(laneSpacingPx,rowSpacingPx))
  laneSpacingPx, rowSpacingPx,
}
```

### Renderer — `js/render/index.js`
```js
export function createRenderer({ glCanvas, fxCanvas, settings }) // returns renderer
renderer.resize(cssW, cssH, dpr, box?)   // the glass; box { w, h } = the player's screen on it when it lies turned (js/view.js)
renderer.beginTurn(); renderer.turn(k, rollDeg)   // portrait ↔ landscape as a movement, see "Turning the phone"
renderer.setQuality('high' | 'low')
renderer.setSong(id | null)              // menus: the setting of this song (js/render/worlds.js); null = the first screen
renderer.setBlock('full' | 'outline')    // settings: filled blocks (default) or hollow ones that fill when a cut counts
renderer.setScene('menu' | 'game')       // menu = attract-mode tunnel behind the UI
renderer.loadMap(map)                    // beats/downbeats/sections/events for env sync; clears notes/fx
renderer.rewind(map)                     // practice: the same chart from an earlier point
renderer.menu.shade(a) / .draw(cube) / .cut(x, y, dx, dy, color)   // the cube to cut in the menus (js/render/menucube.js)
renderer.getProjector()                  // see above
renderer.frame(fs)                       // once per animation frame: update + draw WebGL + fx canvas
renderer.noteCut(note, info)             // info { dirX, dirY, x, y, score, quality }
renderer.noteMissed(note)
renderer.noteBadCut(note, info)
renderer.flash(kind)                     // 'fail' | 'finish' | 'start' (optional visual pulses)
renderer.getStats()                      // { fps, quality }
```
`fs` (FrameState) = `{ now (performance ms), dt (s), songTime (s, may be negative during lead-in),
leadTime, notes: Note[] (incoming + just judged), blades: Blade[], levels: { bass, mid, high, rms }
(0..1, live from an AnalyserNode, zeros in menu if silent), combo, multiplier, energy, paused }`.
In `menu` scene `notes` is empty and `songTime` is a free-running clock.

### UI — `js/ui/index.js`
`createUI(root, handlers, features)`; handlers and methods are described at the top of each in the file itself. How it fits together:
- The menus find their own way (tabs, back, all albums, settings); `js/main.js` hears `onScreen(name, before)` and moves game and music accordingly.
  `ui.setCatalog({ songs, albums })` once, then `ui.setData({ songId, diffId, best, settings })` whenever something changes.
- Pages: `start.js` (loading, start, languages), `albums.js` (albums, all albums, campaign, the tabs on top: a row that scrolls, the last word half hidden on a phone), `marathon.js`, `practice.js`, `settings.js`, `endscreens.js` (pause, results, fail).
- `cut.js`: a page puts `<div class="slot" data-dir="R|D">` inside a `.go` area; the finger may start anywhere in that area. The renderer draws the cube there:
  every frame `ui.menuFrame(dt, clock)` gives `{ cube, shade, blades }`. The tunnel is darkened with `shade`, never with a page background (the cube is in the canvas).
- Lists scroll with `data-scroll="y"` or `"x"` (`scroll.js`): without it nothing scrolls. Words: `say(el, key)` / `t(key)`, never a literal.
- During practice (`ui.showGame({ …, drill })`) the HUD is one line and "Exit"; `ui.updateDrill()` at every round.

### Marathon — `js/game/marathon.js`
All the songs in a row, one difficulty, without a stop. Rules in `MARATHON` (`js/config.js`), given to `Session` as `rules`; each song has its own session, which takes up points,
streak, multiplier and energy from the one before (`after`).
- Order and `edition`: `songs.json` → `marathon`. **A new song, or another order: raise `edition`** (the points are no longer comparable; saves and rankings go by edition).
- Energy: four notches, full at the start; a mistake empties one, about seventy cuts fill it. Multiplier x1 x2 x4 x8 x12 x16 (after 164 cuts); a mistake takes it back to x1. "No fail" does not count here.
- `perfectScore(notes)`: every note cut with 100 points and never a mistake.
- Change of song (`mixPoints`, `AudioEngine.mix`): the old song leaves on the first beat of a bar after its last note (or on a nearer beat, if its music ends before), the next one comes in on
  the first beat of a bar at least 1.75 s before its first note. The mix is made 1 s ahead; from then on the clock of the audio counts in the next song, and `songNow` in `js/main.js` turns it back until the change.
- The next song is downloaded and decoded 5 s into the one before; if it is late, the player waits (no notes) and it comes in on the first bar once it is ready.
- Stopping from the pause ends the run and keeps its points. The ten best runs of each difficulty are saved (`storage.addRun`).
- To try it: `?autoplay=1&from=5&short=12` (from the fifth song on, only the last 12 s of notes of each) and `__pt.marathon('hard')`; such runs are not saved.

### Practice — `js/game/practice.js`
Pure logic: bars, quick parts, weak spot, rounds (`createDrill`). A round is a new `Session` with `{ noFail, rate, from, to, hand }` over `audio.play(buffer, { offset, leadIn, rate })`.
Song time always runs in song seconds; `input.setRate(rate)` keeps the speed of a swipe real. Mistakes per bar of whole songs are kept by `storage.addErrors`.

### Turning the phone — `js/view.js`, `js/ui/glide.js`
One mechanism for every screen, also the ones still to come. `js/view.js` is the only place that knows the size of the glass, the
player's upright screen on it ("the box") and how far a turn is (`k` 0 → 1, `roll` in degrees). Everything else works in the
coordinates of the box: interface, notes, blades (`view.toBox` maps a finger). `resize()` in `js/main.js` is the only entry: it runs
when the window, the density, the borders or `PT_VIEW` change, and does nothing when none did.
- In the **browser** the page is turned by the browser: the glass changes shape, `roll` stays 0.
- In the **app** the page never turns: the app holds the web view still and says where up is (`window.PT_VIEW` + event `ptview`,
  `js/native.js`); the game turns its own picture. No drawing buffer is made again, so there is no hiccup.
- The scene goes from one layout to the other by mixing the few numbers a layout is made of (`fitGrid`, `mixGrid`, `buildLayout`).
- The interface: the new layout is in place at once, then `glide.js` draws each piece where it was and brings it home. It finds the
  pieces by itself. Rules for new screens: sizes in `cqw / cqh / cqmin / cqmax` or px, conditions with `@container ui (…)`, never
  `vw / vh` or `@media (orientation)`; borders from `--sa-*`; a pointer position along a control from `alongWidth()` (`js/ui/dom.js`);
  a list that scrolls has `data-scroll` (when the screen lies turned `js/ui/scroll.js` moves it, browsers cannot);
  a screen that places things with JS offers `layout()` and is listed in `ui.fit`; `data-glide` on a piece that must move in another way.
  Words of a painted box go in an element of their own (else they squash with it). A piece that shows in one shape only is hidden with
  `opacity` and `position: absolute`, not with `display` (else it cannot fade out). Same colours and same number of lines in both shapes.
- In iOS the window turns by itself in 0.3 s and nothing can switch that off: the web view turns back together with it
  (`viewWillTransition`), and the blur iOS puts at the edges of scrolling pages is off (`makeWebView`).
  The edges of the window still show, black, while they pass over the glass. From one landscape to the other they go round clockwise in
  0.6 s: the picture must go with them (`halfEase` in `js/view.js`), never the other way.
- To look at it: launch the app with `-turn 3` (Debug), or turn the phone.

### Core
- `js/audio.js` — `AudioEngine`: `unlock()` (inside a user gesture: create/resume context, play a
  silent buffer, `navigator.audioSession.type = 'playback'` when available so the iPhone silent
  switch does not mute the game), `fetchSong(url, onProgress)`, `decode(arrayBuffer)` (with Safari
  callback-form fallback), `play(buffer, { leadIn, offset, rate })`, `pause()`, `resume()`, `stop()`,
  `songTime()` (smooth, monotonic, compensated by `outputLatency|baseLatency` and the user offset),
  `perfToSongTime(perfMs)`, `levels()` (AnalyserNode → bass/mid/high/rms 0..1),
  `playPreview(buffer, start, dur, { rate })`, `sfx('cut' | 'tick')`, `failEffect()` (pitch/rate ramp down + fade).
  `hit()`: the faint, low blow of a block that is cut (setting `hitSound` off / light / strong): one sound for all blocks, at the moment of the cut and never moved onto the beat; its level follows the music of that moment; none when the sound arrives > 140 ms late (wireless headphones).
- `js/input.js` — pointer events on the stage (touch-action none, preventDefault), blades + segments.
- `js/game/session.js` — **pure logic, no DOM, no Three.js** (unit-testable in Node).
- `js/game/autoplay.js` — `?autoplay=1` bot that injects synthetic swipes into the real input
  pipeline (so hit detection, trails and fx are exercised).
- `js/storage.js` — localStorage (try/catch everywhere; Safari private mode).
- `js/native.js` — bridge to the phone app (`app/ios`): vibration on cuts, screen awake, second copy of the saves. No-op in a browser.
- `js/main.js` — boot, state machine, game loop, wiring of renderer + UI + audio + input + session.
- Debug: `?debug=1` overlay (fps, songTime, latency); `window.__pt` handle for automated tests:
  `{ state(), screen, startSong(songId, diffId), session, renderer, audio }`.

## Gameplay rules (numbers live in `js/config.js`)
- Note z: `noteZ(t - songTime, leadTime)` (constant speed; since 1.9.0 z = `WORLD.HIT_Z` = -1.54 at its time, on the beat: a little farther than the glass, z = 0, where the hit circles are).
- Near the edges of the window a cut says EARLY or LATE (`info.word`) in place of its points (`SCORING.WORD_FROM`); a wrong swipe in the first 15 % of windowEarly does nothing (`HIT.BAD_CUT_EARLY`).
- Judging window: `[t - windowEarly, t + windowLate]`. A note still `incoming` after `t + windowLate`
  is a **miss**.
- A segment cuts a note when (all true):
  1. segment intersects the hit circle (radius `projector.radius`) around the slot center on the hit
     plane **or** around the note's current projected center;
  2. the time at the intersection (interpolated between t0 and t1) is inside the window;
  3. blade speed ≥ `HIT.MIN_SWIPE_SPEED`;
  4. angle between swipe direction and `DIRS[dir]` ≤ `HIT.DIR_TOLERANCE_DEG` (ANY: always).
  One segment may cut several notes (chains, stacks, doubles touched by the same thumb).
- **Bad cut**: inside the window, the segment passes within `BAD_CUT_CORE × radius` of the center
  with angle error ≥ `BAD_CUT_MIN_DEG` → note state `bad`. Angles in between are ignored (no
  penalty; the note can still be cut correctly).
- Swiping on empty space never costs anything. Swipes before the window are ignored.
- Cut score (0–100) = timing (60) + angle (25) + centering (15) per `SCORING`.
- Multiplier: levels ×1/×2/×4/×8, step thresholds `MULT_STEP`; a cut adds `PROGRESS_GOOD_CUT` if
  score ≥ `GOOD_CUT_SCORE` else `PROGRESS_WEAK_CUT`. Miss / bad cut → combo = 0, multiplier drops one
  level, progress = 0. Points = cutScore × multiplier.
- Accuracy % = Σ cut scores / (100 × judged notes). Rank from final accuracy (`SCORING.RANKS`).
- Energy: `ENERGY` constants; 0 → fail (unless settings.noFail).
- Song ends at `max(lastNote.t + windowLate, musicEnd) + PLAY.END_PAD` → results.
- Lead-in: notes are already flying for `PLAY.LEAD_IN` s before audio starts (songTime negative).

## Visual direction
- Since 1.8.0 (docs/TEMI.md): flat geometric figures in one colour at a time behind black lanes. The setting changes place with the song (`where` in
  `worlds.js`: far, walls, slant, behind, plain, rise) and tells the drop; nothing comes at the player except one light touch at the drop (`blow.js`). No bloom.
  Files: `worlds.js` (colours, figures and direction of each song), `figures.js` (the figures), `scenery.js` (draws them), `blow.js`, `block.js`/`notes.js`, `cuts.js`, `flat.js`.
- Notes: cubes with rounded corners, flat; white arrow on the face toward the camera (a low, wide chevron along the side where the cut starts, never a full triangle: too close to Beat Saber); dot notes show a white circle.
  Colour with `cutCue`: dark → full, and the rim turns yellow (left) or mint (right) when a cut counts. Notes must be readable (arrow direction recognizable)
  ≥ 0.8 s before the hit on Facile and ≥ 0.6 s on Difficile on an 844×390 screen — a non-physical
  size boost for far notes is allowed.
- Chains: head has the big arrow, links are smaller with small chevrons, connected by a glowing
  ribbon so they read as one gesture.
- Cut: note splits into two halves along the swipe line, halves fly apart and spin, sparks in the hot
  color, small floating cut score (number only) colored by quality. Miss: note dims to gray-red and
  passes. Bad cut: shatter + small ✕.
- Cut: one ribbon on the fx canvas along the player's own swipe, made a little longer and wider, the same size for ever (`POWER` in `cuts.js`).
- Screen layout of the hit grid (outer edges of the note boxes at the hit plane):
  landscape — ≈ 50–60 % of viewport width, ≈ 58–64 % of height, centered horizontally, vertically
  centered a little below the middle, clear of the HUD insets; portrait — ≈ 90 % of width, lower
  half. Lane/row spacing may differ (cells don't have to be square); note box ≈ 0.8 × min spacing.
  A very subtle frame/brackets marks the hit plane region.
- Vanishing point ABOVE the grid in both orientations (landscape since 1.2.4: 10 % of the grid height above its top edge, always
  below the HUD): the note that comes later stands higher on the screen. Portrait is approved as it is: do not touch it.
- 60 fps on iPhone: pooled objects, few draw calls, DPR ≤ 2 (high) / 1.25 (low), `auto` quality downgrades if frames are slow.

## UI text
`js/lang/en.js` is the reference: every other language has the same keys and `{holes}` (`tests/i18n.mjs`). Add a word there first, then in all the languages; short, no jargon.
The first start shows the warning about the flashes once (`flash.*`, `storage.isWarned()`); one line of it stays on the first screen.
After changing a `boot.*` text run `node tools/boot_text.mjs`. First-play hint (once): animated thumb + "slice in the direction of the arrow". No "rotate your phone" hint.

## Testing conventions
- Serve with `python3 -m http.server <port>` from the project root. Ports: integration 8100, core
  8101, render 8102, UI 8103, map/analysis 8104.
- Playwright (preinstalled, `require('playwright')`, don't reinstall): Chromium with
  `args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']`,
  iPhone-like context `{ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true,
  deviceScaleFactor: 1 }`. Screenshots you only inspect yourself: deviceScaleFactor 1.
- Put scratch files in the session's scratch folder, not the repo.
