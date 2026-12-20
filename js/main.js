// Party Tunnel — boot, state machine, game loop. Wires renderer + UI + audio + input + session.
//
// Query flags (testing):
//   ?debug=1                 overlay with fps, song time, latency, judged notes
//   ?autoplay=1              bot plays through the real input pipeline (scores are not saved)
//   ?song=track1&diff=hard&autostart=1   skip title/select (needs an autoplay-allowed browser,
//                            otherwise the first tap on the title starts the song)
//   ?map=dev/test-map.json   use this chart for whatever song is started
//   ?nopreview=1             no music on the select screen
// window.__pt = { state(), screen, startSong(songId, diffId), session, renderer, audio, ... }

import { PLAY, DIFFICULTY, VERSION } from './config.js';
import { AudioEngine } from './audio.js';
import { createInput } from './input.js';
import { createStorage } from './storage.js';
import { Session } from './game/session.js';
import { createAutoplay } from './game/autoplay.js';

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
const MAX_DECODED = 2;               // decoded songs kept in memory (≈ 65 MB each)
const EMPTY = Object.freeze([]);

// ---- singletons -------------------------------------------------------------------
const storage = createStorage();
let settings = storage.getSettings();
const audio = new AudioEngine({ volume: settings.volume, offsetMs: settings.audioOffsetMs });

let ui = null;
let renderer = null;
let input = null;
let stage = null;
let catalog = [];                    // songs.json songs
let selSong = null;
let selDiff = 'easy';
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

function songById(id) { return catalog.find((s) => s.id === id) || null; }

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

const FONT_DISPLAY = "'Unbounded', 'Outfit', system-ui, -apple-system, sans-serif";

let fatalEl = null;
function showFatal(message, detail) {
  phase = 'error';
  console.error('[party-tunnel]', message, detail || '');
  if (fatalEl) fatalEl.remove();
  fatalEl = el('div', {
    position: 'fixed', inset: '0', zIndex: '100', display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: '18px', padding: '24px', textAlign: 'center',
    background: 'radial-gradient(ellipse at 50% 45%, rgba(123,44,255,0.22), rgba(5,1,13,0.96) 70%)',
    color: '#fff', fontFamily: FONT_DISPLAY, pointerEvents: 'auto', touchAction: 'manipulation',
  });
  fatalEl.setAttribute('role', 'alert');
  fatalEl.appendChild(el('div', { fontSize: 'clamp(18px, 4.6vmin, 30px)', fontWeight: '700', letterSpacing: '0.04em', textShadow: '0 0 18px #ff2ec4' }, message));
  if (detail) fatalEl.appendChild(el('div', { fontFamily: 'Outfit, system-ui, sans-serif', fontSize: '14px', opacity: '0.6', maxWidth: '520px' }, detail));
  const btn = el('button', {
    font: `700 16px ${FONT_DISPLAY}`, color: '#05010d', background: 'linear-gradient(90deg,#ff2ec4,#00e5ff)',
    border: '0', borderRadius: '999px', padding: '14px 34px', letterSpacing: '0.08em', cursor: 'pointer',
  }, 'RIPROVA');
  btn.addEventListener('click', () => location.reload());
  fatalEl.appendChild(btn);
  document.body.appendChild(fatalEl);
}

let toastEl = null, toastTimer = 0;
function showToast(message, ms = 3200) {
  if (!toastEl) {
    toastEl = el('div', {
      position: 'fixed', left: '50%', top: 'max(14px, env(safe-area-inset-top))', transform: 'translate(-50%, -12px)',
      zIndex: '90', padding: '10px 18px', borderRadius: '999px', background: 'rgba(20,6,40,0.92)',
      border: '1px solid rgba(255,46,196,0.55)', boxShadow: '0 0 24px rgba(255,46,196,0.35)', color: '#fff',
      font: `600 14px ${FONT_DISPLAY}`, letterSpacing: '0.03em', pointerEvents: 'none', opacity: '0',
      transition: 'opacity .25s ease, transform .25s ease', whiteSpace: 'nowrap', maxWidth: '92vw', overflow: 'hidden', textOverflow: 'ellipsis',
    });
    toastEl.setAttribute('role', 'status');
    document.body.appendChild(toastEl);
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
    position: 'fixed', inset: '0', zIndex: '40', display: 'flex', alignItems: 'center', justifyContent: 'center',
    pointerEvents: 'none', color: '#fff', font: `800 clamp(64px, 26vmin, 200px) ${FONT_DISPLAY}`,
    textShadow: '0 0 28px #ff2ec4, 0 0 60px #7b2cff', fontVariantNumeric: 'tabular-nums',
  });
  document.body.appendChild(countdownEl);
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
      position: 'fixed', left: '6px', bottom: '6px', zIndex: '95', margin: '0', padding: '6px 8px',
      background: 'rgba(0,0,0,0.6)', color: '#9dff1f', font: '11px/1.35 ui-monospace, Menlo, monospace',
      pointerEvents: 'none', borderRadius: '6px', whiteSpace: 'pre',
    });
    document.body.appendChild(debugEl);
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

