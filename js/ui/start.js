// Party Tunnel UI — loading, the first screen (cut the cube to play), the warning about the flashes and the list of the languages.
import { h, svg, onTap, clamp01 } from './dom.js';
import { ICONS } from './icons.js';
import { iconButton, textButton } from './controls.js';
import { createSlot } from './cut.js';
import { LANGS, lang, say, sayAria } from '../i18n.js';

/** The animated logo. size: 'xl' | 'md' */
export function createLogo(size, { tag = 'div' } = {}) {
  const word = (w) => h('span', { class: 'logo-w', 'data-t': w }, [
    h('span', { class: 'logo-glow', 'aria-hidden': 'true' }, w),
    h('span', { class: 'logo-fill' }, w),
  ]);
  return h(tag, { class: `logo logo--${size}`, 'aria-label': 'Party Tunnel', 'data-glide': 'one', translate: 'no' }, [word('PARTY'), ' ', word('TUNNEL')]);
}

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

export function createStart({ onLanguages }) {
  const name = h('span', { class: 'lang-name' });
  const pill = sayAria(h('button', { type: 'button', class: 'btn lang-pill' }, [svg(ICONS.globe), name]), 'language');
  onTap(pill, () => onLanguages());
  const el = h('section', { class: 'screen scr-title go' }, [
    pill,
    createLogo('xl', { tag: 'h1' }),
    h('div', { class: 'start-go' }, [createSlot('D'), say(h('p', { class: 'play-word' }), 'play')]),
    say(h('p', { class: 'flash-line' }), 'flash.line'),
  ]);
  const paint = () => { name.textContent = LANGS.find((l) => l.code === lang()).name; };
  paint();
  return { el, paint };
}

/** The flashes, said in full the first time: nothing starts before the player has read it. */
export function createWarning({ onOk }) {
  const ok = textButton('flash.ok', { kind: 'primary' });
  const el = h('section', { class: 'overlay scr-warn', role: 'alertdialog' }, [
    h('div', { class: 'overlay-backdrop overlay-backdrop--dark' }),
    h('div', { class: 'warn-box', 'data-glide': 'one' }, [say(h('h2'), 'flash.title'), say(h('p'), 'flash.text'), ok]),
  ]);
  onTap(ok, () => onOk(), { guardMs: 400 });
  return { el, ok };
}

export function createLanguages({ onPick, onBack }) {
  const back = iconButton('back', 'back');
  onTap(back, () => onBack());
  const rows = LANGS.map((l) => {
    const b = h('button', { type: 'button', class: 'lang-row', role: 'radio', lang: l.code, 'data-lang': l.code }, [h('span', null, l.name), svg(ICONS.check, 'lang-on')]);
    onTap(b, () => onPick(l.code), { guardMs: 200 });
    return b;
  });
  const el = h('section', { class: 'screen scr-langs scr-deep' }, [
    h('header', { class: 'head' }, [back, say(h('h2'), 'language')]),
    h('div', { class: 'langs', 'data-scroll': 'y', role: 'radiogroup' }, rows),
  ]);
  const paint = () => { for (const b of rows) { const on = b.dataset.lang === lang(); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); } };
  paint();
  return { el, paint, onShow() { const b = rows.find((r) => r.classList.contains('is-on')); b.parentElement.scrollTop = b.offsetTop - b.parentElement.clientHeight / 2; } };
}
