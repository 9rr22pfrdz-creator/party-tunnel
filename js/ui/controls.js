// Party Tunnel UI — touch-friendly form controls (custom, so they behave the same on
// iOS Safari and desktop: whole-track dragging, big hit areas, keyboard support).
import { h, svg, onTap, clamp, alongWidth, lie } from './dom.js';
import { ICONS } from './icons.js';
import { diffClass } from './diff.js';

/**
 * Horizontal slider.
 * opts: { min, max, step, value, bipolar (fill from the middle), label (aria), onInput(v) }
 * returns { el, set(v), get() }
 */
export function createSlider(opts) {
  const { min, max, step = 1, bipolar = false, label = '', onInput } = opts;
  let value = clamp(opts.value ?? min, min, max);

  const fill = h('div', { class: 'sl-fill' });
  const thumb = h('div', { class: 'sl-thumb' });
  const track = h('div', { class: 'sl-track' }, [bipolar ? h('div', { class: 'sl-zero' }) : null, fill, thumb]);
  const el = h('div', {
    class: 'slider' + (bipolar ? ' slider--bipolar' : ''),
    role: 'slider', tabindex: '0', 'aria-label': label,
    'aria-valuemin': String(min), 'aria-valuemax': String(max),
  }, [track]);

  const quantize = (v) => clamp(Math.round((v - min) / step) * step + min, min, max);

  function paint() {
    const p = (value - min) / (max - min);
    thumb.style.left = (p * 100).toFixed(3) + '%';
    if (bipolar) {
      const a = Math.min(p, 0.5), b = Math.max(p, 0.5);
      fill.style.left = (a * 100).toFixed(3) + '%';
      fill.style.right = ((1 - b) * 100).toFixed(3) + '%';
    } else {
      fill.style.left = '0%';
      fill.style.right = ((1 - p) * 100).toFixed(3) + '%';
    }
    el.setAttribute('aria-valuenow', String(value));
  }

  function setFromUser(v) {
    const q = quantize(v);
    if (q === value) return;
    value = q;
    paint();
    if (onInput) onInput(value);
  }

  function fromPointer(e) {
    const p = alongWidth(track, e);
    return p === null ? value : min + p * (max - min);
  }

  let dragId = null, lay = 0;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button > 0) return;
    dragId = e.pointerId; lay = lie.sin;
    try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    el.classList.add('is-drag');
    setFromUser(fromPointer(e));
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    if (lie.sin !== lay || el.closest('.is-turning')) { end(e); return; }       // the phone is being turned: it lets go
    setFromUser(fromPointer(e));
  });
  const end = (e) => {
    if (e.pointerId !== dragId) return;
    dragId = null;
    el.classList.remove('is-drag');
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  el.addEventListener('keydown', (e) => {
    const big = (max - min) / 10;
    const map = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step, PageDown: -big, PageUp: big };
    if (e.key in map) { setFromUser(value + map[e.key]); e.preventDefault(); }
    else if (e.key === 'Home') { setFromUser(min); e.preventDefault(); }
    else if (e.key === 'End') { setFromUser(max); e.preventDefault(); }
  });

  paint();
  return {
    el,
    set(v) { value = quantize(Number(v) || 0); paint(); },
    get: () => value,
    nudge(d) { setFromUser(value + d); },
  };
}

/**
 * Segmented toggle with a sliding indicator.
 * opts: { options: [{ id, label }], value, label (aria), cls, onChange(id) }
 */
export function createSegmented(opts) {
  const { options, label = '', cls = '', onChange } = opts;
  let value = opts.value;
  const ind = h('span', { class: 'seg-ind', 'aria-hidden': 'true' });
  const btns = options.map((o) => {
    const b = h('button', { type: 'button', class: 'seg-btn', role: 'radio', 'data-id': o.id }, o.label);
    onTap(b, () => {
      if (value === o.id) return;
      value = o.id;
      paint();
      if (onChange) onChange(o.id);
    }, { guardMs: 120 });
    return b;
  });
  const el = h('div', { class: 'seg ' + cls, role: 'radiogroup', 'aria-label': label }, [ind, ...btns]);
  el.style.setProperty('--n', String(options.length));

  function paint() {
    let idx = options.findIndex((o) => o.id === value);
    if (idx < 0) idx = 0;
    el.style.setProperty('--i', String(idx));
    el.dataset.value = options[idx].id;
    btns.forEach((b, i) => {
      b.setAttribute('aria-checked', i === idx ? 'true' : 'false');
      b.classList.toggle('is-on', i === idx);
    });
  }
  paint();
  return { el, set(v) { value = v; paint(); }, get: () => value };
}