// ---- song assets: download, decode, LRU ---------------------------------------------
const assets = new Map();            // songId -> { bytes: Promise<ArrayBuffer>|null, buffer, decoding, used }
let decodeChain = Promise.resolve();

function asset(id) {
  let a = assets.get(id);
  if (!a) { a = { bytes: null, buffer: null, decoding: null, used: 0 }; assets.set(id, a); }
  return a;
}

function fetchBytes(song) {
  const a = asset(song.id);
  if (!a.bytes) {
    a.bytes = audio.fetchSong(song.audio).catch((e) => { a.bytes = null; throw e; });
  }
  return a.bytes;
}

/** Decoded AudioBuffer for a song (downloads if needed; decodes one song at a time). */
function getBuffer(songId) {
  const song = songById(songId);
  if (!song) return Promise.reject(new Error(`unknown song ${songId}`));
  const a = asset(songId);
  a.used = performance.now();
  if (a.buffer) return Promise.resolve(a.buffer);
  if (a.decoding) return a.decoding;
  a.decoding = fetchBytes(song).then((bytes) => {
    const job = decodeChain.then(() => audio.decode(bytes.slice(0)));   // keep the compressed bytes
    decodeChain = job.catch(() => {});
    return job;
  }).then((buf) => {
    a.buffer = buf;
    a.decoding = null;
    evictDecoded(songId);
    return buf;
  }, (e) => { a.decoding = null; throw e; });
  return a.decoding;
}

function evictDecoded(keepId) {
  const decoded = [...assets.entries()].filter(([, a]) => a.buffer).sort((x, y) => x[1].used - y[1].used);
  let n = decoded.length;
  for (const [id, a] of decoded) {
    if (n <= MAX_DECODED) break;
    if (id === keepId || (game && game.song.id === id)) continue;
    a.buffer = null;
    n--;
  }
}

// ---- maps -------------------------------------------------------------------------
const maps = new Map();              // 'song:diff' -> Promise<map>

function validateMap(m, diffId) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.notes)) throw new Error('mappa non valida');
  const d = DIFFICULTY[diffId] || DIFFICULTY.easy;
  if (!(Number.isFinite(m.leadTime) && m.leadTime > 0.3)) m.leadTime = d.leadTime;
  if (!Array.isArray(m.beats)) m.beats = [];
  if (!Array.isArray(m.downbeats)) m.downbeats = [];
  if (!Array.isArray(m.sections)) m.sections = [];
  if (!Array.isArray(m.events)) m.events = [];
  return m;
}

function loadMap(song, diffId) {
  const key = `${song.id}:${diffId}`;
  let p = maps.get(key);
  if (!p) {
    const d = (song.difficulties || []).find((x) => x.id === diffId);
    const url = FLAGS.map || (d && d.map);
    if (!url) return Promise.reject(new Error(`no map for ${key}`));
    p = fetchJSON(url).then((m) => validateMap(m, diffId));
    p.catch(() => maps.delete(key));          // allow a retry later
    maps.set(key, p);
  }
  return p;
}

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

function resize() {
  if (!stage) return;
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(stage.clientWidth || (vv ? vv.width : window.innerWidth)));
  const h = Math.max(1, Math.round(stage.clientHeight || (vv ? vv.height : window.innerHeight)));
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap());
  try { renderer && renderer.resize(w, h, dpr); } catch (e) { console.error(e); }
  if (input) input.refresh();
  pushInsets();
}

function pushInsets() {
  // The renderer keeps the hit grid clear of the HUD band (renderer.setInsets extends the SPEC).
  if (!renderer || !ui || typeof renderer.setInsets !== 'function') return;
  safe(() => renderer.setInsets(ui.getHUDInsets()));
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
  try { if (!history.state || history.state.pt !== 'game') history.pushState({ pt: 'game' }, ''); } catch (e) { /* ignore */ }
}

