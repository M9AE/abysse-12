// Sauvegarde locale (réglages, partie en cours, bilan).
const read = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

export const settings = read('a12.settings', { players: 4, help: 1, think: 1, pace: 1, vibrate: true });
export const saveSettings = () => write('a12.settings', settings);
export const stats = read('a12.stats', { 4: { win: 0, lose: 0 }, 5: { win: 0, lose: 0 }, captain: 0 });
export const saveStats = () => write('a12.stats', stats);

export const saveGame = (g) => { try { if (g && !g.over) localStorage.setItem('a12.game', JSON.stringify(g)); else localStorage.removeItem('a12.game'); } catch { /* idem */ } };
export const loadGame = () => { try { const g = JSON.parse(localStorage.getItem('a12.game')); return g && g.tiles && g.pub ? g : null; } catch { return null; } };
