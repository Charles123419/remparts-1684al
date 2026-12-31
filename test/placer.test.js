import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, replay } from '../shared/sim.js';
import { Game } from '../shared/engine.js';
import { places, deplace, solLibre, posteDe, murSous } from '../shared/placer.js';
import * as P from '../shared/plan.js';

const plan = P.MODELES.avantcour.f(7, 'p'), copie = o => JSON.parse(JSON.stringify(o)), D = o => ({ rempart: {}, porte: {}, donjon: {}, ...o });
const setup = (def, n = { soldat: 1 }, o = {}) => ({ v: 5, seed: 5, castle: 3, plan, def, trainD: {}, trainA: {}, groups: [{ side: 'sud', n, ...o }] });
const garde = S => S.units.filter(u => u.side === 'D');

test('3 soldats de la réserve sur un mur, puis 2 redescendent devant la porte', () => {
  let d = D({ porte: { soldat: 4 } }), S = new Sim(setup(d)); const w = S.b.filter(b => b.kind === 'mur')[2], x = w.x - w.nx * 1.1, z = w.z - w.nz * 1.1;
  let L = places(S, 'soldat', 3, x, z, true); assert.equal(L.length, 3); d = deplace(d, 'soldat', [{ post: null, pk: -1 }, { post: null, pk: -1 }, { post: null, pk: -1 }], { post: 'rempart', L }); assert.equal(d.rempart.soldat, 3); assert.equal(d.porte.soldat, 4);
  S = new Sim(setup(d)); let H = garde(S).filter(u => u.high); assert.equal(H.length, 3); H.forEach((u, i) => { assert.deepEqual([u.x, u.z], L[i]); assert.equal(u.pk, i); assert.ok(murSous(S, u.x, u.z)); });
  const g = S.b.find(b => b.kind === 'porte'), gx = g.x + g.nx * 6, gz = g.z + g.nz * 6; assert.equal(solLibre(S, gx, gz), 'dehors'); assert.equal(posteDe(S, gx, gz), 'porte');
  L = places(S, 'soldat', 2, gx, gz, false); assert.equal(L.length, 2); d = deplace(d, 'soldat', [{ post: 'rempart', pk: 0 }, { post: 'porte', pk: -1 }], { post: 'porte', L }); assert.equal(d.rempart.soldat, 2); assert.equal(d.porte.soldat, 5);
  S = new Sim(setup(d)); assert.equal(garde(S).length, 7); assert.equal(garde(S).filter(u => u.dehors).length, 2); assert.equal(garde(S).filter(u => u.high).length, 2);
});
test('chacun a sa place, même à 40 au même endroit', () => {
  const S = new Sim(setup(D())), L = places(S, 'soldat', 40, S.flag.x, S.flag.z + 3, false); assert.ok(L.length > 20); L.forEach((a, i) => L.slice(i + 1).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.2)));
  assert.equal(solLibre(S, 75, 0), null, 'trop loin'); assert.equal(solLibre(S, NaN, 0), null);
});
test('les gardes placés dehors se battent, et la bataille se rejoue pareil', () => {
  let d = D(), S = new Sim(setup(d)); const g = S.b.find(b => b.kind === 'porte'), L = places(S, 'soldat', 8, g.x + g.nx * 6, g.z + g.nz * 6, false); d = deplace(d, 'soldat', L.map(() => ({ post: null, pk: -1 })), { post: 'porte', L });
  const s = setup(d, { soldat: 14 }, { e: 2 }); S = new Sim(s); const log = [{ t: 0, k: 'entrer', u: S.units.filter(u => u.side === 'A').map(u => u.id) }]; S.command(log[0]); let t = null; while (!S.over) { S.step(); if (t === null && S.units.some(u => u.side === 'A' && !u.alive)) t = S.units.filter(u => !u.alive).every(u => !S.inside(u.x, u.z)); } assert.equal(t, true, 'le premier combat a lieu devant les murs'); assert.deepEqual(replay(copie(s), copie(log)).over, S.over);
});
test('un garde posté dehors rentre défendre le drapeau, puis retourne à sa place', () => {
  let d = D(), S = new Sim(setup(d)); const g = S.b.find(b => b.kind === 'porte'), L = places(S, 'soldat', 6, g.x + g.nx * 6, g.z + g.nz * 6, false); d = deplace(d, 'soldat', L.map(() => ({ post: null, pk: -1 })), { post: 'porte', L });
  S = new Sim(setup(d, { soldat: 2 })); const [a, b] = S.units.filter(u => u.side === 'A'); a.x = a.px = S.flag.x; a.z = a.pz = S.flag.z + 2; for (let i = 0; i < 900 && a.alive; i++) { S.step(); S.capture = 0; } assert.equal(a.alive, false, 'l’intrus est arrêté'); assert.ok(b.alive); for (let i = 0; i < 900 && !S.over; i++) S.step();
  for (const u of garde(S)) if (u.alive) assert.ok(Math.hypot(u.x - u.home[0], u.z - u.home[1]) < 2.5, 'de retour');
});
test('le serveur nettoie les positions, et un mur déplacé ne perd personne', () => {
  const g = new Game({ now: () => 1e12 }), a = g.addPlayer('Alice'); g.setDefense(a.id, D({ porte: { soldat: 3 }, pos: { porte: { soldat: [[1.234, 5], ['x', 2], [1, 2], [3, 3], [4, 4]], tireur: [[0, 0]] }, donjon: { soldat: [[1, 1]] }, zut: 1 } })); assert.deepEqual(a.defense.pos, { porte: { soldat: [[1.2, 5], [1, 2]] } });
  g.setDefense(a.id, D({ porte: { soldat: 3 } })); assert.equal(a.defense.pos, undefined); for (const pos of [{ rempart: { soldat: [[0, 0], [79, 79]] } }, { rempart: null }]) assert.equal(garde(new Sim(setup(D({ rempart: { soldat: 3 }, pos })))).length, 3);
});
