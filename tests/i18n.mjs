// The languages: same keys, same holes, nothing empty, no word about the hands in the practice texts, and the right one at the start.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LANGS, loadLang, lang, matchLang, pickLang, t, fmtInt, fmtPct } from '../js/i18n.js';
import { DIFFICULTY_ORDER } from '../js/config.js';
import { ROOT, loadJSON } from './helpers.mjs';

const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

export async function i18nTests({ ok, eq }) {
  const books = Object.fromEntries(await Promise.all(LANGS.map(async (l) => [l.code, (await import(`../js/lang/${l.code}.js`)).default])));
  const en = books.en, keys = Object.keys(en);
  return [
    ['languages: every file is in the list and the other way round', () => {
      eq(readdirSync(join(ROOT, 'js/lang')).map((f) => f.replace('.js', '')).sort().join(), LANGS.map((l) => l.code).sort().join());
    }],
    ['languages: the same keys and holes as English, no empty text, no double or trailing space', () => {
      for (const [code, book] of Object.entries(books)) {
        eq(Object.keys(book).sort().join(), [...keys].sort().join(), code);
        for (const k of keys) {
          ok(typeof book[k] === 'string' && book[k].trim() === book[k] && book[k] && !/  /.test(book[k]), `${code} ${k}: "${book[k]}"`);
          eq(holes(book[k]), holes(en[k]), `${code} ${k}`);
        }
      }
    }],
    ['languages: every key the code asks for exists', () => {
      const used = new Set();
      const walk = (d) => { for (const f of readdirSync(join(ROOT, d), { withFileTypes: true })) { const p = `${d}/${f.name}`; if (f.isDirectory()) { if (f.name !== 'lang') walk(p); } else if (/\.js$/.test(f.name)) for (const m of readFileSync(join(ROOT, p), 'utf8').matchAll(/\b(?:t|say|sayAria)\((?:[\w.$]+(?:\([^()]*\))?, )?'([\w.]+)'/g)) used.add(m[1]); } };
      walk('js');
      for (const k of used) ok(k in en, `"${k}" is asked for but no language has it`);
      for (const a of loadJSON('songs.json').albums) ok(`album.${a.id}` in en, `album ${a.id} has no name`);
      for (const d of DIFFICULTY_ORDER) ok(`diff.${d}` in en, d);
    }],
    ['languages: the first one is the player\'s choice, then the phone\'s, then English', () => {
      eq(pickLang('ja', ['it-IT']), 'ja'); eq(pickLang(null, ['it-IT', 'en-US']), 'it'); eq(pickLang('xx', ['sw', 'fr-CA']), 'fr'); eq(pickLang(undefined, []), 'en'); eq(pickLang(null, null), 'en');
      for (const [a, b] of [['zh-TW', 'zh-Hant'], ['zh-Hant-HK', 'zh-Hant'], ['zh-CN', 'zh-Hans'], ['zh', 'zh-Hans'], ['pt-PT', 'pt-BR'], ['pt_BR', 'pt-BR'], ['EN-gb', 'en'], ['sw', null], ['', null], [null, null]]) eq(matchLang(a), b, String(a));
    }],
    ['languages: numbers are written the way of the place, a missing key does not break anything', async () => {
      await loadLang('it'); eq(lang(), 'it'); eq(fmtInt(1234567), '1.234.567'); eq(fmtPct(94.23), '94,2%'); eq(fmtPct(null), '—'); eq(t('range', { a: '0:30', b: '0:45' }), 'da 0:30 a 0:45'); eq(t('nope'), 'nope');
      await loadLang('en'); eq(fmtInt(12345), '12,345'); eq(fmtPct(100), '100.0%'); eq(fmtInt(-3), '0');
      await loadLang('klingon'); eq(lang(), 'en');
    }],
    ['languages: the messages of the page before the game starts are the same (js/boot.js, made by tools/boot_text.mjs)', () => {
      const w = {}; new Function('window', 'navigator', 'document', readFileSync(join(ROOT, 'js/boot.js'), 'utf8'))(w, { languages: ['de-AT'] }, { documentElement: {} });
      for (const l of LANGS) eq(w.PT_BOOT.all[l.code].join('|'), ['old', 'fail', 'slow', 'app'].map((k) => books[l.code][`boot.${k}`]).join('|'), l.code);
      eq(w.PT_BOOT.now.join('|'), w.PT_BOOT.all.de.join('|'), 'the phone\'s language');
    }],
  ];
}
