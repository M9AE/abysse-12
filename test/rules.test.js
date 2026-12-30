import test from 'node:test';
import assert from 'node:assert/strict';
import { R, Y, apply, createGame, equipState, illegal, keyAt, makeRng, ownerOptions, soloValues, uncut } from '../src/engine/rules.js';
import { decide, quick, respond, quickInfo } from '../src/engine/ai.js';
import { belief } from '../src/engine/belief.js';
import { randomAction } from './helpers.js';

const ready = (o) => { const s = createGame(o); while (s.phase === 'info') apply(s, quickInfo(s, s.turn)); return s; };
/** Partie avec des mains choisies (sorts), pour tester un cas précis. */
function rig(hands, { yellows = [11, 21, 31], red = 45, equip = [1, 2, 3, 4], gauge } = {}) {
  const s = createGame({ players: hands.length, seed: 1, equipIds: equip });
  s.tiles = []; s.hands = hands.map((h, p) => h.map((sort) => { s.tiles.push({ sort, owner: p, cut: false }); return s.tiles.length - 1; }));
  Object.assign(s.pub, { yellows, red, deal: s.hands.map((h) => h.slice()), owner0: s.tiles.map((t) => t.owner) });
  s.phase = 'play'; s.turn = 0; s.infoLeft = 0;
  if (gauge) s.gauge = gauge;
  return s;
}

test('distribution du jour 5', () => {
  for (const n of [4, 5]) for (let seed = 1; seed < 200; seed++) {
    const s = createGame({ players: n, seed, captain: seed % n });
    const k = s.tiles.map((t, i) => keyAt(s, i));
    assert.equal(k.length, 51);
    for (let v = 1; v <= 12; v++) assert.equal(k.filter((x) => x === v).length, 4);
    assert.equal(k.filter((x) => x === R).length, 1);
    assert.equal(k.filter((x) => x === Y).length, 2);
    assert.equal(s.pub.yellows.length, 3);
    s.tiles.forEach((t) => { if (t.sort % 10 === 1) assert.ok(s.pub.yellows.includes(t.sort)); });
    const l = s.hands.map((h) => h.length);
    assert.ok(Math.max(...l) - Math.min(...l) <= 1);
    s.hands.forEach((h) => h.forEach((id, i) => i && assert.ok(s.tiles[h[i - 1]].sort <= s.tiles[id].sort)));
    assert.equal(s.equip.length, n);
    assert.equal(s.gauge, n);
  }
});

test('duo : réussite, échec, rouge', () => {
  const H = () => [[10, 10, 20], [10, 45, 50], [10, 20, 50], [20, 20, 50, 50]];
  let s = rig(H());
  apply(s, { type: 'duo', p: 0, q: 1, targets: [3], values: [1] });
  assert.equal(s.cutCount[1], 2); assert.equal(s.turn, 1); assert.equal(s.gauge, 4);
  assert.deepEqual(soloValues(rig([[10, 10], [10, 10], [20, 20], [20, 20]]), 0), []);
  s = rig(H());
  apply(s, { type: 'duo', p: 0, q: 1, targets: [5], values: [1] });
  assert.equal(s.gauge, 3); assert.equal(s.pub.known[5], 5); assert.equal(s.cutCount[1], 0);
  s = rig(H());
  apply(s, { type: 'duo', p: 0, q: 1, targets: [4], values: [1] });
  assert.equal(s.over, 'lose'); assert.equal(s.reason, 'red');
  s = rig(H(), { gauge: 1 });
  apply(s, { type: 'duo', p: 0, q: 1, targets: [5], values: [2] });
  assert.equal(s.over, 'lose'); assert.equal(s.reason, 'gauge');
  assert.ok(illegal(rig(H()), { type: 'duo', p: 0, q: 1, targets: [3], values: [5] }), 'il faut posséder la valeur');
});

test('sonde jumelle : le rouge n’explose pas et reste secret', () => {
  const s = rig([[10, 10, 20], [10, 45, 50], [10, 20, 50], [20, 20, 50, 50]]);
  const a = { type: 'duo', p: 0, q: 1, targets: [4, 5], values: [2], tool: 'probe' };
  assert.equal(illegal(s, a), null);
  assert.deepEqual(ownerOptions(s, a), { success: false, options: [5] });
  const ev = apply(s, a);
  assert.equal(s.over, null); assert.equal(s.gauge, 3); assert.equal(s.probe[0], false);
  assert.equal(s.pub.known[4], undefined);
  assert.ok(!JSON.stringify(ev).includes('14'));
  assert.ok(illegal(s, { ...a, p: 0 }));
});

