// Les clans : membres, trésor, forteresse, renforts, assauts communs en direct et guerres.
// Ces fonctions sont ajoutées à Game (engine.js).
import { CLAN, CASTLES, FOURS, FORT_MIN, FORT_MAX, SAVOIRS, SAVOIR_COST, ROLES, UNITS, TYPES, SIDES, count, defenders, cleanFlag, armOf, freeArms, post, power } from './rules.js';
import { no, int, troop, s, plain } from './base.js';
import { Sim, advance, MAX_TICKS, ORDER_KINDS, DEF_KINDS, TICK } from './sim.js';
import { pilote } from './pilote.js';

const MS = TICK * 1000, LEAD = 4, MAX_LIVE = 5000;   // un ordre s'exécute 0,4 s après son arrivée : tout le monde a le temps de le recevoir
const RANG = { chef: 2, capitaine: 1, membre: 0 }, NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.'’-]{1,21}$/u, TAG = /^[\p{L}\p{N}]{2,4}$/u;
const add = (a, b) => { for (const t of TYPES) if (b?.[t]) a[t] = (a[t] || 0) + b[t]; return a; };
const MILICE = { 6: { rempart: { mousquetaire: 12 }, porte: { soldat: 16 }, donjon: { garde: 4 } }, 7: { rempart: { mousquetaire: 18, tireur: 4, canon: 1 }, porte: { soldat: 24, tambour: 1 }, donjon: { garde: 8 } }, 8: { rempart: { mousquetaire: 26, tireur: 8, canon: 3 }, porte: { soldat: 32, garde: 6, tambour: 2 }, donjon: { garde: 14, mortier: 2 } } };

