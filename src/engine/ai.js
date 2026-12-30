// Intelligence des bots. Un bot ne lit JAMAIS la main d'un autre : il raisonne sur sa croyance exacte
// (belief.js) et sur des mondes tirés dans cette croyance.

import {
  GAUGE_MAX, R, Y, apply, canReveal, cloneState, isReady, keyAt, makeRng, ownValues, ownerOptions, soloValues, uncut,
} from './rules.js';
import { belief } from './belief.js';

export const W = {
  // Coût d'une erreur selon la marge restante, et coût d'un câble rouge touché (1 = partie perdue).
  gauge: [1, 1, 0.42, 0.24, 0.15, 0.1],
  red: 1,
  // Préférences entre coups certains (réglées par simulation, voir scripts/sim.mjs).
  soloLast: -0.6, knownFirst: 0.35, lastPair: 0.1, infoOwn: 0.15,
  probeGain: 0.12,
};

const cost = (s) => (s.shield ? 0.02 : W.gauge[Math.min(5, s.gauge)]);
const redCost = (s) => (s.shield ? 0.02 : W.red);

/** Toutes les coupes en duo à un seul câble, avec leur probabilité exacte. */
export function singles(s, p, bel, own = ownValues(s, p)) {
  const out = [];
  for (let q = 0; q < s.n; q++) {
    if (q === p) continue;
    for (const id of uncut(s, q)) {
      const red = bel.p(id, R);
      for (const v of own) {
        const pr = bel.p(id, v);
        if (pr > 0) out.push({ a: { type: 'duo', p, q, targets: [id], values: [v] }, pr, red });
      }
    }
  }
  return out;
}

const utility = (s, c) => c.pr - (1 - c.pr - c.red) * cost(s) * 2 - c.red * redCost(s) * 4;

/** Meilleure coupe à k câbles (sonde, triple, balayage). */
function multi(s, p, bel, k, tool, own) {
  let best = null;
  // Après un échange, le calcul exact d'un groupe de câbles est lourd : on classe avec la version rapide,
  // puis on calcule la probabilité exacte du seul groupe retenu.
  const heavy = s.pub.swap && !s.fast;
  const exact = bel;
  if (heavy) bel = bel.twin ||= belief({ ...s, fast: true }, p);
  for (let q = 0; q < s.n; q++) {
    if (q === p) continue;
    const ids = uncut(s, q);
    if (ids.length < (tool === 'probe' ? 2 : 1)) continue;
    for (const v of own) {
      if (v === Y && tool !== 'probe') continue;
      let targets;
      if (k >= ids.length) targets = ids;
      else {
        // Ajout glouton : à chaque étape, le câble qui augmente le plus la probabilité d'en toucher un.
        targets = [];
        const pool = ids.filter((id) => bel.p(id, v) > 0).sort((x, y) => bel.p(y, v) - bel.p(x, v)).slice(0, 6);
        while (targets.length < k && pool.length) {
          let bi = 0, bp = -1;
          pool.forEach((id, i) => { const x = bel.pAny([...targets, id], v); if (x > bp + 1e-12) { bp = x; bi = i; } });
          targets.push(pool.splice(bi, 1)[0]);
        }
        for (const id of ids) if (targets.length < k && !targets.includes(id)) targets.push(id);
      }
      const pr = bel.pAny(targets, v);
      if (pr > 0 && (!best || pr > best.pr)) best = { a: { type: 'duo', p, q, targets: s.hands[q].filter((id) => targets.includes(id)), values: [v], tool }, pr, red: 0 };
    }
  }
  if (heavy && best) best.pr = exact.pAny(best.a.targets, best.a.values[0]);
  return best;
}

/** Meilleure coupe avec deux valeurs annoncées. */
function dual(s, p, bel, own) {
  let best = null;
  for (let q = 0; q < s.n; q++) {
    if (q === p) continue;
    for (const id of uncut(s, q)) {
      const r = own.map((v) => [v, bel.p(id, v)]).sort((a, b) => b[1] - a[1]);
      if (r.length < 2) continue;
      const pr = r[0][1] + r[1][1];
      const c = { a: { type: 'duo', p, q, targets: [id], values: [r[0][0], r[1][0]], dual: true }, pr: Math.min(1, pr), red: bel.p(id, R) };
      if (!best || utility(s, c) > utility(s, best)) best = c;
    }
  }
  return best;
}

