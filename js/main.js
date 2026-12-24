// Party Tunnel — boot, state machine, game loop. Wires renderer + UI + audio + input + session.
//
// Query flags (testing):
//   ?debug=1                 overlay with fps, song time, latency, judged notes
//   ?autoplay=1              bot plays through the real input pipeline (scores are not saved)
//   ?song=synthwave&diff=expert&autostart=1   skip title/select (needs an autoplay-allowed
//                            browser, otherwise the first tap on the title starts the song);
//                            diff = easy | normal | hard | expert
//   ?map=dev/test-map.json   use this chart for whatever song is started
//   ?nopreview=1             no music on the select screen
// window.__pt = { state(), screen, startSong(songId, diffId), session, renderer, audio, ... }

import { PLAY, COLOR_SHIFT, DIFFICULTY, DIFFICULTY_ORDER, LEGACY_CATALOG, VERSION } from './config.js';   // LEGACY-SHELF: LEGACY_CATALOG
import { AudioEngine } from './audio.js';
import { createInput } from './input.js';
import { createView } from './view.js';
import { reducedMotion } from './ui/dom.js';
import { createStorage } from './storage.js';
import { NATIVE, createHaptics, nativeBackup, playing } from './native.js';
import { Session } from './game/session.js';
import { createAutoplay } from './game/autoplay.js';
import { createAssets } from './game/assets.js';
import { cleanCatalog, checkMap, pickDifficulty, pickSong } from './game/catalog.js';
import { createShelf, knownSongIds, legacySongs } from './game/shelf.js';   // LEGACY-SHELF

const Q = new URLSearchParams(location.search);
const FLAGS = {
  debug: Q.get('debug') === '1',
  autoplay: Q.get('autoplay') === '1',
  autostart: Q.get('autostart') === '1',
  song: Q.get('song'),
  diff: Q.get('diff'),
  map: Q.get('map'),
  noPreview: Q.get('nopreview') === '1',
};

const RESUME_COUNTDOWN_S = 1.5;      // 3-2-1 after "Riprendi"
const FAIL_SCREEN_DELAY_MS = 1750;   // fail effect before the fail screen
const RESULTS_DELAY_MS = 900;        // finish flash before the results
const TUTORIAL_MAX_MS = 6500;        // the tutorial never holds the song longer than this
const BOOT_MAPS_MAX_MS = 5000;       // the title never waits longer than this for the first charts
const BOOT_LEGACY_MAX_MS = 2500;     // LEGACY-SHELF: nor longer than this, after songs.json, for the old catalog
const EMPTY = Object.freeze([]);

// ---- singletons -------------------------------------------------------------------
const storage = createStorage(undefined, nativeBackup);
let settings = storage.getSettings();
const haptics = createHaptics();
haptics.setLevel(settings.haptics);
const OLD_CATALOG = NATIVE ? null : LEGACY_CATALOG;   // LEGACY-SHELF: the app has no old songs
const audio = new AudioEngine({ volume: settings.volume, offsetMs: settings.audioOffsetMs });

let ui = null;
let renderer = null;
let input = null;
let stage = null;
let catalog = [];                    // songs.json songs
let oldSongs = [];                   // LEGACY-SHELF: legacy/catalog.json songs ([] = not available)
let shelf = null;                    // LEGACY-SHELF: which of the two lists is shown (null = no button)
let selSong = null;
let selDiff = DIFFICULTY_ORDER[0];
let phase = 'boot';                  // boot | title | select | starting | tutorial | playing | paused |
                                     // countdown | failing | finishing | results | fail | error
let game = null;                     // { song, diffId, map, buffer, session, autoplay, songTime, started }
let startToken = 0;
let previewToken = 0;
let autostartPending = FLAGS.autostart && !!FLAGS.song;
let effectiveQuality = 'high';
let qualityLocked = false;           // auto quality already downgraded
let lastFrameNow = 0;
let menuClock = 0;
const frameTimes = [];
let slowSince = 0;
let fps = 60;
let fpsAcc = 0, fpsFrames = 0, fpsStamp = 0;
let errorLogStamp = 0;
let countdownEnd = 0;
let tutorialTimer = 0;
let screenTimer = 0;

// ---- small helpers -----------------------------------------------------------------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function withTimeout(promise, ms, label) {
  let t = 0;
  return Promise.race([
    promise,
    new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`timeout: ${label}`)), ms); }),
  ]).finally(() => clearTimeout(t));
}

