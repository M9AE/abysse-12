// Déduction exacte.
//
// Un observateur connaît son propre jeu et tout ce qui est public. Toutes les distributions compatibles
// sont a priori équiprobables : on calcule donc, SANS approximation, la probabilité de chaque valeur à chaque
// emplacement, en comptant les distributions compatibles par programmation dynamique.
//
// Un support est trié : les câbles d'une même valeur y forment un bloc contigu. On traite les valeurs dans
// l'ordre croissant ; l'état est « combien d'emplacements sont déjà remplis sur chaque support ». Le poids d'une
// répartition (n1, n2, ...) des 4 exemplaires d'une valeur est 1/(n1! n2! ...) (nombre de tirages équivalents).

import { Y, R, keyOf } from './rules.js';

const FACT = [1, 1, 2, 6, 24, 120];
const INV = FACT.map((x) => 1 / x);
const EPS = 1e-9;

/** Construit la liste des cas (« branches ») à sommer et tout le contexte de calcul. */
function prepare(s, viewer, opt) {
  const pub = s.pub;
  const items = [];
  for (let v = 1; v <= 12; v++) items.push({ sort: v * 10, key: v });
  pub.yellows.forEach((x) => items.push({ sort: x, key: Y }));
  items.push({ sort: pub.red, key: R });
  items.sort((a, b) => a.sort - b.sort);
  const K = items.length;
  const idxOf = {};
  items.forEach((it, i) => { idxOf[it.sort] = i; });
  const maskOfKey = Array(15).fill(0);
  items.forEach((it, i) => { maskOfKey[it.key] |= 1 << i; });
  const FULL = (1 << K) - 1;

  const N = s.tiles.length;
  const exact = new Int8Array(N).fill(-1);
  const dom = new Int32Array(N).fill(FULL);
  const seesOwn = viewer >= 0 ? new Set([...pub.deal[viewer], ...s.hands[viewer]]) : new Set();
  for (let id = 0; id < N; id++) {
    const t = s.tiles[id];
    if (t.cut || seesOwn.has(id)) { exact[id] = idxOf[t.sort]; continue; }
    const k = pub.known[id];
    if (k !== undefined) {
      if (k === Y) dom[id] &= maskOfKey[Y];
      else exact[id] = idxOf[k === R ? pub.red : k * 10];
    }
    const ex = pub.not[id];
    if (ex) for (let v = 1; v <= R; v++) if (ex & (1 << v)) dom[id] &= ~maskOfKey[v];
  }
  // Hypothèses supplémentaires (utilisées pour les requêtes « aucun de ces câbles ne vaut v »).
  if (opt.exclude) for (const [id, m] of opt.exclude) dom[id] &= ~m.reduce((x, v) => x | maskOfKey[v], 0);

  const yIdx = items.map((it, i) => (it.key === Y ? i : -1)).filter((i) => i >= 0);
  const ctx = { s, pub, items, K, idxOf, maskOfKey, FULL, yIdx, viewer };

  // --- énumération des cas ---
  let branches = [{ w: 1, exact, dom, absent: -1, strictNe: true }];
  // 1. quel jaune a été écarté ?
  branches = branches.flatMap((b) => yIdx
    .filter((y) => !exact.includes(y))
    .map((y) => ({ ...b, absent: y })));
  // 2. câbles échangés dont l'observateur ignore la valeur
  // (dans les futurs imaginés, s.fast : on les traite comme des câbles ordinaires de leur nouveau support,
  // ce qui ignore un détail d'ordre mais évite d'énumérer toutes les paires possibles)
  if (pub.swap && !s.fast) {
    for (const id of [pub.swap.ta, pub.swap.tb]) {
      branches = branches.flatMap((b) => {
        if (b.exact[id] >= 0) return [b];
        const out = [];
        for (let i = 0; i < K; i++) {
          if (i === b.absent || !(b.dom[id] & (1 << i))) continue;
          const e = b.exact.slice();
          e[id] = i;
          out.push({ ...b, exact: e });
        }
        return out;
      });
    }
  }
  // 3. relations = / ≠ et preuves de possession
  const out = [];
  for (const b0 of branches) {
    const d = b0.dom.slice();
    const e = b0.exact;
    let dead = false;
    let list = [{ ...b0, dom: d, pairs: [], needs: [] }];
    for (const r of pub.rel) {
      const ka = e[r.a] >= 0 ? items[e[r.a]].key : d[r.a] === (d[r.a] & maskOfKey[Y]) ? Y : 0;
      const kb = e[r.b] >= 0 ? items[e[r.b]].key : d[r.b] === (d[r.b] & maskOfKey[Y]) ? Y : 0;
      if (ka && kb) { if ((ka === kb) !== r.eq) dead = true; continue; }
      if (ka || kb) {
        const other = ka ? r.b : r.a;
        const m = maskOfKey[ka || kb];
        list = list.map((b) => { const dd = b.dom.slice(); dd[other] &= r.eq ? m : ~m; return { ...b, dom: dd }; });
        continue;
      }
      // Les deux inconnus : contrainte sur le bloc, plus le cas particulier « deux jaunes voisins ».
      const base = list.map((b) => ({ ...b, pairs: [...b.pairs, r] }));
      const free = yIdx.filter((y) => y !== b0.absent && !e.includes(y));
      const extra = free.length === 2 && (d[r.a] & (1 << free[0])) && (d[r.b] & (1 << free[1]))
        ? list.map((b) => { const ee = b.exact.slice(); ee[r.a] = free[0]; ee[r.b] = free[1]; return { ...b, exact: ee, w: b.w * (r.eq ? 1 : -1) }; })
        : [];
      list = [...base, ...extra];
    }
    if (dead) continue;
    for (const h of pub.has) {
      if (h.p === viewer) continue;
      if (s.fast && pub.swap && h.ids.some((id) => s.tiles[id].owner !== h.p && e[id] < 0)) continue;
      if (h.v !== Y) {
        // Bleu : satisfait si un emplacement connu convient, sinon contrainte sur le support.
        if (h.ids.some((id) => e[id] >= 0 && items[e[id]].key === h.v)) continue;
        list.forEach((b) => { b.needs = [...b.needs, h]; });
      } else {
        list = list.flatMap((b) => {
          if (h.ids.some((id) => (b.exact[id] >= 0 ? items[b.exact[id]].key === Y : (b.dom[id] & ~maskOfKey[Y]) === 0))) return [b];
          const dd = b.dom.slice();
          h.ids.forEach((id) => { dd[id] &= ~maskOfKey[Y]; });
          return [b, { ...b, dom: dd, w: -b.w }];
        });
      }
    }
    out.push(...list);
  }
  ctx.branches = out;
  return ctx;
}

