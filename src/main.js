import '@fontsource/b612/latin-400.css';
import '@fontsource/b612/latin-700.css';
import '@fontsource/dela-gothic-one/latin-400.css';
import './style.css';
import { App as CapApp } from '@capacitor/app';
import { EQUIP, GAUGE_MAX, R, Y, apply, canReveal, createGame, equipState, illegal, isReady, keyAt, ownerOptions, soloValues, totalOf, uncut } from './engine/rules.js';
import { belief } from './engine/belief.js';
import { respond } from './engine/ai.js';
import { bulb, face, gear, lockIcon, probeIcon, station, toolIcon } from './ui/art.js';
import { CREW, NAME, RULES, TOOLS, WHEN } from './ui/text.js';
import { loadGame, saveGame, saveSettings, saveStats, settings, stats } from './ui/store.js';

const root = document.getElementById('app');
const ME = 0;
const PACE = [1.7, 1, 0.45];
const BUDGET = [250, 1300];

let G = null; // état de la partie
let screen = 'home';
let sheet = null; // { html, onClose }
let ui = {};
let runId = 0;
let log = [];
let version = 0;
let belCache = null;

const resetUi = () => { ui = { sel: null, sel2: null, targets: [], tool: null, dual: false, mode: null, msg: ui.msg || '', flash: ui.flash || {}, aim: null, prompt: null, busy: false }; };
resetUi();

