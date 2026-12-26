// Writes js/boot.js: the four messages that the page may need before the game's own code has arrived, in every language.
//   node tools/boot_text.mjs          (after changing a boot.* text in js/lang)
import { writeFileSync } from 'node:fs';
import { LANGS } from '../js/i18n.js';
import { STORAGE_KEY } from '../js/config.js';

const all = {};
for (const l of LANGS) { const b = (await import(`../js/lang/${l.code}.js`)).default; all[l.code] = ['old', 'fail', 'slow', 'app'].map((k) => b[`boot.${k}`]); }
writeFileSync(new URL('../js/boot.js', import.meta.url), `// Made by tools/boot_text.mjs from js/lang: do not change it by hand. Plain old JavaScript: it must run where the game cannot.
(function () {
  var all = ${JSON.stringify(all, null, 1).replace(/\n {2}/g, ' ').replace(/\n \]/g, ']')};
  var list = (window.PT_NATIVE && window.PT_NATIVE.langs) || navigator.languages || [navigator.language || 'en'], now = null;
  try { list = [JSON.parse(window.localStorage.getItem('${STORAGE_KEY}')).settings.lang].concat(list); } catch (e) { /* nothing chosen yet */ }
  for (var i = 0; i < list.length && !now; i++) {
    var s = String(list[i] || '').toLowerCase(), base = s.split('-')[0];
    var code = base === 'zh' ? (/hant|-tw|-hk|-mo/.test(s) ? 'zh-Hant' : 'zh-Hans') : base === 'pt' ? 'pt-BR' : base;
    now = all[code];
  }
  window.PT_BOOT = { all: all, now: now || all.en };
})();
`);
