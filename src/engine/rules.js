// Moteur de règles — aucune dépendance au DOM, utilisable dans Node, le navigateur et un Web Worker.
//
// Clés de valeur : 1..12 = câbles bleus, Y = jaune, R = rouge.
// « sort » = valeur × 10 (bleu), × 10 + 1 (jaune), × 10 + 5 (rouge) : l'ordre de rangement sur le support.

export const Y = 13;
export const R = 14;
export const GAUGE_MAX = 5;

export const keyOf = (sort) => (sort % 10 === 0 ? sort / 10 : sort % 10 === 1 ? Y : R);

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Outils partagés. when : 'any' à tout moment, 'turn' à son tour, 'start' au début de son tour. */
export const EQUIP = {
  1: { when: 'any' },
  2: { when: 'any' },
  3: { when: 'turn', duo: true },
  4: { when: 'any' },
  5: { when: 'turn', duo: true },
  6: { when: 'any' },
  7: { when: 'any' },
  8: { when: 'any' },
  9: { when: 'start' },
  10: { when: 'turn', duo: true },
  11: { when: 'turn' },
  12: { when: 'any' },
};

export function createGame({ players = 4, seed = 1, captain = 0, equipIds = null } = {}) {
  const rng = makeRng(seed);
  const blues = [];
  for (let v = 1; v <= 12; v++) for (let c = 0; c < 4; c++) blues.push(v * 10);
  const eleven = () => shuffle(Array.from({ length: 11 }, (_, i) => i + 1), rng);
  const red = eleven()[0] * 10 + 5;
  const y3 = eleven().slice(0, 3).map((v) => v * 10 + 1);
  const y2 = y3.slice(0, 2); // le 3e est écarté sans être révélé
  const deck = shuffle([...blues, red, ...y2], rng);

  const piles = Array.from({ length: players }, () => []);
  deck.forEach((s, i) => piles[(captain + i) % players].push(s));

  const tiles = []; // index = identifiant public de l'emplacement (ne révèle pas la valeur)
  const hands = piles.map((pile, p) =>
    pile.sort((a, b) => a - b).map((sort) => {
      const id = tiles.length;
      tiles.push({ sort, owner: p, cut: false });
      return id;
    }),
  );

  const ids = equipIds || shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], rng).slice(0, players);
  return {
    n: players,
    seed,
    captain,
    phase: 'info',
    turn: captain,
    turnNo: 0,
    infoLeft: players,
    gauge: players, // erreurs avant la brèche : la partie est perdue quand elle atteint 0
    shield: false,
    probe: Array(players).fill(true),
    equip: ids.slice().sort((a, b) => a - b).map((id) => ({ id, used: false })),
    cutCount: Array(15).fill(0),
    tiles,
    hands,
    over: null,
    reason: null,
    // --- tout ce qui est public ---
    pub: {
      yellows: y3.slice().sort((a, b) => a - b),
      red,
      deal: hands.map((h) => h.slice()), // mains (emplacements) à la distribution
      owner0: tiles.map((t) => t.owner),
      known: {}, // id -> clé (jeton d'info)
      not: {}, // id -> bitmask des clés exclues
      has: [], // {p, v, ids} : au moins un de ces emplacements vaut v
      rel: [], // {eq, a, b}
      swap: null, // {a, b, ta, tb, oldA, oldB}
    },
  };
}

export function cloneState(s) {
  return {
    ...s,
    probe: s.probe.slice(),
    equip: s.equip.map((e) => ({ ...e })),
    cutCount: s.cutCount.slice(),
    tiles: s.tiles.map((t) => ({ ...t })),
    hands: s.hands.map((h) => h.slice()),
    pub: {
      ...s.pub,
      known: { ...s.pub.known },
      not: { ...s.pub.not },
      has: s.pub.has.slice(),
      rel: s.pub.rel.slice(),
    },
  };
}

// ---------- lectures ----------
export const keyAt = (s, id) => keyOf(s.tiles[id].sort);
export const uncut = (s, p) => s.hands[p].filter((id) => !s.tiles[id].cut);
export const totalOf = (v) => (v === Y ? 2 : v === R ? 1 : 4);
export const equipState = (s, id) => {
  const e = s.equip.find((x) => x.id === id);
  if (!e) return 'absent';
  if (e.used) return 'used';
  return s.cutCount[id] >= 2 ? 'ready' : 'locked';
};
export const isReady = (s, id) => equipState(s, id) === 'ready';

