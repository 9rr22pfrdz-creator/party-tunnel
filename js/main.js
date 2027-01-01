// Party Tunnel — boot, state machine, game loop. Wires renderer + UI + audio + input + session.
//
// Query flags (testing):
//   ?debug=1                 overlay with fps, song time, latency, judged notes
//   ?autoplay=1              bot plays through the real input pipeline (scores are not saved)
//   ?song=synthwave&diff=expert&autostart=1   skip the menus (needs an autoplay-allowed
//                            browser, otherwise the first tap on the title starts the song);
//                            diff = easy | normal | hard | expert
//   ?map=dev/test-map.json   use this chart for whatever song is started
//   ?nopreview=1             no music in the menus
//   ?lang=ja                 this language, without remembering it
//   ?open=practice           start on this page: albums | grid | campaign | marathon | settings | langs | practice
//   ?from=5&short=12         marathon: from the fifth song on, only the last 12 seconds of notes of each one (not saved)
// window.__pt = { state(), screen, startSong(songId, diffId), marathon(diffId), session, renderer, audio, ... }

import { PLAY, COLOR_SHIFT, MARATHON, DIFFICULTY, DIFFICULTY_ORDER, VERSION } from './config.js';
import { AudioEngine } from './audio.js';
import { createInput } from './input.js';
import { createView } from './view.js';
import { reducedMotion, fmtTime } from './ui/dom.js';
import { loadLang, matchLang, pickLang, t } from './i18n.js';
import { createStorage } from './storage.js';
import { NATIVE, createHaptics, nativeBackup, playing } from './native.js';
import { Session } from './game/session.js';
import { createAutoplay } from './game/autoplay.js';
import { createAssets } from './game/assets.js';
import { cleanAlbums, cleanCatalog, checkMap, pickDifficulty, pickSong } from './game/catalog.js';
import { createRun, marathonSongs, mixPoints, nextBar, shorten } from './game/marathon.js';
import { barsOf, createDrill, quickParts, waveOf, weakPart } from './game/practice.js';

const Q = new URLSearchParams(location.search);
const FLAGS = {
  debug: Q.get('debug') === '1',
  autoplay: Q.get('autoplay') === '1',
  autostart: Q.get('autostart') === '1',
  song: Q.get('song'),
  diff: Q.get('diff'),
  map: Q.get('map'),
  noPreview: Q.get('nopreview') === '1',
  lang: matchLang(Q.get('lang')),
  open: Q.get('open'),
  from: Math.max(1, Number(Q.get('from')) || 1),
  short: Number(Q.get('short')) || 0,
};

const RESUME_COUNTDOWN_S = 1.5;      // 3-2-1 after "Riprendi"
const FAIL_SCREEN_DELAY_MS = 1750;   // fail effect before the fail screen
const RESULTS_DELAY_MS = 900;        // finish flash before the results
const TUTORIAL_MAX_MS = 6500;        // the tutorial never holds the song longer than this
const BOOT_MAPS_MAX_MS = 5000;       // the title never waits longer than this for the first charts
const FLY_MS = 260;                  // the page of the menus flies past before the song appears
const DRILL_END_MS = 700;            // practice without repeating: from the last bar back to the page
const NEXT_AFTER_MS = 5000;          // marathon: into a song, the next one starts to load
const NEXT_RETRY_MS = 2500;          // ... and again after this, when the connection fails
const PREVIEW_CALM_MS = 260;         // practice: the music follows the stretch once the finger rests
const PREVIEW_MAX_S = 30;            // of a long stretch only the beginning is heard, over and over
const EMPTY = Object.freeze([]);

// ---- singletons -------------------------------------------------------------------
const storage = createStorage(undefined, nativeBackup);
let settings = storage.getSettings();
const haptics = createHaptics();
haptics.setLevel(settings.haptics);
const audio = new AudioEngine({ volume: settings.volume, offsetMs: settings.audioOffsetMs, hitSound: settings.hitSound });

let ui = null;
let renderer = null;
let input = null;
let stage = null;
let catalog = [];                    // the songs, album after album
let albums = [];
let plan = null;                      // of the marathon: { marathon: { edition, songs } } as songs.json says
let selSong = null;
let selDiff = DIFFICULTY_ORDER[0];
let phase = 'boot';                  // boot | title | menu (every other page) | starting | tutorial | playing | paused |
                                     // countdown | failing | finishing | results | fail | error
let game = null;                     // { song, diffId, map, buffer, session, drill (practice) | null, autoplay, songTime, started }
                                     // marathon: also run, points (where this song comes in and leaves), nextId, next, mix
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
let nextTimer = 0;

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

function songById(id) { return catalog.find((s) => s.id === id) || null; }

const playable = (id) => (DIFFICULTY[id] ? id : DIFFICULTY_ORDER[0]);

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
  fatalEl.appendChild(el('div', { fontSize: 'clamp(18px, 4.6cqmin, 30px)', fontWeight: '700' }, message));
  if (detail) fatalEl.appendChild(el('div', { fontFamily: 'Outfit, system-ui, sans-serif', fontSize: '14px', opacity: '0.6', maxWidth: '520px' }, detail));
  const btn = el('button', {
    font: `700 16px ${FONT_DISPLAY}`, color: '#0a0316', background: '#fff', border: '0', borderRadius: '16px', padding: '14px 30px', cursor: 'pointer',
  }, t('tryAgain'));
  btn.addEventListener('click', () => location.reload());
  fatalEl.appendChild(btn);
  uiRoot().appendChild(fatalEl);
}