export const clans = {
  putC(c) { this.save('c:' + c.id, c); },
  putR(r) { this.save('r:' + r.id, r); },
  putW(w) { this.save('w:' + w.id, w); },
  clanOf(id) { const p = this.p[id]; return p?.clan && this.clans[p.clan] || null; },
  myClan(id, rank = 0) { const c = this.clanOf(id) || no('Tu n’as pas encore de clan.'); if (RANG[c.members[id].role] < rank) no(rank > 1 ? 'Seul le chef du clan peut faire ça.' : 'Il faut être chef ou capitaine.'); return c; },
  fortOf(c) { return c?.fort && this.p[c.fort] || null; },
  fortLvl(c) { const f = this.fortOf(c); return f ? f.castle - FORT_MIN + 1 : 0; },
  heldBy(c) { return Object.values(this.p).filter(p => p.npc && !p.fort && p.clan === c.id); },
  room(c) { return CLAN.members[this.fortLvl(c)]; },
  savoir(p, k) { const c = p?.clan && this.clans[p.clan]; return c?.savoirs[k] || 0; },
  boostOf(p) { const a = this.savoir(p, 'forge'), b = this.savoir(p, 'armure'); return a || b ? [1 + a * SAVOIRS.forge.step, 1 + b * SAVOIRS.armure.step] : undefined; },
  /** Places dans le château. */
  logis(p) { return Math.round(CASTLES[p.castle].cap * (1 + this.savoir(p, 'greniers') * SAVOIRS.greniers.step)); },
  /** Combien de soldats on peut avoir : il faut un lit ET du pain. */
  capOf(p) { return p.bot || p.npc ? this.logis(p) : Math.min(this.logis(p), FOURS[p.four || 1].pain); },
  emitC(c, m, but) { for (const id in c.members) if (id !== but) this.emit(id, m); },
  /** Le clan a changé : ses membres rechargent leur page. */
  stir(c) { this.putC(c); this.emitC(c, { t: 'clan' }); },
  tell(c, txt, x = {}) { const m = { id: this.uid(), at: this.now(), txt, ...x }; c.chat.push(m); if (c.chat.length > CLAN.chat) c.chat.splice(0, c.chat.length - CLAN.chat); this.putC(c); this.emitC(c, { t: 'mot', m: m.by ? { ...m, name: this.p[m.by]?.name || '' } : m }); return m; },

  // ---------- Naissance et membres ----------
  checkClan(o, but) {
    const name = String(o?.name ?? '').trim(), tag = String(o?.tag ?? '').trim().toLocaleUpperCase('fr'), devise = String(o?.devise ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), flag = cleanFlag(o?.flag);
    if (!NAME.test(name)) no('Le nom du clan doit faire 2 à 22 lettres ou chiffres.'); if (!TAG.test(tag)) no('Le sigle doit faire 2 à 4 lettres.'); if (!flag) no('Ce drapeau n’est pas valide.');
    for (const c of Object.values(this.clans)) if (c.id !== but) { if (plain(c.name) === plain(name)) no('Un clan porte déjà ce nom.'); if (plain(c.tag) === plain(tag)) no('Un clan utilise déjà ce sigle.'); }
    return { name, tag, devise, flag };
  },
  createClan(id, o) {
    const p = this.me(id); if (this.clanOf(id)) no('Quitte d’abord ton clan.'); const ok = this.checkClan(o); this.pay(p, CLAN.cost);
    const c = { id: this.uid(), ...ok, open: o.open !== false, members: {}, asks: {}, invites: {}, chest: 0, total: 0, savoirs: {}, fort: null, wins: 0, losses: 0, chat: [], created: this.now() };
    this.clans[c.id] = c; this.join(c, p, 'chef'); this.emit(null, { t: 'carte' }); return this.viewClan(id);
  },
  editClan(id, o) { const c = this.myClan(id, 2), ok = this.checkClan(o, c.id); Object.assign(c, ok, { open: o.open !== false }); const f = this.fortOf(c); if (f) { f.name = 'Forteresse ' + c.tag; f.flag = c.flag; this.put(f); } this.stir(c); this.emit(null, { t: 'carte' }); return this.viewClan(id); },
  join(c, p, role = 'membre') {
    if (Object.keys(c.members).length >= this.room(c)) no('Ce clan est complet. Il lui faut une plus grande forteresse.');
    for (const o of Object.values(this.clans)) if (o.asks[p.id] || o.invites[p.id]) { delete o.asks[p.id]; delete o.invites[p.id]; this.putC(o); }
    p.clan = c.id; p.voyage = true; c.members[p.id] = { role, since: this.now(), given: 0 }; this.put(p); this.tell(c, role === 'chef' ? `${p.name} fonde le clan.` : `${p.name} rejoint le clan !`, { sys: 1 }); this.stir(c); this.emit(null, { t: 'carte' });
  },
  /** Demander à entrer : immédiat si le clan est ouvert ou si on est invité. */
  askClan(id, cid) {
    const p = this.me(id), c = Object.hasOwn(this.clans, cid) ? this.clans[cid] : no('Ce clan n’existe plus.'); if (this.clanOf(id)) no('Quitte d’abord ton clan.');
    if (c.open || c.invites[id]) this.join(c, p); else if (c.asks[id]) { delete c.asks[id]; this.putC(c); } else { if (Object.keys(c.asks).length > 40) no('Ce clan a trop de demandes.'); c.asks[id] = this.now(); this.putC(c); for (const [m, q] of Object.entries(c.members)) if (RANG[q.role]) this.emit(m, { t: 'alerte', msg: `${p.name} demande à entrer dans le clan.`, good: true, clan: 1 }); }
    return this.viewClan(id);
  },
  answerAsk(id, pid, ok) { const c = this.myClan(id, 1), o = this.me(pid); if (!c.asks[pid]) no('Cette demande n’existe plus.'); if (ok) { if (this.clanOf(pid)) no(`${o.name} a déjà un clan.`); this.join(c, o); this.emit(pid, { t: 'alerte', msg: `Bienvenue chez ${c.name} !`, good: true, clan: 1 }); } else { delete c.asks[pid]; this.stir(c); } return this.viewClan(id); },
  invite(id, pid) { const c = this.myClan(id, 1), o = this.me(pid); if (o.bot === 'seigneur') no(`${o.name} est joué par l’ordinateur.`); if (o.npc || this.clanOf(pid)) no(`${o.name} a déjà un clan.`); if (c.asks[pid]) return this.answerAsk(id, pid, true); if (Object.keys(c.invites).length > 60) no('Trop d’invitations en attente.'); c.invites[pid] = this.now(); this.stir(c); this.emit(pid, { t: 'alerte', msg: `${this.p[id].name} t’invite dans le clan ${c.name}.`, good: true, clan: 1 }); return this.viewClan(id); },
  refuse(id, cid) { const c = this.clans[cid]; if (c?.invites[id]) { delete c.invites[id]; this.putC(c); } return this.viewClan(id); },
  part(c, p) { // un joueur sort du clan : ses renforts rentrent, ses promesses d'assaut tombent
    for (const r of Object.values(this.rallies)) if (r.clan === c.id) { if (r.by === p.id) this.dropRally(r); else if (r.parts.some(q => q.id === p.id)) { r.parts = r.parts.filter(q => q.id !== p.id); this.putR(r); } }
    p.aid = (p.aid || []).filter(a => this.besieged(a.to)); for (const m in c.members) { const o = this.p[m]; if (o?.aid?.some(a => a.to === p.id)) { o.aid = o.aid.filter(a => a.to !== p.id || this.besieged(p.id)); this.put(o); } }
    delete c.members[p.id]; delete p.clan; delete p.voyage; this.put(p);
    if (!Object.keys(c.members).length) return this.endClan(c); if (!Object.values(c.members).some(m => m.role === 'chef')) { const n = Object.entries(c.members).sort((a, b) => RANG[b[1].role] - RANG[a[1].role] || b[1].given - a[1].given || a[1].since - b[1].since)[0]; n[1].role = 'chef'; this.tell(c, `${this.p[n[0]].name} devient chef du clan.`, { sys: 1 }); }
    this.stir(c); this.emit(null, { t: 'carte' });
  },
  leaveClan(id) { const c = this.myClan(id), p = this.p[id]; if (this.attackOf(id)) no('Attends la fin de la bataille.'); this.part(c, p); if (this.clans[c.id]) this.tell(c, `${p.name} a quitté le clan.`, { sys: 1 }); return this.viewClan(id); },
  kick(id, pid) { const c = this.myClan(id, 1), m = c.members[pid] || no('Ce joueur n’est pas dans le clan.'), o = this.p[pid]; if (pid === id || RANG[m.role] >= RANG[c.members[id].role]) no('Tu ne peux pas exclure ce joueur.'); if (this.attackOf(pid)) no('Attends la fin de sa bataille.'); this.part(c, o); this.tell(c, `${o.name} n’est plus dans le clan.`, { sys: 1 }); this.emit(pid, { t: 'alerte', msg: `Tu n’es plus dans le clan ${c.name}.`, clan: 1 }); return this.viewClan(id); },
  setRole(id, pid, role) { const c = this.myClan(id, 2), m = c.members[pid] || no('Ce joueur n’est pas dans le clan.'); if (pid === id || !Object.hasOwn(ROLES, role)) no('Impossible.'); if (role === 'chef') c.members[id].role = 'capitaine'; m.role = role; this.tell(c, `${this.p[pid].name} devient ${ROLES[role].toLowerCase()}.`, { sys: 1 }); this.stir(c); return this.viewClan(id); },
  endClan(c) {
    const f = this.fortOf(c); if (f) { for (const b of Object.values(this.battles)) if (!b.res && b.def === f.id) this.stop(b); for (const p of Object.values(this.p)) if (p.aid?.some(a => a.to === f.id)) { p.aid = p.aid.filter(a => a.to !== f.id); this.put(p); } delete this.p[f.id]; this.save('p:' + f.id, null); }
    for (const q of this.heldBy(c)) { delete q.clan; delete q.holdUntil; this.put(q); } for (const r of Object.values(this.rallies)) if (r.clan === c.id) this.dropRally(r);
    for (const w of Object.values(this.wars)) if (w.a === c.id || w.b === c.id) { delete this.wars[w.id]; this.save('w:' + w.id, null); const o = this.clans[w.a === c.id ? w.b : w.a]; if (o) this.stir(o); }
    delete this.clans[c.id]; this.save('c:' + c.id, null); this.fillNpcs(); this.emit(null, { t: 'carte' });
  },

  // ---------- Conseil (discussion réservée au clan) ----------
  chat(id, txt, lieu) {
    const c = this.myClan(id), now = this.now(); txt = String(txt ?? '').replace(/\s+/g, ' ').trim().slice(0, CLAN.chatLen); const at = lieu && this.p[lieu] ? lieu : null; if (!txt && !at) no('Écris d’abord un message.');
    const T = (this.talk[id] ||= []); while (T.length && now - T[0] > 10e3) T.shift(); if (T.length >= 6) no('Doucement ! Attends quelques secondes.'); T.push(now);
    this.tell(c, txt || 'Regardez ce château !', { by: id, ...(at && { ou: at, lieu: this.p[at].name }) }); return { ok: true };
  },
  unchat(id, mid) { const c = this.myClan(id), m = c.chat.find(m => m.id === mid); if (!m || (m.by !== id && !RANG[c.members[id].role])) no('Tu ne peux pas effacer ce message.'); c.chat = c.chat.filter(q => q !== m); this.stir(c); return this.viewClan(id); },

  // ---------- Trésor, forteresse, savoirs ----------
  give(id, n) {
    const c = this.myClan(id), p = this.p[id]; int(n, 1e5); if (!n) no('Donne au moins une pompe.'); this.pay(p, n); const bonus = Math.floor(n * Math.min(CLAN.titheMax, CLAN.tithe * this.heldBy(c).length));
    c.chest += n + bonus; c.total += n + bonus; c.members[id].given += n; this.put(p); this.tell(c, `${p.name} donne ${n} pompe${s(n)} au trésor${bonus ? ` (+ ${bonus} grâce aux forts tenus)` : ''}.`, { sys: 1 }); this.stir(c); return this.viewClan(id);
  },
  buildFort(id) {
    const c = this.myClan(id, 1); let f = this.fortOf(c); const l = f ? f.castle + 1 : FORT_MIN; if (l > FORT_MAX) no('Votre forteresse est déjà un colosse.'); if (f && this.besieged(f.id)) no('Impossible pendant un siège !'); const q = CASTLES[l].cost;
    if (c.chest < q) no(`Il manque ${q - c.chest} pompe${s(q - c.chest)} au trésor.`); c.chest -= q;
    if (!f) { const chef = this.p[Object.keys(c.members).find(m => c.members[m].role === 'chef')], slot = this.nearSlot(chef); f = { id: 'fort' + c.id, npc: true, fort: true, clan: c.id, slot, ...this.slotPos(slot), v: chef.v, name: 'Forteresse ' + c.tag, color: '#4a4f5a', flag: c.flag, glory: 0, shieldUntil: this.now() + CLAN.truce }; this.p[f.id] = f; c.fort = f.id; }
    f.castle = l; f.color = this.p[id].color; f.defense = structuredClone(MILICE[l]); f.army = defenders(f.defense); f.train = Object.fromEntries(TYPES.map(t => [t, l - 4])); f.arms = { ...freeArms(), soldat: 'hallebarde', ...(l > 6 && { mousquetaire: 'fusil' }) };
    this.put(f); this.fillNpcs(); this.tell(c, `${CASTLES[l].name} : les murs sont debout !`, { sys: 1, ou: f.id, lieu: f.name }); this.stir(c); this.emit(null, { t: 'carte' }); this.emitC(c, { t: 'alerte', msg: `Votre forteresse est bâtie : ${CASTLES[l].name} !`, good: true }, id); return this.viewClan(id);
  },
  learn(id, k) { const c = this.myClan(id, 1); if (!Object.hasOwn(SAVOIRS, k)) no('Ce savoir n’existe pas.'); const l = c.savoirs[k] || 0; if (l >= 3) no('Niveau maximum atteint.'); if (this.fortLvl(c) < l + 1) no(`Il faut d’abord bâtir : ${CASTLES[FORT_MIN + l].name}.`); const q = SAVOIR_COST[l]; if (c.chest < q) no(`Il manque ${q - c.chest} pompe${s(q - c.chest)} au trésor.`); c.chest -= q; c.savoirs[k] = l + 1; this.tell(c, `Nouveau savoir : ${SAVOIRS[k].name}, niveau ${l + 1}.`, { sys: 1 }); this.stir(c); return this.viewClan(id); },
  /** Place libre la plus proche de quelqu'un. */
  nearSlot(q) { const used = new Set(Object.values(this.p).filter(p => !p.dort).map(p => p.slot)); let best = -1, bd = 1e18; for (let i = 0, n = Math.max(...used) + 40; i < n; i++) if (!used.has(i) && !this.isNpcSlot(i)) { const a = this.slotPos(i), d = (a.x - q.x) ** 2 + (a.z - q.z) ** 2; if (d < bd) { bd = d; best = i; } } return best; },
  moveNear(id) {
    const c = this.myClan(id), p = this.p[id], chef = Object.keys(c.members).find(m => c.members[m].role === 'chef'), a = this.fortOf(c) || (chef !== id ? this.p[chef] : null) || no('Construisez d’abord une forteresse.');
    if (this.besieged(id) || this.attackOf(id)) no('Impossible pendant une bataille !'); const slot = this.nearSlot(a), q = this.slotPos(slot), d = (x, z) => Math.hypot(x - a.x, z - a.z); if (d(q.x, q.z) >= d(p.x, p.z) - 5) no('Tu es déjà à la meilleure place.');
    if (!p.voyage) this.pay(p, CLAN.move); delete p.voyage; Object.assign(p, { slot }, q); this.put(p); this.fillNpcs(); this.stir(c); this.emit(null, { t: 'carte' }); return { ...this.viewClan(id), me: this.viewMe(id) };
  },

  // ---------- Renforts ----------
  /** Qui défend ce château en plus de son propriétaire ? */
  guests(to) { const o = []; for (const p of Object.values(this.p)) for (const a of p.aid || []) if (a.to === to) o.push({ p, n: a.n }); return o; },
  guestRoom(o) { return o.fort ? CASTLES[o.castle].cap : Math.floor(this.logis(o) * CLAN.guests); },
  sendAid(id, to, n) {
    const c = this.myClan(id), p = this.p[id], o = this.me(to); if (to === id || o.clan !== c.id || (o.npc && !o.fort)) no('Choisis un ami de ton clan, ou votre forteresse.'); if (this.besieged(to)) no('Trop tard, le château est encerclé !');
    n = troop(n); if (n.belier) no('Un bélier ne sert qu’à attaquer.'); p.aid = p.aid || []; const old = p.aid.find(a => a.to === to), busy = add(this.awayTroops(id), defenders(p.defense)); for (const t of TYPES) if ((n[t] || 0) + (busy[t] || 0) - (old?.n[t] || 0) > (p.army[t] || 0)) no('Ces soldats sont en défense, en campagne ou n’existent pas.');
    const there = this.guests(to).reduce((q, g) => q + (g.p.id === id ? 0 : count(g.n)), 0); if (there + count(n) > this.guestRoom(o)) no(`Il ne reste que ${Math.max(0, this.guestRoom(o) - there)} place${s(this.guestRoom(o) - there)} pour des renforts.`);
    const before = count(old?.n), k = count(n); p.aid = p.aid.filter(a => a.to !== to); if (k) p.aid.push({ to, n }); this.put(p);
    if (k > before) { if (!o.fort) this.emit(to, { t: 'alerte', msg: `${p.name} t’envoie ${k - before} soldat${s(k - before)} en renfort !`, good: true }); this.tell(c, `${p.name} envoie ${k - before} soldat${s(k - before)} défendre ${o.fort ? 'la forteresse' : o.name}.`, { sys: 1 }); }
    this.emitC(c, { t: 'clan' }); this.emit(null, { t: 'carte' }); return { ...this.viewClan(id), me: this.viewMe(id) };
  },
  /** Ce qu'il faut au moteur de bataille pour placer les renforts. */
  alliesFor(to) { return this.guests(to).map(({ p, n }) => ({ id: p.id, name: p.name, color: p.color, flag: p.flag, def: post(n), train: { ...p.train }, arms: { ...p.arms }, boost: this.boostOf(p) })); },

  // ---------- Assaut commun ----------
  /** Peut-on attaquer cette place ? Renvoie le message d'erreur, ou null. */
  refuseTarget(id, o) {
    const p = this.p[id], now = this.now(); if (o.id === id) return 'Tu ne peux pas t’attaquer toi-même.'; if (o.dort) return `${o.name} est parti en voyage : son château n’est plus sur la carte.`; if (p.clan && o.clan === p.clan) return o.fort ? 'C’est votre propre forteresse !' : o.npc ? 'Ce fort est déjà à ton clan.' : `${o.name} est dans ton clan.`;
    if (o.shieldUntil > now) return o.fort ? 'Cette forteresse se relève de son dernier siège.' : o.npc ? 'Ce fort est en ruines. Reviens plus tard.' : `Le fort de ${o.name} est protégé.`; if (this.besieged(o.id)) return 'Ce fort est déjà assiégé.'; return null;
  },
  cleanGroups(id, groups, max) {
    if (!Array.isArray(groups) || !groups.length || groups.length > max) no('Forme au moins un bataillon.');
    const gs = groups.map(g => ({ side: Object.hasOwn(SIDES, g?.side) ? g.side : 'sud', n: troop(g?.n), ...(g?.e && { e: int(g.e, 30) }) })).filter(g => count(g.n)); if (!gs.some(g => count(g.n) > (g.n.belier || 0))) no('Il faut au moins un soldat pour attaquer.'); return gs;
  },
  checkFree(id, gs) { const p = this.p[id], busy = add(this.awayTroops(id), defenders(p.defense)), sum = {}; for (const g of gs) add(sum, g.n); for (const t of TYPES) if ((sum[t] || 0) + (busy[t] || 0) > (p.army[t] || 0)) no('Ces soldats sont en défense ou n’existent pas.'); if (gs.reduce((n, g) => n + (g.e || 0), 0) + this.laddersOut(id) > (p.echelles || 0)) no('Tu n’as pas assez d’échelles.'); return count(sum); },
  startRally(id, target, groups) {
    const c = this.myClan(id), o = this.me(target), why = this.refuseTarget(id, o); if (why) no(why); if (this.attackOf(id) || this.rallyOf(id)) no('Tu as déjà un assaut en cours.');
    if (Object.values(this.rallies).some(r => r.clan === c.id && r.target === target)) no('Ton clan prépare déjà cet assaut : rejoins-le !'); if (Object.values(this.rallies).filter(r => r.clan === c.id).length >= 3) no('Ton clan prépare déjà trois assauts.');
    const gs = this.cleanGroups(id, groups, CLAN.groups); this.checkFree(id, gs); const r = { id: this.uid(), clan: c.id, by: id, target, at: this.now(), until: this.now() + CLAN.call, parts: [{ id, groups: gs }] };
    this.rallies[r.id] = r; this.putR(r); this.tell(c, `${this.p[id].name} appelle à l’assaut de ${o.name} !`, { sys: 1, rally: r.id, ou: target, lieu: o.name }); this.emitC(c, { t: 'alerte', msg: `${this.p[id].name} appelle le clan à l’assaut de ${o.name} !`, good: true, clan: 1 }, id); this.emitC(c, { t: 'clan' }); this.emitC(c, { t: 'carte' }); return this.viewClan(id);
  },
  rallyOf(id) { return Object.values(this.rallies).find(r => r.parts.some(q => q.id === id)); },
  dropRally(r, msg) { delete this.rallies[r.id]; this.save('r:' + r.id, null); const c = this.clans[r.clan]; if (c) { if (msg) this.tell(c, msg, { sys: 1 }); this.emitC(c, { t: 'clan' }); this.emitC(c, { t: 'carte' }); } },
  joinRally(id, rid, groups) {
    const c = this.myClan(id), r = this.rallies[rid]; if (!r || r.clan !== c.id) no('Cet assaut est déjà parti.'); const mine = this.rallyOf(id); if ((mine && mine !== r) || this.attackOf(id)) no('Tu as déjà un assaut en cours.'); if (!mine && r.parts.length >= CLAN.parts) no('Cet assaut est complet.');
    const old = r.parts; r.parts = r.parts.filter(q => q.id !== id); try { const gs = this.cleanGroups(id, groups, CLAN.groups), k = this.checkFree(id, gs), all = r.parts.reduce((n, q) => n + q.groups.reduce((m, g) => m + count(g.n), 0), 0); if (k + all > CLAN.army) no(`Il ne reste que ${CLAN.army - all} places dans cette armée.`); r.parts.push({ id, groups: gs }); if (!mine) this.tell(c, `${this.p[id].name} rejoint l’assaut avec ${k} soldat${s(k)}.`, { sys: 1 }); } catch (e) { r.parts = old; throw e; }
    this.putR(r); this.emitC(c, { t: 'clan' }); this.emitC(c, { t: 'carte' }); return this.viewClan(id);
  },
  quitRally(id, rid) { const c = this.myClan(id), r = this.rallies[rid]; if (!r || r.clan !== c.id) no('Cet assaut est déjà parti.'); if (r.by === id) this.dropRally(r, `${this.p[id].name} annule l’assaut.`); else { r.parts = r.parts.filter(q => q.id !== id); this.putR(r); this.emitC(c, { t: 'clan' }); } return this.viewClan(id); },
  launch(id, rid) { const c = this.myClan(id), r = this.rallies[rid]; if (!r || r.clan !== c.id) no('Cet assaut est déjà parti.'); if (r.by !== id && RANG[c.members[id].role] < 1) no('Seul le chef de l’assaut peut donner le départ.'); const b = this.march(r); return { battle: this.viewBattle(id, b.id) }; },
  /** Un seigneur de l'ordinateur attaque seul : même bataille en direct, sans clan. */
  raid(p, o, groups) {
    const now = this.now(), boost = this.boostOf(p), b = { id: this.uid(), att: p.id, def: o.id, attName: p.name, defName: o.name, attColor: p.color, defColor: o.color, attFlag: p.flag, defFlag: this.flagOn(o), at: now, orders: [], res: null, live: { start: now + CLAN.go }, parts: [{ id: p.id, name: p.name, color: p.color, flag: p.flag }],
      setup: { ...this.setupFor(p, o), groups: groups.map(g => ({ side: g.side, n: g.n, ...(g.e && { e: g.e }), own: 0, train: { ...p.train }, arms: { ...p.arms }, ...(boost && { boost }) })), big: true } };
    this.battles[b.id] = b; this.save('b:' + b.id, b); this.simOf(b); this.warnDefenders(b, `${p.name} attaque ton château !`); this.emit(null, { t: 'carte' }); return b;
  },
  /** L'armée se met en marche : la bataille commence dans quelques secondes, pour tout le monde en même temps. */
  march(r) {
    const o = this.p[r.target], c = this.clans[r.clan], chef = this.p[r.by], now = this.now(), why = o ? this.refuseTarget(r.by, o) : 'Cette place n’existe plus.'; if (why) { this.dropRally(r, `Assaut annulé. ${why}`); no(why); }
    delete this.rallies[r.id]; this.save('r:' + r.id, null); const P = [r.parts.find(q => q.id === r.by), ...r.parts.filter(q => q.id !== r.by)], groups = [];
    P.forEach((q, own) => { const p = this.p[q.id], boost = this.boostOf(p); for (const g of q.groups) groups.push({ side: g.side, n: g.n, ...(g.e && { e: g.e }), own, train: { ...p.train }, arms: { ...p.arms }, boost }); });
    const b = { id: this.uid(), att: chef.id, def: o.id, clan: c.id, attName: `Le clan ${c.name}`, defName: o.name, attColor: chef.color, defColor: o.color, attFlag: c.flag, defFlag: o.flag, at: now, orders: [], res: null, live: { start: now + CLAN.go }, parts: P.map(q => { const p = this.p[q.id]; return { id: p.id, name: p.name, color: p.color, flag: p.flag }; }),
      setup: { ...this.setupFor(chef, o), groups, big: true } };
    this.battles[b.id] = b; this.save('b:' + b.id, b); this.simOf(b); this.tell(c, `L’assaut de ${o.name} commence !`, { sys: 1, bat: b.id }); this.emitC(c, { t: 'assaut', b: b.id, msg: `L’assaut de ${o.name} commence !`, parts: P.map(q => q.id) }); this.warnDefenders(b, `Le clan ${c.name} donne l’assaut ${o.fort ? 'à votre forteresse' : 'à ton château'} !`); this.emit(null, { t: 'carte' }); return b;
  },
  warnDefenders(b, msg) { const o = this.p[b.def], t = { t: 'alerte', msg, ...(b.live && { bat: b.id }) }; if (o.fort) { const c = this.clans[o.clan]; if (c) { this.tell(c, msg, { sys: 1, ...(b.live && { bat: b.id }) }); this.emitC(c, t); } } else { if (!o.npc) this.emit(o.id, this.seigneurDe(b, o.id) && b.live ? { ...t, def: 1 } : t); const c = o.clan && this.clans[o.clan]; if (c) this.tell(c, `${b.attName} attaque ${o.name} !`, { sys: 1, ...(b.live && { bat: b.id }) }); } },

  // ---------- Bataille en direct : le serveur tient l'horloge ----------
  simOf(b) { return (this.sims[b.id] ??= { sim: new Sim(b.setup), at: 0, memo: {}, see: {} }).sim; },
  canSee(b, id) { const c = this.p[id]?.clan, o = this.p[b.def]; return b.att === id || b.def === id || !!b.parts?.some(q => q.id === id) || !!b.setup.allies?.some(a => a.id === id) || (!!c && (b.clan === c || o?.clan === c || this.p[b.att]?.clan === c)); },
  /** Rejoindre (ou regarder) une bataille en direct. */
  direct(id, bid) {
    const b = this.battles[bid]; if (!b?.live || !this.canSee(b, id)) no('Bataille introuvable.'); if (b.res) return { battle: this.viewBattle(id, bid) }; this.simOf(b); const S = this.sims[bid]; S.see[id] = this.now(); const q = b.parts.find(q => q.id === id); if (q) { q.in = true; this.emitB(b, { t: 'la', b: bid, parts: b.parts.map(q => !!q.in) }); }
    return { battle: this.viewBattle(id, bid) };
  },
  /** Le joueur ferme la bataille : son sergent prend la suite. */
  undirect(id, bid) { const b = this.battles[bid], S = this.sims[bid]; if (!b?.live || b.res || !S) return { ok: true }; delete S.see[id]; const i = b.parts.findIndex(q => q.id === id); if (i >= 0) { b.parts[i].in = false; S.memo[i] = {}; this.emitB(b, { t: 'la', b: bid, parts: b.parts.map(q => !!q.in) }); } return { ok: true }; },
  /** Montrer un point du terrain à ses alliés, avec une phrase toute faite. */
  signal(id, bid, k, x, z) { const b = this.battles[bid], me = b?.parts?.findIndex(q => q.id === id) ?? -1; if (me < 0 || b.res || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isInteger(k) || k < 0 || k > 5) no('Signal impossible.'); const S = this.sims[bid], now = this.now(); if (!S || now - (S['s' + me] || 0) < 700) return { ok: true }; S['s' + me] = now; for (const q in S.see) if (b.parts.some(p => p.id === q)) this.emit(q, { t: 'signal', b: bid, by: me, k, x, z }); return { ok: true }; },
  emitB(b, m) { for (const id in this.sims[b.id]?.see || {}) this.emit(id, m); },
  addOrder(b, o) { const sim = this.simOf(b); if (b.orders.length >= MAX_LIVE) return; const c = { t: Math.max(sim.tick + LEAD, b.orders.at(-1)?.t ?? 0), ...o }; b.orders.push(c); this.emitB(b, { t: 'ordre', b: b.id, i: b.orders.length - 1, o: c }); },
  liveOrders(id, bid, list) {
    const b = this.battles[bid]; if (!b?.live) no('Bataille introuvable.'); if (b.res) return { ok: true }; const me = b.parts.findIndex(q => q.id === id), chef = me < 0 && this.seigneurDe(b, id); if (me < 0 && !chef) no('Tu regardes seulement cette bataille.'); if (!Array.isArray(list) || list.length > 30) no('Trop d’ordres.'); const sim = this.simOf(b); if (sim.over) return { ok: true };
    for (const o of list) {
      if (!ORDER_KINDS.includes(o?.k) || !Array.isArray(o.u) || o.u.length > 100) no('Ordre invalide.');
      if (chef) {   // le seigneur du château commande toute sa garnison, renforts compris
        if (!DEF_KINDS.includes(o.k)) no('Ordre invalide.'); const u = o.u.filter(k => Number.isInteger(k) && sim.units[k]?.side === 'D'); if (!u.length) continue; const c = { k: o.k, d: 1, u };
        if (o.k === 'aller') { if (!Number.isFinite(o.x) || !Number.isFinite(o.z)) no('Ordre invalide.'); c.x = o.x; c.z = o.z; if (Number.isInteger(o.b)) c.b = o.b; } this.addOrder(b, c); continue;
      }
      // chacun ses soldats ; le chef de l'assaut mène aussi ceux des absents
      const u = o.u.filter(k => { const q = Number.isInteger(k) && sim.units[k]; if (!q || q.side !== 'A') return false; if (q.own === me) return true; if (me || b.parts[q.own].in) return false; b.parts[q.own].led = true; return true; }); if (!u.length) continue;
      const c = { k: o.k, u }; if (o.k === 'aller') { if (!Number.isFinite(o.x) || !Number.isFinite(o.z)) no('Ordre invalide.'); c.x = o.x; c.z = o.z; } if (o.k === 'cible') { if (!Number.isInteger(o.b)) no('Ordre invalide.'); c.b = o.b; } if (o.k === 'grimper' && Number.isInteger(o.b)) c.b = o.b; this.addOrder(b, c);
    }
    this.save('b:' + b.id, b); return { ok: true };
  },
  lives() { return Object.values(this.battles).filter(b => b.live && !b.res); },
  /** À appeler environ dix fois par seconde : fait vivre les batailles, les appels et les guerres. */
  tick() {
    const now = this.now();
    for (const b of this.lives()) {
      const sim = this.simOf(b), S = this.sims[b.id], t = Math.min(MAX_TICKS + 1, Math.floor((now - b.live.start) / MS)); if (t <= sim.tick && !sim.over) continue;
      if (Math.floor(t / 10) !== S.beat) { S.beat = Math.floor(t / 10); b.parts.forEach((q, i) => { if (q.in && !this.online(q.id)) { q.in = false; S.memo[i] = {}; this.emitB(b, { t: 'la', b: b.id, parts: b.parts.map(q => !!q.in) }); } if (!q.in && !q.led) for (const o of pilote(sim, i, S.memo[i] ??= {})) this.addOrder(b, o); }); }
      S.at = advance(sim, b.orders, S.at, t); if (sim.over) this.finish(b, sim.over);
    }
    if (now - (this.slowAt || 0) < 1000) return; this.slowAt = now; this.vivre(now);
    for (const r of Object.values(this.rallies)) if (now >= r.until) try { this.march(r); } catch { if (this.rallies[r.id]) this.dropRally(r); }
    for (const w of Object.values(this.wars)) if (now >= w.until && w.state !== 'fini') w.state === 'guerre' ? this.endWar(w) : this.dropWar(w);
    for (const p of Object.values(this.p)) if (p.holdUntil && now >= p.holdUntil) { const c = this.clans[p.clan]; delete p.clan; delete p.holdUntil; this.put(p); if (c) { this.tell(c, `Les brigands ont repris ${p.name}.`, { sys: 1, ou: p.id, lieu: p.name }); this.stir(c); } this.emit(null, { t: 'carte' }); }
  },
  /** Une forteresse disparaît en plein siège : la bataille s'arrête sans vainqueur. */
  stop(b) { delete this.sims[b.id]; delete this.battles[b.id]; this.save('b:' + b.id, null); },

  // ---------- Conquêtes et guerres ----------
  conquer(b, o) {
    const c = this.clanOf(b.att); if (!c || !o.npc || o.fort) return false; const old = o.clan && this.clans[o.clan]; if (this.heldBy(c).length >= CLAN.held[this.fortLvl(c)]) { if (old) { delete o.clan; delete o.holdUntil; this.tell(old, `${c.name} a chassé notre garnison de ${o.name}.`, { sys: 1 }); this.stir(old); } return false; }
    o.clan = c.id; o.holdUntil = this.now() + CLAN.hold; if (old) { this.tell(old, `${c.name} nous a pris ${o.name} !`, { sys: 1, ou: o.id, lieu: o.name }); this.stir(old); } this.tell(c, `Notre drapeau flotte sur ${o.name} !`, { sys: 1, ou: o.id, lieu: o.name }); this.stir(c); this.fillNpcs(); return true;
  },
  warOf(cid) { return Object.values(this.wars).find(w => w.state === 'guerre' && (w.a === cid || w.b === cid)); },
  defy(id, cid) {
    const c = this.myClan(id, 1), o = this.clans[cid]; if (!o || o === c) no('Choisis un autre clan.'); if (this.warOf(c.id)) no('Ton clan est déjà en guerre.'); if (this.warOf(cid)) no(`${o.name} est déjà en guerre.`); if (Object.values(this.wars).some(w => w.state === 'defi' && (w.a === c.id || (w.b === c.id && w.a === cid)))) no('Un défi attend déjà une réponse.');
    const w = { id: this.uid(), a: c.id, b: cid, names: { [c.id]: c.name, [cid]: o.name }, state: 'defi', at: this.now(), until: this.now() + CLAN.defy, score: { [c.id]: 0, [cid]: 0 }, log: [] }; this.wars[w.id] = w; this.putW(w);
    this.tell(c, `Nous lançons un défi de guerre au clan ${o.name}.`, { sys: 1 }); this.tell(o, `Le clan ${c.name} nous défie à la guerre ! Le chef doit répondre.`, { sys: 1 }); this.emitC(o, { t: 'alerte', msg: `Le clan ${c.name} vous défie à la guerre !`, clan: 1 }); this.stir(c); this.stir(o); return this.viewClan(id);
  },
  answerWar(id, wid, ok) {
    const c = this.myClan(id, 1), w = this.wars[wid]; if (!w || w.state !== 'defi' || (w.b !== c.id && !(w.a === c.id && !ok))) no('Ce défi n’existe plus.'); const A = this.clans[w.a], B = this.clans[w.b]; if (!ok) { this.dropWar(w); return this.viewClan(id); }
    if (this.warOf(w.a) || this.warOf(w.b)) no('Une guerre est déjà en cours.'); w.state = 'guerre'; w.at = this.now(); w.until = this.now() + CLAN.war; this.putW(w); for (const [x, y] of [[A, B], [B, A]]) { this.tell(x, `La guerre contre ${y.name} commence. Prenez leurs châteaux !`, { sys: 1 }); this.emitC(x, { t: 'alerte', msg: `C’est la guerre contre ${y.name} !`, clan: 1 }); this.stir(x); } return this.viewClan(id);
  },
  dropWar(w) { delete this.wars[w.id]; this.save('w:' + w.id, null); for (const k of [w.a, w.b]) if (this.clans[k]) this.stir(this.clans[k]); },
  warScore(b, o, win) {
    const ca = this.p[b.att]?.clan, w = ca && o.clan && ca !== o.clan && this.warOf(ca); if (!w || (w.a !== o.clan && w.b !== o.clan)) return 0; const n = win ? (o.fort ? CLAN.fortStars : o.npc ? 1 : Math.max(1, o.castle)) : 1, who = win ? ca : o.clan;
    w.score[who] += n; w.log.unshift({ at: this.now(), c: who, n, txt: win ? `${b.live ? b.attName : this.p[b.att].name} a pris ${o.name}` : `${o.name} a tenu bon` }); w.log.length = Math.min(w.log.length, 30); this.putW(w); for (const k of [w.a, w.b]) this.stir(this.clans[k]); return n;
  },
  endWar(w) {
    const A = this.clans[w.a], B = this.clans[w.b], a = w.score[w.a], z = w.score[w.b]; w.state = 'fini'; w.win = a === z ? null : a > z ? w.a : w.b; this.putW(w); for (const old of Object.values(this.wars).filter(q => q.state === 'fini').sort((p, q) => q.until - p.until).slice(60)) { delete this.wars[old.id]; this.save('w:' + old.id, null); }
    for (const [c, o, n, m] of [[A, B, a, z], [B, A, z, a]]) { if (!c) continue; const won = n > m; if (won) { c.wins++; c.chest += CLAN.prize; c.total += CLAN.prize; for (const id in c.members) { this.p[id].glory += CLAN.warGlory; this.put(this.p[id]); } } else if (n < m) c.losses++; const msg = n === m ? `Guerre terminée : égalité avec ${o?.name}.` : won ? `Victoire ! La guerre contre ${o?.name} est gagnée : ${CLAN.prize} pompes au trésor.` : `La guerre contre ${o?.name} est perdue. On se relèvera !`; this.tell(c, msg, { sys: 1 }); this.emitC(c, { t: 'alerte', msg, good: won, clan: 1 }); this.stir(c); }
  },

  // ---------- Ce qu'on voit ----------
  gloryOf(c) { let g = c.wins * 20; for (const id in c.members) g += this.p[id].glory; return g; },
  viewClans() { return Object.values(this.clans).map(c => ({ id: c.id, name: c.name, tag: c.tag, devise: c.devise, flag: c.flag, open: c.open, n: Object.keys(c.members).length, room: this.room(c), glory: this.gloryOf(c), wins: c.wins, losses: c.losses, fort: c.fort, fortLvl: this.fortLvl(c), held: this.heldBy(c).length, war: !!this.warOf(c.id) })).sort((a, b) => b.glory - a.glory || b.n - a.n); },
  viewRally(r, id) { const o = this.p[r.target]; return { id: r.id, by: r.by, target: r.target, name: o?.name, flag: this.flagOn(o), until: r.until, mine: r.parts.some(q => q.id === id), parts: r.parts.map(q => ({ id: q.id, name: this.p[q.id].name, n: q.groups.reduce((m, g) => add(m, g.n), {}), e: q.groups.reduce((m, g) => m + (g.e || 0), 0) })) }; },
  viewClan(id) {
    const p = this.me(id), c = this.clanOf(id), list = this.viewClans(), now = this.now(); if (!c) return { now, clan: null, list: list.map(q => ({ ...q, asked: !!this.clans[q.id].asks[id], invited: !!this.clans[q.id].invites[id] })) };
    const f = this.fortOf(c), rank = RANG[c.members[id].role], W = Object.values(this.wars).filter(w => w.a === c.id || w.b === c.id);
    return { now, list, clan: { id: c.id, name: c.name, tag: c.tag, devise: c.devise, flag: c.flag, open: c.open, chest: c.chest, total: c.total, savoirs: c.savoirs, wins: c.wins, losses: c.losses, glory: this.gloryOf(c), room: this.room(c), role: c.members[id].role, rank, voyage: !!p.voyage,
      fort: f && { id: f.id, castle: f.castle, garrison: count(f.army) + this.guests(f.id).reduce((n, g) => n + count(g.n), 0), room: this.guestRoom(f), guests: this.guests(f.id).map(g => ({ id: g.p.id, name: g.p.name, color: g.p.color, flag: g.p.flag, arms: g.p.arms, n: g.n })), flag: f.flag, color: f.color, defense: f.defense, army: f.army, arms: f.arms, train: f.train, shieldUntil: f.shieldUntil, besieged: this.besieged(f.id) }, held: this.heldBy(c).map(q => ({ id: q.id, name: q.name, until: q.holdUntil })), heldMax: CLAN.held[this.fortLvl(c)],
      members: Object.entries(c.members).map(([k, m]) => { const o = this.p[k], g = this.guests(k); return { id: k, name: o.name, role: m.role, given: m.given, since: m.since, flag: o.flag, castle: o.castle, glory: o.glory, total: o.total, on: this.online(k), bot: !!o.bot, garrison: count(defenders(o.defense)) + g.reduce((n, q) => n + count(q.n), 0), guests: g.map(q => ({ id: q.p.id, name: q.p.name, n: q.n })), guestRoom: this.guestRoom(o), shieldUntil: o.shieldUntil, besieged: this.besieged(k), me: k === id }; }).sort((a, b) => RANG[b.role] - RANG[a.role] || b.given - a.given),
      asks: rank ? Object.keys(c.asks).filter(k => this.p[k]).map(k => ({ id: k, name: this.p[k].name, flag: this.p[k].flag, castle: this.p[k].castle, total: this.p[k].total })) : [], chat: c.chat.map(m => m.by ? { ...m, name: this.p[m.by]?.name || 'Ancien membre' } : m),
      rallies: Object.values(this.rallies).filter(r => r.clan === c.id).map(r => this.viewRally(r, id)), lives: this.lives().filter(b => this.canSee(b, id)).map(b => ({ id: b.id, attName: b.attName, defName: b.defName, start: b.live.start, mine: b.parts.some(q => q.id === id), ours: b.clan === c.id })),
      wars: W.sort((a, b) => b.until - a.until).slice(0, 8).map(w => { const o = w.a === c.id ? w.b : w.a, q = this.clans[o]; return { id: w.id, state: w.state, foe: o, name: q?.name || w.names[o], flag: q?.flag, tag: q?.tag, until: w.until, us: w.score[c.id], them: w.score[o], mineToAnswer: w.state === 'defi' && w.b === c.id, win: w.state === 'fini' ? (w.win ? (w.win === c.id ? 1 : -1) : 0) : null, log: w.log.map(l => ({ ...l, us: l.c === c.id })), targets: w.state === 'guerre' && q ? [q.fort, ...Object.keys(q.members)].filter(k => this.p[k]).map(k => { const t = this.p[k]; return { id: k, name: t.name, castle: t.castle, fort: !!t.fort, shieldUntil: t.shieldUntil, besieged: this.besieged(k) }; }) : [] }; }) } };
  },
  flagOn(o) { return o?.npc && o.clan && this.clans[o.clan] ? this.clans[o.clan].flag : o?.flag; }
};
