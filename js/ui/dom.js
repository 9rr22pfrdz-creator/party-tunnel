// Party Tunnel UI — tiny DOM helpers and formatters (no framework).

/**
 * Element builder: h('div', { class: 'a', onclick: fn, style: '...' }, [children])
 * - attrs starting with "on" become listeners
 * - `html` sets innerHTML (only used with our own static SVG strings)
 * - children: strings, nodes, arrays, null/false (skipped)
 */
export function h(tag, attrs, children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  if (children == null || children === false) return;
  if (Array.isArray(children)) { for (const c of children) append(el, c); return; }
  el.appendChild(typeof children === 'object' ? children : document.createTextNode(String(children)));
}

/** Small inline-SVG element from a markup string. */
export function svg(markup, cls) {
  const span = document.createElement('span');
  span.className = 'ico' + (cls ? ' ' + cls : '');
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = markup;
  return span;
}

/**
 * Tap handler for buttons. Uses `click` (a valid user-activation event on iOS, needed
 * to unlock audio) with a re-entry guard so double taps never fire twice.
 * Buttons carrying [data-locked] (set while a screen is "arming") are ignored.
 */
export function onTap(el, fn, { guardMs = 280 } = {}) {
  let last = -1e9;
  el.addEventListener('click', (e) => {
    if (el.disabled || el.closest('[data-armed="0"]')) return;
    const now = performance.now();
    if (now - last < guardMs) return;
    last = now;
    fn(e);
  });
}

/** Which way the player's screen lies on the glass (degrees, js/view.js); ui.turn() keeps it. */
export const lie = { turned: false, cos: 1, sin: 0 };
export function setLie(deg) {
  const a = deg * Math.PI / 180;
  lie.cos = Math.cos(a); lie.sin = Math.sin(a); lie.turned = lie.cos < 0.9999;
}
/** Where a pointer is along the width of an element, 0..1, however the screen is turned. */
export function alongWidth(el, e) {
  const r = el.getBoundingClientRect();
  const width = Math.abs(lie.sin) > 0.5 ? r.height : r.width;
  if (!(width > 0)) return null;
  const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
  return clamp01((x * lie.cos + y * lie.sin) / width + 0.5);
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);

/** 1234567 → "1.234.567" (Italian grouping, never wraps). */
export function fmtInt(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Seconds → "m:ss". */
export function fmtTime(sec) {
  if (!(sec > 0)) return '';
  const s = Math.round(sec);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/** Accuracy percentage (0..100, as the session reports it) → clamped number or null. */
export function toPercent(acc) {
  if (acc == null || acc === '' || !Number.isFinite(Number(acc))) return null;
  return clamp(Number(acc), 0, 100);
}

/** Percentage → "94,2%" (Italian decimal comma). */
export function fmtPct(pct, decimals = 1) {
  if (pct == null) return '—';
  return pct.toFixed(decimals).replace('.', ',') + '%';
}

/** Signed milliseconds → "+25 ms" / "0 ms" / "−40 ms". */
export function fmtMs(ms) {
  const v = Math.round(ms);
  if (v === 0) return '0 ms';
  return (v > 0 ? '+' : '\u2212') + Math.abs(v) + ' ms';
}

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Safe Web Animations call (older engines simply skip the effect). */
export function animate(el, keyframes, opts) {
  try { return el.animate ? el.animate(keyframes, opts) : null; } catch (_) { return null; }
}

/**
 * Fixed-width digit display (the display font has proportional digits, so a changing
 * number would jitter). Each character lives in its own fixed-width cell; set() only
 * touches the cells whose character changed.
 */
export function createDigits(el) {
  const cells = [];
  let shown = '';
  el.classList.add('digits');
  el.dataset.glide = 'one';
  el.textContent = '';
  return {
    el,
    set(str) {
      str = String(str);
      if (str === shown) return;
      while (cells.length < str.length) {
        const c = document.createElement('span');
        cells.push(c);
        el.appendChild(c);
      }
      while (cells.length > str.length) el.removeChild(cells.pop());
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (shown[i] === ch && cells[i].textContent === ch) continue;
        cells[i].textContent = ch;
        cells[i].className = ch >= '0' && ch <= '9' ? 'dg' : 'dg-sep';
      }
      shown = str;
    },
  };
}