/**
 * Chart level 1–10: a number plus ten rising bars, in the accent of the difficulty in scope
 * (--dc). The bars are one masked strip whose fill is scaled, so changing level is a transform.
 */
export function createLevel({ number = true } = {}) {
  const fill = h('i');
  const num = number ? h('b', { class: 'lv-n' }) : null;
  const el = h('span', { class: 'lv', 'aria-hidden': 'true', hidden: true, 'data-glide': 'one' }, [h('span', { class: 'lv-bars' }, [fill]), num]);
  let shown = -1;
  return {
    el,
    set(level) {
      if (level === shown) return;
      shown = level;
      el.hidden = !(level > 0);
      fill.style.transform = `scaleX(${level / 10})`;
      if (num) num.textContent = level > 0 ? String(level) : '';
    },
  };
}

/**
 * Difficulty selector: one button per difficulty, each with its own accent and the level of
 * the current song at that difficulty. set([{ id, label, level }], value) — safe to repeat.
 * LEGACY-SHELF: { off: true } = dimmed, cannot be picked.
 */
export function createDiffPicker({ onChange }) {
  const el = h('div', { class: 'diffs', role: 'radiogroup', 'aria-label': 'Difficoltà' });
  let key = '';
  let items = [];
  let value = null;

  function paint() {
    for (const it of items) {
      const on = it.id === value;
      it.btn.classList.toggle('is-on', on);
      it.btn.setAttribute('aria-checked', on ? 'true' : 'false');
      it.btn.tabIndex = on ? 0 : -1;
    }
  }
  function pick(id) {
    if (id === value) return;
    value = id;
    paint();
    if (onChange) onChange(id);
  }

  return {
    el,
    set(options, v) {
      const k = options.map((o) => o.id + o.label).join('|');
      if (k !== key) {
        key = k;
        el.textContent = '';
        el.dataset.n = String(options.length);
        items = options.map((o) => {
          const level = createLevel({ number: false });
          const btn = h('button', { type: 'button', class: `diff-btn ${diffClass(o.id)}`, role: 'radio', 'data-id': o.id }, [
            h('span', { class: 'diff-label' }, o.label), level.el,
          ]);
          onTap(btn, () => pick(o.id), { guardMs: 120 });
          el.appendChild(btn);
          return { id: o.id, btn, level };
        });
      }
      options.forEach((o, i) => {
        items[i].level.set(o.level);
        items[i].btn.disabled = !!o.off;           // LEGACY-SHELF
        items[i].btn.setAttribute('aria-label', o.level ? `${o.label}, livello ${o.level} su 10` : o.label);
      });
      value = v;
      paint();
    },
    /** Next / previous difficulty (keyboard). */
    step(d) {
      const it = items[items.findIndex((x) => x.id === value) + d];
      if (it && it.btn.disabled) { this.step(d + Math.sign(d)); return; }   // LEGACY-SHELF
      if (it) { pick(it.id); it.btn.focus({ preventScroll: true }); }
    },
  };
}

/** On/off switch. opts: { value, label (aria), onChange(bool) } */
export function createSwitch(opts) {
  let value = !!opts.value;
  const el = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-label': opts.label || '' },
    [h('span', { class: 'switch-knob' })]);
  const paint = () => { el.setAttribute('aria-checked', value ? 'true' : 'false'); el.classList.toggle('is-on', value); };
  onTap(el, () => { value = !value; paint(); if (opts.onChange) opts.onChange(value); }, { guardMs: 150 });
  paint();
  return { el, set(v) { value = !!v; paint(); }, get: () => value };
}

/** Round icon button (≥ 44 px hit area). */
export function iconButton(icon, label, cls = '') {
  return h('button', { type: 'button', class: 'icon-btn ' + cls, 'aria-label': label }, [svg(ICONS[icon])]);
}

/** Text button with optional leading icon. kind: 'primary' | 'ghost' */
export function textButton(text, { icon = null, kind = 'ghost', cls = '' } = {}) {
  return h('button', { type: 'button', class: `btn btn--${kind} ${cls}` },
    [icon ? svg(ICONS[icon]) : null, h('span', { class: 'btn-label' }, text)]);
}