async function fetchJSON(url, timeoutMs = 12000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => ctrl && ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-cache', signal: ctrl ? ctrl.signal : undefined });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

function songById(id) { return catalog.find((s) => s.id === id) || oldSongs.find((s) => s.id === id) || null; }   // LEGACY-SHELF: oldSongs

/** A difficulty that can really be played on this song (?map= replaces the chart of any). */
function playableDiff(song, wanted) {
  return FLAGS.map && DIFFICULTY[wanted] ? wanted : pickDifficulty(song, wanted);
}

// ---- DOM: stage, overlays owned by main (error, toast, countdown, debug) -----------
function el(tag, style, text) {
  const e = document.createElement(tag);
  if (style) Object.assign(e.style, style);
  if (text != null) e.textContent = text;
  return e;
}

function setupDom() {
  stage = document.getElementById('stage');
  if (!stage) {
    stage = el('div');
    stage.id = 'stage';
    document.body.prepend(stage);
  }
  let gl = document.getElementById('gl');
  if (!gl) { gl = document.createElement('canvas'); gl.id = 'gl'; stage.appendChild(gl); }
  let fx = document.getElementById('fx');
  if (!fx) { fx = document.createElement('canvas'); fx.id = 'fx'; stage.appendChild(fx); }
  let root = document.getElementById('ui');
  if (!root) { root = el('div'); root.id = 'ui'; document.body.appendChild(root); }
  return { gl, fx, root };
}

/** Everything the player sees goes in here: it is what turns with the phone. */
const uiRoot = () => document.getElementById('ui') || document.body;

const FONT_DISPLAY = "'Unbounded', 'Outfit', system-ui, -apple-system, sans-serif";

let fatalEl = null;
function showFatal(message, detail) {
  phase = 'error';
  console.error('[party-tunnel]', message, detail || '');
  if (fatalEl) fatalEl.remove();
  fatalEl = el('div', {
    position: 'absolute', inset: '0', zIndex: '100', display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: '18px', padding: '24px', textAlign: 'center',
    background: 'radial-gradient(ellipse at 50% 45%, rgba(123,44,255,0.22), rgba(5,1,13,0.96) 70%)',
    color: '#fff', fontFamily: FONT_DISPLAY, pointerEvents: 'auto', touchAction: 'manipulation',
  });
  fatalEl.setAttribute('role', 'alert');
  fatalEl.appendChild(el('div', { fontSize: 'clamp(18px, 4.6cqmin, 30px)', fontWeight: '700', letterSpacing: '0.04em', textShadow: '0 0 18px #ff2ec4' }, message));
  if (detail) fatalEl.appendChild(el('div', { fontFamily: 'Outfit, system-ui, sans-serif', fontSize: '14px', opacity: '0.6', maxWidth: '520px' }, detail));
  const btn = el('button', {
    font: `700 16px ${FONT_DISPLAY}`, color: '#05010d', background: 'linear-gradient(90deg,#ff2ec4,#00e5ff)',
    border: '0', borderRadius: '999px', padding: '14px 34px', letterSpacing: '0.08em', cursor: 'pointer',
  }, 'RIPROVA');
  btn.addEventListener('click', () => location.reload());
  fatalEl.appendChild(btn);
  uiRoot().appendChild(fatalEl);
}

let toastEl = null, toastTimer = 0;
function showToast(message, ms = 3200) {
  if (!toastEl) {
    toastEl = el('div', {
      position: 'absolute', left: '50%', top: 'max(14px, var(--sa-t))', transform: 'translate(-50%, -12px)',
      zIndex: '90', padding: '10px 18px', borderRadius: '999px', background: 'rgba(20,6,40,0.92)',
      border: '1px solid rgba(255,46,196,0.55)', boxShadow: '0 0 24px rgba(255,46,196,0.35)', color: '#fff',
      font: `600 14px ${FONT_DISPLAY}`, letterSpacing: '0.03em', pointerEvents: 'none', opacity: '0',
      transition: 'opacity .25s ease, transform .25s ease', whiteSpace: 'nowrap', maxWidth: '92cqw', overflow: 'hidden', textOverflow: 'ellipsis',
    });
    toastEl.setAttribute('role', 'status');
    uiRoot().appendChild(toastEl);
  }
  toastEl.textContent = message;
  requestAnimationFrame(() => { toastEl.style.opacity = '1'; toastEl.style.transform = 'translate(-50%, 0)'; });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; toastEl.style.transform = 'translate(-50%, -12px)'; }, ms);
}

