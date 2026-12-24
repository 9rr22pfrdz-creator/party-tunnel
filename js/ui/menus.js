// Party Tunnel UI — menu screens: loading, title, song select, settings.
import { h, svg, onTap, clamp01, fmtInt, fmtMs, animate, reducedMotion } from './dom.js';   // LEGACY-SHELF: animate, reducedMotion
import { DIFFICULTY_ORDER } from '../config.js';
import { ICONS } from './icons.js';
import { createSlider, createSegmented, createSwitch, createDiffPicker, iconButton } from './controls.js';
import { createSongList } from './songlist.js';
import { diffsOf, diffLabel, diffClass, closestDiff, withMissing } from './diff.js';   // LEGACY-SHELF: withMissing

// ---------------------------------------------------------------------------
// Shared bits

/** The animated psychedelic logo. size: 'xl' | 'md' | 'sm' | 'xs' */
export function createLogo(size, { tag = 'div' } = {}) {
  const word = (t) => h('span', { class: 'logo-w', 'data-t': t }, [
    h('span', { class: 'logo-glow', 'aria-hidden': 'true' }, t),
    h('span', { class: 'logo-fill' }, t),
  ]);
  return h(tag, { class: `logo logo--${size}`, 'aria-label': 'Party Tunnel', 'data-glide': 'one' }, [word('PARTY'), ' ', word('TUNNEL')]);
}

/** Rank pill/letter. */
export function rankClass(rank) {
  return 'rk rk-' + (['SS', 'S', 'A', 'B', 'C', 'D'].includes(rank) ? rank : 'none');
}

// ---------------------------------------------------------------------------
// Loading