let toastEl = null, toastTimer = 0;
function showToast(message, ms = 3200) {
  if (!toastEl) {
    toastEl = el('div', {
      position: 'absolute', left: '50%', top: 'max(14px, var(--sa-t))', transform: 'translate(-50%, -12px)',
      zIndex: '90', padding: '11px 18px', borderRadius: '16px', background: 'rgba(11,6,32,0.95)', color: '#fff',
      font: '600 15px/1.3 Outfit, system-ui, sans-serif', pointerEvents: 'none', opacity: '0', textAlign: 'center',
      transition: 'opacity .25s ease, transform .25s ease', width: 'max-content', maxWidth: '88cqw',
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
  canWarm: () => phase === 'menu',         // never decode the neighbours while a song is played
  isPinned: (id) => !!game && (game.song.id === id || game.nextId === id),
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
// iOS Safari's edge swipe (or the browser back button) must not throw the player out of the game: an extra history entry is
// pushed (inside a touch, so the browser keeps it) and popping it is one step back: pause in a song, the page before in the menus.
function armBackTrap() {
  if (NATIVE) return;                        // the app has no back gesture
  try { if (!history.state || history.state.pt !== 'game') history.pushState({ pt: 'game' }, ''); } catch (e) { /* ignore */ }
}

// ---- wake lock ------------------------------------------------------------------------
let wakeLock = null, lockWanted = false, lockAsked = false;
async function acquireWakeLock() {
  if (NATIVE) { playing(true); return; }
  lockWanted = true;
  if (wakeLock || lockAsked || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  lockAsked = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!lockWanted) { lock.release(); return; }
    wakeLock = lock;
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
  } catch (e) { /* not allowed / unsupported */ } finally { lockAsked = false; }
}
function releaseWakeLock() {
  if (NATIVE) { playing(false); return; }
  lockWanted = false;
  const l = wakeLock;
  wakeLock = null;
  if (l) { try { l.release(); } catch (e) { /* ignore */ } }
}

// ---- screens -------------------------------------------------------------------------
const GAME_PHASES = new Set(['tutorial', 'playing', 'paused', 'countdown', 'failing', 'finishing']);

function goTitle() {
  phase = 'title';
  safe(() => renderer.setScene('menu'));
  safe(() => renderer.setSong(null));
  ui.showTitle(!storage.isWarned() && !FLAGS.autostart);
}

/** Give up a song that is still loading: it must not start by itself later. */
function cancelStart() {
  startToken++;
  if (phase !== 'starting') return;
  phase = 'menu';
  releaseWakeLock();
  ui.setWaiting(false);
}

/** The menus, on the tab used last or on this page. */
function enterMenu(name) {
  cancelStart();
  ui.setData({ songId: selSong, diffId: selDiff, best: storage.getBest() });
  const before = ui.screen;
  ui.showMenu(name);
  if (ui.screen === before) onScreen(before, null);      // it never left (a song that did not load): the music starts again
}

/** Another page is in front (the menus find their way by themselves): the game leaves, the music follows. */
function onScreen(name, before) {
  if ((name === 'results' || name === 'fail') && before === 'practice') { clearTimeout(previewTimer); previewToken++; stopMusic(0.4); }
  if (name === 'game' || name === 'loading' || name === 'results' || name === 'fail' || name === 'runend') return;
  if (name === 'title') { phase = 'title'; return; }
  if (name === 'langs') return;                            // over the first screen or over the settings: nothing changes
  if (phase !== 'menu') {
    clearTimers();
    hideCountdown();
    if (game) stopGame();
    releaseWakeLock();
    phase = 'menu';
    safe(() => renderer.setScene('menu'));
    safe(() => renderer.setSong(selSong));
  }
  if (name === 'practice') previewStretch(0);
  else if (name !== 'settings' || before !== 'langs') startPreview(selSong);
}

// ---- music in the menus ------------------------------------------------------------------
let previewOf = null;                         // what is sounding: song, or song + stretch
let previewTimer = 0;

function startPreview(songId) {
  clearTimeout(previewTimer);
  const song = songById(songId);
  if (!song) return;
  const pv = song.preview || {};
  playMusic(song, song.id, (buf) => [Number.isFinite(pv.start) ? pv.start : buf.duration * 0.33, Number.isFinite(pv.duration) ? pv.duration : 12, 1]);
}

/** Practice: the stretch that was chosen, at the speed that was chosen. */
function previewStretch(calmMs) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    const p = practice;
    if (!p || !p.bars || phase !== 'menu' || ui.screen !== 'practice') return;
    const a = p.bars.edges[p.from], b = p.bars.edges[p.to];
    playMusic(songById(p.songId), `${p.songId} ${p.from}-${p.to}`, () => [a, Math.min(PREVIEW_MAX_S, b - a), ui.practice.speed / 100]);
  }, calmMs);
}

