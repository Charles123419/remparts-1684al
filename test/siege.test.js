// Entrer dans un château fermé : il faut un bélier pour la porte, ou des échelles pour les murs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, replay, advance } from '../shared/sim.js';
import { Game } from '../shared/engine.js';
import * as P from '../shared/plan.js';
import { UNITS, ARMS, ECHELLE, count } from '../shared/rules.js';

const plans = { carre: null, depart: P.depart(), avantcour: P.MODELES.avantcour.f(7, 'p'), double: P.MODELES.double.f(8, 'p') }, copie = o => JSON.parse(JSON.stringify(o));
const setup = (plan, n, o = {}) => ({ v: 5, seed: 5, castle: { double: 4, avantcour: 3 }[plan] || 2, ...(plans[plan] && { plan: plans[plan] }), def: { rempart: {}, porte: { soldat: 1 }, donjon: {} }, trainD: {}, trainA: {}, groups: [{ side: 'sud', n, ...o }] });
const mene = (s, k = 'entrer', o = {}, max = 1e9) => { const S = new Sim(s), u = S.units.filter(u => u.side === 'A').map(u => u.id), log = [{ t: 0, k, u, ...o }], ev = []; S.command(log[0]); while (!S.over && S.tick < max) { S.step(); for (const e of S.events) if (['bloque', 'echelle', 'belier', 'ruine'].includes(e.e)) ev.push({ ...e, t: S.tick }); } return { S, ev, log }; };