/** Valeurs que p peut couper seul : il détient tous les câbles restants de cette valeur. */
export function soloValues(s, p) {
  const c = Array(15).fill(0);
  for (const id of uncut(s, p)) c[keyAt(s, id)]++;
  const out = [];
  for (let v = 1; v <= Y; v++) if (c[v] > 0 && c[v] === totalOf(v) - s.cutCount[v]) out.push(v);
  return out;
}
export const canReveal = (s, p) => {
  const u = uncut(s, p);
  return u.length > 0 && u.every((id) => keyAt(s, id) === R);
};
export const ownValues = (s, p) => [...new Set(uncut(s, p).map((id) => keyAt(s, id)))].filter((v) => v !== R).sort((a, b) => a - b);

function nextPlayer(s, from) {
  for (let i = 1; i <= s.n; i++) {
    const q = (from + i) % s.n;
    if (uncut(s, q).length) return q;
  }
  return -1;
}

// ---------- écriture ----------
function cut(s, id) {
  s.tiles[id].cut = true;
  s.cutCount[keyAt(s, id)]++;
}
const exclude = (s, id, v) => { s.pub.not[id] = (s.pub.not[id] || 0) | (1 << v); };
function announce(s, p, v) {
  s.pub.has.push({ p, v, ids: uncut(s, p) });
}
function endTurn(s, ev, forced = null) {
  s.shield = false;
  if (s.over) return;
  if (s.hands.every((_, p) => uncut(s, p).length === 0)) {
    s.over = 'win';
    s.phase = 'over';
    ev.push({ t: 'win' });
    return;
  }
  s.turn = forced ?? nextPlayer(s, s.turn);
  s.turnNo++;
}
function lose(s, ev, reason) {
  s.over = 'lose';
  s.reason = reason;
  s.phase = 'over';
  ev.push({ t: 'lose', reason });
}

/** Câbles visés parmi lesquels le propriétaire peut choisir (à couper, ou à marquer en cas d'échec). */
export function ownerOptions(s, a) {
  const hit = a.targets.filter((id) => a.values.includes(keyAt(s, id)));
  if (hit.length) return { success: true, options: hit };
  return { success: false, options: a.targets.filter((id) => keyAt(s, id) !== R) };
}

