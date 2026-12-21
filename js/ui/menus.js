// Party Tunnel UI — menu screens: loading, title, song select, settings.
import { h, svg, onTap, clamp01, fmtInt, fmtTime, fmtMs } from './dom.js';
import { ICONS } from './icons.js';
import { createCover } from './covers.js';
import { createSlider, createSegmented, createSwitch, iconButton } from './controls.js';

// ---------------------------------------------------------------------------
// Shared bits

/** The animated psychedelic logo. size: 'xl' | 'md' | 'sm' | 'xs' */
export function createLogo(size, { tag = 'div' } = {}) {
  const word = (t) => h('span', { class: 'logo-w', 'data-t': t }, [
    h('span', { class: 'logo-glow', 'aria-hidden': 'true' }, t),
    h('span', { class: 'logo-fill' }, t),
  ]);
  return h(tag, { class: `logo logo--${size}`, 'aria-label': 'Party Tunnel' }, [word('PARTY'), ' ', word('TUNNEL')]);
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
    h('div', { class: 'title-halo', 'aria-hidden': 'true' }),
    h('div', { class: 'title-center' }, [
      createLogo('xl', { tag: 'h1' }),
      h('div', { class: 'tap-hint' }, 'tocca per iniziare'),
    ]),
    h('div', { class: 'rotate-hint', 'aria-hidden': 'true' }, [svg(ICONS.rotate)]),
    hit,
  ]);
  return { el, hit };
}

// ---------------------------------------------------------------------------
// Song select

export function createSelect({ onSelectSong, onSelectDifficulty, onPlay, onOpenSettings }) {
  let songs = [];
  let songId = null;
  let diffId = 'easy';
  let best = {};
  let preparing = false;
  let launchLockUntil = 0;
  let songsKey = '';

  const gear = iconButton('gear', 'Impostazioni', 'btn-gear');
  onTap(gear, () => onOpenSettings && onOpenSettings());

  const cardsWrap = h('div', { class: 'sel-songs', role: 'radiogroup', 'aria-label': 'Canzone' });
  const diffHost = h('div', { class: 'sel-diff' });
  let diffSeg = null;
  let diffKey = '';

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
    h('header', { class: 'sel-head' }, [createLogo('xs'), gear]),
    h('div', { class: 'sel-body' }, [
      cardsWrap,
      h('div', { class: 'sel-side' }, [diffHost, bestEl, playBtn]),
    ]),
  ]);

  function buildCards() {
    cardsWrap.textContent = '';
    songs.forEach((s, i) => {
      const meta = [s.bpm ? Math.round(s.bpm) + ' BPM' : null, fmtTime(s.duration) || null].filter(Boolean).join(' · ');
      const card = h('button', {
        type: 'button', class: 'song-card', role: 'radio', 'data-id': s.id,
        style: `--ha:${s.theme?.hueA ?? 300};--hb:${s.theme?.hueB ?? 185}`,
      }, [
        createCover(s, i),
        h('span', { class: 'sel-tick', 'aria-hidden': 'true' }, [svg(ICONS.check)]),
        h('span', { class: 'song-meta' }, [
          h('span', { class: 'song-title' }, s.title || s.id),
          meta ? h('span', { class: 'song-sub' }, meta) : null,
        ]),
      ]);
      onTap(card, () => {
        if (s.id === songId) return;
        songId = s.id;
        // keep the difficulty if the new song has it, else its first one
        const d = s.difficulties || [];
        if (d.length && !d.some((x) => x.id === diffId)) {
          diffId = d[0].id;
          onSelectDifficulty && onSelectDifficulty(diffId);
        }
        paint();
        onSelectSong && onSelectSong(s.id);
      }, { guardMs: 150 });
      cardsWrap.appendChild(card);
    });
    cardsWrap.style.setProperty('--count', String(Math.max(1, songs.length)));
    cardsWrap.classList.toggle('is-many', songs.length > 2);   // 3+ songs: 2-column grid
  }

  function buildDiff(song) {
    const diffs = (song?.difficulties?.length ? song.difficulties : [{ id: 'easy', label: 'Facile' }, { id: 'hard', label: 'Difficile' }]);
    const key = diffs.map((d) => d.id + d.label).join('|');
    if (key === diffKey && diffSeg) { diffSeg.set(diffId); return; }
    diffKey = key;
    diffSeg = createSegmented({
      options: diffs.map((d) => ({ id: d.id, label: String(d.label || d.id).toUpperCase() })),
      value: diffId,
      label: 'Difficoltà',
      cls: 'seg--diff',
      onChange: (id) => { diffId = id; paint(); onSelectDifficulty && onSelectDifficulty(id); },
    });
    diffHost.textContent = '';
    diffHost.appendChild(diffSeg.el);
  }

  function paint() {
    const song = songs.find((s) => s.id === songId) || songs[0];
    if (song && songId !== song.id) songId = song.id;
    for (const c of cardsWrap.children) {
      const on = c.dataset.id === songId;
      c.classList.toggle('is-sel', on);
      c.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    if (song) {
      el.style.setProperty('--ha', String(song.theme?.hueA ?? 300));
      el.style.setProperty('--hb', String(song.theme?.hueB ?? 185));
    }
    buildDiff(song);
    el.dataset.diff = diffId;

    const rec = best && best[`${songId}:${diffId}`];
    const hasRec = !!(rec && (rec.score > 0 || rec.rank));
    bestEl.classList.toggle('is-empty', !hasRec);
    bestRank.className = rankClass(hasRec ? rec.rank : null);
    bestRank.textContent = hasRec && rec.rank ? rec.rank : '—';
    bestScore.textContent = hasRec ? fmtInt(rec.score) : '';
    bestFC.hidden = !(hasRec && rec.fullCombo);
    playBtn.setAttribute('aria-label', `Gioca ${song?.title || ''} ${diffId === 'hard' ? 'difficile' : 'facile'}`.trim());
  }

  function setPreparing(on) {
    preparing = !!on;
    playBtn.classList.toggle('is-busy', preparing);
    playBtn.setAttribute('aria-busy', preparing ? 'true' : 'false');
    if (!preparing) launchLockUntil = 0;
  }

  return {
    el,
    /** data: { songs, selectedSongId, selectedDiff, best } — safe to call repeatedly. */
    set(data = {}) {
      if (Array.isArray(data.songs)) {
        songs = data.songs;
        const key = songs.map((s) => [s.id, s.title, s.bpm, s.duration, s.theme?.hueA, s.theme?.hueB].join('~')).join('|');
        if (key !== songsKey) { songsKey = key; buildCards(); }
      }
      if (data.selectedSongId) songId = data.selectedSongId;
      if (data.selectedDiff) diffId = data.selectedDiff;
      if (data.best) best = data.best;
      paint();
    },
    setPreparing,
    isPreparing: () => preparing,
    playBtn,
  };
}

// ---------------------------------------------------------------------------
// Settings (modal overlay)

export function createSettings({ onChange, onClose }) {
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
      const vol = Math.round(clamp01(s.volume ?? 1) * 100);
      volume.set(vol); volOut.textContent = vol + '%';
    },
    get: () => ({ ...s }),
    focus() { try { closeBtn.focus({ preventScroll: true }); } catch (_) { /* ignore */ } },
  };
}
