// Party Tunnel UI — choosing what to play: the albums in a row, the songs of the chosen one, the five difficulties, the record and the cube;
// all the albums together; the campaign, for now only its place. The tabs on top of the menus are here too.
import { h, svg, onTap, fmtTime } from './dom.js';
import { iconButton, textButton } from './controls.js';
import { createSlot } from './cut.js';
import { cover } from './covers.js';
import { DIFFICULTY_ORDER, diffClass, diffLabel, hasDiff, songLevel } from './diff.js';
import { say, t, fmtInt, fmtPct } from '../i18n.js';

const RANKS = ['SS', 'S', 'A', 'B', 'C', 'D'];
const art = (o, n = 0) => h('span', { class: 'cover', html: cover(o.art, o.theme?.hueA, o.theme?.hueB, n) });
const hue = (o) => `hsl(${o.theme?.hueA ?? 300} 90% 50%)`;
export const albumName = (a) => t(`album.${a.id}`);
export const songFacts = (s) => [s.genre, t('bpm', { n: Math.round(s.bpm) }), fmtTime(s.duration)].filter(Boolean).join(', ');

/**
 * The tabs on top: the one we are in is big. The row scrolls: on a phone the last word starts inside the screen and fades out at its
 * border after a couple of letters, so that nobody misses that there is something more.
 */
export function createTabs(on, onTab) {
  const el = h('nav', { class: 'tabs', 'data-scroll': 'x' }, ['albums', 'campaign', 'marathon'].map((k) => {
    const b = say(h('button', { type: 'button', class: k === on ? 'is-on' : '', 'data-tab': k, 'aria-current': k === on ? 'page' : null }), k);
    onTap(b, () => { if (k !== on) onTab(k); });
    return b;
  }));
  el.addEventListener('scroll', () => fadeTabs(el), { passive: true });
  return el;
}

const FADE_PX = 20, FIT_MIN = 0.7;
/** The words fade where the row goes on. */
function fadeTabs(el) {
  const more = el.scrollWidth - el.clientWidth;
  el.classList.toggle('goes-on', el.scrollLeft < more - 3);
  el.classList.toggle('goes-back', el.scrollLeft > 3);
}
/** Where the second letter of a word ends, more or less: px from the start of the row. */
const twoLetters = (b) => b.offsetLeft + Math.min(1, 2.3 / Math.max(1, b.textContent.length)) * b.offsetWidth;
/** Long words of some languages on a narrow phone: the tabs get smaller together, until two letters of the last one are seen. */
export function fitTabs(root) {
  for (const el of root.querySelectorAll('.tabs')) {
    el.style.removeProperty('--fit');
    const w = el.clientWidth, last = el.lastElementChild, on = el.querySelector('.is-on');
    if (!w) continue;
    if (el.scrollWidth > w + 1 && on !== last) {
      const need = twoLetters(last);
      if (need > w - FADE_PX) el.style.setProperty('--fit', Math.max(FIT_MIN, (w - FADE_PX) / need).toFixed(3));
    }
    el.scrollLeft = on === last ? el.scrollWidth : on === el.firstElementChild ? 0 : Math.max(0, on.offsetLeft + on.offsetWidth - w + FADE_PX);
    fadeTabs(el);
  }
}

/** Brings a chosen piece of a scrolling row (or column) into sight. */
function bringIn(el, gentle, middle) {
  const box = el && el.parentElement;
  if (!box) return;
  const how = { behavior: gentle ? 'smooth' : 'instant' };
  if (box.dataset.scroll === 'x') { box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, ...how }); return; }
  const y = el.offsetTop;
  if (middle || y < box.scrollTop + 4 || y + el.offsetHeight > box.scrollTop + box.clientHeight - 24) box.scrollTo({ top: y - (box.clientHeight - el.offsetHeight) / 2, ...how });
}

/**
 * on: { tab(name), grid(), settings(), song(id), diff(id), practice() }
 * m: the shared model { songs, albums, songId, diffId, best } kept by js/ui/index.js
 */