let countdownEl = null;
function showCountdown(seconds) {
  hideCountdown();
  countdownEl = el('div', {
    position: 'absolute', inset: '0', zIndex: '40', display: 'flex', alignItems: 'center', justifyContent: 'center',
    pointerEvents: 'none', color: '#fff', font: `800 clamp(64px, 26cqmin, 200px) ${FONT_DISPLAY}`,
    textShadow: '0 0 28px #ff2ec4, 0 0 60px #7b2cff', fontVariantNumeric: 'tabular-nums',
  });
  uiRoot().appendChild(countdownEl);
  const n = 3, step = (seconds * 1000) / n;
  const node = countdownEl;
  for (let i = 0; i < n; i++) {
    setTimeout(() => {
      if (countdownEl !== node) return;
      node.textContent = String(n - i);
      if (node.animate) {
        node.animate([{ transform: 'scale(1.35)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.25 },
          { transform: 'scale(0.9)', opacity: 0 }], { duration: step, easing: 'ease-out', fill: 'forwards' });
      }
    }, i * step);
  }
}
function hideCountdown() { if (countdownEl) { countdownEl.remove(); countdownEl = null; } }

let debugEl = null, debugStamp = 0;
function updateDebug(now, songTime) {
  if (!FLAGS.debug) return;
  if (!debugEl) {
    debugEl = el('pre', {
      position: 'absolute', left: '6px', bottom: '6px', zIndex: '95', margin: '0', padding: '6px 8px',
      background: 'rgba(0,0,0,0.6)', color: '#9dff1f', font: '11px/1.35 ui-monospace, Menlo, monospace',
      pointerEvents: 'none', borderRadius: '6px', whiteSpace: 'pre',
    });
    uiRoot().appendChild(debugEl);
  }
  if (now - debugStamp < 200) return;
  debugStamp = now;
  const lat = audio.latencyInfo();
  const f = (v, d = 3) => (v == null ? '—' : Number(v).toFixed(d));
  const s = game && game.session;
  const rs = renderer && typeof renderer.getStats === 'function' ? renderer.getStats() : null;
  debugEl.textContent = [
    `v${VERSION}  ${phase}  fps ${fps.toFixed(0)}${rs ? ` (r ${f(rs.fps, 0)} ${rs.quality})` : ''}  q ${effectiveQuality}`,
    `t ${f(songTime)}  ctx ${audio.contextState} ${audio.state}`,
    `lat out ${f(lat.output)} base ${f(lat.base)} used ${f(lat.used)} off ${f(lat.offset)}`,
    s ? `judged ${s.judged}/${s.total}  hit ${s.hits} miss ${s.misses} bad ${s.badCuts}  x${s.multiplier} c${s.combo}` : 'no session',
    `input ev ${input ? input.eventCount : 0}${FLAGS.autoplay ? '  AUTOPLAY' : ''}`,
  ].join('\n');
}

// ---- song assets (policy in game/assets.js) --------------------------------------------
const saveData = !!(navigator.connection && navigator.connection.saveData);
const assets = createAssets({
  fetchBytes: (url, { signal, onProgress }) => audio.fetchSong(url, onProgress, { signal }),
  decode: (bytes) => audio.decode(bytes),
  fetchMap(song, diffId) {
    const d = song.difficulties.find((x) => x.id === diffId);
    const url = FLAGS.map || (d && d.map);
    if (!url) return Promise.reject(new Error(`no map for ${song.id}:${diffId}`));
    return fetchJSON(url).then((m) => checkMap(m, diffId));
  },
  canWarm: () => phase === 'select',         // never decode the neighbours while a song is played
  isPinned: (id) => !!game && game.song.id === id,
  onBackgroundError: (id, what, e) => console.warn('[preload]', id, what, String((e && e.message) || e)),
  preload: saveData || FLAGS.map ? { allUpTo: 0, radius: 0 } : {},
});

// ---- quality / resize ---------------------------------------------------------------
function dprCap() { return effectiveQuality === 'low' ? 1.25 : 2; }

function applyQuality() {
  const q = settings.quality;
  const target = q === 'low' ? 'low' : q === 'high' ? 'high' : (qualityLocked ? 'low' : 'high');
  if (q !== 'auto') qualityLocked = false;
  if (target !== effectiveQuality || !applyQuality.done) {
    effectiveQuality = target;
    applyQuality.done = true;
    try { renderer && renderer.setQuality(target); } catch (e) { console.error(e); }
    resize();
  }
}

/** Borders to keep free (notch, home bar), as the player sees them: [top, right, bottom, left]. */
const SAFE_VARS = ['--sa-t', '--sa-r', '--sa-b', '--sa-l'];
let safeProbe = null;
function readSafeArea() {
  if (window.PT_VIEW) return window.PT_VIEW.insets.map((v) => `${Math.round(v)}px`);
  const css = document.documentElement.style;
  const kept = SAFE_VARS.map((n) => css.getPropertyValue(n));
  if (!safeProbe) {
    safeProbe = el('div', { position: 'fixed', visibility: 'hidden', pointerEvents: 'none', padding: SAFE_VARS.map((n) => `var(${n})`).join(' ') });
    document.body.appendChild(safeProbe);
  }
  for (const n of SAFE_VARS) css.removeProperty(n);          // what the browser says now, under the values written by us
  const cs = getComputedStyle(safeProbe);
  const now = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft];
  SAFE_VARS.forEach((n, i) => { if (kept[i]) css.setProperty(n, kept[i]); });
  return now;
}

/**
 * The size, the density or the direction of the screen may have changed: everything takes its new shape together, once. From
 * portrait to landscape it is a movement (js/view.js): scene and interface start from what is on the screen now.
 */
const view = createView();
let shape = '', borders = '';
function resize() {
  if (!stage || !ui) return;
  const vv = window.visualViewport;
  const app = window.PT_VIEW;                      // the size and the direction together, from the app
  const w = Math.max(1, Math.round(app ? app.glass[0] : stage.clientWidth || (vv ? vv.width : window.innerWidth)));
  const h = Math.max(1, Math.round(app ? app.glass[1] : stage.clientHeight || (vv ? vv.height : window.innerHeight)));
  const angle = app ? app.angle : 0;
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap());
  const safeArea = readSafeArea();
  const next = [w, h, angle, dpr, safeArea, !!renderer].join();
  if (next === shape) return;
  shape = next;
  const seen = running && document.visibilityState === 'visible' && !window.PT_AWAY && !reducedMotion();
  const change = view.set({ w, h, angle, other: borders !== safeArea.join() }, seen), turning = change === 'turn';
  borders = safeArea.join();
  if (change !== 'same') {
    if (turning) { frameTimes.length = 0; slowSince = 0; }
    if (input && change !== 'late') input.reshape();
    safe(() => ui.fit(view, () => {
      SAFE_VARS.forEach((n, i) => document.documentElement.style.setProperty(n, safeArea[i]));
    }, turning, change === 'late'));
    if (input) input.refresh();
  }
  if (!renderer) return;
  if (turning) safe(() => renderer.beginTurn());
  safe(() => renderer.resize(w, h, dpr, view));
  pushInsets();
  safe(() => renderer.turn(view.k, view.roll));
}

