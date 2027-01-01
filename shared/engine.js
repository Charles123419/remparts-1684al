// Le monde du jeu : joueurs, armées, protections, attaques. Aucune dépendance (ni réseau, ni disque) :
// le serveur s'en sert pour tout le monde, et la démo solo s'en sert dans le navigateur.
import { PROTECT_REPS, PROTECT_MS, NPC_TRUCE_MS, LOOT_SHARE, LOOT_MAX, WOUNDED, MAX_GROUPS, START, UNITS, TYPES, ARMS, TRAIN_COST, CASTLES, POSTS, POST_KEYS, COLORS, SAVOIRS, CLAN, CASTLE_MAX, FOURS, FOUR_MAX, MATERIAUX, ECHELLE, MAX_BELIERS, hommes, fourPour, freeArms, cleanFlag, defaultFlag, count, defenders, power } from './rules.js';
import { replay, MAX_TICKS, ORDER_KINDS } from './sim.js';
import { GameError, no, int, type } from './base.js';
import { clans } from './clans.js';
import { seigneurs } from './seigneurs.js';
import { depart, ancien, verifier, prix } from './plan.js';
import { avance } from './missions.js';
export { GameError };

const ones = () => Object.fromEntries(TYPES.map(t => [t, 1]));

const BATTLE_TIMEOUT = 15 * 60 * 1000, MAX_ORDERS = 1500, LOG_MAX = 20;
const VERSION = 5, REGLES = 7, MAX_FRIENDS = 60;
const BRIGANDS = ['Fort des Corbeaux', 'Camp du Loup Gris', 'Tour du Gué', 'Fort de la Main Noire', 'Nid du Vautour', 'Moulin Brûlé', 'Fort du Vieux Chêne', 'Repaire du Borgne', 'Bastide des Ronces', 'Fort du Pendu', 'Butte aux Renards', 'Château de Rouillé'];

