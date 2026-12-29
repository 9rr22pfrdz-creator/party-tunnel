// Party Tunnel UI — pause, end of the song, failed, end of a marathon.
import { h, onTap, toPercent, clamp01, reducedMotion, createDigits } from './dom.js';
import { textButton } from './controls.js';
import { createSlot } from './cut.js';
import { diffLabel, diffClass } from './diff.js';
import { say, t, fmtInt, fmtPct, fmtPer } from '../i18n.js';

const ARM_MS = 750;   // nothing answers right after the screen appears (thumbs are mid-swipe)

function songLine(song, diffId) {
  return h('div', { class: 'song-line' }, [
    h('span', { class: 'sl-title' }, song?.title || ''),
    diffId ? h('span', { class: `sl-diff ${diffClass(diffId)}` }, diffLabel(diffId)) : null,
  ]);
}

/** Temporarily ignore taps and cuts on a screen (see dom.onTap: [data-armed="0"]). */
function arm(el, ms) {
  el.dataset.armed = '0';
  clearTimeout(el._armT);
  el._armT = setTimeout(() => { el.dataset.armed = '1'; }, ms);
}
function playIn(el) {                       // the entrance again
  el.classList.remove('play-in');
  void el.offsetWidth;
  el.classList.add('play-in');
}

export function createPause({ onResume, onRestart, onMenu }) {
  const resume = textButton('resume', { icon: 'play', kind: 'primary', cls: 'btn-resume' });
  const restart = textButton('restart', { icon: 'retry' });
  const menu = textButton('menu', { icon: 'menu' });
  onTap(resume, () => onResume(), { guardMs: 500 });
  onTap(restart, () => onRestart(), { guardMs: 800 });
  onTap(menu, () => onMenu(), { guardMs: 800 });
  const lineHost = h('div', { class: 'pause-song' });
  const el = h('section', { class: 'overlay scr-pause' }, [
    h('div', { class: 'overlay-backdrop overlay-backdrop--dark' }),
    h('div', { class: 'pause-box' }, [
      say(h('h2', { class: 'big-title' }), 'paused'),
      lineHost,
      h('div', { class: 'btn-row btn-row--pause' }, [restart, resume, menu]),
    ]),
  ]);
  return {
    el,
    resumeBtn: resume,
    /** run: a marathon ends where the player stops. */
    show({ song, diffId, run } = {}) {
      lineHost.replaceChildren(...(song ? [songLine(song, diffId)] : []));
      say(menu.querySelector('.btn-label'), run ? 'run.stop' : 'menu');
      arm(el, 220);
    },
  };
}

/** What both ends have: the cube (cut = again), the weak spot, where to go. on: { songs(), albums(), next(), weak() } */
function createWays(cutWord, on, withNext, nextWord = 'next') {
  const slot = createSlot('D');
  const weakAt = h('span', { class: 'dim' });
  const weak = h('button', { type: 'button', class: 'btn btn-weak' }, [say(h('span'), 'trainWeak'), weakAt]);
  onTap(weak, () => on.weak(), { guardMs: 600 });
  const songs = textButton('songs'), albums = textButton('albums'), next = withNext && textButton(nextWord, { kind: 'hot' });
  onTap(songs, () => on.songs(), { guardMs: 600 });
  onTap(albums, () => on.albums(), { guardMs: 600 });
  if (next) onTap(next, () => on.next(), { guardMs: 600 });
  return {
    slot,
    parts: [h('div', { class: 'end-go' }, [slot, say(h('p', { class: 'cut-word' }), cutWord)]),
      h('div', { class: 'ways' }, [weak, h('nav', { class: next ? 'three' : 'two' }, [songs, albums, next])])],
    set({ diffId, weak: w }) {
      slot.dataset.color = diffId;
      weak.hidden = !w;
      weakAt.textContent = w ? t('range', { a: w.a, b: w.b }) : '';
    },
  };
}

