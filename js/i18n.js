// Party Tunnel — the words of the game, in every language. js/lang/<code>.js holds one language: { key: 'text with {holes}' }.
//
//   await loadLang(pickLang(saved, wanted))     // before the interface is built; again whenever the player chooses another one
//   t('range', { a: '0:30', b: '0:45' })        // now, in the language of now
//   say(el, 'practice') / sayAria(el, 'back')   // an element keeps its words: sayAll(root) writes them again in the new language
//   fmtInt(12345) · fmtPct(94.2) · fmtPer(85)   // numbers the way that language writes them
// A key missing in a language falls back to English. tests/i18n.mjs checks that all the languages have the same keys and holes.

export const LANGS = [            // in their own words, the order of the list the player sees
  { code: 'en', name: 'English' },
  { code: 'it', name: 'Italiano' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'pt-BR', name: 'Português (Brasil)' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'pl', name: 'Polski' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'ru', name: 'Русский' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'zh-Hans', name: '简体中文' },
  { code: 'zh-Hant', name: '繁體中文' },
];
const known = (c) => LANGS.some((l) => l.code === c);

/** One wish of the system ("it-IT", "zh-TW", "pt_PT"…) → a language of ours, or null. */
export function matchLang(wish) {
  const s = String(wish || '').replace(/_/g, '-').toLowerCase(), base = s.split('-')[0];
  if (base === 'zh') return /hant|-tw|-hk|-mo/.test(s) ? 'zh-Hant' : 'zh-Hans';
  if (base === 'pt') return 'pt-BR';
  return known(base) ? base : null;
}
/** The language to start with: the one the player chose, else the first one of the phone that we have, else English. */
export function pickLang(saved, wishes = []) {
  if (known(saved)) return saved;
  for (const w of wishes || []) { const c = matchLang(w); if (c) return c; }
  return 'en';
}

let code = 'en', words = {}, base = {};
let int = null, pct = null, per = null, asked = 0;

export const lang = () => code;
/** → the language now in use; null when another one was asked for meanwhile. One that does not load changes nothing (English at the first start). */
export async function loadLang(want) {
  const c = known(want) ? want : 'en', n = ++asked;
  const [en, own] = await Promise.all([import('./lang/en.js'), c === 'en' ? null : import(`./lang/${c}.js`).catch((e) => { console.error('[lang]', c, e); return null; })]);
  if (n !== asked) return null;
  if (c !== 'en' && !own && int) return code;
  base = en.default; words = own ? own.default : base; code = c === 'en' || own ? c : 'en';
  int = new Intl.NumberFormat(code, { maximumFractionDigits: 0, useGrouping: true });
  pct = new Intl.NumberFormat(code, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  per = new Intl.NumberFormat(code, { style: 'percent', maximumFractionDigits: 0 });
  if (typeof document !== 'undefined') document.documentElement.lang = code;
  return code;
}

export function t(key, holes) {
  const s = words[key] ?? base[key] ?? key;
  return holes ? s.replace(/\{(\w+)\}/g, (_, k) => (holes[k] ?? '')) : s;
}

export function say(el, key) { el.dataset.say = key; el.textContent = t(key); return el; }
export function sayAria(el, key) { el.dataset.aria = key; el.setAttribute('aria-label', t(key)); return el; }
/** Writes again the words of everything under root. */
export function sayAll(root) {
  for (const el of root.querySelectorAll('[data-say]')) el.textContent = t(el.dataset.say);
  for (const el of root.querySelectorAll('[data-aria]')) el.setAttribute('aria-label', t(el.dataset.aria));
}

/** 12345 → "12.345" / "12,345" / "12 345". Never negative. */
export function fmtInt(n) { n = Math.max(0, Math.round(Number(n) || 0)); return int ? int.format(n) : String(n); }
/** 94.23 (0-100) → "94,2%" / "94.2%" / "94,2 %"; nothing to show → "—". */
export function fmtPct(p) { return p == null || !Number.isFinite(Number(p)) ? '—' : pct ? pct.format(p / 100) : `${Number(p).toFixed(1)}%`; }
/** 85 → "85%" / "85 %" / "%85". */
export function fmtPer(p) { return per ? per.format(p / 100) : `${p}%`; }
