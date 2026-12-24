// Party Tunnel UI — entry point. DOM screens over the WebGL stage.
//
//   import { createUI } from './ui/index.js';
//   const ui = createUI(document.getElementById('ui'), { onTitleTap, onPlay, ... });
//
// Base screens (one at a time): loading · title · select · game (HUD) · results · fail
// Overlays: settings (over any menu) · pause (over game) · tutorial (over game, non-blocking)
//
// Pointer policy: #ui itself never takes pointer events; the active menu screen does.
// During gameplay only the pause button is hit-testable, so swipes reach #stage.
import { DEFAULT_SETTINGS } from '../config.js';
import { h } from './dom.js';
import { createLoading, createTitle, createSelect, createSettings } from './menus.js';
import { createHUD } from './hud.js';
import { createTutorial } from './tutorial.js';
import { createPause, createResults, createFail } from './endscreens.js';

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
    if (e.touches && e.touches.length > 1) { prevent(e); return; }
    const t = e.target;
    const box = t instanceof Element ? t.closest('[data-scroll]') : null;
    if (!box || box.scrollHeight <= box.clientHeight + 1) prevent(e);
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
 * @param {object} handlers      onTitleTap, onSelectSong, onSelectDifficulty, onPlay, onPause, onResume,
 *                               onRestart, onMenu, onSettings, onTutorialDone (all optional);
 *                               LEGACY-SHELF: onShelf(open) → answer with showSelect() of that list
 * @param {{ haptics?: boolean }} [features]  haptics: the phone app can vibrate → a setting for it
 */
