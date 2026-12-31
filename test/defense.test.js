import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, replay } from '../shared/sim.js';
import { Game } from '../shared/engine.js';
import { murSous } from '../shared/placer.js';
import * as P from '../shared/plan.js';

const plan = P.MODELES.avantcour.f(7, 'p'), DEF = { rempart: { mousquetaire: 6 }, porte: { soldat: 10 }, donjon: { garde: 3, cavalier: 4 } };
const setup = (n = { soldat: 6 }, o = {}) => ({ v: 5, seed: 8, castle: 3, plan, def: DEF, trainD: {}, trainA: {}, groups: [{ side: 'sud', n, ...o }] });
const de = (S, f = () => true) => S.units.filter(u => u.side === 'D' && f(u)), ids = L => L.map(u => u.id), va = (S, n) => { for (let i = 0; i < n && !S.over; i++) S.step(); };
const loin = (u, x, z) => Math.hypot(u.x - x, u.z - z);

test('la garnison monte au rempart, change de mur, puis redescend', () => {
  const S = new Sim(setup()), M = S.b.filter(b => b.kind === 'mur'), s = de(S, u => u.type === 'soldat').slice(0, 5); assert.ok(s.every(u => !u.high));
  for (const w of [M[2], M[5]]) { S.command({ d: 1, k: 'aller', b: w.id, x: w.x - w.nx * 1.1, z: w.z - w.nz * 1.1, u: ids(s) }); va(S, 420); assert.ok(s.every(u => u.high && u.order === 'tenir' && murSous(S, u.x, u.z)), 'tous en haut'); assert.ok(s.every(u => loin(u, w.x, w.z) < 14)); s.forEach((a, i) => s.slice(i + 1).forEach(b => assert.ok(loin(a, b.x, b.z) > .8))); }
  S.command({ d: 1, k: 'replier', u: ids(s) }); va(S, 420); assert.ok(s.every(u => !u.high && u.alive && S.inside(u.x, u.z) && loin(u, S.flag.x, S.flag.z) < 9), 'tous au drapeau');
});
test('sortir par la porte sans la casser, repousser l’ennemi, puis rentrer', () => {
  const S = new Sim(setup({ mousquetaire: 5 })), s = de(S, u => u.type === 'cavalier' || u.type === 'garde'); S.command({ d: 1, k: 'charger', u: ids(s) }); let dehors = false; for (let i = 0; i < 1500 && !S.over; i++) { S.step(); dehors ||= s.some(u => !S.inside(u.x, u.z)); }
  assert.ok(dehors); assert.equal(S.over?.win, false); assert.ok(S.b.filter(b => b.kind === 'porte').every(b => b.alive));
  const T = new Sim({ ...setup({ belier: 1 }), groups: [{ side: 'nord', n: { belier: 1, soldat: 1 } }] }), g = T.b.find(b => b.kind === 'porte'), h = de(T, u => u.type === 'soldat'); T.command({ d: 1, k: 'aller', x: g.x + g.nx * 16, z: g.z + g.nz * 16, u: ids(h) }); va(T, 400); assert.ok(h.every(u => !T.inside(u.x, u.z)), 'dehors'); T.command({ d: 1, k: 'replier', u: ids(h) }); va(T, 500); assert.ok(h.filter(u => u.alive).every(u => T.inside(u.x, u.z)), 'rentrés');
});
test('le mur s’écroule pendant qu’on y monte : personne ne reste en l’air', () => {
  const S = new Sim(setup()), w = S.b.filter(b => b.kind === 'mur')[2], s = de(S, u => u.type === 'soldat'); S.command({ d: 1, k: 'aller', b: w.id, x: w.x, z: w.z, u: ids(s) }); for (let i = 0; i < 400 && !s.some(u => u.st > 3); i++) S.step(); S.damageB(w, 1e9); va(S, 200); assert.ok(s.every(u => !u.high || S.b[u.wall].alive)); assert.ok(s.every(u => Number.isFinite(u.x + u.z)));
});
test('un attaquant ne peut pas commander la garnison, ni le défenseur les attaquants', () => {
  const S = new Sim(setup()), a = S.units.filter(u => u.side === 'A'); S.command({ k: 'replier', u: ids(S.units) }); assert.ok(de(S).every(u => u.order === 'tenir')); S.command({ d: 1, k: 'charger', u: ids(S.units) }); assert.ok(a.every(u => u.order === 'replier'));
});
function duel(present) {
  let t = 1e12; const ev = []; const g = new Game({ now: () => t, rand: (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(77), emit: (w, m) => ev.push([w, m]) }); g.present = () => present; const a = g.addPlayer('Lucas'), b = g.addPlayer('Emma'); for (const p of [a, b]) { Object.assign(p, { castle: 3, plan: structuredClone(plan), shieldUntil: 0, army: { soldat: 30, garde: 4 } }); g.put(p); } a.defense = { rempart: {}, porte: {}, donjon: {} }; b.defense = structuredClone({ rempart: {}, porte: { soldat: 20 }, donjon: { garde: 4 } });
  return { g, a, b, ev, go: ms => { for (let i = 0; i < ms; i += 100) { t += 100; g.tick(); } } };
}
test('un ami connecté défend en direct : chacun ses soldats, et le résultat se rejoue pareil', () => {
  const { g, a, b, ev, go } = duel(true), r = g.startAttack(a.id, b.id, [{ side: 'sud', n: { soldat: 12 } }]); assert.ok(r.live); const B = g.battles[r.id]; assert.ok(ev.some(([w, m]) => w === b.id && m.t === 'alerte' && m.bat === r.id && m.def));
  g.direct(a.id, r.id); const v = g.direct(b.id, r.id).battle; assert.equal(v.camp, 'D'); assert.equal(g.viewMe(b.id).defends, r.id); const S = g.simOf(B), d = ids(de(S)), at = ids(S.units.filter(u => u.side === 'A'));
  g.liveOrders(b.id, r.id, [{ k: 'charger', u: [...d, ...at] }]); assert.deepEqual(B.orders.at(-1).u, d); assert.equal(B.orders.at(-1).d, 1); assert.throws(() => g.liveOrders(b.id, r.id, [{ k: 'cible', b: 0, u: d }])); const n = B.orders.length; g.liveOrders(a.id, r.id, [{ k: 'tenir', u: d }]); assert.equal(B.orders.length, n, 'pas les soldats de l’autre');
  g.liveOrders(a.id, r.id, [{ k: 'charger', u: at }]); go(400e3); assert.ok(B.res); const again = replay(B.setup, B.orders).over; assert.equal(again.win, B.res.win); assert.equal(again.ticks, B.res.ticks); assert.equal(g.viewMe(b.id).defends, null);
});
test('ami absent : sa garnison se défend toute seule, comme avant', () => { const { g, a, b } = duel(false), r = g.startAttack(a.id, b.id, [{ side: 'sud', n: { soldat: 12 } }]); assert.ok(!r.live && !g.battles[r.id].live); assert.ok(r.mine); });
test('« Feu ! » : tous les tireurs tirent ensemble, puis il faut attendre', () => {
  const S = new Sim(setup({ mousquetaire: 12 })), A = S.units.filter(u => u.side === 'A'), g = S.b.find(b => b.kind === 'porte'); S.command({ k: 'aller', x: g.x + g.nx * 12, z: g.z + g.nz * 12, u: ids(A) }); while (A.filter(u => S.nearest(u, S.reach(u))).length < 10 && S.tick < 600) S.step(); let vu = false, n = 0; S.command({ k: 'salve', u: ids(S.units) }); for (let i = 0; i < 2; i++) { S.step(); vu ||= S.events.some(e => e.e === 'feu'); n += S.events.filter(e => e.e === 'tir' && S.units[e.u]?.side === 'A').length; }
  assert.ok(vu); assert.ok(n >= 5, n + ' tirs en même temps'); const t = S.salves.A0; S.command({ k: 'salve', u: ids(A) }); assert.equal(S.salves.A0, t, 'pas deux salves de suite'); while (!S.over && S.tick < 1500) S.step(); assert.equal(S.units.reduce((n, u) => n + u.tue, 0) > 0, true);
});
