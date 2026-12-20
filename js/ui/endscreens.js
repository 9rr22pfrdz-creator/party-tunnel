// Party Tunnel UI — pause overlay, results and fail screens.
import { h, onTap, fmtInt, fmtPct, toPercent, clamp01, reducedMotion, createDigits } from './dom.js';
import { textButton } from './controls.js';
import { rankClass } from './menus.js';

const ARM_MS = 750;   // buttons ignore taps right after the screen appears (thumbs are mid-swipe)

function diffLabel(song, diffId) {
  const d = song?.difficulties?.find((x) => x.id === diffId);
  return String(d?.label || (diffId === 'hard' ? 'Difficile' : 'Facile')).toUpperCase();
}

function songLine(song, diffId) {
  return h('div', { class: 'song-line' }, [
    h('span', { class: 'sl-title' }, song?.title || ''),
    h('span', { class: 'sl-diff diff-' + (diffId || 'easy') }, diffLabel(song, diffId)),
  ]);
}

/** Temporarily ignore taps on a screen (see dom.onTap: [data-armed="0"]). */
function arm(el, ms) {
  el.dataset.armed = '0';
  clearTimeout(el._armT);
  el._armT = setTimeout(() => { el.dataset.armed = '1'; }, ms);
}

// ---------------------------------------------------------------------------
// Pause

export function createPause({ onResume, onRestart, onMenu }) {
  const resume = textButton('Riprendi', { icon: 'play', kind: 'primary', cls: 'btn-resume' });
  const restart = textButton('Ricomincia', { icon: 'retry' });
  const menu = textButton('Menu', { icon: 'menu' });
  onTap(resume, () => onResume && onResume(), { guardMs: 500 });
  onTap(restart, () => onRestart && onRestart(), { guardMs: 800 });
  onTap(menu, () => onMenu && onMenu(), { guardMs: 800 });
  const lineHost = h('div', { class: 'pause-song' });
  const el = h('section', { class: 'overlay scr-pause' }, [
    h('div', { class: 'overlay-backdrop overlay-backdrop--dark' }),
    h('div', { class: 'pause-box' }, [
      h('h2', { class: 'big-title' }, 'PAUSA'),
      lineHost,
      h('div', { class: 'btn-row btn-row--pause' }, [restart, resume, menu]),
    ]),
  ]);
  return {
    el,
    resumeBtn: resume,
    show({ song, diffId } = {}) {
      lineHost.textContent = '';
      if (song) lineHost.appendChild(songLine(song, diffId));
      arm(el, 220);
    },
  };
}

// ---------------------------------------------------------------------------
// Results

