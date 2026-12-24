// The phone app's side of the game: vibration rules and the second copy of the saves (js/native.js, js/storage.js).
const load = (name) => import(`../maps/${name}.json`, { with: { type: 'json' } }).then((m) => m.default);

export function nativeTests({ ok, eq }) {
  /** A vibration engine on a fake clock; `sent` collects what would reach the app. */
  async function rig(available = true) {
    const { createHaptics } = await import('../js/native.js');
    const r = { ms: 0, sent: [] };
    r.h = createHaptics({ send: (e) => r.sent.push(e), now: () => r.ms, available });
    return r;
  }
  const N = (id, t, hand) => ({ id, t, hand });
  return [
    ['native: in a browser there is no app, no vibration, no second copy', async () => {
      const m = await import('../js/native.js');
      eq(m.NATIVE, null); eq(m.nativeBackup, null);
      m.playing(true);                                  // must not throw
      const h = m.createHaptics();
      eq(h.available, false); h.begin([]); h.cut(N(0, 1, 'L'), 'perfect'); h.bad(); h.fail(); h.party(); h.sample();
    }],
    ['native: one tap per cut, crisper when the cut is better; off = nothing', async () => {
      const r = await rig(); r.h.begin([N(0, 1, 'L'), N(1, 2, 'R'), N(2, 3, 'L')]);
      ['ok', 'good', 'perfect'].forEach((q, i) => { r.ms = i * 1000; r.h.cut(N(i, i + 1, 'L'), q); });
      eq(r.sent.length, 3);
      ok(r.sent[0][0][1] < r.sent[1][0][1] && r.sent[1][0][1] < r.sent[2][0][1], 'stronger');
      ok(r.sent[0][0][2] < r.sent[2][0][2], 'sharper');
      r.h.setLevel('light'); r.ms = 9000; r.h.cut(N(9, 9, 'L'), 'perfect');
      ok(r.sent[3][0][1] < r.sent[2][0][1], 'light is lighter');
      r.h.setLevel('off'); r.h.cut(N(10, 10, 'L'), 'perfect'); r.h.bad(); r.h.fail(); r.h.party();
      eq(r.sent.length, 4, 'off');
    }],
    ['native: a double is one strong tap, two when the thumbs are far apart', async () => {
      const r = await rig(), a = N(0, 1, 'L'), b = N(1, 1.004, 'R'), c = N(2, 2, 'L');
      r.h.begin([a, b, c]);
      r.ms = 1000; r.h.cut(a, 'good'); r.ms = 1035; r.h.cut(b, 'good');
      eq(r.sent.length, 1); eq(r.sent[0][0][1], 1, 'full strength');
      r.h.begin([a, b, c]);
      r.ms = 5000; r.h.cut(a, 'good'); r.ms = 5130; r.h.cut(b, 'good');
      eq(r.sent.length, 3);
      r.ms = 6000; r.h.cut(c, 'perfect'); ok(r.sent[3][0][1] < 1, 'a single note is lighter than a double');
    }],
    ['native: real Expert charts give a tap per moment, always in range, softer in a fast run', async () => {
      for (const name of ['phonk2.expert', 'dubstep.expert']) {
        const notes = (await load(name)).notes.map((n, id) => ({ ...n, id })), r = await rig();
        r.h.begin(notes);
        for (const n of notes) { r.ms = n.t * 1000; r.h.cut(n, 'perfect'); }
        const moments = notes.filter((n, i) => !i || n.t - notes[i - 1].t > 0.012).length;
        eq(r.sent.length, moments, name);
        const v = r.sent.map((e) => e[0][1]);
        ok(Math.min(...v) >= 0.6 && Math.max(...v) <= 1, `${name}: ${Math.min(...v)}..${Math.max(...v)}`);
      }
    }],
    ['native: records survive when iOS clears localStorage', async () => {
      globalThis.window = globalThis.window || {};
      const mem = new Map(), before = window.localStorage;
      window.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
      try {
        const { createStorage } = await import('../js/storage.js');
        let kept = null; const backup = { load: () => kept, save: (v) => { kept = v; } };
        let s = createStorage('app.key', backup);
        s.recordResult('synthwave', 'hard', { score: 5000, accuracy: 90, rank: 'S', fullCombo: false, maxCombo: 9 });
        s.saveSettings({ haptics: 'light' });
        mem.clear();
        s = createStorage('app.key', backup);
        eq(s.getBest()['synthwave:hard'].score, 5000); eq(s.getSettings().haptics, 'light');
        s.saveSettings({ haptics: 'buzz' }); eq(s.getSettings().haptics, 'strong', 'sanitized');
        const old = mem.get('app.key');                                     // the write that iOS had not finished…
        s.recordResult('phonk1', 'expert', { score: 7000, accuracy: 90, rank: 'S', fullCombo: false, maxCombo: 9 });
        mem.set('app.key', old);
        s = createStorage('app.key', backup);
        ok(s.getBest()['phonk1:expert'], '…is still in the newer copy'); s.setLast('phonk1', 'hard');
        ok(JSON.parse(kept).best['phonk1:expert'] && JSON.parse(mem.get('app.key')).best['phonk1:expert'], 'and goes back to both');
        mem.set('app.key', '{broken'); ok(createStorage('app.key', backup).getBest()['phonk1:expert'], 'damaged main copy');
        kept = '{broken'; mem.clear();
        eq(Object.keys(createStorage('app.key', backup).getBest()).length, 0, 'both useless: start fresh');
        window.localStorage = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() {} };
        kept = null; s = createStorage('app.key', backup); ok(s.persistent, 'the copy alone is enough');
        s.setTutorialSeen(); ok(createStorage('app.key', backup).isTutorialSeen());
      } finally { window.localStorage = before; }
    }],
  ];
}