/** Vérifie qu'une action est légale. Renvoie null si oui, sinon la raison. */
export function illegal(s, a) {
  if (s.over) return 'La partie est finie.';
  const mine = (id) => s.hands[a.p].includes(id);
  const live = (id) => s.tiles[id] && !s.tiles[id].cut;
  if (a.type === 'info') {
    if (s.phase !== 'info' || s.turn !== a.p) return 'Ce n’est pas le moment.';
    if (!mine(a.slot) || keyAt(s, a.slot) > 12) return 'Choisis un de tes câbles bleus.';
    return null;
  }
  if (s.phase !== 'play') return 'La mise en place n’est pas terminée.';
  if (a.type === 'equip') {
    const e = EQUIP[a.id];
    if (!e || e.duo) return 'Outil invalide.';
    if (!isReady(s, a.id)) return 'Outil verrouillé ou déjà utilisé.';
    if (e.when !== 'any' && s.turn !== a.p) return 'À utiliser pendant ton tour.';
    if (a.id === 1 || a.id === 12) {
      const h = s.hands[a.p];
      const i = h.indexOf(a.a);
      if (i < 0 || h[i + 1] !== a.b) return 'Choisis deux de tes câbles voisins.';
      if (!live(a.a) && !live(a.b)) return 'Au moins un des deux doit être branché.';
      const same = keyAt(s, a.a) === keyAt(s, a.b);
      if (a.id === 12 && !same) return 'Ces deux câbles sont différents.';
      if (a.id === 1 && same) return 'Ces deux câbles sont identiques.';
    }
    if (a.id === 2) {
      if (!mine(a.slot) || !live(a.slot)) return 'Choisis un de tes câbles branchés.';
      if (a.q === a.p || !s.hands[a.q]?.includes(a.qslot) || !live(a.qslot)) return 'Échange impossible.';
    }
    if (a.id === 4 && (!mine(a.slot) || !live(a.slot) || keyAt(s, a.slot) > 12)) return 'Choisis un de tes câbles bleus branchés.';
    if (a.id === 6 && s.gauge >= GAUGE_MAX) return 'La pression est déjà au minimum.';
    if (a.id === 7 && (!a.targets?.length || a.targets.length > 2 || a.targets.some((p) => s.probe[p]))) return 'Choisis une ou deux sondes déjà utilisées.';
    if (a.id === 8 && !(a.value >= 1 && a.value <= 12)) return 'Choisis une valeur de 1 à 12.';
    if (a.id === 9 && s.shield) return 'Déjà actif.';
    if (a.id === 11 && (a.next === a.p || !s.hands[a.next] || !uncut(s, a.next).length)) return 'Choisis un coéquipier encore en jeu.';
    return null;
  }
  if (s.turn !== a.p) return 'Ce n’est pas ton tour.';
  if (a.type === 'solo') return soloValues(s, a.p).includes(a.value) ? null : 'Il te faut tous les câbles restants de cette valeur.';
  if (a.type === 'reveal') return canReveal(s, a.p) ? null : 'Il doit ne te rester que du rouge.';
  if (a.type === 'duo') {
    if (a.q === a.p) return 'Vise un coéquipier.';
    if (!a.targets.length || a.targets.some((id) => !s.hands[a.q].includes(id) || !live(id))) return 'Vise un câble encore branché.';
    if (new Set(a.targets).size !== a.targets.length) return 'Vise des câbles distincts.';
    const own = ownValues(s, a.p);
    if (a.values.some((v) => !own.includes(v))) return 'Tu dois posséder la valeur annoncée.';
    if (a.values.length > 1 && !(a.dual && a.values.length === 2 && a.values[0] !== a.values[1] && isReady(s, 10))) return 'Une seule valeur, sauf avec la Double fréquence.';
    const multi = a.targets.length;
    if (!a.tool && multi !== 1) return 'Un seul câble à la fois.';
    if (a.tool === 'probe' && (!s.probe[a.p] || multi !== 2)) return 'La sonde vise deux câbles.';
    // Moins de câbles branchés que de têtes : on vise tout ce qui reste.
    if (a.tool === 'triple' && (!isReady(s, 3) || multi !== Math.min(3, uncut(s, a.q).length))) return 'Cette sonde vise trois câbles.';
    if (a.tool === 'super' && (!isReady(s, 5) || multi !== uncut(s, a.q).length)) return 'Le balayage vise tout le support.';
    if ((a.tool === 'triple' || a.tool === 'super') && a.values.includes(Y)) return 'Cet outil ne cherche pas les câbles jaunes.';
    return null;
  }
  return 'Action inconnue.';
}

/** Quel câble l'actif retire de son propre jeu : de préférence un câble sans jeton, qui reste alors un repère. */
export function ownCut(s, p, v, wanted) {
  const c = uncut(s, p).filter((id) => keyAt(s, id) === v);
  if (wanted != null && c.includes(wanted)) return wanted;
  return c.find((id) => s.pub.known[id] === undefined) ?? c[0];
}

/**
 * Applique une action (déjà légale) et renvoie la liste des évènements publics.
 * a.pick : choix du propriétaire visé (voir ownerOptions) ; par défaut le premier.
 */