// ------------------------------------------------------------------ utilitaires
const name = (p) => CREW[p].name;
const val = (v) => (v === Y ? 'jaune' : v === R ? 'rouge' : String(v));
const isA = (v) => (v === Y ? 'est jaune' : `est un ${v}`);
const cls = (v) => (v === Y ? 'y' : v === R ? 'r' : 'b');
const tag = (v) => `<b class="v ${cls(v)}">${val(v)}</b>`;
const pct = (x) => (x >= 1 ? '100' : x > 0.99 ? '99' : x > 0 && x < 0.01 ? '<1' : String(Math.round(x * 100)));
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms * PACE[settings.pace]));
const buzz = (p) => { if (settings.vibrate) try { navigator.vibrate?.(p); } catch { /* non géré */ } };
const myTurn = () => G && !G.over && G.turn === ME;
const bel = () => { if (belCache?.version !== version) belCache = { version, b: belief(G, ME) }; return belCache.b; };
const ordinal = (n) => (n === 1 ? '1er' : `${n}e`);
const rank = (id) => ordinal(G.hands[G.tiles[id].owner].indexOf(id) + 1);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ou ${a[a.length - 1]}`);

// ------------------------------------------------------------------ bots (dans un Web Worker)
let worker = null;
let seq = 0;
const waiting = new Map();
function think(p, budget) {
  if (!worker) {
    worker = new Worker(new URL('./ui/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const f = waiting.get(data.id); waiting.delete(data.id); f?.(data); };
  }
  const id = ++seq;
  return new Promise((ok, ko) => {
    waiting.set(id, (d) => (d.error ? ko(new Error(d.error)) : ok(d)));
    worker.postMessage({ id, s: G, p, opts: { budget } });
  });
}

// ------------------------------------------------------------------ déroulement
function newGame() {
  stats.captain = (stats.captain + 1) % settings.players;
  saveStats();
  G = createGame({ players: settings.players, seed: (Math.random() * 2 ** 31) | 0, captain: stats.captain });
  log = [];
  start();
}
function start() {
  version++;
  screen = 'game';
  sheet = null;
  ui = {};
  resetUi();
  ui.msg = `${G.captain === ME ? 'Tu es' : `${name(G.captain)} est`} capitaine. Chacun pose un jeton d’info.`;
  run();
}

async function run() {
  const my = ++runId;
  while (my === runId && !G.over && G.turn !== ME) {
    ui.busy = true;
    ui.aim = null;
    render();
    const t = Date.now();
    let r;
    try { r = await think(G.turn, BUDGET[settings.think]); } catch (e) { console.error(e); return; }
    if (my !== runId) return;
    await wait(Math.max(0, 500 - (Date.now() - t)));
    if (my !== runId) return;
    if (!(await perform(r.a, my))) return;
  }
  if (my !== runId) return;
  ui.busy = false;
  render();
}

/** Annonce puis applique une action (bot ou joueur). Renvoie false si elle a été interrompue. */
async function perform(a, my = runId) {
  const say = sentence(a);
  if (say && a.p !== ME) {
    ui.aim = { ids: a.targets || [a.slot].filter((x) => x != null && a.type === 'equip' && a.id === 2) };
    ui.msg = say;
    render();
    await wait(a.type === 'duo' ? 1500 : 900);
    if (my !== runId) return false;
  }
  // Le joueur doit-il choisir ?
  if (a.type === 'equip' && a.id === 2 && a.qslot == null) {
    if (a.q === ME) {
      const id = await ask(uncut(G, ME), `${name(a.p)} t’envoie un câble par le sas. Choisis celui que tu lui donnes.`);
      a = { ...a, qslot: id };
    } else a = respond(G, a);
  } else if (a.type === 'duo' && a.targets.length > 1) {
    const { success, options } = ownerOptions(G, a);
    if (a.q === ME && options.length > 1) {
      const id = await ask(options, success ? `Touché ! Plusieurs câbles conviennent : choisis celui que tu débranches.` : `Raté. Choisis le câble que tu marques d’un jeton.`);
      a = { ...a, pick: id };
    } else a = respond(G, a);
  }
  const bad = illegal(G, a);
  if (bad) { ui.msg = bad; render(); return false; }
  const before = G.gauge;
  const ev = apply(G, a);
  version++;
  ui.sel = ui.sel2 = null; ui.targets = []; ui.tool = null; ui.dual = false; ui.mode = null; ui.aim = null; ui.prompt = null;
  ui.flash = {};
  for (const e of ev) {
    [e.id, e.own, e.slot, e.qslot, e.a, e.b, ...(e.ids || [])].forEach((id) => { if (typeof id === 'number' && G.tiles[id] && !(e.t === 'equip' && id === e.id)) ui.flash[id] = e.t === 'miss' ? 'bad' : 'ok'; });
    const m = report(e);
    if (m) { ui.msg = m; log.push(m); }
  }
  if (G.gauge < before) buzz([60, 60, 120]);
  else if (ev[0].t === 'hit' || ev[0].t === 'solo') buzz(25);
  saveGame(G);
  if (G.over) return finish();
  render();
  await wait(ev[0].t === 'info' ? 500 : 1100);
  return my === runId;
}

function ask(ids, text) {
  return new Promise((ok) => {
    ui.prompt = { ids, ok };
    ui.msg = text;
    buzz(40);
    render();
  });
}

function finish() {
  runId++;
  ui.busy = false;
  const k = G.over === 'win' ? 'win' : 'lose';
  stats[G.n][k]++;
  saveStats();
  buzz(k === 'win' ? [40, 60, 40, 60, 160] : [400]);
  render();
  setTimeout(() => { if (G?.over) endSheet(); }, 1300);
  return false;
}

async function play(a) {
  // Échange : le coéquipier n'a pas encore choisi son câble, on vérifie avec sa réponse.
  const bad = illegal(G, a.id === 2 && a.qslot == null ? respond(G, a) : a);
  if (bad) { ui.msg = bad; render(); return; }
  sheet = null;
  runId++;
  const my = runId;
  ui.busy = true;
  await perform(a, my);
  if (my === runId && !G.over) run();
}

// ------------------------------------------------------------------ phrases
const announceText = (vs) => list(vs.map(tag));
function sentence(a) {
  const who = a.p === ME ? 'Tu' : name(a.p);
  if (a.type === 'duo') {
    const toMe = a.q === ME;
    const owner = toMe ? 'chez toi' : `chez ${name(a.q)}`;
    const tool = { probe: ' avec sa sonde jumelle', triple: ' avec le Trident', super: ' avec le Grand balayage' }[a.tool] || '';
    const n = a.targets.length;
    return `${who} vise ${n === 1 ? `le ${rank(a.targets[0])} câble` : `${n} câbles`} ${owner}${tool}${a.dual ? ' en double fréquence' : ''} : « ${n === 1 ? 'c’est' : 'il y a là'} ${announceText(a.values)} »`;
  }
  if (a.type === 'equip') return `${who} ${a.p === ME ? 'utilises' : 'utilise'} : ${TOOLS[a.id].name}.`;
  return '';
}
function report(e) {
  const me = e.p === ME;
  const who = e.p == null ? '' : me ? 'Tu' : name(e.p);
  switch (e.t) {
    case 'info': return `${who} ${me ? 'poses' : 'pose'} un jeton ${tag(e.v)}.`;
    case 'solo': return `${who} ${me ? 'débranches' : 'débranche'} seul ${e.ids.length} câbles ${tag(e.v)}.`;
    case 'reveal': return `${who} ${me ? 'révèles' : 'révèle'} le câble rouge, sans danger.`;
    case 'hit': return `Juste ! ${who} et ${e.q === ME ? 'toi' : name(e.q)} ${me ? 'débranchez' : 'débranchent'} deux câbles ${tag(e.v)}.`.replace('Tu et', 'Toi et').replace('et toi débranchent', 'et toi débranchez');
    case 'miss': return e.v === R && !e.shield ? `C’était le câble rouge…` : `Raté : ${e.values.map(val).join(' ou ')} annoncé, mais le ${rank(e.id)} câble ${e.q === ME ? 'chez toi' : `de ${name(e.q)}`} est ${tag(e.v)}. ${e.shield ? 'Le caisson a tenu.' : 'La pression monte.'}`;
    case 'equip': {
      if (e.id === 4) return `Fusée éclairante : ${me ? 'tu marques' : `${who} marque`} un ${tag(e.v)}.`;
      if (e.id === 6) return `La soupape relâche la pression d’un cran.`;
      if (e.id === 7) return `La dynamo recharge ${e.targets.map((p) => (p === ME ? 'ta sonde' : `la sonde de ${name(p)}`)).join(' et ')}.`;
      if (e.id === 8) { const y = e.answers.map((x, p) => (x ? (p === ME ? 'toi' : name(p)) : null)).filter(Boolean); return `Sonar sur ${tag(e.value)} : ${y.length ? `oui chez ${y.join(', ')}` : 'personne'}.`; }
      if (e.id === 9) return `Caisson étanche fermé : ${me ? 'ta' : 'sa'} prochaine erreur est sans conséquence.`;
      if (e.id === 11) return `Relais : c’est ${e.next === ME ? 'à toi' : `à ${name(e.next)}`} de jouer.`;
      if (e.id === 2) return `${who} et ${e.q === ME ? 'toi' : name(e.q)} ont échangé un câble.`.replace('Tu et', 'Toi et');
      return `${who} ${me ? 'poses' : 'pose'} la ${TOOLS[e.id].name.toLowerCase()} entre deux de ${me ? 'tes' : 'ses'} câbles.`;
    }
    default: return '';
  }
}

// ------------------------------------------------------------------ rendu
function render() {
  if (screen === 'home') renderHome();
  else renderGame();
  const old = document.querySelector('.sheet-wrap');
  if (sheet) {
    const h = `<div class="sheet-wrap" data-do="close"><div class="sheet ${sheet.cls || ''}" role="dialog" aria-modal="true">${sheet.html()}</div></div>`;
    if (old) { const top = old.firstElementChild.scrollTop; old.outerHTML = h; document.querySelector('.sheet').scrollTop = top; document.querySelector('.sheet-wrap').classList.add('still'); } else document.body.insertAdjacentHTML('beforeend', h);
  } else old?.remove();
}

function renderHome() {
  const saved = loadGame();
  const st = stats[settings.players];
  const played = st.win + st.lose;
  root.innerHTML = `<main class="home">
    <button class="icon-btn cog" data-do="settings" aria-label="Réglages">${gear}</button>
    ${station}
    <h1>${NAME}</h1>
    <p class="lead">Le réacteur s’emballe. Débranchez tout, ensemble, sans jamais toucher le rouge.</p>
    <div class="home-actions">
      ${saved ? `<button class="btn main" data-do="resume">Reprendre la partie</button><button class="btn" data-do="new">Nouvelle partie à ${settings.players}</button>` : `<button class="btn main" data-do="new">Jouer à ${settings.players}</button>`}
      <button class="btn ghost" data-do="rules">Règles</button>
    </div>
    <p class="record">${played ? `${st.win} ${st.win > 1 ? 'stations sauvées' : 'station sauvée'} sur ${played} à ${settings.players} joueurs` : `Toi et ${settings.players - 1} coéquipiers bots`}</p>
  </main>`;
}

function tileHtml(id, mine) {
  const t = G.tiles[id];
  const v = keyAt(G, id);
  const known = G.pub.known[id];
  const shown = mine || t.cut || G.over;
  const c = ['tile'];
  let mark = '';
  if (shown) c.push(cls(v)); else c.push('back');
  if (t.cut) c.push('cut');
  if (mine) c.push('mine');
  if (ui.sel === id || ui.sel2 === id) c.push('sel');
  if (ui.targets.includes(id) || ui.aim?.ids.includes(id)) c.push('aim');
  if (ui.prompt) c.push(ui.prompt.ids.includes(id) ? 'pick' : 'dim');
  if (ui.mode?.ids && mine) c.push(ui.mode.ids.includes(id) ? 'pick' : 'dim');
  if (ui.flash[id]) c.push(`fl-${ui.flash[id]}`);
  if (!mine && !t.cut && !G.over && settings.help && ui.sel != null && G.phase === 'play' && known === undefined) {
    const vs = [ui.sel, ui.sel2].filter((x) => x != null).map((x) => keyAt(G, x)).filter((x) => x !== R);
    if (vs.length) {
      const p = Math.min(1, vs.reduce((s, x) => s + bel().p(id, x), 0));
      c.push(p >= 1 - 1e-9 ? 'sure' : p > 0 ? 'may' : 'no');
      if (p > 0 && bel().p(id, R) > 0) c.push('danger');
      if (settings.help === 2 && p > 0) mark = `<i class="pc">${pct(p)}</i>`;
    }
  }
  const face = shown ? `<span class="num">${v <= 12 ? v : v === Y ? `${(t.sort - 1) / 10}<small>J</small>` : `${(t.sort - 5) / 10}<small>R</small>`}</span>` : mark || '<span class="pins"></span>';
  const flag = known !== undefined && !t.cut ? `<span class="flag ${cls(known)}">${known === Y ? 'J' : known === R ? '!' : known}</span>` : '';
  const label = shown ? `Câble ${val(v)}${t.cut ? ', débranché' : ''}` : `Câble caché${known !== undefined ? `, marqué ${val(known)}` : ''}`;
  return `<button class="${c.join(' ')}" data-t="${id}" aria-label="${label}">${flag}<span class="plug">${face}</span></button>`;
}

function rackHtml(p) {
  const h = G.hands[p];
  let out = '';
  h.forEach((id, i) => {
    out += tileHtml(id, p === ME);
    const r = G.pub.rel.find((x) => x.a === id && x.b === h[i + 1]);
    if (r) out += `<span class="rel ${r.eq ? 'eq' : 'ne'}" style="left:${((i + 1) / h.length) * 100}%">${r.eq ? '=' : '≠'}</span>`;
  });
  return `<div class="rack" style="--n:${h.length}">${out}</div>`;
}

/** Valeurs qu'un joueur a prouvé posséder, et que rien ne montre encore. */
function proofs(p) {
  const s = new Set();
  for (const h of G.pub.has) if (h.p === p && !h.ids.some((id) => (G.tiles[id].cut && keyAt(G, id) === h.v) || G.pub.known[id] === h.v)) s.add(h.v);
  return [...s].sort((a, b) => a - b);
}

function mateHtml(p) {
  const active = G.turn === p && !G.over;
  const pick = ui.mode?.players?.includes(p);
  const pr = settings.help ? proofs(p) : [];
  return `<section class="mate${active ? ' active' : ''}${pick ? ' pickable' : ''}${uncut(G, p).length ? '' : ' done'}" data-p="${p}">
    <header>${face(CREW[p].k)}<b>${name(p)}</b>${G.captain === p ? '<span class="cap">capitaine</span>' : ''}
      ${active && ui.busy && !ui.aim && !ui.prompt ? '<span class="dots"><i></i><i></i><i></i></span>' : ''}
      ${pr.length ? `<span class="proof">a au moins un ${pr.map(tag).join(' ')}</span>` : ''}
      <span class="probe ${G.probe[p] ? '' : 'off'}" title="Sonde jumelle">${probeIcon}</span></header>
    ${rackHtml(p)}</section>`;
}

function stripHtml() {
  let h = '';
  for (let v = 1; v <= 12; v++) {
    const c = G.cutCount[v];
    const y = G.pub.yellows.includes(v * 10 + 1);
    const r = G.pub.red === v * 10 + 5;
    h += `<div class="cell${c === 4 ? ' full' : ''}"><span>${v}</span><i class="pips">${[0, 1, 2, 3].map((i) => `<u class="${i < c ? 'on' : ''}"></u>`).join('')}</i>${y ? `<em class="mk y" title="Jaune possible">?</em>` : ''}${r ? '<em class="mk r" title="Rouge">!</em>' : ''}</div>`;
  }
  return `<div class="strip" aria-label="Câbles débranchés par valeur">${h}</div>`;
}

function toolsHtml() {
  const on = { 3: ui.tool === 'triple', 5: ui.tool === 'super', 10: ui.dual };
  return `<div class="tools">${G.equip.map(({ id }) => {
    const st = equipState(G, id);
    return `<button class="tool ${st}${on[id] || ui.mode?.id === id ? ' on' : ''}" data-tool="${id}" aria-label="${TOOLS[id].name}"><span class="tn">${id}</span>${toolIcon(id)}<span class="tl">${TOOLS[id].short}</span>${st === 'locked' ? lockIcon : ''}</button>`;
  }).join('')}</div>`;
}

/** Action décrite par la sélection courante. */
function current() {
  if (!G || G.over) return null;
  if (G.phase === 'info') return ui.sel != null && keyAt(G, ui.sel) <= 12 ? { type: 'info', p: ME, slot: ui.sel } : null;
  if (ui.sel == null || !ui.targets.length) return null;
  const values = [keyAt(G, ui.sel)];
  if (ui.dual && ui.sel2 != null) values.push(keyAt(G, ui.sel2));
  if (values.includes(R)) return null;
  const a = { type: 'duo', p: ME, q: G.tiles[ui.targets[0]].owner, targets: G.hands[G.tiles[ui.targets[0]].owner].filter((id) => ui.targets.includes(id)), values, own: ui.sel };
  if (ui.tool) a.tool = ui.tool;
  if (ui.dual) a.dual = true;
  return a;
}
const maxTargets = () => ({ probe: 2, triple: 3, super: 99 })[ui.tool] || 1;

function actionsHtml() {
  if (G.over) return `<p class="hint">${G.over === 'win' ? 'Station sauvée.' : 'Station perdue.'}</p><div class="row"><button class="btn main" data-do="end">Bilan</button></div>`;
  if (ui.prompt) return `<p class="hint">Touche un câble encadré.</p>`;
  if (ui.mode) return `<p class="hint">${ui.mode.text}</p><div class="row">${ui.mode.ok ? `<button class="btn main" data-do="mode-ok" ${ui.mode.ready?.() ? '' : 'disabled'}>${ui.mode.ok}</button>` : ''}<button class="btn" data-do="mode-cancel">Annuler</button></div>`;
  const mine = myTurn() && !ui.busy;
  // Lecture d'un câble visé
  let read = '';
  if (ui.targets.length === 1 && settings.help && G.phase === 'play') {
    const o = bel().options(ui.targets[0]);
    read = o.length === 1 ? `Ce câble est forcément ${tag(o[0])}.` : `Peut être ${o.map((v) => `${tag(v)}${settings.help === 2 ? `<small>${pct(bel().p(ui.targets[0], v))}&nbsp;%</small>` : ''}`).join(' ')}`;
  }
  if (!mine) return `<p class="hint">${read || (G.turn === ME ? 'Bientôt à toi.' : `Au tour de ${name(G.turn)}. Touche un câble pour l’étudier.`)}</p>`;
  if (G.phase === 'info') return `<p class="hint">Pose ton jeton : choisis un de tes câbles bleus.</p><div class="row"><button class="btn main" data-do="go" ${current() ? '' : 'disabled'}>${current() ? `Marquer le ${keyAt(G, ui.sel)}` : 'Marquer'}</button><button class="btn tip" data-do="tip">${bulb}Conseil</button></div>`;
  if (canReveal(G, ME)) return `<p class="hint">Il ne te reste que le rouge.</p><div class="row"><button class="btn main" data-do="reveal">Révéler le rouge</button></div>`;
  const a = current();
  const sv = ui.sel != null ? keyAt(G, ui.sel) : null;
  const solo = sv != null && soloValues(G, ME).includes(sv);
  const n = maxTargets();
  const enough = a && !illegal(G, a);
  let hint = read;
  if (!hint) {
    if (ui.sel == null) hint = ui.tool || ui.dual ? 'Choisis ta valeur, puis les câbles à viser.' : 'Choisis un de tes câbles, puis celui que tu vises.';
    else if (sv === R) hint = 'Le rouge ne se débranche jamais. Choisis une autre valeur.';
    else if (ui.dual && ui.sel2 == null) hint = 'Double fréquence : choisis une 2e valeur chez toi.';
    else if (!ui.targets.length) hint = `Quel câble ${isA(sv)} ?`;
    else if (!enough) hint = `Vise encore ${Math.min(n, uncut(G, G.tiles[ui.targets[0]].owner).length) - ui.targets.length} câble(s) du même support.`;
    else if (settings.help === 2 && a.targets.length > 1) hint = `${pct(a.dual ? bel().pAnyOf(a.targets, a.values) : bel().pAny(a.targets, a.values[0]))} % de chances d’en toucher un.`;
    else hint = 'Prêt à débrancher.';
  }
  const word = a ? a.values.map(val).join(' ou ') : '';
  const goText = enough ? (a.targets.length > 1 ? `Il y a un ${word} ici` : a.values[0] === Y && !a.dual ? 'Ce câble est jaune' : `C’est un ${word}`) : 'Débrancher';
  return `<p class="hint">${hint}</p><div class="row">
    ${solo ? `<button class="btn main" data-do="solo">Débrancher seul les ${totalOf(sv) - G.cutCount[sv]} « ${val(sv)} »</button>` : `<button class="btn main" data-do="go" ${enough ? '' : 'disabled'}>${goText}</button>`}
    <button class="btn sq${ui.tool === 'probe' ? ' on' : ''}" data-do="probe" ${G.probe[ME] ? '' : 'disabled'} aria-label="Sonde jumelle : viser deux câbles" aria-pressed="${ui.tool === 'probe'}">${probeIcon}<span>×2</span></button>
    <button class="btn tip" data-do="tip">${bulb}Conseil</button></div>`;
}

function renderGame() {
  const errors = Math.max(0, G.n - G.gauge);
  const lvl = G.over === 'win' ? 0 : G.over ? 1 : Math.min(1, errors / G.n);
  const cells = Array.from({ length: Math.max(G.n, G.gauge) }, (_, i) => `<i class="${i < G.gauge ? 'left' : ''}"></i>`).join('');
  root.innerHTML = `<main class="game p${G.n}${G.over ? ` over ${G.over}` : ''}" style="--lvl:${lvl}">
    <div class="water" aria-hidden="true"></div>
    <div class="top"><div class="gauge" data-do="gauge" role="img" aria-label="Pression : ${G.gauge} crans avant la rupture"><span>Coque</span>${cells}${G.shield ? '<b class="shield">caisson</b>' : ''}</div>
      <button class="icon-btn" data-do="settings" aria-label="Réglages">${gear}</button></div>
    ${stripHtml()}${toolsHtml()}
    <div class="mates">${Array.from({ length: G.n - 1 }, (_, i) => mateHtml(i + 1)).join('')}</div>
    <button class="msg" data-do="log" aria-live="polite">${ui.msg || ''}</button>
    <section class="me${myTurn() ? ' active' : ''}">${rackHtml(ME)}</section>
    <div class="act">${actionsHtml()}</div>
  </main>`;
}

// ------------------------------------------------------------------ gestes
function onTile(id) {
  const mine = G.tiles[id].owner === ME;
  if (ui.prompt) {
    if (!ui.prompt.ids.includes(id)) return;
    const { ok } = ui.prompt;
    ui.prompt = null;
    ok(id);
    return;
  }
  if (ui.mode) { if (mine) ui.mode.tile?.(id); else ui.mode.player?.(G.tiles[id].owner); render(); return; }
  if (G.tiles[id].cut || G.over) return;
  ui.flash = {};
  if (mine) {
    if (ui.dual && ui.sel != null && ui.sel !== id && keyAt(G, ui.sel) !== keyAt(G, id)) ui.sel2 = ui.sel2 === id ? null : id;
    else { ui.sel = ui.sel === id ? null : id; ui.sel2 = null; }
  } else {
    const q = G.tiles[id].owner;
    if (ui.targets.length && G.tiles[ui.targets[0]].owner !== q) ui.targets = [];
    if (ui.tool === 'super') ui.targets = uncut(G, q);
    else if (ui.targets.includes(id)) ui.targets = ui.targets.filter((x) => x !== id);
    else ui.targets = [...ui.targets, id].slice(-maxTargets());
  }
  render();
}

/** Suspend les bots le temps d'utiliser un outil. */
function startTool(id) {
  runId++;
  sheet = null;
  resetUi();
  const e = { type: 'equip', id, p: ME };
  const mineU = uncut(G, ME);
  const others = [1, 2, 3, 4].filter((p) => p < G.n && uncut(G, p).length);
  const mode = { id };
  const h = G.hands[ME];
  if (id === 3 || id === 5) { ui.tool = id === 3 ? 'triple' : 'super'; return render(); }
  if (id === 10) { ui.dual = true; return render(); }
  if (id === 6 || id === 9) return play(e);
  if (id === 1 || id === 12) {
    const okPair = (i) => i >= 0 && i + 1 < h.length && !illegal(G, { ...e, a: h[i], b: h[i + 1] });
    const starts = h.map((x, i) => i).filter(okPair);
    if (!starts.length) { ui.msg = id === 12 ? 'Tu n’as pas deux voisins identiques à signaler.' : 'Tu n’as pas deux voisins différents à signaler.'; return run(); }
    mode.text = 'Touche le premier câble, puis son voisin.';
    mode.ids = h.filter((x, i) => okPair(i) || okPair(i - 1));
    mode.tile = (t) => {
      const i = h.indexOf(t);
      if (ui.sel != null) {
        const j = Math.min(i, h.indexOf(ui.sel));
        if (Math.abs(i - h.indexOf(ui.sel)) === 1 && okPair(j)) return play({ ...e, a: h[j], b: h[j + 1] });
      }
      if (mode.ids.includes(t)) ui.sel = ui.sel === t ? null : t;
    };
  }
  if (id === 2) {
    mode.text = 'Choisis le câble que tu donnes, puis touche le support d’un coéquipier.';
    mode.ids = mineU;
    mode.players = others;
    mode.tile = (t) => { if (mineU.includes(t)) ui.sel = t; };
    mode.player = (p) => { if (ui.sel != null && others.includes(p)) play({ ...e, q: p, slot: ui.sel, qslot: null }); };
  }
  if (id === 4) {
    mode.text = 'Choisis le câble bleu que tu marques.';
    mode.ids = mineU.filter((x) => keyAt(G, x) <= 12);
    mode.tile = (t) => { if (mode.ids.includes(t)) ui.sel = t; };
    mode.ok = 'Poser le jeton';
    mode.ready = () => ui.sel != null;
    mode.go = () => play({ ...e, slot: ui.sel });
  }
  if (id === 7) {
    const spent = [0, 1, 2, 3, 4].filter((p) => p < G.n && !G.probe[p]);
    if (!spent.length) { ui.msg = 'Aucune sonde à recharger pour l’instant.'; return run(); }
    if (spent.length <= 2) return play({ ...e, targets: spent });
    sheet = { html: () => `<h2>Dynamo</h2><p>Quelles sondes recharger ? Deux au maximum.</p><div class="grid2">${spent.map((p) => `<button class="btn${(ui.pl || []).includes(p) ? ' on' : ''}" data-pl="${p}">${face(CREW[p].k)}${name(p)}</button>`).join('')}</div><div class="row"><button class="btn main" data-do="dynamo" ${(ui.pl || []).length ? '' : 'disabled'}>Recharger</button></div>`, onClose: run };
    return render();
  }
  if (id === 8) {
    sheet = { html: () => `<h2>Sonar</h2><p>Quel numéro chercher ?</p><div class="pad">${Array.from({ length: 12 }, (_, i) => i + 1).map((v) => `<button class="btn" data-sonar="${v}" ${G.cutCount[v] === 4 ? 'disabled' : ''}>${v}</button>`).join('')}</div>`, onClose: run };
    return render();
  }
  if (id === 11) {
    mode.text = 'Touche le coéquipier qui jouera à ta place.';
    mode.players = others;
    mode.player = (p) => { if (others.includes(p)) play({ ...e, next: p }); };
  }
  ui.mode = mode;
  render();
}

function toolSheet(id) {
  const st = equipState(G, id);
  const e = EQUIP[id];
  let why = '';
  if (st === 'locked') why = `Verrouillé : ${G.cutCount[id]} câble${G.cutCount[id] > 1 ? 's' : ''} « ${id} » débranché${G.cutCount[id] > 1 ? 's' : ''} sur les 2 nécessaires.`;
  else if (st === 'used') why = 'Déjà utilisé.';
  else if (G.phase !== 'play') why = 'Disponible après la mise en place.';
  else if (ui.prompt) why = 'Réponds d’abord à ton coéquipier.';
  else if (e.when !== 'any' && !(myTurn() && !ui.busy)) why = 'Attends ton tour pour l’utiliser.';
  else if (id === 6 && G.gauge >= GAUGE_MAX) why = 'La pression est déjà au minimum.';
  sheet = { html: () => `<div class="tool-head">${toolIcon(id)}<div><h2>${TOOLS[id].name}</h2><small>Outil n° ${id}</small></div></div><p>${TOOLS[id].text}</p><p class="soft">${WHEN[e.when]}</p>${why ? `<p class="why">${why}</p>` : ''}<div class="row">${why ? '' : `<button class="btn main" data-use="${id}">Utiliser</button>`}<button class="btn" data-do="close">Fermer</button></div>` };
  render();
}

function describe(a) {
  if (a.type === 'info') return `Marque ton ${tag(keyAt(G, a.slot))} (${rank(a.slot)} câble).`;
  if (a.type === 'solo') return `Débranche seul tes câbles ${tag(a.value)}.`;
  if (a.type === 'reveal') return 'Révèle le rouge.';
  if (a.type === 'duo') {
    const tool = { probe: ' avec ta sonde jumelle', triple: ' avec le Trident', super: ' avec le Grand balayage' }[a.tool] || '';
    const w = a.targets.length === uncut(G, a.q).length && a.targets.length > 1 ? 'tout le support' : a.targets.length === 1 ? `le ${rank(a.targets[0])} câble` : `les ${a.targets.map(rank).join(' et ')} câbles`;
    return `Vise ${w} de ${name(a.q)}${tool} et annonce ${announceText(a.values)}.`;
  }
  const x = { 1: () => `entre tes ${rank(a.a)} et ${rank(a.b)} câbles`, 12: () => `entre tes ${rank(a.a)} et ${rank(a.b)} câbles`, 2: () => `en donnant ton ${tag(keyAt(G, a.slot))} à ${name(a.q)}`, 4: () => `sur ton ${tag(keyAt(G, a.slot))}`, 8: () => `sur le ${tag(a.value)}`, 11: () => `vers ${name(a.next)}`, 7: () => '', 6: () => '', 9: () => 'avant de tenter ta coupe' }[a.id]();
  return `Utilise ${TOOLS[a.id].name} ${x}.`;
}
function reason(c) {
  const a = c.a;
  if (a.type === 'info') return 'C’est le jeton qui apprend le plus de choses à tes coéquipiers sur ton jeu.';
  if (a.type === 'solo') return 'Coup sans risque : tu as tous les câbles restants de cette valeur.';
  if (a.type === 'duo') {
    if (c.pr >= 1) {
      if (a.targets.length > 1) return 'Coup sans risque : l’un d’eux correspond forcément.';
      return G.pub.known[a.targets[0]] !== undefined ? 'Coup sans risque : ce câble porte un jeton.' : 'Coup sans risque : l’ordre des câbles et ce qui est déjà visible ne laissent que cette valeur.';
    }
    return `Tu n’as aucun coup sûr. Celui-ci a ${pct(c.pr)} % de chances d’être juste${c.red > 0 ? `, et ${pct(c.red)} % de toucher le rouge` : ', sans risque de toucher le rouge'}.`;
  }
  if (a.type === 'equip') return 'Cet outil aide plus l’équipe maintenant qu’une coupe immédiate.';
  return '';
}

async function tip() {
  const my = runId;
  sheet = { html: () => '<h2>Conseil</h2><p>Je compare les coups possibles<span class="dots"><i></i><i></i><i></i></span></p>' };
  render();
  const v = version;
  let r;
  try { r = await think(ME, 2200); } catch (e) { console.error(e); sheet = null; return render(); }
  if (my !== runId || v !== version || !sheet) return;
  const best = r.options.find((c) => JSON.stringify(c.a) === JSON.stringify(r.a)) || { a: r.a, pr: 1, red: 0 };
  const alt = r.options.filter((c) => c !== best && c.win != null).sort((x, y) => y.n - x.n || y.win - x.win).slice(0, 3);
  sheet = {
    html: () => `<h2>Conseil</h2><p class="big">${describe(best.a)}</p><p>${reason(best)}</p>
      ${best.win != null ? `<p class="soft">En imaginant ${best.n} suites possibles, l’équipe réussit dans ${pct(best.win)} % des cas.</p>` : ''}
      ${alt.length ? `<details><summary>Autres coups étudiés</summary><ul class="alts">${alt.map((c) => `<li>${describe(c.a)} <b>${pct(c.win)} %</b> <small>(${c.n} suites)</small></li>`).join('')}</ul></details>` : ''}
      <div class="row"><button class="btn main" data-do="tip-play">Jouer ce coup</button><button class="btn" data-do="close">Fermer</button></div>`,
    tip: best.a,
  };
  render();
}

const seg = (key, opts) => `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<button role="radio" aria-checked="${settings[key] === v}" data-set="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
function settingsSheet() {
  const helpText = ['Rien n’est surligné : comme autour d’une table.', 'Choisis une valeur : les câbles qui peuvent l’avoir s’allument.', 'En plus, la probabilité exacte s’affiche sur chaque câble.'];
  sheet = {
    html: () => `<h2>Réglages</h2>
    <label>Nombre de joueurs</label>${seg('players', [[4, '4 joueurs'], [5, '5 joueurs']])}
    ${screen === 'game' && G && !G.over && G.n !== settings.players ? `<p class="why">Cette partie se joue à ${G.n}. Le changement vaut pour la prochaine.</p>` : ''}
    <label>Aide à la déduction</label>${seg('help', [[0, 'Aucune'], [1, 'Possibles'], [2, 'Pourcentages']])}<p class="soft">${helpText[settings.help]}</p>
    <label>Réflexion des bots</label>${seg('think', [[0, 'Rapide'], [1, 'Approfondie']])}
    <label>Rythme</label>${seg('pace', [[0, 'Calme'], [1, 'Normal'], [2, 'Vif']])}
    <label>Vibrations</label>${seg('vibrate', [[true, 'Oui'], [false, 'Non']])}
    <div class="col">${screen === 'game' ? `<button class="btn" data-do="new">Nouvelle partie à ${settings.players}</button>` : ''}<button class="btn" data-do="rules">Règles</button>${screen === 'game' ? '<button class="btn" data-do="home">Retour à l’accueil</button>' : ''}<button class="btn main" data-do="close">Fermer</button></div>`,
  };
  render();
}
function endSheet() {
  const w = G.over === 'win';
  const st = stats[G.n];
  sheet = {
    cls: w ? 'good' : 'bad',
    html: () => `<h2>${w ? 'Station sauvée' : 'La coque a cédé'}</h2>
    <p>${w ? `Tous les câbles sont débranchés, avec ${G.gauge} cran${G.gauge > 1 ? 's' : ''} de marge.` : G.reason === 'red' ? 'Le câble rouge a été touché.' : 'La pression a atteint la limite.'}</p>
    <p class="soft">À ${G.n} joueurs : ${st.win} ${st.win > 1 ? 'réussites' : 'réussite'}, ${st.lose} ${st.lose > 1 ? 'échecs' : 'échec'}.</p>
    <div class="col"><button class="btn main" data-do="new">Rejouer à ${settings.players}</button><button class="btn" data-do="close">Voir la table</button><button class="btn" data-do="home">Accueil</button></div>`,
  };
  render();
}
function closeSheet() { const c = sheet?.onClose; sheet = null; render(); c?.(); }

