// Puts several runs of prova.mjs --json together with what each step contains → numeri.json, read by the page and the document.
//   node docs/prototipi/campagna/riassunto.mjs out.json run1.json run2.json ...
import { readFileSync, writeFileSync } from 'node:fs';
import { CAP } from './tappe.mjs';
import { chart } from './prova.mjs';
import { map } from './gente.mjs';
const [out, ...runs] = process.argv.slice(2), W = { lento: [], medio: [], svelto: [] };
for (const f of runs) { const o = JSON.parse(readFileSync(f)); for (const k in W) W[k].push(...o[k]); }
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, r1 = (x) => Math.round(x * 10) / 10;
let j = 0; const steps = [], tot = {};
for (const c of CAP) for (const t of c.tappe) {
  const a = t.part?.[0] ?? 0, rate = t.rate || 1; let notes = 0, sec = 0;
  for (const s of [t.song, ...(t.then || [])]) { const m = chart(t, s), b = t.part?.[1] ?? m.duration; notes += m.notes.filter((n) => n.t >= a && n.t < b && (!t.hand || n.hand === t.hand)).length; sec += (b - a) / rate; }
  const o = { c: c.n, cubi: notes, sec: Math.round(sec), alSecondo: Math.round(notes / sec * 100) / 100, prove: {}, min: {}, salta: {} };
  for (const k in W) { const L = W[k].map((w) => w[j]); o.prove[k] = r1(avg(L.map((x) => x.tries))); o.min[k] = r1(avg(L.map((x) => x.time)) / 60); o.salta[k] = Math.round(100 * avg(L.map((x) => +!x.ok))); (tot[k] ||= [0, 0, 0, 0])[c.n - 1] += avg(L.map((x) => x.time)) / 60; }
  o.ora = Math.round(avg(W.medio.map((w) => w[j].at)) * 100) / 100; steps.push(o); j++;
}
for (const k in tot) tot[k] = tot[k].map(Math.round);
writeFileSync(out, JSON.stringify({ persone: W.medio.length, tot, steps }));
for (const s of steps) console.log(s.c, s.cubi, 'cubi', s.sec + 's', s.alSecondo + '/s', 'prove', Object.values(s.prove).join('/'), 'salta%', Object.values(s.salta).join('/'), 'ora', s.ora);
console.log(tot, 'musica min', Math.round(steps.reduce((a, s) => a + s.sec, 0) / 60), 'per cap', CAP.map((c) => Math.round(steps.filter((s) => s.c === c.n).reduce((a, s) => a + s.sec, 0) / 60)));
