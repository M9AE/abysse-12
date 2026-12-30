// Tous les dessins du jeu, en SVG, créés pour Abysse 12.
const svg = (vb, body, cls = '') => `<svg viewBox="${vb}" class="${cls}" aria-hidden="true">${body}</svg>`;
const I = '#0a2a30'; // encre

// ---------- équipage ----------
const faces = {
  // Toi : un scaphandre
  toi: `<circle cx="32" cy="34" r="24" fill="#e9a23b"/><rect x="24" y="4" width="16" height="9" rx="3" fill="#c9822a"/>
    <circle cx="32" cy="34" r="16" fill="${I}"/><circle cx="32" cy="34" r="13" fill="#bfe9e4"/>
    <path d="M22 30a11 11 0 0 1 9-8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="27" cy="36" r="2.4" fill="${I}"/><circle cx="37" cy="36" r="2.4" fill="${I}"/><path d="M28 41q4 3 8 0" stroke="${I}" stroke-width="2" fill="none" stroke-linecap="round"/>
    <circle cx="10" cy="34" r="4" fill="#c9822a"/><circle cx="54" cy="34" r="4" fill="#c9822a"/>`,
  // Ondine : une méduse
  ondine: `<path d="M8 34C8 16 19 7 32 7s24 9 24 27c-4 5-8 0-12 3s-8 0-12 0-8 3-12 0-8 2-12-3Z" fill="#c79bff"/>
    <path d="M16 39c-3 7 3 9 0 17M27 41c-3 7 3 9 0 17M38 41c-3 7 3 9 0 17M48 39c-3 7 3 9 0 17" stroke="#a274e6" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="24" cy="27" r="3.4" fill="${I}"/><circle cx="40" cy="27" r="3.4" fill="${I}"/><ellipse cx="32" cy="32" rx="2.6" ry="2" fill="${I}"/>
    <path d="M17 19q5-6 11-6" stroke="#f0e2ff" stroke-width="3.4" fill="none" stroke-linecap="round"/>`,
  // Bernard : un bernard-l'ermite
  bernard: `<path d="M30 8c15-3 27 8 26 22-1 12-12 17-24 16L22 28C18 18 21 10 30 8Z" fill="#7cc6a4"/>
    <path d="M36 15c9 0 14 7 12 14-2 6-9 7-12 3-2-4 2-8 5-6" stroke="#3f8f6c" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    <path d="M10 41c0-9 8-14 18-12 9 2 13 9 11 16-2 8-11 11-18 9-7-1-11-6-11-13Z" fill="#ff8a5c"/>
    <path d="M17 31V20M27 29V18" stroke="#ff8a5c" stroke-width="4" stroke-linecap="round"/><circle cx="17" cy="18" r="5" fill="#fff"/><circle cx="27" cy="16" r="5" fill="#fff"/><circle cx="16" cy="18" r="2.4" fill="${I}"/><circle cx="26" cy="16" r="2.4" fill="${I}"/>
    <path d="M18 44q5 4 11 0" stroke="${I}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M41 47c6-4 13 0 12 6-4-1-6 0-7 4-6-1-8-6-5-10Z" fill="#e86c3d"/>`,
  // Lili : une baudroie et sa lanterne
  lili: `<path d="M34 18C34 8 26 4 18 8" stroke="#2c6f8f" stroke-width="3.4" fill="none" stroke-linecap="round"/><circle cx="15" cy="10" r="6" fill="#ffe27a"/>
    <path d="M10 38c0-13 10-21 23-21 9 0 15 4 18 10l9-6c1 12 1 20 0 30l-9-6c-4 7-10 11-18 11-13 0-23-6-23-18Z" fill="#4aa3c7"/>
    <circle cx="24" cy="31" r="6" fill="#fff"/><circle cx="23" cy="32" r="3" fill="${I}"/><circle cx="38" cy="31" r="4.6" fill="#fff"/><circle cx="37" cy="32" r="2.4" fill="${I}"/>
    <path d="M14 42q14 9 29-1-4 11-15 11-10 0-14-10Z" fill="${I}"/><path d="m19 45 2 5 3-4M30 47l3 4 2-5" stroke="#fff" stroke-width="2.4" fill="none" stroke-linejoin="round"/>`,
  // Nestor : un vieux nautile
  nestor: `<path d="M34 8c14 0 24 10 24 23S48 54 36 54H22c8-4 9-10 8-16Z" fill="#f4d9b0"/>
    <path d="M36 9c2 6 1 11-3 16M50 14c-3 5-7 9-13 12M57 27c-6 2-11 3-18 2M55 41c-6-2-10-5-15-9" stroke="#d1693f" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M7 36c0-9 7-14 15-13 9 1 13 8 12 16-1 7-6 12-12 13l1 6-5-5-2 6-3-7-5 4 2-8c-2-3-3-7-3-12Z" fill="#f1a7a0"/>
    <circle cx="20" cy="34" r="5.4" fill="#fff"/><circle cx="19" cy="35" r="2.6" fill="${I}"/><path d="M12 28q7-6 14-1" stroke="#fff" stroke-width="3.6" stroke-linecap="round" fill="none"/><path d="M13 44q5 2 9-1" stroke="${I}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
};
export const face = (k) => svg('0 0 64 64', faces[k], 'face');

// ---------- outils ----------
const L = `fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"`;
const tools = {
  1: `<g ${L}><path d="M24 6v6M12 40h24M15 40c0-16 3-28 9-28s9 12 9 28"/><path d="M18 24h12M18 31h12M28 20l-8 15"/></g>`,
  12: `<g ${L}><path d="M24 6v6M12 40h24M15 40c0-16 3-28 9-28s9 12 9 28"/><path d="M19 25h10M18 32h12"/></g>`,
  2: `<g ${L}><rect x="6" y="9" width="36" height="30" rx="8"/><path d="M24 9v30M11 20h8l-3-3M37 28h-8l3 3"/></g>`,
  3: `<g ${L}><path d="M24 42V20M10 8v8c0 6 5 8 14 8s14-2 14-8V8M24 6v14M7 11l3-4 3 4M21 9l3-4 3 4M35 11l3-4 3 4"/></g>`,
  4: `<g ${L}><path d="M18 42 28 22M22 44l10-20"/><path d="m33 5 2 6 6-1-4 5 4 5-6-1-3 5-2-6-6-1 5-3Z" fill="currentColor"/></g>`,
  5: `<g ${L}><path d="M6 12h36M6 12v7M42 12v7M13 27v12M20 24v15M28 24v15M35 27v12M10 19h28"/></g>`,
  6: `<g ${L}><circle cx="24" cy="26" r="9"/><path d="M24 17v18M15 26h18M8 26H4M44 26h-4M18 9c0-3 3-3 3-6M27 9c0-3 3-3 3-6"/><path d="M8 20v12M40 20v12"/></g>`,
  7: `<g ${L}><circle cx="21" cy="27" r="14"/><path d="m23 18-7 10h9l-5 9M35 27h5v-9M37 14h6"/></g>`,
  8: `<g ${L}><circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="9"/><path d="M24 24 36 11"/><circle cx="16" cy="19" r="1.6" fill="currentColor"/></g>`,
  9: `<g ${L}><path d="M24 5 40 11v12c0 10-7 16-16 20C15 39 8 33 8 23V11Z"/><path d="M15 24c3-4 6-4 9 0s6 4 9 0"/></g>`,
  10: `<g ${L}><path d="M4 18c4-10 8-10 12 0s8 10 12 0 8-10 12 0M8 34c3-7 5-7 8 0s5 7 8 0 5-7 8 0 5 7 8 0"/></g>`,
  11: `<g ${L}><path d="M8 34 28 14M12 38l20-20M8 34l4 4M28 14l4 4"/><path d="M36 8c4 1 5 4 5 7M34 31h8v8M42 31l-9 9"/></g>`,
};
export const toolIcon = (id) => svg('0 0 48 48', tools[id], 'tool-ico');
export const probeIcon = svg('0 0 48 48', `<g ${L}><path d="M14 6v10M34 6v10M14 16c0 8 4 11 10 11s10-3 10-11M24 27v15M18 42h12"/><circle cx="14" cy="6" r="2" fill="currentColor"/><circle cx="34" cy="6" r="2" fill="currentColor"/></g>`, 'tool-ico');

// ---------- interface ----------
export const gear = (() => {
  let d = '';
  for (let i = 0; i < 8; i++) d += `<rect x="21" y="3" width="6" height="10" rx="2" transform="rotate(${i * 45} 24 24)"/>`;
  return svg('0 0 48 48', `<g fill="currentColor">${d}<path fill-rule="evenodd" d="M24 10a14 14 0 1 0 0 28 14 14 0 0 0 0-28Zm0 8a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z"/></g>`, 'ico');
})();
export const bulb = svg('0 0 48 48', `<g ${L}><path d="M17 33c-5-4-7-8-7-13a14 14 0 0 1 28 0c0 5-2 9-7 13v3H17ZM19 43h10"/></g>`, 'ico');
export const lockIcon = svg('0 0 24 24', `<path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="currentColor"/>`, 'lock');

/** Illustration de l'accueil : la station et son réacteur aux douze ports. */
export const station = (() => {
  let ports = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const x = 180 + Math.cos(a) * 58, y = 150 + Math.sin(a) * 58;
    const c = i === 7 ? '#e4402f' : i === 2 || i === 9 ? '#f5b81c' : '#3b8fd6';
    const x2 = 180 + Math.cos(a) * 128, y2 = 150 + Math.sin(a) * 104;
    ports += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}Q${(180 + Math.cos(a + 0.35) * 100).toFixed(1)} ${(150 + Math.sin(a + 0.35) * 88).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="#eaf4f0"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${c}"/>`;
  }
  return svg('0 0 360 300', `
    <path d="M0 262c40-16 70-6 110-14s70-22 120-12 80 4 130-8v72H0Z" fill="#072126"/>
    <path d="M118 246l-16 34M242 246l16 34M180 262v22" stroke="#05181c" stroke-width="12" stroke-linecap="round"/>
    ${ports}
    <circle cx="180" cy="150" r="76" fill="none" stroke="#05181c" stroke-width="6" opacity=".35"/>
    <circle cx="180" cy="150" r="44" fill="#05181c"/><circle cx="180" cy="150" r="37" fill="#ff8fb1"/>
    <text x="180" y="166" text-anchor="middle" font-family="Dela Gothic One" font-size="40" fill="#05181c">12</text>
    <g fill="none" stroke="#bfe9e4" stroke-width="3"><circle cx="44" cy="96" r="7"/><circle cx="58" cy="66" r="4"/><circle cx="318" cy="70" r="9"/><circle cx="304" cy="40" r="4"/><circle cx="40" cy="40" r="3"/></g>`, 'station');
})();