/** Coups sans aucun risque. */
export function safeMoves(s, p, bel, list = singles(s, p, bel)) {
  const out = [];
  if (canReveal(s, p)) return [{ a: { type: 'reveal', p }, pr: 1, red: 0 }];
  for (const v of soloValues(s, p)) out.push({ a: { type: 'solo', p, value: v }, pr: 1, red: 0 });
  for (const c of list) if (c.pr === 1) out.push(c);
  return out;
}

/** Préférence rapide entre coups certains. */
function safeScore(s, p, c) {
  const a = c.a;
  if (a.type !== 'duo') return a.type === 'reveal' ? 9 : W.soloLast;
  const v = a.values[0];
  let x = 0;
  // Couper un câble que tout le monde connaît déjà coûte un repère, mais libère les suivants.
  if (s.pub.known[a.targets[0]] !== undefined) x += W.knownFirst;
  if (v <= 12 && s.cutCount[v] === 2) x += W.lastPair;
  // Débloquer un outil encore verrouillé.
  if (v <= 12 && s.cutCount[v] === 0 && s.equip.some((e) => e.id === v && !e.used)) x += 0.5;
  // Mes propres câbles déjà repérés apportent moins d'information.
  if (!uncut(s, p).some((id) => keyAt(s, id) === v && s.pub.known[id] !== undefined)) x += W.infoOwn;
  return x;
}

const argmax = (list, f) => {
  let b = null, bx = -Infinity;
  for (const c of list) { const x = f(c); if (x > bx) { bx = x; b = c; } }
  return b;
};

/** Repère rapide : le milieu de la plus longue zone inconnue de mon jeu. */
function quickToken(s, p) {
  const h = s.hands[p];
  let best = null, run = [];
  const close = () => { if (!best || run.length > best.length) best = run; run = []; };
  for (const id of h) {
    if (s.tiles[id].cut || s.pub.known[id] !== undefined) close();
    else run.push(id);
  }
  close();
  const ok = best.filter((id) => keyAt(s, id) <= 12);
  return ok.length ? ok[ok.length >> 1] : null;
}

/** Étiquette = ou ≠ la plus parlante. */
function quickTag(s, p, eq) {
  const h = s.hands[p];
  let best = null, bx = -1;
  for (let i = 0; i + 1 < h.length; i++) {
    const a = h[i], b = h[i + 1];
    const la = !s.tiles[a].cut, lb = !s.tiles[b].cut;
    if ((!la && !lb) || (keyAt(s, a) === keyAt(s, b)) !== eq) continue;
    const seenA = !la || s.pub.known[a] !== undefined, seenB = !lb || s.pub.known[b] !== undefined;
    if (seenA && seenB) continue;
    // « = » à côté d'un câble connu révèle son voisin ; « ≠ » vaut surtout là aussi.
    const x = (seenA || seenB ? 2 : 1) + (i > 1 && i < h.length - 3 ? 0.3 : 0);
    if (x > bx) { bx = x; best = { a, b }; }
  }
  return best;
}

/** Câble que je donnerais dans un échange : une valeur que je possède en double (je saurai où est sa jumelle). */
export function swapGive(s, p) {
  const u = uncut(s, p);
  const c = {};
  u.forEach((id) => { c[keyAt(s, id)] = (c[keyAt(s, id)] || 0) + 1; });
  const solo = soloValues(s, p);
  return argmax(u, (id) => {
    const k = keyAt(s, id);
    if (k === R) return -5;
    return (c[k] >= 2 ? 2 : 0) - (solo.includes(k) ? 0.5 : 0) - (s.pub.known[id] !== undefined ? 1 : 0) - (k === Y ? 0.2 : 0);
  });
}

/**
 * Politique rapide : une décision par appel (un outil peut précéder l'action).
 * Sert aussi de joueur simulé dans les simulations du bot complet.
 */
