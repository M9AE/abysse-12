import { EQUIP, Y, R, apply, canReveal, illegal, isReady, keyAt, ownValues, ownerOptions, soloValues, uncut } from '../src/engine/rules.js';

const pickOf = (a, rng) => a[Math.floor(rng() * a.length)];

/** Action légale tirée au hasard (équipements compris) — pour éprouver le moteur et la déduction. */
export function randomAction(s, rng) {
  const p = s.turn;
  if (s.phase === 'info') return { type: 'info', p, slot: pickOf(s.hands[p].filter((id) => keyAt(s, id) <= 12), rng) };
  for (let guard = 0; guard < 200; guard++) {
    const ready = s.equip.filter((e) => isReady(s, e.id)).map((e) => e.id);
    if (ready.length && rng() < 0.6) {
      const id = pickOf(ready, rng);
      const pl = Math.floor(rng() * s.n);
      const u = uncut(s, pl);
      const q = (pl + 1 + Math.floor(rng() * (s.n - 1))) % s.n;
      let a = null;
      if (id === 1 || id === 12) { const i = Math.floor(rng() * (s.hands[pl].length - 1)); a = { a: s.hands[pl][i], b: s.hands[pl][i + 1], p: pl }; }
      if (id === 2 && u.length && uncut(s, q).length) a = { p: pl, q, slot: pickOf(u, rng), qslot: pickOf(uncut(s, q), rng) };
      if (id === 4 && u.length) a = { p: pl, slot: pickOf(u, rng) };
      if (id === 6 || id === 9) a = { p };
      if (id === 7) a = { p, targets: s.probe.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0).slice(0, 2) };
      if (id === 8) a = { p: pl, value: 1 + Math.floor(rng() * 12) };
      if (id === 11) a = { p, next: q };
      if (a && !illegal(s, { type: 'equip', id, ...a })) return { type: 'equip', id, ...a };
    }
    if (canReveal(s, p)) return { type: 'reveal', p };
    const solo = soloValues(s, p);
    if (solo.length && rng() < 0.4) return { type: 'solo', p, value: pickOf(solo, rng) };
    const own = ownValues(s, p);
    const q = (p + 1 + Math.floor(rng() * (s.n - 1))) % s.n;
    const t = uncut(s, q);
    if (!own.length || !t.length) continue;
    const v = pickOf(own, rng);
    const good = t.filter((id) => keyAt(s, id) === v);
    const targets = [rng() < 0.7 && good.length ? pickOf(good, rng) : pickOf(t, rng)];
    const a = { type: 'duo', p, q, targets, values: [v] };
    if (rng() < 0.4 && s.probe[p] && t.length > 1) { a.tool = 'probe'; while (a.targets.length < 2) { const x = pickOf(t, rng); if (!a.targets.includes(x)) a.targets.push(x); } }
    else if (rng() < 0.5 && isReady(s, 5) && v <= 12) { a.tool = 'super'; a.targets = t.slice(); }
    if (rng() < 0.5 && isReady(s, 10)) { const w = own.filter((x) => x !== v); if (w.length) { a.values = [v, pickOf(w, rng)]; a.dual = true; } }
    if (illegal(s, a)) continue;
    const { options } = ownerOptions(s, a);
    a.pick = pickOf(options, rng);
    return a;
  }
  if (soloValues(s, p).length) return { type: 'solo', p, value: soloValues(s, p)[0] };
  return null;
}

/** Énumération brute, écrite indépendamment du calcul par programmation dynamique. */
export function brute(s, viewer, limit = 13) {
  const pub = s.pub;
  const N = s.tiles.length;
  const val = Array(N).fill(0);
  const seen = new Set([...pub.deal[viewer], ...s.hands[viewer]]);
  const pool = {};
  for (let v = 1; v <= 12; v++) pool[v * 10] = 4;
  pub.yellows.forEach((y) => { pool[y] = 1; });
  pool[pub.red] = 1;
  const hidden = [];
  for (let id = 0; id < N; id++) {
    if (s.tiles[id].cut || seen.has(id)) { val[id] = s.tiles[id].sort; pool[val[id]]--; } else hidden.push(id);
  }
  if (hidden.length > limit) return null;
  const orders = [...s.hands, ...pub.deal];
  const keyOf = (x) => (x % 10 === 0 ? x / 10 : x % 10 === 1 ? Y : R);
  const F = [1, 1, 2, 6, 24];
  const marg = new Float64Array(N * 15);
  let Z = 0;
  const sorts = Object.keys(pool).map(Number).sort((a, b) => a - b);
  const okSorted = () => orders.every((h) => { let lo = 0; for (const id of h) { if (!val[id]) continue; if (val[id] < lo) return false; lo = val[id]; } return true; });
  const rec = (i) => {
    if (i === hidden.length) {
      // Il doit rester exactement un jaune dans la réserve (celui qui a été écarté).
      if (sorts.some((x) => pool[x] && x % 10 !== 1)) return;
      if (pub.rel.some((r) => (keyOf(val[r.a]) === keyOf(val[r.b])) !== r.eq)) return;
      if (pub.has.some((h) => !h.ids.some((id) => keyOf(val[id]) === h.v))) return;
      let w = 1;
      pub.deal.forEach((h) => { const c = {}; h.forEach((id) => { c[val[id]] = (c[val[id]] || 0) + 1; }); Object.values(c).forEach((n) => { w /= F[n]; }); });
      Z += w;
      for (let id = 0; id < N; id++) marg[id * 15 + keyOf(val[id])] += w;
      return;
    }
    const id = hidden[i];
    for (const x of sorts) {
      if (!pool[x]) continue;
      const k = keyOf(x);
      if (pub.known[id] !== undefined && pub.known[id] !== k) continue;
      if ((pub.not[id] || 0) & (1 << k)) continue;
      val[id] = x; pool[x]--;
      if (okSorted()) rec(i + 1);
      val[id] = 0; pool[x]++;
    }
  };
  rec(0);
  return { Z, marg: marg.map((x) => x / Z), hidden };
}