export function createResults({ onRestart, onMenu }) {
  const rankLetter = h('span', { class: 'res-rank-txt' }, 'S');
  const rankEl = h('div', { class: 'res-rank rk-S' }, [h('span', { class: 'res-rank-burst', 'aria-hidden': 'true' }), rankLetter]);
  const scoreEl = h('div', { class: 'res-score' });
  const scoreDigits = createDigits(scoreEl);
  const badgeRecord = h('span', { class: 'badge badge--record' }, 'NUOVO RECORD');
  const badgeFC = h('span', { class: 'badge badge--fc' }, 'FULL COMBO');
  const badges = h('div', { class: 'res-badges' }, [badgeRecord, badgeFC]);
  const stat = (label) => {
    const b = h('b', null, '');
    return { el: h('div', { class: 'stat' }, [b, h('small', null, label)]), b };
  };
  const sAcc = stat('Precisione');
  const sCombo = stat('Combo max');
  const sNotes = stat('Note');
  const retry = textButton('Riprova', { icon: 'retry', kind: 'primary' });
  const menu = textButton('Menu', { icon: 'menu' });
  onTap(retry, () => onRestart && onRestart(), { guardMs: 800 });
  onTap(menu, () => onMenu && onMenu(), { guardMs: 800 });
  const lineHost = h('div', { class: 'res-head' });

  const el = h('section', { class: 'screen scr-results' }, [
    h('div', { class: 'res-main' }, [
      rankEl,
      h('div', { class: 'res-info' }, [
        lineHost,
        scoreEl,
        badges,
        h('div', { class: 'res-stats' }, [sAcc.el, sCombo.el, sNotes.el]),
        h('div', { class: 'btn-row' }, [menu, retry]),
      ]),
    ]),
  ]);

  let raf = 0;
  function countUp(target) {
    cancelAnimationFrame(raf);
    if (reducedMotion() || target <= 0) { scoreDigits.set(fmtInt(target)); return; }
    const dur = Math.min(1600, 700 + target / 2500);
    const t0 = performance.now() + 250;
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / dur));
      const e = 1 - Math.pow(1 - k, 3);
      scoreDigits.set(fmtInt(target * e));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    scoreDigits.set('0');
    raf = requestAnimationFrame(step);
  }

  return {
    el,
    show(r = {}) {
      lineHost.textContent = '';
      if (r.song) lineHost.appendChild(songLine(r.song, r.diffId));
      const rank = r.rank || 'D';
      rankLetter.textContent = rank;
      rankEl.className = 'res-rank ' + rankClass(rank).replace('rk ', '');
      const total = Math.max(0, r.total | 0);
      const hits = Math.max(0, r.hits | 0);
      sAcc.b.textContent = fmtPct(toPercent(r.accuracy), 1);
      sCombo.b.textContent = fmtInt(r.maxCombo || 0);
      sNotes.b.textContent = `${hits}/${total}`;
      badgeRecord.hidden = !r.newRecord;
      badgeFC.hidden = !r.fullCombo;
      badges.hidden = !r.newRecord && !r.fullCombo;
      el.classList.toggle('has-badges', !badges.hidden);
      // restart the entrance animations
      el.classList.remove('play-in');
      void el.offsetWidth; // one-off reflow when the screen opens (not per frame)
      el.classList.add('play-in');
      countUp(Math.max(0, Math.round(r.score || 0)));
      arm(el, ARM_MS + 250);
    },
    hide() { cancelAnimationFrame(raf); },
  };
}

// ---------------------------------------------------------------------------
// Fail

export function createFail({ onRestart, onMenu }) {
  const pctEl = h('b', { class: 'fail-pct' }, '0%');
  const fill = h('i');
  const retry = textButton('Riprova', { icon: 'retry', kind: 'primary' });
  const menu = textButton('Menu', { icon: 'menu' });
  onTap(retry, () => onRestart && onRestart(), { guardMs: 800 });
  onTap(menu, () => onMenu && onMenu(), { guardMs: 800 });
  const lineHost = h('div', { class: 'fail-song' });
  const el = h('section', { class: 'screen scr-fail' }, [
    h('div', { class: 'fail-box' }, [
      h('h2', { class: 'fail-title', 'data-t': 'FALLITO' }, 'FALLITO'),
      lineHost,
      h('div', { class: 'fail-prog' }, [h('div', { class: 'fail-bar' }, [fill]), pctEl]),
      h('div', { class: 'btn-row' }, [menu, retry]),
    ]),
  ]);
  return {
    el,
    show({ song, diffId, progress } = {}) {
      lineHost.textContent = '';
      if (song) lineHost.appendChild(songLine(song, diffId));
      const p = clamp01(progress > 1 ? progress / 100 : progress || 0);
      pctEl.textContent = Math.floor(p * 100) + '%';
      fill.style.transition = 'none';
      fill.style.transform = 'scaleX(0)';
      el.classList.remove('play-in');
      void el.offsetWidth; // one-off reflow to restart the entrance animation
      el.classList.add('play-in');
      fill.style.transition = '';
      fill.style.transform = `scaleX(${p.toFixed(4)})`;
      arm(el, ARM_MS + 300);
    },
  };
}