// ---- wake lock ------------------------------------------------------------------------
let wakeLock = null;
async function acquireWakeLock() {
  try {
    if (wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    const lock = await navigator.wakeLock.request('screen');
    wakeLock = lock;
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
  } catch (e) { /* not allowed / unsupported */ }
}
function releaseWakeLock() {
  const l = wakeLock;
  wakeLock = null;
  if (l) { try { l.release(); } catch (e) { /* ignore */ } }
}

// ---- screens -------------------------------------------------------------------------
function selectData() {
  return { songs: catalog, selectedSongId: selSong, selectedDiff: selDiff, best: storage.getBest(), settings: { ...settings } };
}

function goTitle() {
  phase = 'title';
  safe(() => renderer.setScene('menu'));
  safe(() => renderer.setTheme(null));
  ui.showTitle();
}

function enterSelect() {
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
  const a = asset(songId);
  ui.setPreparing(!a.buffer);
  getBuffer(songId).then((buf) => {
    if (token !== previewToken || phase !== 'select') return;
    ui.setPreparing(false);
    if (!FLAGS.noPreview) {
      const pv = song.preview || {};
      audio.playPreview(buf, Number.isFinite(pv.start) ? pv.start : buf.duration * 0.33, Number.isFinite(pv.duration) ? pv.duration : 12);
    }
    // warm up the other songs (one decode at a time, after a breath)
    setTimeout(() => {
      if (phase !== 'select') return;
      for (const s of catalog) if (s.id !== songId) getBuffer(s.id).catch(() => {});
    }, 1500);
  }, (e) => {
    if (token !== previewToken) return;
    console.error(e);
    ui.setPreparing(false);
    if (phase === 'select') showToast('Audio non disponibile, controlla la connessione');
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
  if (!(song.difficulties || []).some((d) => d.id === diffId) && !FLAGS.map) diffId = (song.difficulties && song.difficulties[0] && song.difficulties[0].id) || 'easy';
  const token = ++startToken;
  clearTimers();
  hideCountdown();
  previewToken++;
  stopGame();
  selSong = song.id; selDiff = diffId;
  storage.setLast(selSong, selDiff);
  phase = 'starting';
  if (ui.screen === 'select') ui.setPreparing(true);
  let map, buffer;
  try {
    [map, buffer] = await withTimeout(Promise.all([loadMap(song, diffId), getBuffer(song.id)]), 45000, 'song');
  } catch (e) {
    if (token !== startToken) return false;
    console.error(e);
    ui.setPreparing(false);
    showToast(/map|mappa|HTTP 404/i.test(String(e && e.message)) ? 'Livello non disponibile' : 'Impossibile caricare il brano');
    if (ui.screen === 'select') { phase = 'select'; startPreview(selSong); }
    else enterSelect();
    return false;
  }
  if (token !== startToken) return false;
  audio.stopPreview(0.25);

  const session = new Session(map, { difficulty: diffId, noFail: settings.noFail });
  game = { song, diffId, map, buffer, session, autoplay: null, songTime: -PLAY.LEAD_IN, started: false };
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
  if (document.visibilityState === 'hidden') { phase = 'paused'; ui.showPause(); return; }
  game.started = true;
  game.songTime = -PLAY.LEAD_IN;
  armBackTrap();
  frameTimes.length = 0; slowSince = 0;
  audio.play(game.buffer, { leadIn: PLAY.LEAD_IN });
  phase = 'playing';
  input.clear();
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
  if (!game.started) return;                // paused during the tutorial: beginPlay() after the countdown
  const g = game;
  audio.resume({ delay: RESUME_COUNTDOWN_S }).then((ok) => {
    if (game !== g || phase !== 'countdown') return;
    if (!ok) {                              // the context refused to run: ask for another tap
      hideCountdown();
      phase = 'paused';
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
  input.clear();
  input.setEnabled(true);
}

function onFail() {
  const g = game;
  phase = 'failing';
  g.songTime = audio.state === 'playing' ? audio.songTime() : g.songTime;
  audio.failEffect(1.6);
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
    case 'cut': safe(() => renderer.noteCut(ev.note, ev.info)); break;
    case 'bad': safe(() => renderer.noteBadCut(ev.note, ev.info)); break;
    case 'miss': safe(() => renderer.noteMissed(ev.note)); break;
    case 'fail': onFail(); break;
    case 'finish': onFinish(); break;
    default: break;
  }
}

// ---- main loop ------------------------------------------------------------------------
const fsGame = { now: 0, dt: 0, songTime: 0, leadTime: 2, notes: EMPTY, blades: EMPTY, levels: null, combo: 0, multiplier: 1, energy: 0.5, paused: false };
const fsMenu = { now: 0, dt: 0, songTime: 0, leadTime: 2, notes: EMPTY, blades: EMPTY, levels: null, combo: 0, multiplier: 1, energy: 0.5, paused: false };
const GAME_PHASES = new Set(['tutorial', 'playing', 'paused', 'countdown', 'failing', 'finishing']);

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = lastFrameNow ? clamp((now - lastFrameNow) / 1000, 0, 0.1) : 1 / 60;
  lastFrameNow = now;
  fpsAcc += dt; fpsFrames++;
  if (now - fpsStamp > 500) { fps = fpsFrames / Math.max(1e-3, fpsAcc); fpsAcc = 0; fpsFrames = 0; fpsStamp = now; }
  try {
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
      if (game && GAME_PHASES.has(phase)) acquireWakeLock();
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
}

// ---- UI handlers -----------------------------------------------------------------------
const handlers = {
  onTitleTap() {
    audio.unlock();
    if (phase !== 'title') return;
    if (autostartPending) { autostartPending = false; startSong(FLAGS.song, FLAGS.diff || 'easy'); return; }
    enterSelect();
  },
  onSelectSong(id) {
    if (!songById(id)) return;
    audio.unlock();
    selSong = id;
    storage.setLast(selSong, selDiff);
    const song = songById(id);
    safe(() => renderer.setTheme(song.theme || null));
    if (phase === 'select') startPreview(id);
  },
  onSelectDifficulty(id) {
    selDiff = id;
    storage.setLast(selSong, selDiff);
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
    ui = mod.createUI(root, handlers);
  } catch (e) {
    showFatal('Impossibile avviare il gioco', String(e && e.message || e));
    return;
  }
  ui.showLoading(0.05);

  input = createInput(stage, { toSongTime: (perfMs) => audio.perfToSongTime(perfMs) });

  try {
    const mod = await withTimeout(import('./render/index.js'), 20000, 'render');
    ui.showLoading(0.25);
    renderer = mod.createRenderer({ glCanvas: gl, fxCanvas: fx, settings: { ...settings } });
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

  try {
    const cat = await fetchJSON('songs.json');
    catalog = (cat && Array.isArray(cat.songs) ? cat.songs : []).filter((s) => s && s.id && s.audio);
    if (!catalog.length) throw new Error('catalogo vuoto');
  } catch (e) {
    showFatal('Impossibile caricare i brani', 'Controlla la connessione e riprova.');
    return;
  }
  ui.showLoading(0.45);

  const last = storage.getLast();
  selSong = (FLAGS.song && songById(FLAGS.song) && FLAGS.song) || (last && songById(last.songId) && last.songId) || catalog[0].id;
  selDiff = FLAGS.diff || (last && last.diffId) || 'easy';

  // Charts are small: preload them all (failures are reported when that chart is played).
  const jobs = [];
  for (const s of catalog) for (const d of s.difficulties || []) jobs.push([s, d.id]);
  let done = 0;
  await Promise.all(jobs.map(([s, d]) => loadMap(s, d).catch((e) => console.warn('[map]', s.id, d, e.message)).finally(() => {
    done++;
    ui.showLoading(0.45 + 0.4 * (done / jobs.length));
  })));

  try { await withTimeout(document.fonts ? document.fonts.ready : Promise.resolve(), 2500, 'fonts'); } catch (e) { /* go on */ }
  ui.showLoading(1);
  try { audio.ensureContext(); } catch (e) { console.warn('[audio]', e); }
  await sleep(220);

  // Download songs in the background (selected one first); decoding happens after the first tap.
  const order = [songById(selSong), ...catalog.filter((s) => s.id !== selSong)].filter(Boolean);
  (async () => { for (const s of order) { try { await fetchBytes(s); } catch (e) { console.warn('[audio] download', s.id, e.message); } } })();

  if (autostartPending) {
    const running = await withTimeout(audio.unlock(), 1500, 'unlock').catch(() => false);
    if (running) {
      autostartPending = false;
      phase = 'select';                        // startSong falls back here on errors
      startSong(FLAGS.song, FLAGS.diff || 'easy');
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
      songTime: g ? g.songTime : null,
      audio: audio.state,
      context: audio.contextState,
      quality: effectiveQuality,
      fps,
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
