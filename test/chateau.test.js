// Les châteaux dessinés par les joueurs, la boulangerie et les seigneurs de l'ordinateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, replay } from '../shared/sim.js';
import { Game } from '../shared/engine.js';
import * as P from '../shared/plan.js';
import { count, defenders, FOURS, FOUR_MAX, START, fourPour, TYPES } from '../shared/rules.js';

const MIN = 60e3, world = (o = {}) => { let t = 1e12, k = 7; const seen = [], g = new Game({ now: () => t, rand: () => (k = k * 16807 % 2147483647) / 2147483647, emit: (w, m) => seen.push([w, m]), ...o }), a = g.addPlayer('Alice'), b = g.addPlayer('Bob'); return { g, a, b, seen, wait: ms => t += ms, now: () => t }; };
const copie = o => JSON.parse(JSON.stringify(o)), def = { rempart: { mousquetaire: 8 }, porte: { soldat: 8 }, donjon: { cavalier: 2 } };

test('tous les plans tout faits sont valables et le prix ne change pas après vérification', () => {
  for (let c = 1; c < 6; c++) for (const k in P.MODELES) { if ((P.MODELES[k].min || 0) > P.TAILLE[c] / P.PAS) continue; const p = P.garnir(P.MODELES[k].f(P.TAILLE[c] / P.PAS, 'p'), c, ['boulangerie', 'maison', 'nichoir'], 3), v = P.verifier(copie(p), c); assert.equal(v.err, undefined, k + c); assert.equal(v.ouvert, false); assert.equal(P.prix(v.plan), P.prix(p)); assert.deepEqual(P.verifier(v.plan, c).plan, v.plan); }
  for (const p of [P.depart(), P.ancien(1), P.ancien(5)]) assert.ok(P.verifier(p, p === P.ancien(5) ? 5 : 5).plan);
});
test('les plans impossibles sont refusés', () => {
  const ok = P.depart(), no = (f, re) => { const p = copie(ok); f(p); const v = P.verifier(p, 1); assert.ok(v.err, String(re)); assert.match(v.err, re); };
  for (const bad of [null, {}, [], 'x', { ...ok, murs: 'x' }, { ...ok, fosse: 9 }, { ...ok, murs: [[0, 0, 7, 1, 'b']] }, { ...ok, murs: [[-4, 4, 0, 1e9, 'b']] }, { ...ok, murs: [[-4, 4, 0, 3, 'constructor']] }, { ...ok, deco: [['toString', 0, 0, 0]] }, { ...ok, tours: [[1.5, 2, 'b']] }]) assert.ok(P.verifier(bad, 1).err);
  no(p => p.portes = [], /porte/); no(p => p.murs.push([-15, 0, 0, 1, 'b']), /domaine/); no(p => p.murs.push([-1, -2, 0, 2, 'b']), /donjon/); no(p => p.deco = p.deco.slice(1), /boulangerie/); no(p => p.portes = [[1, 2, 0, 'b']], /mur droit/); no(p => p.tours.push([-3, 4, 'p']), /tour/); no(p => p.deco.push(['maison', 5, 4, 0]), /déjà|mur/);
  no(p => { p.deco = [['boulangerie', -5, 1, 1]]; p.murs.push([-4, 2, 0, 8, 'b']); }, /porte au drapeau/);
});
test('un mur plus long coûte plus cher, la pierre plus que le bois, et démonter rend des matériaux', () => {
  const w = world(), g = w.g, id = w.a.id, p0 = copie(w.a.plan); assert.equal(w.a.stock, START.stock); const add = (n, m) => { const p = copie(p0); p.murs.push([-4, 3, 0, n, m]); return P.prix(p) - P.prix(p0); }; assert.ok(add(2, 'b') < add(4, 'b')); assert.ok(add(4, 'b') < add(4, 'p'));
  const big = copie(p0); big.fosse = 1; big.tours = [...big.tours, [-4, -5, 'p']]; assert.throws(() => g.build(id, big), /manque 10/); w.a.pts = 30; g.build(id, big); assert.equal(w.a.pts, 20); assert.equal(w.a.stock, 0); assert.equal(w.a.plan.fosse, 1);
  g.build(id, p0); assert.equal(w.a.pts, 20, 'les pompes ne reviennent pas'); assert.equal(w.a.stock, 20, 'mais les matériaux restent'); g.build(id, big); assert.equal(w.a.pts, 20); assert.equal(w.a.stock, 0);
  w.a.pts = 100; g.upgradeCastle(id); assert.equal(w.a.stock, 15); assert.deepEqual(w.a.plan, P.verifier(big, 1).plan, 'agrandir ne touche pas aux murs');
});
test('la boulangerie limite l’armée : 11 soldats demandent un plus grand four', () => {
  const w = world(), g = w.g, id = w.a.id; w.a.pts = 200; assert.equal(count(w.a.army), 10); assert.equal(g.viewMe(id).cap, 10); assert.throws(() => g.recruit(id, 'soldat', 1), /boulangerie/); g.bake(id); assert.equal(w.a.pts, 200 - FOURS[2].cost); g.recruit(id, 'soldat', 1); g.recruit(id, 'cavalier', 3); assert.equal(count(w.a.army), 14);
  w.a.pts = 1000; g.bake(id); g.bake(id); assert.throws(() => g.recruit(id, 'soldat', 20), /loger/); while (w.a.four < FOUR_MAX) g.bake(id); assert.throws(() => g.bake(id), /plus grande/); assert.equal(fourPour(11), 2);
});
test('une ancienne partie garde ses soldats et reçoit un château équivalent', () => {
  const w = world(), old = copie(w.a); delete old.plan; delete old.four; delete old.stock; old.v = 2; old.castle = 3; old.army = { soldat: 40, mousquetaire: 20 }; old.defense = { rempart: { mousquetaire: 20 }, porte: { soldat: 30 }, donjon: {} };
  const g = new Game({ data: { ['p:' + old.id]: old } }), p = g.p[old.id], v = g.viewMe(old.id); assert.equal(count(p.army), 60); assert.ok(v.cap >= 60); assert.ok(!P.verifier(p.plan, 3).err); assert.equal(p.plan.tours.length, 4); assert.ok(p.plan.murs.every(m => m[4] === 'p'));
});
test('bataille dans un château dessiné : déterministe, et personne ne traverse les murs', () => {
  for (const [plan, castle, side] of [[P.depart(), 1, 'sud'], [{ ...P.garnir(P.MODELES.octogone.f(6, 'p'), 2, ['maison', 'puits']), fosse: 3 }, 2, 'est'], [{ ...P.MODELES.double.f(8, 'p'), fosse: 2 }, 4, 'nord']]) {
    const setup = { seed: 9, castle, plan, def, trainD: {}, trainA: {}, groups: [{ side, n: { soldat: 24, sapeur: 6, mousquetaire: 10, belier: 1 }, e: 3 }, { side: 'ouest', n: { canon: 2, cavalier: 6 } }] }, s = new Sim(setup), A = s.units.filter(u => u.side === 'A').map(u => u.id), log = [], give = o => { log.push({ t: s.tick, ...o }); s.command(o); };
    while (!s.over) { if (s.tick === 0) give({ k: 'entrer', u: A }); if (s.tick === 500) give({ k: 'aller', x: 3, z: 4, u: A.slice(0, 20) }); if (s.tick === 900) give({ k: 'charger', u: A }); if (s.tick === 2200) give({ k: 'replier', u: A }); const haut = new Set(s.units.filter(u => u.el)); s.step(); for (const u of s.units) if (u.alive && !u.gone && !u.high && !u.el && !haut.has(u)) for (const o of s.G.segs) assert.ok(!(o.on && !(u.side === 'D' && o.b?.kind === 'porte') && P.cut(u.px, u.pz, u.x, u.z, o.seg)), `tick ${s.tick}`); }
    const r = replay(copie(setup), copie(log)); assert.deepEqual(r.over, s.over); assert.deepEqual(r.units.map(u => [u.x, u.z, u.hp]), s.units.map(u => [u.x, u.z, u.hp])); assert.notEqual(s.over.why, 'temps');
  }
});
test('le bois tombe avant la pierre, et le fossé ralentit', () => {
  const temps = (m, fosse, side = 'sud') => { const plan = { ...P.MODELES.carre.f(5, m), fosse }, s = new Sim({ seed: 3, castle: 1, plan, def: { rempart: {}, porte: { soldat: 1 }, donjon: {} }, trainD: {}, trainA: {}, groups: [{ side, n: side === 'est' ? { sapeur: 14 } : { belier: 1, soldat: 2 } }], armsA: { sapeur: 'masse' } }), A = s.units.filter(u => u.side === 'A').map(u => u.id), mur = s.b.find(b => b.kind === 'mur' && b.nx === 1); s.command({ k: 'cible', b: side === 'est' ? mur.id : 0, u: A }); while (!s.open.length && !s.over) s.step(); assert.ok(s.open.length, 'ça finit par céder'); return s.tick; };
  const bois = temps('b', 0), pierre = temps('p', 0); assert.ok(bois < pierre * .8, `${bois} ${pierre}`); assert.ok(temps('b', 3, 'est') > temps('b', 0, 'est') + 20, 'fossé');
});
test('la carte est pleine de seigneurs : nuls, moyens et redoutables', () => {
  const w = world({ bots: {} }), B = Object.values(w.g.p).filter(p => p.bot === 'seigneur'), n = r => B.filter(p => p.rang === r); assert.equal(B.length, 16, 'dix-huit places, dont deux joueurs'); for (const r of ['nul', 'moyen', 'fort']) assert.ok(n(r).length >= 3, r); assert.ok(Math.max(...n('nul').map(p => count(p.army))) < 12); assert.ok(Math.min(...n('fort').map(p => count(p.army))) > 80);
  for (const p of B) { assert.ok(!P.verifier(p.plan, p.castle).err, p.name); const d = defenders(p.defense); for (const t of TYPES) assert.ok((d[t] || 0) <= (p.army[t] || 0)); } assert.equal(new Set(Object.values(w.g.p).map(p => p.slot)).size, Object.keys(w.g.p).length); assert.ok(w.g.viewMap(w.a.id).filter(p => p.rang).length === B.length);
  const again = new Game({ bots: {}, data: Object.fromEntries(Object.values(w.g.p).map(p => ['p:' + p.id, copie(p)])) }); assert.equal(Object.values(again.p).filter(p => p.bot).length, B.length, 'pas de doublons'); assert.equal(Object.values(new Game().p).filter(p => p.bot).length, 0, 'sans l’option, personne');
});
test('un seigneur prévient, attaque, et peut gagner ; le bouclier le fait fuir', () => {
  const w = world({ bots: { every: [5, 8], notice: 2, first: 1 } }), g = w.g, a = w.a, run = (min, f) => { for (let i = 0; i < min * 600; i++) { w.wait(100); g.tick(); if (f?.()) return true; } }; w.b.bot = 'ami'; const n = { win: 0, lose: 0 };
  a.shieldUntil = 0; assert.ok(run(5, () => a.menace), 'il se met en marche'); assert.ok(g.viewMe(a.id).menace.n > 2); assert.ok(w.seen.some(([k, m]) => k === a.id && /marche sur ton château/.test(m.msg))); a.shieldUntil = w.now() + 20 * MIN; run(3); assert.ok(w.seen.some(([, m]) => /demi-tour/.test(m.msg))); assert.equal(a.log.length, 0);
  for (let i = 0; i < 16 && !(n.win && n.lose); i++) { a.shieldUntil = 0; a.pts = 40; a.army = { ...START.army }; a.defense = copie(START.defense); const l = a.log.length; delete a.raidAt; assert.ok(run(25, () => a.log.length > l), 'une bataille a lieu'); a.log[0].win ? n.win++ : n.lose++; if (!a.log[0].win) { assert.ok(a.pts < 40); assert.ok(a.shieldUntil > w.now()); } }
  assert.ok(n.lose > 0, 'ils gagnent parfois'); assert.ok(n.win > 0, 'et on peut les repousser : ' + JSON.stringify(n));
});
const sain = (plan, castle, msg) => { const v = P.verifier(copie(plan), castle); assert.equal(v.err, undefined, msg); assert.equal(v.ouvert, false, msg + ' : trou'); return v.plan; };
test('pousser un mur agrandit le château sans jamais ouvrir de trou, et on peut revenir', () => {
  for (const [nom, p0, castle] of [['depart', P.depart(), 1], ['octogone', P.garnir(P.MODELES.octogone.f(6, 'p'), 2, ['boulangerie', 'maison']), 2], ['avantcour', { ...P.garnir(P.MODELES.avantcour.f(7, 'p'), 3, ['boulangerie', 'maison']), fosse: 2 }, 3]]) {
    const B = () => new P.Terrain(P.batiments(p0, castle), p0), F = P.facades(p0, castle, B()); assert.ok(F.length >= 4, nom);
    for (const { c, dir } of F) { const e = `${c.i},${c.j},${c.d}`, w = P.cote(p0, e); for (const k of [1, 2, 3]) { const r = P.pousser(p0, w, dir, k, castle); assert.equal(r.err, undefined, nom + e); const q = sain(r.plan, castle, `${nom} ${e} +${k}`); assert.ok(P.metres(q) > P.metres(p0)); assert.ok(q.portes.length >= 1); assert.equal(q.deco.length, p0.deco.length); } }
  }
  const p = P.depart(), sud = P.cote(p, '0,4,0'), r = P.pousser(p, sud, [0, 1], 3, 1).plan, w = P.cote(r, '0,7,0'); assert.deepEqual(r.portes, [[0, 7, 0, 'b']]); assert.deepEqual([...P.edges(P.pousser(r, w, [0, 1], -3, 1).plan)].sort(), [...P.edges(p)].sort()); assert.match(P.pousser(p, sud, [0, 1], 12, 1).err, /domaine/);
});
test('tout élargir garde la forme, jusqu’au bord du domaine', () => {
  for (const [p0, castle] of [[P.depart(), 1], [P.garnir(P.MODELES.octogone.f(6, 'p'), 2, ['boulangerie', 'maison', 'puits']), 2], [P.garnir(P.MODELES.double.f(8, 'p'), 4, ['boulangerie']), 4]]) { let p = p0, n = 0, r; while (!(r = P.elargir(p, castle)).err) { p = sain(r.plan, castle, 'cran ' + ++n); assert.equal(p.portes.length, p0.portes.length); assert.equal(p.tours.length, p0.tours.length); assert.equal(p.deco.length, p0.deco.length); } assert.ok(n >= 3, n); assert.ok(P.etendue(p) >= P.LAND[castle] - 3); }
});
test('chaque morceau s’accroche dehors : barbacane, basse-cour, bastion, faubourg, ferme, verger, enceinte', () => {
  for (const [p0, castle] of [[P.depart(), 1], [{ ...P.garnir(P.MODELES.carre.f(6, 'p'), 2, ['boulangerie']), fosse: 1 }, 2], [P.garnir(P.MODELES.octogone.f(7, 'p'), 3, ['boulangerie']), 3]]) {
    for (const k in P.AJOUTS) { let n = 0; for (const { c, dir } of P.facades(p0, castle)) { const e = P.cote(p0, `${c.i},${c.j},${c.d}`), r = P.ajouter(p0, k, e, dir, 'b', castle); if (r.err) continue; n++; const q = sain(r.plan, castle, `${k} château ${castle} mur ${c.i},${c.j},${c.d}`); assert.ok(P.prix(q) > P.prix(p0)); } assert.ok(n > 0, `${k} château ${castle}`); }
    const r = P.enceinte(p0, castle, 'b'); assert.equal(r.err, undefined); assert.ok(sain(r.plan, castle, 'enceinte').portes.length > p0.portes.length);
  }
});
test('bataille dans un domaine étendu : on se bat dans les cours, rejouable, sans traverser les murs', () => {
  let p = P.depart(); const S = q => P.facades(p, 2).map(f => ({ c: P.cote(p, `${f.c.i},${f.c.j},${f.c.d}`), dir: f.dir })).find(f => f.dir[0] === q[0] && f.dir[1] === q[1]); let f = S([0, 1]); p = P.ajouter(p, 'barbacane', f.c, f.dir, 'p', 2).plan; f = S([1, 0]); p = P.ajouter(p, 'bassecour', f.c, f.dir, 'b', 2).plan; f = S([-1, 0]); p = P.ajouter(p, 'faubourg', f.c, f.dir, 'b', 2).plan; p = { ...sain(p, 2, 'tout'), fosse: 0 }; assert.ok(p.portes.length >= 4);
  const setup = { v: 5, seed: 5, castle: 2, plan: p, def, trainD: {}, trainA: {}, groups: [{ side: 'sud', n: { soldat: 30, sapeur: 8, belier: 2 }, e: 2 }, { side: 'ouest', n: { mousquetaire: 12, canon: 2, cavalier: 8 } }] }, s = new Sim(setup), A = s.units.filter(u => u.side === 'A'), log = [{ t: 0, k: 'entrer', u: A.map(u => u.id) }];
  for (const u of A) assert.ok(!s.G.blk[s.G.at(u.x, u.z)] && Math.max(Math.abs(u.x), Math.abs(u.z)) < 94, 'départ dégagé'); s.command(log[0]); while (!s.over) { const haut = new Set(s.units.filter(u => u.el)); s.step(); for (const u of s.units) if (u.alive && !u.gone && !u.high && !u.el && !haut.has(u)) for (const o of s.G.segs) assert.ok(!(o.on && !(u.side === 'D' && o.b?.kind === 'porte') && P.cut(u.px, u.pz, u.x, u.z, o.seg)), `tick ${s.tick}`); }
  assert.ok(s.open.length || s.b.some(b => b.kind === 'porte' && !b.alive), 'une porte tombe'); assert.deepEqual(replay(copie(setup), copie(log)).over, s.over); assert.notEqual(s.over.why, 'temps');
});
