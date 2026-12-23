// Party Tunnel — LEGACY-SHELF: this whole file is temporary (docs/TODO.md says how to remove it).
// The four old songs live in a list of their own, opened from a small button on the song screen.
// PURE logic (no DOM, Node-testable).

import { cleanCatalog, pickDifficulty, pickSong } from './catalog.js';

/** Usable songs of the legacy catalog, [] when it is missing or broken. The main list owns its ids. */
export function legacySongs(json, mainSongs) {
  return cleanCatalog(json).filter((s) => !mainSongs.some((m) => m.id === s.id));
}

/**
 * Song ids whose saved results are kept (for storage.pruneBest, which ignores an empty list).
 * A legacy catalog that is wanted but could not be loaded (offline) → [] = forget nothing this time.
 */
export function knownSongIds(mainSongs, oldSongs, legacyWanted) {
  return legacyWanted && !oldSongs.length ? [] : [...mainSongs, ...oldSongs].map((s) => s.id);
}

/**
 * The two lists, one shown at a time, each with its own selected song.
 * @returns null when there are no old songs (no button).
 */
export function createShelf(mainSongs, oldSongs, lastSongId = null) {
  if (!oldSongs.length) return null;
  let parked = { songId: lastSongId, diffId: null };      // selection of the list that is not shown
  const playable = (songId, wanted) => ({ songId, diffId: pickDifficulty([...mainSongs, ...oldSongs].find((s) => s.id === songId), wanted) });
  const shelf = {
    open: false,
    has: (songId) => oldSongs.some((s) => s.id === songId),
    get songs() { return shelf.open ? oldSongs : mainSongs; },
    /** Selection of the main list while the shelf is open, else null (saved next to the last song). */
    get main() { return shelf.open ? parked : null; },
    /**
     * Show the old songs (true) or the main list (false).
     * @param sel  { songId, diffId } selected in the list being left
     * @returns    the selection of the list now shown. The old songs start from the difficulty of the
     *             main list, or the closest they have; the main list gets its own back untouched.
     */
    show(open, sel) {
      if (open === shelf.open) return sel;
      const back = parked;
      parked = { ...sel };
      shelf.open = open;
      return playable(pickSong(shelf.songs, back.songId), open ? sel.diffId : back.diffId);
    },
    /**
     * At boot: opens the shelf when an old song is asked for (?song=) or was the last one played, and
     * returns its selection; else null. Only saves with `main` count as "played from the shelf": a save
     * of the first release names an old song too, but that player must see the new songs first.
     */
    boot(last, asked = {}) {
      const l = last || {};
      const wanted = [asked.songId, l.main && l.songId].find((id) => [...mainSongs, ...oldSongs].some((s) => s.id === id));
      if (!shelf.has(wanted)) return null;
      const m = l.main || l;
      shelf.show(true, playable(pickSong(mainSongs, m.songId), m.diffId));
      return playable(wanted, asked.diffId || l.diffId);
    },
  };
  return shelf;
}