/** The renderer keeps the hit grid clear of the HUD band. */
function pushInsets() { if (renderer && ui) safe(() => renderer.setInsets(ui.getHUDInsets())); }

function turnFrame(dt) {
  view.step(dt);
  ui.turn(view);
  if (renderer) renderer.turn(view.k, view.roll);
}

let resizeTimer = 0;
function scheduleResize() {
  resize();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(resize, 260);   // iOS reports final sizes late after rotation
}

/** Auto quality: downgrade once if gameplay frames are consistently slow. */
function trackPerformance(now, dt) {
  if (settings.quality !== 'auto' || qualityLocked || phase !== 'playing' || !game) return;
  if (!game.session || game.songTime < 1.5) { slowSince = 0; frameTimes.length = 0; return; }
  frameTimes.push(dt);
  if (frameTimes.length > 90) frameTimes.shift();
  if (frameTimes.length < 90) return;
  let s = 0;
  for (const v of frameTimes) s += v;
  const avgFps = frameTimes.length / s;
  if (avgFps < 47) {
    if (!slowSince) slowSince = now;
    else if (now - slowSince > 2500) {
      qualityLocked = true;
      frameTimes.length = 0;
      applyQuality();
    }
  } else slowSince = 0;
}

// ---- back-swipe trap ----------------------------------------------------------------
// iOS Safari's edge swipe (or the browser back button) must not throw the player out of a
// song: an extra history entry is pushed when a song is launched (inside the tap, so the
// browser keeps it) and popping it only pauses the game.
function armBackTrap() {
  if (NATIVE) return;                        // the app has no back gesture
  try { if (!history.state || history.state.pt !== 'game') history.pushState({ pt: 'game' }, ''); } catch (e) { /* ignore */ }
}