export function createLoading() {
  const fill = h('i');
  const bar = h('div', { class: 'loadbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, [fill]);
  const el = h('section', { class: 'screen scr-loading' }, [
    h('div', { class: 'loading-center' }, [createLogo('md'), bar]),
  ]);
  let lastP = -1;
  return {
    el,
    set(progress) {
      const indet = !(progress >= 0);
      el.classList.toggle('is-indet', indet);
      if (indet) return;
      const p = Math.round(clamp01(progress) * 400) / 400;
      if (p === lastP) return;
      lastP = p;
      fill.style.transform = `scaleX(${p})`;
      bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    },
  };
}

// ---------------------------------------------------------------------------
// Title

export function createTitle({ onTap: tap }) {
  const hit = h('button', { type: 'button', class: 'title-hit', 'aria-label': 'Inizia' });
  onTap(hit, () => tap && tap(), { guardMs: 800 });
  const el = h('section', { class: 'screen scr-title' }, [
    h('div', { class: 'title-halo', 'aria-hidden': 'true', 'data-glide': 'one' }),
    h('div', { class: 'title-center' }, [
      createLogo('xl', { tag: 'h1' }),
      h('div', { class: 'tap-hint' }, 'tocca per iniziare'),
    ]),
    hit,
  ]);
  return { el, hit };
}

// ---------------------------------------------------------------------------
// Song select

export function createSelect({ onSelectSong, onSelectDifficulty, onPlay, onOpenSettings, onShelf }) {   // LEGACY-SHELF: onShelf
  let songs = [];
  let songId = null;
  let diffId = DIFFICULTY_ORDER[0];
  let best = {};
  let preparing = false;
  let launchLockUntil = 0;

  const gear = iconButton('gear', 'Impostazioni', 'btn-gear');
  onTap(gear, () => onOpenSettings && onOpenSettings());

  // LEGACY-SHELF: small button next to the gear; in the old songs' list an arrow + title replaces the logo
  let shelfOpen = false;
  const logo = createLogo('xs');
  const shelfBtn = iconButton('cassette', 'Canzoni vecchie', 'icon-btn--sm btn-shelf');
  const shelfBack = h('button', { type: 'button', class: 'shelf-back', 'aria-label': 'Vecchie, torna indietro', hidden: true },
    [h('span', { class: 'icon-btn' }, [svg(ICONS.back)]), 'VECCHIE']);
  onTap(shelfBtn, () => onShelf && onShelf(true));
  onTap(shelfBack, () => onShelf && onShelf(false));
  // Enter held down must not flip the list back and forth (each press moves the focus to the other button)
  for (const b of [shelfBtn, shelfBack]) b.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
  /** @returns {boolean} true when the other list is now shown */
  function setShelf(s) {
    const open = !!(s && s.open), swapped = open !== shelfOpen;
    const pressed = [shelfBtn, shelfBack].includes(document.activeElement);
    shelfOpen = open;
    shelfBtn.hidden = !s || open;
    shelfBack.hidden = !open;
    logo.hidden = open;
    // the button just pressed is now hidden: the keyboard focus goes to the one that undoes it
    if (swapped && pressed) (open ? shelfBack : shelfBtn).focus({ preventScroll: true });
    return swapped;
  }

  const list = createSongList({ onSelect: (id) => selectSong(id) });
  const picker = createDiffPicker({
    onChange: (id) => { diffId = id; paint(); onSelectDifficulty && onSelectDifficulty(id); },
  });

  const bestRank = h('span', { class: 'rk rk-none' }, '—');
  const bestScore = h('span', { class: 'best-score' }, '');
  const bestFC = h('span', { class: 'best-fc', hidden: true }, 'FC');
  const bestEl = h('div', { class: 'sel-best is-empty' }, [svg(ICONS.trophy, 'best-ico'), bestRank, bestScore, bestFC]);

  const playIco = svg(ICONS.play, 'play-ico');
  const spinner = h('span', { class: 'spinner', 'aria-hidden': 'true' });
  const playBtn = h('button', { type: 'button', class: 'btn-play' }, [
    h('span', { class: 'play-sheen', 'aria-hidden': 'true' }),
    playIco, spinner, h('span', { class: 'btn-label' }, 'GIOCA'),
  ]);
  onTap(playBtn, () => {
    const now = performance.now();
    if (preparing || now < launchLockUntil || !songId) return;
    launchLockUntil = now + 700;
    onPlay && onPlay(songId, diffId);
  }, { guardMs: 600 });

  const el = h('section', { class: 'screen scr-select' }, [
    h('header', { class: 'sel-head' }, [logo, shelfBack, shelfBtn, gear]),     // LEGACY-SHELF: just createLogo('xs'), gear
    h('div', { class: 'sel-body' }, [
      list.el,
      h('div', { class: 'sel-side' }, [picker.el, bestEl, playBtn]),
    ]),
  ]);

  const songById = (id) => songs.find((s) => s.id === id);

  function selectSong(id) {
    if (!id || id === songId || !songById(id)) return;
    songId = id;
    const d = closestDiff(songById(id), diffId);   // keep the difficulty if the new song has it
    const diffChanged = d !== diffId;
    diffId = d;
    paint();
    list.reveal();
    if (diffChanged && onSelectDifficulty) onSelectDifficulty(diffId);
    onSelectSong && onSelectSong(id);
  }

  let diffCls = '';
  function paint() {
    const song = songById(songId) || songs[0];
    if (!song) return;
    songId = song.id;
    diffId = closestDiff(song, diffId);
    el.style.setProperty('--ha', String(song.theme?.hueA ?? 300));
    el.style.setProperty('--hb', String(song.theme?.hueB ?? 185));
    const cls = diffClass(diffId);                 // sets the accent for the levels on the cards
    if (cls !== diffCls) { if (diffCls) list.el.classList.remove(diffCls); list.el.classList.add(cls); diffCls = cls; }
    list.update({ songId, diffId, best });
    picker.set(shelfOpen ? withMissing(diffsOf(song)) : diffsOf(song), diffId);     // LEGACY-SHELF: just diffsOf(song)

    const rec = best[`${songId}:${diffId}`];
    const hasRec = !!(rec && (rec.score > 0 || rec.rank));
    bestEl.classList.toggle('is-empty', !hasRec);
    bestRank.className = rankClass(hasRec ? rec.rank : null);
    bestRank.textContent = hasRec && rec.rank ? rec.rank : '—';
    bestScore.textContent = hasRec ? fmtInt(rec.score) : '';
    bestFC.hidden = !(hasRec && rec.fullCombo);
    playBtn.setAttribute('aria-label', `Gioca ${song.title || ''}, ${diffLabel(song, diffId)}`);
  }

  function setPreparing(on) {
    preparing = !!on;
    playBtn.classList.toggle('is-busy', preparing);
    playBtn.setAttribute('aria-busy', preparing ? 'true' : 'false');
    if (!preparing) launchLockUntil = 0;
  }

  return {
    el,
    /** data: { songs, selectedSongId, selectedDiff, best, shelf } — safe to call repeatedly.
     *  shelf (LEGACY-SHELF): null = no button, { open } = is `songs` the list of the old ones?
     *  entering: the screen is about to open → the selected card is placed in view at once. */
    set(data = {}, entering = false) {
      const before = songId;
      const swapped = setShelf(data.shelf);                // LEGACY-SHELF
      if (data.selectedSongId) songId = data.selectedSongId;
      if (data.selectedDiff) diffId = data.selectedDiff;
      if (data.best) best = data.best;
      if (Array.isArray(data.songs)) { songs = data.songs; list.setSongs(songs); }
      paint();
      if (swapped && !entering && !reducedMotion()) {      // LEGACY-SHELF
        animate(list.el, [{ opacity: 0, transform: `translateX(${shelfOpen ? 18 : -18}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
      }
      if (entering || swapped) { list.layout(); list.reveal(true); } else if (songId !== before) list.reveal();
    },
    /** Arrow keys (desktop): the difficulty when it has the focus, otherwise the songs. */
    arrow(key) {
      const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
      const dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
      if (picker.el.contains(document.activeElement)) { picker.step(dx || dy); return; }
      const inList = list.el.contains(document.activeElement);
      selectSong(list.neighbour(dx, dy));
      if (inList) list.focusSelected();
    },
    setPreparing,
    layout: () => list.layout(),
    isPreparing: () => preparing,
    playBtn,
  };
}

// ---------------------------------------------------------------------------
// Settings (modal overlay)

export function createSettings({ onChange, onClose, hasHaptics = false }) {
  let s = {};

  const offsetOut = h('output', { class: 'set-val' }, '0 ms');
  const offset = createSlider({
    min: -300, max: 300, step: 5, value: 0, bipolar: true, label: 'Ritardo audio',
    onInput: (v) => { offsetOut.textContent = fmtMs(v); emit({ audioOffsetMs: v }); },
  });
  const minus = iconButton('minus', 'Diminuisci ritardo', 'icon-btn--sm');
  const plus = iconButton('plus', 'Aumenta ritardo', 'icon-btn--sm');
  onTap(minus, () => offset.nudge(-5), { guardMs: 60 });
  onTap(plus, () => offset.nudge(5), { guardMs: 60 });

  const quality = createSegmented({
    options: [{ id: 'auto', label: 'Auto' }, { id: 'high', label: 'Alta' }, { id: 'low', label: 'Bassa' }],
    value: 'auto', label: 'Grafica', cls: 'seg--sm',
    onChange: (id) => emit({ quality: id }),
  });

  const vib = hasHaptics && createSegmented({
    options: [{ id: 'off', label: 'Spenta' }, { id: 'light', label: 'Leggera' }, { id: 'strong', label: 'Forte' }],
    value: 'strong', label: 'Vibrazione', cls: 'seg--sm',
    onChange: (id) => emit({ haptics: id }),
  });

  const noFail = createSwitch({ value: false, label: 'Senza fallimento', onChange: (v) => emit({ noFail: v }) });

  const volOut = h('output', { class: 'set-val' }, '100%');
  const volume = createSlider({
    min: 0, max: 100, step: 1, value: 100, label: 'Volume',
    onInput: (v) => { volOut.textContent = v + '%'; emit({ volume: v / 100 }); },
  });

  const closeBtn = iconButton('close', 'Chiudi', 'btn-close');
  onTap(closeBtn, () => onClose && onClose());

  const row = (label, ctl, cls = '') => h('div', { class: 'set-row ' + cls }, [h('span', { class: 'set-label' }, label), h('div', { class: 'set-ctl' }, ctl)]);

  const panel = h('div', { class: 'panel settings-panel', 'data-scroll': '', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Impostazioni' }, [
    h('div', { class: 'panel-head' }, [svg(ICONS.gear, 'head-ico'), h('h2', null, 'Impostazioni'), closeBtn]),
    row('Ritardo audio', [minus, offset.el, plus, offsetOut], 'set-row--slider'),
    row('Grafica', [quality.el]),
    vib && row('Vibrazione', [vib.el]),
    row('Senza fallimento', [noFail.el]),
    row('Volume', [volume.el, volOut], 'set-row--slider set-row--vol'),
  ]);
  const backdrop = h('div', { class: 'overlay-backdrop' });
  backdrop.addEventListener('click', () => onClose && onClose());
  const el = h('section', { class: 'overlay scr-settings' }, [backdrop, panel]);

  function emit(patch) {
    Object.assign(s, patch);
    onChange && onChange(patch);
  }

  return {
    el,
    set(settings = {}) {
      s = { ...s, ...settings };
      const off = Number(s.audioOffsetMs) || 0;
      offset.set(off); offsetOut.textContent = fmtMs(offset.get());
      quality.set(['auto', 'high', 'low'].includes(s.quality) ? s.quality : 'auto');
      noFail.set(!!s.noFail);
      if (vib) vib.set(s.haptics || 'strong');
      const vol = Math.round(clamp01(s.volume ?? 1) * 100);
      volume.set(vol); volOut.textContent = vol + '%';
    },
    get: () => ({ ...s }),
    focus() { try { closeBtn.focus({ preventScroll: true }); } catch (_) { /* ignore */ } },
  };
}
