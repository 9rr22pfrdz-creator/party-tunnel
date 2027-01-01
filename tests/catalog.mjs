// Catalog helpers and the loading policy (js/game/catalog.js, js/game/assets.js) with fake downloads.
import { DIFFICULTY, DIFFICULTY_ORDER } from '../js/config.js';
import { cleanAlbums, cleanCatalog, checkMap, pickDifficulty, pickSong, preloadOrder } from '../js/game/catalog.js';
import { createAssets } from '../js/game/assets.js';
import { ARTS } from '../js/ui/covers.js';
import { loadJSON } from './helpers.mjs';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const diffs = (...ids) => ids.map((id) => ({ id, map: `m.${id}.json` }));
const fakeSongs = (n) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, audio: `s${i}.mp3`, duration: 90, difficulties: diffs(...DIFFICULTY_ORDER) }));

/** createAssets with downloads that finish when the test says so. */
function world(n, opts = {}) {
  const w = { log: [], aborted: [], open: new Map(), decoded: [], maps: [], warm: true, pinned: null };
  w.songs = fakeSongs(n);
  w.assets = createAssets({
    warmDelayMs: 0,
    fetchBytes: (url, { signal, onProgress }) => new Promise((resolve, reject) => {
      const id = url.replace('.mp3', '');
      w.log.push(id);
      w.open.set(id, { done: () => { w.open.delete(id); resolve(new ArrayBuffer(8)); }, fail: () => { w.open.delete(id); reject(new Error('net')); }, progress: onProgress });
      signal.addEventListener('abort', () => { w.open.delete(id); w.aborted.push(id); reject(new Error('aborted')); });
    }),
    decode: async () => { w.decoded.push(1); return { length: 90 * 48000, numberOfChannels: 2 }; },
    fetchMap: async (song, diffId) => { w.maps.push(`${song.id}:${diffId}`); return { notes: [], diffId }; },
    canWarm: () => w.warm,
    isPinned: (id) => id === w.pinned,
    ...opts,
  });
  w.assets.setCatalog(w.songs);
  /** Finish downloads one after the other until nothing is pending. */
  w.settle = async () => { for (let i = 0; i < 60; i++) { await tick(); const o = [...w.open.values()][0]; if (o) o.done(); } };
  return w;
}