export function createAlbums(m, on) {
  const gridBtn = iconButton('grid', 'allAlbums'), setBtn = iconButton('sliders', 'settings');
  onTap(gridBtn, () => on.grid());
  onTap(setBtn, () => on.settings());
  const row = h('div', { class: 'albs', 'data-scroll': 'x' });
  const name = h('h2'), count = h('p', { class: 'dim' });
  const list = h('div', { class: 'songs', 'data-scroll': 'y' });
  const nowTitle = h('h2'), nowFacts = h('p', { class: 'dim' });
  const lv = h('div', { class: 'lvls', role: 'radiogroup', 'data-aria': 'difficulty' }, DIFFICULTY_ORDER.map((id) => {
    const b = h('button', { type: 'button', class: `lvl ${diffClass(id)}`, role: 'radio', 'data-id': id }, [h('span', { class: 'lvl-name' }), h('b'), h('i')]);
    onTap(b, () => on.diff(id), { guardMs: 120 });
    return b;
  }));
  const recTop = say(h('span', { class: 'dim' }), 'record'), recScore = h('b'), recInfo = h('span', { class: 'dim' });
  const prac = textButton('practice', { cls: 'btn-prac' });
  onTap(prac, () => on.practice());
  const slot = createSlot('R');

  const el = h('section', { class: 'screen scr-albums' }, [
    h('div', { class: 'pickers' }, [
      h('header', { class: 'top' }, [createTabs('albums', on.tab), gridBtn, setBtn]),
      row,
      h('div', { class: 'alb-head' }, [name, count]),
      list,
    ]),
    h('div', { class: 'dock' }, [
      h('div', { class: 'now-on' }, [nowTitle, nowFacts]),
      lv,
      h('div', { class: 'go' }, [h('div', { class: 'rec' }, [recTop, recScore, recInfo]), prac, slot]),
    ]),
  ]);

  const song = () => m.songs.find((s) => s.id === m.songId);
  const albumOf = () => m.albums.find((a) => a.songs.includes(m.songId)) || m.albums[0];
  const rec = (id, d = m.diffId) => { const r = m.best[`${id}:${d}`]; return r && (r.score > 0 || r.rank) ? r : null; };
  let builtAlbums = null, listed = null;

  function build() {
    if (builtAlbums !== m.albums) {
      builtAlbums = m.albums; listed = null;
      row.replaceChildren(...m.albums.map((a) => {
        const b = h('button', { type: 'button', class: 'alb', 'data-id': a.id, 'data-glide': 'one' }, [art(a)]);
        onTap(b, () => { if (a !== albumOf()) on.song(a.songs[0]); }, { guardMs: 120 });
        return b;
      }));
    }
    const a = albumOf();
    if (a && listed !== a.id) {
      listed = a.id;
      list.replaceChildren(...a.songs.map((id) => {
        const s = m.songs.find((x) => x.id === id);
        const twin = m.songs.findIndex((x) => x.art === s.art) < m.songs.indexOf(s) ? 1 : 0;       // two songs, one subject: seen another way
        const b = h('button', { type: 'button', class: 'song', 'data-id': id, style: `--h:${hue(s)}` }, [
          art(s, twin), h('span', { class: 'song-txt' }, [h('b', null, s.title), h('span', { class: 'dim song-facts' })]),
          h('span', { class: 'eq', 'aria-hidden': 'true', 'data-glide': 'skip' }, [h('i'), h('i'), h('i')]), h('span', { class: 'rank' }),
        ]);
        onTap(b, () => on.song(id), { guardMs: 120 });
        return b;
      }));
    }
  }

  /** gentle: something was chosen by hand, the rows move there; null: the rows stay where they are. */
  function paint(gentle = null) {
    if (!m.songs.length) return;
    const before = listed;
    build();
    const s = song(), a = albumOf();
    if (!s || !a) return;
    name.textContent = albumName(a);
    count.textContent = t('played', { n: a.songs.filter((id) => DIFFICULTY_ORDER.some((d) => rec(id, d))).length, total: a.songs.length });
    for (const b of row.children) { const x = m.albums.find((q) => q.id === b.dataset.id), yes = x === a; b.classList.toggle('is-on', yes); b.setAttribute('aria-label', albumName(x)); b.setAttribute('aria-pressed', String(yes)); }
    for (const b of list.children) {
      const x = m.songs.find((q) => q.id === b.dataset.id), r = rec(x.id), rk = b.lastChild;
      b.classList.toggle('is-on', x === s); b.setAttribute('aria-pressed', String(x === s));
      b.querySelector('.song-facts').textContent = songFacts(x);
      rk.textContent = r && RANKS.includes(r.rank) ? r.rank : ''; rk.className = `rank ${diffClass(m.diffId)}`;
    }
    nowTitle.textContent = s.title; nowFacts.textContent = songFacts(s);
    for (const b of lv.children) {
      const id = b.dataset.id, yes = id === m.diffId, level = songLevel(s, id), r = rec(s.id, id);
      b.classList.toggle('is-on', yes); b.setAttribute('aria-checked', String(yes)); b.disabled = !hasDiff(s, id) && !yes;
      b.children[0].textContent = diffLabel(id); b.children[1].textContent = level || '·'; b.children[2].textContent = r ? r.rank : '·';
      b.setAttribute('aria-label', [diffLabel(id), level && t('level', { n: level }), r && r.rank].filter(Boolean).join(', '));
    }
    const r = rec(s.id);
    recScore.textContent = r ? fmtInt(r.score) : t('noRecord');
    recInfo.textContent = r ? t('recordInfo', { acc: fmtPct(r.accuracy), n: fmtInt(r.maxCombo || 0) }) : '';
    slot.dataset.color = m.diffId;
    if (gentle !== null || before !== listed) place(!!gentle);
  }
  const chosen = (box) => [...box.children].find((b) => b.classList.contains('is-on'));
  function place(gentle) { bringIn(chosen(row), gentle); bringIn(chosen(list), gentle); }

  return {
    el, slot, paint, place,
    /** Keyboard: the next song (dy), difficulty (dx). */
    arrow(dx, dy) {
      const a = albumOf(), i = m.songs.indexOf(song()) + dy, d = DIFFICULTY_ORDER[DIFFICULTY_ORDER.indexOf(m.diffId) + dx];
      if (dy && a && m.songs[i]) on.song(m.songs[i].id);
      if (dx && d && hasDiff(song(), d)) on.diff(d);
    },
  };
}

export function createGrid(m, on) {
  const back = iconButton('back', 'back');
  onTap(back, () => on.back());
  const grid = h('div', { class: 'grid', 'data-scroll': 'y' });
  const el = h('section', { class: 'screen scr-grid scr-deep' }, [h('header', { class: 'head' }, [back, say(h('h2'), 'allAlbums')]), grid]);
  return {
    el,
    paint() {
      grid.replaceChildren(...m.albums.map((a) => {
        const n = a.songs.filter((id) => DIFFICULTY_ORDER.some((d) => m.best[`${id}:${d}`])).length;
        const b = h('button', { type: 'button', class: 'grid-alb' }, [art(a), h('b', null, albumName(a)), h('span', { class: 'dim' }, t('played', { n, total: a.songs.length }))]);
        onTap(b, () => on.album(a));
        return b;
      }));
    },
  };
}

export function createCampaign(on) {
  const setBtn = iconButton('sliders', 'settings');
  onTap(setBtn, () => on.settings());
  const el = h('section', { class: 'screen scr-campaign' }, [
    h('header', { class: 'top' }, [createTabs('campaign', on.tab), setBtn]),
    h('div', { class: 'soon' }, [say(h('p'), 'soon')]),
  ]);
  return { el };
}
