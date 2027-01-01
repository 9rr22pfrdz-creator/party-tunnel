// Party Tunnel UI — entry point. DOM screens over the WebGL stage.
//
//   import { createUI } from './ui/index.js';
//   const ui = createUI(document.getElementById('ui'), { onStart, onPlay, ... });
//
// Screens, one at a time: loading · title (cut to play) · albums · campaign · marathon · grid · practice · settings · langs · game (HUD) ·
//   results · fail · runend (of a marathon)
// Overlays: pause (over game) · tutorial (over game, non-blocking) · wait (the song is still loading)
// The menus find their own way (tabs, back); js/main.js is told with onScreen(name, before).
//
// Pointer policy: #ui itself never takes pointer events; the active screen does.
// During gameplay only the pause (or exit) button is hit-testable, so swipes reach #stage.
import { DEFAULT_SETTINGS } from '../config.js';
import { h, lie, setLie, onTap } from './dom.js';
import { createLoading, createStart, createWarning, createLanguages } from './start.js';
import { createAlbums, createGrid, createCampaign, fitTabs } from './albums.js';
import { createPractice, onlyName } from './practice.js';
import { createMarathon } from './marathon.js';
import { createSettings } from './settings.js';
import { createHUD } from './hud.js';
import { createTutorial } from './tutorial.js';
import { createPause, createResults, createFail, createRunEnd } from './endscreens.js';
import { createCutter } from './cut.js';
import { DIFF_COLOR } from './diff.js';
import { pickDifficulty } from '../game/catalog.js';
import { createGlide } from './glide.js';
import { installTurnedScroll, scrollerOf } from './scroll.js';
import { textButton } from './controls.js';
import { say, sayAll, fmtPer } from '../i18n.js';

const START_COLOR = '#ff2ec4';
const DEPTH = { loading: 0, title: 0, albums: 1, campaign: 1, marathon: 1, grid: 2, practice: 2, settings: 2, results: 2, fail: 2, runend: 2, langs: 3 };
const SHADE = { loading: 0, title: 0.12, albums: 0.5, campaign: 0.5, marathon: 0.62, results: 0.55, fail: 0.7, runend: 0.7 };      // how much the tunnel is darkened (never by a page: the cube would go dark too)
const HINT_AFTER_S = { title: 1.3, results: 6, fail: 6, runend: 6 };
const EDGE_PX = 26, EDGE_PULL_PX = 64;

let guardsInstalled = false;

/** Page-level protections for a full-screen touch game on iOS Safari. */
function installGuards() {
  if (guardsInstalled) return;
  guardsInstalled = true;
  const prevent = (e) => { if (e.cancelable) e.preventDefault(); };
  // Pinch-zoom (iOS ignores user-scalable=no) and double-tap zoom.
  document.addEventListener('gesturestart', prevent, { passive: false });
  document.addEventListener('gesturechange', prevent, { passive: false });
  document.addEventListener('dblclick', prevent, { passive: false });
  // Rubber-band / scroll: nothing scrolls except [data-scroll] boxes that have something to scroll.
  document.addEventListener('touchmove', (e) => {
    if ((e.touches && e.touches.length > 1) || lie.turned || !scrollerOf(e.target)) prevent(e);
  }, { passive: false });
  // Long-press callout / context menu, text selection.
  document.addEventListener('contextmenu', prevent);
  document.addEventListener('selectstart', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || !t.closest('input, textarea')) prevent(e);
  });
  // Makes :active styles work on iOS.
  document.addEventListener('touchstart', () => {}, { passive: true });
}