export function createResults(on) {
  const rankLetter = h('span', { class: 'res-rank-txt', 'data-glide': 'text' }, 'S');
  const rankEl = h('div', { class: 'res-rank rk-S' }, [h('span', { class: 'res-rank-burst', 'aria-hidden': 'true', 'data-glide': 'one' }), rankLetter]);
  const scoreEl = h('div', { class: 'res-score' });
  const scoreDigits = createDigits(scoreEl);
  const badgeRecord = say(h('span', { class: 'badge badge--record' }), 'newRecord');
  const badgeFC = say(h('span', { class: 'badge badge--fc' }), 'fullCombo');
  const badges = h('div', { class: 'res-badges' }, [badgeRecord, badgeFC]);
  const stat = (label) => { const b = h('b'); return { el: h('div', { class: 'stat' }, [b, say(h('small'), label)]), b }; };
  const sAcc = stat('accuracy'), sCombo = stat('maxCombo'), sNotes = stat('notes');
  const lineHost = h('div', { class: 'res-head' });
  const ways = createWays('again', on, true);

  const el = h('section', { class: 'screen scr-end scr-results go' }, [
    h('div', { class: 'end-top' }, [rankEl, h('div', { class: 'res-info' }, [lineHost, scoreEl, badges, h('div', { class: 'res-stats' }, [sAcc.el, sCombo.el, sNotes.el])])]),
    ...ways.parts,
  ]);

  let raf = 0;
  function countUp(target) {
    cancelAnimationFrame(raf);
    if (reducedMotion() || target <= 0) { scoreDigits.set(fmtInt(target)); return; }
    const dur = Math.min(1600, 700 + target / 2500);
    const t0 = performance.now() + 250;
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / dur));
      scoreDigits.set(fmtInt(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    scoreDigits.set('0');
    raf = requestAnimationFrame(step);
  }

  return {
    el, slot: ways.slot,
    /** { song, diffId, score, accuracy, rank, maxCombo, hits, total, fullCombo, newRecord, weak: { a, b } | null } */
    show(r = {}) {
      lineHost.replaceChildren(...(r.song ? [songLine(r.song, r.diffId)] : []));
      const rank = r.rank || 'D';
      rankLetter.textContent = rank;
      rankEl.className = `res-rank rk-${rank}`;
      sAcc.b.textContent = fmtPct(toPercent(r.accuracy));
      sCombo.b.textContent = fmtInt(r.maxCombo || 0);
      sNotes.b.textContent = `${Math.max(0, r.hits | 0)}/${Math.max(0, r.total | 0)}`;
      badgeRecord.hidden = !r.newRecord;
      badgeFC.hidden = !r.fullCombo;
      badges.hidden = !r.newRecord && !r.fullCombo;
      ways.set(r);
      playIn(el);
      countUp(Math.max(0, Math.round(r.score || 0)));
      arm(el, ARM_MS + 250);
    },
    hide() { cancelAnimationFrame(raf); },
  };
}

/** on: { marathon(), songs(), albums() } */
export function createRunEnd(on) {
  const title = h('h2', { class: 'fail-title run-title' });
  const lineHost = h('div', { class: 'res-head' }), scoreEl = h('div', { class: 'res-score' }), digits = createDigits(scoreEl);
  const badge = say(h('span', { class: 'badge badge--record' }), 'newRecord'), badges = h('div', { class: 'res-badges' }, [badge]);
  const fill = h('i'), share = h('p', { class: 'dim run-share' });
  const stat = (label) => { const b = h('b'); return { el: h('div', { class: 'stat' }, [b, say(h('small'), label)]), b }; };
  const sSong = stat('run.reached'), sAcc = stat('accuracy'), sCombo = stat('maxCombo');
  const ways = createWays('retry', { ...on, next: on.marathon }, true, 'marathon');
  const el = h('section', { class: 'screen scr-end scr-runend go' }, [
    h('div', { class: 'end-top' }, [title, lineHost, scoreEl, badges, h('div', { class: 'run-bar' }, [fill]), share, h('div', { class: 'res-stats' }, [sSong.el, sAcc.el, sCombo.el])]),
    ...ways.parts,
  ]);
  return {
    el, slot: ways.slot,
    /** What createRun().results() says, and { song, index, diffId, newRecord }. */
    show(r = {}) {
      title.textContent = title.dataset.t = t(r.done ? 'run.done' : 'run.over');
      title.classList.toggle('is-done', !!r.done);
      lineHost.replaceChildren(...(r.song ? [songLine(r.song, r.diffId)] : []));
      digits.set(fmtInt(r.score));
      badges.hidden = !r.newRecord;
      fill.style.width = `${(clamp01(r.share) * 100).toFixed(2)}%`;
      share.textContent = t('run.share', { p: fmtPct(r.share * 100) });
      sSong.b.textContent = `${r.index + 1}/${r.of}`;
      sAcc.b.textContent = fmtPct(r.accuracy);
      sCombo.b.textContent = fmtInt(r.maxCombo);
      ways.set({ diffId: r.diffId });
      playIn(el);
      arm(el, ARM_MS + 300);
    },
  };
}

export function createFail(on) {
  const pctEl = h('b', { class: 'fail-pct' });
  const fill = h('i');
  const lineHost = h('div', { class: 'fail-song' });
  const title = say(h('h2', { class: 'fail-title' }), 'failed');
  const ways = createWays('retry', on, false);
  const el = h('section', { class: 'screen scr-end scr-fail go' }, [
    h('div', { class: 'end-top fail-top' }, [title, lineHost, h('div', { class: 'fail-prog' }, [h('div', { class: 'fail-bar' }, [fill]), pctEl])]),
    ...ways.parts,
  ]);
  return {
    el, slot: ways.slot,
    show({ song, diffId, progress, weak } = {}) {
      lineHost.replaceChildren(...(song ? [songLine(song, diffId)] : []));
      title.dataset.t = t('failed');
      const p = clamp01(progress || 0);
      pctEl.textContent = fmtPer(Math.floor(p * 100));
      ways.set({ diffId, weak });
      fill.style.transition = 'none';
      fill.style.transform = 'scaleX(0)';
      playIn(el);
      fill.style.transition = '';
      fill.style.transform = `scaleX(${p.toFixed(4)})`;
      arm(el, ARM_MS + 300);
    },
  };
}
