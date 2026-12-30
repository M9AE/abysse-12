// Mesure le taux de réussite d'une équipe de bots.  node scripts/sim.mjs <joueurs> <parties> <quick|full> [options JSON]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { apply, createGame, illegal, makeRng } from '../src/engine/rules.js';
import * as ai from '../src/engine/ai.js';

export function playOne(n, seed, mode, opts = {}) {
  const s = createGame({ players: n, seed, captain: seed % n });
  const rng = makeRng(seed * 7 + 1);
  let steps = 0, tmax = 0, dec = 0, tt = 0;
  while (!s.over) {
    const p = s.turn;
    const t = performance.now();
    let a = mode === 'full' ? ai.decide(s, p, { rng, ...opts }).a : s.phase === 'info' ? (opts.smartInfo ? ai.chooseInfo(s, p, rng, opts) : ai.quickInfo(s, p)) : ai.quick(s, p);
    const d = performance.now() - t; tmax = Math.max(tmax, d); tt += d; dec++;
    a = ai.respond(s, a);
    const bad = illegal(s, a);
    if (bad) throw new Error(`graine ${seed} : ${bad} ${JSON.stringify(a)}`);
    apply(s, a);
    if (++steps > 300) throw new Error('boucle ' + seed);
  }
  return { win: s.over === 'win', reason: s.reason, gauge: s.gauge, steps, tmax, tt, dec };
}

if (!isMainThread) {
  const { n, from, count, mode, opts, step } = workerData;
  Object.assign(ai.W, opts.W || {});
  for (let i = 0; i < count; i++) parentPort.postMessage(playOne(n, from + i * step, mode, opts));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = +process.argv[2] || 4, games = +process.argv[3] || 200, mode = process.argv[4] || 'full', opts = JSON.parse(process.argv[5] || '{}');
  const w = Math.min(os.availableParallelism(), games);
  const res = [];
  await Promise.all(Array.from({ length: w }, (_, k) => new Promise((ok, ko) => {
    const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { n, from: 1000 + k, step: w, count: Math.ceil((games - k) / w), mode, opts } });
    wk.on('message', (r) => res.push(r)); wk.on('error', ko); wk.on('exit', ok);
  })));
  const win = res.filter((r) => r.win).length, p = win / res.length;
  console.log(`${n} joueurs · ${mode} ${JSON.stringify(opts)} : ${(100 * p).toFixed(1)} % ± ${(196 * Math.sqrt(p * (1 - p) / res.length)).toFixed(1)} (${res.length} parties) · rouge ${res.filter((r) => r.reason === 'red').length} · pression ${res.filter((r) => r.reason === 'gauge').length} · ${(res.reduce((t, r) => t + r.tt, 0) / res.reduce((t, r) => t + r.dec, 0)).toFixed(1)} ms/décision, max ${Math.max(...res.map((r) => r.tmax)).toFixed(0)} ms`);
}