// ---- wake lock ------------------------------------------------------------------------
let wakeLock = null;
async function acquireWakeLock() {
  if (NATIVE) { playing(true); return; }
  try {
    if (wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    const lock = await navigator.wakeLock.request('screen');
    wakeLock = lock;
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
  } catch (e) { /* not allowed / unsupported */ }
}
function releaseWakeLock() {
  if (NATIVE) { playing(false); return; }
  const l = wakeLock;
  wakeLock = null;
  if (l) { try { l.release(); } catch (e) { /* ignore */ } }
}

// ---- screens -------------------------------------------------------------------------
function selectData() {
  return {
    songs: shelf ? shelf.songs : catalog, shelf: shelf && { open: shelf.open },     // LEGACY-SHELF: just `songs: catalog`
    selectedSongId: selSong, selectedDiff: selDiff, best: storage.getBest(), settings: { ...settings },
  };
}

/** LEGACY-SHELF: show the old songs or the main list, with the song and difficulty that belong to it. */
function showShelf(open) {
  if (shelf) ({ songId: selSong, diffId: selDiff } = shelf.show(open, { songId: selSong, diffId: selDiff }));
}

function goTitle() {
  phase = 'title';
  safe(() => renderer.setScene('menu'));
  safe(() => renderer.setTheme(null));
  ui.showTitle();
}

/** Give up a song that is still loading: it must not start by itself later. */
function cancelStart() {
  startToken++;
  if (phase === 'starting') { phase = 'select'; releaseWakeLock(); }
}

function enterSelect() {
  cancelStart();
  phase = 'select';
  clearTimers();
  hideCountdown();
  releaseWakeLock();
  if (input) input.setEnabled(false);
  const song = songById(selSong) || catalog[0];
  safe(() => renderer.setScene('menu'));
  safe(() => renderer.setTheme(song ? song.theme || null : null));
  ui.showSelect(selectData());
  startPreview(selSong);
}

function startPreview(songId) {
  const token = ++previewToken;
  const song = songById(songId);
  if (!song) return;
  const ready = assets.hasBuffer(songId);
  ui.setPreparing(!ready);
  if (!ready) audio.stopPreview(0.4);        // never the music of one song with another one selected
  assets.focus(songId, selDiff);             // this song first, its neighbours in the background
  assets.getBuffer(songId).then((buf) => {
    if (token !== previewToken || phase !== 'select') return;
    ui.setPreparing(false);
    if (!FLAGS.noPreview) {
      const pv = song.preview || {};
      audio.playPreview(buf, Number.isFinite(pv.start) ? pv.start : buf.duration * 0.33, Number.isFinite(pv.duration) ? pv.duration : 12);
    }
  }, (e) => {
    if (token !== previewToken) return;
    console.error(e);
    ui.setPreparing(false);
    if (phase === 'select') showToast(NATIVE ? 'Audio non disponibile, riprova' : 'Audio non disponibile, controlla la connessione');
  });
}

function clearTimers() {
  clearTimeout(tutorialTimer); tutorialTimer = 0;
  clearTimeout(screenTimer); screenTimer = 0;
}

function safe(fn) { try { return fn(); } catch (e) { console.error(e); return undefined; } }

// ---- game flow ------------------------------------------------------------------------
async function startSong(songId, diffId) {
  const song = songById(songId);
  if (!song) { showToast('Brano non trovato'); return false; }
  diffId = playableDiff(song, diffId);
  const token = ++startToken;
  clearTimers();
  hideCountdown();
  previewToken++;
  stopGame();
  showShelf(!!shelf && shelf.has(song.id));       // LEGACY-SHELF: "Menu" goes back to the list of this song
  selSong = song.id; selDiff = diffId;
  storage.setLast(selSong, selDiff, shelf && shelf.main);   // LEGACY-SHELF: shelf.main
  phase = 'starting';
  if (ui.screen === 'select') ui.setPreparing(true);
  let map, buffer;
  assets.focus(song.id, diffId);
  try {
    [map, buffer] = await withTimeout(Promise.all([assets.loadMap(song.id, diffId), assets.getBuffer(song.id)]), 45000, 'song');
  } catch (e) {
    if (token !== startToken) return false;
    console.error(e);
    ui.setPreparing(false);
    showToast(/map|mappa|HTTP 404/i.test(String(e && e.message)) ? 'Livello non disponibile' : 'Impossibile caricare il brano');
    if (ui.screen === 'select') { phase = 'select'; releaseWakeLock(); startPreview(selSong); }
    else enterSelect();
    return false;
  }
  if (token !== startToken) return false;
  audio.stopPreview(0.25);

  const session = new Session(map, { difficulty: diffId, noFail: settings.noFail });
  game = { song, diffId, map, buffer, session, autoplay: null, songTime: -PLAY.LEAD_IN, started: false };
  haptics.begin(session.notes);
  if (FLAGS.autoplay) {
    game.autoplay = createAutoplay({ session, inject: input.inject, getProjector: () => (renderer ? renderer.getProjector() : null) });
  }
  safe(() => renderer.setTheme(song.theme || null));
  safe(() => renderer.loadMap(map));
  safe(() => renderer.setScene('game'));
  input.clear();
  input.setEnabled(false);
  const showTutorial = !storage.isTutorialSeen() && !FLAGS.autoplay && !FLAGS.autostart;
  ui.showGame({ song, diffId, showTutorial });
  pushInsets();
  acquireWakeLock();
  if (showTutorial) {
    phase = 'tutorial';
    tutorialTimer = setTimeout(() => { if (phase === 'tutorial') onTutorialDone(); }, TUTORIAL_MAX_MS);
  } else {
    beginPlay();
  }
  return true;
}

function beginPlay() {
  if (!game) return;
  clearTimeout(tutorialTimer); tutorialTimer = 0;
  if (document.visibilityState === 'hidden' || window.PT_AWAY) { phase = 'paused'; releaseWakeLock(); ui.showPause(); return; }
  game.started = true;
  game.songTime = -PLAY.LEAD_IN;
  armBackTrap();
  frameTimes.length = 0; slowSince = 0;
  audio.play(game.buffer, { leadIn: PLAY.LEAD_IN });
  phase = 'playing';
  input.setEnabled(true);
  safe(() => renderer.flash('start'));
}

function onTutorialDone() {
  storage.setTutorialSeen(true);
  if (phase === 'tutorial') beginPlay();
}

/** Tear down the running song (keeps the renderer scene as is). */
function stopGame() {
  if (input) { input.setEnabled(false); input.clear(); }
  audio.stop();
  game = null;
}

function pauseGame(reason) {
  if (!game) return false;
  if (phase === 'playing' || phase === 'countdown') {
    const t = audio.pause();                // also cancels a pending resume
    if (game.started && phase === 'playing') game.songTime = t;
  } else if (phase !== 'tutorial') {
    return false;
  }
  clearTimeout(tutorialTimer); tutorialTimer = 0;
  hideCountdown();
  phase = 'paused';
  releaseWakeLock();                        // a forgotten pause must not keep the screen on
  input.setEnabled(false);
  input.clear();
  ui.showPause();
  if (FLAGS.debug) console.info('[pause]', reason || '');
  return true;
}

function resumeGame() {
  if (phase !== 'paused' || !game) return;
  audio.unlock();                           // inside the tap: iOS lets the context run again
  acquireWakeLock();
  ui.hidePause();
  phase = 'countdown';
  countdownEnd = performance.now() + RESUME_COUNTDOWN_S * 1000;
  showCountdown(RESUME_COUNTDOWN_S);
  input.arm();                              // thumbs may already wait on the glass when the song goes on
  if (!game.started) return;                // paused during the tutorial: beginPlay() after the countdown
  const g = game;
  audio.resume({ delay: RESUME_COUNTDOWN_S }).then((ok) => {
    if (game !== g || phase !== 'countdown') return;
    if (!ok) {                              // the context refused to run: ask for another tap
      hideCountdown();
      phase = 'paused';
      releaseWakeLock();
      input.setEnabled(false);
      ui.showPause();
    }
  });
}

function finishCountdown() {
  if (!game) { hideCountdown(); return; }
  if (game.started && audio.state !== 'playing') {   // context still waking up: wait a little more
    countdownEnd = performance.now() + 100;
    return;
  }
  hideCountdown();
  if (!game.started) { beginPlay(); return; }
  phase = 'playing';
  input.setEnabled(true);
}

function onFail() {
  const g = game;
  phase = 'failing';
  g.songTime = audio.state === 'playing' ? audio.songTime() : g.songTime;
  audio.failEffect(1.6);
  haptics.fail();
  input.setEnabled(false);
  safe(() => renderer.flash('fail'));
  clearTimeout(screenTimer);
  screenTimer = setTimeout(() => {
    if (game !== g || phase !== 'failing') return;
    phase = 'fail';
    audio.stop();
    releaseWakeLock();
    ui.showFail({ song: g.song, diffId: g.diffId, progress: g.session.progressAt(g.songTime) });
    safe(() => renderer.setScene('menu'));
  }, FAIL_SCREEN_DELAY_MS);
}

function onFinish() {
  const g = game;
  phase = 'finishing';
  input.setEnabled(false);
  safe(() => renderer.flash('finish'));
  const r = g.session.results();
  let newRecord = false;
  if (!FLAGS.autoplay) {
    try { newRecord = storage.recordResult(g.song.id, g.diffId, r).newRecord; } catch (e) { console.error(e); }
  }
  g.results = { ...r, newRecord };
  if (newRecord || r.fullCombo) haptics.party();
  clearTimeout(screenTimer);
  screenTimer = setTimeout(() => {
    if (game !== g || phase !== 'finishing') return;
    phase = 'results';
    audio.stop();
    releaseWakeLock();
    ui.showResults({
      song: g.song, diffId: g.diffId, score: r.score, accuracy: r.accuracy, rank: r.rank, maxCombo: r.maxCombo,
      hits: r.hits, misses: r.misses, badCuts: r.badCuts, total: r.total, fullCombo: r.fullCombo, newRecord,
    });
    safe(() => renderer.setScene('menu'));
  }, RESULTS_DELAY_MS);
}

function handleEvent(ev) {
  switch (ev.type) {
    case 'cut': haptics.cut(ev.note, ev.info.quality); safe(() => renderer.noteCut(ev.note, ev.info)); break;
    case 'bad': haptics.bad(); safe(() => renderer.noteBadCut(ev.note, ev.info)); break;
    case 'miss': safe(() => renderer.noteMissed(ev.note)); break;
    case 'fail': onFail(); break;
    case 'finish': onFinish(); break;
    default: break;
  }
}

// ---- main loop ------------------------------------------------------------------------
const fsGame = { now: 0, dt: 0, songTime: 0, leadTime: 2, colorShift: COLOR_SHIFT.START, notes: EMPTY, blades: EMPTY, levels: null, combo: 0, multiplier: 1, energy: 0.5, paused: false };
const fsMenu = { now: 0, dt: 0, songTime: 0, leadTime: 2, colorShift: COLOR_SHIFT.START, notes: EMPTY, blades: EMPTY, levels: null, combo: 0, multiplier: 1, energy: 0.5, paused: false };
const GAME_PHASES = new Set(['tutorial', 'playing', 'paused', 'countdown', 'failing', 'finishing']);

let running = false;                         // before the first frame (loading, error) nothing can move
function frame() {
  running = true;
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = lastFrameNow ? clamp((now - lastFrameNow) / 1000, 0, 0.1) : 1 / 60;
  lastFrameNow = now;
  fpsAcc += dt; fpsFrames++;
  if (now - fpsStamp > 500) { fps = fpsFrames / Math.max(1e-3, fpsAcc); fpsAcc = 0; fpsFrames = 0; fpsStamp = now; }
  try {
    if (view.moving) turnFrame(dt);
    if (game && GAME_PHASES.has(phase)) gameFrame(now, dt);
    else menuFrame(now, dt);
  } catch (e) {
    if (now - errorLogStamp > 1000) { errorLogStamp = now; console.error('[frame]', e); }
  }
}

function gameFrame(now, dt) {
  const g = game;
  if (phase === 'countdown' && now >= countdownEnd) finishCountdown();
  let songTime;
  if (phase === 'playing') songTime = audio.songTime();
  else songTime = g.songTime;
  g.songTime = songTime;
  const s = g.session;
  const projector = renderer ? renderer.getProjector() : null;
  if (phase === 'playing') {
    if (g.autoplay) g.autoplay.update(songTime);
    const segs = input.drain();
    const events = s.update(songTime, segs, projector);
    for (let i = 0; i < events.length; i++) handleEvent(events[i]);
    trackPerformance(now, dt);
  } else {
    input.drain();
  }
  if (game !== g) return;                    // an event handler ended the game
  const fs = fsGame;
  fs.now = now;
  fs.dt = dt;
  fs.songTime = g.songTime;
  fs.leadTime = s.leadTime;
  fs.colorShift = s.colorShift;
  fs.notes = s.visibleNotes(g.songTime);
  fs.blades = input.blades(g.songTime);
  fs.levels = audio.levels();
  fs.combo = s.combo;
  fs.multiplier = s.multiplier;
  fs.energy = s.energy;
  fs.paused = phase === 'paused' || phase === 'countdown';
  if (renderer) renderer.frame(fs);
  ui.updateHUD(s.hud(g.songTime));
  updateDebug(now, g.songTime);
}

function menuFrame(now, dt) {
  menuClock += dt;
  const fs = fsMenu;
  fs.now = now;
  fs.dt = dt;
  fs.songTime = menuClock;
  fs.levels = audio.levels();
  if (renderer) renderer.frame(fs);
  updateDebug(now, menuClock);
}

// ---- lifecycle: visibility, focus, interruptions, resize -------------------------------
function installLifecycle() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      pauseGame('hidden');
      audio.setBackground(true);
    } else {
      audio.setBackground(false);
      if (game && phase !== 'paused' && GAME_PHASES.has(phase)) acquireWakeLock();
      lastFrameNow = 0;
      scheduleResize();
    }
  });
  window.addEventListener('pagehide', () => { pauseGame('pagehide'); audio.setBackground(true); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) { audio.setBackground(false); scheduleResize(); } });
  window.addEventListener('blur', () => pauseGame('blur'));
  window.addEventListener('popstate', () => {
    if (game && GAME_PHASES.has(phase)) { pauseGame('back'); armBackTrap(); }
  });
  audio.onInterrupt = () => pauseGame('audio-interrupted');

  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', () => { scheduleResize(); setTimeout(resize, 600); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleResize);
  window.addEventListener('ptview', resize);                 // the app: the phone was turned
}