test('sans bélier ni échelle : personne n’entre, et le plus important du front prévient', () => {
  for (const plan in plans) for (const k of ['entrer', 'charger', 'porte', 'grimper']) {
    const { S, ev } = mene(setup(plan, { soldat: 14, mousquetaire: 4, garde: 1 }), k === 'porte' ? 'cible' : k, k === 'porte' ? { b: 0 } : {}, 700), m = ev.filter(e => e.e === 'bloque');
    assert.ok(m.length, `${plan} ${k} : un message`); assert.equal(m[0].why, 'rien'); assert.equal(S.units[m[0].u].type, 'garde', 'la garde parle avant les simples soldats'); assert.ok(m.length < 4, 'il ne radote pas');
    assert.ok(S.b.every(b => b.alive), 'rien n’est cassé'); for (const u of S.units) if (u.side === 'A' && u.alive) assert.ok(!S.inside(u.x, u.z), `${plan} ${k} dedans`);
  }
});
test('un bélier casse la porte, et tout le monde entre', () => {
  for (const plan in plans) { const s = setup(plan, plan === 'double' ? { soldat: 40, belier: 3 } : { soldat: 14, belier: 1 }), { S, ev, log } = mene(s); assert.ok(ev.some(e => e.e === 'belier')); assert.equal(S.b[0].alive, false, plan); assert.equal(S.over.win, true, plan); assert.ok(!ev.some(e => e.e === 'bloque' && e.why === 'rien')); assert.deepEqual(replay(copie(s), copie(log)).over, S.over); }
});
test('avec des échelles : on passe par-dessus les murs, portes et murs intacts', () => {
  for (const plan in plans) for (const e of [1, 3]) { const s = setup(plan, { soldat: 14 }, { e }), { S, ev, log } = mene(s, e === 1 ? 'entrer' : 'grimper'); assert.ok(ev.some(q => q.e === 'echelle'), plan); assert.equal(S.over.win, true, `${plan} ${e} ${S.over.why}`); assert.ok(!ev.some(q => q.e === 'ruine' && S.b[q.b].kind === 'mur')); assert.deepEqual(replay(copie(s), copie(log)).over, S.over); }
});
test('choisir le mur où grimper', () => {
  const s = setup('depart', { soldat: 10 }, { e: 2 }), S = new Sim(s), w = S.b.find(b => b.kind === 'mur' && b.nx > .9); S.command({ k: 'grimper', b: w.id, u: S.units.filter(u => u.side === 'A').map(u => u.id) }); while (!S.echelles.length && !S.over) S.step(); assert.equal(S.echelles[0].b, w.id);
});
test('les cavaliers ne grimpent pas : il leur faut une porte ouverte', () => {
  const { S, ev } = mene(setup('depart', { cavalier: 8, soldat: 1 }, { e: 1 }), 'entrer', {}, 200); for (const u of S.units) if (u.type === 'cavalier' && u.alive) assert.ok(!S.inside(u.x, u.z)); assert.ok(ev.every(e => e.e !== 'bloque' || e.why !== 'rien'));
});
test('le porteur tombe : un camarade ramasse l’échelle', () => {
  const S = new Sim(setup('depart', { soldat: 8 }, { e: 1 })), p = S.units.find(u => u.ech); S.hurt(p, 9999); assert.equal(p.alive, false); assert.equal(S.units.filter(u => u.ech && u.alive).length, 1);
});
test('une bataille commencée avant la mise à jour garde les anciennes règles', () => { const { S } = mene({ ...setup('depart', { soldat: 14 }), v: 4 }); assert.equal(S.siege, false); assert.equal(S.b[0].alive, false); assert.equal(S.over.win, true); });
test('acheter, emmener et perdre des échelles', () => {
  let t = 1e12; const g = new Game({ now: () => t }), a = g.addPlayer('Alice'), b = g.addPlayer('Bob'); t += 21 * 60e3; a.pts = 30; assert.throws(() => g.buyLadders(a.id, 0)); assert.throws(() => g.buyLadders(a.id, 99)); g.buyLadders(a.id, 2); assert.equal(a.pts, 30 - 2 * ECHELLE.cost); assert.equal(g.viewMe(a.id).echelles, 2);
  g.setDefense(a.id, {}); const S = e => [{ side: 'sud', n: { soldat: 6 }, e }]; for (const e of [3, -1, 1.5, 'x']) assert.throws(() => g.startAttack(a.id, b.id, S(e))); const q = g.startAttack(a.id, b.id, S(2)); assert.equal(q.setup.groups[0].e, 2); assert.equal(g.viewMe(a.id).echellesOut, 2);
  g.orders(a.id, q.id, [], true); assert.equal(g.viewMe(a.id).echellesOut, 0); a.army.belier = 1; assert.throws(() => (b.shieldUntil = 0, g).startAttack(a.id, b.id, [{ side: 'sud', n: { belier: 1 } }]), /soldat/); assert.throws(() => g.setDefense(a.id, { porte: { belier: 1 } }), /attaquer/);
  a.pts = 200; a.army = { ...a.army, belier: 0 }; g.recruit(a.id, 'belier', 5); assert.throws(() => g.recruit(a.id, 'belier', 1), /5 béliers/); assert.ok(UNITS.belier.big && ARMS.belier && count(a.army) >= 1);
});
test('les plus gros sièges restent rapides à rejouer', () => { const s = { ...setup('double', { soldat: 90, garde: 20, mousquetaire: 30, belier: 3 }, { e: 12 }), def: { rempart: { mousquetaire: 40 }, porte: { soldat: 50 }, donjon: { garde: 15 } } }, S = new Sim(s), u = S.units.filter(u => u.side === 'A').map(u => u.id), t = performance.now(); replay(s, [{ t: 0, k: 'entrer', u }]); assert.ok(performance.now() - t < 5000, `${performance.now() - t} ms`); });
test('grimper par-derrière ne suffit pas : la garnison accourt, même de l’avant-cour', () => {
  const s = { ...setup('avantcour', { soldat: 8 }, { e: 2 }), def: { rempart: {}, porte: { soldat: 26 }, donjon: {} } }, { S } = mene(s); assert.equal(S.over.win, false, S.over.why); assert.ok(S.units.some(u => u.side === 'A' && !u.alive), 'on s’est battu');
});
