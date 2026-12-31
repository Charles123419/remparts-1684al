// Démo solo seulement : des compagnons et un clan rival joués par l'ordinateur.
// Ils passent par les mêmes règles que les vrais joueurs. Jamais chargé par le serveur en ligne.
import { CASTLES, CASTLE_MAX, CLAN, UNITS, TYPES, count, defenders, autoPost } from './rules.js';
import { MODELES, TAILLE, PAS, garnir } from './plan.js';

const S = 1000, MIN = 60 * S;
const AMIS = [['Jeanne', 'croix', 'azur', 'argent', 'lys', 'or'], ['Martin', 'parti', 'sinople', 'or', 'ours', 'sable'], ['Aliénor', 'chevron', 'pourpre', 'argent', 'soleil', 'or'], ['Colin', 'bande', 'gueules', 'or', 'lion', 'argent']];
const RIVAUX = [['Baron Corvin', 'coupe', 'sable', 'argent', 'aigle', 'or'], ['Dame Isaure', 'sautoir', 'sable', 'pourpre', 'couronne', 'or'], ['Gautier', 'fasce', 'sable', 'or', 'loup', 'argent'], ['Ysengrin', 'pal', 'sable', 'gueules', 'crane', 'argent']];
const PARTS = { soldat: .34, mousquetaire: .28, sapeur: .07, grenadier: .08, cavalier: .11, canon: .05, garde: .07 };
const DIT = [
  [/renfort|aide|secours|d[ée]fen/i, ['J’envoie des soldats chez toi !', 'Mes mousquetaires arrivent.'], 'aide'],
  [/attaq|assaut|bataille|guerre/i, ['Appelle le clan à l’assaut depuis la carte, je te suis !', 'Mes canons sont prêts. Choisis la cible !', 'Donne le départ quand tu veux.']],
  [/bonjour|salut|coucou|hello|yo\b/i, ['Salut !', 'Bonjour capitaine !', 'Salut ! On attaque qui ?']],
  [/pompe|tr[ée]sor|don/i, ['Quand tu donnes au trésor, je donne aussi.', 'Encore quelques pompes et on agrandit la forteresse !']],
  [/merci|bravo|bien jou/i, ['Avec plaisir !', 'On forme une bonne équipe.']],
  [/./, ['Bien dit !', 'D’accord avec toi.', 'Je surveille la carte.', 'Compte sur moi.']]];