// ---- UI handlers -----------------------------------------------------------------------
const handlers = {
  onTitleTap() {
    audio.unlock();
    if (phase !== 'title') return;
    if (autostartPending) { autostartPending = false; startSong(selSong, selDiff); return; }
    enterSelect();
  },
  onSelectSong(id) {
    const song = songById(id);
    if (!song) return;
    audio.unlock();
    selSong = id;
    selDiff = playableDiff(song, selDiff);
    if (!shelf || !shelf.open) storage.setLast(selSong, selDiff);   // LEGACY-SHELF: old songs count once played
    safe(() => renderer.setTheme(song.theme || null));
    if (phase === 'starting') cancelStart();
    if (phase === 'select') startPreview(id);
  },
  onSelectDifficulty(id) {
    if (!DIFFICULTY[id]) return;
    selDiff = id;
    if (!shelf || !shelf.open) storage.setLast(selSong, selDiff);   // LEGACY-SHELF
    if (phase === 'starting') { cancelStart(); startPreview(selSong); }
    if (songById(selSong)) assets.loadMap(selSong, id).catch(() => {});   // reported when it is played
  },
  onShelf(open) {                            // LEGACY-SHELF
    if (!shelf || (phase !== 'select' && phase !== 'starting')) return;
    audio.unlock();
    showShelf(open);
    if (!open) storage.setLast(selSong, selDiff);   // left on purpose: the next launch opens the new songs
    enterSelect();
  },
  onPlay(songId, diffId) {
    audio.unlock();                          // in the gesture: the song itself starts after loading
    acquireWakeLock();                       // requested synchronously inside the tap
    armBackTrap();
    if (phase !== 'select' && phase !== 'title') return;
    startSong(songId || selSong, diffId || selDiff);
  },
  onPause() { pauseGame('button'); },
  onResume() { resumeGame(); },
  onRestart() {
    audio.unlock();
    acquireWakeLock();
    armBackTrap();
    const g = game || lastGame();
    if (!g) { enterSelect(); return; }
    clearTimers();
    hideCountdown();
    startSong(g.song.id, g.diffId);
  },
  onMenu() {
    audio.unlock();
    clearTimers();
    hideCountdown();
    if (game) rememberGame(game);
    stopGame();
    enterSelect();
  },
  onSettings(patch) {
    if (!patch || typeof patch !== 'object') return;
    settings = storage.saveSettings(patch);
    if ('volume' in patch) audio.setVolume(settings.volume);
    if ('audioOffsetMs' in patch) audio.setOffsetMs(settings.audioOffsetMs);
    if ('quality' in patch) applyQuality();
    if ('noFail' in patch && game) game.session.setNoFail(settings.noFail);
    if ('haptics' in patch) { haptics.setLevel(settings.haptics); haptics.sample(); }
  },
  onTutorialDone() { onTutorialDone(); },
};

