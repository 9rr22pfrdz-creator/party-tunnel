// Touch input (js/input.js) on a fake stage: only the parts with rules of their own.
import { DIRS } from '../js/config.js';
import { createView } from '../js/view.js';
import { Session } from '../js/game/session.js';
import { oneNote, makeProjector } from './helpers.mjs';

/** Stage with addEventListener + a clock the test moves by hand. */
async function rigInput(view = null) {
  const on = new Map();
  globalThis.window = globalThis.window || {};
  const had = window.addEventListener;
  window.addEventListener = () => {};
  const stage = { style: {}, addEventListener: (k, f) => on.set(k, f), setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 844, height: 390 }) };
  const { createInput } = await import('../js/input.js');
  const clock = { t: 0 };
  const input = createInput(stage, { toSongTime: () => clock.t, view });
  window.addEventListener = had;
  const send = (type, x, y, pointerId = 1) => on.get(type)({ type, pointerId, pointerType: 'touch', button: 0, clientX: x, clientY: y, timeStamp: performance.now(), cancelable: false, preventDefault() {} });
  return { input, clock, send };
}

export function inputTests({ ok, eq, near }) {
  return [
    ['input: a thumb already waiting on the glass when the countdown ends cuts with its first swipe', async () => {
      const { input, clock, send } = await rigInput();
      const P = makeProjector(), s = new Session(oneNote({ t: 3, lane: 0, row: 1, dir: 'D' })), c = P.slot(0, 1);
      const start = { x: c.x, y: c.y - 70 };
      input.setEnabled(false); send('pointerdown', start.x, start.y); send('pointermove', start.x + 9, start.y);
      eq(input.blades(0).length, 0, 'switched off: nothing is followed'); send('pointerup', start.x, start.y);
      clock.t = 2.9;                                        // paused just before the note
      input.arm();
      send('pointerdown', start.x + 30, start.y + 60);
      for (let i = 0; i < 300; i++) send('pointermove', start.x + 30 * Math.cos(i), start.y + 60 + 30 * Math.sin(i));   // fidgeting on the note
      send('pointermove', start.x, start.y);
      send('pointerdown', 700, 200, 2); send('pointerup', 700, 200, 2);
      eq(input.drain().length, 0, 'no swipe before the song goes on');
      eq(Math.max(...input.blades(clock.t).map((b) => b.points.length)), 1, 'no trail either');
      clock.t = 2.91; input.setEnabled(true);
      const b = input.blades(clock.t);
      eq(b.length, 1, 'the lifted finger is gone'); near(b[0].points[0].t, 2.91, 1e-9, 'its clock starts now'); near(b[0].points[0].y, start.y, 1e-9);
      eq(s.update(clock.t, input.drain(), P).length, 0);
      for (let i = 1; i <= 10; i++) { clock.t += 0.01; send('pointermove', start.x + DIRS.D.x * 14 * i, start.y + DIRS.D.y * 14 * i); }
      const segs = input.drain();
      ok(segs.every((g) => g.speed > 1000 && g.speed < 2000), 'speed as swiped');
      const ev = s.update(clock.t, segs, P);
      eq(ev.map((e) => e.type).join(), 'cut'); ok(ev[0].info.score >= 95, `score ${ev[0].info.score}`);
    }],
    ['input: pausing again during the countdown drops the waiting thumbs', async () => {
      const { input, clock, send } = await rigInput();
      input.arm(); send('pointerdown', 100, 100);
      input.setEnabled(false); input.clear();
      clock.t = 5; input.setEnabled(true); send('pointermove', 100, 300);
      eq(input.drain().length, 0); eq(input.blades(5).length, 0);
    }],
    ['input: a thumb resting on the glass while the screen turns cuts nothing, and its next swipe is right', async () => {
      const view = createView();
      view.set({ w: 390, h: 844 }); view.set({ w: 390, h: 844, angle: 90 }); view.step(0);
      const { input, clock, send } = await rigInput(view);
      input.setEnabled(true); send('pointerdown', 100, 700);
      for (let i = 0; i < 40; i++) { clock.t += 0.016; view.step(0.016); send('pointermove', 100 + (i % 2) * 0.6, 700); }
      ok(!view.moving, 'the turn is over');
      const rest = input.drain();
      ok(rest.every((g) => g.speed < 60), `only its trembling: ${Math.max(...rest.map((g) => g.speed))} px/s`);
      for (let i = 1; i <= 6; i++) { clock.t += 0.008; send('pointermove', 100, 700 - i * 10); }      // up on the glass = left for the player
      const g = input.drain().pop();
      near(g.dirX, -1, 0.02); near(g.dirY, 0, 0.02); near(g.speed, 1250, 60);
      // held down through another turn (back to portrait): it cuts nothing by itself and goes on working without lifting
      view.set({ w: 390, h: 844, angle: 0 }); input.reshape();
      for (let i = 0; i < 40; i++) { clock.t += 0.016; view.step(0.016); send('pointermove', 100 + (i % 2) * 0.6, 640); }
      ok(input.drain().every((q) => q.speed < 60), 'no swipe of its own');
      for (let i = 1; i <= 6; i++) { clock.t += 0.008; send('pointermove', 100, 640 - i * 10); }
      const u = input.drain().pop();
      near(u.dirY, -1, 0.02); eq(u.side, 'L');
    }],
  ];
}