function playMusic(song, key, where) {
  if (key === previewOf) return;
  const token = ++previewToken;
  if (!assets.hasBuffer(song.id)) stopMusic(0.4);          // never the music of one song with another one selected
  assets.focus(song.id, selDiff);                          // this song first, its neighbours in the background
  assets.getBuffer(song.id).then((buf) => {
    if (token !== previewToken || phase !== 'menu') return;
    if (FLAGS.noPreview) return;
    const [start, dur, rate] = where(buf);
    previewOf = key;
    audio.playPreview(buf, start, dur, { rate });
    ui.setPlaying(true);
  }, (e) => {
    if (token !== previewToken) return;
    console.error(e);
    if (phase === 'menu') showToast(t(NATIVE ? 'err.audioApp' : 'err.audioWeb'));
  });
}
function stopMusic(fade) {
  previewOf = null;
  audio.stopPreview(fade);
  ui.setPlaying(false);
}

// ---- practice --------------------------------------------------------------------------
let practice = null;                          // { songId, diffId, from, to (bars), bars, map } of the page
let missed = null;                            // where the song just played went worst: { songId, diffId, from, to }

async function openPractice(songId, diffId, weak) {
  const song = songById(songId);
  if (!song) return;
  const again = practice && practice.songId === songId && practice.bars && !weak ? practice : null;     // the same song: the stretch stays
  const p = practice = { songId, diffId, from: again ? again.from : 0, to: again ? again.to : 0, bars: again ? again.bars : null, map: null };
  const wave = assets.hasBuffer(songId) ? undefined : null;
  ui.showPractice({ songId, diffId, ...storage.getPractice(), ...(again ? { from: p.from, to: p.to, edges: p.bars.edges } : { from: 0, to: 0, waiting: true }), parts: [], weak: null, wave });
  assets.getBuffer(songId).then((buf) => { if (practice === p) ui.updatePractice({ wave: waveOf(buf, ui.waves) }); }, () => {});
  try {
    p.map = await assets.loadMap(songId, diffId);
  } catch (e) {
    console.error(e);
    if (practice === p && ui.screen === 'practice') { showToast(t('err.level')); cancelStart(); ui.back(); }
    return;
  }
  if (practice !== p) return;
  p.bars = barsOf(p.map);
  const spot = missed && missed.songId === songId && missed.diffId === diffId ? missed : weakPart(storage.getErrors(songId, diffId), p.bars.n);
  if (weak && spot) { p.from = spot.from; p.to = spot.to; }
  if (!p.to || p.to > p.bars.n) { p.from = 0; p.to = p.bars.n; }
  ui.updatePractice({ edges: p.bars.edges, parts: quickParts(p.map), weak: spot, from: p.from, to: p.to });
  if (ui.screen === 'practice') previewStretch(0);
}

function onPracticeChange(s, what) {
  if (!practice) return;
  if (what !== 'stretch') storage.setPractice({ speed: s.speed, only: s.only, loop: s.loop, auto: s.auto });
  if (what === 'speed' && previewOf !== practice.songId) safe(() => audio.setPreviewRate(s.speed / 100));
  if (what === 'stretch' && practice.bars) { practice.from = s.from; practice.to = s.to; previewStretch(PREVIEW_CALM_MS); }
}

/** Every round is a new session over the same music. */
function beginRound(clean) {
  const g = game, d = g.drill;
  g.session = d.nextSession();
  if (g.makeBot) g.autoplay = g.makeBot(g.session);
  g.songTime = d.from - d.leadIn;
  haptics.begin(g.session.notes);
  safe(() => renderer.rewind(g.map));
  input.setRate(d.rate);
  audio.play(g.buffer, { offset: d.from, leadIn: d.leadIn, rate: d.rate });
  input.drain();
  input.tracker.restamp(audio.songTime());                 // a thumb resting on the glass goes on in the new round
  if (d.round > 1 || clean) ui.updateDrill(drillLine(g, clean));
}
const drillLine = (g, clean = false) => ({ speed: g.drill.speed, only: g.drill.hand || 'A', a: fmtTime(g.drill.from), b: fmtTime(g.drill.to), lap: Math.max(1, g.drill.round), clean });

/** Out of the practice, back to its page: at the speed that was reached. */
function leaveDrill() {
  const d = game.drill;
  if (d.auto && d.speed !== storage.getPractice().speed) storage.setPractice({ speed: d.speed });
  openPractice(game.song.id, game.diffId, false);
}

function clearTimers() {
  clearTimeout(tutorialTimer); tutorialTimer = 0;
  clearTimeout(screenTimer); screenTimer = 0;
  clearTimeout(nextTimer); nextTimer = 0;
}

function safe(fn) { try { return fn(); } catch (e) { console.error(e); return undefined; } }