export class Bots {
  constructor(g, me) { this.g = g; this.me = me; this.todo = []; this.last = 0; this.keys = {}; this.t0 = g.now(); this.setup(); }
  pick(a) { return a[Math.floor(this.g.rand() * a.length)]; }
  in(ms, key, f) { if (key && this.keys[key]) return; if (key) this.keys[key] = 1; this.todo.push({ at: this.g.now() + ms, key, f }); }
  all(k) { return Object.values(this.g.p).filter(p => p.bot === k); }
  setup() {
    const g = this.g; if (this.all('ami').length) return; const make = ([name, p, a, b, c, t], bot) => { const q = g.addPlayer(name); Object.assign(q, { bot, flag: { p, a, b, c, t }, shieldUntil: 0, pts: 60, voyage: 1 }); return q; };
    for (const a of AMIS) this.arm(make(a, 'ami')); const R = RIVAUX.map(a => make(a, 'rival')); R.forEach((p, i) => { p.castle = [3, 2, 2, 1][i]; this.arm(p); });
    g.createClan(R[0].id, { name: 'Les Spectres', tag: 'SPEC', devise: 'La nuit est à nous', flag: { p: 'pal', a: 'sable', b: 'sanguine', c: 'aigle', t: 'argent' }, open: true }); const c = g.clanOf(R[0].id); for (const p of R.slice(1)) g.askClan(p.id, c.id);
    c.open = false; c.chest = 100; g.buildFort(R[0].id); g.fortOf(c).shieldUntil = 0; for (const p of R) { try { g.moveNear(p.id); } catch {} p.glory = 20 + Math.floor(g.rand() * 30); g.put(p); } g.putC(c);
  }
  /** Garnison et armée d'un compagnon, à la taille de son château. */
  arm(p) {
    const g = this.g, me = g.p[this.me]; if (g.attackOf(p.id) || g.rallyOf(p.id)) return; const goal = Math.min(CASTLE_MAX, me.castle + (p.bot === 'ami' ? 0 : [1, 0, 0, -1][this.all('rival').indexOf(p)] ?? 0)); if (p.castle < goal && !g.besieged(p.id)) p.castle = Math.max(1, goal);
    if (p.bati !== p.castle) { p.bati = p.castle; const k = (this.all(p.bot).indexOf(p) + 4) % 4, n = TAILLE[p.castle] / PAS; p.plan = MODELES[['carre', 'octogone', 'avantcour', n > 7 ? 'double' : 'carre'][k]].f(n, 'p'); p.plan.fosse = Math.min(3, p.castle - 1); garnir(p.plan, p.castle, ['boulangerie', 'maison', 'puits', 'maison', 'nichoir'], k + 3); }
    const cap = Math.floor(CASTLES[p.castle].cap * .8), home = { rempart: {}, porte: {}, donjon: {} }, away = g.awayTroops(p.id); p.army = {};
    for (const t of TYPES) { const n = Math.round((PARTS[t] || 0) * cap); if (!n || (UNITS[t].castle || 1) > p.castle) continue; const h = Math.floor(n * .4); p.army[t] = n + (away[t] || 0); if (h) home[autoPost(t)][t] = h; }
    p.army.belier = 1 + (p.castle > 3) + (away.belier || 0); p.echelles = 2 + p.castle * 2; p.defense = home; for (const t of TYPES) p.train[t] = Math.max(p.train[t], Math.min(5, p.castle)); g.put(p);
  }
  free(p, k = 1) { const g = this.g, d = defenders(p.defense), a = g.awayTroops(p.id), o = {}; for (const t of TYPES) { const n = Math.floor(((p.army[t] || 0) - (d[t] || 0) - (a[t] || 0)) * k); if (n > 0) o[t] = n; } return o; }
  /** Trois bataillons : la mêlée, les tireurs, l'artillerie. */
  groups(p, k) { const n = this.free(p, k), by = [{}, {}, {}]; for (const t in n) by[t === 'belier' ? 0 : UNITS[t].big ? 2 : UNITS[t].ranged && t !== 'grenadier' ? 1 : 0][t] = n[t]; const L = by.filter(x => count(x)).map(x => ({ side: 'sud', n: x })), e = Math.max(0, (p.echelles || 0) - this.g.laddersOut(p.id)); if (L[0] && e) L[0].e = Math.min(e, 6); return L; }
  say(p, txt) { try { this.g.chat(p.id, txt); } catch {} }
  tick() {
    const g = this.g, now = g.now(); if (now - this.last < 500) return; this.last = now;
    for (const j of this.todo.splice(0)) if (j.at > now) this.todo.push(j); else { delete this.keys[j.key]; try { j.f(); } catch { /* la situation a changé entre-temps */ } }
    const c = g.clanOf(this.me), A = this.all('ami'), rival = g.clanOf(this.all('rival')[0]?.id); if (rival) this.rival(rival, c);
    if (!c) { for (const p of A) if (p.clan) this.in(20 * S, 'part' + p.id, () => { if (!g.clanOf(this.me)) g.leaveClan(p.id); }); return; }
    A.forEach((p, i) => { if (!p.clan && p.was !== c.id && !c.asks[p.id]) { if (c.invites?.[p.id]) this.in(2 * S, 'va' + p.id, () => this.enter(p, c)); else if (c.open || !p.asked) this.in((4 + i * 7) * S, 'va' + p.id, () => this.enter(p, c)); } if (p.clan === c.id && !p.near) { p.near = 1; this.in(4 * S, 'dem' + p.id, () => g.moveNear(p.id)); } });
    const mates = A.filter(p => p.clan === c.id); if (!mates.length) return; this.ally(c, mates, now);
  }
  enter(p, c) { const g = this.g; if (p.clan || !g.clans[c.id]) return; p.asked = 1; g.askClan(p.id, c.id); if (p.clan) { p.was = c.id; this.arm(p); this.in(2 * S, null, () => this.say(p, this.pick(['Salut tout le monde !', 'Merci de m’accueillir !', 'Prêt à défendre notre drapeau !', 'On bâtit une forteresse ?']))); } }
  ally(c, M, now) {
    const g = this.g, me = this.me;
    // ils donnent quand tu donnes
    const given = c.members[me].given; if (this.given === undefined || this.cid !== c.id) { this.given = given; this.cid = c.id; } if (given > this.given) { const n = Math.ceil((given - this.given) * .4); this.given = given; for (const [i, p] of M.slice().sort(() => g.rand() - .5).slice(0, 2).entries()) this.in((3 + i * 4) * S, null, () => { p.pts += n; g.give(p.id, n); }); }
    // ils répondent au conseil
    const w = c.chat.filter(m => m.by === me).at(-1); if (this.word === undefined) this.word = w?.id ?? null; if (w && w.id !== this.word) { this.word = w.id; const [, L, k] = DIT.find(d => d[0].test(w.txt)) || []; if (L) { const p = this.pick(M); this.in(2500, null, () => { this.say(p, this.pick(L)); if (k === 'aide') this.help(p); }); } }
    if (!g.guests(me).length) this.in(70 * S, 'aide', () => this.help(this.pick(M)));
    // assauts : ils rejoignent les tiens, et en proposent
    const R = Object.values(g.rallies).filter(r => r.clan === c.id);
    for (const r of R) M.forEach((p, i) => { if (g.rallyOf(p.id) || r.parts.length >= CLAN.parts) return; this.in((3 + i * 3) * S, 'rej' + r.id + p.id, () => { if (g.rallies[r.id]) { this.arm(p); g.joinRally(p.id, r.id, this.groups(p, 1)); } }); });
    const mine = R.find(r => g.p[r.by].bot); if (mine) { const j = mine.parts.some(q => q.id === me); this.in((j ? 12 : 150) * S, (j ? 'go' : 'seul') + mine.id, () => g.launch(mine.by, mine.id)); }
    else if (!R.length && !g.lives().length) this.in((4 + g.rand() * 4) * MIN, 'appel', () => { if (Object.values(g.rallies).some(r => r.clan === c.id) || g.lives().length) return; const p = this.pick(M), lvl = g.p[me].castle, t = Object.values(g.p).filter(q => q.npc && !q.fort && q.castle <= lvl && !g.refuseTarget(p.id, q)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (!t) return; this.arm(p); g.startRally(p.id, t.id, this.groups(p, 1)); });
  }
  help(p) { const g = this.g, o = g.p[this.me]; if (p.clan !== o.clan || g.besieged(o.id)) return; this.arm(p); const room = g.guestRoom(o) - g.guests(o.id).reduce((n, q) => n + count(q.n), 0), k = Math.min(room, 3 + p.castle * 2), old = p.aid?.find(a => a.to === o.id)?.n.mousquetaire || 0, can = (p.army.mousquetaire || 0) - (p.defense.rempart.mousquetaire || 0) - (g.awayTroops(p.id).mousquetaire || 0); const n = Math.min(k, can); if (n > 0) g.sendAid(p.id, o.id, { mousquetaire: old + n }); }
  rival(R, c) {
    const g = this.g, B = this.all('rival'), chef = B.find(p => R.members[p.id]?.role === 'chef'); if (!chef) return;
    if (R.asks[this.me]) this.in(3 * S, 'non', () => { g.answerAsk(chef.id, this.me, false); g.emit(this.me, { t: 'alerte', msg: 'Le baron Corvin refuse. Fonde ton propre clan pour le défier !' }); });
    if (!c) return; const W = Object.values(g.wars), w = W.find(w => w.state !== 'fini' && (w.a === R.id || w.b === R.id));
    if (w?.state === 'defi' && w.b === R.id) this.in(3 * S, 'oui', () => g.answerWar(chef.id, w.id, true)); if (!w && c.fort) this.in(5 * MIN, 'defi', () => { if (!Object.values(g.wars).some(w => w.state !== 'fini')) g.defy(chef.id, c.id); });
    if (w?.state !== 'guerre') return; this.in((this.hit ? 4 + g.rand() * 3 : 1.5) * MIN, 'raid', () => this.raid(R, c, B));
  }
  /** Pendant une guerre, le clan rival attaque : la bataille se regarde en direct. */
  raid(R, c, B) {
    const g = this.g; this.hit = 1; if (g.lives().length) return; const T = Object.keys(c.members).map(id => g.p[id]).filter(o => !g.refuseTarget(B[0].id, o)); if (!T.length) return; const o = this.pick(T), n = count(defenders(o.defense)) + g.guests(o.id).reduce((n, q) => n + count(q.n), 0), F = B.filter(p => p.clan === R.id && !g.attackOf(p.id)).slice(0, 3); for (const p of F) this.arm(p);
    const tot = F.reduce((q, p) => q + count(this.free(p)), 0), k = Math.min(1, Math.max(.35, n * 1.15 / Math.max(1, tot))), [a, ...L] = F; g.startRally(a.id, o.id, this.groups(a, k)); const r = g.rallyOf(a.id); for (const p of L) g.joinRally(p.id, r.id, this.groups(p, k)); g.launch(a.id, r.id);
  }
}