// ---- Carte : les châteaux sont posés en spirale sur une grille hexagonale un peu irrégulière ----
export const CELL = 135;
function hash(n) { n = Math.imul(n ^ 0x9E3779B9, 0x85EBCA6B); n ^= n >>> 13; n = Math.imul(n, 0xC2B2AE35); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
export function slotPos(i) {
  let q = 0, r = 0;
  if (i > 0) {
    let ring = 1, k = i - 1; while (k >= ring * 6) { k -= ring * 6; ring++; }
    const D = [[0, -1], [-1, 0], [-1, 1], [0, 1], [1, 0], [1, -1]]; q = ring; r = 0;
    for (let s = 0; s < k; s++) { const d = D[Math.floor(s / ring)]; q += d[0]; r += d[1]; }
  }
  return { x: Math.round((q + r / 2) * CELL + (hash(i * 2 + 1) - .5) * 40), z: Math.round(r * CELL * .866 + (hash(i * 2 + 2) - .5) * 40) };
}
const isNpcSlot = i => i % 3 === 1;   // un emplacement sur trois est un fort de brigands

export class Game {
  /** io.save(key, valueOrNull) est appelé à chaque changement ; io.emit(who|null, message) prévient les joueurs. */
  constructor({ data = {}, save = () => {}, emit = () => {}, now = Date.now, rand = Math.random, bots = null } = {}) {
    this.bots = bots;
    this.p = {}; this.battles = {}; this.save = save; this.emit = emit; this.now = now; this.rand = rand; this.sessions = {}; this.clans = {}; this.rallies = {}; this.wars = {}; this.sims = {}; this.talk = {}; this.online = () => true; this.present = () => false;
    this.slotPos = slotPos; this.isNpcSlot = isNpcSlot; const kinds = { p: this.p, b: this.battles, c: this.clans, r: this.rallies, w: this.wars };
    for (const [k, v] of Object.entries(data)) if (k[1] === ':' && kinds[k[0]]) kinds[k[0]][v.id] = v;
    this.upgradeSaves(); this.fillNpcs(); this.fillBots();
  }
  /** Les parties commencées avec une ancienne version du jeu continuent, avec un renfort en cadeau. */
  upgradeSaves() {
    for (const b of Object.values(this.battles)) if (!(b.setup.v >= 2)) { delete this.battles[b.id]; this.save('b:' + b.id, null); }
    for (const p of Object.values(this.p)) if (p.v !== VERSION) {
      const v = p.v || 1; p.v = VERSION; if (v < 2) this.fromV1(p); if (!p.npc) { p.plan ??= ancien(p.castle); p.stock ??= 0; p.four ??= fourPour(count(p.army)); if (v < 5 && !p.bot) p.echelles ??= 2; } this.put(p);
    }
  }
  fromV1(p) {
    {
       Object.assign(p, slotPos(p.slot)); p.flag = cleanFlag(p.flag) || defaultFlag(p.slot);
      if (p.fort) {} else if (p.npc) this.garrisonNpc(p);
      else {
        p.train = { ...ones(), ...p.train }; p.arms = { ...freeArms(), ...p.arms }; p.owned ??= []; p.friends ??= []; p.log = (p.log || []).map(({ b, ...e }) => e);
        for (const t of ['soldat', 'mousquetaire', 'tambour']) for (const [q, d] of Object.entries(START.defense)) { const n = Math.min(d[t] || 0, CASTLES[p.castle].cap - count(p.army)); if (n > 0) { p.army[t] = (p.army[t] || 0) + n; (p.defense[q] ??= {})[t] = (p.defense[q][t] || 0) + n; } }
      }
    }
  }
  put(p) { this.save('p:' + p.id, p); }
  uid() { let s = ''; while (s.length < 14) s += Math.floor(this.rand() * 36).toString(36); return s; }

  // ---------- Création ----------
  fillNpcs() {
    const used = new Set(Object.values(this.p).filter(p => !p.dort).map(p => p.slot)), humans = Object.values(this.p).filter(p => !p.npc && !p.dort && p.bot !== 'seigneur');
    const max = Math.max(18, ...humans.map(p => p.slot + 13)) + 3 * Object.values(this.p).filter(p => p.npc && p.clan).length;   // plus il y a de forts conquis, plus le monde s'agrandit
    for (let i = 0; i < max; i++) if (isNpcSlot(i) && !used.has(i)) {
      const k = (i - 1) / 3, lvl = k < 3 ? 1 : k < 5 ? 2 : 1 + Math.floor(hash(i + 900) * 5);
      const id = 'npc' + i, p = { id, npc: true, slot: i, ...slotPos(i), name: BRIGANDS[k % BRIGANDS.length] + (k >= BRIGANDS.length ? ' ' + (Math.floor(k / BRIGANDS.length) + 1) : ''),
        v: VERSION, color: ['#4a3b2c', '#3c3a36', '#54412f', '#3f4434'][i % 4], flag: { p: ['plein', 'bordure', 'sautoir', 'coupe'][i % 4], a: 'sable', b: ['gueules', 'tenne', 'sanguine', 'argent'][(i >> 2) % 4], c: ['crane', 'loup', 'epees', 'ours'][(i >> 1) % 4], t: 'argent' }, castle: lvl, glory: 0, shieldUntil: 0 };
      this.garrisonNpc(p); this.p[id] = p; this.put(p);
    }
  }
  garrisonNpc(p) {
    const l = p.castle, k = p.slot % 2;
    p.defense = [null,
      { rempart: { mousquetaire: 1 }, porte: { soldat: 3 + k }, donjon: {} },
      { rempart: { mousquetaire: 6 }, porte: { soldat: 11 + k * 2 }, donjon: { soldat: 4 } },
      { rempart: { mousquetaire: 11, tireur: 2, grenadier: 1 }, porte: { soldat: 17, tambour: 1 }, donjon: { soldat: 6, cavalier: 3 + k } },
      { rempart: { mousquetaire: 17, tireur: 4, canon: 1 }, porte: { soldat: 24, grenadier: 4, tambour: 1 }, donjon: { soldat: 8, cavalier: 7, garde: 4 } },
      { rempart: { mousquetaire: 24, tireur: 6, canon: 2 }, porte: { soldat: 30, grenadier: 8, tambour: 2 }, donjon: { soldat: 14, cavalier: 12, garde: 10, mortier: 1 } }][l];
    p.arms = { ...freeArms(), ...[{}, { soldat: 'hallebarde' }, { soldat: 'epee', mousquetaire: 'fusil' }, { mousquetaire: 'baionnette', garde: 'espadon' }][l < 2 ? 0 : p.slot % 4] };
    p.train = Object.fromEntries(TYPES.map(t => [t, [1, 1, 1, 2, 2, 3][l]])); p.army = defenders(p.defense);
  }
  addPlayer(name) {
    const slot = this.prendrePlace();
    const id = this.uid(), humans = Object.values(this.p).filter(p => !p.npc && p.bot !== 'seigneur').length;
    const p = { id, name, slot, ...slotPos(slot), color: COLORS[humans % COLORS.length], castle: 1, glory: 0, pts: START.pts, total: 0, best: 0, stock: START.stock, four: 1, plan: depart(), army: { ...START.army }, train: ones(),
      defense: structuredClone(START.defense), arms: freeArms(), owned: [], friends: [], flag: defaultFlag(humans), v: VERSION, shieldUntil: this.now() + PROTECT_MS, block: { start: 0, n: 0 }, log: [], created: this.now(), vu: this.now() };
    this.p[id] = p; this.put(p); this.fillNpcs(); this.fillBots(); this.emit(null, { t: 'carte', qui: { id, name } }); return p;
  }
  me(id) { return this.p[id] || no('Joueur inconnu.'); }

  // ---------- Ce que voit un joueur ----------
  viewMe(id) {
    const p = this.me(id), now = this.now(), b = p.block, live = b.n && now - b.start < PROTECT_MS, g = avance(p); if (g !== (p.guide || 0)) { p.guide = g; this.put(p); }
    return { ...p, block: { n: live ? b.n : 0, until: live ? b.start + PROTECT_MS : 0 }, power: power(p.army, p.train, p.castle), besieged: this.besieged(id), cap: this.capOf(p), logis: this.logis(p), pain: FOURS[p.four].pain, menace: this.menaceOn(id), tag: this.clanOf(id)?.tag || null, clanFlag: this.clanOf(id)?.flag || null, away: this.awayTroops(id), echellesOut: this.laddersOut(id), guests: this.guests(id).map(({ p: q, n }) => ({ id: q.id, name: q.name, color: q.color, flag: q.flag, arms: q.arms, n })), attacking: this.attackOf(id)?.id || null, live: !!this.attackOf(id)?.live, defends: this.lives().find(b => this.seigneurDe(b, id))?.id || null, now };
  }
  viewMap(id) {
    const now = this.now(), mine = new Set(this.me(id).friends), my = this.p[id].clan, G = {}; for (const p of Object.values(this.p)) for (const a of p.aid || []) G[a.to] = (G[a.to] || 0) + count(a.n);
    return Object.values(this.p).filter(p => !p.dort || p.id === id).map(p => ({ id: p.id, name: p.name, ...(!p.npc && !p.bot && { on: this.online(p.id) }), x: p.x, z: p.z, color: p.color, flag: this.flagOn(p), castle: p.castle, npc: !!p.npc, fort: !!p.fort, bot: !!p.bot, ...(p.rang && { rang: p.rang }), ...(p.plan && { plan: { ...p.plan, deco: p.plan.deco.filter(d => d[0] === 'maison' || d[0] === 'moulin' || d[0] === 'chapelle') } }), clan: p.clan || null, ally: !!my && p.clan === my, me: p.id === id, friend: mine.has(p.id), glory: p.glory, total: p.total || 0,
      shieldUntil: p.shieldUntil > now ? p.shieldUntil : 0, garrison: count(defenders(p.defense)) + (G[p.id] || 0), power: power(p.npc ? p.army : defenders(p.defense), p.train, p.castle) + (G[p.id] || 0) * 9, besieged: this.besieged(p.id) }));
  }
  /** Est-ce son château qu'on attaque ? Alors c'est lui qui commande la garnison. */
  seigneurDe(b, id) { return b.def === id && !!b.setup.plan; }
  besieged(id) { return Object.values(this.battles).some(b => !b.res && b.def === id); }
  attackOf(id) { return Object.values(this.battles).find(b => !b.res && (b.parts ? b.parts.some(q => q.id === id) : b.att === id)); }

  // ---------- Pompes ----------
  /** reps = [{d: durée ms, min: angle coude en bas, max: angle en haut}] mesurés par la caméra. */
  startSession(id) { this.me(id); this.sessions[id] = { from: this.now(), ms: 0, n: 0 }; return { ok: true }; }
  reps(id, reps) {
    const p = this.me(id), s = this.sessions[id], now = this.now();
    if (!s) no('Lance d’abord une séance de pompes.');
    if (!Array.isArray(reps) || !reps.length || reps.length > 40) no('Séance invalide.');
    let ok = 0;
    for (const r of reps) {
      if (!r || !(r.d >= 500) || !(r.min <= 112) || !(r.max >= 140)) continue;
      // Le temps total des pompes ne peut pas dépasser le temps réel écoulé.
      const ms = Math.min(r.d, 8000); if (s.ms + ms > now - s.from + 1500) break;
      s.ms += ms; ok++;
    }
    if (!ok) return { ok: 0, me: this.viewMe(id) };
    s.n += ok; p.pts += ok; p.total += ok; p.best = Math.max(p.best || 0, s.n);
    let shielded = false; const b = p.block;
    if (now - b.start >= PROTECT_MS) { b.n = 0; }
    if (!b.n) b.start = now;
    b.n += ok;
    if (b.n >= PROTECT_REPS) { p.shieldUntil = Math.max(p.shieldUntil, now + PROTECT_MS); b.n = 0; b.start = 0; shielded = true; this.emit(null, { t: 'carte' }); }
    this.put(p); return { ok, shielded, me: this.viewMe(id) };
  }

  // ---------- Dépenses ----------
  pay(p, n) { if (p.pts < n) no(`Il te manque ${n - p.pts} pompe${n - p.pts > 1 ? 's' : ''}.`); p.pts -= n; }
  recruit(id, t, n) {
    const p = this.me(id); type(t); int(n, 160); if (!n) no('Choisis au moins un soldat.');
    if (t === 'belier') { if ((p.army.belier || 0) + n > MAX_BELIERS) no(`Tu ne peux garder que ${MAX_BELIERS} béliers.`); }
    else if (hommes(p.army) + n > this.capOf(p)) no(this.logis(p) < hommes(p.army) + n ? `Ton château ne peut loger que ${this.logis(p)} hommes. Agrandis-le !` : `Ta boulangerie ne nourrit que ${FOURS[p.four].pain} soldats. Améliore-la !`);
    this.pay(p, UNITS[t].cost * n); p.army[t] = (p.army[t] || 0) + n; this.put(p); return this.viewMe(id);
  }
  /** Acheter des échelles. */
  buyLadders(id, n) {
    const p = this.me(id), have = p.echelles || 0; int(n, ECHELLE.max); if (!n) no('Choisis au moins une échelle.'); if (have + n > ECHELLE.max) no(`Tu ne peux garder que ${ECHELLE.max} échelles.`);
    this.pay(p, ECHELLE.cost * n); p.echelles = have + n; this.put(p); return this.viewMe(id);
  }
  /** Échelles déjà promises à un assaut ou parties en bataille. */
  laddersOut(id) { const b = this.attackOf(id), me = b?.parts ? b.parts.findIndex(q => q.id === id) : 0; let n = 0; for (const g of b?.setup.groups || []) if ((g.own || 0) === me) n += g.e || 0; for (const g of this.rallyOf(id)?.parts.find(q => q.id === id).groups || []) n += g.e || 0; return n; }
  train(id, t) {
    const p = this.me(id); type(t); const l = p.train[t] || 1; if (l >= 5) no('Niveau maximum atteint.');
    if (this.attackOf(id)) no('Attends la fin de ton attaque.');
    this.pay(p, TRAIN_COST[l]); p.train[t] = l + 1; this.put(p); return this.viewMe(id);
  }
  upgradeCastle(id) {
    const p = this.me(id); if (p.castle >= CASTLE_MAX) no('Ton château est déjà une citadelle.');
    if (this.besieged(id)) no('Impossible pendant un siège !');
    const cost = CASTLES[p.castle + 1].cost; this.pay(p, cost); p.castle++; p.stock = (p.stock || 0) + Math.round(cost * MATERIAUX); this.put(p); this.emit(null, { t: 'carte' }); return this.viewMe(id);
  }
  /** Bâtir : on envoie le plan complet, on paie seulement la différence. Ce qu'on démonte redevient des matériaux. */
  build(id, raw) {
    const p = this.me(id); if (this.besieged(id)) no('Impossible pendant un siège !'); const { plan, err } = verifier(raw, p.castle); if (err) no(err);
    const d = prix(plan) - prix(p.plan) - (p.stock || 0); if (d > 0) { this.pay(p, d); p.stock = 0; } else p.stock = 0 - d;
    p.plan = plan; this.put(p); this.emit(null, { t: 'carte' }); return this.viewMe(id);
  }
  /** Agrandir la boulangerie pour nourrir plus de soldats. */
  bake(id) { const p = this.me(id); if (p.four >= FOUR_MAX) no('Ta boulangerie est déjà la plus grande du royaume.'); this.pay(p, FOURS[p.four + 1].cost); p.four++; this.put(p); return this.viewMe(id); }
  /** Équiper tous ses soldats d'un type avec une arme (à payer une seule fois). */
  chooseArm(id, t, arm) {
    const p = this.me(id); type(t); if (typeof arm !== 'string' || !Object.hasOwn(ARMS[t], arm)) no('Cette arme n’existe pas.');
    const key = t + '.' + arm, cost = ARMS[t][arm].cost; if (cost && !p.owned.includes(key)) { this.pay(p, cost); p.owned.push(key); }
    p.arms[t] = arm; this.put(p); return this.viewMe(id);
  }
  setFlag(id, flag, color) {
    const p = this.me(id), f = cleanFlag(flag); if (!f || !COLORS.includes(color)) no('Ce drapeau n’est pas valide.');
    p.flag = f; p.color = color; this.put(p); this.emit(null, { t: 'carte' }); return this.viewMe(id);
  }
  /** Garder un ami sous la main pour le retrouver sur la carte. */
  friend(id, other, on) {
    const p = this.me(id), o = this.me(other); if (o.npc || other === id) no('Choisis un autre joueur.');
    p.friends = p.friends.filter(f => f !== other && this.p[f]); if (on) { if (p.friends.length >= MAX_FRIENDS) no('Ta liste d’amis est pleine.'); p.friends.push(other); }
    this.put(p); return this.viewMe(id);
  }
  setDefense(id, d) {
    const p = this.me(id), out = {}, away = this.awayTroops(id);
    for (const post of POST_KEYS) { out[post] = {}; for (const t of TYPES) { const n = int(d?.[post]?.[t] ?? 0); if (!n) continue; if (POSTS[post].ban.includes(t)) no(t === 'belier' ? 'Un bélier ne sert qu’à attaquer.' : `${UNITS[t].plural} : impossible sur les remparts.`); out[post][t] = n; } }
    const tot = defenders(out); for (const t of TYPES) if ((tot[t] || 0) + (away[t] || 0) > (p.army[t] || 0)) no('Tu n’as pas assez de soldats.');
    // les soldats placés à la main : on ne garde que des positions propres, jamais plus que de soldats
    const pos = {}; for (const post of POST_KEYS) for (const t in out[post]) { const L = d.pos?.[post]?.[t]; if (!Array.isArray(L)) continue; const ok = L.slice(0, out[post][t]).filter(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]) && Math.abs(q[0]) <= 80 && Math.abs(q[1]) <= 80).map(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]); if (ok.length) (pos[post] ??= {})[t] = ok; }
    if (Object.keys(pos).length) out.pos = pos;
    p.defense = out; this.put(p); return this.viewMe(id);
  }
  /** Soldats partis : en attaque, en renfort chez un ami, ou promis à un assaut du clan. */
  awayTroops(id) {
    const o = {}, add = n => { for (const t of TYPES) if (n[t]) o[t] = (o[t] || 0) + n[t]; }, b = this.attackOf(id);
    if (b) { const me = b.parts ? b.parts.findIndex(q => q.id === id) : 0; for (const g of b.setup.groups) if ((g.own || 0) === me) add(g.n); }
    for (const a of this.p[id].aid || []) add(a.n); for (const g of this.rallyOf(id)?.parts.find(q => q.id === id).groups || []) add(g.n); return o;
  }
  /** Offrir un bouclier à un voisin : 5 de tes pompes le protègent 20 minutes. */
  protect(id, other) {
    const p = this.me(id), o = this.me(other); if (o.npc || other === id) no('Choisis un autre joueur.');
    if (this.besieged(other)) no('Trop tard, il est déjà assiégé !');
    if (o.shieldUntil > this.now()) no(`${o.name} est déjà protégé.`);
    this.pay(p, PROTECT_REPS); o.shieldUntil = this.now() + PROTECT_MS; p.glory += 2;
    this.addLog(o, { k: 'cadeau', who: p.name, at: this.now() }); this.put(p); this.put(o);
    this.emit(null, { t: 'carte' }); this.emit(other, { t: 'alerte', msg: `${p.name} t’offre 20 minutes de protection !`, good: true }); return this.viewMe(id);
  }
  addLog(p, e) { if (p.npc) return; p.log.unshift(e); p.log.length = Math.min(p.log.length, LOG_MAX); }

  // ---------- Attaques ----------
  /** Les deux camps, tels que le moteur de bataille les attend. */
  setupFor(p, o) { const allies = this.alliesFor(o.id), boostA = this.boostOf(p), boostD = this.boostOf(o); return { v: REGLES, seed: Math.floor(this.rand() * 2 ** 31), castle: o.castle, ...(o.plan && { plan: structuredClone(o.plan) }), def: structuredClone(o.defense), trainD: { ...o.train }, trainA: { ...p.train }, armsD: { ...o.arms }, armsA: { ...p.arms }, ...(boostA && { boostA }), ...(boostD && { boostD }), ...(allies.length && { allies }) }; }
  startAttack(id, target, groups) {
    const p = this.me(id), o = this.me(target), now = this.now(); this.sweep(); if (this.attackOf(id)) no('Tu as déjà une attaque en cours.'); const why = this.refuseTarget(id, o); if (why) no(why);
    const gs = this.cleanGroups(id, groups, MAX_GROUPS); this.checkFree(id, gs);
    if (!o.npc && !o.bot && this.present(o.id)) { return this.direct(id, this.raid(p, o, gs).id).battle; }   // il est là : il défend son château en direct
    const b = { id: this.uid(), att: id, def: target, attName: p.name, defName: o.name, attColor: p.color, defColor: o.color, attFlag: p.flag, defFlag: this.flagOn(o), at: now, orders: [], res: null, setup: { ...this.setupFor(p, o), groups: gs } };
    this.battles[b.id] = b; this.save('b:' + b.id, b);
    this.emit(null, { t: 'carte' }); this.warnDefenders(b, o.fort ? `${p.name} attaque votre forteresse !` : `${p.name} attaque ton château ! Ta garnison se défend.`);
    return this.viewBattle(id, b.id);
  }
  viewBattle(id, bid) {
    const b = this.battles[bid]; if (!b || !this.canSee(b, id)) no('Bataille introuvable.');
    if (!b.res && !b.live && b.att !== id) no('La bataille n’est pas finie.'); const me = b.parts?.findIndex(q => q.id === id) ?? -1;
    return { id: b.id, attName: b.attName, defName: b.defName, attColor: b.attColor, defColor: b.defColor, attFlag: b.attFlag, defFlag: b.defFlag, mine: b.parts ? me >= 0 : b.att === id, ...(b.live && !b.res && this.seigneurDe(b, id) && { camp: 'D' }), setup: b.setup, orders: b.res || b.live ? b.orders : [], res: b.res, ...(b.live && { live: { ...b.live, now: this.now() }, me, parts: b.parts.map(({ id, name, color, flag, in: on }) => ({ id, name, color, flag, in: !!on, bot: !!this.p[id]?.bot })) }) };
  }
  /** Les ordres arrivent au fil de la bataille ; `done` = la bataille est finie chez le joueur. */
  orders(id, bid, list, done) {
    const b = this.battles[bid]; if (!b || b.live || b.att !== id) no('Bataille introuvable.');
    if (b.res) return { res: b.res, me: this.viewMe(id) };
    if (!Array.isArray(list) || b.orders.length + list.length > MAX_ORDERS) no('Trop d’ordres.');
    let last = b.orders.at(-1)?.t ?? 0;
    for (const o of list) {
      if (!Number.isInteger(o?.t) || o.t < last || o.t > MAX_TICKS || !ORDER_KINDS.includes(o.k) || !Array.isArray(o.u) || o.u.length > 100) no('Ordre invalide.');
      last = o.t; const c = { t: o.t, k: o.k, u: o.u.filter(Number.isInteger) };
      if (o.k === 'aller') { if (!Number.isFinite(o.x) || !Number.isFinite(o.z)) no('Ordre invalide.'); c.x = o.x; c.z = o.z; } if (o.k === 'cible' || o.k === 'grimper' && Number.isInteger(o.b)) c.b = o.b;
      b.orders.push(c);
    }
    if (done) return { res: this.resolve(b), me: this.viewMe(id) };
    this.save('b:' + b.id, b); return { ok: true };
  }
  /** Le serveur rejoue la bataille : c'est son résultat qui compte. */
  resolve(b) { return this.finish(b, replay(b.setup, b.orders).over); }
  /** Compte les morts, le butin et la gloire de chacun. */
  finish(b, r) {
    const p = this.p[b.att], o = this.p[b.def], now = this.now(), P = (b.parts || [{ id: b.att }]).map(q => this.p[q.id]), W = P.map((q, i) => power(b.setup.groups.reduce((n, g) => { if ((g.own || 0) === i) for (const t in g.n) n[t] = (n[t] || 0) + g.n[t]; return n; }, {}), b.setup.groups.find(g => (g.own || 0) === i)?.train || b.setup.trainA, 0));
    const kill = (who, lost = {}, share) => { share += this.savoir(who, 'medecin') * SAVOIRS.medecin.step; const dead = {}, hurt = {}; for (const t of TYPES) { const n = lost[t] || 0; if (!n) continue; const back = Math.floor(n * share + this.rand()); hurt[t] = Math.min(n, back); dead[t] = n - hurt[t]; if (who && !who.npc) who.army[t] = Math.max(0, (who.army[t] || 0) - dead[t]); } return { dead, hurt }; };
    const sum = l => { const t = { dead: {}, hurt: {} }; for (const q of l) for (const k of ['dead', 'hurt']) for (const u in q[k]) t[k][u] = (t[k][u] || 0) + q[k][u]; return t; };
    const pa = W.reduce((n, v) => n + v, 0) || 1, G = b.setup.allies || [], pd = power(defenders(b.setup.def), b.setup.trainD, b.setup.castle) + G.reduce((n, a) => n + power(defenders(a.def), a.train, 0), 0);
    const LA = P.map((q, i) => kill(q, r.by.A[i], WOUNDED.A)), LD = [kill(o, r.by.D[0], WOUNDED.D), ...G.map((a, i) => { const q = this.p[a.id], l = kill(q, r.by.D[i + 1], WOUNDED.D), h = q?.aid?.find(h => h.to === o.id); if (h) { for (const t in l.dead) { h.n[t] -= l.dead[t]; if (!(h.n[t] > 0)) delete h.n[t]; } if (!count(h.n)) q.aid = q.aid.filter(x => x !== h); } return l; })];
    // Toute l'armée est tombée : l'ennemi garde les échelles.
    if (r.why === 'decime') P.forEach((q, i) => { const n = b.setup.groups.reduce((s, g) => s + ((g.own || 0) === i ? g.e || 0 : 0), 0); if (n && !q.npc && q.bot !== 'seigneur') q.echelles = Math.max(0, (q.echelles || 0) - n); });
    let loot = 0, gA, gD, join = 0, held = false, stars = 0; const team = P.length > 1;
    if (r.win) {
      // Battre plus fort que soi rapporte beaucoup de gloire ; écraser un petit, presque rien.
      gA = Math.max(1, Math.round(12 * Math.min(2, Math.max(.1, pd / pa)))); gD = o.npc ? 0 : -Math.min(o.glory, Math.round(gA / 2));
      if (o.fort) { const c = this.clans[o.clan]; loot = Math.min(CLAN.lootMax, Math.floor(c.chest * CLAN.loot)); c.chest -= loot; this.putC(c); o.shieldUntil = now + CLAN.truce; gA += 6; }
      else if (o.npc) { loot = Math.round((4 + o.castle * 6) * (1 + (P.length - 1) * .6)); o.shieldUntil = now + NPC_TRUCE_MS; gA = Math.ceil(gA / 2); }
      else { loot = Math.min(LOOT_MAX, Math.floor(o.pts * LOOT_SHARE)); o.pts -= loot; o.shieldUntil = Math.max(o.shieldUntil, now + PROTECT_MS); }
    } else { gA = -2; gD = o.npc ? 0 : 6; }
    // Chacun touche une part du butin selon les soldats qu'il a amenés.
    let left = loot; const parts = P.map((q, i) => {
      const cut = i === P.length - 1 ? left : Math.min(left, Math.round(loot * W[i] / pa)); left -= cut; q.pts += cut; const g = r.win ? (team ? Math.max(1, Math.ceil(gA * .7)) : gA) : -Math.min(q.glory, 2); q.glory += g; let k = 0;
      if (r.win && o.npc && !o.fort) { k = Math.max(0, Math.min(Math.ceil((2 + o.castle * 2) / P.length), this.capOf(q) - hommes(q.army))); q.army.soldat = (q.army.soldat || 0) + k; join += k; } return { id: q.id, name: q.name, loot: cut, gA: g, join: k, A: LA[i] };
    });
    const sign = b.clan ? b.attName : p.name; if (!o.npc) o.glory += gD; stars = this.warScore(b, o, r.win); if (r.win) held = this.conquer(b, o); if (o.bot || p.bot) this.apres(b, o, r.win); if (!o.npc) this.trimDefense(o);
    b.res = { win: r.win, why: r.why, ticks: r.ticks, loot, join, gA: parts[0].gA, gD, A: sum(LA), D: sum(LD), at: now, ...(held && { held }), ...(stars && { stars }), ...(b.parts && { parts }), ...(G.length && { allies: G.map((a, i) => ({ id: a.id, name: a.name, ...LD[i + 1] })) }) };
    if (b.live) { const S = this.sims[b.id]; if (S) { this.emitB(b, { t: 'fin', b: b.id }); delete this.sims[b.id]; } }
    for (const q of parts) { const w = this.p[q.id]; this.trimDefense(w); this.addLog(w, { k: 'attaque', b: b.id, who: o.name, win: r.win, loot: q.loot, g: q.gA, dead: count(q.A.dead), at: now, ...(team && { team: P.length }) }); this.put(w); }
    this.addLog(o, { k: 'defense', b: b.id, who: sign, win: !r.win, loot, g: gD, dead: count(LD[0].dead), at: now }); this.put(o);
    G.forEach((a, i) => { const q = this.p[a.id]; if (!q) return; if (!r.win) q.glory += 2; this.addLog(q, { k: 'renfort', b: b.id, who: o.name, foe: sign, win: !r.win, loot: 0, g: r.win ? 0 : 2, dead: count(LD[i + 1].dead), at: now }); if (q.clan !== o.clan) q.aid = q.aid.filter(x => x.to !== o.id); this.put(q); this.emit(q.id, { t: 'alerte', msg: r.win ? `${o.name} est tombé malgré tes renforts.` : `Tes renforts ont aidé ${o.name} à repousser ${sign} ! +2 gloire.`, good: !r.win }); });
    this.save('b:' + b.id, b); this.prune(); this.emit(null, { t: 'carte' });
    if (o.fort) { const c = this.clans[o.clan]; if (c) { this.tell(c, r.win ? `${sign} a pris la forteresse et pillé ${loot} pompes du trésor.` : `La forteresse a repoussé ${sign} !`, { sys: 1, bat: b.id }); this.stir(c); } }
    else this.emit(o.id, { t: 'alerte', msg: r.win ? `${sign} a pris ton château${loot ? ` et pillé ${loot} pompe${loot > 1 ? 's' : ''}` : ''}.` : `Ta garnison a repoussé ${sign} !`, good: !r.win });
    const c = b.clan && this.clans[b.clan]; if (c) { this.tell(c, r.win ? `${o.name} est tombé ! Butin : ${loot} pompes.` : `L’assaut de ${o.name} a échoué.`, { sys: 1, bat: b.id }); this.stir(c); }
    return b.res;
  }
  trimDefense(p) {  // les morts libèrent leur poste
    const away = this.awayTroops(p.id);
    for (const t of TYPES) { let over = POST_KEYS.reduce((s, k) => s + (p.defense[k][t] || 0), 0) + (away[t] || 0) - (p.army[t] || 0);
      for (const k of ['porte', 'rempart', 'donjon']) while (over > 0 && p.defense[k][t] > 0) { p.defense[k][t]--; over--; } }
  }
  /** Joueur parti en pleine bataille : on termine avec les ordres déjà donnés. */
  sweep() { const now = this.now(); for (const b of Object.values(this.battles)) if (!b.res && !b.live && now - b.at > BATTLE_TIMEOUT) this.resolve(b); }
  prune() {
    const keep = new Set(); for (const p of Object.values(this.p)) if (p.log) for (const e of p.log) if (e.b) keep.add(e.b);
    for (const b of Object.values(this.battles)) if (b.res && !keep.has(b.id)) { delete this.battles[b.id]; this.save('b:' + b.id, null); }
  }
}
Object.assign(Game.prototype, clans, seigneurs);