// ---- game flow ------------------------------------------------------------------------
/** stretch: null = the song; { speed, only, loop, auto, from, to } (bars) = practice. */
async function startSong(songId, diffId, stretch = null) {
  const song = songById(songId);
  if (!song) { showToast(t('err.song')); return false; }
  diffId = playableDiff(song, diffId);
  const token = ++startToken;
  clearTimers();
  hideCountdown();
  previewToken++;
  stopGame();
  selSong = song.id; selDiff = diffId;
  storage.setLast(selSong, selDiff);
  const fromMenu = ui.screen !== 'game';
  phase = 'starting';
  if (fromMenu) ui.setWaiting(true);
  let map, buffer;
  assets.focus(song.id, diffId);
  try {
    [map, buffer] = await withTimeout(Promise.all([assets.loadMap(song.id, diffId), assets.getBuffer(song.id), fromMenu && sleep(FLY_MS)]), 45000, 'song');
  } catch (e) {
    if (token !== startToken) return false;
    console.error(e);
    showToast(t(/map|HTTP 404/i.test(String(e && e.message)) ? 'err.level' : 'err.load'));
    enterMenu(fromMenu && ui.screen !== 'title' && ui.screen !== 'loading' ? ui.screen : 'albums');
    return false;
  }
  if (token !== startToken) return false;
  stopMusic(0.25);

  let drill = null;
  if (stretch) {
    const { edges, n } = barsOf(map), whole = !(stretch.to > 0);
    drill = createDrill({
      map, difficulty: diffId, from: edges[whole ? 0 : stretch.from], to: edges[whole ? n : stretch.to],
      hand: stretch.only === 'A' ? null : stretch.only, speed: stretch.speed, loop: stretch.loop, auto: stretch.auto,
    });
  }
  const session = drill ? new Session(map, { difficulty: diffId, noFail: true, from: drill.from, to: drill.to, hand: drill.hand }) : new Session(map, { difficulty: diffId, noFail: settings.noFail });
  game = { song, diffId, map, buffer, session, drill, autoplay: null, songTime: drill ? drill.from - drill.leadIn : -PLAY.LEAD_IN, started: false };
  input.setRate(1);
  haptics.begin(session.notes);
  if (FLAGS.autoplay) {
    game.makeBot = (s) => createAutoplay({ session: s, inject: input.inject, getProjector: () => (renderer ? renderer.getProjector() : null) });
    game.autoplay = game.makeBot(session);
  }
  openGame({ drill: drill && drillLine(game) });
  return true;
}

/** The page of the game comes up, on the song of `game`. */
function openGame(more) {
  const { song, diffId, map } = game;
  safe(() => renderer.setSong(song.id));
  safe(() => renderer.loadMap(map));
  safe(() => renderer.setScene('game'));
  input.clear();
  input.setEnabled(false);
  const showTutorial = !storage.isTutorialSeen() && !FLAGS.autoplay && !FLAGS.autostart;
  ui.showGame({ song, diffId, showTutorial, ...more });
  pushInsets();
  acquireWakeLock();
  if (showTutorial) {
    phase = 'tutorial';
    tutorialTimer = setTimeout(() => { if (phase === 'tutorial') onTutorialDone(); }, TUTORIAL_MAX_MS);
  } else {
    beginPlay();
  }
}

// ---- the marathon -----------------------------------------------------------------------
/** What the page of the marathon shows: its songs on every difficulty, and the player's best runs. */
const marathonData = () => ({ marathon: { songs: Object.fromEntries(DIFFICULTY_ORDER.map((d) => [d, marathonSongs(plan, catalog, d)])), runs: storage.getRuns(edition()) } });
const edition = () => (plan && plan.marathon && plan.marathon.edition) || 1;

async function startMarathon(diffId, { from = FLAGS.from, short = FLAGS.short } = {}) {
  for (let i = DIFFICULTY_ORDER.indexOf(diffId); i > 0 && !marathonSongs(plan, catalog, diffId).length;) diffId = DIFFICULTY_ORDER[--i];       // the closest level below that every song has
  const songs = marathonSongs(plan, catalog, diffId);
  if (!songs.length) { showToast(t('err.song')); return false; }
  const token = ++startToken;
  clearTimers();
  hideCountdown();
  previewToken++;
  stopGame();
  selDiff = diffId;
  storage.setLast(selSong, selDiff);
  const run = createRun({ songs, diffId, from: Math.min(songs.length, from) - 1 }), song = run.song, fromMenu = ui.screen !== 'game';
  phase = 'starting';
  if (fromMenu) ui.setWaiting(true);
  let map, buffer;
  assets.focus(song.id, diffId, true);
  try {
    [map, buffer] = await withTimeout(Promise.all([assets.loadMap(song.id, diffId), assets.getBuffer(song.id), fromMenu && sleep(FLY_MS)]), 45000, 'song');
  } catch (e) {
    if (token !== startToken) return false;
    console.error(e);
    showToast(t('err.load'));
    enterMenu('marathon');
    return false;
  }
  if (token !== startToken) return false;
  stopMusic(0.25);
  map = shorten(map, short);
  game = { song, diffId, map, buffer, session: run.begin(map), drill: null, run, short, points: mixPoints(map, diffId), nextId: null, next: null, mix: null, autoplay: null, songTime: -PLAY.LEAD_IN, started: false };
  if (short) game.songTime = game.points.into - 1;
  input.setRate(1);
  haptics.begin(game.session.notes);
  if (FLAGS.autoplay) {
    game.makeBot = (s) => createAutoplay({ session: s, inject: input.inject, getProjector: () => (renderer ? renderer.getProjector() : null) });
    game.autoplay = game.makeBot(game.session);
  }
  openGame({ run: { index: run.index, of: run.n } });
  loadNext();
  return true;
}

