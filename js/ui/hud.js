// Party Tunnel UI — in-game HUD. A slim top band only; the center of the screen stays
// free for the note grid. update() runs every frame: it caches what is displayed and
// only touches the DOM when a visible value actually changes (bars use transforms).
import { h, svg, onTap, clamp01, toPercent, animate, reducedMotion, createDigits } from './dom.js';
import { ICONS } from './icons.js';
import { textButton } from './controls.js';
import { fmtInt, fmtPct, say, sayAria, t } from '../i18n.js';

const RING_R = 19;
const RING_C = 2 * Math.PI * RING_R;

export function createHUD({ onPause, onExit }) {
  const progFill = h('i');
  const prog = h('div', { class: 'hud-prog', 'aria-hidden': 'true' }, [progFill]);

  const pauseBtn = sayAria(h('button', { type: 'button', class: 'hud-pause' }, [svg(ICONS.pause)]), 'pause');
  onTap(pauseBtn, () => onPause && onPause(), { guardMs: 400 });

  const ringFg = svgEl('circle', { class: 'ring-fg', cx: 22, cy: 22, r: RING_R, 'stroke-dasharray': RING_C.toFixed(2), 'stroke-dashoffset': RING_C.toFixed(2) });
  const ring = svgEl('svg', { class: 'ring', viewBox: '0 0 44 44', 'aria-hidden': 'true' }, [
    svgEl('circle', { class: 'ring-bg', cx: 22, cy: 22, r: RING_R }),
    ringFg,
  ]);
  const multTxt = h('span', { class: 'mult-txt' }, '×1');
  const mult = h('div', { class: 'hud-mult m1', 'data-glide': 'one' }, [ring, multTxt]);

  const comboNum = h('b', { class: 'combo-num' }, '0');
  const comboDigits = createDigits(comboNum);
  const combo = h('div', { class: 'hud-combo is-zero' }, [comboNum, say(h('small'), 'combo')]);

  const scoreEl = h('div', { class: 'hud-score' });
  const scoreDigits = createDigits(scoreEl);
  const accEl = h('div', { class: 'hud-acc' }, '—');
  const runEl = h('div', { class: 'hud-run' });       // marathon: which song of how many

  const energyFill = h('i');
  const energy = h('div', { class: 'hud-energy e-hi', 'aria-hidden': 'true' }, [
    svg(ICONS.bolt, 'energy-ico'),
    h('div', { class: 'energy-bar' }, [energyFill]),
  ]);

  const band = h('div', { class: 'hud-band' }, [
    h('div', { class: 'hud-left' }, [pauseBtn, mult, combo]),
    h('div', { class: 'hud-center' }, [scoreEl, h('div', { class: 'hud-under' }, [accEl, runEl])]),
    h('div', { class: 'hud-right' }, [energy]),
  ]);

  // practice: what is being repeated, and the way out; nothing else to touch while playing
  const drillMain = h('b'), drillInfo = h('span'), drillClean = say(h('div', { class: 'drill-clean', 'aria-live': 'polite' }), 'cleanLap');
  const exit = textButton('exit', { cls: 'btn-exit' });
  onTap(exit, () => onExit && onExit(), { guardMs: 600 });
  const drill = h('div', { class: 'drill' }, [h('p', null, [drillMain, drillInfo]), drillClean, exit]);
  let drilling = false;

  // marathon: the song that comes in says its name, while there is nothing to cut yet
  const nowN = h('span'), nowT = h('b'), now = h('div', { class: 'run-now', 'aria-live': 'polite' }, [nowN, nowT]);
  let run = false, nowAnim = null;

  const el = h('div', { class: 'hud' }, [h('div', { class: 'hud-scrim', 'aria-hidden': 'true', 'data-glide': 'fade' }), prog, band, drill, now]);

  // ---- per-frame cache ------------------------------------------------------
  const last = {};
  let comboAnim = null, multAnim = null;
  let breakTimer = 0;
  let insetsCache = null;

  function reset() {
    for (const k of Object.keys(last)) delete last[k];
    combo.classList.remove('is-broken');
    update({ score: 0, combo: 0, multiplier: 1, multProgress: 0, accuracy: null, energy: run ? 1 : 0.5, progress: 0 }, true);
  }

  function update(d, silent = false) {
    if (!d) return;
    // Score
    const score = Math.max(0, Math.round(d.score || 0));
    if (score !== last.score) { last.score = score; scoreDigits.set(fmtInt(score)); }

    // Accuracy (string compare → DOM only when the shown text changes)
    const accTxt = fmtPct(toPercent(d.accuracy));
    if (accTxt !== last.acc) { last.acc = accTxt; accEl.textContent = accTxt; }

    // Combo
    const c = Math.max(0, d.combo | 0);
    if (c !== last.combo) {
      const prev = last.combo;
      last.combo = c;
      comboDigits.set(String(c));
      combo.classList.toggle('is-zero', c === 0);
      if (!silent && prev !== undefined) {
        if (c > prev) popCombo();
        else if (c === 0 && prev > 0) breakCombo();
      }
    }

    // Multiplier level + ring
    const m = d.multiplier > 1 ? d.multiplier | 0 : 1;
    if (m !== last.mult) {
      const prev = last.mult;
      last.mult = m;
      multTxt.textContent = '×' + m;
      mult.className = 'hud-mult m' + m;
      if (!silent && prev !== undefined) pulseMult(m > prev);
    }
    const mp = Math.round(clamp01(d.multProgress) * 120) / 120;
    if (mp !== last.mp) {
      last.mp = mp;
      ringFg.setAttribute('stroke-dashoffset', (RING_C * (1 - mp)).toFixed(2));
    }

    // Energy
    const e = Math.round(clamp01(d.energy ?? 0.5) * 300) / 300;
    if (e !== last.energy) {
      last.energy = e;
      energyFill.style.transform = `scaleX(${e})`;
      const state = (run ? e > 0.5 : e >= 0.5) ? 'e-hi' : (run ? e > 0.25 : e >= 0.25) ? 'e-mid' : 'e-low';      // marathon: red = one more mistake and it is over
      if (state !== last.eState) {
        energy.classList.remove('e-hi', 'e-mid', 'e-low');   // all: reset() forgets which one was on
        energy.classList.add(state);
        last.eState = state;
      }
    }

    // Song progress (top edge line)
    const p = Math.round(clamp01(d.progress) * 1500) / 1500;
    if (p !== last.progress) { last.progress = p; progFill.style.transform = `scaleX(${p})`; }
  }

  function popCombo() {
    if (reducedMotion()) return;
    if (comboAnim) comboAnim.cancel();
    comboAnim = animate(comboNum, [{ transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 150, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }

  function breakCombo() {
    combo.classList.add('is-broken');
    clearTimeout(breakTimer);
    breakTimer = setTimeout(() => combo.classList.remove('is-broken'), 520);
    if (!reducedMotion()) {
      animate(combo, [
        { transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' },
        { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' },
      ], { duration: 260, easing: 'ease-out' });
    }
  }

  function pulseMult(up) {
    if (multAnim) multAnim.cancel();
    if (reducedMotion()) return;
    multAnim = animate(mult, up
      ? [{ transform: 'scale(1.35)', filter: 'brightness(1.8)' }, { transform: 'scale(1)', filter: 'brightness(1)' }]
      : [{ transform: 'scale(.82)' }, { transform: 'scale(1)' }],
    { duration: up ? 320 : 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }

  /** Lower edge of a part of the HUD, px from the top of the player's screen: as laid out, whatever is moving or turned. */
  function lowerEdge(node) {
    let y = node.offsetHeight;
    for (let n = node; n && n !== el; n = n.offsetParent) y += n.offsetTop;
    return y;
  }
  /** px the HUD occupies at the top / bottom of the player's screen (cached until invalidate()). */
  function insets() {
    if (!insetsCache) {
      // the combo can sit below the band (portrait layout)
      const top = drilling ? Math.ceil(lowerEdge(drill) + 4) : band.offsetHeight > 0 ? Math.ceil(Math.max(lowerEdge(band), lowerEdge(combo)) + 4) : 64;
      insetsCache = { top, bottom: 0 };
    }
    return insetsCache;
  }

  /** Marathon: { index, of } or null. */
  function setRun(r, song) {
    if (run !== !!r) { run = !!r; el.classList.toggle('is-run', run); insetsCache = null; delete last.eState; delete last.energy; }
    if (nowAnim) { nowAnim.cancel(); nowAnim = null; }
    if (!r) return;
    runEl.textContent = nowN.textContent = `${r.index + 1}/${r.of}`;
    nowT.textContent = song ? song.title : '';
    nowAnim = animate(now, reducedMotion() ? [{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
      : [{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(1)', offset: 0.09 }, { opacity: 1, transform: 'scale(1)', offset: 0.8 }, { opacity: 0, transform: 'scale(.94)' }], { duration: 2100, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }

  function setNoFail(on) { energy.classList.toggle('is-nofail', !!on); }

  /** Practice: null = off; { main: '85%, …', a, b, lap, clean: the round just done had no mistakes } */
  function setDrill(d) {
    if (drilling !== !!d) { drilling = !!d; el.classList.toggle('is-drill', drilling); insetsCache = null; }
    if (!d) return;
    drillMain.textContent = d.main;
    drillInfo.textContent = `${d.a} – ${d.b}, ${t('lap', { n: d.lap })}`;
    if (d.clean) animate(drillClean, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1)', offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1500, easing: 'ease-out' });
  }

  return { el, update, reset, setDrill, setRun, exitBtn: exit, insets, invalidate() { insetsCache = null; }, setNoFail, pauseBtn };
}

function svgEl(tag, attrs, children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) el.setAttribute(k, String(attrs[k]));
  if (children) for (const c of children) el.appendChild(c);
  return el;
}
