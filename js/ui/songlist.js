// Party Tunnel UI — the song list: a grid of cards inside a native scroller (so momentum,
// rubber band and "tap to stop" are the system's own). Works from 1 to dozens of songs:
//  - when every card fits, the rows fill the available height and nothing scrolls;
//  - otherwise the row height is chosen so that the last visible row is cut in half — the
//    clearest hint that there is more — helped by edge fades, a chevron and a position bar.
// Card height is a fixed px value set before the first paint, so nothing ever reflows.
import { h, svg, onTap, clamp, fmtTime, reducedMotion } from './dom.js';
import { ICONS } from './icons.js';
import { createCover } from './covers.js';
import { createLevel } from './controls.js';
import { diffLabel, songLevel } from './diff.js';

const PAD = 5;              // room for the selected card's outline inside the scroller (= CSS padding)
const GAP = 10;             // = CSS gap
const MIN_CARD_H = 82;      // everything on the card is readable down to here …
const MIN_NARROW_H = 100;   // … or here when it is so narrow that most titles take two lines
const MIN_SCROLL_H = 96;    // cards of a scrolling list
const PEEK = 0.55;          // part of the last row left visible when the list scrolls

export function createSongList({ onSelect }) {
  let songs = [];
  let key = '';
  let cards = [];            // [{ el, rank, level, song }]
  let selId = null;
  let geo = { W: 0, H: 0, cols: 1, cardH: 0, max: 0 };

  const scroller = h('div', { class: 'sel-songs', role: 'radiogroup', 'aria-label': 'Canzone', 'data-scroll': '' });
  const thumb = h('i');
  const bar = h('div', { class: 'list-bar', 'aria-hidden': 'true', 'data-glide': 'skip' }, [thumb]);

  // Edge hints: a chevron while there is more that way; it becomes a "back to the selected
  // song" button when the selected card is out of view on that side.
  const edge = (side) => {
    const name = h('span', { class: 'edge-name' });
    const btn = h('button', { type: 'button', class: 'edge-btn', tabindex: '-1' }, [svg(ICONS[side]), name]);
    onTap(btn, () => reveal());
    return { side, name, btn, el: h('div', { class: `list-edge list-edge--${side}`, 'data-glide': 'skip' }, [btn]) };
  };
  const up = edge('up'), down = edge('down');
  const el = h('div', { class: 'sel-list' }, [scroller, up.el, down.el, bar]);

  // ---- cards ------------------------------------------------------------------
  function build() {
    scroller.textContent = '';
    cards = songs.map((s, i) => {
      const meta = [s.bpm ? Math.round(s.bpm) + ' BPM' : null, fmtTime(s.duration) || null].filter(Boolean).join(' · ');
      const rank = h('span', { class: 'card-rank', hidden: true });
      const level = createLevel();
      const card = h('button', {
        type: 'button', class: 'song-card', role: 'radio', 'data-id': s.id,
        style: `--ha:${s.theme?.hueA ?? 300};--hb:${s.theme?.hueB ?? 185}`,
      }, [
        createCover(s, i),
        rank,
        h('span', { class: 'song-meta' }, [
          s.genre ? h('span', { class: 'song-genre' }, s.genre) : null,
          h('span', { class: 'song-title' }, s.title || s.id),
          h('span', { class: 'song-foot' }, [h('span', { class: 'song-sub' }, meta), level.el]),
        ]),
      ]);
      onTap(card, () => { if (s.id !== selId) onSelect(s.id); else reveal(); }, { guardMs: 150 });
      scroller.appendChild(card);
      return { el: card, rank, level, song: s, meta };
    });
  }

  function setSongs(list) {
    songs = list;
    const k = songs.map((s) => [s.id, s.title, s.genre, s.bpm, s.duration, s.theme?.hueA, s.theme?.hueB].join('~')).join('|');
    if (k === key) { cards.forEach((c, i) => { c.song = songs[i]; }); return; }
    key = k;
    build();
    geo.W = 0;
    layout();
  }

  /** Selection, levels and ranks for the current difficulty. */
  function update({ songId, diffId, best = {} }) {
    const moved = songId !== selId;
    selId = songId;
    for (const c of cards) {
      const s = c.song, on = s.id === songId;
      c.el.classList.toggle('is-sel', on);
      c.el.setAttribute('aria-checked', on ? 'true' : 'false');
      c.el.tabIndex = on ? 0 : -1;
      const lv = songLevel(s, diffId);
      c.level.set(lv);
      const rec = best[`${s.id}:${diffId}`];
      const rank = rec && rec.rank ? rec.rank : null;
      c.rank.hidden = !rank;
      if (rank) { c.rank.textContent = rank; c.rank.className = 'card-rank rk-' + rank; }
      c.el.setAttribute('aria-label', [
        s.title || s.id, s.genre, c.meta.replace(' · ', ', '),
        lv ? `${diffLabel(s, diffId)}, livello ${lv} su 10` : null, rank ? `record ${rank}` : null,
      ].filter(Boolean).join(', '));
    }
    hints();
    return moved;
  }

  // ---- geometry -------------------------------------------------------------------
  function layout() {
    const W = el.clientWidth, H = el.clientHeight, n = cards.length;
    if (!W || !H || !n || (W === geo.W && H === geo.H)) return;
    const first = !geo.W, turned = W !== geo.W;
    const wasVisible = first || offView() === 0;
    const cols = Math.min(n, W >= 640 ? 3 : W >= 280 ? 2 : 1);
    const rows = Math.ceil(n / cols);
    const cardW = (W - 2 * PAD - GAP * (cols - 1)) / cols;
    const narrow = cardW < 146;
    const minH = narrow ? MIN_NARROW_H : MIN_CARD_H;
    const maxH = Math.max(minH, Math.round(cardW * (rows === 1 ? 1.35 : 0.9)));
    let cardH = Math.floor((H - 2 * PAD - GAP * (rows - 1)) / rows);
    const fits = cardH >= minH;
    if (!fits) {
      const rowH = (k) => (H - PAD - GAP * k) / (k + PEEK);
      let k = 1;
      while (rowH(k + 1) >= Math.max(MIN_SCROLL_H, minH)) k++;
      while (rowH(k) > maxH) k++;
      cardH = Math.floor(Math.max(rowH(k), minH));
    }
    cardH = Math.min(cardH, maxH);
    const total = 2 * PAD + rows * cardH + GAP * (rows - 1);
    geo = { W, H, cols, cardH, max: fits ? 0 : Math.max(0, total - H), total };
    scroller.style.setProperty('--cols', String(cols));
    scroller.style.setProperty('--card-h', cardH + 'px');
    scroller.classList.toggle('is-large', cardH >= 150);
    scroller.classList.toggle('is-narrow', narrow);
    el.classList.toggle('can-scroll', geo.max > 0);
    if (geo.max > 0) {
      const track = H - 2 * PAD;
      const size = Math.max(30, Math.round((H / total) * track));
      thumb.style.height = size + 'px';
      geo.travel = track - size;
    }
    if (wasVisible || turned) reveal(true);
    hints();
  }

  const selIndex = () => cards.findIndex((c) => c.song.id === selId);
  const topOf = (i) => PAD + Math.floor(i / geo.cols) * (geo.cardH + GAP);

  /** −1 / +1 when less than half of the selected card is visible (above / below), else 0. */
  function offView() {
    const i = selIndex();
    if (i < 0 || !geo.max) return 0;
    const mid = topOf(i) + geo.cardH / 2 - scroller.scrollTop;
    return mid < 0 ? -1 : mid > geo.H ? 1 : 0;
  }

  /** Bring the selected card fully into view, with a slice of its neighbours. */
  function reveal(instant = false) {
    const i = selIndex();
    if (i < 0 || !geo.max) return;
    const y = topOf(i), from = scroller.scrollTop;
    const margin = Math.min(geo.cardH * 0.45, Math.max(0, (geo.H - geo.cardH) / 2));
    let to = clamp(from, y + geo.cardH + margin - geo.H, y - margin);
    if (instant) to = y - (geo.H - geo.cardH) / 2;       // opening the screen: centered
    to = Math.round(clamp(to, 0, geo.max));
    if (Math.abs(to - from) < 1) return;
    if (instant || reducedMotion()) { scroller.scrollTop = to; hints(); return; }
    try { scroller.scrollTo({ top: to, behavior: 'smooth' }); } catch (_) { scroller.scrollTop = to; }
  }

  // ---- "there is more" hints (one write per frame at most) ---------------------------
  let raf = 0;
  const last = {};
  const flag = (node, cls, on, k) => { if (last[k] !== on) { last[k] = on; node.classList.toggle(cls, on); } };
  function hints() {
    raf = 0;
    const y = geo.max ? clamp(scroller.scrollTop, 0, geo.max) : 0;
    const off = offView();
    flag(up.el, 'is-on', geo.max > 0 && y > 6, 'u');
    flag(down.el, 'is-on', geo.max > 0 && y < geo.max - 6, 'd');
    flag(up.el, 'has-name', off < 0, 'un');
    flag(down.el, 'has-name', off > 0, 'dn');
    if (off) {
      const e = off < 0 ? up : down;
      const title = cards[selIndex()].song.title || '';
      if (e.name.textContent !== title) { e.name.textContent = title; e.btn.setAttribute('aria-label', `Torna a ${title}`); }
    }
    if (geo.max) thumb.style.transform = `translateY(${((y / geo.max) * geo.travel).toFixed(1)}px)`;
  }
  scroller.addEventListener('scroll', () => {
    if (!raf) raf = requestAnimationFrame(hints);
    if (!last.used && scroller.scrollTop > 24) { last.used = true; el.classList.add('was-scrolled'); }
  }, { passive: true });

  if (typeof ResizeObserver === 'function') new ResizeObserver(layout).observe(el);
  else window.addEventListener('resize', layout);

  /** Song `d` places away in reading order (keyboard); dy counts rows. */
  function neighbour(dx, dy) {
    const i = selIndex();
    const j = i + dx + dy * geo.cols;
    return j >= 0 && j < cards.length ? cards[j].song.id : null;
  }

  return {
    el, scroller, setSongs, update, layout, reveal, neighbour,
    focusSelected() { const c = cards[selIndex()]; if (c) c.el.focus({ preventScroll: true }); },
  };
}