/** The song after this one: downloaded and decoded while this one plays. */
function loadNext(tries = 0) {
  const g = game, song = g && g.run && g.run.ahead();
  if (!song) return;
  g.nextId = song.id;                          // from here on nobody throws it away
  Promise.all([assets.loadMap(song.id, g.diffId), assets.getBuffer(song.id)]).then(([map, buffer]) => {
    if (game !== g || g.nextId !== song.id) return;
    map = shorten(map, g.short);
    g.next = { song, map, buffer, points: mixPoints(map, g.diffId) };
    safe(() => renderer.prepare(song.id));
  }, (e) => {
    if (game !== g || g.nextId !== song.id) return;
    console.warn('[marathon]', song.id, e);
    if (tries === 3) showToast(t('err.connection'));
    clearTimeout(nextTimer);
    nextTimer = setTimeout(() => loadNext(tries + 1), NEXT_RETRY_MS);
  });
}

/** From the clock of the music to the time of the song that is played: a moment before the change they are already two (audio.mix). */
const songNow = (g, t) => (g && g.mix ? t - g.mix.into + g.mix.out : t);

/** The change of song: got ready about a second ahead; if the next song was not there in time, on the first bar once it is. */
function mixAhead(g) {
  if (g.mix || !g.next || g.songTime < g.points.out - MARATHON.AHEAD_S) return;
  const out = g.songTime < g.points.out - 0.3 ? g.points.out : nextBar(g.map, g.songTime + 0.6), into = g.next.points.into;
  if (audio.mix(g.next.buffer, { out, into, bpm: g.map.bpm })) g.mix = { out, into };
}

/** The beat of the change: from here on it is the next song. */
function goOn() {
  const g = game, n = g.next;
  g.run.step();
  Object.assign(g, { song: n.song, map: n.map, buffer: n.buffer, points: n.points, session: g.run.begin(n.map), nextId: null, next: null, mix: null });
  g.songTime = audio.songTime();
  if (g.makeBot) g.autoplay = g.makeBot(g.session);
  haptics.begin(g.session.notes);
  haptics.sample();
  safe(() => renderer.goOn(g.map));
  safe(() => renderer.flash('next'));
  input.drain();
  input.tracker.restamp(g.songTime);
  assets.focus(g.song.id, g.diffId, true);
  ui.nextSong({ song: g.song, index: g.run.index, of: g.run.n });
  clearTimeout(nextTimer);
  nextTimer = setTimeout(loadNext, NEXT_AFTER_MS);
}

/** It is over: out of energy, after the last song, or because the player stopped here. */
function closeRun() {
  const g = game, r = g.run.results(g.songTime);
  r.newRecord = false;
  if (r.score > 0 && !FLAGS.autoplay && !g.short && FLAGS.from === 1) {
    try { r.newRecord = storage.addRun(edition(), g.diffId, r).newRecord; } catch (e) { console.error(e); }
  }
  g.results = r;
  ui.setData(marathonData());
  if (r.newRecord) haptics.party();
  return r;
}
function showRunEnd() {
  const g = game;
  phase = 'results';
  audio.stop();
  releaseWakeLock();
  ui.showRunEnd({ ...g.results, song: g.song, index: g.run.index, diffId: g.diffId });
  safe(() => renderer.setScene('menu'));
}

