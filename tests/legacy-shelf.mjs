// LEGACY-SHELF: this whole file is temporary (docs/TODO.md says how to remove it).
// The four old songs: their catalog and charts, the two lists, saves, loading order.
import { DIFFICULTY, DIFFICULTY_ORDER, LEGACY_CATALOG } from '../js/config.js';
import { cleanCatalog } from '../js/game/catalog.js';
import { createShelf, knownSongIds, legacySongs } from '../js/game/shelf.js';
import { createAssets } from '../js/game/assets.js';
import { withMissing, diffsOf } from '../js/ui/diff.js';
import { loadJSON, chartDifficulty } from './helpers.mjs';

const OLD_IDS = 'track1,track2,track3,track4';
const song = (id, ...diffs) => ({ id, audio: `${id}.mp3`, duration: 60, difficulties: diffs.map((d) => ({ id: d, map: `${id}.${d}.json` })) });
const MAIN = ['m0', 'm1', 'm2'].map((id) => song(id, ...DIFFICULTY_ORDER));
const OLD = OLD_IDS.split(',').map((id) => song(id, 'easy', 'hard'));
const ids = (list) => list.map((s) => s.id).join();
const tick = () => new Promise((r) => setTimeout(r));

export function legacyShelfTests({ ok, eq, near }, chartChecks) {
  const tests = [
    ['shelf: a missing, broken or null catalog means no shelf and the plain main list', () => {
      for (const junk of [null, undefined, {}, { songs: 'x' }, { songs: [{ id: 'track1' }] }]) eq(legacySongs(junk, MAIN).length, 0);
      eq(createShelf(MAIN, []), null, 'no old songs → no button');
      eq(ids(legacySongs({ songs: [song('m1', 'easy'), song('track1', 'easy')] }, MAIN)), 'track1', 'an id of the main list stays there');
    }],
    ['shelf: opening it takes the closest difficulty, going back restores the main one', () => {
      for (const [main, old] of [['expert', 'hard'], ['hard', 'hard'], ['normal', 'easy'], ['easy', 'easy']]) {
        const sh = createShelf(MAIN, OLD);
        eq(ids(sh.songs), 'm0,m1,m2'); eq(sh.main, null);
        const o = sh.show(true, { songId: 'm2', diffId: main });
        eq(`${o.songId}:${o.diffId}`, `track1:${old}`); eq(ids(sh.songs), OLD_IDS);
        eq(sh.main.diffId, main, 'saved next to the old song');
        const back = sh.show(false, { songId: 'track3', diffId: 'easy' });          // whatever was picked in there
        eq(`${back.songId}:${back.diffId}`, `m2:${main}`, 'main selection'); eq(ids(sh.songs), 'm0,m1,m2');
        const again = sh.show(true, back);
        eq(`${again.songId}:${again.diffId}`, 'track3:easy', 'the old list remembers its own song and difficulty');
        const same = { songId: 'track4', diffId: 'easy' };
        eq(sh.show(true, same), same, 'already open: nothing changes');
      }
    }],
    ['shelf: reload opens the list of the last song played', () => {
      const at = (last, asked) => { const sh = createShelf(MAIN, OLD, last && last.songId); const s = sh.boot(last, asked); return { sh, s: s && `${s.songId}:${s.diffId}` }; };
      const played = { songId: 'track3', diffId: 'easy', main: { songId: 'm1', diffId: 'expert' } };
      const r = at(played);
      eq(r.s, 'track3:easy'); ok(r.sh.open);
      const back = r.sh.show(false, { songId: 'track3', diffId: 'easy' });
      eq(`${back.songId}:${back.diffId}`, 'm1:expert', 'the main selection survives the reload');
      eq(at({ songId: 'm1', diffId: 'hard' }).s, null); eq(at(null).s, null);
      eq(at({ songId: 'track3', diffId: 'hard' }).s, null, 'save of the first release: the new songs come first');
      eq(at({ songId: 'm1', diffId: 'expert' }, { songId: 'track1', diffId: 'hard' }).s, 'track1:hard', '?song=track1&diff=hard');
      eq(at(played, { songId: 'm0' }).s, null, '?song= of the main list wins'); eq(at(played, { songId: 'zzz' }).s, 'track3:easy');
      eq(at({ songId: 'track9', diffId: 'hard', main: {} }).s, null, 'an old song that is gone');
    }],
    ['shelf: difficulties the old songs do not have are listed, marked off', () => {
      eq(withMissing(diffsOf(OLD[0])).map((d) => d.id + (d.off ? '-' : '+')).join(), 'easy+,normal-,hard+,expert-');
      ok(withMissing(diffsOf(MAIN[0])).every((d) => !d.off));
    }],
    ['shelf: results of the old songs are kept with the catalog or when it cannot be loaded, forgotten when it is null', async () => {
      const m = new Map(), key = 'shelf.key';
      globalThis.window = globalThis.window || {};
      Object.defineProperty(window, 'localStorage', { configurable: true, writable: true,
        value: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) } });
      const { createStorage } = await import('../js/storage.js');
      const after = (old, wanted) => {
        m.set(key, JSON.stringify({ schema: 1, best: { 'track1:hard': { score: 5, rank: 'S' }, 'm0:easy': { score: 6 }, 'gone:easy': { score: 7 } } }));
        createStorage(key).pruneBest(knownSongIds(MAIN, old, wanted), DIFFICULTY_ORDER);
        return Object.keys(createStorage(key).getBest()).join();
      };
      eq(after(OLD, true), 'track1:hard,m0:easy', 'loaded'); eq(after([], true), 'track1:hard,m0:easy,gone:easy', 'offline: nothing is forgotten');
      eq(after([], false), 'm0:easy', 'LEGACY_CATALOG = null');
      const s = createStorage(key);
      s.setLast('track2', 'hard', { songId: 'm1', diffId: 'expert' });
      eq(JSON.stringify(createStorage(key).getLast()), '{"songId":"track2","diffId":"hard","main":{"songId":"m1","diffId":"expert"}}');
      s.setLast('m0', 'easy'); eq(createStorage(key).getLast().main, undefined);
      delete window.localStorage;
    }],
    ['shelf: the background loading never mixes the two lists, the memory budget counts both', async () => {
      const log = [], maps = [];
      const a = createAssets({
        warmDelayMs: 0, decodedBudget: 60 * 48000 * 2 * 4 * 2.5, canWarm: () => true,
        fetchBytes: async (url) => { log.push(url.replace('.mp3', '')); return new ArrayBuffer(8); },
        decode: async () => ({ length: 60 * 48000, numberOfChannels: 2 }),
        fetchMap: async (s, d) => { maps.push(`${s.id}:${d}`); return { notes: [] }; },
      });
      a.setCatalog(MAIN, OLD);
      const settle = async () => { for (let i = 0; i < 40; i++) await tick(); };
      a.focus('m1', 'expert'); await a.getBuffer('m1'); await settle();
      eq(log.splice(0).join(), 'm1,m2,m0', 'main list only'); ok(!maps.some((k) => /track/.test(k)), 'no old chart');
      a.focus('track2', 'hard'); await a.getBuffer('track2'); await settle();
      eq(log.splice(0).join(), 'track2,track3,track1,track4', 'old list only'); eq(maps.length, 3 * DIFFICULTY_ORDER.length + 8, 'charts');
      eq(a.stats().decoded.length, 2, 'budget of 2.5 songs over both lists'); ok(a.hasBuffer('track2'), 'the selected one stays');
    }],
  ];
  if (!LEGACY_CATALOG) return tests;           // switched off: legacy/ may already be gone

  const old = cleanCatalog(loadJSON(LEGACY_CATALOG));
  tests.push(['shelf: legacy catalog has the four old songs with Facile and Difficile', () => {
    eq(ids(old), OLD_IDS);
    for (const s of old) { eq(s.difficulties.map((d) => d.id).join(), 'easy,hard', s.id); ok(s.audio.startsWith('legacy/audio/'), s.audio); }
    eq(ids(legacySongs(loadJSON(LEGACY_CATALOG), cleanCatalog(loadJSON('songs.json')))), OLD_IDS, 'no id shared with songs.json');
  }]);
  for (const s of old) for (const d of s.difficulties) {
    tests.push([`shelf: ${d.map} all cut by the bot, no overlapping windows`, () => {
      const map = loadJSON(d.map);
      eq(map.song, s.id, 'song id'); eq(chartDifficulty(map), d.id, 'difficulty id'); eq(map.notes.length, d.noteCount, 'noteCount');
      near(map.leadTime, DIFFICULTY[d.id].leadTime, 1e-9, 'leadTime');
      chartChecks(map, d.id, DIFFICULTY[d.id].windowEarly);
    }]);
  }
  return tests;
}