export function apply(s, a) {
  const ev = [];
  if (a.type === 'info') {
    s.pub.known[a.slot] = keyAt(s, a.slot);
    ev.push({ t: 'info', p: a.p, id: a.slot, v: keyAt(s, a.slot) });
    s.infoLeft--;
    s.turn = (s.turn + 1) % s.n;
    if (s.infoLeft === 0) { s.phase = 'play'; s.turn = s.captain; s.turnNo = 1; }
    return ev;
  }

  if (a.type === 'solo') {
    const ids = uncut(s, a.p).filter((id) => keyAt(s, id) === a.value);
    ids.forEach((id) => cut(s, id));
    ev.push({ t: 'solo', p: a.p, v: a.value, ids });
    endTurn(s, ev);
    return ev;
  }

  if (a.type === 'reveal') {
    const ids = uncut(s, a.p);
    ids.forEach((id) => cut(s, id));
    ev.push({ t: 'reveal', p: a.p, ids });
    endTurn(s, ev);
    return ev;
  }

  if (a.type === 'duo') {
    if (a.tool === 'probe') s.probe[a.p] = false;
    if (a.tool === 'triple') s.equip.find((e) => e.id === 3).used = true;
    if (a.tool === 'super') s.equip.find((e) => e.id === 5).used = true;
    if (a.dual) s.equip.find((e) => e.id === 10).used = true;
    const { success, options } = ownerOptions(s, a);
    const pick = options.includes(a.pick) ? a.pick : options[0];
    // Annoncer une valeur, c'est prouver qu'on la possède.
    a.values.forEach((v) => announce(s, a.p, v));
    if (success) {
      const v = keyAt(s, pick);
      const own = ownCut(s, a.p, v, a.own);
      cut(s, pick);
      cut(s, own);
      ev.push({ t: 'hit', p: a.p, q: a.q, v, id: pick, own, targets: a.targets, tool: a.tool, values: a.values });
    } else {
      a.targets.forEach((id) => a.values.forEach((v) => exclude(s, id, v)));
      const red = pick === undefined;
      if (red) {
        // Un seul câble visé et il est rouge.
        a.targets.forEach((id) => { s.pub.known[id] = R; });
        ev.push({ t: 'miss', p: a.p, q: a.q, id: a.targets[0], v: R, targets: a.targets, tool: a.tool, values: a.values, shield: s.shield });
        if (!s.shield) lose(s, ev, 'red');
      } else {
        s.pub.known[pick] = keyAt(s, pick);
        ev.push({ t: 'miss', p: a.p, q: a.q, id: pick, v: keyAt(s, pick), targets: a.targets, tool: a.tool, values: a.values, shield: s.shield });
        if (!s.shield) {
          s.gauge--;
          if (s.gauge <= 0) lose(s, ev, 'gauge');
        }
      }
    }
    endTurn(s, ev);
    return ev;
  }

  // Outils partagés
  s.equip.find((e) => e.id === a.id).used = true;
  const base = { t: 'equip', id: a.id, p: a.p };
  switch (a.id) {
    case 1:
    case 12:
      s.pub.rel.push({ eq: a.id === 12, a: a.a, b: a.b });
      ev.push({ ...base, a: a.a, b: a.b });
      break;
    case 2: {
      const { p, q, slot, qslot } = a;
      s.pub.swap = { a: p, b: q, ta: slot, tb: qslot, oldA: s.hands[p].slice(), oldB: s.hands[q].slice() };
      const place = (h, out, inn) => {
        const r = h.filter((id) => id !== out);
        let i = r.findIndex((id) => s.tiles[id].sort > s.tiles[inn].sort);
        if (i < 0) i = r.length;
        r.splice(i, 0, inn);
        return r;
      };
      const ha = place(s.hands[p], slot, qslot);
      const hb = place(s.hands[q], qslot, slot);
      s.hands[p] = ha;
      s.hands[q] = hb;
      s.tiles[slot].owner = q;
      s.tiles[qslot].owner = p;
      ev.push({ ...base, q, slot, qslot });
      break;
    }
    case 4:
      s.pub.known[a.slot] = keyAt(s, a.slot);
      ev.push({ ...base, slot: a.slot, v: keyAt(s, a.slot) });
      break;
    case 6:
      s.gauge = Math.min(GAUGE_MAX, s.gauge + 1);
      ev.push(base);
      break;
    case 7:
      a.targets.forEach((p) => { s.probe[p] = true; });
      ev.push({ ...base, targets: a.targets });
      break;
    case 8: {
      const answers = s.hands.map((_, p) => {
        const u = uncut(s, p);
        const yes = u.some((id) => keyAt(s, id) === a.value);
        if (yes) s.pub.has.push({ p, v: a.value, ids: u });
        else u.forEach((id) => exclude(s, id, a.value));
        return yes;
      });
      ev.push({ ...base, value: a.value, answers });
      break;
    }
    case 9:
      s.shield = true;
      ev.push(base);
      break;
    case 11:
      ev.push({ ...base, next: a.next });
      endTurn(s, ev, a.next);
      break;
  }
  return ev;
}