test('solo, dernier rouge et victoire', () => {
  const s = rig([[10, 10, 10, 10], [45], [21, 31], [20, 20, 20, 20]]);
  assert.deepEqual(soloValues(s, 0), [1]);
  apply(s, { type: 'solo', p: 0, value: 1 });
  assert.equal(illegal(s, { type: 'reveal', p: 1 }), null);
  apply(s, { type: 'reveal', p: 1 });
  assert.deepEqual(soloValues(s, 2), [Y]);
  apply(s, { type: 'solo', p: 2, value: Y });
  assert.equal(s.turn, 3);
  apply(s, { type: 'solo', p: 3, value: 2 });
  assert.equal(s.over, 'win');
});

test('outils', () => {
  const H = () => [[10, 10, 21, 31, 40], [10, 20, 50], [10, 20, 45], [20, 20, 50, 50]];
  const on = (ids, o) => { const s = rig(H(), { equip: ids, ...o }); ids.forEach((i) => { s.cutCount[i] = 2; }); return s; };
  let s = rig(H(), { equip: [6, 7, 8, 9] });
  assert.equal(equipState(s, 6), 'locked');
  s = on([1, 12, 6, 9]);
  assert.ok(illegal(s, { type: 'equip', id: 1, p: 0, a: 2, b: 3 }), 'deux jaunes ne sont pas différents');
  assert.equal(illegal(s, { type: 'equip', id: 12, p: 0, a: 2, b: 3 }), null);
  assert.equal(illegal(s, { type: 'equip', id: 1, p: 0, a: 1, b: 2 }), null);
  apply(s, { type: 'equip', id: 6, p: 3 }); assert.equal(s.gauge, 5); assert.equal(equipState(s, 6), 'used');
  assert.ok(illegal(s, { type: 'equip', id: 9, p: 2 }), 'le caisson se ferme pendant son propre tour');
  apply(s, { type: 'equip', id: 9, p: 0 });
  apply(s, { type: 'duo', p: 0, q: 2, targets: [10], values: [1] });
  assert.equal(s.over, null); assert.equal(s.gauge, 5); assert.equal(s.shield, false);
  s = on([2, 8, 11, 7]);
  apply(s, { type: 'equip', id: 2, p: 0, q: 1, slot: 0, qslot: 7 });
  assert.deepEqual(s.hands.map((h) => h.map((id) => s.tiles[id].sort)).slice(0, 2), [[10, 21, 31, 40, 50], [10, 10, 20]]);
  const [e] = apply(s, { type: 'equip', id: 8, p: 0, value: 5 }); assert.deepEqual(e.answers, [true, false, false, true]);
  apply(s, { type: 'equip', id: 11, p: 0, next: 3 }); assert.equal(s.turn, 3);
  s = on([3, 5, 10, 7]);
  assert.ok(illegal(s, { type: 'duo', p: 0, q: 3, targets: uncut(s, 3), values: [Y], tool: 'super' }));
  assert.equal(illegal(s, { type: 'duo', p: 0, q: 3, targets: uncut(s, 3), values: [1, 4], tool: 'super', dual: true }), null);
  s.probe[2] = false; apply(s, { type: 'equip', id: 7, p: 1, targets: [2] }); assert.equal(s.probe[2], true);
});

test('parties aléatoires : toujours une action, toujours une fin', () => {
  const rng = makeRng(3);
  for (let g = 0; g < 1500; g++) {
    const s = createGame({ players: 4 + (g % 2), seed: 9000 + g });
    if (g % 2) s.gauge = 80;
    let k = 0;
    while (!s.over) {
      const a = randomAction(s, rng);
      assert.ok(a, 'aucune action');
      apply(s, a);
      assert.ok(++k < 400);
      for (let v = 1; v <= 12; v++) assert.equal(s.cutCount[v] % 2, 0);
    }
  }
});

test('les bots ne trichent pas : changer les câbles cachés ne change pas leur décision', () => {
  for (let g = 0; g < 14; g++) {
    const s = ready({ players: 4 + (g % 2), seed: 400 + g });
    for (let k = 0; k < g && !s.over; k++) apply(s, respond(s, quick(s, s.turn)));
    if (s.over) continue;
    const [w] = belief(s, s.turn).sample(1, makeRng(g));
    const t = structuredClone(s);
    t.tiles.forEach((x, i) => { x.sort = w[i]; });
    const o = { budget: 1e9, worlds: 6 };
    assert.deepEqual(decide(s, s.turn, { ...o, rng: makeRng(1) }).a, decide(t, t.turn, { ...o, rng: makeRng(1) }).a);
  }
});