const DO = {
  close: closeSheet,
  settings: settingsSheet,
  new: newGame,
  resume: () => { G = loadGame(); if (G) { log = []; start(); ui.msg = 'Partie reprise.'; render(); } },
  home: () => { runId++; sheet = null; screen = 'home'; render(); },
  rules: () => { sheet = { html: () => `<h2>Règles</h2>${RULES}<div class="row"><button class="btn main" data-do="close">Fermer</button></div>` }; render(); },
  log: () => { sheet = { html: () => `<h2>Journal</h2>${log.length ? `<ol class="log" reversed>${log.slice().reverse().map((l) => `<li>${l}</li>`).join('')}</ol>` : '<p>La partie commence.</p>'}<div class="row"><button class="btn main" data-do="close">Fermer</button></div>` }; render(); },
  gauge: () => { ui.msg = `La coque tient encore : ${G.gauge - 1 ? `${G.gauge - 1} erreur${G.gauge > 2 ? 's' : ''} possible${G.gauge > 2 ? 's' : ''}` : 'plus aucune erreur permise'}.`; render(); },
  end: endSheet,
  go: () => { const a = current(); if (a) play(a); },
  solo: () => play({ type: 'solo', p: ME, value: keyAt(G, ui.sel) }),
  reveal: () => play({ type: 'reveal', p: ME }),
  probe: () => { ui.tool = ui.tool === 'probe' ? null : 'probe'; ui.targets = ui.targets.slice(0, maxTargets()); render(); },
  tip,
  'tip-play': () => play(sheet.tip),
  'mode-ok': () => ui.mode.go(),
  'mode-cancel': () => { resetUi(); run(); },
  dynamo: () => { const targets = ui.pl; play({ type: 'equip', id: 7, p: ME, targets }); },
};

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button, [data-do], .mate');
  if (!b) return;
  if (b.classList.contains('sheet-wrap') && ev.target !== b) return;
  if (b.disabled) return;
  const d = b.dataset;
  if (d.t !== undefined) return onTile(+d.t);
  if (d.tool) {
    const id = +d.tool;
    // Retoucher un outil de coupe déjà actif l'annule.
    if ((id === 3 && ui.tool === 'triple') || (id === 5 && ui.tool === 'super') || (id === 10 && ui.dual)) { if (id === 10) { ui.dual = false; ui.sel2 = null; } else { ui.tool = null; ui.targets = []; } return render(); }
    return toolSheet(id);
  }
  if (d.use) {
    const id = +d.use;
    // Trident, balayage et double fréquence se combinent avec la sélection en cours.
    if (id === 10) { sheet = null; ui.dual = true; return render(); }
    if (id === 3 || id === 5) { sheet = null; ui.tool = id === 3 ? 'triple' : 'super'; ui.targets = []; return render(); }
    return startTool(id);
  }
  if (d.pl) { const p = +d.pl; const l = ui.pl || []; ui.pl = l.includes(p) ? l.filter((x) => x !== p) : [...l, p].slice(-2); return render(); }
  if (d.sonar) { sheet = null; return play({ type: 'equip', id: 8, p: ME, value: +d.sonar }); }
  if (d.set) { const v = d.v === 'true' ? true : d.v === 'false' ? false : +d.v; settings[d.set] = v; saveSettings(); return render(); }
  if (d.do) return DO[d.do]?.();
  if (d.p !== undefined && ui.mode?.player) { ui.mode.player(+d.p); render(); }
});

function back() {
  if (sheet) return closeSheet();
  if (screen === 'game') return DO.home();
  CapApp.exitApp().catch(() => {});
}
CapApp.addListener('backButton', back).catch?.(() => {});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
if (import.meta.env.DEV) window.__a12 = { get G() { return G; }, get ui() { return ui; }, settings, render, play, set G(x) { G = x; version++; } };
render();
