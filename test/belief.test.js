import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, createGame, illegal, keyOf, makeRng, Y } from '../src/engine/rules.js';
import { belief } from '../src/engine/belief.js';
import { brute, randomAction } from './helpers.js';

test('la déduction exacte coïncide avec l’énumération brute', () => {
  const rng = makeRng(7);
  let compared = 0, swaps = 0, rels = 0, hasY = 0, worst = 0, anyChecks = 0;
  for (let g = 0; g < 700; g++) {
    const forced = g % 3 === 0 ? [2, 1, 12, 8] : null;
    const s = createGame({ players: 4 + (g % 2), seed: g + 1, captain: g % 4, equipIds: forced });
    s.gauge = 60; // on prolonge les parties : seul le raisonnement nous intéresse ici
    for (let k = 0; k < 200 && !s.over; k++) {
      const a = randomAction(s, rng);
      if (!a) break;
      assert.equal(illegal(s, a), null);
      apply(s, a);
      if (s.over || s.phase !== 'play') continue;
      const v = Math.floor(rng() * s.n);
      const b = brute(s, v, 9);
      if (!b) continue;
      const q = belief(s, v);
      for (let i = 0; i < b.marg.length; i++) {
        const d = Math.abs(b.marg[i] - q.marg[i]);
        worst = Math.max(worst, d);
        assert.ok(d < 1e-7, `partie ${g} emplacement ${Math.floor(i / 15)} valeur ${i % 15} : ${b.marg[i]} ≠ ${q.marg[i]}`);
      }
      compared++;
      if (s.pub.swap) swaps++;
      if (s.pub.rel.length) rels++;
      if (s.pub.has.some((h) => h.v === Y)) hasY++;
      // pAny : par tirage dans la croyance
      if (b.hidden.length >= 3 && compared % 40 === 0) {
        const o = s.hands.findIndex((h, p) => p !== v && h.filter((id) => b.hidden.includes(id)).length >= 2);
        if (o >= 0) {
          const ids = s.hands[o].filter((id) => b.hidden.includes(id)).slice(0, 2);
          const W = q.sample(4000, rng);
          for (let x = 1; x <= 13; x++) {
            const f = W.filter((w) => ids.some((id) => keyOf(w[id]) === x)).length / W.length;
            assert.ok(Math.abs(f - q.pAny(ids, x)) < 0.05, `pAny ${f} ${q.pAny(ids, x)}`);
            anyChecks++;
          }
        }
      }
    }
  }
  console.log({ compared, swaps, rels, hasY, anyChecks, worst });
  assert.ok(compared > 500 && swaps > 50 && rels > 50 && hasY > 5);
});