/**
 * @param {HTMLElement} root     usually #ui
 * @param {object} handlers      all optional:
 *   onStart()                         the first cube was cut → answer with showMenu()
 *   onScreen(name, before)            another screen is in front
 *   onSelectSong(id) · onSelectDifficulty(id)
 *   onPlay(songId, diffId)            the cube of a song was cut (also "again" at the end)
 *   onMarathon(diffId)                the cube of the marathon was cut
 *   onOpenPractice(songId, diffId, weak)   → showPractice(…); weak: straight to where the player misses most
 *   onPracticeChange(state, what) · onDrill(state) · onExit()     practice: something changed · cut · the way out while playing
 *   onCancelWait()                    the song took too long, the player went back
 *   onNext()                          "next song" at the end
 *   onWarned()                        the warning about the flashes was read
 *   onPause · onResume · onRestart · onMenu · onSettings(patch) · onLanguage(code) · onTutorialDone
 *   onCut(x, y, dx, dy, color) · onTick()        for the look and the sound
 * @param {{ haptics?: boolean, edgeBack?: boolean }} [features]  haptics: the phone app can vibrate → a setting for it;
 *   edgeBack: nobody else gives the "back" gesture from the left edge (the app)
 */
export function createUI(root, handlers = {}, features = {}) {
  installGuards();

  const call = (name, ...args) => {
    const fn = handlers[name];
    if (typeof fn !== 'function') return undefined;
    try { return fn(...args); } catch (err) { console.error(`[ui] handler ${name} failed`, err); return undefined; }
  };
  const tick = () => call('onTick');

  let settings = { ...DEFAULT_SETTINGS };
  let screen = null;            // current screen
  let gameCtx = { song: null, diffId: null };
  let pauseOpen = false, warned = true;
  let waiting = 0;
  let view = { w: 1, h: 1, toBox: (x, y) => ({ x, y }) };
  const from = {};              // deep page → where "back" goes
  let tab = 'albums';
  const model = { songs: [], albums: [], songId: null, diffId: null, best: {}, marathon: { songs: {}, runs: {} } };

  // ---- build ----------------------------------------------------------------
  const deeper = (name) => { from[name] = screen; go(name); };
  const openPractice = (weak) => { from.practice = screen; call('onOpenPractice', model.songId, model.diffId, weak); };
  const menuOn = {
    tab: (k) => { go(k); tick(); },
    grid: () => deeper('grid'),
    settings: () => deeper('settings'),
    song: (id) => ui.select(id, model.diffId, true),
    diff: (id) => { ui.select(model.songId, id, true); tick(); },
    practice: () => openPractice(false),
    back: () => ui.back(),
    album: (a) => { if (!a.songs.includes(model.songId)) ui.select(a.songs[0], model.diffId); go('albums'); albums.place(false); },
  };
  const endOn = {
    songs: () => { go('albums'); albums.place(false); },
    albums: () => { from.grid = 'albums'; go('grid'); },
    next: () => call('onNext'),
    weak: () => openPractice(true),
    marathon: () => go('marathon'),
  };
  const loading = createLoading();
  const start = createStart({ onLanguages: () => deeper('langs') });
  const langs = createLanguages({ onPick: (code) => call('onLanguage', code), onBack: () => ui.back() });
  const albums = createAlbums(model, menuOn);
  const grid = createGrid(model, menuOn);
  const campaign = createCampaign(menuOn);
  const marathon = createMarathon(model, menuOn);
  const practice = createPractice(model, { back: () => ui.back(), change: (s, what) => call('onPracticeChange', s, what), tick });
  const settingsView = createSettings({
    hasHaptics: !!features.haptics,
    onChange: (patch) => {
      settings = { ...settings, ...patch };
      if ('noFail' in patch) hud.setNoFail(settings.noFail);
      call('onSettings', patch);
    },
    onLanguages: () => deeper('langs'),
    onBack: () => ui.back(),
  });
  const hud = createHUD({ onPause: () => call('onPause'), onExit: () => call('onExit') });   // the game answers with showPause() if it really pauses
  const gameScreen = h('section', { class: 'screen scr-game' }, [hud.el]);
  const tutorial = createTutorial({ onDone: () => call('onTutorialDone') });
  gameScreen.appendChild(tutorial.el);
  const pause = createPause({
    onResume: () => { ui.hidePause(); call('onResume'); },
    onRestart: () => { ui.hidePause(); call('onRestart'); },
    onMenu: () => { ui.hidePause(); call('onMenu'); },
  });
  const results = createResults(endOn);
  const fail = createFail(endOn);
  const runend = createRunEnd(endOn);
  const cancel = textButton('back', { icon: 'back' });
  onTap(cancel, () => call('onCancelWait'));
  const wait = h('div', { class: 'wait', role: 'status' }, [h('span', { class: 'spinner', 'data-glide': 'one' }), say(h('p'), 'loading'), cancel]);

  const parts = { loading, title: start, albums, campaign, marathon, grid, practice, settings: settingsView, langs, results, fail, runend };
  const screens = { game: gameScreen };
  for (const k in parts) screens[k] = parts[k].el;
  const cubes = { title: start.el.querySelector('.slot'), albums: albums.slot, practice: practice.slot, results: results.slot, fail: fail.slot, marathon: marathon.slot, runend: runend.slot };

  root.textContent = '';
  root.classList.add('ui-root');
  for (const k in screens) root.appendChild(screens[k]);
  const warning = createWarning({ onOk() { warned = true; warning.el.classList.remove('is-on'); call('onWarned'); } });
  root.append(wait, pause.el, warning.el);
  sayAll(root);

  // ---- the cube to cut -----------------------------------------------------------
  const cubeNow = () => (waiting || !warned || root.classList.contains('is-flying') || !cubes[screen] || screens[screen].dataset.armed === '0' ? null : cubes[screen]);
  const cutter = createCutter(root, {
    view: () => view,
    slot: cubeNow,
    onCut({ x, y, dx, dy, el }) {
      const now = screen;
      call('onCut', x, y, dx, dy, colorOf(el));
      if (now === 'title') call('onStart');
      else if (now === 'practice') call('onDrill', practice.state);
      else if (now === 'marathon' || now === 'runend') call('onMarathon', now === 'runend' ? gameCtx.diffId : marathon.level());
      else if (now === 'albums') call('onPlay', model.songId, model.diffId);
      else call('onPlay', gameCtx.song ? gameCtx.song.id : model.songId, gameCtx.diffId || model.diffId);
    },
  });
  const colorOf = (el) => DIFF_COLOR[el.dataset.color] || START_COLOR;
  const cube = { x: 0, y: -500, size: 60, color: START_COLOR, dir: 'R', a: 0 };
  const menuNow = { cube, shade: 0, blades: null };
  let shown = null;

  // ---- screen switching ---------------------------------------------------------
  function go(name) {
    if (screen === name) return;
    const prev = screen;
    if (prev) {
      screens[prev].classList.remove('is-on');
      if (prev === 'results') results.hide();
      if (prev === 'game') tutorial.dismiss(false);
    }
    screen = name;
    if (name === 'albums' || name === 'campaign' || name === 'marathon') tab = name;
    root.dataset.screen = name;
    root.classList.remove('is-flying');
    cutter.hintOff();
    // the pages stand one behind the other: going in, the next one comes from the depth of the tunnel
    for (const k in DEPTH) { screens[k].classList.toggle('is-ahead', DEPTH[k] > (DEPTH[name] ?? 9)); screens[k].classList.toggle('is-past', DEPTH[k] < (DEPTH[name] ?? 9)); }
    // first paint: no fade (the static boot splash in index.html looks the same)
    screens[name].classList.toggle('no-anim', !prev);
    if (parts[name] && parts[name].paint) parts[name].paint(name === 'albums' ? false : null);
    screens[name].classList.add('is-on');
    if (parts[name] && parts[name].onShow) parts[name].onShow();
    if (DEPTH[name] === 1) fitTabs(screens[name]);
    if (name !== 'game' && pauseOpen) ui.hidePause();
    join();
    call('onScreen', name, prev);
  }

  // ---- the shape of the player's screen (js/view.js) -------------------------------
  const glide = createGlide(root);
  installTurnedScroll(root, () => lie);
  /** An upright rectangle, w × h, that hides the whole glass at this roll. */
  const coverAt = (v, roll) => {
    const c = Math.abs(Math.cos(roll * Math.PI / 180)), s = Math.abs(Math.sin(roll * Math.PI / 180));
    return { w: v.sw * c + v.sh * s, h: v.sw * s + v.sh * c };
  };
  let turning = null;
  /** A screen opened while the picture turns: it joins the turn. */
  function join() {
    if (!glide.moving || !turning) return;
    root.style.transform = '';
    glide.begin(() => {}, coverAt(turning, turning.roll), turning.k);
    lay(turning);
  }
  function lay(v) {
    turning = view = v;
    const a = v.roll * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const x = (v.sw - c * v.w + s * v.h) / 2, y = (v.sh - s * v.w - c * v.h) / 2;
    const turned = Math.abs(v.roll) > 1e-3 || Math.abs(x) > 0.01 || Math.abs(y) > 0.01;
    root.style.transform = turned ? `translate(${x.toFixed(3)}px, ${y.toFixed(3)}px) rotate(${v.roll.toFixed(3)}deg)` : '';
    setLie(v.roll);
    root.classList.toggle('is-lying', lie.turned);
  }

  // ---- "back" from the left edge, where the phone has no gesture of its own (the app) ---------
  if (features.edgeBack) {
    let pull = null;
    root.addEventListener('pointerdown', (e) => {
      const p = view.toBox(e.clientX, e.clientY);
      // not from a control that follows the finger, nor from a row that can still go back, nor while an end screen waits for the thumbs to stop
      const at = e.target instanceof Element ? e.target : root;
      const busy = at.closest('.slider, .line') || scrollerOf(at, 'x')?.scrollLeft > 0 || screens[screen].dataset.armed === '0';
      pull = !busy && p.x < EDGE_PX && DEPTH[screen] > 1 ? { id: e.pointerId, x: p.x, y: p.y, lay: lie.sin } : null;
    }, true);
    window.addEventListener('pointermove', (e) => {
      if (!pull || e.pointerId !== pull.id) return;
      if (lie.sin !== pull.lay || root.classList.contains('is-turning')) { pull = null; return; }     // the phone is being turned
      const p = view.toBox(e.clientX, e.clientY), dx = p.x - pull.x, dy = Math.abs(p.y - pull.y);
      if (dy > 40 && dy > dx) pull = null;
      else if (dx > EDGE_PULL_PX && dx > dy * 1.5) { pull = null; ui.back(); }
    });
    for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, (e) => { if (pull && e.pointerId === pull.id) pull = null; });
  }

  // ---- layout invalidation (HUD insets) ------------------------------------------
  const invalidate = () => hud.invalidate();
  window.addEventListener('resize', invalidate);
  window.addEventListener('orientationchange', invalidate);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', invalidate);
  if (document.fonts && document.fonts.ready) {
    const fit = () => { invalidate(); fitTabs(root); };
    document.fonts.ready.then(fit).catch(() => {});
    document.fonts.addEventListener?.('loadingdone', fit);          // another alphabet has arrived
  }

  // ---- keyboard (desktop testing convenience) -------------------------------------
  document.addEventListener('keydown', (e) => {
    const k = e.key, onButton = e.target instanceof HTMLButtonElement;
    if (e.defaultPrevented) return;
    if (!waiting && screen === 'albums' && k.startsWith('Arrow')) { albums.arrow(k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0); e.preventDefault(); return; }
    if (e.repeat) return;
    if (screen === 'game') {
      if (k === 'Escape' || k === 'p' || k === 'P') { (hud.el.classList.contains('is-drill') ? hud.exitBtn : pauseOpen ? pause.resumeBtn : hud.pauseBtn).click(); e.preventDefault(); }
      return;
    }
    if (k === 'Escape') { ui.back(); e.preventDefault(); } else if ((k === 'Enter' || (k === ' ' && screen === 'title')) && !onButton && cubeNow()) { cutter.press(); e.preventDefault(); }
  });

  // ---- public API -------------------------------------------------------------------
  const ui = {
    /** 0..1 (omit / null → indeterminate). */
    showLoading(progress) {
      go('loading');
      loading.set(progress);
    },

    /** warn: the player has not read yet that the game flashes. */
    showTitle(warn = false) { go('title'); if (warn) { warned = false; warning.el.classList.add('is-on'); } },

    /** What there is to play: songs and albums ({ id, art, theme, songs: [ids] }) of the catalog. */
    setCatalog({ songs, albums: list }) { model.songs = songs; model.albums = list; },

    /** The choice, the results and the settings of now. Repeat calls update in place. */
    setData({ songId, diffId, best, settings: s, marathon: run }) {
      if (songId) model.songId = songId;
      if (diffId) model.diffId = diffId;
      if (best) model.best = best;
      if (run) model.marathon = run;
      if (s) { settings = { ...settings, ...s }; settingsView.set(settings); hud.setNoFail(settings.noFail); }
      albums.paint(); marathon.paint();
    },

    /** The menus, on the tab used last (or on this screen). */
    showMenu(name = tab) { ui.setWaiting(false); go(name); if (name === 'albums') albums.place(false); },

    /** Another song or difficulty; byHand: the player did it here. */
    select(songId, diffId, byHand = false) {
      const has = model.songs.find((s) => s.id === songId);
      if (has && has.difficulties.length) diffId = pickDifficulty(has, diffId);        // not every song has the highest level
      const song = songId !== model.songId, diff = diffId !== model.diffId;
      model.songId = songId; model.diffId = diffId;
      albums.paint(byHand && song ? true : null);
      if (diff) marathon.paint();
      if (song) call('onSelectSong', songId);
      if (diff) call('onSelectDifficulty', diffId);
    },

    /** One step out; false when there is nowhere to go. */
    back() {
      if (waiting) { call('onCancelWait'); return true; }
      if (screen === 'runend') { go('marathon'); return true; }
      if (screen === 'results' || screen === 'fail') { go('albums'); albums.place(false); return true; }
      if (DEPTH[screen] > 1) {
        const to = from[screen] && from[screen] !== screen && from[screen] !== 'game' ? from[screen] : 'albums';
        go(to);
        if (to === 'albums') albums.place(false);
        return true;
      }
      if (DEPTH[screen] === 1) { go('title'); return true; }
      return false;
    },
    get canBack() { return DEPTH[screen] > 0; },

    /** The practice page; repeat calls add what has arrived meanwhile (see practice.set). */
    showPractice(d) { practice.set(d); if (d.wave !== undefined) practice.wave(d.wave); go('practice'); },
    updatePractice(d) { practice.set(d); if (d.wave !== undefined) practice.wave(d.wave); },
    practiceBack(name) { from.practice = name; },
    get practice() { return practice.state; },
    waves: practice.WAVES,

    /** The song was cut but is not ready: the page goes away, a word after a moment. */
    setWaiting(on) {
      clearTimeout(waiting); waiting = 0;
      wait.classList.remove('is-on');
      root.classList.toggle('is-flying', !!on);
      if (on) waiting = setTimeout(() => { wait.classList.add('is-on'); }, 350);
    },

    /** { song, diffId, showTutorial, drill: see updateDrill, run (marathon): { index, of } } */
    showGame({ song = null, diffId = null, showTutorial = false, drill = null, run = null } = {}) {
      ui.setWaiting(false);
      gameCtx = { song, diffId, run };
      if (song && !run) { model.songId = song.id; model.diffId = diffId; }      // whoever started it: the menus open on this song
      if (pauseOpen) ui.hidePause();
      hud.setRun(run, song);
      hud.reset();
      ui.updateDrill(drill);
      hud.setNoFail(settings.noFail && !run);
      gameScreen.dataset.diff = diffId || '';
      if (screen === 'game') tutorial.dismiss(false);
      go('game');
      hud.invalidate();
      if (showTutorial) tutorial.show();
    },
    /** Marathon: another song, without a stop. */
    nextSong({ song, index, of }) { gameCtx.song = song; hud.setRun({ index, of }, song); hud.invalidate(); },
    /** See createRunEnd().show. */
    showRunEnd(r) {
      gameCtx = { song: r.song, diffId: r.diffId };
      if (pauseOpen) ui.hidePause();
      runend.show(r);
      go('runend');
    },
    /** The practice bar: { speed, only, a, b, lap, clean } or null. */
    updateDrill(d) { hud.setDrill(d && { ...d, main: [fmtPer(d.speed), onlyName(d.only)].filter(Boolean).join(', ') }); },
    /** The music of the menus is on: the bars beside the song dance. */
    setPlaying(on) { root.classList.toggle('is-playing', !!on); },

    /** Every frame during gameplay: { score, combo, multiplier, multProgress, accuracy, energy, progress } */
    updateHUD(d) { hud.update(d); },

    showPause() {
      if (pauseOpen) return;
      pauseOpen = true;
      tutorial.dismiss(true);
      pause.show(gameCtx);
      pause.el.classList.add('is-on');
      root.dataset.paused = '1';
      join();
    },

    hidePause() {
      if (!pauseOpen) return;
      pauseOpen = false;
      pause.el.classList.remove('is-on');
      delete root.dataset.paused;
    },

    /** See createResults().show. */
    showResults(r = {}) {
      gameCtx = { song: r.song, diffId: r.diffId };
      if (pauseOpen) ui.hidePause();
      results.show(r);
      go('results');
    },

    /** { song, diffId, progress (0..1), weak } */
    showFail(f = {}) {
      gameCtx = { song: f.song, diffId: f.diffId };
      if (pauseOpen) ui.hidePause();
      fail.show(f);
      go('fail');
    },

    /** The language has changed (js/i18n.js): every word again. */
    speak() {
      sayAll(root);
      for (const k in parts) if (parts[k].paint) parts[k].paint();
      fitTabs(root);
      hud.invalidate();
    },

    /** One frame of the menus: { cube: { x, y, size, color, dir, a }, shade, blades } for the renderer. The object is reused. */
    menuFrame(dt, clock) {
      const el = cubeNow() || (screens[screen].dataset.armed === '0' ? cubes[screen] : null);
      if (el !== shown) { shown = el; cube.a = 0; }
      if (el) {
        const c = cutter.boxOf(el);
        cube.x = c.x; cube.y = c.y; cube.size = c.r * 1.5; cube.color = colorOf(el); cube.dir = el.dataset.dir;
        cube.a = Math.min(1, cube.a + dt * 4);
      } else cube.a = 0;
      const goal = root.classList.contains('is-flying') ? 0.2 : SHADE[screen] ?? 0.85;
      menuNow.shade += (goal - menuNow.shade) * Math.min(1, dt * 7);
      cutter.frame(dt, { wait: HINT_AFTER_S[screen] ?? 9, label: !['title', 'results', 'fail', 'runend'].includes(screen) });
      menuNow.blades = cutter.blades(clock);
      return menuNow;
    },

    /**
     * The screen has a new shape. smooth: every piece will slide there, one ui.turn() per frame, starting from where it is.
     * change(): whatever else must change together with the shape (the safe areas). late: the shape under way is corrected.
     */
    fit(v, change, smooth, late = false) {
      root.style.transform = '';
      const reshape = () => {
        change();
        root.style.width = `${v.w}px`; root.style.height = `${v.h}px`;
        fitTabs(root);
        if (screen === 'albums') albums.place(false);
        hud.invalidate();
      };
      if (smooth || (late && glide.moving)) glide.begin(reshape, coverAt(v, v.roll), late ? v.k : 0);
      else { glide.stop(); reshape(); }
      lay(v);
    },

    /** One frame of a turn. */
    turn(v) {
      lay(v);
      glide.step(v.k, coverAt(v, v.roll));
    },

    /** { top, bottom } CSS px covered by the HUD (the note grid must stay clear of them). */
    getHUDInsets() { return { ...hud.insets() }; },

    get screen() { return screen; },
    /** For the tests: the middle and half size of the cube that can be cut now, or null. */
    get cube() { const el = cubeNow(); return el && { ...cutter.boxOf(el), dir: el.dataset.dir }; },
  };

  ui.showLoading(null);
  return ui;
}