/** Prépare une branche : chaînes d'emplacements inconnus, domaines, exemplaires restants. null si impossible. */
function setup(ctx, b) {
  const { s, pub, items, K, viewer, FULL } = ctx;
  const copies = items.map((it, i) => (it.key <= 12 ? 4 : i === b.absent ? 0 : 1));
  const known = Array.from({ length: s.n }, () => new Int8Array(K));
  const N = s.tiles.length;
  for (let id = 0; id < N; id++) {
    const e = b.exact[id];
    if (e < 0) continue;
    if (!(b.dom[id] & (1 << e)) && !s.tiles[id].cut && !(viewer >= 0 && s.tiles[id].owner === viewer)) return null;
    copies[e]--;
    known[pub.owner0[id]][e]++;
  }
  if (copies.some((c) => c < 0)) return null;

  const dom = b.dom.slice();
  const chains = [];
  const orders = [];
  s.hands.forEach((h, p) => orders.push([h, p]));
  if (pub.swap && !s.fast) orders.push([pub.swap.oldA, -1], [pub.swap.oldB, -1]);
  for (const [h] of orders) {
    // Tri croissant : entre deux valeurs connues, rien d'autre n'est possible.
    let lo = 0;
    for (const id of h) { if (b.exact[id] >= 0) { if (b.exact[id] < lo) return null; lo = b.exact[id]; } else dom[id] &= FULL & ~((1 << lo) - 1); }
    let hi = K - 1;
    for (let i = h.length - 1; i >= 0; i--) { const id = h[i]; if (b.exact[id] >= 0) hi = b.exact[id]; else dom[id] &= (1 << (hi + 1)) - 1; }
  }
  for (let p = 0; p < s.n; p++) {
    const ids = s.hands[p].filter((id) => b.exact[id] < 0);
    if (!ids.length) continue;
    if (ids.some((id) => dom[id] === 0)) return null;
    chains.push({ p, ids, dom: ids.map((id) => dom[id]), known: known[p], pairs: [], need: new Uint8Array(K) });
  }
  const at = {};
  chains.forEach((c, ci) => c.ids.forEach((id, i) => { at[id] = [ci, i]; }));
  for (const r of b.pairs) {
    const A = at[r.a], B = at[r.b];
    if (A && B && A[0] === B[0]) chains[A[0]].pairs.push([A[1], B[1], r.eq]);
  }
  for (const h of b.needs) {
    const c = chains.find((x) => x.p === h.p && x.ids.some((id) => h.ids.includes(id)));
    if (!c) return null;
    c.need[ctx.idxOf[h.v * 10]] = 1;
  }
  const total = copies.reduce((x, y) => x + y, 0);
  if (total !== chains.reduce((x, c) => x + c.ids.length, 0)) return null;
  const strides = [];
  let size = 1;
  for (const c of chains) { strides.push(size); size *= c.ids.length + 1; }
  return { chains, copies, strides, size, total };
}