let remembered = null;
function rememberGame(g) { remembered = { song: g.song, diffId: g.diffId }; }
function lastGame() { return remembered; }

// ---- boot ----------------------------------------------------------------------------
async function boot() {
  const { gl, fx, root } = setupDom();
  installLifecycle();

  // UI first: it owns the loading screen.
  try {
    const mod = await withTimeout(import('./ui/index.js'), 15000, 'ui');
    ui = mod.createUI(root, handlers, { haptics: haptics.available });
  } catch (e) {
    showFatal('Impossibile avviare il gioco', String(e && e.message || e));
    return;
  }
  resize();
  ui.showLoading(0.05);

  input = createInput(stage, { toSongTime: (perfMs) => audio.perfToSongTime(perfMs), view });

  try {
    const mod = await withTimeout(import('./render/index.js'), 20000, 'render');
    ui.showLoading(0.25);
    renderer = mod.createRenderer({ glCanvas: gl, fxCanvas: fx, settings });
  } catch (e) {
    showFatal('Grafica non supportata su questo dispositivo', String(e && e.message || e));
    return;
  }
  applyQuality();
  scheduleResize();
  safe(() => renderer.setScene('menu'));
  safe(() => renderer.setTheme(null));
  requestAnimationFrame(frame);
  ui.showLoading(0.35);

  // LEGACY-SHELF: asked for together with songs.json; missing, broken or late = a game without the button
  const legacyJson = OLD_CATALOG ? fetchJSON(OLD_CATALOG).catch((e) => { console.warn('[legacy]', String(e && e.message || e)); return null; }) : null;
  try {
    const cat = await fetchJSON('songs.json');
    catalog = cleanCatalog(cat, { keepUnplayable: !!FLAGS.map });
    if (!catalog.length) throw new Error('catalogo vuoto');
  } catch (e) {
    console.error('[catalog]', e);
    showFatal('Impossibile caricare i brani', NATIVE ? 'Chiudi l’app e riaprila.' : 'Controlla la connessione e riprova.');
    return;
  }
  oldSongs = legacySongs(await withTimeout(Promise.resolve(legacyJson), BOOT_LEGACY_MAX_MS, 'legacy').catch(() => null), catalog);   // LEGACY-SHELF
  ui.showLoading(0.5);

  // Saves may name songs / difficulties of an older release: old results are forgotten, the last
  // selection falls back to something playable.
  storage.pruneBest(knownSongIds(catalog, oldSongs, !!OLD_CATALOG), DIFFICULTY_ORDER);   // LEGACY-SHELF: catalog.map((s) => s.id)
  const last = storage.getLast();
  const lastMain = (last && last.main) || last;                    // LEGACY-SHELF: just `last`
  selSong = pickSong(catalog, FLAGS.song, lastMain && lastMain.songId);
  selDiff = playableDiff(songById(selSong), DIFFICULTY[FLAGS.diff] ? FLAGS.diff : lastMain && lastMain.diffId);
  // LEGACY-SHELF: ?song=track1, or the last song played was an old one → its list opens by itself
  shelf = createShelf(catalog, oldSongs, last && last.songId);
  const old = shelf && shelf.boot(last, { songId: FLAGS.song, diffId: DIFFICULTY[FLAGS.diff] ? FLAGS.diff : null });
  if (old) ({ songId: selSong, diffId: selDiff } = old);
  if (FLAGS.song && selSong !== FLAGS.song) { console.warn('[flags] unknown song', FLAGS.song); autostartPending = false; }

  // Only the selected song is needed to start: its charts are awaited here (its audio downloads
  // at the same time), everything else loads later in the background — see game/assets.js.
  assets.setCatalog(catalog, oldSongs);                            // LEGACY-SHELF: oldSongs
  assets.focus(selSong, selDiff);
  const wanted = FLAGS.map ? [selDiff] : songById(selSong).difficulties.map((d) => d.id);
  let done = 0, waiting = true;
  await withTimeout(Promise.all(wanted.map((d) => assets.loadMap(selSong, d).catch(() => {}).then(() => {
    done++;
    if (waiting) ui.showLoading(0.5 + 0.4 * (done / wanted.length));   // a late chart must not reopen this screen
  }))), BOOT_MAPS_MAX_MS, 'maps').catch((e) => console.warn('[boot]', e.message));
  waiting = false;

  try { await withTimeout(document.fonts ? document.fonts.ready : Promise.resolve(), 2500, 'fonts'); } catch (e) { /* go on */ }
  ui.showLoading(1);
  try { audio.ensureContext(); } catch (e) { console.warn('[audio]', e); }
  await sleep(220);

  if (autostartPending) {
    const running = await withTimeout(audio.unlock(), 1500, 'unlock').catch(() => false);
    if (running) {
      autostartPending = false;
      phase = 'select';                        // startSong falls back here on errors
      startSong(selSong, selDiff);
      return;
    }
  }
  goTitle();
}

