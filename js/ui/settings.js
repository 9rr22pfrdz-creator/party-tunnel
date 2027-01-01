// Party Tunnel UI — settings.
import { h, svg, onTap, clamp01, fmtMs } from './dom.js';
import { ICONS } from './icons.js';
import { createSlider, createSegmented, createSwitch, iconButton } from './controls.js';
import { LANGS, lang, say, fmtPer } from '../i18n.js';

export function createSettings({ onChange, onBack, onLanguages, hasHaptics = false }) {
  let s = {};
  function emit(patch) { Object.assign(s, patch); onChange(patch); }

  const offsetOut = h('output', { class: 'set-val' }, '0 ms');
  const offset = createSlider({
    min: -300, max: 300, step: 5, value: 0, bipolar: true, label: 'audioDelay',
    onInput: (v) => { offsetOut.textContent = fmtMs(v); emit({ audioOffsetMs: v }); },
  });
  const minus = iconButton('minus', 'less', 'icon-btn--sm'), plus = iconButton('plus', 'more', 'icon-btn--sm');
  onTap(minus, () => offset.nudge(-5), { guardMs: 60 });
  onTap(plus, () => offset.nudge(5), { guardMs: 60 });
  const quality = createSegmented({
    options: [{ id: 'auto', label: 'auto.q' }, { id: 'high', label: 'high' }, { id: 'low', label: 'low' }],
    value: 'auto', label: 'graphics', cls: 'seg--sm', onChange: (id) => emit({ quality: id }),
  });
  const block = createSegmented({
    options: [{ id: 'full', label: 'blocks.full' }, { id: 'outline', label: 'blocks.outline' }],
    value: 'full', label: 'blocks', cls: 'seg--sm', onChange: (id) => emit({ block: id }),
  });
  const tick = createSegmented({
    options: [{ id: 'off', label: 'hitSound.off' }, { id: 'light', label: 'hitSound.light' }, { id: 'strong', label: 'hitSound.strong' }],
    value: 'light', label: 'hitSound', cls: 'seg--sm', onChange: (id) => emit({ hitSound: id }),
  });
  const vib = hasHaptics && createSegmented({
    options: [{ id: 'off', label: 'off' }, { id: 'light', label: 'light' }, { id: 'strong', label: 'strong' }],
    value: 'strong', label: 'vibration', cls: 'seg--sm', onChange: (id) => emit({ haptics: id }),
  });
  const noFail = createSwitch({ value: false, label: 'noFail', onChange: (v) => emit({ noFail: v }) });
  const volOut = h('output', { class: 'set-val' });
  const volume = createSlider({ min: 0, max: 100, step: 1, value: 100, label: 'volume', onInput: (v) => { volOut.textContent = fmtPer(v); emit({ volume: v / 100 }); } });

  const back = iconButton('back', 'back');
  onTap(back, () => onBack());
  const langName = h('span');
  const langBtn = h('button', { type: 'button', class: 'btn set-lang' }, [svg(ICONS.globe), langName]);
  onTap(langBtn, () => onLanguages());

  const row = (label, ctl, cls = '') => h('div', { class: 'set-row ' + cls }, [say(h('span', { class: 'set-label' }), label), h('div', { class: 'set-ctl' }, ctl)]);
  const el = h('section', { class: 'screen scr-settings scr-deep' }, [
    h('header', { class: 'head' }, [back, say(h('h2'), 'settings')]),
    h('div', { class: 'sets', 'data-scroll': 'y' }, [
      row('language', [langBtn]),
      row('volume', [volume.el, volOut], 'set-row--slider'),
      row('hitSound', [tick.el]),
      row('audioDelay', [minus, offset.el, plus, offsetOut], 'set-row--slider'),
      row('blocks', [block.el]),
      row('graphics', [quality.el]),
      vib && row('vibration', [vib.el]),
      row('noFail', [noFail.el], 'set-row--switch'),
    ]),
  ]);
  function paint() {
    langName.textContent = LANGS.find((l) => l.code === lang()).name;
    const vol = Math.round(clamp01(s.volume ?? 1) * 100);
    volume.set(vol); volOut.textContent = fmtPer(vol);
    offset.set(Number(s.audioOffsetMs) || 0); offsetOut.textContent = fmtMs(offset.get());
    quality.set(['auto', 'high', 'low'].includes(s.quality) ? s.quality : 'auto');
    block.set(s.block === 'outline' ? 'outline' : 'full');
    noFail.set(!!s.noFail);
    tick.set(s.hitSound || 'light');
    if (vib) vib.set(s.haptics || 'strong');
  }
  return { el, paint, set(settings = {}) { s = { ...s, ...settings }; paint(); } };
}