let bufA = new Float64Array(1);

/** Programmation dynamique avant/arrière pour une branche. Remplit marg/runs et renvoie le poids total. */
function run(ctx, st, sink, wantBack) {
  const { K } = ctx;
  const { chains, copies, strides, size } = st;
  const m = chains.length;
  if (m === 0) return { Z: 1, stages: [] };
  if (bufA.length < size) bufA = new Float64Array(size);
  const dense = bufA;
  let list = [0];
  let val = [1];
  let sum = [0];
  const stages = [];
  let T = 0;
  for (let k = 0; k < K; k++) {
    const c = copies[k];
    for (let j = 0; j < m; j++) {
      const ch = chains[j];
      const len = ch.ids.length;
      const stride = strides[j];
      const kn = ch.known[k];
      const need = ch.need[k];
      // Longueur maximale d'un bloc de la valeur k commençant en p, et longueurs interdites (= / ≠).
      const bit = 1 << k;
      const maxRun = new Uint8Array(len + 1);
      for (let p = len - 1; p >= 0; p--) maxRun[p] = ch.dom[p] & bit ? Math.min(4, maxRun[p + 1] + 1) : 0;
      let ok = null;
      if (ch.pairs.length) {
        ok = [];
        for (let p = 0; p <= len; p++) {
          ok.push([0, 1, 2, 3, 4].map((h) => ch.pairs.every(([a, b, eq]) => {
            const ia = a >= p && a < p + h, ib = b >= p && b < p + h;
            return eq ? ia === ib : !(ia && ib);
          })));
        }
      }
      const stage = { k, j, list, val, sum, T, c, stride, len, kn, need, maxRun, ok, last: j === m - 1 };
      stages.push(stage);
      if (c === 0 && !need) continue; // rien à placer : l'état ne change pas
      const nl = [], ns = [];
      for (let i = 0; i < list.length; i++) {
        const x = list[i], f = val[i], placed = sum[i] - T, p = Math.floor(x / stride) % (len + 1);
        const mx = Math.min(maxRun[p], c - placed);
        for (let h = stage.last ? c - placed : 0; h <= mx; h++) {
          if (h < need || (ok && !ok[p][h])) continue;
          const y = x + h * stride;
          if (dense[y] === 0) { nl.push(y); ns.push(sum[i] + h); }
          dense[y] += f * INV[kn + h];
        }
      }
      const nv = new Array(nl.length);
      for (let i = 0; i < nl.length; i++) { nv[i] = dense[nl[i]]; dense[nl[i]] = 0; }
      list = nl; val = nv; sum = ns;
      if (!list.length) return { Z: 0 };
    }
    T += c;
  }
  let Z = 0;
  for (let i = 0; i < list.length; i++) if (list[i] === size - 1) Z = val[i];
  // Facteur constant omis par les valeurs sans exemplaire à placer : identique dans toute la branche, mais
  // pas entre branches ; on le rétablit ici.
  let w = 1;
  for (let k = 0; k < K; k++) {
    for (let p = 0; p < ctx.s.n; p++) {
      const chained = chains.some((ch) => ch.p === p);
      if (!chained || (copies[k] === 0)) w *= INV[st.knownAll[p][k]];
    }
  }
  if (Z === 0) return { Z: 0 };
  if (!sink && !wantBack) return { Z: Z * w };

  // Passe arrière
  let bl = [size - 1], bv = [1];
  const backs = [];
  for (let q = stages.length - 1; q >= 0; q--) {
    const S = stages[q];
    if (wantBack) backs[q] = [bl, bv];
    if (S.c === 0 && !S.need) continue;
    for (let i = 0; i < bl.length; i++) dense[bl[i]] = bv[i];
    const nl = [], nv = [];
    const { list: L, val: V, sum: SU, stride, len, maxRun, ok, c, kn, need } = S;
    const acc = sink ? sink(S.j, S.k) : null;
    for (let i = 0; i < L.length; i++) {
      const x = L[i], placed = SU[i] - S.T, p = Math.floor(x / stride) % (len + 1);
      const mx = Math.min(maxRun[p], c - placed);
      let tot = 0;
      for (let h = S.last ? c - placed : 0; h <= mx; h++) {
        if (h < need || (ok && !ok[p][h])) continue;
        const g = dense[x + h * stride];
        if (g === 0) continue;
        const t = g * INV[kn + h];
        tot += t;
        if (acc && h) acc[p * 5 + h] += V[i] * t * w;
      }
      if (tot > 0) { nl.push(x); nv.push(tot); }
    }
    for (let i = 0; i < bl.length; i++) dense[bl[i]] = 0;
    bl = nl; bv = nv;
  }
  return { Z: Z * w, stages, backs };
}