export function catalogTests({ ok, eq }) {
  return [
    ['catalog: songs.json has every finished song, each with its five difficulties in order, some with the sixth', () => {
      const songs = cleanCatalog(loadJSON('songs.json'));
      for (const id of ['synthwave', 'moombahton', 'nudisco', 'phonk1', 'phonk2', 'dubstep', 'chiptune', 'afrohouse', 'happyhardcore', 'cybermetal', 'jerseyclub', 'drumandbass', 'bigbeat', 'hardstyle', 'electrohouse', 'psytrance', 'lostcartridge', 'ambercoast', 'papercomet']) {
        const s = songs.find((x) => x.id === id);
        ok(s, `${id} is in the catalog`);
        eq(s.difficulties.map((d) => d.id).join(), DIFFICULTY_ORDER.slice(0, s.difficulties.length).join(), id); ok(s.difficulties.length >= 5, id);
      }
      ok(!songs.some((s) => /^track\d/.test(s.id)), 'no test songs left');
    }],
    ['catalog: every song is in one album, every song and album has its drawing', () => {
      const json = loadJSON('songs.json'), songs = cleanCatalog(json), albums = cleanAlbums(json, songs);
      eq(json.albums.flatMap((x) => x.songs).join(), songs.map((s) => s.id).join(), 'the albums name each song once, in the order of the catalog');
      eq(albums.flatMap((x) => x.songs).length, songs.length);
      for (const x of [...songs, ...json.albums]) ok(ARTS.includes(x.art), `${x.id}: no drawing "${x.art}"`);
    }],
    ['catalog: albums with songs that are gone, twice, or in no album', () => {
      const songs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      eq(cleanAlbums({ albums: [null, { id: 'x', songs: ['a', 'gone'] }, { id: 'y', songs: ['a'] }, { id: 'x', songs: ['b'] }, { id: 'z', songs: ['b'] }] }, songs).map((x) => `${x.id}:${x.songs}`).join(' '), 'x:a z:b,c');
      eq(cleanAlbums(null, songs)[0].songs.join(), 'a,b,c');
      eq(cleanAlbums(null, []).length, 0);
    }],
    ['catalog: broken entries are dropped, difficulties sorted and completed', () => {
      const songs = cleanCatalog({ songs: [null, { id: 'a' }, { id: 'x', audio: 'x.mp3', difficulties: [{ id: 'expert', map: 'e' }, { id: 'nolevel', map: 'i' }, { id: 'easy', map: 'f', label: 'Super' }, { id: 'hard' }] },
        { id: 'x', audio: 'dup.mp3', difficulties: diffs('easy') }, { id: 'nomaps', audio: 'n.mp3' }] });
      eq(songs.map((s) => s.id).join(), 'x');
      eq(songs[0].difficulties.map((d) => `${d.id}=${d.label}`).join(), `easy=Super,expert=${DIFFICULTY.expert.label}`);
      eq(cleanCatalog({ songs: [{ id: 'nomaps', audio: 'n.mp3' }] }, { keepUnplayable: true }).length, 1);
      for (const junk of [null, undefined, {}, { songs: 3 }]) eq(cleanCatalog(junk).length, 0);
    }],
    ['catalog: a difficulty or song that is gone falls back to the closest one', () => {
      const all = { difficulties: diffs(...DIFFICULTY_ORDER) };
      eq(pickDifficulty(all, 'normal'), 'normal'); eq(pickDifficulty(all, 'gone'), 'easy'); eq(pickDifficulty(all, null), 'easy');
      const two = { difficulties: diffs('easy', 'hard') };
      eq(pickDifficulty(two, 'expert'), 'hard'); eq(pickDifficulty(two, 'normal'), 'easy', 'tie → easier');
      eq(pickDifficulty({ difficulties: [] }, 'hard'), 'hard'); eq(pickDifficulty(null, 'gone'), 'easy');
      const songs = fakeSongs(3);
      eq(pickSong(songs, null, 'track1'), 's0'); eq(pickSong(songs, 'track1', 's2'), 's2'); eq(pickSong([], 'x'), null);
    }],
    ['catalog: checkMap completes a chart and sets the speed of the played difficulty', () => {
      const m = checkMap({ notes: [], difficulty: 'easy', leadTime: 2 }, 'expert');
      eq(m.leadTime, DIFFICULTY.expert.leadTime, 'chart of another difficulty'); ok(Array.isArray(m.beats) && Array.isArray(m.events));
      eq(checkMap({ notes: [], difficulty: 'hard', leadTime: 1.5 }, 'hard').leadTime, 1.5, 'own lead time is kept');
      let threw = false; try { checkMap({ beats: [] }, 'easy'); } catch (e) { threw = true; } ok(threw, 'no notes → error');
    }],
    ['preload order: everything in a small catalog, only the neighbours in a big one', () => {
      eq(preloadOrder(fakeSongs(6), 's2').join(), 's2,s3,s1,s4,s0,s5');
      eq(preloadOrder(fakeSongs(25), 's10').join(), 's10,s11,s9,s12,s8');
      eq(preloadOrder(fakeSongs(25), 's0').join(), 's0,s1,s2'); eq(preloadOrder(fakeSongs(25), 's24').join(), 's24,s23,s22');
      eq(preloadOrder(fakeSongs(25), 's3', { allUpTo: 0, radius: 0 }).join(), 's3'); eq(preloadOrder([], 'x').length, 0);
    }],
    ['loading: with 25 songs only 5 are downloaded, one at a time, selected first', async () => {
      const w = world(25);
      w.assets.focus('s10', 'hard');
      await tick();
      eq(w.maps[0], 's10:hard', 'the chart about to be played comes first'); eq(w.log.join(), 's10');
      let most = 0;
      for (let i = 0; i < 60; i++) { await tick(); most = Math.max(most, w.open.size); const o = [...w.open.values()][0]; if (o) o.done(); }
      eq(w.log.join(), 's10,s11,s9,s12,s8'); eq(most, 1, 'downloads at the same time');
      eq(new Set(w.maps).size, 5 * DIFFICULTY_ORDER.length, 'charts loaded'); eq(w.maps.length, 5 * DIFFICULTY_ORDER.length, 'each chart once');
    }],
    ['loading: picking another song stops the background download and goes first', async () => {
      const w = world(25);
      w.assets.focus('s10', 'easy');
      await tick(); w.open.get('s10').done(); await tick(); await tick();
      eq(w.log.join(), 's10,s11', 'neighbour in progress');
      w.assets.focus('s20', 'easy');
      await tick();
      eq(w.aborted.join(), 's11'); ok(w.open.has('s20'), 'the new song downloads at once'); eq(w.open.size, 1);
      // changing one's mind right away must not end up waiting on the aborted download
      const first = w.assets.getBuffer('s20'); first.catch(() => {});
      w.assets.focus('s11', 'easy');
      const again = w.assets.getBuffer('s11');
      await tick(); w.open.get('s11').done();
      ok(await again, 's11 plays');
      eq(w.log.filter((x) => x === 's11').length, 2, 'downloaded again from scratch');
      // nearly finished: left alone
      w.assets.focus('s20', 'easy'); await tick(); w.open.get('s20').progress(0.8);
      w.assets.focus('s5', 'easy'); await tick();
      ok(w.open.has('s20') && w.open.has('s5'), 'an almost complete download is kept');
    }],
    ['loading: neighbours are decoded on the select screen, never during a song', async () => {
      let w = world(6); w.warm = false;
      w.assets.focus('s0', 'easy'); await w.settle();
      eq(w.assets.stats().downloaded.length, 6, 'small catalog: all downloaded'); eq(w.decoded.length, 0, 'nothing decoded yet');
      w.warm = true; w.assets.focus('s0', 'easy'); await w.assets.getBuffer('s0'); await w.settle();
      eq(w.assets.stats().decoded.join(), 's0,s1,s2'); eq(w.log.length, 6, 'nothing downloaded twice');
      eq(w.maps.length, 6 * DIFFICULTY_ORDER.length, 'no chart fetched twice');
    }],
    ['loading: decoded audio stays inside the memory budget, the playing song is never dropped', async () => {
      const one = 90 * 48000 * 2 * 4;
      const w = world(25, { decodedBudget: one * 2.5 }); w.warm = false; w.pinned = 's0';
      for (const id of ['s0', 's5', 's12', 's20']) { w.assets.focus(id, 'easy'); const b = w.assets.getBuffer(id); await tick(); w.open.get(id)?.done(); await b; }
      const st = w.assets.stats();
      ok(st.decoded.includes('s0') && st.decoded.includes('s20'), st.decoded.join()); eq(st.decoded.length, 2);
      eq(w.assets.hasBuffer('s5'), false);
    }],
    ['loading: failures are reported and can be retried', async () => {
      const w = world(3, { fetchMap: async (s, d) => { w.tries = (w.tries || 0) + 1; if (w.tries <= 1) throw new Error('HTTP 404'); return { notes: [] }; } });
      let msg = ''; await w.assets.loadMap('s0', 'easy').catch((e) => { msg = e.message; }); eq(msg, 'HTTP 404');
      ok(await w.assets.loadMap('s0', 'easy'), 'second try works');
      const b = w.assets.getBuffer('s0'); await tick(); w.open.get('s0').fail(); msg = ''; await b.catch((e) => { msg = e.message; }); eq(msg, 'net');
      const c = w.assets.getBuffer('s0'); await tick(); w.open.get('s0').done(); ok(await c, 'audio retry works');
      msg = ''; await w.assets.getBuffer('zzz').catch((e) => { msg = e.message; }); ok(/unknown song/.test(msg));
    }],
    ['loading: tapping quickly through the list decodes only the song in progress and the last one', async () => {
      const order = [];
      const w = world(6, { fetchBytes: async (url) => new TextEncoder().encode(url).buffer, canWarm: () => false,
        decode: async (b) => { order.push(new TextDecoder().decode(b).replace('.mp3', '')); await tick(15); return { length: 1000, numberOfChannels: 2 }; } });
      const all = [];
      for (const id of ['s0', 's1', 's2', 's3', 's4']) {
        w.assets.focus(id, 'easy');
        all.push(w.assets.getBuffer(id).then(() => `${id} ok`, (e) => `${id} ${e.message}`));
        await tick(1);
      }
      eq((await Promise.all(all)).join(), 's0 ok,s1 superseded,s2 superseded,s3 superseded,s4 ok');
      eq(order.join(), 's0,s4');
      w.assets.focus('s2', 'easy'); ok(await w.assets.getBuffer('s2'), 'a skipped song decodes when it is chosen again');
    }],
    ['loading: a file that is not audio is downloaded again on the next try', async () => {
      let n = 0;
      const w = world(1, { fetchBytes: async () => new Uint8Array([++n]).buffer, isPinned: () => false,
        decode: async (b) => { if (new Uint8Array(b)[0] === 1) throw new Error('not audio'); return { length: 1000, numberOfChannels: 2 }; } });
      w.assets.focus('s0', 'easy');
      let msg = ''; await w.assets.getBuffer('s0').catch((e) => { msg = e.message; }); eq(msg, 'not audio');
      ok(await w.assets.getBuffer('s0'), 'second try'); eq(n, 2, 'downloads');
    }],
  ];
}
