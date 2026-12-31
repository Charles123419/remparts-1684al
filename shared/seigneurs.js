// Les seigneurs : des châteaux joués par l'ordinateur, posés sur la carte pour qu'elle soit vivante.
// Certains sont très faibles, d'autres terribles. De temps en temps, l'un d'eux marche sur le château d'un joueur.
// Pour jouer sans eux : BOTS=0 (voir README).
import { TYPES, UNITS, CASTLES, count, defenders, freeArms, autoPost } from './rules.js';
import { MODELES, TAILLE, PAS, garnir, cabane } from './plan.js';

const MIN = 60e3;
export const RANGS = { nul: { name: 'Facile', desc: 'Il tient à peine son épée.' }, moyen: { name: 'Moyen', desc: 'Un vrai adversaire.' }, fort: { name: 'Redoutable', desc: 'Viens avec une grande armée.' } };
const NOMS = {
  nul: ['Gontran Petit-Bras', 'Sire Raplapla', 'Bébert la Tremblote', 'Dame Paresse', 'Le Duc Tout-Mou', 'Gaston Sans-Culotte', 'Comte Ronflard', 'Messire Oups', 'Fulbert Patate', 'Baronne Zut', 'Sire Trébuche', 'Odilon le Perdu'],
  moyen: ['Capitaine Mireille', 'Baron de Brisac', 'Ysabeau la Brave', 'Sieur Thibault', 'Comte de Valmont', 'Dame Guenièvre', 'Le Borgne', 'Hugues de Pierrefeu', 'Marquis d’Orsac', 'Perrine Flèche-Vive', 'Sergent Tonnelle', 'Raoul de Montfort'],
  fort: ['L’Ogre de Fer', 'La Reine Noire', 'Général Tonnerre', 'Comte Sans-Pitié', 'Barbe-de-Feu', 'Le Roi Sanglier', 'Duchesse Tempête', 'Le Connétable', 'Maréchal Granit', 'La Louve Rouge']
};
const h = (n, k) => { n = Math.imul(n * 31 + k * 977 + 7, 0x9E3779B1); n ^= n >>> 15; n = Math.imul(n, 0x85EBCA6B); n ^= n >>> 13; n = Math.imul(n, 0xC2B2AE35); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const PARTS = { nul: { soldat: .7, mousquetaire: .3 }, moyen: { soldat: .42, mousquetaire: .3, grenadier: .06, sapeur: .06, cavalier: .1, garde: .04, canon: .02 }, fort: { soldat: .24, mousquetaire: .24, garde: .16, grenadier: .08, sapeur: .06, cavalier: .1, tireur: .06, canon: .04, mortier: .02 } };
/** Joueurs et ordinateurs réunis, la carte garde ce nombre de châteaux : chaque joueur qui arrive prend la place d'un ordinateur. */
export const PLACES = 18;
/** Un joueur absent depuis plus longtemps laisse sa place à un ordinateur. Son château est gardé, il le retrouve en revenant. */
export const ABSENCE = 3 * 24 * 60 * MIN;
/** Fiche d'un seigneur : toujours la même pour un même emplacement. */
function fiche(i) {
  const q = h(i, 2), rang = i === 2 ? 'nul' : i === 5 ? 'moyen' : i === 8 ? 'fort' : q < .38 ? 'nul' : q < .75 ? 'moyen' : 'fort', a = h(i, 3), b = h(i, 4), castle = rang === 'nul' ? 1 : rang === 'moyen' ? 2 + (a > .55) : a > .6 ? 5 : 4, n = TAILLE[castle] / PAS; let P;
  if (rang === 'nul') { P = b < .5 ? cabane() : MODELES.octogone.f(5, 'b'); P.tours = P.tours.slice(0, b < .35 ? 0 : 1).map(t => [t[0], t[1], 'b']); if (b < .3) { const w = P.murs.pop(); if (w[3] > 2) P.murs.push([w[0], w[1], w[2], 2, 'b']); } }   // il a oublié un bout de mur
  else if (rang === 'moyen') { P = MODELES[b < .4 ? 'carre' : b < .75 ? 'octogone' : 'avantcour'].f(n, a < .3 ? 'b' : 'p'); P.fosse = b > .5 ? 1 : 0; }
  else { P = MODELES[castle === 5 || b < .5 ? 'double' : b < .8 ? 'avantcour' : 'octogone'].f(n, 'p'); P.fosse = b > .6 ? 3 : 2; }
  P.portes[0][3] = rang === 'nul' ? 'b' : 'p'; garnir(P, castle, { nul: ['boulangerie', 'maison', 'epouvantail'], moyen: ['boulangerie', 'maison', 'maison', 'puits', 'moulin'], fort: ['boulangerie', 'maison', 'maison', 'maison', 'chapelle', 'forge'] }[rang], i);
  return { rang, castle, plan: P, taille: rang === 'nul' ? 4 + Math.floor(a * 6) : Math.round(CASTLES[castle].cap * (rang === 'moyen' ? .5 + b * .25 : .75 + a * .2)), train: { nul: 1, moyen: 2, fort: 4 }[rang] };
}

export const seigneurs = {
  fillBots() {
    if (!this.bots) return; const all = Object.values(this.p), used = new Set(all.filter(p => !p.dort).map(p => p.slot)), la = all.filter(p => p.bot === 'seigneur'), n = { nul: 0, moyen: 0, fort: 0 };
    let manque = (this.bots.places ?? PLACES) - la.length - all.filter(p => !p.npc && !p.dort && p.bot !== 'seigneur').length;
    if (manque < 0) for (const p of la.sort((a, b) => b.slot - a.slot)) if (manque < 0 && this.libre(p)) { this.partir(p); manque++; }
    for (let i = 0; manque > 0; i++) if (!this.isNpcSlot(i)) {
      const F = fiche(i), k = n[F.rang]++, L = NOMS[F.rang]; if (used.has(i)) continue; manque--;
      const T = ['gueules', 'azur', 'sinople', 'pourpre', 'tenne', 'ciel', 'sanguine'], C = { nul: ['coeur', 'etoile', 'rien', 'chene'], moyen: ['lion', 'cheval', 'chateau', 'epees'], fort: ['crane', 'dragon', 'aigle', 'loup'] }[F.rang], a = F.rang === 'fort' ? 'sable' : T[Math.floor(h(i, 5) * 7)];
      const p = { id: 'bot' + i, bot: 'seigneur', rang: F.rang, name: L[k % L.length] + (k >= L.length ? ' ' + 'I'.repeat(Math.floor(k / L.length) + 1) : ''), slot: i, ...this.slotPos(i), v: 5, castle: F.castle, plan: F.plan, stock: 0, four: 9, color: { nul: '#8f8a80', moyen: ['#1d6f7c', '#55602a', '#7e2146', '#b8531f'][i % 4], fort: '#2a2826' }[F.rang],
        flag: { p: ['plein', 'croix', 'parti', 'chevron', 'fasce', 'bordure', 'losanges'][Math.floor(h(i, 6) * 7)], a, b: F.rang === 'fort' ? ['gueules', 'sanguine', 'pourpre'][i % 3] : 'argent', c: C[Math.floor(h(i, 7) * 4)], t: F.rang === 'fort' ? 'argent' : 'or' }, glory: { nul: 2, moyen: 18, fort: 60 }[F.rang] + Math.floor(h(i, 8) * 20), pts: 0, total: 0, best: 0, owned: [], friends: [], log: [], block: { start: 0, n: 0 }, shieldUntil: 0, created: this.now() };
      p.total = p.glory * 6; this.lever(p); this.p[p.id] = p; this.put(p);
    }
  },
  /** Un seigneur peut-il quitter la carte ? Pas au milieu d'une bataille, ni s'il marche sur quelqu'un. */
  libre(p) { return !this.besieged(p.id) && !this.attackOf(p.id) && !Object.values(this.p).some(o => o.menace?.by === p.id) && !Object.values(this.rallies).some(r => r.target === p.id); },
  partir(p) { delete this.p[p.id]; this.save('p:' + p.id, null); },
  /** La place la plus proche du centre : vide, ou tenue par un ordinateur qui s'en va. Les vrais joueurs sont donc voisins. */
  prendrePlace() {
    const by = new Map(Object.values(this.p).filter(p => !p.dort).map(p => [p.slot, p])); let i = 0;
    for (; ; i++) { if (this.isNpcSlot(i)) continue; const q = by.get(i); if (!q) break; if (q.bot === 'seigneur' && this.libre(q)) { this.partir(q); break; } } return i;
  },
  /** Le joueur est là : on note l'heure, et on lui rend sa place s'il était parti longtemps. */
  voir(id) {
    const p = this.p[id], now = this.now(); if (!p || p.npc || p.bot) return; const dort = p.dort; if (!dort && now - (p.vu || 0) < 10 * MIN) return; p.vu = now;
    if (dort) { delete p.dort; const slot = this.prendrePlace(); Object.assign(p, { slot }, this.slotPos(slot)); p.shieldUntil = Math.max(p.shieldUntil, now + 20 * MIN); delete p.raidAt; if (p.clan) p.voyage = 1; } this.put(p);
    if (dort) { this.fillNpcs(); this.fillBots(); this.emit(null, { t: 'carte', qui: { id, name: p.name } }); }
  },
  /** Range les châteaux des joueurs partis depuis longtemps : un ordinateur prend leur place. */
  ranger() {
    if (!this.bots) return; const now = this.now(); let n = 0;
    for (const p of Object.values(this.p)) if (!p.npc && !p.bot && !p.dort) { if (!p.vu) { p.vu = now; this.put(p); } if (this.present(p.id)) this.voir(p.id); else if (now - p.vu > ABSENCE && !this.besieged(p.id) && !this.attackOf(p.id) && !this.rallyOf(p.id) && !Object.values(this.rallies).some(r => r.target === p.id)) { p.dort = 1; delete p.menace; this.put(p); n++; } }
    const k = Object.keys(this.p).length; this.fillBots(); if (n || k !== Object.keys(this.p).length) this.emit(null, { t: 'carte' });
  },
  /** Remplit la garnison et le coffre d'un seigneur. */
  lever(p) {
    const F = fiche(p.slot), r = p.rang, t = F.taille, home = { rempart: {}, porte: {}, donjon: {} }; p.army = {}; p.train = Object.fromEntries(TYPES.map(k => [k, F.train + (r === 'fort' && p.castle === 5 ? 1 : 0)])); p.arms = { ...freeArms(), ...(r === 'moyen' && { soldat: 'hallebarde' }), ...(r === 'fort' && { soldat: 'epee', mousquetaire: 'baionnette', garde: 'espadon', cavalier: 'lance' }) };
    for (const k in PARTS[r]) { const n = Math.round(PARTS[r][k] * t); if (!n) continue; p.army[k] = n; const q = r === 'nul' ? n : Math.ceil(n * .75); home[autoPost(k)][k] = q; if (autoPost(k) === 'porte' && q > 6) { home.porte[k] = Math.ceil(q * .65); home.donjon[k] = q - home.porte[k]; } }
    p.defense = home; p.pts = Math.round({ nul: 14, moyen: 50, fort: 150 }[r] * (.8 + h(p.slot, 9) * .4));
  },
  /** Après une bataille, un seigneur battu se relève quand sa protection se termine. */
  apres(b, o, win) { if (o.bot === 'seigneur' && win) o.relever = 1; const a = this.p[b.att]; if (a?.bot === 'seigneur') a.relever = 1; },
  /** Le seigneur en marche vers ce joueur, s'il y en a un. */
  menaceOn(id) { const m = this.p[id].menace, q = m && this.p[m.by]; return q ? { by: q.id, name: q.name, rang: q.rang, at: m.at, n: count(m.groups.reduce((o, g) => { for (const t in g.n) o[t] = (o[t] || 0) + g.n[t]; return o; }, {})) } : null; },
  /** Une armée à la mesure de la cible : tantôt trop petite, tantôt trop forte. */
  colonne(p, o) {
    const d = defenders(o.defense), cost = (n, tr) => TYPES.reduce((s, t) => s + (n[t] || 0) * UNITS[t].cost * (1 + .15 * ((tr?.[t] || 1) - 1)), 0), k = { nul: .35 + this.rand() * .5, moyen: .95 + this.rand() * .75, fort: 1.3 + this.rand() * 1 }[p.rang];
    const goal = Math.max(p.rang === 'nul' ? 18 : 40, (cost(d, o.train) + this.guests(o.id).reduce((s, g) => s + cost(g.n, g.p.train), 0) + 14 * o.castle) * k), P = PARTS[p.rang], one = Object.keys(P).reduce((s, t) => s + P[t] * UNITS[t].cost, 0) * (1 + .15 * (p.train.soldat - 1)), n = {}, tot = Math.min(CASTLES[p.castle].cap, Math.max(3, Math.round(goal / one)));
    let left = tot; for (const t in P) { const q = Math.min(left, Math.round(P[t] * tot)); if (q) { n[t] = q; left -= q; } } if (left) n.soldat = (n.soldat || 0) + left; if (p.rang !== 'nul' && !n.sapeur) n.sapeur = 1;
    const by = [{}, {}, {}]; for (const t in n) by[UNITS[t].big ? 2 : UNITS[t].ranged && t !== 'grenadier' ? 1 : 0][t] = n[t]; const S = Object.keys({ sud: 1, est: 1, ouest: 1, nord: 1 }), s = this.rand() < .7 ? 'sud' : S[Math.floor(this.rand() * 4)]; const L = by.filter(x => count(x)).map(x => ({ side: s, n: x })), a = L.find(g => Object.keys(g.n).some(t => !UNITS[t].mount && !UNITS[t].big)) || L[0]; a.e = { nul: 1, moyen: 2, fort: 4 }[p.rang]; if (p.rang !== 'nul') a.n.belier = p.rang === 'fort' ? 2 : 1; return L;   // de quoi entrer : échelles, et un bélier pour les plus forts
  },
  /** Vie des seigneurs, une fois par seconde. */
  vivre(now) {
    if (!this.bots) return; if (now - (this.rangeAt || 0) > MIN) { this.rangeAt = now; this.ranger(); } const { every = [60, 150], notice = 3, first = 20 } = this.bots, all = Object.values(this.p);
    for (const p of all) if (p.bot === 'seigneur' && p.relever && p.shieldUntil < now && !this.besieged(p.id) && !this.attackOf(p.id)) { delete p.relever; this.lever(p); this.put(p); }
    for (const p of all) if (!p.npc && !p.bot && !p.dort) {
      if (p.menace) { if (now >= p.menace.at) this.arriver(p); continue; }
      p.raidAt ??= now + first * MIN; if (now < p.raidAt) continue; const wait = () => { p.raidAt = now + (every[0] + this.rand() * (every[1] - every[0])) * MIN; };
      if (p.shieldUntil > now + notice * MIN || this.besieged(p.id) || this.attackOf(p.id)?.live) { p.raidAt = now + (1 + this.rand() * 2) * MIN; continue; }   // protégé : ils attendent
      const q = this.rand(), want = q < .4 ? 'nul' : q < .8 ? 'moyen' : 'fort', L = all.filter(b => b.bot === 'seigneur' && b.rang === want && !this.besieged(b.id) && !this.attackOf(b.id) && !all.some(o => o.menace?.by === b.id)).sort((a, b) => (a.x - p.x) ** 2 + (a.z - p.z) ** 2 - (b.x - p.x) ** 2 - (b.z - p.z) ** 2).slice(0, 4);
      wait(); if (!L.length) continue; const b = L[Math.floor(this.rand() * L.length)]; p.menace = { by: b.id, at: now + notice * MIN, groups: this.colonne(b, p) }; this.put(p);
      this.emit(p.id, { t: 'alerte', msg: `${b.name} marche sur ton château ! Fais 5 pompes pour lever ton bouclier, ou prépare ta défense.`, menace: 1 }); this.emit(p.id, { t: 'carte' });
    }
  },
  arriver(p) {
    const m = p.menace, b = this.p[m.by]; delete p.menace; this.put(p); this.emit(p.id, { t: 'carte' }); if (!b) return; if (this.besieged(p.id) || this.besieged(b.id)) return;
    if (p.shieldUntil > this.now()) { this.emit(p.id, { t: 'alerte', msg: `${b.name} a vu ton bouclier et fait demi-tour.`, good: true }); return; }
    const n = {}; for (const g of m.groups) for (const t in g.n) n[t] = (n[t] || 0) + g.n[t]; const d = defenders(b.defense); for (const t in n) b.army[t] = Math.max(b.army[t] || 0, (d[t] || 0) + n[t]); this.put(b); this.raid(b, p, m.groups);
  }
};