function withKnown(ctx, b, st) {
  const { s, pub, K } = ctx;
  st.knownAll = Array.from({ length: s.n }, () => new Int8Array(K));
  for (let id = 0; id < s.tiles.length; id++) if (b.exact[id] >= 0) st.knownAll[pub.owner0[id]][b.exact[id]]++;
  return st;
}

/** Poids total des distributions compatibles (sert aux requêtes conditionnelles). */
function weight(s, viewer, exclude) {
  const ctx = prepare(s, viewer, { exclude });
  let Z = 0;
  for (const b of ctx.branches) {
    const st = setup(ctx, b);
    if (!st) continue;
    Z += b.w * run(ctx, withKnown(ctx, b, st), null, false).Z;
  }
  return Z;
}

/**
 * Croyance exacte de `viewer`.
 * - p(id, v)            probabilité que l'emplacement vaille v (13 = jaune, 14 = rouge)
 * - pAny(ids, v)        probabilité qu'au moins un des emplacements (d'un même support) vaille v
 * - pAnyOf(ids, [v,w])  idem pour plusieurs valeurs
 * - sample(k, rng)      k distributions complètes tirées exactement selon cette croyance
 */
export function belief(s, viewer) {
  const ctx = prepare(s, viewer, {});
  const { items, K } = ctx;
  const N = s.tiles.length;
  const marg = new Float64Array(N * 15);
  const runs = {}; // `${id du premier câble inconnu du bloc}` : blocs par support
  let Z = 0;
  const live = [];
  for (const b of ctx.branches) {
    const st = setup(ctx, b);
    if (!st) continue;
    withKnown(ctx, b, st);
    const accs = [];
    const sink = (j, k) => { const a = new Float64Array((st.chains[j].ids.length + 1) * 5); accs.push([j, k, a]); return a; };
    const r = run(ctx, st, sink, false);
    if (r.Z <= 0) continue;
    Z += b.w * r.Z;
    live.push({ b, st, Z: r.Z });
    for (const [j, k, a] of accs) {
      const ids = st.chains[j].ids;
      const key = items[k].key;
      for (let p = 0; p < ids.length; p++) for (let h = 1; h <= 4; h++) {
        const x = a[p * 5 + h] * b.w;
        if (x === 0) continue;
        for (let q = p; q < p + h; q++) marg[ids[q] * 15 + key] += x;
        const rk = st.chains[j].p * 15 + key;
        (runs[rk] ||= []).push([ids.slice(p, p + h), x]);
      }
    }
    for (let id = 0; id < N; id++) if (b.exact[id] >= 0) {
      marg[id * 15 + items[b.exact[id]].key] += b.w * r.Z;
      const own = s.tiles[id].owner;
      // Câble de valeur variable selon la branche (échange, paire jaune) : compte aussi comme bloc.
      if (!s.tiles[id].cut && own !== viewer) (runs[own * 15 + items[b.exact[id]].key] ||= []).push([[id], b.w * r.Z, true]);
    }
  }
  const iz = 1 / Z;
  for (let i = 0; i < marg.length; i++) {
    let x = marg[i] * iz;
    if (x < EPS) x = 0;
    else if (x > 1 - EPS) x = 1;
    marg[i] = x;
  }
  const simple = (!s.pub.swap || s.fast) && ctx.branches.every((b) => b.w > 0);
  const clean = (x) => (x < EPS ? 0 : x > 1 - EPS ? 1 : x);
  const bel = {
    viewer,
    Z,
    p: (id, v) => marg[id * 15 + v],
    marg,
    pAny(ids, v) {
      if (ids.length === 1) return marg[ids[0] * 15 + v];
      if (ids.some((id) => marg[id * 15 + v] === 1)) return 1;
      if (simple && v <= 12) {
        // Une valeur bleue forme un bloc unique : pas de double comptage.
        let t = 0;
        for (const [r, x, fixed] of runs[s.tiles[ids[0]].owner * 15 + v] || []) if (!fixed && r.some((id) => ids.includes(id))) t += x;
        return clean(t * iz);
      }
      return bel.pAnyOf(ids, [v]);
    },
    pAnyOf(ids, vs) {
      if (ids.length === 1) return clean(vs.reduce((t, v) => t + marg[ids[0] * 15 + v], 0));
      return clean(1 - weight(s, viewer, ids.map((id) => [id, vs])) * iz);
    },
    /** Clés possibles à cet emplacement. */
    options: (id) => { const o = []; for (let v = 1; v <= R; v++) if (marg[id * 15 + v] > 0) o.push(v); return o; },
    entropy(id) { let h = 0; for (let v = 1; v <= R; v++) { const x = marg[id * 15 + v]; if (x > 0) h -= x * Math.log(x); } return h; },
    sample: (k, rng) => sampleWorlds(ctx, live, k, rng),
  };
  return bel;
}