// ---- test / debug handle ---------------------------------------------------------------
window.__pt = {
  version: VERSION,
  flags: FLAGS,
  state() {
    const g = game;
    const s = g && g.session;
    return {
      phase,
      screen: ui ? ui.screen : null,
      songId: g ? g.song.id : selSong,
      diffId: g ? g.diffId : selDiff,
      shelf: shelf ? shelf.open : null,        // LEGACY-SHELF
      songTime: g ? g.songTime : null,
      audio: audio.state,
      context: audio.contextState,
      quality: effectiveQuality,
      fps,
      assets: assets.stats(),
      session: s ? {
        score: s.score, combo: s.combo, maxCombo: s.maxCombo, multiplier: s.multiplier, accuracy: s.accuracy,
        energy: s.energy, hits: s.hits, misses: s.misses, badCuts: s.badCuts, judged: s.judged, total: s.total,
        finished: s.finished, failed: s.failed,
      } : null,
      results: g && g.results ? { ...g.results } : null,
    };
  },
  get screen() { return ui ? ui.screen : phase; },
  startSong(songId, diffId) { audio.unlock(); return startSong(songId || selSong, diffId || selDiff); },
  get session() { return game ? game.session : null; },
  get renderer() { return renderer; },
  get audio() { return audio; },
  get input() { return input; },
  get ui() { return ui; },
  get storage() { return storage; },
  pause: () => pauseGame('api'),
  resume: () => resumeGame(),
  menu: () => handlers.onMenu(),
};

boot().catch((e) => showFatal('Errore imprevisto', String(e && e.message || e)));
