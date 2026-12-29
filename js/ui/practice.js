// Party Tunnel UI — the practice page: speed, which notes, which stretch of the song, how it repeats. Nothing here decides anything:
// the state goes to js/main.js with every change (on.change) and starts with the cut.
//
// Stretches are in bars; the ends move two bars at a time (PRACTICE.SNAP) and never closer than four.
import { h, svg, onTap, clamp, alongWidth, lie, fmtTime } from './dom.js';
import { createSlider, createSegmented, createSwitch, iconButton } from './controls.js';
import { createSlot } from './cut.js';
import { diffLabel } from './diff.js';
import { COLORS } from '../config.js';
import { PRACTICE, speedOf } from '../game/practice.js';
import { say, t, fmtPer } from '../i18n.js';

const WAVES = 72;
const ORANGE = COLORS.NOTE_L_BASE, BLUE = COLORS.NOTE_R_BASE;
export const partName = (p) => t(`part.${p.kind}`) + (p.n ? ` ${p.n}` : '');
export const onlyName = (only) => (only === 'L' ? t('notesOrange') : only === 'R' ? t('notesBlue') : '');

/** on: { back(), change(state, what), tick() } */
export function createPractice(m, on) {
  // what is shown: song, chart and stretch
  const S = { songId: null, diffId: null, speed: 100, only: 'A', loop: true, auto: false, from: 0, to: 0 };
  let edges = [0, 1], n = 1, parts = [], weak = null, bad = null;

  const back = iconButton('back', 'back');
  onTap(back, () => on.back());
  const which = h('p', { class: 'dim' });

  const speedOut = h('b', { class: 'big-val' });
  const speed = createSlider({ min: PRACTICE.MIN, max: PRACTICE.MAX, step: PRACTICE.STEP, value: 100, label: 'speed', onInput: (v) => put({ speed: v }, 'speed') });
  const slower = iconButton('minus', 'slower'), faster = iconButton('plus', 'faster');
  onTap(slower, () => put({ speed: speedOf(S.speed - PRACTICE.STEP) }, 'speed'), { guardMs: 60 });
  onTap(faster, () => put({ speed: speedOf(S.speed + PRACTICE.STEP) }, 'speed'), { guardMs: 60 });

  const only = createSegmented({
    options: [{ id: 'A', label: 'notesAll', dots: [ORANGE, BLUE] }, { id: 'L', label: 'notesOrange', dots: [ORANGE] }, { id: 'R', label: 'notesBlue', dots: [BLUE] }],
    value: 'A', label: 'notes', cls: 'seg--notes', onChange: (id) => { put({ only: id }, 'only'); on.tick(); },
  });

  // ---- the stretch
  const rangeOut = h('b');
  const bars = Array.from({ length: WAVES }, () => h('i'));
  const win = h('div', { class: 'line-win' });
  const grip = (key, label) => {
    const g = h('div', { class: 'line-grip', role: 'slider', tabindex: '0', 'data-aria': label });
    g.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (d) { e.preventDefault(); e.stopPropagation(); move(key, S[key] + d * PRACTICE.SNAP); }
    });
    return g;
  };
  const gripA = grip('from', 'stretchFrom'), gripB = grip('to', 'stretchTo');
  const line = h('div', { class: 'line' }, [h('div', { class: 'wave', 'aria-hidden': 'true', 'data-glide': 'one' }, bars), win, gripA, gripB]);
  function move(key, bar) {
    let b = clamp(Math.round(bar / PRACTICE.SNAP) * PRACTICE.SNAP, 0, n);
    if (key === 'to' && bar > n - PRACTICE.SNAP / 2) b = n;          // the last bars may not be an even number
    const least = Math.min(PRACTICE.MIN_BARS, n);
    b = key === 'from' ? clamp(b, 0, S.to - least) : clamp(b, S.from + least, n);
    if (b !== S[key]) { put({ [key]: b }, 'stretch'); on.tick(); }
  }
  let held = null;
  const barAt = (e) => { const k = alongWidth(line, e); return k === null ? null : k * n; };
  line.addEventListener('pointerdown', (e) => {                       // the nearer end follows the finger
    if (held || (e.button !== undefined && e.button > 0)) return;
    const b = barAt(e);
    if (b === null) return;
    held = { id: e.pointerId, key: Math.abs(b - S.from) <= Math.abs(b - S.to) ? 'from' : 'to', lay: lie.sin };
    try { line.setPointerCapture(e.pointerId); } catch (_) { /* simulated */ }
    e.preventDefault(); move(held.key, b);
  });
  line.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    if (lie.sin !== held.lay || line.closest('.is-turning')) { held = null; return; }      // the phone is being turned: it lets go
    move(held.key, barAt(e) ?? S[held.key]);
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) line.addEventListener(k, (e) => { if (held && e.pointerId === held.id) held = null; });
  const quick = h('div', { class: 'quick', 'data-scroll': 'x' });
  quick.addEventListener('wheel', (e) => {                            // a mouse without a sideways wheel
    if (e.deltaX || !e.deltaY || e.ctrlKey || quick.scrollWidth - quick.clientWidth < 2) return;
    quick.scrollLeft += e.deltaY; e.preventDefault();
  }, { passive: false });

  // ---- repeating
  const loopText = h('span'), autoText = say(h('span'), 'auto'), autoNote = h('small', { class: 'dim' });
  const loop = createSwitch({ value: true, label: 'repeatStretch', onChange: (v) => { put({ loop: v, auto: v && S.auto }, 'loop'); on.tick(); } });
  const auto = createSwitch({ value: false, label: 'auto', onChange: (v) => { put({ auto: v, loop: v || S.loop }, 'auto'); on.tick(); } });
  const row = (text, sw, cls = '') => {                              // the whole line is the switch
    const r = h('div', { class: `tog ${cls}` }, [text, sw.el]);
    r.addEventListener('click', (e) => { if (!sw.el.contains(e.target)) sw.el.click(); });
    return r;
  };
  const autoRow = row(h('span', null, [autoText, autoNote]), auto, 'tog-auto');

  const sum = h('b'), slot = createSlot('R');
  const el = h('section', { class: 'screen scr-practice scr-deep' }, [
    h('header', { class: 'head' }, [back, h('div', null, [say(h('h2'), 'practice'), which])]),
    h('div', { class: 'work', 'data-scroll': 'y' }, [
      h('section', { class: 'w-speed' }, [h('h3', null, [say(h('span'), 'speed'), speedOut]), h('div', { class: 'speed' }, [slower, speed.el, faster])]),
      h('section', { class: 'w-notes' }, [h('h3', null, [say(h('span'), 'notes')]), only.el]),
      h('section', { class: 'w-line' }, [h('h3', null, [say(h('span'), 'stretch'), rangeOut]), line, quick]),
      h('section', { class: 'w-tog' }, [row(loopText, loop), autoRow]),
    ]),
    h('div', { class: 'dock' }, [h('div', { class: 'go' }, [h('div', { class: 'sum' }, [sum, say(h('span', { class: 'dim' }), 'practiceFree')]), slot])]),
  ]);

  const timeOf = (bar) => fmtTime(edges[clamp(bar, 0, n)]);
  const choices = () => {
    const whole = parts.filter((p) => p.kind === 'whole'), rest = parts.filter((p) => p.kind !== 'whole');
    return [...whole, ...(weak ? [{ kind: 'weak', n: 0, ...weak }] : []), ...rest];
  };
  function put(patch, what) {
    Object.assign(S, patch);
    paint();
    on.change({ ...S }, what);
  }
  function paintQuick() {
    quick.replaceChildren(...choices().map((p) => {
      const b = h('button', { type: 'button', class: 'chip', 'data-from': p.from, 'data-to': p.to }, [p.kind === 'weak' ? h('em') : null, h('span', null, partName(p))]);
      onTap(b, () => { put({ from: p.from, to: p.to }, 'stretch'); on.tick(); }, { guardMs: 120 });
      return b;
    }));
  }
  function paint() {
    const song = m.songs.find((s) => s.id === S.songId);
    which.textContent = song ? `${song.title}, ${diffLabel(S.diffId)}` : '';
    speedOut.textContent = fmtPer(S.speed); speed.set(S.speed); only.set(S.only);
    rangeOut.textContent = t('range', { a: timeOf(S.from), b: timeOf(S.to) });
    const a = S.from / n, b = S.to / n, pc = (v) => `${(v * 100).toFixed(2)}%`;
    win.style.left = gripA.style.left = pc(a); win.style.width = pc(b - a); gripB.style.left = pc(b);
    gripA.setAttribute('aria-valuetext', timeOf(S.from)); gripB.setAttribute('aria-valuetext', timeOf(S.to));
    bars.forEach((el2, i) => { const x = (i + 0.5) / WAVES * n; el2.classList.toggle('is-out', x < S.from || x > S.to); el2.classList.toggle('is-bad', !!weak && x >= weak.from && x < weak.to); });
    let first = true;
    for (const c of quick.children) { const yes = first && +c.dataset.from === S.from && +c.dataset.to === S.to; if (yes) first = false; c.classList.toggle('is-on', yes); c.setAttribute('aria-pressed', String(yes)); }
    const whole = S.from === 0 && S.to === n, can = S.speed < 100;
    loopText.textContent = t(whole ? 'repeatSong' : 'repeatStretch');
    loop.set(S.loop); auto.set(S.auto && can); auto.el.disabled = !can; autoRow.classList.toggle('is-off', !can);
    autoNote.textContent = t(can ? 'autoHow' : 'autoNeed');
    sum.textContent = [fmtPer(S.speed), onlyName(S.only)].filter(Boolean).join(', ');
    slot.dataset.color = S.diffId || '';
  }

  return {
    el, slot, WAVES,
    paint() { paintQuick(); paint(); },
    /** { songId, diffId, speed, only, loop, auto, from, to (bars), edges (seconds), parts, weak } — whatever is given */
    set(d) {
      for (const k of Object.keys(S)) if (d[k] !== undefined) S[k] = d[k];
      if (d.edges) { edges = d.edges; n = Math.max(1, edges.length - 1); }
      if (d.parts) parts = d.parts;
      if (d.weak !== undefined) weak = d.weak;
      S.to = clamp(S.to || n, 1, n); S.from = clamp(S.from, 0, S.to - 1);
      el.classList.toggle('is-waiting', !d.edges && !!d.waiting);
      paintQuick(); paint();
      const c = [...quick.children].find((x) => x.classList.contains('is-on'));
      quick.scrollLeft = c ? c.offsetLeft - (quick.clientWidth - c.offsetWidth) / 2 : 0;
    },
    /** Loudness of the song, 0..1, WAVES numbers; null: not known yet. */
    wave(w) { bars.forEach((b, i) => { b.style.height = `${Math.round((w ? Math.max(0.08, w[i]) : 0.12) * 100)}%`; }); line.classList.toggle('is-flat', !w); },
    get state() { return { ...S }; },
  };
}
