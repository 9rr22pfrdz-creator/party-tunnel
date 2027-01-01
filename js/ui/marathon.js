// Party Tunnel UI — the page of the marathon: all its songs with how far the player got, the best runs, the difficulties that every song has,
// the points to aspire to (nobody misses, every cut is perfect) and the cube.
import { h, onTap } from './dom.js';
import { iconButton } from './controls.js';
import { createSlot } from './cut.js';
import { cover } from './covers.js';
import { createTabs } from './albums.js';
import { DIFFICULTY_ORDER, diffClass, diffLabel } from './diff.js';
import { notesOf, perfectScore } from '../game/marathon.js';
import { say, t, fmtInt, fmtPct } from '../i18n.js';

const SHOWN = 5;             // runs in the list

/** m: the shared model of js/ui/index.js; m.marathon: { songs: { easy: [song, …], … }, runs: { easy: [run, …], … } }, best run first */
export function createMarathon(m, on) {
  const setBtn = iconButton('sliders', 'settings');
  onTap(setBtn, () => on.settings());
  const how = h('p', { class: 'run-how' });
  const row = h('ol', { class: 'run-row' });
  const list = h('ol', { class: 'runs' }), none = say(h('p', { class: 'dim run-none' }), 'run.none');
  const lv = h('div', { class: 'lvls', role: 'radiogroup', 'data-aria': 'difficulty' }, DIFFICULTY_ORDER.map((id) => {
    const b = h('button', { type: 'button', class: `lvl ${diffClass(id)}`, role: 'radio', 'data-id': id }, [h('span', { class: 'lvl-name' }), h('b'), h('i')]);
    onTap(b, () => on.diff(id), { guardMs: 120 });
    return b;
  }));
  const recScore = h('b'), recInfo = h('span', { class: 'dim' });
  const slot = createSlot('R');
  const el = h('section', { class: 'screen scr-marathon' }, [
    h('div', { class: 'pickers' }, [
      h('header', { class: 'top' }, [createTabs('marathon', on.tab), setBtn]),
      how, row,
      h('div', { class: 'run-list', 'data-scroll': 'y' }, [say(h('h3'), 'run.mine'), list, none]),
    ]),
    h('div', { class: 'dock' }, [
      lv,
      h('div', { class: 'go' }, [h('div', { class: 'rec' }, [say(h('span', { class: 'dim' }), 'run.perfect'), recScore, recInfo]), slot]),
    ]),
  ]);

  let built = '';
  const songsOf = (d) => m.marathon.songs[d] || [], bestOf = (d) => (m.marathon.runs[d] || [])[0];
  /** The level chosen in the songs, or the closest one below that every song has. */
  const level = () => DIFFICULTY_ORDER.slice(0, DIFFICULTY_ORDER.indexOf(m.diffId) + 1).reverse().find((d) => songsOf(d).length) || m.diffId;
  const farthest = (d) => (m.marathon.runs[d] || []).reduce((n, r) => Math.max(n, r.done ? r.of + 1 : r.song), 0);

  return {
    el, slot, level,
    paint() {
      const d = level(), songs = songsOf(d), runs = m.marathon.runs[d] || [], best = bestOf(d), far = farthest(d);
      if (!songs.length) return;
      how.textContent = t('run.how', { n: songs.length, min: Math.round(songs.reduce((s, x) => s + (Number(x.duration) || 0), 0) / 60) });
      const key = songs.map((s) => s.id).join();
      if (built !== key) {
        built = key;
        row.replaceChildren(...songs.map((s, i) => h('li', { class: 'run-stop', style: `--h:hsl(${s.theme?.hueA ?? 300} 90% 50%)` }, [h('span', { class: 'cover', html: cover(s.art, s.theme?.hueA, s.theme?.hueB, songs.findIndex((x) => x.art === s.art) < i ? 1 : 0) }), h('b', null, String(i + 1))])));
      }
      [...row.children].forEach((li, i) => {
        li.classList.toggle('is-past', i + 1 < far); li.classList.toggle('is-far', i + 1 === far);
        li.setAttribute('aria-label', `${i + 1}, ${songs[i].title}`);
      });
      list.replaceChildren(...runs.slice(0, SHOWN).map((r) => h('li', null, [h('b', null, fmtInt(r.score)), h('span', { class: 'dim' }, [r.done ? t('run.done') : t('run.song', { n: r.song, total: r.of }), fmtPct(r.accuracy)].join(', '))])));
      none.hidden = runs.length > 0;
      for (const b of lv.children) {
        const id = b.dataset.id, yes = id === d, n = farthest(id), of = songsOf(id).length;
        b.classList.toggle('is-on', yes); b.setAttribute('aria-checked', String(yes)); b.hidden = !of;
        b.children[0].textContent = diffLabel(id); b.children[1].textContent = n ? Math.min(n, of) : '·'; b.children[2].textContent = n ? `/${of}` : '·';
        b.setAttribute('aria-label', [diffLabel(id), n && t('run.song', { n: Math.min(n, of), total: of })].filter(Boolean).join(', '));
      }
      const perfect = perfectScore(notesOf(songs, d));
      recScore.textContent = fmtInt(perfect);
      recInfo.textContent = best ? t('run.share', { p: fmtPct(best.score / perfect * 100) }) : '';
      slot.dataset.color = d;
    },
  };
}