function beginPlay() {
  if (!game) return;
  clearTimeout(tutorialTimer); tutorialTimer = 0;
  if ((document.visibilityState === 'hidden' || window.PT_AWAY) && game.drill) { leaveDrill(); return; }
  if (document.visibilityState === 'hidden' || window.PT_AWAY) { phase = 'paused'; releaseWakeLock(); ui.showPause(); return; }
  game.started = true;
  armBackTrap();
  frameTimes.length = 0; slowSince = 0;
  if (game.drill) beginRound(false);
  else if (game.short) audio.play(game.buffer, { offset: game.points.into, leadIn: 1 });
  else audio.play(game.buffer, { leadIn: PLAY.LEAD_IN });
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
  if (game.drill) {                         // practice has no pause: its page is one
    if (!GAME_PHASES.has(phase)) return false;
    leaveDrill();
    return true;
  }
  if (phase === 'playing' || phase === 'countdown') {
    const t = songNow(game, audio.pause()); // also cancels a pending resume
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
  g.songTime = audio.state === 'playing' ? songNow(g, audio.songTime()) : g.songTime;
  audio.failEffect(1.6);
  haptics.fail();
  input.setEnabled(false);
  safe(() => renderer.flash('fail'));
  if (g.run) closeRun();
  clearTimeout(screenTimer);
  screenTimer = setTimeout(() => {
    if (game !== g || phase !== 'failing') return;
    if (g.run) { showRunEnd(); return; }
    phase = 'fail';
    audio.stop();
    releaseWakeLock();
    ui.showFail({ song: g.song, diffId: g.diffId, progress: g.session.progressAt(g.songTime), weak: worst(g) });
    safe(() => renderer.setScene('menu'));
  }, FAIL_SCREEN_DELAY_MS);
}

/** Where this song went worst, for "practise it" at the end; the mistakes are also remembered. */
function worst(g) {
  const bars = barsOf(g.map), errors = g.session.errorsByBar(bars), w = weakPart(errors, bars.n);
  if (!FLAGS.autoplay) safe(() => storage.addErrors(g.song.id, g.diffId, errors));
  missed = w && { songId: g.song.id, diffId: g.diffId, ...w };
  return w && { a: fmtTime(bars.edges[w.from]), b: fmtTime(bars.edges[w.to]) };
}

function onRound() {
  const g = game, r = g.drill.done(g.session);
  if (r.again) { beginRound(r.clean); return; }
  phase = 'finishing';
  input.setEnabled(false);
  if (r.clean) ui.updateDrill(drillLine(g, true));
  clearTimeout(screenTimer);
  screenTimer = setTimeout(() => { if (game === g && phase === 'finishing') leaveDrill(); }, DRILL_END_MS);
}

function onFinish() {
  const g = game;
  if (g.drill) { onRound(); return; }
  if (g.run && !g.run.last) return;                        // the next song is late: the marathon goes on when it comes
  phase = 'finishing';
  input.setEnabled(false);
  safe(() => renderer.flash('finish'));
  if (g.run) {
    closeRun();
    clearTimeout(screenTimer);
    screenTimer = setTimeout(() => { if (game === g && phase === 'finishing') showRunEnd(); }, RESULTS_DELAY_MS);
    return;
  }
  const r = g.session.results();
  let newRecord = false;
  if (!FLAGS.autoplay) {
    try { newRecord = storage.recordResult(g.song.id, g.diffId, r).newRecord; } catch (e) { console.error(e); }
  }
  g.results = { ...r, newRecord };
  ui.setData({ best: storage.getBest() });
  if (newRecord || r.fullCombo) haptics.party();
  clearTimeout(screenTimer);
  screenTimer = setTimeout(() => {
    if (game !== g || phase !== 'finishing') return;
    phase = 'results';
    audio.stop();
    releaseWakeLock();
    ui.showResults({
      song: g.song, diffId: g.diffId, score: r.score, accuracy: r.accuracy, rank: r.rank, maxCombo: r.maxCombo,
      hits: r.hits, misses: r.misses, badCuts: r.badCuts, total: r.total, fullCombo: r.fullCombo, newRecord, weak: worst(g),
    });
    safe(() => renderer.setScene('menu'));
  }, RESULTS_DELAY_MS);
}

function handleEvent(ev) {
  switch (ev.type) {
    case 'cut': haptics.cut(ev.note, ev.info.quality); safe(() => audio.hit()); safe(() => renderer.noteCut(ev.note, ev.info)); break;
    case 'bad': haptics.bad(); safe(() => renderer.noteBadCut(ev.note, ev.info)); break;
    case 'miss': safe(() => renderer.noteMissed(ev.note)); break;
    case 'fail': onFail(); break;
    case 'finish': onFinish(); break;
    default: break;
  }
}

// ---- main loop ------------------------------------------------------------------------
const fsGame = { now: 0, dt: 0, songTime: 0, leadTime: 2, colorShift: COLOR_SHIFT, early: 0.2, notes: EMPTY, blades: EMPTY, levels: null, combo: 0, multiplier: 1, energy: 0.5, rate: 1, paused: false };
const fsMenu = { now: 0, dt: 0, songTime: 0, leadTime: 2, colorShift: COLOR_SHIFT, early: 0.2, notes: EMPTY, blades: EMPTY, levels: null, combo: 0, multiplier: 1, energy: 0.5, rate: 1, paused: false };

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
  if (phase === 'playing') songTime = songNow(g, audio.songTime());
  else songTime = g.songTime;
  g.songTime = songTime;
  if (g.run && phase === 'playing') {
    mixAhead(g);
    if (g.mix && songTime >= g.mix.out) { goOn(); songTime = g.songTime; }
  }
  const s = g.session;
  const projector = renderer ? renderer.getProjector() : null;
  if (phase === 'playing') {
    if (g.autoplay) g.autoplay.update(songTime);
    const segs = input.drain();
    const events = s.update(songTime, segs, projector);
    for (let i = 0; i < events.length; i++) handleEvent(events[i]);
    trackPerformance(now, dt);
    if (g.session !== s) return;             // practice: the next round has begun, drawn from the next frame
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
  fs.early = s.windowEarly;
  fs.notes = s.visibleNotes(g.songTime);
  fs.blades = input.blades(g.songTime);
  fs.rate = g.drill ? g.drill.rate : 1;
  fs.levels = audio.levels();
  fs.combo = s.combo;
  fs.multiplier = s.multiplier;
  fs.energy = s.energy;
  fs.paused = phase === 'paused' || phase === 'countdown';
  if (renderer) renderer.frame(fs);
  const hud = s.hud(g.songTime);
  if (g.run) hud.progress = (g.run.index + hud.progress) / g.run.n;
  ui.updateHUD(hud);
  updateDebug(now, g.songTime);
}

function menuFrame(now, dt) {
  menuClock += dt;
  const fs = fsMenu;
  fs.now = now;
  fs.dt = dt;
  fs.songTime = menuClock;
  const lv = fs.levels = audio.levels();
  const m = ui.menuFrame(dt, menuClock);
  fs.blades = m.blades;
  if (renderer) {
    renderer.menu.shade(m.shade);
    renderer.menu.draw(Object.assign(m.cube, { beat: lv ? Math.min(1, Math.max(0, (lv.bass || 0) - 0.35) * 1.6) : 0, now: menuClock, dt }));
    renderer.frame(fs);
  }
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
    if (game && GAME_PHASES.has(phase)) { if (phase !== 'paused') pauseGame('back'); }
    else if (ui && phase !== 'boot' && phase !== 'error') ui.back();
    if (game || (ui && ui.canBack)) armBackTrap();
  });
  audio.onInterrupt = () => pauseGame('audio-interrupted');

  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', () => { scheduleResize(); setTimeout(resize, 600); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleResize);
  window.addEventListener('ptview', resize);                 // the app: the phone was turned
  // The cut that starts the game happens with the finger still down, where browsers do not let the sound begin: it does as soon as it lifts.
  const wake = () => {
    audio.unlock();
    if (ui && ui.canBack && !game) armBackTrap();
  };
  for (const k of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(k, wake, { passive: true, capture: true });
}