export function quick(s, p, bel = null) {
  // Outils gratuits et toujours utiles dès qu'ils sont prêts.
  if (isReady(s, 6) && s.gauge < GAUGE_MAX) return { type: 'equip', id: 6, p };
  if (isReady(s, 4)) { const slot = quickToken(s, p); if (slot != null) return { type: 'equip', id: 4, p, slot }; }
  for (const id of [12, 1]) if (isReady(s, id)) { const t = quickTag(s, p, id === 12); if (t) return { type: 'equip', id, p, ...t }; }
  const spent = s.probe.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0 && uncut(s, i).length);
  if (isReady(s, 7) && spent.length >= 2) return { type: 'equip', id: 7, p, targets: [...spent.filter((i) => i === p), ...spent.filter((i) => i !== p)].slice(0, 2) };

  bel ||= belief(s, p);
  const own = ownValues(s, p);
  const list = singles(s, p, bel, own);
  const safe = safeMoves(s, p, bel, list);
  if (safe.length) return argmax(safe, (c) => safeScore(s, p, c)).a;

  // Aucun coup certain : un outil peut en créer un.
  const u = uncut(s, p);
  if (isReady(s, 2)) {
    const slot = swapGive(s, p);
    const v = keyAt(s, slot);
    if (v !== R && u.filter((id) => keyAt(s, id) === v).length >= 2) {
      const q = argmax([...Array(s.n).keys()].filter((i) => i !== p && uncut(s, i).length), (i) => uncut(s, i).length);
      if (q !== null) return { type: 'equip', id: 2, p, q, slot, qslot: null };
    }
  }
  let best = argmax(list, (c) => utility(s, c));
  if (isReady(s, 8) && !(best && best.pr > 0.9)) {
    const open = own.filter((v) => v <= 12);
    const v = argmax(open, (x) => Math.max(0, ...list.filter((c) => c.a.values[0] === x).map((c) => c.pr)) + (totalLeft(s, x) - mineOf(s, p, x) === 1 ? 0.2 : 0));
    if (v !== null) return { type: 'equip', id: 8, p, value: v };
  }
  if (isReady(s, 7) && !s.probe[p]) return { type: 'equip', id: 7, p, targets: [p] };
  const alts = [];
  if (isReady(s, 3)) alts.push([multi(s, p, bel, 3, 'triple', own), 0.05]);
  if (isReady(s, 5)) alts.push([multi(s, p, bel, 99, 'super', own), 0.08]);
  if (s.probe[p]) alts.push([multi(s, p, bel, 2, 'probe', own), 0.03]);
  if (isReady(s, 10)) alts.push([dual(s, p, bel, own), 0.05]);
  let bu = best ? utility(s, best) + W.probeGain : -Infinity;
  for (const [c, tax] of alts) if (c && utility(s, c) - tax > bu) { best = c; bu = utility(s, c) - tax; }
  if (!best) return fallback(s, p);
  if (best.pr < 0.75 && isReady(s, 11)) {
    const next = argmax([...Array(s.n).keys()].filter((i) => i !== p && uncut(s, i).length), (i) => likelySafe(s, i) - (i === (p + 1) % s.n ? 0.1 : 0));
    if (next !== null) return { type: 'equip', id: 11, p, next };
  }
  if (best.pr < 0.8 && isReady(s, 9) && !s.shield) return { type: 'equip', id: 9, p };
  return best.a;
}

const totalLeft = (s, v) => (v === Y ? 2 : 4) - s.cutCount[v];
const mineOf = (s, p, v) => uncut(s, p).filter((id) => keyAt(s, id) === v).length;

/** Le joueur i a-t-il sans doute un coup sûr ? (indices publics seulement : jetons visibles chez les autres) */
function likelySafe(s, i) {
  let x = 0;
  for (let q = 0; q < s.n; q++) if (q !== i) for (const id of uncut(s, q)) {
    const k = s.pub.known[id];
    if (k !== undefined && k !== R) x += s.pub.has.some((h) => h.p === i && h.v === k) ? 3 : 0.4;
  }
  return x;
}

/** Une action toujours légale quand rien d'autre n'est proposé. */
function fallback(s, p) {
  for (let q = 0; q < s.n; q++) if (q !== p) for (const id of uncut(s, q)) {
    const v = ownValues(s, p)[0];
    if (v !== undefined) return { type: 'duo', p, q, targets: [id], values: [v] };
  }
  return { type: 'reveal', p };
}