export function createUI(root, handlers = {}, features = {}) {
  installGuards();

  const call = (name, ...args) => {
    const fn = handlers[name];
    if (typeof fn !== 'function') return undefined;
    try { return fn(...args); } catch (err) { console.error(`[ui] handler ${name} failed`, err); return undefined; }
  };

  let settings = { ...DEFAULT_SETTINGS };
  let screen = null;            // current base screen key
  let gameCtx = { song: null, diffId: null };
  let settingsOpen = false;
  let pauseOpen = false;

  // ---- build ----------------------------------------------------------------
  const loading = createLoading();
  const title = createTitle({ onTap: () => call('onTitleTap') });
  const select = createSelect({
    onSelectSong: (id) => call('onSelectSong', id),
    onSelectDifficulty: (id) => call('onSelectDifficulty', id),
    onPlay: (songId, diffId) => call('onPlay', songId, diffId),
    onOpenSettings: () => ui.showSettings(settings),
    onShelf: (open) => call('onShelf', open),            // LEGACY-SHELF
  });
  const settingsView = createSettings({
    hasHaptics: !!features.haptics,
    onChange: (patch) => {
      settings = { ...settings, ...patch };
      if ('noFail' in patch) hud.setNoFail(settings.noFail);
      call('onSettings', patch);
    },
    onClose: () => closeSettings(),
  });
  const hud = createHUD({ onPause: () => call('onPause') });   // the game answers with showPause() if it really pauses
  const gameScreen = h('section', { class: 'screen scr-game' }, [hud.el]);
  const tutorial = createTutorial({ onDone: () => call('onTutorialDone') });
  gameScreen.appendChild(tutorial.el);
  const pause = createPause({
    onResume: () => { ui.hidePause(); call('onResume'); },
    onRestart: () => { ui.hidePause(); call('onRestart'); },
    onMenu: () => { ui.hidePause(); call('onMenu'); },
  });
  const results = createResults({ onRestart: () => call('onRestart'), onMenu: () => call('onMenu') });
  const fail = createFail({ onRestart: () => call('onRestart'), onMenu: () => call('onMenu') });

  const screens = {
    loading: loading.el, title: title.el, select: select.el, game: gameScreen,
    results: results.el, fail: fail.el,
  };

  root.textContent = '';
  root.classList.add('ui-root');
  for (const k in screens) root.appendChild(screens[k]);
  root.appendChild(pause.el);
  root.appendChild(settingsView.el);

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
    root.dataset.screen = name;
    // first paint: no fade (the static boot splash in index.html looks the same)
    if (!prev) screens[name].classList.add('no-anim');
    else screens[name].classList.remove('no-anim');
    screens[name].classList.add('is-on');
    if (name !== 'game' && pauseOpen) ui.hidePause();
  }

  function closeSettings() {
    if (!settingsOpen) return;
    settingsOpen = false;
    settingsView.el.classList.remove('is-on');
    delete root.dataset.overlay;
  }

  // ---- layout invalidation (HUD insets) ------------------------------------------
  const invalidate = () => hud.invalidate();
  window.addEventListener('resize', invalidate);
  window.addEventListener('orientationchange', invalidate);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', invalidate);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(invalidate).catch(() => {});

  // ---- keyboard (desktop testing convenience) -------------------------------------
  document.addEventListener('keydown', (e) => {
    const k = e.key;
    if (screen === 'select' && !settingsOpen && k.startsWith('Arrow')) { select.arrow(k); e.preventDefault(); return; }
    if (e.repeat) return;
    if (settingsOpen) { if (k === 'Escape') { closeSettings(); e.preventDefault(); } return; }
    if (screen === 'title' && (k === 'Enter' || k === ' ')) { title.hit.click(); e.preventDefault(); }
    else if (screen === 'game' && !pauseOpen && (k === 'Escape' || k === 'p' || k === 'P')) { hud.pauseBtn.click(); e.preventDefault(); }
    else if (screen === 'game' && pauseOpen && k === 'Escape') { pause.resumeBtn.click(); e.preventDefault(); }
    else if (screen === 'select' && k === 'Enter' && !(e.target instanceof HTMLButtonElement)) { select.playBtn.click(); e.preventDefault(); }
  });

  // ---- public API -------------------------------------------------------------------
  const ui = {
    /** 0..1 (omit / null → indeterminate). */
    showLoading(progress) {
      go('loading');
      loading.set(progress);
    },

    showTitle() {
      closeSettings();
      go('title');
    },

    /** { songs, selectedSongId, selectedDiff, best, settings, shelf (LEGACY-SHELF) } — repeat calls update in place. */
    showSelect(data = {}) {
      if (data.settings) settings = { ...settings, ...data.settings };
      const entering = screen !== 'select';
      select.set(data, entering);
      if (entering) select.setPreparing(false);
      go('select');
    },

    setPreparing(on) { select.setPreparing(on); },

    /** { song, diffId, showTutorial } */
    showGame({ song = null, diffId = null, showTutorial = false } = {}) {
      closeSettings();
      gameCtx = { song, diffId };
      select.setPreparing(false);
      if (pauseOpen) ui.hidePause();
      hud.reset();
      hud.setNoFail(settings.noFail);
      gameScreen.dataset.diff = diffId || '';
      if (screen === 'game') tutorial.dismiss(false);
      go('game');
      hud.invalidate();
      if (showTutorial) tutorial.show();
    },

    /** Every frame during gameplay: { score, combo, multiplier, multProgress, accuracy, energy, progress } */
    updateHUD(d) { hud.update(d); },

    showPause() {
      if (pauseOpen) return;
      pauseOpen = true;
      tutorial.dismiss(true);
      pause.show(gameCtx);
      pause.el.classList.add('is-on');
      root.dataset.paused = '1';
    },

    hidePause() {
      if (!pauseOpen) return;
      pauseOpen = false;
      pause.el.classList.remove('is-on');
      delete root.dataset.paused;
    },

    /** { song, diffId, score, accuracy, rank, maxCombo, hits, misses, badCuts, total, fullCombo, newRecord } */
    showResults(r = {}) {
      closeSettings();
      if (pauseOpen) ui.hidePause();
      if (r.song) gameCtx = { song: r.song, diffId: r.diffId };
      results.show(r);
      go('results');
    },

    /** { song, diffId, progress (0..1) } */
    showFail(f = {}) {
      closeSettings();
      if (pauseOpen) ui.hidePause();
      fail.show(f);
      go('fail');
    },

    /** Opens the settings panel over the current screen. */
    showSettings(s) {
      if (s) settings = { ...settings, ...s };
      settingsView.set(settings);
      if (settingsOpen) return;
      settingsOpen = true;
      settingsView.el.classList.add('is-on');
      root.dataset.overlay = 'settings';
    },

    hideSettings() { closeSettings(); },

    /** { top, bottom } CSS px covered by the HUD (the note grid must stay clear of them). */
    getHUDInsets() { return { ...hud.insets() }; },

    /** Current base screen name ('loading' | 'title' | 'select' | 'game' | 'results' | 'fail'). */
    get screen() { return screen; },
  };

  ui.showLoading(null);
  return ui;
}