// ---- UI handlers -----------------------------------------------------------------------
const handlers = {
  onScreen,
  onStart() {
    audio.unlock();
    if (phase !== 'title') return;
    if (autostartPending) { autostartPending = false; startSong(selSong, selDiff); return; }
    enterMenu();
  },
  onSelectSong(id) {
    const song = songById(id);
    if (!song) return;
    audio.unlock();
    selSong = id;
    storage.setLast(selSong, selDiff);
    if (phase !== 'menu') return;                    // "next song" at the end: the page comes in a moment
    safe(() => renderer.setSong(song.id));
    startPreview(id);
  },
  onSelectDifficulty(id) {
    if (!DIFFICULTY[id]) return;
    selDiff = id;
    storage.setLast(selSong, selDiff);
    if (songById(selSong)) assets.loadMap(selSong, id).catch(() => {});   // reported when it is played
  },
  onPlay(songId, diffId) {
    audio.unlock();                          // in the gesture: the song itself starts after loading
    acquireWakeLock();
    if (phase === 'starting' || game && GAME_PHASES.has(phase)) return;
    startSong(songId || selSong, diffId || selDiff);
  },
  onMarathon(diffId) {
    audio.unlock();
    acquireWakeLock();
    if (phase === 'starting' || game && GAME_PHASES.has(phase)) return;
    startMarathon(playable(diffId));
  },
  onOpenPractice(songId, diffId, weak) { if (!weak) missed = null; openPractice(songId, diffId, weak); },
  onPracticeChange,
  onDrill(s) {
    audio.unlock();
    acquireWakeLock();
    if (phase !== 'menu' || !practice) return;
    startSong(practice.songId, practice.diffId, practice.bars ? s : { ...s, from: 0, to: 0 });   // chart not here yet: the whole song
  },
  onExit() { if (game && game.drill) leaveDrill(); },
  onCancelWait() {
    const screen = ui.screen;
    cancelStart();
    enterMenu(screen === 'results' || screen === 'fail' || screen === 'loading' ? 'albums' : screen);
  },
  onNext() {
    const next = catalog[(catalog.findIndex((s) => s.id === selSong) + 1) % catalog.length];
    ui.select(next.id, playableDiff(next, selDiff));
    enterMenu('albums');
  },
  onCut(x, y, dx, dy, color) {
    safe(() => renderer.menu.cut(x, y, dx, dy, color));
    safe(() => audio.sfx('cut'));
    haptics.sample();
  },
  onTick() { safe(() => audio.sfx('tick')); },
  async onLanguage(code) {
    const got = await loadLang(code);
    if (got !== code) { if (got) showToast(t(NATIVE ? 'tryAgain' : 'err.connection')); return; }     // null: another one was chosen meanwhile
    settings = storage.saveSettings({ lang: code });
    ui.speak();
    setTimeout(() => { if (ui.screen === 'langs') ui.back(); }, 320);    // seen, then back where the player was
  },
  onPause() { pauseGame('button'); },
  onResume() { resumeGame(); },
  onRestart() {
    audio.unlock();
    acquireWakeLock();
    armBackTrap();
    if (!game) { enterMenu('albums'); return; }
    if (game.run) { closeRun(); startMarathon(game.diffId); return; }
    startSong(game.song.id, game.diffId);
  },
  onMenu() {
    audio.unlock();
    if (game && game.run) {                  // a marathon ends where the player stops: the points count
      if (closeRun().score > 0) showRunEnd(); else enterMenu('marathon');
      return;
    }
    enterMenu('albums');
  },
  onSettings(patch) {
    if (!patch || typeof patch !== 'object') return;
    settings = storage.saveSettings(patch);
    if ('volume' in patch) audio.setVolume(settings.volume);
    if ('audioOffsetMs' in patch) audio.setOffsetMs(settings.audioOffsetMs);
    if ('quality' in patch) applyQuality();
    if ('block' in patch) safe(() => renderer.setBlock(settings.block));
    if ('noFail' in patch && game && !game.run) game.session.setNoFail(settings.noFail);
    if ('hitSound' in patch) { audio.unlock(); audio.setHitSound(settings.hitSound); audio.hitSample(); }
    if ('haptics' in patch) { haptics.setLevel(settings.haptics); haptics.sample(); }
  },
  onWarned() { storage.setWarned(); },
  onTutorialDone() { onTutorialDone(); },
};