/** Réponse du propriétaire visé (il connaît son jeu : ce choix est légitime). */
export function respond(s, a) {
  if (a.type === 'equip' && a.id === 2 && a.qslot == null) return { ...a, qslot: swapGive(s, a.q) };
  if (a.type !== 'duo' || a.targets.length < 2) return a;
  const { success, options } = ownerOptions(s, a);
  if (options.length < 2) return a;
  // Réussite : couper le câble sans jeton, garder le repère. Échec : marquer le câble le plus utile (le plus central).
  const pick = success
    ? options.find((id) => s.pub.known[id] === undefined) ?? options[0]
    : options.filter((id) => s.pub.known[id] === undefined)[options.filter((id) => s.pub.known[id] === undefined).length >> 1] ?? options[0];
  return { ...a, pick };
}

/** Jeton de départ : quick = milieu du jeu. */
export function quickInfo(s, p) {
  return { type: 'info', p, slot: quickToken(s, p) };
}

export { makeRng, apply, cloneState };

// ------------------------------------------------------------------ réflexion complète

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Remplace les valeurs cachées par celles d'un monde tiré dans la croyance du bot. */
function imagine(s, world) {
  const c = cloneState(s);
  c.fast = true;
  c.tiles.forEach((t, id) => { t.sort = world[id]; });
  return c;
}

/** Joue la partie imaginée jusqu'au bout, chaque joueur ne raisonnant que sur ce qu'il verrait lui-même. */
function rollout(s, first) {
  apply(s, respond(s, first));
  for (let i = 0; !s.over && i < 200; i++) apply(s, respond(s, s.phase === 'info' ? quickInfo(s, s.turn) : quick(s, s.turn)));
  return s.over === 'win' ? 1 + 0.02 * s.gauge : 0;
}

/**
 * Jeton de départ : pour chaque câble bleu possible, on se met à la place des coéquipiers (mondes tirés dans ma
 * croyance) et on mesure ce qu'ils sauraient de mon jeu : incertitude restante, et coups sûrs créés.
 */
export function chooseInfo(s, p, rng, { infoWorlds = 6, type = 'info' } = {}) {
  const byValue = new Map();
  for (const id of uncut(s, p)) {
    const v = keyAt(s, id);
    if (v <= 12 && s.pub.known[id] === undefined) byValue.set(v, [...(byValue.get(v) || []), id]);
  }
  const worlds = belief(s, p).sample(infoWorlds, rng);
  let best = null, bx = -Infinity;
  const mates = [...Array(s.n).keys()].filter((i) => i !== p && uncut(s, i).length);
  for (const [v, ids] of byValue) {
    // Parmi des câbles jumeaux, seuls les bords du groupe diffèrent vraiment.
    for (const slot of new Set([ids[0], ids[ids.length - 1]])) {
      let x = 0;
      worlds.forEach((w, k) => {
        const c = imagine(s, w);
        c.pub.known[slot] = v;
        const j = mates[k % mates.length];
        const b = belief(c, j);
        for (const id of uncut(c, p)) x -= b.entropy(id);
        if (ownValues(c, j).includes(v)) x += W.infoHit ?? 1.5;
      });
      x /= worlds.length;
      if (x > bx) { bx = x; best = slot; }
    }
  }
  return best == null ? null : type === 'info' ? { type: 'info', p, slot: best } : { type: 'equip', id: 4, p, slot: best };
}

const sig = (a) => [a.type, a.id, a.tool, a.dual, a.values, a.value, a.targets, a.slot, a.a, a.next, a.q].join('|');