/** Tire k mondes (tableaux de « sort » par emplacement). */
function sampleWorlds(ctx, live, k, rng) {
  const { s, items } = ctx;
  const pos = live.filter((l) => l.b.w > 0);
  const tot = pos.reduce((t, l) => t + l.Z, 0);
  const worlds = [];
  let guard = 0;
  while (worlds.length < k && guard++ < 40) {
    const want = pos.map(() => 0);
    for (let i = worlds.length; i < k; i++) {
      let u = rng() * tot, j = 0;
      while (j < pos.length - 1 && (u -= pos[j].Z) > 0) j++;
      want[j]++;
    }
    pos.forEach((l, li) => {
      if (!want[li]) return;
      const { st, b } = l;
      const cur = Array.from({ length: want[li] }, () => ({ x: 0, sum: 0, w: Array.from(b.exact, (e) => (e >= 0 ? items[e].sort : 0)) }));
      if (st.chains.length) {
        const r = run(ctx, st, null, true);
        const dense = bufA;
        r.stages.forEach((S, q) => {
          if (S.c === 0 && !S.need) return;
          const [bl, bv] = r.backs[q];
          for (let i = 0; i < bl.length; i++) dense[bl[i]] = bv[i];
          for (const c of cur) {
            const p = Math.floor(c.x / S.stride) % (S.len + 1), placed = c.sum - S.T;
            const mx = Math.min(S.maxRun[p], S.c - placed);
            const opt = [];
            let t = 0;
            for (let h = S.last ? S.c - placed : 0; h <= mx; h++) {
              if (h < S.need || (S.ok && !S.ok[p][h])) continue;
              const g = dense[c.x + h * S.stride] * INV[S.kn + h];
              if (g > 0) { opt.push([h, g]); t += g; }
            }
            let u = rng() * t, o = 0;
            while (o < opt.length - 1 && (u -= opt[o][1]) > 0) o++;
            const h = opt[o][0];
            for (let i = 0; i < h; i++) c.w[st.chains[S.j].ids[p + i]] = items[S.k].sort;
            c.x += h * S.stride;
            c.sum += h;
          }
          for (let i = 0; i < bl.length; i++) dense[bl[i]] = 0;
        });
      }
      cur.forEach((c) => { if (worlds.length < k && consistent(ctx, c.w)) worlds.push(c.w); });
    });
  }
  return worlds;
}

/** Contraintes traitées par soustraction dans le calcul exact : on les vérifie par rejet ici. */
function consistent(ctx, w) {
  const { pub, viewer } = ctx;
  for (const r of pub.rel) if ((keyOf(w[r.a]) === keyOf(w[r.b])) !== r.eq) return false;
  for (const h of pub.has) if (h.p !== viewer && !h.ids.some((id) => keyOf(w[id]) === h.v)) return false;
  return true;
}