// ---- boot ----------------------------------------------------------------------------
async function boot() {
  const { gl, fx, root } = setupDom();
  installLifecycle();

  try {
    await withTimeout(loadLang(FLAGS.lang || pickLang(settings.lang, (NATIVE && NATIVE.langs) || navigator.languages || [navigator.language])), 15000, 'lang');
  } catch (e) {
    console.error(e);
    if (window.__ptBootFail) window.__ptBootFail(window.PT_BOOT.now[1]);
    return;
  }

  // UI first: it owns the loading screen.
  try {
    const mod = await withTimeout(import('./ui/index.js'), 15000, 'ui');
    ui = mod.createUI(root, handlers, { haptics: haptics.available, edgeBack: !!NATIVE });
    ui.setData({ settings });
  } catch (e) {
    showFatal(t('err.start'), String(e && e.message || e));
    return;
  }
  resize();
  ui.showLoading(0.05);

  input = createInput(stage, { toSongTime: (perfMs) => songNow(game, audio.perfToSongTime(perfMs)), view });

  try {
    const mod = await withTimeout(import('./render/index.js'), 20000, 'render');
    ui.showLoading(0.25);
    renderer = mod.createRenderer({ glCanvas: gl, fxCanvas: fx, settings });
  } catch (e) {
    showFatal(t('err.graphics'), String(e && e.message || e));
    return;
  }
  applyQuality();
  scheduleResize();
  safe(() => renderer.setScene('menu'));
  safe(() => renderer.setSong(null));
  requestAnimationFrame(frame);
  ui.showLoading(0.35);

  try {
    const cat = await fetchJSON('songs.json');
    catalog = cleanCatalog(cat, { keepUnplayable: !!FLAGS.map });
    if (!catalog.length) throw new Error('empty catalog');
    albums = cleanAlbums(cat, catalog);
    plan = cat;
    catalog = albums.flatMap((a) => a.songs).map(songById);
  } catch (e) {
    console.error('[catalog]', e);
    showFatal(t('err.songs'), t(NATIVE ? 'err.reopen' : 'err.connection'));
    return;
  }
  ui.showLoading(0.5);

  // Saves may name songs / difficulties of an older release: old results are forgotten, the last
  // selection falls back to something playable.
  storage.pruneBest(catalog.map((s) => s.id), DIFFICULTY_ORDER);
  const last = storage.getLast();
  selSong = pickSong(catalog, FLAGS.song, last && last.songId);
  selDiff = playableDiff(songById(selSong), DIFFICULTY[FLAGS.diff] ? FLAGS.diff : last && last.diffId);
  ui.setCatalog({ songs: catalog, albums });
  ui.setData({ songId: selSong, diffId: selDiff, best: storage.getBest(), ...marathonData() });
  if (FLAGS.song && selSong !== FLAGS.song) { console.warn('[flags] unknown song', FLAGS.song); autostartPending = false; }

  // Only the selected song is needed to start: its charts are awaited here (its audio downloads
  // at the same time), everything else loads later in the background — see game/assets.js.
  assets.setCatalog(catalog);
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
      startSong(selSong, selDiff);
      return;
    }
  }
  goTitle();
  if (FLAGS.open === 'practice') { enterMenu('albums'); openPractice(selSong, selDiff); }
  else if (['albums', 'grid', 'campaign', 'marathon', 'settings', 'langs'].includes(FLAGS.open)) enterMenu(FLAGS.open);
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
      drill: g && g.drill ? { round: g.drill.round, speed: g.drill.speed, from: g.drill.from, to: g.drill.to, hand: g.drill.hand } : null,
      run: g && g.run ? { index: g.run.index, of: g.run.n, perfect: g.run.perfect, points: g.points, next: g.next && g.next.song.id, mix: g.mix } : null,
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
  marathon(diffId, o) { audio.unlock(); return startMarathon(playable(diffId || selDiff), o); },
  get session() { return game ? game.session : null; },
  get renderer() { return renderer; },
  get audio() { return audio; },
  get input() { return input; },
  get ui() { return ui; },
  get storage() { return storage; },
  pause: () => pauseGame('api'),
  resume: () => resumeGame(),
  menu: () => handlers.onMenu(),
  practice: (songId, diffId) => { selSong = songId || selSong; selDiff = diffId || selDiff; ui.practiceBack('albums'); return openPractice(selSong, selDiff, false); },
};

boot().catch((e) => showFatal(t('err.unexpected'), String(e && e.message || e)));