/** Coups raisonnables à comparer. */
function shortlist(s, p, bel, base, max) {
  const own = ownValues(s, p);
  const list = singles(s, p, bel, own);
  const safe = safeMoves(s, p, bel, list);
  const out = [];
  const seen = new Set();
  const add = (c) => { if (c && !seen.has(sig(c.a))) { seen.add(sig(c.a)); out.push(c); } };
  const find = (a) => {
    if (a.type !== 'duo') return { a, pr: a.type === 'equip' ? null : 1, red: 0 };
    return { a, pr: a.values.length > 1 ? bel.pAnyOf(a.targets, a.values) : bel.pAny(a.targets, a.values[0]), red: a.targets.length === 1 ? bel.p(a.targets[0], R) : 0 };
  };
  add(find(base));
  safe.sort((x, y) => safeScore(s, p, y) - safeScore(s, p, x));
  // Un même (coéquipier, valeur) ne compte qu'une fois : les variantes se valent presque.
  const groups = new Set();
  for (const c of safe) {
    const g = c.a.type === 'duo' ? `${c.a.q}/${c.a.values[0]}/${s.pub.known[c.a.targets[0]] !== undefined}` : sig(c.a);
    if (groups.has(g)) continue;
    groups.add(g);
    if (out.length < max) add(c);
  }
  if (!safe.length) {
    list.sort((x, y) => utility(s, y) - utility(s, x));
    list.slice(0, 4).forEach(add);
    if (s.probe[p]) add(multi(s, p, bel, 2, 'probe', own));
    if (isReady(s, 3)) add(multi(s, p, bel, 3, 'triple', own));
    if (isReady(s, 5)) add(multi(s, p, bel, 99, 'super', own));
    if (isReady(s, 10)) add(dual(s, p, bel, own));
  }
  // Outils jouables maintenant.
  if (isReady(s, 11)) for (let i = 0; i < s.n; i++) if (!safe.length && i !== p && uncut(s, i).length) add({ a: { type: 'equip', id: 11, p, next: i }, pr: null, red: 0 });
  if (isReady(s, 8) && !safe.length) own.filter((v) => v <= 12).slice(0, 4).forEach((v) => add({ a: { type: 'equip', id: 8, p, value: v }, pr: null, red: 0 }));
  if (isReady(s, 9) && !s.shield && !safe.length) add({ a: { type: 'equip', id: 9, p }, pr: null, red: 0 });
  return out.slice(0, max + 4);
}

/**
 * Décision complète. Renvoie { a, options:[{a, pr, red, win, n}], bel }.
 * On compare les coups de la liste courte dans les MÊMES mondes imaginés, en écartant la moins bonne moitié
 * à chaque étape, tant qu'il reste du temps.
 */
export function decide(s, p, { rng = makeRng((s.seed * 31 + s.turnNo * 977) >>> 0), budget = 1200, worlds = 64, max = 8, margin = 1, infoWorlds = 12 } = {}) {
  const t0 = clock();
  if (s.phase === 'info') return { a: chooseInfo(s, p, rng, { infoWorlds }), options: [], bel: null };
  const bel = belief(s, p);
  let base = quick(s, p, bel);
  if (base.type === 'equip' && base.id === 4) base = chooseInfo(s, p, rng, { type: 'equip', infoWorlds }) || base;
  let list = shortlist(s, p, bel, base, max).map((c) => ({ ...c, win: 0, n: 0, r: [] }));
  // Ces outils n'ont aucun coût : inutile de réfléchir.
  if (base.type === 'equip' && [1, 4, 6, 7, 12].includes(base.id)) return { a: base, options: list, bel };
  if (list.length === 1) return { a: base, options: list, bel };
  const W_ = bel.sample(worlds, rng);
  let alive = list, i = 0;
  let next = Math.max(4, worlds >> 3);
  while (i < W_.length && clock() - t0 < budget) {
    for (const c of alive) { const x = rollout(imagine(s, W_[i]), c.a); c.r.push(x); c.win += x; c.n++; }
    i++;
    if (i === next && alive.length > 2) {
      const keep = alive.slice().sort((x, y) => y.win - x.win).slice(0, Math.max(2, Math.ceil(alive.length / 2)));
      if (!keep.includes(list[0])) keep.push(list[0]);
      alive = keep;
      next *= 2;
    }
  }
  // On ne s'écarte du coup de base que si l'écart dépasse le bruit de la simulation (différences appariées).
  let best = list[0];
  let bx = 0;
  for (const c of alive) {
    if (c === list[0] || c.n < 4) continue;
    let m = 0, v = 0;
    for (let k = 0; k < c.n; k++) m += c.r[k] - list[0].r[k];
    m /= c.n;
    for (let k = 0; k < c.n; k++) v += (c.r[k] - list[0].r[k] - m) ** 2;
    const se = Math.sqrt(v / (c.n * (c.n - 1)) + 1e-12);
    const z = m - margin * se;
    if (z > bx) { bx = z; best = c; }
  }
  return { a: best.a, options: list.map(({ r, ...c }) => ({ ...c, win: c.n ? r.filter((x) => x > 0).length / c.n : null })), bel, worlds: i };
}
